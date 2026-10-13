"""A visita do superintendente: um modo de quarta a domingo, de uma só ativa por vez.

Durante a visita o dono põe à mão os territórios que quiser de quarta a domingo, sem a
fila, e o dirigente é o superintendente (ADR 0012). A terça segue normal. A visita
**liga sozinha** na semana de um evento marcado como visita (ADR 0015) e acaba em
"Fechar a semana" (ADR 0016): o dono não tem chave para ligar nem para desligar.

Diferente da campanha, ela **mexe no que está em mãos**:

- ao ligar, o que havia em mãos fica **pausado**: a atribuição segue aberta, com o
  mesmo início, e o campo a ignora (`pausada`);
- ao desligar, o que a visita deixou em mãos volta para a fila (`interrompida`, sem
  feito: a fila não muda) e o que estava pausado volta a valer. O que foi feito na
  visita a tela registrou antes, como feito normal.

Não há `visita_id` na atribuição: ao ligar tudo o que havia foi terminado ou
pausado, então, ao desligar, toda aberta que não está pausada é da visita.
"""

import datetime
from dataclasses import dataclass

import psycopg

from .banco import conexao
from .campo import conferir_semana_aberta


class VisitaEmAndamento(Exception):
    """Já há uma visita em andamento."""


class SemVisita(Exception):
    """Não há visita em andamento."""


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


def iniciar(inicio: datetime.date) -> None:
    """Liga a visita, com o irmão marcado como superintendente de circuito.

    O que está em mãos e **começou antes da visita** fica pausado até ela acabar; o que
    já começa nela (preenchido com antecedência pelo dono) não é tocado. Só quem liga é
    `ligar_a_da_semana`, a partir do evento marcado como visita (ADR 0015): não há
    chave para o dono. Sem superintendente marcado, `SemSuperintendente`.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1 FROM visita WHERE estado = 'ativa' FOR UPDATE")
        if cursor.fetchone() is not None:
            raise VisitaEmAndamento
        cursor.execute("SELECT id FROM pessoa WHERE superintendente AND ativa")
        marcado = cursor.fetchone()
        if marcado is None:
            raise SemSuperintendente
        cursor.execute(
            "UPDATE atribuicao SET pausada = true"
            " WHERE fim IS NULL AND inicio < %s AND dia_da_semana BETWEEN 3 AND 7",
            (inicio,),
        )
        cursor.execute(
            "INSERT INTO visita (superintendente_id, inicio, estado)"
            " VALUES (%s, %s, 'ativa')",
            (int(marcado[0]), inicio),
        )


def ligar_a_da_semana(hoje: datetime.date | None = None) -> bool:
    """Liga a visita se hoje cai na semana de um evento marcado como visita (ADR 0015).

    A visita vai da quarta ao domingo da semana do evento. O que estava em mãos nessas
    saídas fica **pausado**, o padrão de quem liga à mão; os outros dias seguem normais.
    Não faz nada se já há visita em andamento, se ninguém está marcado como
    superintendente, ou se a visita daquela semana já foi ligada e encerrada antes.
    Devolve se ligou.

    O "hoje" é o de São Paulo (`meu_campo.hoje`), e não o `CURRENT_DATE` do banco, que
    está em UTC: com ele, a visita ligava às 21h da terça (ADR 0023).
    """
    # Dentro da função: `meu_campo` importa este módulo, e no topo seria um ciclo.
    from . import meu_campo

    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT semana - 2 FROM evento WHERE visita"
            " AND %s BETWEEN semana AND semana + 4",
            (hoje or meu_campo.hoje(),),
        )
        achada = cursor.fetchone()
    if achada is None:
        return False
    segunda: datetime.date = achada[0]
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT 1 FROM visita WHERE inicio BETWEEN %s AND %s",
            (segunda, segunda + datetime.timedelta(days=6)),
        )
        if cursor.fetchone() is not None:
            return False
    try:
        iniciar(segunda)
    except (VisitaEmAndamento, SemSuperintendente, psycopg.errors.UniqueViolation):
        # Já ligada (também por uma leitura ao mesmo tempo), ou sem a quem dar a visita.
        return False
    return True


def encerrar(fim: datetime.date) -> None:
    """Desliga a visita: o que ficou em mãos volta para a fila, e o pausado volta."""
    with conexao() as conn, conn.cursor() as cursor:
        conferir_semana_aberta(cursor, fim)
        cursor.execute("SELECT inicio FROM visita WHERE estado = 'ativa' FOR UPDATE")
        visita_ativa = cursor.fetchone()
        if visita_ativa is None:
            raise SemVisita
        segunda = visita_ativa[0] - datetime.timedelta(
            days=visita_ativa[0].isoweekday() - 1
        )
        cursor.execute(
            "UPDATE atribuicao SET fim = GREATEST(%s, inicio),"
            " motivo_do_fim = 'interrompida'"
            " WHERE fim IS NULL AND NOT pausada AND dia_da_semana BETWEEN 3 AND 7"
            " AND inicio BETWEEN %s + 2 AND %s + 6",
            (fim, segunda, segunda),
        )
        cursor.execute("UPDATE atribuicao SET pausada = false WHERE pausada")
        cursor.execute(
            "UPDATE visita SET estado = 'encerrada', fim = GREATEST(%s, inicio)"
            " WHERE estado = 'ativa'",
            (fim,),
        )
