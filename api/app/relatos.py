"""A enquete do dia: o que o dirigente diz do território que dirigiu (ADR 0020).

No dia do campo, na hora que o cadastro do dia manda, o Mii pergunta ao
dirigente se o território **terminou**, se **continua** (e quais quadras fez,
inteiras ou em parte) ou se **não houve campo**. A resposta é um **relato**:
uma linha por atribuição e data, que **não se edita**. A garantia é o `UNIQUE`
do banco, e não um cuidado da tela: a segunda resposta bate na restrição.

O relato não fecha nada sozinho. Quem decide que o território terminou, ou
que volta para a fila, continua sendo quem altera o campo, no Fechar a semana,
que já vem com a resposta escolhida. Já o estado das quadras (`avancar`, em
`campo.py`) anda na hora, porque é o que o dirigente seguinte precisa ler.
"""

import datetime
from collections.abc import Collection
from dataclasses import dataclass
from typing import Any, Literal

from psycopg import errors

from . import campo
from .banco import conexao

Resposta = Literal["terminou", "continua", "sem_campo"]
RESPOSTAS: tuple[Resposta, ...] = ("terminou", "continua", "sem_campo")


class JaRespondido(Exception):
    """Esta atribuição já tem a resposta desta data."""


class SemAtribuicao(Exception):
    """A atribuição não existe ou já não está em mãos."""


@dataclass(frozen=True)
class Relato:
    atribuicao_id: int
    data: datetime.date
    resposta: Resposta
    # O que o dirigente marcou nesse dia (índice 0 = A).
    quadras_feitas: tuple[int, ...]
    quadras_em_parte: tuple[int, ...]
    # Vazio se a pessoa foi apagada do cadastro (o relato fica).
    pessoa_nome: str | None


def _relato(f: tuple[Any, ...]) -> Relato:
    return Relato(
        int(f[0]),
        f[1],
        f[2],
        tuple(int(q) for q in f[3]),
        tuple(int(q) for q in f[4]),
        None if f[5] is None else str(f[5]),
    )


def listar(de: datetime.date, ate: datetime.date) -> list[Relato]:
    """Os relatos das datas de `de` até `ate`, do mais antigo ao mais novo."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT r.atribuicao_id, r.data, r.resposta, r.quadras_feitas,
                   r.quadras_em_parte, p.nome
            FROM relato_do_campo r LEFT JOIN pessoa p ON p.id = r.pessoa_id
            WHERE r.data BETWEEN %s AND %s
            ORDER BY r.data, r.id
            """,
            (de, ate),
        )
        return [_relato(f) for f in cursor.fetchall()]


def das_atribuicoes(ids: Collection[int]) -> list[Relato]:
    """Todos os relatos das atribuições dadas (as que estão em mãos), em ordem.

    É o que o Fechar a semana lê: o território que continua por semanas traz os
    relatos de cada dia em que foi dirigido.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT r.atribuicao_id, r.data, r.resposta, r.quadras_feitas,
                   r.quadras_em_parte, p.nome
            FROM relato_do_campo r LEFT JOIN pessoa p ON p.id = r.pessoa_id
            WHERE r.atribuicao_id = ANY(%s)
            ORDER BY r.data, r.id
            """,
            (list(ids),),
        )
        return [_relato(f) for f in cursor.fetchall()]


def responder(
    atribuicao_id: int,
    data: datetime.date,
    resposta: Resposta,
    feitas: Collection[int],
    em_parte: Collection[int],
    pessoa_id: int,
) -> None:
    """Grava a resposta e, se o território continua, avança as quadras.

    Só "continua" leva quadras: quem terminou ou não foi ao campo não tem o que
    marcar. Tudo numa transação: ou grava a resposta e as quadras, ou nada.

    "Continua" com todas as quadras feitas é "terminou": o território acabou, e é
    assim que o Fechar a semana precisa lê-lo. E o contrário: "terminou" marca todas
    as quadras como feitas, para "Até onde foi feito" não dizer que falta alguma. O
    relato de "terminou" é gravado sem quadras. "Não houve campo" não mexe nelas.
    """
    if resposta != "continua" and (feitas or em_parte):
        raise campo.QuadraInvalida
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT t.quadras, a.quadras_feitas, a.quadras_em_parte"
            " FROM atribuicao a JOIN territorio t ON t.id = a.territorio_id"
            " WHERE a.id = %s AND a.fim IS NULL FOR UPDATE OF a",
            (atribuicao_id,),
        )
        linha = cursor.fetchone()
        if linha is None:
            raise SemAtribuicao
        campo.conferir_quadras(int(linha[0]), feitas, em_parte)
        avancadas: tuple[list[int], list[int]] | None = None
        if resposta == "continua":
            avancadas = campo.avancar(linha[1], linha[2], feitas, em_parte)
            if len(avancadas[0]) == int(linha[0]):
                resposta, feitas, em_parte = "terminou", (), ()
        try:
            # O savepoint: a violação do UNIQUE não pode derrubar a transação
            # inteira antes de a rota responder 409.
            with conn.transaction():
                cursor.execute(
                    "INSERT INTO relato_do_campo (atribuicao_id, data, resposta,"
                    " quadras_feitas, quadras_em_parte, pessoa_id)"
                    " VALUES (%s, %s, %s, %s, %s, %s)",
                    (
                        atribuicao_id,
                        data,
                        resposta,
                        sorted(feitas),
                        sorted(em_parte),
                        pessoa_id,
                    ),
                )
        except errors.UniqueViolation as erro:
            raise JaRespondido from erro
        if resposta == "terminou":
            avancadas = (list(range(int(linha[0]))), [])
        if avancadas is not None:
            novas_feitas, nova_parte = avancadas
            cursor.execute(
                "UPDATE atribuicao SET quadras_feitas = %s, quadras_em_parte = %s"
                " WHERE id = %s",
                (novas_feitas, nova_parte, atribuicao_id),
            )
