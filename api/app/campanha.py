"""A campanha: um período em que o campo trabalha em outro ritmo.

A campanha **não pausa nada** e **não tem regra de fila própria** (ADR 0010). Os
territórios ainda não feitos desde o início dela já vêm primeiro, porque a fila é
do feito há mais tempo ao feito há menos, e quem não foi feito desde o início foi
feito antes, ou nunca. O que está em mãos continua em mãos, e acabando a campanha
não há nada a desfazer. Aqui só se guarda quando ela começou e acabou, para a
tela dizer quantos territórios já foram cobertos desde o início.

O dono encerra a campanha. Se a data prevista passa, a tela avisa, mas
nada acontece sozinho: encerrar mexe em dados, e uma leitura não deve
fazê-lo.
"""

import datetime
from dataclasses import dataclass

from .banco import conexao


class CampanhaEmAndamento(Exception):
    """Já há uma campanha em andamento."""


class SemCampanha(Exception):
    """Não há campanha em andamento."""


@dataclass(frozen=True)
class Campanha:
    id: int
    nome: str | None
    inicio: datetime.date
    fim_previsto: datetime.date


def atual() -> Campanha | None:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT id, nome, inicio, fim_previsto FROM campanha WHERE estado = 'ativa'"
        )
        linha = cursor.fetchone()
        if linha is None:
            return None
        return Campanha(int(linha[0]), linha[1], linha[2], linha[3])


def iniciar(
    inicio: datetime.date, fim_previsto: datetime.date, nome: str | None
) -> None:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1 FROM campanha WHERE estado = 'ativa' FOR UPDATE")
        if cursor.fetchone() is not None:
            raise CampanhaEmAndamento
        cursor.execute(
            "INSERT INTO campanha (nome, inicio, fim_previsto) VALUES (%s, %s, %s)",
            (nome, inicio, fim_previsto),
        )


def encerrar(data: datetime.date) -> None:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE campanha SET estado = 'encerrada', fim = GREATEST(%s, inicio)"
            " WHERE estado = 'ativa'",
            (data,),
        )
        if cursor.rowcount == 0:
            raise SemCampanha
