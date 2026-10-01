"""As ausências de cada pessoa: de uma data a outra, as duas inclusivas.

Enquanto está ausente, a pessoa não é sugerida. Na escolha manual, a tela
avisa e aceita: o sistema sinaliza, nunca bloqueia. Por isso nada aqui
impede de gravar uma semana com quem está ausente -- a ausência é
informação para a sugestão e para a tela, e não uma trava.

Não há motivo guardado, de propósito: pode ser de saúde, e dado que não
se guarda não vaza.
"""

import datetime
from collections.abc import Iterable
from dataclasses import dataclass
from itertools import groupby
from typing import Any

import psycopg

from .banco import conexao


@dataclass(frozen=True)
class Ausencia:
    id: int
    pessoa_id: int
    inicio: datetime.date
    fim: datetime.date


class PessoaInexistente(ValueError):
    """A pessoa pedida não está cadastrada."""


def listar(pessoa_id: int) -> list[Ausencia] | None:
    """As ausências de uma pessoa, da mais antiga para a mais nova.

    `None` se a pessoa não existir -- para a rota distinguir "não há
    ausências" de "não há essa pessoa".
    """
    with conexao() as conn, conn.cursor() as cursor:
        if not _existe(cursor, pessoa_id):
            return None
        cursor.execute(
            """
            SELECT id, pessoa_id, inicio, fim
              FROM ausencia
             WHERE pessoa_id = %s
             ORDER BY inicio, fim, id
            """,
            (pessoa_id,),
        )
        return [_ausencia(linha) for linha in cursor.fetchall()]


def criar(pessoa_id: int, inicio: datetime.date, fim: datetime.date) -> Ausencia:
    """Grava uma ausência e a devolve, lida na mesma transação.

    Conferir a pessoa antes, e não esperar a chave estrangeira recusar, é o
    que deixa a rota responder "pessoa não encontrada" em vez de um erro
    genérico do banco. `fim >= inicio` quem garante é a rota; o CHECK do
    banco é a segunda defesa.
    """
    with conexao() as conn, conn.cursor() as cursor:
        if not _existe(cursor, pessoa_id):
            raise PessoaInexistente(pessoa_id)
        cursor.execute(
            """
            INSERT INTO ausencia (pessoa_id, inicio, fim)
            VALUES (%s, %s, %s)
            RETURNING id, pessoa_id, inicio, fim
            """,
            (pessoa_id, inicio, fim),
        )
        linha = cursor.fetchone()
        if linha is None:  # não acontece com RETURNING, mas o tipo permite
            raise RuntimeError("o INSERT não devolveu a ausência")
        return _ausencia(linha)


def apagar(pessoa_id: int, ausencia_id: int) -> bool:
    """Apaga uma ausência daquela pessoa. `False` se não houver.

    A pessoa entra no WHERE, e não só o id da ausência: uma rota
    `/pessoas/7/ausencias/12` não pode apagar a ausência 12 se ela for de
    outra pessoa. Sem isso, o endereço mentiria sobre o que apaga.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "DELETE FROM ausencia WHERE id = %s AND pessoa_id = %s",
            (ausencia_id, pessoa_id),
        )
        return cursor.rowcount == 1


def ausentes_na_data(data: datetime.date) -> dict[int, datetime.date]:
    """`ausentes_em`, com uma conexão própria.

    É a pergunta da lista de irmãos, que não passa pela fila: a fila é das
    irmãs, e as dos irmãos têm rota própria (`/api/filas-dos-irmaos`).
    """
    with conexao() as conn, conn.cursor() as cursor:
        return ausentes_em(cursor, data)


def ausentes_em(
    cursor: psycopg.Cursor[Any], data: datetime.date
) -> dict[int, datetime.date]:
    """Quem está ausente na data, com o último dia do período contínuo.

    "Contínuo" quer dizer: se uma ausência termina num dia e outra começa no
    seguinte (ou elas se sobrepõem), o "até" é o fim da segunda. Uma de 05
    a 12 e outra de 13 a 20 dizem "ausente até 20": "até 12" seria verdade
    no registro e mentira na vida. Um dia de intervalo quebra o período.

    A conta é feita aqui, em Python, sobre as ausências que ainda não
    terminaram: são poucas, e a regra fica legível. Em SQL ela viraria uma
    consulta recursiva para responder a mesma pergunta.
    """
    cursor.execute(
        """
        SELECT pessoa_id, inicio, fim
          FROM ausencia
         WHERE fim >= %s
         ORDER BY pessoa_id, inicio, fim
        """,
        (data,),
    )
    resultado: dict[int, datetime.date] = {}
    for pessoa_id, linhas in groupby(cursor.fetchall(), key=lambda linha: linha[0]):
        ate: datetime.date | None = None
        for _, inicio, fim in linhas:
            if ate is None:
                # Em ordem de início: a primeira que ainda não terminou e já
                # começou cobre a data. Se ela começa depois, nenhuma cobre.
                if inicio > data:
                    break
                ate = fim
            # A diferença, e não `ate + 1 dia`: somar um dia a 31/12/9999
            # estoura, e uma data digitada errada derrubaria a fila de todas.
            elif (inicio - ate).days <= 1:
                ate = max(ate, fim)
            else:
                break
        if ate is not None:
            resultado[int(pessoa_id)] = ate
    return resultado


def _existe(cursor: psycopg.Cursor[Any], pessoa_id: int) -> bool:
    cursor.execute("SELECT 1 FROM pessoa WHERE id = %s", (pessoa_id,))
    return cursor.fetchone() is not None


def _ausencia(linha: Iterable[Any]) -> Ausencia:
    id_, pessoa_id, inicio, fim = linha
    return Ausencia(id=int(id_), pessoa_id=int(pessoa_id), inicio=inicio, fim=fim)
