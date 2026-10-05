"""A rodada do campo: o que já foi feito e o que cada dirigente tem em mãos.

Duas camadas, como no rodízio das designações:

- `proxima`: a regra de decisão, **pura** -- recebe listas e devolve o
  território proposto. Não fala com o banco, e por isso se testa sem ele.
- o resto: leitura e escrita, numa transação por operação.

O que falta numa rodada é **derivado**: guarda-se o que foi feito, e o
resto sai da conta. O sistema propõe e sinaliza, e nunca bloqueia: o dono
pode dar a um dirigente qualquer território, e o Mii só avisa.
"""

import datetime
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

import psycopg

from .banco import conexao
from .territorios import NaoEDirigente, TerritorioInvalido


class JaFeito(Exception):
    """O território já foi feito na rodada em andamento."""


class TrocaPendente(Exception):
    """O território era de outro dirigente, e quem o fez deixou o seu pendente.

    A tela pergunta o que fazer e repete o pedido com a escolha.
    """

    def __init__(self, com: int, deixou: int) -> None:
        super().__init__("troca pendente")
        self.com = com
        self.deixou = deixou


class TrocaInvalida(ValueError):
    """A escolha da troca não é uma das duas."""


TROCAS = ("outro_fica_com_o_meu", "eu_fico_com_o_meu")


# ---------------------------------------------------------------------
# A regra
# ---------------------------------------------------------------------


def proxima(
    preferencias: Sequence[int],
    ativos: Sequence[int],
    feitos: set[int],
    em_maos: set[int],
) -> tuple[int | None, str]:
    """O território a propor, e por quê.

    `ativos` vem na ordem dos números. Os que faltam são os ativos que não
    foram feitos na rodada; entre eles, os que ninguém tem em mãos são os
    livres. Propõe-se o primeiro **preferido do dia** que esteja livre; se
    não houver, o de menor número entre os livres.

    Motivos: `preferido`, `qualquer`, `todos_em_maos` (faltam, mas todos
    estão com alguém) e `rodada_completa`.
    """
    pendentes = [t for t in ativos if t not in feitos]
    livres = [t for t in pendentes if t not in em_maos]
    livres_conjunto = set(livres)
    for t in preferencias:
        if t in livres_conjunto:
            return t, "preferido"
    if livres:
        return livres[0], "qualquer"
    if pendentes:
        return None, "todos_em_maos"
    return None, "rodada_completa"


# ---------------------------------------------------------------------
# Leitura
# ---------------------------------------------------------------------


@dataclass(frozen=True)
class Feito:
    territorio_id: int
    data: datetime.date
    dirigente_id: int


@dataclass(frozen=True)
class Atribuicao:
    id: int
    territorio_id: int
    dirigente_id: int
    dia_da_semana: int
    inicio: datetime.date


@dataclass(frozen=True)
class Estado:
    rodada_id: int | None
    inicio: datetime.date | None
    feitos: list[Feito]
    atribuicoes: list[Atribuicao]


def estado() -> Estado:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT id, inicio FROM rodada WHERE estado = 'ativa'")
        linha = cursor.fetchone()
        if linha is None:
            return Estado(None, None, [], [])
        return Estado(
            int(linha[0]),
            linha[1],
            _feitos(cursor, int(linha[0])),
            _abertas(cursor, int(linha[0])),
        )


def _feitos(cursor: psycopg.Cursor[Any], rodada_id: int) -> list[Feito]:
    cursor.execute(
        "SELECT territorio_id, data, dirigente_id FROM territorio_feito"
        " WHERE rodada_id = %s ORDER BY data, id",
        (rodada_id,),
    )
    return [Feito(int(f[0]), f[1], int(f[2])) for f in cursor.fetchall()]


def _abertas(cursor: psycopg.Cursor[Any], rodada_id: int) -> list[Atribuicao]:
    cursor.execute(
        "SELECT id, territorio_id, dirigente_id, dia_da_semana, inicio FROM atribuicao"
        " WHERE rodada_id = %s AND fim IS NULL ORDER BY id",
        (rodada_id,),
    )
    return [
        Atribuicao(int(f[0]), int(f[1]), int(f[2]), int(f[3]), f[4])
        for f in cursor.fetchall()
    ]


def _ativos(cursor: psycopg.Cursor[Any]) -> list[int]:
    cursor.execute("SELECT id FROM territorio WHERE ativo ORDER BY numero")
    return [int(f[0]) for f in cursor.fetchall()]


def _preferencias(cursor: psycopg.Cursor[Any], dia: int) -> list[int]:
    cursor.execute(
        "SELECT territorio_id FROM preferencia_do_dia"
        " WHERE dia_da_semana = %s ORDER BY posicao",
        (dia,),
    )
    return [int(f[0]) for f in cursor.fetchall()]


def _conferir_dirigente(cursor: psycopg.Cursor[Any], dirigente_id: int) -> None:
    cursor.execute(
        "SELECT 1 FROM pessoa WHERE id = %s AND ativa AND dirigente", (dirigente_id,)
    )
    if cursor.fetchone() is None:
        raise NaoEDirigente


def _conferir_territorio(cursor: psycopg.Cursor[Any], territorio_id: int) -> None:
    cursor.execute("SELECT 1 FROM territorio WHERE id = %s AND ativo", (territorio_id,))
    if cursor.fetchone() is None:
        raise TerritorioInvalido


def _rodada_ativa(cursor: psycopg.Cursor[Any], data: datetime.date) -> int:
    """A rodada em andamento; se não há, abre uma começando na data."""
    cursor.execute("SELECT id FROM rodada WHERE estado = 'ativa' FOR UPDATE")
    linha = cursor.fetchone()
    if linha is not None:
        return int(linha[0])
    cursor.execute("INSERT INTO rodada (inicio) VALUES (%s) RETURNING id", (data,))
    nova = cursor.fetchone()
    if nova is None:  # não acontece com RETURNING, mas o tipo permite
        raise RuntimeError("o banco não devolveu a rodada criada")
    return int(nova[0])


# ---------------------------------------------------------------------
# Proposta
# ---------------------------------------------------------------------


def propor(dia: int) -> tuple[int | None, str]:
    """O território a propor para um dirigente que dirige neste dia da semana."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT id FROM rodada WHERE estado = 'ativa'")
        linha = cursor.fetchone()
        feitos: set[int] = set()
        em_maos: set[int] = set()
        if linha is not None:
            feitos = {f.territorio_id for f in _feitos(cursor, int(linha[0]))}
            em_maos = {a.territorio_id for a in _abertas(cursor, int(linha[0]))}
        return proxima(_preferencias(cursor, dia), _ativos(cursor), feitos, em_maos)


# ---------------------------------------------------------------------
# Escrita
# ---------------------------------------------------------------------


@dataclass
class ResultadoDoFeito:
    rodada_encerrada: bool = False
    # Quem ficou sem território e precisa de um novo: (dirigente, dia da semana).
    precisam: list[tuple[int, int]] = field(default_factory=list)


def _fechar(
    cursor: psycopg.Cursor[Any], atribuicao_id: int, data: datetime.date, motivo: str
) -> None:
    cursor.execute(
        "UPDATE atribuicao SET fim = GREATEST(%s, inicio), motivo_do_fim = %s"
        " WHERE id = %s",
        (data, motivo, atribuicao_id),
    )


def _abrir(
    cursor: psycopg.Cursor[Any],
    rodada_id: int,
    territorio_id: int,
    dirigente_id: int,
    dia: int,
    data: datetime.date,
) -> None:
    cursor.execute(
        "INSERT INTO atribuicao"
        " (rodada_id, territorio_id, dirigente_id, dia_da_semana, inicio)"
        " VALUES (%s, %s, %s, %s, %s)",
        (rodada_id, territorio_id, dirigente_id, dia, data),
    )


def registrar_feito(
    territorio_id: int,
    data: datetime.date,
    dirigente_id: int,
    troca: str | None = None,
) -> ResultadoDoFeito:
    """O dirigente terminou o território: ele conta como feito na rodada.

    Se o dirigente fez um território que não era o dele e o território
    era de outro, o pedido precisa de `troca` (veja `TROCAS`); sem ela,
    levanta `TrocaPendente`. O território dele continua pendente com ele,
    salvo na troca que o passa ao outro. Nada trava.
    """
    if troca is not None and troca not in TROCAS:
        raise TrocaInvalida(troca)
    dia = data.isoweekday()
    resultado = ResultadoDoFeito()
    with conexao() as conn, conn.cursor() as cursor:
        _conferir_territorio(cursor, territorio_id)
        _conferir_dirigente(cursor, dirigente_id)
        rodada_id = _rodada_ativa(cursor, data)
        if territorio_id in {f.territorio_id for f in _feitos(cursor, rodada_id)}:
            raise JaFeito

        abertas = _abertas(cursor, rodada_id)
        minha = next(
            (
                a
                for a in abertas
                if a.dirigente_id == dirigente_id and a.dia_da_semana == dia
            ),
            None,
        )
        alheia = next(
            (
                a
                for a in abertas
                if a.territorio_id == territorio_id and a.dirigente_id != dirigente_id
            ),
            None,
        )
        # O que o dirigente tinha em mãos e deixou pendente por ter feito outro.
        deixada = (
            minha
            if minha is not None and minha.territorio_id != territorio_id
            else None
        )
        if alheia is not None and deixada is not None and troca is None:
            raise TrocaPendente(alheia.dirigente_id, deixada.territorio_id)

        cursor.execute(
            "INSERT INTO territorio_feito"
            " (rodada_id, territorio_id, data, dirigente_id) VALUES (%s, %s, %s, %s)",
            (rodada_id, territorio_id, data, dirigente_id),
        )

        if minha is not None and deixada is None:
            _fechar(cursor, minha.id, data, "terminou")
            resultado.precisam.append((dirigente_id, minha.dia_da_semana))
        if alheia is not None:
            if deixada is not None and troca == "outro_fica_com_o_meu":
                _fechar(cursor, alheia.id, data, "trocada")
                _fechar(cursor, deixada.id, data, "trocada")
                _abrir(
                    cursor,
                    rodada_id,
                    deixada.territorio_id,
                    alheia.dirigente_id,
                    alheia.dia_da_semana,
                    data,
                )
                resultado.precisam.append((dirigente_id, deixada.dia_da_semana))
            else:
                motivo = "trocada" if deixada is not None else "terminou"
                _fechar(cursor, alheia.id, data, motivo)
                resultado.precisam.append((alheia.dirigente_id, alheia.dia_da_semana))

        feitos = {f.territorio_id for f in _feitos(cursor, rodada_id)}
        if not [t for t in _ativos(cursor) if t not in feitos]:
            cursor.execute(
                "UPDATE rodada SET estado = 'encerrada', fim = %s WHERE id = %s",
                (data, rodada_id),
            )
            resultado.rodada_encerrada = True
    return resultado


@dataclass
class ResultadoDaAtribuicao:
    # Sinais, e nunca recusas: `ja_feito`, `com_outro`, `fora_da_ordem`.
    avisos: list[str] = field(default_factory=list)


def atribuir(
    dirigente_id: int, dia: int, territorio_id: int, data: datetime.date
) -> ResultadoDaAtribuicao:
    """Dá o território ao dirigente naquele dia, no lugar do que ele tinha."""
    resultado = ResultadoDaAtribuicao()
    with conexao() as conn, conn.cursor() as cursor:
        _conferir_territorio(cursor, territorio_id)
        _conferir_dirigente(cursor, dirigente_id)
        rodada_id = _rodada_ativa(cursor, data)
        feitos = {f.territorio_id for f in _feitos(cursor, rodada_id)}
        abertas = _abertas(cursor, rodada_id)
        em_maos = {
            a.territorio_id
            for a in abertas
            if not (a.dirigente_id == dirigente_id and a.dia_da_semana == dia)
        }
        proposto, _ = proxima(
            _preferencias(cursor, dia), _ativos(cursor), feitos, em_maos
        )
        if territorio_id in feitos:
            resultado.avisos.append("ja_feito")
        elif territorio_id in em_maos:
            resultado.avisos.append("com_outro")
        elif proposto is not None and proposto != territorio_id:
            resultado.avisos.append("fora_da_ordem")

        anterior = next(
            (
                a
                for a in abertas
                if a.dirigente_id == dirigente_id and a.dia_da_semana == dia
            ),
            None,
        )
        if anterior is not None:
            _fechar(cursor, anterior.id, data, "substituida")
        _abrir(cursor, rodada_id, territorio_id, dirigente_id, dia, data)
    return resultado
