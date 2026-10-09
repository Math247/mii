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

from . import partes as cadastro_de_partes
from .banco import conexao

GRUPOS = ("irma", "irmao")


@dataclass(frozen=True)
class Pessoa:
    """Uma pessoa da escala, já com as partes que ela pode fazer.

    `partes` vem na ordem da lista de partes, e só com as que **valem
    agora**: ativas e do grupo da pessoa. É "pode fazer" derivado em tempo
    de leitura, e não guardado. A marca fica no banco mesmo quando a parte
    deixa de ser do grupo dela, e volta a valer sozinha se a parte voltar
    (decisão do dono, Parte 20). Um tipo que não vale some daqui pelo mesmo
    motivo que some das telas: se viesse, o front o reenviaria no próximo
    `PUT` e receberia 422 por um tipo que nem mostra.

    `grupo` é "irma" ou "irmao", definido no cadastro e nunca editado.
    """

    id: int
    nome: str
    so_ajudante: bool
    ativa: bool
    partes: tuple[int, ...]
    grupo: str = "irma"
    # Quem dirige o campo. Só irmão (CHECK no banco). Pode não ter parte
    # nenhuma na Escola: é dirigente e só.
    dirigente: bool = False
    # O superintendente de circuito: um irmão só, e quem dirige tudo na semana da
    # visita. Pode não ter parte nem ser dirigente do campo.
    superintendente: bool = False
    # Ancião: só uma marca no cadastro do irmão, que pode ser salvo só com ela. Pode
    # haver vários, e a marca não leva a fila nem a escala nenhuma.
    anciao: bool = False


TAMANHO_MAXIMO_DO_NOME = 100


def normalizar_nome(nome: str) -> str:
    """O nome numa forma só: NFC, sem espaço nas pontas, um espaço entre
    as palavras.

    "Igual na tela" e "igual em bytes" são coisas diferentes. O "í" pode
    vir pronto (um caractere) ou como "i" mais o acento combinante (dois),
    conforme o teclado ou a colagem; e um espaço não separável (U+00A0) ou
    dois espaços seguidos se parecem com um. Sem isto, "Leitura da Bíblia"
    passaria como outra parte, e o aviso de nome repetido não acharia a
    irmã que já existe.

    A NFC é a forma composta, a mais comum no que se digita: normalizar
    para ela muda o mínimo. O `split()` sem argumento separa em qualquer
    espaço do Unicode, e não só no da barra de espaço.
    """
    return " ".join(unicodedata.normalize("NFC", nome).split())


def problema_no_nome(nome: str) -> str | None:
    """O que há de errado com um nome já normalizado, ou `None`.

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
    """Pediram um tipo de parte que não existe, foi desativado, ou não é
    do grupo da pessoa."""


class FilaIncompleta(ValueError):
    """Pediram, para um irmão, só uma parte de uma fila que tem duas.

    "Quem faz Discurso faz Explicando" é regra do dono, e o formulário a
    garante com uma caixa por fila. Esta recusa é a defesa por baixo, para
    um pedido feito fora da tela.
    """


class SoAjudanteDeIrmao(ValueError):
    """Pediram "só ajudante" para um irmão, que não faz dupla."""


class DirigenteDeIrma(ValueError):
    """Pediram a marca de dirigente de campo para uma irmã."""


class SuperintendenteDeIrma(ValueError):
    """Pediram a marca de superintendente de circuito para uma irmã."""


class AnciaoDeIrma(ValueError):
    """Pediram a marca de ancião para uma irmã."""


class TemConta(ValueError):
    """A pessoa tem conta de acesso: desativar a conta é o caminho, não apagar."""


class DirigenteFixo(ValueError):
    """Tiraram a marca de quem é o dirigente fixo de um dia de campo."""


# A mesma consulta serve à lista inteira e a uma pessoa só; muda apenas o
# WHERE. As marcas vêm agregadas numa lista por pessoa, para que a lista
# de 30 irmãs seja uma consulta, e não 31.
#
# Vêm **todas** as marcas, inclusive as que não valem agora: quem decide
# o que vale é `_valendo`, em Python, com a lista de partes à mão. Em SQL,
# a regra da fila dos irmãos viraria uma subconsulta difícil de ler.
#
# O FILTER tira o NULL que o LEFT JOIN produz para quem não tem marca
# nenhuma (quem é só ajudante): sem ele, a lista viria `[None]`.
_SELECIONAR = """
    SELECT p.id, p.nome, p.so_ajudante, p.ativa, p.grupo, p.dirigente,
           p.superintendente, p.anciao,
           COALESCE(
               array_agg(f.tipo_de_parte_id)
                   FILTER (WHERE f.tipo_de_parte_id IS NOT NULL),
               '{}'
           )
      FROM pessoa p
      LEFT JOIN pessoa_pode_fazer f ON f.pessoa_id = p.id
"""


def listar() -> list[Pessoa]:
    """Todas as pessoas, ativas e desativadas.

    Em ordem de cadastro, e não alfabética. A ordem alfabética certa em
    português ("Ágata" antes de "Beatriz") depende de uma *collation* que
    a imagem Alpine do PostgreSQL não oferece de forma confiável; quem
    ordena é o front, com `Intl.Collator`, que sabe português.
    """
    with conexao() as conn, conn.cursor() as cursor:
        tipos = cadastro_de_partes.listar_no_cursor(cursor)
        cursor.execute(_SELECIONAR + " GROUP BY p.id ORDER BY p.id")
        return [_pessoa(linha, tipos) for linha in cursor.fetchall()]


def buscar(pessoa_id: int) -> Pessoa | None:
    """Uma pessoa pelo id, ou `None` se não existir."""
    with conexao() as conn, conn.cursor() as cursor:
        return _buscar(cursor, pessoa_id)


def criar(
    nome: str,
    so_ajudante: bool,
    partes: Sequence[int],
    grupo: str = "irma",
    ativa: bool = True,
    dirigente: bool = False,
    superintendente: bool = False,
    anciao: bool = False,
) -> Pessoa:
    """Cadastra uma pessoa e as partes que ela pode fazer."""
    if grupo == "irmao" and so_ajudante:
        raise SoAjudanteDeIrmao("irmão não é só ajudante")
    if dirigente and grupo != "irmao":
        raise DirigenteDeIrma("dirigente de campo é só de irmão")
    if superintendente and grupo != "irmao":
        raise SuperintendenteDeIrma("superintendente de circuito é só de irmão")
    if anciao and grupo != "irmao":
        raise AnciaoDeIrma("ancião é só de irmão")
    with conexao() as conn, conn.cursor() as cursor:
        if superintendente:
            _passar_a_marca_de_superintendente(cursor)
        cursor.execute(
            """
            INSERT INTO pessoa (nome, so_ajudante, grupo, ativa, dirigente,
                                superintendente, anciao)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (nome, so_ajudante, grupo, ativa, dirigente, superintendente, anciao),
        )
        linha = cursor.fetchone()
        if linha is None:  # não acontece com RETURNING, mas o tipo permite
            raise RuntimeError("o INSERT não devolveu o id")
        pessoa_id = int(linha[0])

        # Conferida depois do INSERT, e não antes: se o tipo for inválido,
        # a exceção desfaz o INSERT junto. É o uso que a transação existe
        # para ter.
        _conferir_tipos(cursor, partes, grupo)
        _gravar_partes(cursor, pessoa_id, partes)

        pessoa = _buscar(cursor, pessoa_id)

    if pessoa is None:  # a linha acabou de ser gravada nesta transação
        raise RuntimeError("a pessoa recém-criada não foi encontrada")
    return pessoa


def _passar_a_marca_de_superintendente(
    cursor: psycopg.Cursor[Any], para: int | None = None
) -> None:
    """Só um irmão é superintendente: marcar um tira a marca do atual.

    Na mesma transação de quem recebe a marca, para o índice único nunca ver dois.
    """
    cursor.execute(
        "UPDATE pessoa SET superintendente = false"
        " WHERE superintendente AND id IS DISTINCT FROM %s",
        (para,),
    )


def atualizar(
    pessoa_id: int,
    nome: str,
    so_ajudante: bool,
    ativa: bool,
    partes: Sequence[int],
    dirigente: bool | None = None,
    superintendente: bool | None = None,
    anciao: bool | None = None,
) -> Pessoa | None:
    """Substitui os dados de uma pessoa. Devolve `None` se ela não existir.

    O UPDATE vem primeiro, para que "pessoa inexistente" seja respondido
    antes de "tipo inválido": um id errado é o erro mais fundamental dos
    dois, e é ele que a tela precisa ouvir.

    As partes são **substituídas**, e não somadas -- mas só as que o
    formulário mostra: as ativas e do grupo da pessoa. As outras marcas
    ficam como estão, adormecidas. Se esta função apagasse todas, a
    primeira edição do nome de uma irmã apagaria, calada, a marca de uma
    parte que o dono tirou das irmãs prometendo guardá-la. Dentro da
    transação, ninguém vê o momento em que a pessoa ficou sem parte
    nenhuma -- e, se a gravação das novas falhar, as antigas voltam.

    O grupo não muda: é lido aqui, travando a linha, para conferir as
    partes contra ele.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT grupo, dirigente, superintendente, anciao FROM pessoa"
            " WHERE id = %s FOR UPDATE",
            (pessoa_id,),
        )
        linha = cursor.fetchone()
        if linha is None:
            return None
        grupo = str(linha[0])
        era_dirigente = bool(linha[1])
        # `None` deixa como está: quem não fala de dirigente não o apaga.
        if dirigente is None:
            dirigente = era_dirigente
        if superintendente is None:
            superintendente = bool(linha[2])
        if anciao is None:
            anciao = bool(linha[3])
        if anciao and grupo != "irmao":
            raise AnciaoDeIrma("ancião é só de irmão")
        if superintendente and grupo != "irmao":
            raise SuperintendenteDeIrma("superintendente de circuito é só de irmão")
        if grupo == "irmao" and so_ajudante:
            raise SoAjudanteDeIrmao("irmão não é só ajudante")
        if dirigente and grupo != "irmao":
            raise DirigenteDeIrma("dirigente de campo é só de irmão")
        if era_dirigente and not dirigente:
            cursor.execute(
                "SELECT 1 FROM dirigente_do_dia WHERE pessoa_id = %s", (pessoa_id,)
            )
            if cursor.fetchone() is not None:
                raise DirigenteFixo("dirigente fixo de um dia de campo")
        if superintendente:
            _passar_a_marca_de_superintendente(cursor, pessoa_id)
        cursor.execute(
            """
            UPDATE pessoa
               SET nome = %s, so_ajudante = %s, ativa = %s, dirigente = %s,
                   superintendente = %s, anciao = %s
             WHERE id = %s
            """,
            (nome, so_ajudante, ativa, dirigente, superintendente, anciao, pessoa_id),
        )
        visiveis = _conferir_tipos(cursor, partes, grupo)
        cursor.execute(
            "DELETE FROM pessoa_pode_fazer"
            " WHERE pessoa_id = %s AND tipo_de_parte_id = ANY(%s)",
            (pessoa_id, visiveis),
        )
        _gravar_partes(cursor, pessoa_id, partes)
        return _buscar(cursor, pessoa_id)


@dataclass(frozen=True)
class Impacto:
    """O que some junto com uma pessoa, para a confirmação dizer antes de apagar."""

    partes: int
    ausencias: int
    territorios_feitos: int
    dias_de_campo: int
    # Não é algo que vai junto: é o que impede apagar (ver `apagar`).
    tem_conta: bool


def impacto(pessoa_id: int) -> Impacto | None:
    """O que `apagar` levaria junto, ou `None` se a pessoa não existe."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1 FROM pessoa WHERE id = %s", (pessoa_id,))
        if cursor.fetchone() is None:
            return None
        cursor.execute(
            "SELECT"
            " (SELECT count(*) FROM designacao"
            "   WHERE principal_id = %(id)s OR ajudante_id = %(id)s),"
            " (SELECT count(*) FROM ausencia WHERE pessoa_id = %(id)s),"
            " (SELECT count(*) FROM territorio_feito WHERE dirigente_id = %(id)s),"
            " (SELECT count(*) FROM dirigente_do_dia WHERE pessoa_id = %(id)s),"
            " EXISTS (SELECT 1 FROM usuario WHERE pessoa_id = %(id)s)",
            {"id": pessoa_id},
        )
        linha = cursor.fetchone()
        if linha is None:  # não acontece: o SELECT sempre devolve uma linha
            raise RuntimeError("o banco não devolveu a contagem")
        partes, ausencias, feitos, dias, tem_conta = linha
        return Impacto(int(partes), int(ausencias), int(feitos), int(dias), tem_conta)


# O que aponta para a pessoa com RESTRICT e sai antes dela. As ausências e as
# partes que ela pode fazer saem sozinhas (CASCADE). As designações e o histórico
# importado têm um único arquivo que os escreve (há testes que garantem isso), e
# é ele que os apaga: `designacoes` e `importar_notion`. Cada comando leva só o `id`.
_DEPENDENTES = (
    "DELETE FROM territorio_feito WHERE dirigente_id = %(id)s",
    "DELETE FROM atribuicao WHERE dirigente_id = %(id)s",
    "DELETE FROM dirigente_do_dia WHERE pessoa_id = %(id)s",
    "DELETE FROM escala_do_campo WHERE dirigente_id = %(id)s",
    "DELETE FROM visita WHERE superintendente_id = %(id)s",
)


def apagar(pessoa_id: int) -> bool:
    """Apaga a pessoa **e tudo o que é dela**, numa transação só.

    Leva as partes em que ela aparece (inclusive a da dupla: a parte inteira sai
    do histórico), o histórico importado, o que ela dirigiu no campo, as
    ausências e as marcas de dirigente fixo. É decisão do dono, e a tela confirma
    com a contagem antes. As chaves estrangeiras seguem RESTRICT: quem fala direto
    com o banco continua sem poder apagar uma pessoa com histórico. Devolve `False`
    se a pessoa não existe.

    A conta de acesso **não** vai junto: levanta TemConta. Apagar em silêncio a
    conta de quem entra no sistema seria tirar o acesso de alguém sem querer; o
    caminho é desativar a conta em Usuários (ADR 0017).
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1 FROM pessoa WHERE id = %s FOR UPDATE", (pessoa_id,))
        if cursor.fetchone() is None:
            return False
        cursor.execute("SELECT 1 FROM usuario WHERE pessoa_id = %s", (pessoa_id,))
        if cursor.fetchone() is not None:
            raise TemConta
        # Importação local: o importador usa `pessoas`, e o contrário daria laço.
        from . import designacoes, importar_notion

        designacoes.apagar_da_pessoa(cursor, pessoa_id)
        importar_notion.apagar_da_pessoa(cursor, pessoa_id)
        for comando in _DEPENDENTES:
            cursor.execute(comando, {"id": pessoa_id})
        cursor.execute("DELETE FROM pessoa WHERE id = %s", (pessoa_id,))
        return True


def _buscar(cursor: psycopg.Cursor[Any], pessoa_id: int) -> Pessoa | None:
    """A leitura de uma pessoa, no cursor de quem chamou.

    Receber o cursor é o que deixa `criar` e `atualizar` lerem o que
    gravaram sem sair da transação.
    """
    tipos = cadastro_de_partes.listar_no_cursor(cursor)
    cursor.execute(_SELECIONAR + " WHERE p.id = %s GROUP BY p.id", (pessoa_id,))
    linha = cursor.fetchone()
    return None if linha is None else _pessoa(linha, tipos)


def _conferir_tipos(
    cursor: psycopg.Cursor[Any], partes: Sequence[int], grupo: str
) -> list[int]:
    """Recusa partes que a pessoa não pode ter, e devolve as que o
    formulário dela mostra -- as ativas do grupo dela.

    A chave estrangeira já recusaria um tipo inexistente, mas com um erro
    do banco que precisaria ser traduzido -- e ela não sabe nada de tipo
    **desativado** nem de grupo. Conferir aqui resolve tudo com uma
    mensagem só.

    Para irmão, há uma regra a mais: cada fila vem inteira ou não vem. O
    `FOR SHARE` trava as partes lidas até o fim da transação, e fecha a
    janela de alguém desativar ou mudar uma delas entre esta conferência
    e a gravação.
    """
    cursor.execute(
        """
        SELECT id, ativo, para_irmas, para_irmaos, COALESCE(fila_dos_irmaos, id)
          FROM tipo_de_parte
           FOR SHARE
        """
    )
    abertas = {
        int(id_): int(fila)
        for id_, ativo, para_irmas, para_irmaos, fila in cursor.fetchall()
        if ativo and (para_irmas if grupo == "irma" else para_irmaos)
    }
    pedidas = set(partes)
    if not pedidas <= abertas.keys():
        raise TipoDeParteInvalido(
            "tipo de parte inexistente, desativado ou de outro grupo"
        )
    if grupo == "irmao":
        filas = {abertas[t] for t in pedidas}
        if {t for t, fila in abertas.items() if fila in filas} != pedidas:
            raise FilaIncompleta("as partes de uma fila andam juntas")
    return sorted(abertas)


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


def _valendo(
    marcas: set[int], grupo: str, tipos: Sequence[cadastro_de_partes.TipoDeParte]
) -> tuple[int, ...]:
    """As partes que a pessoa pode fazer agora, na ordem da lista.

    Para irmã, a marca vale se a parte está ativa e é de irmãs. Para irmão,
    vale a **fila**: uma marca numa parte ativa de irmãos traz as outras
    partes ativas da mesma fila. É o que faz "quem faz Discurso faz
    Explicando" valer também para quem foi cadastrado enquanto Explicando
    estava fechada aos irmãos.
    """
    abertas = [t for t in tipos if t.aberta_a(grupo)]
    if grupo == "irma":
        return tuple(t.id for t in abertas if t.id in marcas)
    filas = {t.fila for t in abertas if t.id in marcas}
    return tuple(t.id for t in abertas if t.fila in filas)


def _pessoa(
    linha: tuple[Any, ...], tipos: Sequence[cadastro_de_partes.TipoDeParte]
) -> Pessoa:
    id_, nome, so_ajudante, ativa, grupo = linha[:5]
    dirigente, superintendente, anciao, marcas = linha[5:]
    return Pessoa(
        id=int(id_),
        nome=str(nome),
        so_ajudante=bool(so_ajudante),
        ativa=bool(ativa),
        partes=_valendo({int(m) for m in marcas}, str(grupo), tipos),
        grupo=str(grupo),
        dirigente=bool(dirigente),
        superintendente=bool(superintendente),
        anciao=bool(anciao),
    )
