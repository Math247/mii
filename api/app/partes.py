"""Leitura e escrita dos tipos de parte: o Cadastro de partes.

Até a Parte 20, os tipos nasciam só pela migração, e o `pessoas.py` os
lia. Agora eles têm cadastro próprio -- criar, renomear, "para quem",
desativar --, e por isso moram num arquivo só deles, com a mesma regra
do `pessoas.py`: todo valor que vem de fora chega ao banco como
parâmetro, e as únicas strings que formam SQL são constantes daqui.

**Não há apagar.** Parte se desativa, como pessoa: as semanas antigas
apontam para ela, e a chave da designação é RESTRICT.

**A ordem não se edita** (decisão do dono). A Leitura da Bíblia é a
primeira, sempre; as outras vêm na ordem em que foram cadastradas, e uma
parte nova vai para o fim. A ordem só serve para listar: a da semana vem
do Hourglass.
"""

from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any

import psycopg

from .banco import conexao


@dataclass(frozen=True)
class TipoDeParte:
    """Uma parte, com para quem ela é e a fila dos irmãos a que pertence.

    `fila` é a chave da fila dos irmãos: o id da parte que a representa,
    ou o próprio id, se ela está sozinha na fila dela. Para uma parte que
    não é de irmãos, ela existe do mesmo jeito, e não quer dizer nada.
    """

    id: int
    nome: str
    ativo: bool
    para_irmas: bool
    para_irmaos: bool
    fila: int
    primeira: bool

    def aberta_a(self, grupo: str) -> bool:
        """Se a parte está ativa e é do grupo da pessoa."""
        return self.ativo and (self.para_irmas if grupo == "irma" else self.para_irmaos)


@dataclass(frozen=True)
class Marcadas:
    """Quantas pessoas ativas cada grupo tem marcadas para uma parte.

    É o número do aviso de quem perde a parte ao mudar "para quem". Para
    os irmãos, conta quem está na **fila** da parte: é ela que o formulário
    do irmão marca, e é por ela que as marcas voltam.
    """

    irmas: int
    irmaos: int


class PrimeiraFixa(ValueError):
    """Pediram para desativar a Leitura da Bíblia, ou tirá-la dos irmãos.

    "O sistema sempre tem de ter Leitura da Bíblia" (decisão do dono): ela
    é a primeira parte de toda semana. Renomear continua podendo.
    """


class NomeRepetido(ValueError):
    """Já existe uma parte com este nome, sem diferença de maiúsculas."""

    def __init__(self, desativada: bool) -> None:
        super().__init__("nome de parte repetido")
        self.desativada = desativada


# A Leitura vem antes de tudo, pela coluna, e não pela `ordem`: é a
# coluna que diz "esta é a primeira", e a ordem só desempata as outras.
_SELECIONAR = """
    SELECT id, nome, ativo, para_irmas, para_irmaos,
           COALESCE(fila_dos_irmaos, id), primeira
      FROM tipo_de_parte
"""
_ORDEM = " ORDER BY primeira DESC, ordem, id"


def listar(incluir_desativados: bool = False) -> list[TipoDeParte]:
    """As partes, na ordem da lista. Sem pedir, só as ativas."""
    with conexao() as conn, conn.cursor() as cursor:
        return listar_no_cursor(cursor, incluir_desativados)


def listar_no_cursor(
    cursor: psycopg.Cursor[Any], incluir_desativados: bool = True
) -> list[TipoDeParte]:
    """A mesma leitura, no cursor de quem chamou, para ficar na transação."""
    filtro = "" if incluir_desativados else " WHERE ativo"
    cursor.execute(_SELECIONAR + filtro + _ORDEM)
    return [_tipo(linha) for linha in cursor.fetchall()]


def buscar(tipo_id: int) -> TipoDeParte | None:
    """Uma parte pelo id, ativa ou não, ou `None` se não existir."""
    with conexao() as conn, conn.cursor() as cursor:
        return _buscar(cursor, tipo_id)


def contar_marcadas(tipo_id: int) -> Marcadas:
    """Quantas irmãs e quantos irmãos ativos estão marcados para a parte.

    As irmãs, pela marca na própria parte. Os irmãos, por qualquer marca
    numa parte ativa da mesma fila: tirar os irmãos de Explicando afeta
    quem faz Discurso, e devolvê-los a afeta também.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT count(DISTINCT p.id)
              FROM pessoa p
              JOIN pessoa_pode_fazer f ON f.pessoa_id = p.id
             WHERE p.ativa AND p.grupo = 'irma' AND f.tipo_de_parte_id = %s
            """,
            (tipo_id,),
        )
        irmas = _contagem(cursor)
        cursor.execute(
            """
            SELECT count(DISTINCT p.id)
              FROM pessoa p
              JOIN pessoa_pode_fazer f ON f.pessoa_id = p.id
              JOIN tipo_de_parte t ON t.id = f.tipo_de_parte_id
             WHERE p.ativa AND p.grupo = 'irmao'
               AND (t.ativo AND t.para_irmaos OR t.id = %s)
               AND COALESCE(t.fila_dos_irmaos, t.id) = (
                   SELECT COALESCE(fila_dos_irmaos, id)
                     FROM tipo_de_parte WHERE id = %s
               )
            """,
            (tipo_id, tipo_id),
        )
        irmaos = _contagem(cursor)
    return Marcadas(irmas=irmas, irmaos=irmaos)


def criar(nome: str, para_irmas: bool, para_irmaos: bool) -> TipoDeParte:
    """Cadastra uma parte, no fim da lista e com fila própria."""
    with conexao() as conn, conn.cursor() as cursor:
        _conferir_nome(cursor, nome, exceto=None)
        with _nome_unico():
            cursor.execute(
                """
                INSERT INTO tipo_de_parte (nome, ordem, para_irmas, para_irmaos)
                SELECT %s, COALESCE(max(ordem), 0) + 1, %s, %s FROM tipo_de_parte
                RETURNING id
                """,
                (nome, para_irmas, para_irmaos),
            )
        linha = cursor.fetchone()
        if linha is None:  # não acontece com RETURNING, mas o tipo permite
            raise RuntimeError("o INSERT não devolveu o id")
        tipo = _buscar(cursor, int(linha[0]))
    if tipo is None:  # a linha acabou de ser gravada nesta transação
        raise RuntimeError("a parte recém-criada não foi encontrada")
    return tipo


def atualizar(
    tipo_id: int, nome: str, para_irmas: bool, para_irmaos: bool, ativo: bool
) -> TipoDeParte | None:
    """Substitui o cadastro de uma parte. Devolve `None` se ela não existir.

    As marcas de quem pode fazer **não mudam**. Tirar as irmãs de uma
    parte não apaga a marca de ninguém: ela só deixa de valer enquanto a
    parte não for de irmãs, e volta sozinha se o dono voltar atrás
    (decisão do dono). Quem decide se a marca vale é a leitura, em
    `pessoas.py`.
    """
    with conexao() as conn, conn.cursor() as cursor:
        # O FOR UPDATE trava a linha antes da conferência do nome, e ela
        # vem antes, para que um id inexistente seja o erro respondido.
        cursor.execute(
            "SELECT primeira FROM tipo_de_parte WHERE id = %s FOR UPDATE", (tipo_id,)
        )
        linha = cursor.fetchone()
        if linha is None:
            return None
        if linha[0] and not (ativo and para_irmaos):
            raise PrimeiraFixa("a primeira parte fica ativa e de irmãos")
        _conferir_nome(cursor, nome, exceto=tipo_id)
        with _nome_unico():
            cursor.execute(
                """
                UPDATE tipo_de_parte
                   SET nome = %s, para_irmas = %s, para_irmaos = %s, ativo = %s
                 WHERE id = %s
                """,
                (nome, para_irmas, para_irmaos, ativo, tipo_id),
            )
        return _buscar(cursor, tipo_id)


@contextmanager
def _nome_unico() -> Iterator[None]:
    """Traduz a recusa do índice único para `NomeRepetido`.

    A conferência de `_conferir_nome` vem antes, mas duas gravações ao
    mesmo tempo podem passar as duas por ela. Aí quem recusa é o índice, e
    a transação inteira se desfaz ao sair do bloco.

    Nesse caso raro, a resposta diz "repetido" sem saber se a outra está
    desativada: a outra acabou de ser gravada, e quase certamente está
    ativa.
    """
    try:
        yield
    except psycopg.errors.UniqueViolation as erro:
        raise NomeRepetido(desativada=False) from erro


def _conferir_nome(cursor: psycopg.Cursor[Any], nome: str, exceto: int | None) -> None:
    """Recusa um nome que outra parte já usa, sem diferença de maiúsculas.

    O índice único do banco recusaria do mesmo jeito, mas com um erro que
    não diz se a outra está desativada -- e é isso que a tela precisa para
    dizer "reative-a" em vez de "escolha outro nome".
    """
    cursor.execute(
        """
        SELECT ativo FROM tipo_de_parte
         WHERE lower(btrim(nome)) = lower(btrim(%s)) AND id IS DISTINCT FROM %s
        """,
        (nome, exceto),
    )
    linha = cursor.fetchone()
    if linha is not None:
        raise NomeRepetido(desativada=not linha[0])


def _buscar(cursor: psycopg.Cursor[Any], tipo_id: int) -> TipoDeParte | None:
    cursor.execute(_SELECIONAR + " WHERE id = %s", (tipo_id,))
    linha = cursor.fetchone()
    return None if linha is None else _tipo(linha)


def _contagem(cursor: psycopg.Cursor[Any]) -> int:
    linha = cursor.fetchone()
    return int(linha[0]) if linha else 0


def _tipo(linha: Sequence[Any]) -> TipoDeParte:
    id_, nome, ativo, para_irmas, para_irmaos, fila, primeira = linha
    return TipoDeParte(
        id=int(id_),
        nome=str(nome),
        ativo=bool(ativo),
        para_irmas=bool(para_irmas),
        para_irmaos=bool(para_irmaos),
        fila=int(fila),
        primeira=bool(primeira),
    )
