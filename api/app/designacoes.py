"""Leitura e escrita das designações, e o que se calcula a partir delas.

Uma designação é o fato "nesta data, nesta parte, esta foi a principal e
esta a ajudante". Tudo o que a página de uma irmã mostra -- com quem ela
já fez, quantas partes de cada tipo, qual foi a última -- é **calculado**
daqui a cada leitura, e nunca guardado. Guardar seria voltar à matriz do
Notion: um dado derivado que alguém precisa lembrar de atualizar.

**A semana é a unidade de escrita.** Não há rota para gravar uma parte
solta: a tela manda a semana inteira, e ela substitui o que havia naquela
data. É isso que torna simples duas coisas que seriam difíceis parte a
parte -- corrigir uma semana registrada errada, e garantir que ninguém
faça duas partes na mesma reunião.
"""

import datetime
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any, Literal

import psycopg

from .banco import conexao

# Primeira metade da chave da trava de semana. A trava do PostgreSQL é
# identificada por um par de números, e este primeiro diz "é uma trava de
# semana do Mii" -- para não colidir com outra trava que um dia use o
# mesmo segundo número para outra coisa.
_TRAVA_DE_SEMANA = 247


@dataclass(frozen=True)
class Parte:
    """Uma parte de uma semana.

    `principal_substituta` e `ajudante_substituta` dizem que aquela pessoa
    só cobriu a parte de outra. A fila ignora essa participação; o par e a
    contagem, não.

    `ajudante_id` é `None` na parte de irmão, que é de uma pessoa só. O
    irmão fica em `principal_id`: a coluna diz "quem fez a parte", e é ela
    que a contagem e a última parte já leem.
    """

    tipo_de_parte_id: int
    principal_id: int
    ajudante_id: int | None
    principal_substituta: bool = False
    ajudante_substituta: bool = False


@dataclass(frozen=True)
class UltimaParte:
    """A parte mais recente de alguém.

    `tipo_de_parte_id` é a parte que foi, para a página do irmão dizer
    "— Discurso". A fila não o usa, e por isso ele é opcional.
    """

    data: datetime.date
    papel: Literal["principal", "ajudante"]
    tipo_de_parte_id: int | None = None


@dataclass(frozen=True)
class Historico:
    """O que a página de uma irmã mostra, calculado das designações.

    - `contagem`: quantas partes de cada tipo ela fez **como principal**
      (só os tipos com pelo menos uma; quem mostra o zero é a tela);
    - `ultima`: a parte mais recente que conta para a fila, em qualquer
      papel -- sem as que ela só cobriu;
    - `ultima_substituicao`: a parte mais recente em que ela só cobriu
      outra irmã, para a página dizer que ela existe;
    - `substituicoes_depois`: quantas ela cobriu depois da `ultima`;
    - `ajudantes`: quem já foi ajudante dela -- a direção do par importa.
    """

    contagem: dict[int, int]
    ultima: UltimaParte | None
    ajudantes: tuple[int, ...]
    ultima_substituicao: UltimaParte | None = None
    substituicoes_depois: int = 0


class PessoaInexistente(ValueError):
    """Uma das pessoas pedidas não está cadastrada."""


class TipoInexistente(ValueError):
    """Um dos tipos de parte pedidos não existe."""


class ParteIncoerente(ValueError):
    """A parte não combina com o grupo de quem está nela.

    O irmão faz a parte sozinho; a irmã faz em dupla, com outra irmã. Não
    é regra de rodízio, que cede: é a forma do dado. Uma parte de irmão
    com ajudante, ou uma dupla com um irmão, não é uma escolha que o dono
    possa fazer na tela -- só chega por um pedido feito fora dela.

    `codigo` é o motivo que a rota devolve.
    """

    def __init__(self, codigo: str) -> None:
        super().__init__(codigo)
        self.codigo = codigo


def buscar_semana(data: datetime.date) -> list[Parte]:
    """As partes registradas numa data, na ordem em que foram gravadas."""
    with conexao() as conn, conn.cursor() as cursor:
        return _buscar_semana(cursor, data)


def substituir_semana(
    data: datetime.date, partes: Sequence[Parte]
) -> tuple[int, list[Parte]]:
    """Grava a semana inteira, no lugar do que houvesse naquela data.

    Uma lista vazia apaga o registro da semana. Devolve quantas partes a
    semana tinha antes, para quem chamou poder registrar o que mudou, e as
    partes como ficaram.

    **A trava.** Duas gravações da mesma semana ao mesmo tempo -- dois
    administradores, ou um duplo clique que escapou -- poderiam se
    intercalar: as duas apagam a semana antiga, as duas gravam, e a semana
    fica com as partes das duas, com alguém fazendo duas partes na mesma
    noite. `pg_advisory_xact_lock` faz a segunda esperar a primeira
    terminar, e é solta sozinha no fim da transação.

    As pessoas precisam existir, mas não precisam estar **ativas**:
    corrigir uma semana antiga tem de funcionar mesmo que uma das irmãs
    tenha sido desativada depois. É a tela que oferece só as ativas.

    **A Leitura da Bíblia é gravada primeiro**, e as outras partes na ordem
    em que vieram. A ordem da semana é a das linhas (`ORDER BY id`), e a
    regra mora aqui, no único caminho de escrita, e não na tela: um pedido
    feito por outro caminho também a respeita.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT pg_advisory_xact_lock(%s, %s)",
            (_TRAVA_DE_SEMANA, data.toordinal()),
        )
        primeiras = _conferir(cursor, partes)
        # `sorted` é estável: entre as que não são a Leitura, a ordem de
        # quem pediu fica.
        partes = sorted(partes, key=lambda p: p.tipo_de_parte_id not in primeiras)
        cursor.execute("DELETE FROM designacao WHERE data = %s", (data,))
        antes = cursor.rowcount
        if partes:
            cursor.executemany(
                """
                INSERT INTO designacao
                    (data, tipo_de_parte_id, principal_id, ajudante_id,
                     principal_substituta, ajudante_substituta)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                [
                    (
                        data,
                        p.tipo_de_parte_id,
                        p.principal_id,
                        p.ajudante_id,
                        p.principal_substituta,
                        p.ajudante_substituta,
                    )
                    for p in partes
                ],
            )
        return antes, _buscar_semana(cursor, data)


def historico(pessoa_id: int) -> Historico | None:
    """O histórico de uma pessoa, ou `None` se ela não existir.

    São quatro consultas pequenas numa conexão só -- a existência da
    pessoa e as três perguntas da página --, em vez de uma consulta grande:
    separadas, cada uma é fácil de ler e de conferir.

    **Duas fontes.** O que foi registrado no Mii (`designacao`) e o que
    veio do Notion (`historico_importado_*`). A contagem soma as duas; os
    ajudantes são a união das duas. A última parte vem só das designações,
    porque o Notion nunca soube datas.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1 FROM pessoa WHERE id = %s", (pessoa_id,))
        if cursor.fetchone() is None:
            return None

        cursor.execute(
            """
            SELECT tipo_de_parte_id, sum(n)
              FROM (
                    SELECT tipo_de_parte_id, count(*) AS n
                      FROM designacao
                     WHERE principal_id = %s
                     GROUP BY tipo_de_parte_id
                    UNION ALL
                    SELECT tipo_de_parte_id, quantidade
                      FROM historico_importado_contagem
                     WHERE pessoa_id = %s
                   ) AS as_duas_fontes
             GROUP BY tipo_de_parte_id
            """,
            (pessoa_id, pessoa_id),
        )
        contagem = {int(tipo): int(n) for tipo, n in cursor.fetchall()}

        # Em qualquer papel. Pela API, numa mesma data ela só tem um papel e
        # não há empate; o `id` no ORDER BY desempata mesmo assim, para a
        # resposta não depender da sorte se a premissa um dia falhar.
        #
        # Sem as partes em que ela só cobriu outra irmã: a "última parte" da
        # página é a do rodízio, e a fila ignora a substituição. As duas
        # telas não podem discordar sobre a mesma irmã.
        cursor.execute(
            """
            SELECT data,
                   CASE WHEN principal_id = %s THEN 'principal' ELSE 'ajudante' END,
                   tipo_de_parte_id
              FROM designacao
             WHERE (principal_id = %s AND NOT principal_substituta)
                OR (ajudante_id = %s AND NOT ajudante_substituta)
             ORDER BY data DESC, id DESC
             LIMIT 1
            """,
            (pessoa_id, pessoa_id, pessoa_id),
        )
        ultima = _ultima_parte(cursor.fetchone())

        # UNION, e não UNION ALL: o mesmo par pode estar nas duas fontes
        # -- marcado no Notion e registrado de novo no Mii --, e a pergunta
        # é só "já foi ajudante dela?".
        # A parte de irmão não tem ajudante, e não forma par.
        cursor.execute(
            """
            SELECT ajudante_id FROM designacao
             WHERE principal_id = %s AND ajudante_id IS NOT NULL
            UNION
            SELECT ajudante_id FROM historico_importado_par WHERE principal_id = %s
            ORDER BY ajudante_id
            """,
            (pessoa_id, pessoa_id),
        )
        ajudantes = tuple(int(linha[0]) for linha in cursor.fetchall())

        # Sem esta, a página mostraria uma "última parte" antiga, e o dono
        # acharia que a substituição se perdeu. A tela só a mostra quando
        # ela é mais nova que a última parte de verdade.
        cursor.execute(
            """
            SELECT data,
                   CASE WHEN principal_id = %s THEN 'principal' ELSE 'ajudante' END,
                   tipo_de_parte_id
              FROM designacao
             WHERE (principal_id = %s AND principal_substituta)
                OR (ajudante_id = %s AND ajudante_substituta)
             ORDER BY data DESC, id DESC
             LIMIT 1
            """,
            (pessoa_id, pessoa_id, pessoa_id),
        )
        substituicao = _ultima_parte(cursor.fetchone())

        # Quantas vieram depois da última parte de verdade: é o que a página
        # diz ("cobriu 2 partes, a mais recente em..."). Sem última parte,
        # contam todas.
        cursor.execute(
            """
            SELECT count(*)
              FROM designacao
             WHERE ((principal_id = %s AND principal_substituta)
                 OR (ajudante_id = %s AND ajudante_substituta))
               AND data > %s
            """,
            (pessoa_id, pessoa_id, ultima.data if ultima else datetime.date.min),
        )
        contada = cursor.fetchone()
        depois = int(contada[0]) if contada else 0

    return Historico(
        contagem=contagem,
        ultima=ultima,
        ajudantes=ajudantes,
        ultima_substituicao=substituicao,
        substituicoes_depois=depois,
    )


def _ultima_parte(linha: tuple[Any, ...] | None) -> UltimaParte | None:
    if linha is None:
        return None
    return UltimaParte(data=linha[0], papel=linha[1], tipo_de_parte_id=int(linha[2]))


def _buscar_semana(cursor: psycopg.Cursor[Any], data: datetime.date) -> list[Parte]:
    cursor.execute(
        """
        SELECT tipo_de_parte_id, principal_id, ajudante_id,
               principal_substituta, ajudante_substituta
          FROM designacao
         WHERE data = %s
         ORDER BY id
        """,
        (data,),
    )
    return [
        Parte(
            tipo_de_parte_id=int(t),
            principal_id=int(p),
            ajudante_id=None if a is None else int(a),
            principal_substituta=bool(ps),
            ajudante_substituta=bool(as_),
        )
        for t, p, a, ps, as_ in cursor.fetchall()
    ]


def _conferir(cursor: psycopg.Cursor[Any], partes: Sequence[Parte]) -> set[int]:
    """Recusa pessoas e tipos que não existem, e partes incoerentes.

    As chaves estrangeiras já recusariam quem não existe, mas com um erro
    do banco que teria de ser traduzido. Conferindo aqui, a resposta diz
    qual das coisas estava errada.

    O grupo de quem está na parte decide a forma dela: irmão sozinho, irmã
    com ajudante irmã. O grupo **da parte** não é conferido, de propósito:
    uma parte pode deixar de ser de irmãs depois (Parte 20), e corrigir
    uma semana antiga, feita quando ela ainda era, tem de continuar
    funcionando.

    Devolve as partes que vêm primeiro na semana (a Leitura).
    """
    if not partes:
        return set()

    pessoas = {p.principal_id for p in partes} | {
        p.ajudante_id for p in partes if p.ajudante_id is not None
    }
    cursor.execute("SELECT id, grupo FROM pessoa WHERE id = ANY(%s)", (list(pessoas),))
    grupo = {int(i): g for i, g in cursor.fetchall()}
    if len(grupo) != len(pessoas):
        raise PessoaInexistente("pessoa não cadastrada")

    tipos = {p.tipo_de_parte_id for p in partes}
    cursor.execute(
        "SELECT id, primeira FROM tipo_de_parte WHERE id = ANY(%s)", (list(tipos),)
    )
    primeira = {int(i): bool(p) for i, p in cursor.fetchall()}
    if len(primeira) != len(tipos):
        raise TipoInexistente("tipo de parte inexistente")

    for p in partes:
        if grupo[p.principal_id] == "irmao":
            if p.ajudante_id is not None:
                raise ParteIncoerente("irmao_com_ajudante")
        elif p.ajudante_id is None:
            raise ParteIncoerente("ajudante_obrigatoria")
        elif grupo[p.ajudante_id] != "irma":
            raise ParteIncoerente("ajudante_de_outro_grupo")
    return {i for i, e_primeira in primeira.items() if e_primeira}


def apagar_da_pessoa(cursor: psycopg.Cursor[Any], pessoa_id: int) -> None:
    """Tira do histórico as partes em que a pessoa aparece, quando ela é apagada.

    A parte inteira sai, inclusive a da dupla dela: a designação é uma linha só
    (principal e ajudante), e sem uma das duas ela não existe. Quem chama é
    `pessoas.apagar`, na mesma transação.
    """
    cursor.execute(
        "DELETE FROM designacao WHERE principal_id = %(id)s OR ajudante_id = %(id)s",
        {"id": pessoa_id},
    )
