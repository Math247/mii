"""A rodada do campo: o que já foi feito e o que cada dirigente tem em mãos.

Duas camadas, como no rodízio das designações:

- `proxima` e `propostas_para`: a regra de decisão, **pura** -- recebe listas
  e devolve o território proposto. Não fala com o banco, e por isso se testa
  sem ele.
- o resto: leitura e escrita, numa transação por operação.

O que falta numa rodada é **derivado**: guarda-se o que foi feito, e o
resto sai da conta. O sistema propõe e sinaliza, e nunca bloqueia: o dono
pode dar a um dirigente qualquer território, e o Mii só avisa.
"""

import datetime
from collections.abc import Mapping, Sequence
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

    def __init__(self, com_dirigente: int | None, com_dia: int, deixou: int) -> None:
        super().__init__("troca pendente")
        self.com_dirigente = com_dirigente
        self.com_dia = com_dia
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


def propostas_para(
    dias: Sequence[int],
    preferencias: Mapping[int, Sequence[int]],
    ativos: Sequence[int],
    feitos: set[int],
    em_maos: set[int],
    reservados: set[int],
) -> list[tuple[int, int | None, str]]:
    """Um território para **cada** dia pedido, sem repetir nenhum.

    É a `proxima` aplicada a vários dias de uma vez, e a diferença importa:
    pedir um dia por vez devolveria o **mesmo** território a dois dias vazios,
    porque nenhum dos dois sabe do outro. Aqui, o que um dia leva sai da lista
    dos livres antes de o próximo escolher.

    **Duas passadas**, e a ordem entre elas é a regra:

    1. cada dia, na ordem da semana, leva o primeiro **preferido dele** que
       ainda esteja livre;
    2. os dias que ficaram sem levam, na ordem da semana, o livre de **menor
       número**.

    Se fosse dia a dia, de segunda a domingo, cada um com a regra inteira, a
    segunda levaria o território que o sábado preferia, só por vir antes. Com
    duas passadas, os preferidos são todos atendidos primeiro, e o de menor
    número só sobra para quem não tinha preferido livre. Se dois dias preferem
    o mesmo território, vale a ordem da semana: o mais cedo leva.

    Livres são os `ativos` que não foram feitos, que ninguém tem em mãos e que
    o dono ainda não reservou (um rascunho dele). Sem livre para um dia, o
    motivo é o da `proxima`: `todos_em_maos` ou `rodada_completa`.

    Devolve `(dia, território ou None, motivo)`, na ordem da semana, uma vez
    por dia pedido (dia repetido na entrada conta uma vez só).
    """
    ordem = sorted(set(dias))
    pendentes = [t for t in ativos if t not in feitos]
    livres = [t for t in pendentes if t not in em_maos and t not in reservados]
    restantes = set(livres)

    escolhidos: dict[int, tuple[int, str]] = {}
    for dia in ordem:
        for t in preferencias.get(dia, ()):
            if t in restantes:
                escolhidos[dia] = (t, "preferido")
                restantes.discard(t)
                break
    for dia in ordem:
        if dia in escolhidos:
            continue
        proximo = next((t for t in livres if t in restantes), None)
        if proximo is not None:
            escolhidos[dia] = (proximo, "qualquer")
            restantes.discard(proximo)

    sem_livre = "todos_em_maos" if pendentes else "rodada_completa"
    return [
        (dia, *escolhidos[dia]) if dia in escolhidos else (dia, None, sem_livre)
        for dia in ordem
    ]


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
    # Vazio: o território é do dia, de quem dirigir nele. É sempre vazio nas
    # atribuições novas; só as antigas (do fim de semana, de antes de o
    # território passar a ser sempre do dia) podem ter dirigente.
    dirigente_id: int | None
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
        Atribuicao(
            int(f[0]),
            int(f[1]),
            None if f[2] is None else int(f[2]),
            int(f[3]),
            f[4],
        )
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
    # Durante uma campanha, a rodada nova também é da campanha.
    cursor.execute(
        "INSERT INTO rodada (inicio, tipo) VALUES (%s,"
        " CASE WHEN EXISTS (SELECT 1 FROM campanha WHERE estado = 'ativa')"
        " THEN 'campanha' ELSE 'comum' END) RETURNING id",
        (data,),
    )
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


def propor_varios(
    dias: Sequence[int], reservados: Sequence[int] = ()
) -> list[tuple[int, int | None, str]]:
    """Os territórios a propor para vários dias vazios, de uma vez.

    **Só os dias vazios.** O território fica com o dia até terminar, e essa
    regra mora aqui, e não só na tela: um dia que já tem território em mãos é
    descartado do resultado, mesmo que venha no pedido. `reservados` são os
    territórios que o dono já escolheu e ainda não salvou, e não voltam a ser
    propostos. Não grava nada.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT id FROM rodada WHERE estado = 'ativa'")
        linha = cursor.fetchone()
        feitos: set[int] = set()
        abertas: list[Atribuicao] = []
        if linha is not None:
            feitos = {f.territorio_id for f in _feitos(cursor, int(linha[0]))}
            abertas = _abertas(cursor, int(linha[0]))
        ocupados = {a.dia_da_semana for a in abertas}
        vazios = sorted({d for d in dias if d not in ocupados})
        return propostas_para(
            vazios,
            {d: _preferencias(cursor, d) for d in vazios},
            _ativos(cursor),
            feitos,
            {a.territorio_id for a in abertas},
            set(reservados),
        )


# ---------------------------------------------------------------------
# Escrita
# ---------------------------------------------------------------------


@dataclass
class ResultadoDoFeito:
    rodada_encerrada: bool = False
    # Quem ficou sem território e precisa de um novo: (dirigente, dia da semana).
    # Dirigente vazio: o território do dia.
    precisam: list[tuple[int | None, int]] = field(default_factory=list)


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
    dirigente_id: int | None,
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
        # O território do dia (sem dirigente) vale para todos os dirigentes
        # dele; nos outros dias, é o do próprio dirigente.
        minha = next(
            (
                a
                for a in abertas
                if a.dia_da_semana == dia
                and (a.dirigente_id is None or a.dirigente_id == dirigente_id)
            ),
            None,
        )
        # Quem mais tem este território em mãos (outro dia ou outro dirigente).
        alheia = next(
            (
                a
                for a in abertas
                if a.territorio_id == territorio_id
                and (minha is None or a.id != minha.id)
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
            raise TrocaPendente(
                alheia.dirigente_id, alheia.dia_da_semana, deixada.territorio_id
            )

        cursor.execute(
            "INSERT INTO territorio_feito"
            " (rodada_id, territorio_id, data, dirigente_id) VALUES (%s, %s, %s, %s)",
            (rodada_id, territorio_id, data, dirigente_id),
        )

        if minha is not None and deixada is None:
            _fechar(cursor, minha.id, data, "terminou")
            resultado.precisam.append((minha.dirigente_id, minha.dia_da_semana))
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
                resultado.precisam.append((deixada.dirigente_id, deixada.dia_da_semana))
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
    dia: int, territorio_id: int, data: datetime.date
) -> ResultadoDaAtribuicao:
    """Dá o território ao **dia**, no lugar do que havia.

    O território é sempre do dia, e não de um dirigente: quem dirigir naquele
    dia fica com ele até terminar, seja o dirigente fixo da semana ou quem
    vier de fora no sábado e no domingo. Por isso não se diz quem recebe.
    Quem terminou só é informado ao registrar o feito.

    Substitui **tudo** o que o dia tinha em mãos, inclusive atribuições
    antigas de dirigente: o dia nunca fica com duas.
    """
    resultado = ResultadoDaAtribuicao()
    with conexao() as conn, conn.cursor() as cursor:
        _conferir_territorio(cursor, territorio_id)
        rodada_id = _rodada_ativa(cursor, data)
        feitos = {f.territorio_id for f in _feitos(cursor, rodada_id)}
        abertas = _abertas(cursor, rodada_id)
        anteriores = [a for a in abertas if a.dia_da_semana == dia]
        ids_anteriores = {a.id for a in anteriores}
        em_maos = {a.territorio_id for a in abertas if a.id not in ids_anteriores}
        proposto, _ = proxima(
            _preferencias(cursor, dia), _ativos(cursor), feitos, em_maos
        )
        if territorio_id in feitos:
            resultado.avisos.append("ja_feito")
        elif territorio_id in em_maos:
            resultado.avisos.append("com_outro")
        elif proposto is not None and proposto != territorio_id:
            resultado.avisos.append("fora_da_ordem")

        for anterior in anteriores:
            _fechar(cursor, anterior.id, data, "substituida")
        _abrir(cursor, rodada_id, territorio_id, None, dia, data)
    return resultado
