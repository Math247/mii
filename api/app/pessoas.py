"""Leitura e escrita das pessoas da escala e dos tipos de parte.

Tudo que toca `pessoa`, `pessoa_pode_fazer` e `tipo_de_parte` passa por
aqui, pelo mesmo motivo do `usuarios.py`: é o que permite garantir, num
arquivo só, que todo valor vindo de fora chega ao banco como parâmetro.
As únicas strings que se juntam para formar SQL são constantes deste
arquivo.

**Cada função de escrita é uma transação só.** O `conexao()` empresta uma
conexão do pool, e o pool confirma a transação ao fim do bloco -- ou a
desfaz, se algo levantar exceção no meio. Gravar uma pessoa são duas
tabelas, e se a segunda falhar a primeira não pode ficar.

**E a leitura de volta acontece dentro da mesma transação.** Uma versão
anterior gravava, fechava, e pedia outra conexão ao pool para ler o que
tinha gravado. Com o pool cheio nesse segundo pedido, a resposta seria
503 -- com a pessoa **já gravada**. O front, vendo "tente de novo",
tentaria, e nasceria uma segunda irmã idêntica, sem nada que acusasse
(o nome não é único, de propósito). Ler no mesmo cursor fecha essa
janela e usa uma conexão por escrita, em vez de duas.
"""

import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

import psycopg

from .banco import conexao


@dataclass(frozen=True)
class TipoDeParte:
    """Um tipo de parte, como a tela precisa: o id e o nome."""

    id: int
    nome: str


@dataclass(frozen=True)
class Pessoa:
    """Uma pessoa da escala, já com as partes que ela pode fazer.

    `partes` vem na ordem dos tipos de parte na reunião, e só com tipos
    **ativos**. Um tipo desativado some da lista da pessoa pelo mesmo
    motivo que some das telas: se ele viesse aqui, o front o reenviaria
    no próximo `PUT` e receberia 422 por um tipo que nem mostra.
    """

    id: int
    nome: str
    so_ajudante: bool
    ativa: bool
    partes: tuple[int, ...]


TAMANHO_MAXIMO_DO_NOME = 100


def problema_no_nome(nome: str) -> str | None:
    """O que há de errado com um nome já sem espaços nas pontas, ou `None`.

    Uma regra só, usada por quem grava pessoa: a rota de cadastro e a carga
    do Notion. Se cada uma tivesse a sua, a carga poderia gravar o nome que
    a tela recusaria.

    Caracteres das categorias "C" do Unicode -- controle, formatação, não
    atribuídos -- ninguém digita, e eles fazem estrago:

    - o NUL (U+0000) o PostgreSQL recusa em `text`, e a gravação cairia
      com erro em vez de dizer que a entrada é inválida;
    - o espaço de largura zero (U+200B) passa pelo `strip()` e pelo CHECK
      do banco, e grava um nome que aparece vazio;
    - a inversão bidirecional (U+202E) faz o nome se exibir de trás para
      frente, e se passar por outro.
    """
    if not nome:
        return "nome_vazio"
    if len(nome) > TAMANHO_MAXIMO_DO_NOME:
        return "nome_longo"
    if any(unicodedata.category(c).startswith("C") for c in nome):
        return "nome_caractere_invalido"
    return None


class TipoDeParteInvalido(ValueError):
    """Pediram um tipo de parte que não existe, ou que foi desativado."""


# A mesma consulta serve à lista inteira e a uma pessoa só; muda apenas o
# WHERE. As partes vêm agregadas numa lista por pessoa, para que a lista
# de 30 irmãs seja uma consulta, e não 31.
#
# O FILTER tira o NULL que o LEFT JOIN produz para quem não tem parte
# nenhuma (quem é só ajudante): sem ele, a lista viria `[None]` em vez de
# vazia. E o desempate por id no ORDER BY acompanha o `listar_tipos`: a
# `ordem` não é única, e sem desempate duas partes de mesma ordem
# poderiam trocar de lugar entre uma consulta e outra.
_SELECIONAR = """
    SELECT p.id, p.nome, p.so_ajudante, p.ativa,
           COALESCE(
               array_agg(t.id ORDER BY t.ordem, t.id) FILTER (WHERE t.id IS NOT NULL),
               '{}'
           )
      FROM pessoa p
      LEFT JOIN pessoa_pode_fazer f ON f.pessoa_id = p.id
      LEFT JOIN tipo_de_parte t ON t.id = f.tipo_de_parte_id AND t.ativo
"""


def listar_tipos() -> list[TipoDeParte]:
    """Os tipos de parte em uso, na ordem da reunião."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT id, nome FROM tipo_de_parte WHERE ativo ORDER BY ordem, id"
        )
        return [TipoDeParte(id=linha[0], nome=linha[1]) for linha in cursor.fetchall()]


def listar() -> list[Pessoa]:
    """Todas as pessoas, ativas e desativadas.

    Em ordem de cadastro, e não alfabética. A ordem alfabética certa em
    português ("Ágata" antes de "Beatriz") depende de uma *collation* que
    a imagem Alpine do PostgreSQL não oferece de forma confiável; quem
    ordena é o front, com `Intl.Collator`, que sabe português.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(_SELECIONAR + " GROUP BY p.id ORDER BY p.id")
        return [_pessoa(linha) for linha in cursor.fetchall()]


def buscar(pessoa_id: int) -> Pessoa | None:
    """Uma pessoa pelo id, ou `None` se não existir."""
    with conexao() as conn, conn.cursor() as cursor:
        return _buscar(cursor, pessoa_id)


def criar(nome: str, so_ajudante: bool, partes: Sequence[int]) -> Pessoa:
    """Cadastra uma pessoa e as partes que ela pode fazer."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO pessoa (nome, so_ajudante)
            VALUES (%s, %s)
            RETURNING id
            """,
            (nome, so_ajudante),
        )
        linha = cursor.fetchone()
        if linha is None:  # não acontece com RETURNING, mas o tipo permite
            raise RuntimeError("o INSERT não devolveu o id")
        pessoa_id = int(linha[0])

        # Conferida depois do INSERT, e não antes: se o tipo for inválido,
        # a exceção desfaz o INSERT junto. É o uso que a transação existe
        # para ter.
        _conferir_tipos(cursor, partes)
        _gravar_partes(cursor, pessoa_id, partes)

        pessoa = _buscar(cursor, pessoa_id)

    if pessoa is None:  # a linha acabou de ser gravada nesta transação
        raise RuntimeError("a pessoa recém-criada não foi encontrada")
    return pessoa


def atualizar(
    pessoa_id: int, nome: str, so_ajudante: bool, ativa: bool, partes: Sequence[int]
) -> Pessoa | None:
    """Substitui os dados de uma pessoa. Devolve `None` se ela não existir.

    O UPDATE vem primeiro, para que "pessoa inexistente" seja respondido
    antes de "tipo inválido": um id errado é o erro mais fundamental dos
    dois, e é ele que a tela precisa ouvir.

    As partes são **substituídas**, e não somadas: apaga as antigas e grava
    as pedidas. Dentro da transação, ninguém vê o momento em que a pessoa
    ficou sem parte nenhuma -- e, se a gravação das novas falhar, as
    antigas voltam.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            UPDATE pessoa
               SET nome = %s, so_ajudante = %s, ativa = %s
             WHERE id = %s
            """,
            (nome, so_ajudante, ativa, pessoa_id),
        )
        if cursor.rowcount == 0:
            return None
        _conferir_tipos(cursor, partes)
        cursor.execute(
            "DELETE FROM pessoa_pode_fazer WHERE pessoa_id = %s", (pessoa_id,)
        )
        _gravar_partes(cursor, pessoa_id, partes)
        return _buscar(cursor, pessoa_id)


def _buscar(cursor: psycopg.Cursor[Any], pessoa_id: int) -> Pessoa | None:
    """A leitura de uma pessoa, no cursor de quem chamou.

    Receber o cursor é o que deixa `criar` e `atualizar` lerem o que
    gravaram sem sair da transação.
    """
    cursor.execute(_SELECIONAR + " WHERE p.id = %s GROUP BY p.id", (pessoa_id,))
    linha = cursor.fetchone()
    return None if linha is None else _pessoa(linha)


def _conferir_tipos(cursor: psycopg.Cursor[Any], partes: Sequence[int]) -> None:
    """Recusa tipos que não existem ou que foram desativados.

    A chave estrangeira já recusaria um tipo inexistente, mas com um erro
    do banco que precisaria ser traduzido -- e ela não sabe nada de tipo
    **desativado**, que existe e continua aceito pela chave. Conferir aqui
    resolve os dois casos com uma mensagem só.

    Há uma janela teórica: alguém desativar o tipo entre esta conferência
    e o INSERT. Hoje não existe rota que desative tipo, então ela não se
    abre. Quando existir, `SELECT ... FOR SHARE` aqui a fecha.
    """
    if not partes:
        return
    cursor.execute(
        "SELECT count(*) FROM tipo_de_parte WHERE ativo AND id = ANY(%s)",
        (list(partes),),
    )
    linha = cursor.fetchone()
    if linha is None or linha[0] != len(set(partes)):
        raise TipoDeParteInvalido("tipo de parte inexistente ou desativado")


def _gravar_partes(
    cursor: psycopg.Cursor[Any], pessoa_id: int, partes: Sequence[int]
) -> None:
    """Grava as partes de uma pessoa, uma linha por tipo, sem repetir."""
    if partes:
        cursor.executemany(
            "INSERT INTO pessoa_pode_fazer (pessoa_id, tipo_de_parte_id)"
            " VALUES (%s, %s)",
            [(pessoa_id, tipo) for tipo in sorted(set(partes))],
        )


def _pessoa(linha: tuple[Any, ...]) -> Pessoa:
    id_, nome, so_ajudante, ativa, partes = linha
    return Pessoa(
        id=int(id_),
        nome=str(nome),
        so_ajudante=bool(so_ajudante),
        ativa=bool(ativa),
        partes=tuple(int(p) for p in partes),
    )
