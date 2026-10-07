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


class VisitaEmAndamento(Exception):
    """Já há uma visita em andamento."""


class SemVisita(Exception):
    """Não há visita em andamento."""


class AindaHaEmMaos(Exception):
    """Há território em mãos, e a visita foi ligada sem pausá-lo."""


class SemSuperintendente(Exception):
    """Nenhum irmão está marcado como superintendente de circuito."""


@dataclass(frozen=True)
class Visita:
    id: int
    superintendente_id: int
    superintendente_nome: str
    inicio: datetime.date


@dataclass(frozen=True)
class Superintendente:
    id: int
    nome: str


def superintendente() -> Superintendente | None:
    """O irmão marcado como superintendente de circuito, se há."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT id, nome FROM pessoa WHERE superintendente AND ativa")
        linha = cursor.fetchone()
        return None if linha is None else Superintendente(int(linha[0]), str(linha[1]))


def atual() -> Visita | None:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT v.id, v.superintendente_id, p.nome, v.inicio FROM visita v"
            " JOIN pessoa p ON p.id = v.superintendente_id WHERE v.estado = 'ativa'"
        )
        linha = cursor.fetchone()
        if linha is None:
            return None
        return Visita(int(linha[0]), int(linha[1]), str(linha[2]), linha[3])


def iniciar(inicio: datetime.date, pausar: bool) -> None:
    """Liga a visita, com o irmão marcado como superintendente de circuito.

    Com `pausar`, o que está em mãos fica pausado. Sem `pausar`, a tela já terminou o
    que havia; se ainda sobrar território em mãos, `AindaHaEmMaos`: o de antes não se
    mistura com o da visita. Sem superintendente marcado, `SemSuperintendente`.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1 FROM visita WHERE estado = 'ativa' FOR UPDATE")
        if cursor.fetchone() is not None:
            raise VisitaEmAndamento
        cursor.execute("SELECT id FROM pessoa WHERE superintendente AND ativa")
        marcado = cursor.fetchone()
        if marcado is None:
            raise SemSuperintendente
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
            (int(marcado[0]), inicio),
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
