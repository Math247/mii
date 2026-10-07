"""Leitura e escrita da tabela `evento`: as exceções da semana da reunião."""

import datetime
from dataclasses import dataclass

from .banco import conexao


class SemanaComPartes(Exception):
    """A semana já tem designações, e não pode virar "sem reunião"."""


@dataclass(frozen=True)
class Evento:
    semana: datetime.date
    tipo: str
    dia: datetime.date | None
    descricao: str | None
    # A semana é a da visita do superintendente (ADR 0015).
    visita: bool


def _evento(linha: tuple[object, ...]) -> Evento:
    return Evento(
        semana=linha[0],  # type: ignore[arg-type]
        tipo=str(linha[1]),
        dia=linha[2],  # type: ignore[arg-type]
        descricao=None if linha[3] is None else str(linha[3]),
        visita=bool(linha[4]),
    )


def listar(de: datetime.date, ate: datetime.date) -> list[Evento]:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT semana, tipo, dia, descricao, visita FROM evento
            WHERE semana BETWEEN %s AND %s ORDER BY semana
            """,
            (de, ate),
        )
        return [_evento(linha) for linha in cursor.fetchall()]


def gravar(
    semana: datetime.date,
    tipo: str,
    dia: datetime.date | None,
    descricao: str | None,
    visita: bool = False,
) -> Evento:
    """Cria ou troca a exceção da semana."""
    with conexao() as conn, conn.cursor() as cursor:
        if tipo == "sem_reuniao":
            # Dias da semana de segunda a domingo, em volta da quarta.
            cursor.execute(
                "SELECT 1 FROM designacao WHERE data BETWEEN %s AND %s LIMIT 1",
                (
                    semana - datetime.timedelta(days=2),
                    semana + datetime.timedelta(days=4),
                ),
            )
            if cursor.fetchone() is not None:
                raise SemanaComPartes
        cursor.execute(
            """
            INSERT INTO evento (semana, tipo, dia, descricao, visita)
            VALUES (%s, %s, %s, %s, %s)
            ON CONFLICT (semana) DO UPDATE
                SET tipo = EXCLUDED.tipo, dia = EXCLUDED.dia,
                    descricao = EXCLUDED.descricao, visita = EXCLUDED.visita
            RETURNING semana, tipo, dia, descricao, visita
            """,
            (semana, tipo, dia, descricao, visita),
        )
        linha = cursor.fetchone()
    if linha is None:  # não acontece com RETURNING, mas o tipo permite
        raise RuntimeError("o banco não devolveu o evento gravado")
    return _evento(linha)


def apagar(semana: datetime.date) -> bool:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM evento WHERE semana = %s", (semana,))
        return cursor.rowcount > 0
