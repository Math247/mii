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


def _mais_antigo_primeiro(
    candidatos: Sequence[int], ultima_vez: Mapping[int, datetime.date]
) -> list[int]:
    """Os candidatos, do feito há mais tempo ao feito há menos.

    Quem **nunca** foi feito vai primeiro. `candidatos` vem na ordem dos números,
    e `sorted` é estável: o empate fica com o menor número. Sem nenhum histórico,
    a ordem é a dos números, como era antes de o histórico entrar na conta.
    """
    return sorted(candidatos, key=lambda t: ultima_vez.get(t, datetime.date.min))


def _escolher(
    preferencias: Sequence[int],
    livres: Sequence[int],
    ultima_vez: Mapping[int, datetime.date],
) -> tuple[int, str] | None:
    """O primeiro preferido do dia que esteja livre; senão, o feito há mais tempo."""
    conjunto = set(livres)
    for t in preferencias:
        if t in conjunto:
            return t, "preferido"
    ordenados = _mais_antigo_primeiro(livres, ultima_vez)
    return (ordenados[0], "qualquer") if ordenados else None


def proxima(
    preferencias: Sequence[int],
    ativos: Sequence[int],
    feitos: set[int],
    em_maos: set[int],
    ultima_vez: Mapping[int, datetime.date] | None = None,
    pode_adiantar: bool = False,
) -> tuple[int | None, str]:
    """O território a propor, e por quê.

    `ativos` vem na ordem dos números. Os que faltam são os ativos que não
    foram feitos na rodada; entre eles, os que ninguém tem em mãos são os
    livres. Propõe-se o primeiro **preferido do dia** que esteja livre; se
    não houver, **o feito há mais tempo** entre os livres (`ultima_vez`: a data
    em que cada território foi feito pela última vez, em qualquer rodada), e o
    de menor número no empate.

    **A rodada seguinte não espera.** Se faltam territórios mas todos estão
    em mãos, e `pode_adiantar`, o dia vazio já recebe da rodada seguinte: nela
    todos os territórios voltam a faltar, menos os que continuam em mãos, e vale
    a mesma regra (preferido do dia, depois o feito há mais tempo). O motivo é
    `proxima_rodada`. Sem `pode_adiantar` (numa campanha, ou com outra rodada já
    concluindo), o motivo é `todos_em_maos`.

    Motivos: `preferido`, `qualquer`, `proxima_rodada`, `todos_em_maos` (faltam,
    mas todos estão com alguém) e `rodada_completa`.
    """
    ultima_vez = ultima_vez or {}
    pendentes = [t for t in ativos if t not in feitos]
    livres = [t for t in pendentes if t not in em_maos]
    escolha = _escolher(preferencias, livres, ultima_vez)
    if escolha is not None:
        return escolha
    if pendentes and pode_adiantar:
        da_proxima = [t for t in ativos if t not in em_maos]
        escolha = _escolher(preferencias, da_proxima, ultima_vez)
        if escolha is not None:
            return escolha[0], "proxima_rodada"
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
    ultima_vez: Mapping[int, datetime.date] | None = None,
    pode_adiantar: bool = False,
    excluidos: set[int] | None = None,
) -> list[tuple[int, int | None, str]]:
    """Um território para **cada** dia pedido, sem repetir nenhum.

    É a `proxima` aplicada a vários dias de uma vez, e a diferença importa:
    pedir um dia por vez devolveria o **mesmo** território a dois dias vazios,
    porque nenhum dos dois sabe do outro. Aqui, o que um dia leva sai da lista
    dos livres antes de o próximo escolher.

    **Duas passadas**, e a ordem entre elas é a regra:

    1. cada dia, na ordem da semana, leva o primeiro **preferido dele** que
       ainda esteja livre;
    2. os dias que ficaram sem levam, na ordem da semana, o livre **feito há mais
       tempo** (o de menor número no empate; quem nunca foi feito vai primeiro).

    Se fosse dia a dia, de segunda a domingo, cada um com a regra inteira, a
    segunda levaria o território que o sábado preferia, só por vir antes. Com
    duas passadas, os preferidos são todos atendidos primeiro. Se dois dias
    preferem o mesmo território, vale a ordem da semana: o mais cedo leva.

    **Quando os livres da rodada acabam, a rodada seguinte já começa**
    (`pode_adiantar`): os dias que sobraram repetem as duas passadas sobre os
    territórios que ninguém tem em mãos (e que o dono não reservou), todos eles,
    inclusive os já feitos nesta rodada. O motivo é `proxima_rodada`.

    Livres são os `ativos` que não foram feitos, que ninguém tem em mãos e que
    o dono ainda não reservou (um rascunho dele). Sem livre para um dia, o
    motivo é o da `proxima`: `todos_em_maos` ou `rodada_completa`.

    **`reservados` e `excluidos` não são a mesma coisa.** O reservado é um
    rascunho do dono: ele **vai** ser salvo e vai gastar um livre da rodada, e
    por isso a rodada seguinte pode começar para os outros dias. O excluído é só
    um território que não se quer propor agora (o que um dia acabou de entregar):
    ele **continua livre**, ninguém o vai gastar, e por isso **não** libera a
    rodada seguinte. Se o único livre que sobra é um excluído, o dia fica sem
    proposta: salvar um território da rodada seguinte, com um livre ainda na
    atual, o poria numa rodada que já o tem como feito.

    Devolve `(dia, território ou None, motivo)`, na ordem da semana, uma vez
    por dia pedido (dia repetido na entrada conta uma vez só).
    """
    ultima_vez = ultima_vez or {}
    excluidos = excluidos or set()
    ordem = sorted(set(dias))
    pendentes = [t for t in ativos if t not in feitos]
    livres = [
        t
        for t in pendentes
        if t not in em_maos and t not in reservados and t not in excluidos
    ]

    escolhidos: dict[int, tuple[int, str]] = {}

    def duas_passadas(disponiveis: list[int], motivo: str | None) -> None:
        """Preferidos primeiro; depois o feito há mais tempo, na ordem da semana."""
        restantes = set(disponiveis)
        for dia in ordem:
            if dia in escolhidos:
                continue
            for t in preferencias.get(dia, ()):
                if t in restantes:
                    escolhidos[dia] = (t, motivo or "preferido")
                    restantes.discard(t)
                    break
        fila = _mais_antigo_primeiro(disponiveis, ultima_vez)
        for dia in ordem:
            if dia in escolhidos:
                continue
            proximo = next((t for t in fila if t in restantes), None)
            if proximo is not None:
                escolhidos[dia] = (proximo, motivo or "qualquer")
                restantes.discard(proximo)

    duas_passadas(livres, None)

    sobraram = [d for d in ordem if d not in escolhidos]
    usados = {t for t, _ in escolhidos.values()}
    # Ainda há livre na atual (contando os excluídos, que ninguém vai gastar)?
    atual_tem_livre = any(
        t not in em_maos and t not in reservados and t not in usados for t in pendentes
    )
    if sobraram and pode_adiantar and pendentes and not atual_tem_livre:
        da_proxima = [
            t
            for t in ativos
            if t not in em_maos
            and t not in reservados
            and t not in usados
            and t not in excluidos
        ]
        duas_passadas(da_proxima, "proxima_rodada")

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
    # A rodada de onde o território saiu: quando um "terminou" chega, o feito
    # conta nela, e não na ativa.
    rodada_id: int = 0


@dataclass(frozen=True)
class Concluindo:
    """A rodada anterior, que só espera os últimos territórios serem feitos."""

    rodada_id: int
    inicio: datetime.date
    feitos: int
    # Os territórios que ainda faltam nela (todos estão em mãos de algum dia).
    faltam: list[int]


@dataclass(frozen=True)
class Estado:
    rodada_id: int | None
    inicio: datetime.date | None
    feitos: list[Feito]
    # Tudo o que está em mãos agora, da rodada ativa e da que está concluindo.
    atribuicoes: list[Atribuicao]
    concluindo: Concluindo | None = None


@dataclass(frozen=True)
class Rodadas:
    """As rodadas abertas: a ativa e, no máximo, uma concluindo."""

    ativa: int | None
    tipo: str | None
    concluindo: int | None

    def abertas(self) -> list[int]:
        return [r for r in (self.ativa, self.concluindo) if r is not None]

    @property
    def pode_adiantar(self) -> bool:
        """A rodada seguinte pode começar: só na comum, e com nenhuma concluindo."""
        return self.tipo == "comum" and self.concluindo is None


def _rodadas(cursor: psycopg.Cursor[Any]) -> Rodadas:
    cursor.execute(
        "SELECT id, estado, tipo FROM rodada WHERE estado IN ('ativa', 'concluindo')"
    )
    ativa: int | None = None
    tipo: str | None = None
    concluindo: int | None = None
    for id_, estado_, tipo_ in cursor.fetchall():
        if estado_ == "ativa":
            ativa, tipo = int(id_), str(tipo_)
        else:
            concluindo = int(id_)
    return Rodadas(ativa, tipo, concluindo)


def _ultima_vez(cursor: psycopg.Cursor[Any]) -> dict[int, datetime.date]:
    """Quando cada território foi feito pela última vez, em qualquer rodada."""
    cursor.execute(
        "SELECT territorio_id, max(data) FROM territorio_feito GROUP BY territorio_id"
    )
    return {int(f[0]): f[1] for f in cursor.fetchall()}


def estado() -> Estado:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT id, inicio FROM rodada WHERE estado = 'ativa'")
        linha = cursor.fetchone()
        if linha is None:
            return Estado(None, None, [], [])
        rodadas = _rodadas(cursor)
        concluindo: Concluindo | None = None
        if rodadas.concluindo is not None:
            cursor.execute(
                "SELECT inicio FROM rodada WHERE id = %s", (rodadas.concluindo,)
            )
            inicio_anterior = cursor.fetchone()
            feitos_anterior = {
                f.territorio_id for f in _feitos(cursor, rodadas.concluindo)
            }
            concluindo = Concluindo(
                rodadas.concluindo,
                inicio_anterior[0] if inicio_anterior else linha[1],
                len(feitos_anterior),
                [t for t in _ativos(cursor) if t not in feitos_anterior],
            )
        return Estado(
            int(linha[0]),
            linha[1],
            _feitos(cursor, int(linha[0])),
            _abertas_das(cursor, rodadas.abertas()),
            concluindo,
        )


def _feitos(cursor: psycopg.Cursor[Any], rodada_id: int) -> list[Feito]:
    cursor.execute(
        "SELECT territorio_id, data, dirigente_id FROM territorio_feito"
        " WHERE rodada_id = %s ORDER BY data, id",
        (rodada_id,),
    )
    return [Feito(int(f[0]), f[1], int(f[2])) for f in cursor.fetchall()]


def _abertas(cursor: psycopg.Cursor[Any], rodada_id: int) -> list[Atribuicao]:
    return _abertas_das(cursor, [rodada_id])


def _abertas_das(
    cursor: psycopg.Cursor[Any], rodadas: Sequence[int]
) -> list[Atribuicao]:
    """O que está em mãos agora, nas rodadas pedidas."""
    cursor.execute(
        "SELECT id, territorio_id, dirigente_id, dia_da_semana, inicio, rodada_id"
        " FROM atribuicao WHERE rodada_id = ANY(%s) AND fim IS NULL ORDER BY id",
        (list(rodadas),),
    )
    return [
        Atribuicao(
            int(f[0]),
            int(f[1]),
            None if f[2] is None else int(f[2]),
            int(f[3]),
            f[4],
            int(f[5]),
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
        rodadas = _rodadas(cursor)
        feitos: set[int] = set()
        em_maos: set[int] = set()
        if rodadas.ativa is not None:
            feitos = {f.territorio_id for f in _feitos(cursor, rodadas.ativa)}
            em_maos = {a.territorio_id for a in _abertas_das(cursor, rodadas.abertas())}
        return proxima(
            _preferencias(cursor, dia),
            _ativos(cursor),
            feitos,
            em_maos,
            _ultima_vez(cursor),
            rodadas.pode_adiantar,
        )


def propor_varios(
    dias: Sequence[int],
    reservados: Sequence[int] = (),
    excluidos: Sequence[int] = (),
) -> list[tuple[int, int | None, str]]:
    """Os territórios a propor para vários dias vazios, de uma vez.

    **Só os dias vazios.** O território fica com o dia até terminar, e essa
    regra mora aqui, e não só na tela: um dia que já tem território em mãos é
    descartado do resultado, mesmo que venha no pedido. `reservados` são os
    territórios que o dono já escolheu e ainda não salvou, e não voltam a ser
    propostos. Não grava nada: a rodada seguinte, quando uma proposta vem dela
    (`proxima_rodada`), só nasce quando o dono salva.
    """
    with conexao() as conn, conn.cursor() as cursor:
        rodadas = _rodadas(cursor)
        feitos: set[int] = set()
        abertas: list[Atribuicao] = []
        if rodadas.ativa is not None:
            feitos = {f.territorio_id for f in _feitos(cursor, rodadas.ativa)}
            abertas = _abertas_das(cursor, rodadas.abertas())
        ocupados = {a.dia_da_semana for a in abertas}
        vazios = sorted({d for d in dias if d not in ocupados})
        return propostas_para(
            vazios,
            {d: _preferencias(cursor, d) for d in vazios},
            _ativos(cursor),
            feitos,
            {a.territorio_id for a in abertas},
            set(reservados),
            _ultima_vez(cursor),
            rodadas.pode_adiantar,
            set(excluidos),
        )


# ---------------------------------------------------------------------
# Escrita
# ---------------------------------------------------------------------


@dataclass
class ResultadoDoFeito:
    # A rodada **ativa** fechou: a próxima começa no próximo registro.
    rodada_encerrada: bool = False
    # A rodada que estava concluindo fechou (a ativa segue).
    anterior_encerrada: bool = False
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


def _encerrar_se_acabou(
    cursor: psycopg.Cursor[Any], rodada_id: int, data: datetime.date
) -> str | None:
    """Fecha a rodada se não há mais o que esperar dela; diz qual era o estado.

    Uma rodada fecha quando todos os territórios foram feitos nela. A que está
    **concluindo** fecha também quando ninguém mais tem em mãos o que falta:
    nada vai terminá-la, e deixá-la aberta a seguraria para sempre. Devolve
    `ativa` ou `concluindo` (o que ela era) se fechou, e `None` se segue aberta.
    """
    cursor.execute("SELECT estado FROM rodada WHERE id = %s", (rodada_id,))
    linha = cursor.fetchone()
    if linha is None or linha[0] not in ("ativa", "concluindo"):
        return None
    estado_anterior = str(linha[0])
    feitos = {f.territorio_id for f in _feitos(cursor, rodada_id)}
    faltam = [t for t in _ativos(cursor) if t not in feitos]
    sem_maos = estado_anterior == "concluindo" and not _abertas(cursor, rodada_id)
    if faltam and not sem_maos:
        return None
    # O que sobrou em mãos (um território que saiu de uso enquanto estava com um
    # dia, por exemplo) fecha junto: uma atribuição aberta numa rodada encerrada
    # ninguém mais enxerga, e ela seguraria o dia para sempre (o banco admite uma
    # só aberta por dia).
    for a in _abertas(cursor, rodada_id):
        _fechar(cursor, a.id, data, "interrompida")
    cursor.execute(
        "UPDATE rodada SET estado = 'encerrada', fim = GREATEST(%s, inicio)"
        " WHERE id = %s",
        (data, rodada_id),
    )
    return estado_anterior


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
        ativa_id = _rodada_ativa(cursor, data)
        rodadas = _rodadas(cursor)
        abertas = _abertas_das(cursor, rodadas.abertas())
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
        # O feito conta na rodada de onde o território saiu: o da terça, que era
        # da rodada anterior, conta nela, e não na ativa. Território que ninguém
        # tinha em mãos conta na ativa.
        dona = (
            minha
            if minha is not None and minha.territorio_id == territorio_id
            else alheia
        )
        rodada_do_feito = dona.rodada_id if dona is not None else ativa_id
        feitos_da_rodada = {f.territorio_id for f in _feitos(cursor, rodada_do_feito)}
        ja_contado = territorio_id in feitos_da_rodada
        if ja_contado and dona is None:
            raise JaFeito
        if alheia is not None and deixada is not None and troca is None:
            raise TrocaPendente(
                alheia.dirigente_id, alheia.dia_da_semana, deixada.territorio_id
            )

        # Um dia que segura um território que a rodada já tem como feito (o dono o
        # escolheu na mão, com o aviso de "já feito") não fica preso: terminar
        # libera o dia, sem contar o feito duas vezes.
        if not ja_contado:
            cursor.execute(
                "INSERT INTO territorio_feito"
                " (rodada_id, territorio_id, data, dirigente_id)"
                " VALUES (%s, %s, %s, %s)",
                (rodada_do_feito, territorio_id, data, dirigente_id),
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
                    deixada.rodada_id,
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

        # Qualquer rodada que perdeu uma atribuição pode ter acabado de acabar.
        afetadas = {rodada_do_feito}
        afetadas.update(a.rodada_id for a in (minha, alheia, deixada) if a is not None)
        for rid in sorted(afetadas):
            fechou = _encerrar_se_acabou(cursor, rid, data)
            if fechou == "ativa":
                resultado.rodada_encerrada = True
            elif fechou == "concluindo":
                resultado.anterior_encerrada = True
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

    **É aqui que a rodada seguinte nasce**, e só aqui: quando os territórios que
    faltam na rodada estão todos em mãos, e o dia pede um que já foi feito nela,
    a ativa passa a `concluindo` e começa uma rodada nova, com este território.
    Propor não grava nada; só salvar faz a rodada virar.
    """
    resultado = ResultadoDaAtribuicao()
    with conexao() as conn, conn.cursor() as cursor:
        _conferir_territorio(cursor, territorio_id)
        ativa_id = _rodada_ativa(cursor, data)
        rodadas = _rodadas(cursor)
        feitos = {f.territorio_id for f in _feitos(cursor, ativa_id)}
        abertas = _abertas_das(cursor, rodadas.abertas())
        anteriores = [a for a in abertas if a.dia_da_semana == dia]
        ids_anteriores = {a.id for a in anteriores}
        em_maos = {a.territorio_id for a in abertas if a.id not in ids_anteriores}
        ativos = _ativos(cursor)
        livres = [t for t in ativos if t not in feitos and t not in em_maos]
        proposto, _ = proxima(
            _preferencias(cursor, dia),
            ativos,
            feitos,
            em_maos,
            _ultima_vez(cursor),
            rodadas.pode_adiantar,
        )
        vira = (
            territorio_id in feitos
            and territorio_id not in em_maos
            and not livres
            and rodadas.pode_adiantar
        )
        if territorio_id in feitos and not vira:
            resultado.avisos.append("ja_feito")
        elif territorio_id in em_maos:
            resultado.avisos.append("com_outro")
        elif proposto is not None and proposto != territorio_id:
            resultado.avisos.append("fora_da_ordem")

        for anterior in anteriores:
            _fechar(cursor, anterior.id, data, "substituida")
        destino = ativa_id
        if vira:
            cursor.execute(
                "UPDATE rodada SET estado = 'concluindo' WHERE id = %s", (ativa_id,)
            )
            cursor.execute(
                "INSERT INTO rodada (inicio, tipo) VALUES (%s, 'comum') RETURNING id",
                (data,),
            )
            nova = cursor.fetchone()
            if nova is None:  # não acontece com RETURNING, mas o tipo permite
                raise RuntimeError("o banco não devolveu a rodada criada")
            destino = int(nova[0])
        _abrir(cursor, destino, territorio_id, None, dia, data)
        # O que o dia deixou pode ter sido o que segurava a rodada concluindo.
        for rid in sorted({a.rodada_id for a in anteriores}):
            if rid != destino:
                _encerrar_se_acabou(cursor, rid, data)
    return resultado
