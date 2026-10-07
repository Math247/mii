"""A semana da visita do superintendente: um modo do campo que se liga e se desliga.

Durante a visita o dono põe à mão os territórios que quiser em cada dia, sem a
fila, e o dirigente de tudo é o superintendente (ADR 0012). Como a campanha, é
uma chave de uma só ativa por vez, e nada acontece sozinho: o dono liga e desliga.

Diferente da campanha, ela **mexe no que está em mãos**:

- ao ligar, o que havia em mãos foi terminado (a tela registra cada feito antes) ou
  fica **pausado**: a atribuição segue aberta, com o mesmo início, e o campo a
  ignora (`pausada`);
- ao desligar, o que a visita deixou em mãos volta para a fila (`interrompida`, sem
  feito: a fila não muda) e o que estava pausado volta a valer. O que foi feito na
  visita a tela registrou antes, como feito normal.

Não há `visita_id` na atribuição: ao ligar tudo o que havia foi terminado ou
pausado, então, ao desligar, toda aberta que não está pausada é da visita.
"""

import datetime
from dataclasses import dataclass

from .banco import conexao
from .campo import _conferir_dirigente


class VisitaEmAndamento(Exception):
    """Já há uma visita em andamento."""


class SemVisita(Exception):
    """Não há visita em andamento."""


class AindaHaEmMaos(Exception):
    """Há território em mãos, e a visita foi ligada sem pausá-lo."""


@dataclass(frozen=True)
class Visita:
    id: int
    superintendente_id: int
    inicio: datetime.date


def atual() -> Visita | None:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT id, superintendente_id, inicio FROM visita WHERE estado = 'ativa'"
        )
        linha = cursor.fetchone()
        if linha is None:
            return None
        return Visita(int(linha[0]), int(linha[1]), linha[2])


def iniciar(inicio: datetime.date, superintendente_id: int, pausar: bool) -> None:
    """Liga a visita. Com `pausar`, o que está em mãos fica pausado.

    Sem `pausar`, a tela já terminou o que havia; se ainda sobrar território em
    mãos, `AindaHaEmMaos`: o de antes não se mistura com o da visita.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1 FROM visita WHERE estado = 'ativa' FOR UPDATE")
        if cursor.fetchone() is not None:
            raise VisitaEmAndamento
        _conferir_dirigente(cursor, superintendente_id)
        if pausar:
            cursor.execute("UPDATE atribuicao SET pausada = true WHERE fim IS NULL")
        else:
            cursor.execute(
                "SELECT 1 FROM atribuicao WHERE fim IS NULL AND NOT pausada LIMIT 1"
            )
            if cursor.fetchone() is not None:
                raise AindaHaEmMaos
        cursor.execute(
            "INSERT INTO visita (superintendente_id, inicio, estado)"
            " VALUES (%s, %s, 'ativa')",
            (superintendente_id, inicio),
        )


def encerrar(fim: datetime.date) -> None:
    """Desliga a visita: o que ficou em mãos volta para a fila, e o pausado volta."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1 FROM visita WHERE estado = 'ativa' FOR UPDATE")
        if cursor.fetchone() is None:
            raise SemVisita
        cursor.execute(
            "UPDATE atribuicao SET fim = GREATEST(%s, inicio),"
            " motivo_do_fim = 'interrompida' WHERE fim IS NULL AND NOT pausada",
            (fim,),
        )
        cursor.execute("UPDATE atribuicao SET pausada = false WHERE pausada")
        cursor.execute(
            "UPDATE visita SET estado = 'encerrada', fim = GREATEST(%s, inicio)"
            " WHERE estado = 'ativa'",
            (fim,),
        )
