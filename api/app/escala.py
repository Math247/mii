"""A escala do campo: quem dirige e qual a casa, por data (ADR 0014).

O dono monta o mês olhando o calendário. A escala é guardada por **lugar** (a
data e a posição nela), como o "sem saída": existe antes de haver território e
vale para todos os territórios que a saída levar.

Escala vazia não é erro. Sem ela a tela volta ao jeito de antes (os dirigentes
fixos do dia, ou ninguém): o sistema propõe e não trava.
"""

import datetime
from dataclasses import dataclass, field
from typing import Any

import psycopg

from .banco import conexao
from .campo import (
    SaidaInvalida,
    _conferir_dirigente,
    conferir_semana_aberta,
    junto_com_as_marcadas,
    sem_saida_pela_casa,
)

LIMITE_DE_DIAS = 62


class IntervaloInvalido(ValueError):
    """O intervalo é de trás para frente ou passa do limite."""


@dataclass(frozen=True)
class DaEscala:
    data: datetime.date
    posicao: int
    dirigente_id: int | None
    saida_id: int | None


@dataclass(frozen=True)
class DoLugar:
    """Um território dado a um lugar, em mãos ou já entregue."""

    atribuicao_id: int
    territorio_id: int
    data: datetime.date
    posicao: int
    saida_id: int | None
    em_maos: bool


@dataclass(frozen=True)
class Calendario:
    escala: list[DaEscala]
    sem_saida: list[tuple[datetime.date, int]]
    territorios: list[DoLugar]
    # As segundas-feiras das semanas com visita do superintendente (Eventos).
    semanas_de_visita: list[datetime.date]
    # Dos lugares em `sem_saida`, os que a casa única do dia derrubou (lugar -> casa).
    sem_saida_pela_casa: dict[tuple[datetime.date, int], int] = field(
        default_factory=dict
    )


def listar(de: datetime.date, ate: datetime.date) -> Calendario:
    """A escala, as marcas de sem saída e os territórios de cada lugar no intervalo.

    O território de um lugar é a atribuição cujo `inicio` é a data do lugar (o dia
    em que o dirigente sai ao campo, ADR 0013). O pausado pela visita fica de fora.
    `semanas_de_visita` são as segundas das semanas que tocam o intervalo e foram
    marcadas como visita em Eventos (ADR 0015).
    """
    if ate < de or (ate - de).days >= LIMITE_DE_DIAS:
        raise IntervaloInvalido
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT data, posicao, dirigente_id, saida_id FROM escala_do_campo"
            " WHERE data BETWEEN %s AND %s ORDER BY data, posicao",
            (de, ate),
        )
        escala = [
            DaEscala(
                f[0],
                int(f[1]),
                None if f[2] is None else int(f[2]),
                None if f[3] is None else int(f[3]),
            )
            for f in cursor.fetchall()
        ]
        cursor.execute(
            "SELECT data, posicao FROM lugar_sem_saida"
            " WHERE data BETWEEN %s AND %s ORDER BY data, posicao",
            (de, ate),
        )
        marcadas = [(f[0], int(f[1])) for f in cursor.fetchall()]
        pela_casa = sem_saida_pela_casa(cursor, de, ate)
        sem_saida = junto_com_as_marcadas(marcadas, pela_casa)
        cursor.execute(
            "SELECT id, territorio_id, inicio, posicao, saida_id, fim IS NULL"
            " FROM atribuicao WHERE NOT pausada AND inicio BETWEEN %s AND %s"
            " AND motivo_do_fim IS DISTINCT FROM 'interrompida'"
            " ORDER BY inicio, posicao, id",
            (de, ate),
        )
        territorios = [
            DoLugar(
                int(f[0]),
                int(f[1]),
                f[2],
                int(f[3]),
                None if f[4] is None else int(f[4]),
                bool(f[5]),
            )
            for f in cursor.fetchall()
        ]
        cursor.execute(
            "SELECT semana - 2 FROM evento WHERE visita"
            " AND semana - 2 BETWEEN %s AND %s ORDER BY semana",
            (de - datetime.timedelta(days=6), ate),
        )
        semanas_de_visita = [f[0] for f in cursor.fetchall()]
    return Calendario(escala, sem_saida, territorios, semanas_de_visita, pela_casa)


def _conferir_lugar(
    cursor: psycopg.Cursor[Any], data: datetime.date, posicao: int
) -> None:
    cursor.execute(
        "SELECT 1 FROM saida_de_campo"
        " WHERE dia_da_semana = %s AND posicao = %s AND ativa",
        (data.isoweekday(), posicao),
    )
    if cursor.fetchone() is None:
        raise SaidaInvalida


def gravar(
    data: datetime.date,
    posicao: int,
    dirigente_id: int | None,
    saida_id: int | None,
) -> None:
    """Grava quem dirige e a casa do lugar. Os dois vazios apagam a linha.

    O lugar precisa ter saída ativa no dia da semana da data, e a casa tem de ser
    uma saída ativa desse mesmo dia e posição (`SaidaInvalida`). O dirigente passa
    pela mesma conferência do "Terminou" (`NaoEDirigente`).
    """
    with conexao() as conn, conn.cursor() as cursor:
        conferir_semana_aberta(cursor, data)
        _conferir_lugar(cursor, data, posicao)
        if saida_id is not None:
            cursor.execute(
                "SELECT 1 FROM saida_de_campo"
                " WHERE id = %s AND dia_da_semana = %s AND posicao = %s AND ativa",
                (saida_id, data.isoweekday(), posicao),
            )
            if cursor.fetchone() is None:
                raise SaidaInvalida
        if dirigente_id is not None:
            _conferir_dirigente(cursor, dirigente_id)
        if dirigente_id is None and saida_id is None:
            cursor.execute(
                "DELETE FROM escala_do_campo WHERE data = %s AND posicao = %s",
                (data, posicao),
            )
            return
        cursor.execute(
            "INSERT INTO escala_do_campo (data, posicao, dirigente_id, saida_id)"
            " VALUES (%s, %s, %s, %s)"
            " ON CONFLICT (data, posicao) DO UPDATE"
            " SET dirigente_id = EXCLUDED.dirigente_id, saida_id = EXCLUDED.saida_id",
            (data, posicao, dirigente_id, saida_id),
        )


def apagar(data: datetime.date, posicao: int) -> None:
    with conexao() as conn, conn.cursor() as cursor:
        conferir_semana_aberta(cursor, data)
        cursor.execute(
            "DELETE FROM escala_do_campo WHERE data = %s AND posicao = %s",
            (data, posicao),
        )
