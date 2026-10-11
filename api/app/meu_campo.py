"""Meu campo: as saídas que uma pessoa dirige, e os territórios de cada uma.

É o que o dirigente vê ao entrar (ADR 0018) e o que o aviso da véspera vai
ler. A regra de **quem dirige** um lugar (uma data e a posição nela) é a mesma
da Mensagem de segunda, nesta ordem:

1. de quarta a domingo na visita, o superintendente;
2. quem a escala do Calendário diz (ADR 0014);
3. os dirigentes fixos do dia (dois, na terça, que se alternam);
4. ninguém.

Até aqui a regra só existia no front (`MensagemDeSegunda.tsx`). Ela é escrita
de novo em Python porque agora o servidor precisa dela sozinho: para decidir
o que o dirigente vê, e, depois, a quem mandar o aviso. As funções abaixo são
puras; só `carregar` fala com o banco, como no `rodizio`.

O território de um lugar é o que estava **em mãos** naquele dia: a atribuição
daquele dia da semana e posição que começou até a data e não tinha terminado
antes dela. É assim que o território que continua de uma semana para a outra
aparece nas duas.
"""

import datetime
from collections.abc import Iterable
from dataclasses import dataclass, field
from zoneinfo import ZoneInfo

from . import escala, relatos, territorios, visita
from .banco import conexao
from .campo import Nota
from .relatos import Relato

FUSO = ZoneInfo("America/Sao_Paulo")

# Esta semana e a seguinte: o que o dirigente precisa saber. O passado está no
# Relatório, que não é dele.
SEMANAS = 2


def hoje() -> datetime.date:
    """O dia de hoje em São Paulo.

    Nunca o `CURRENT_DATE` do banco nem o `date.today()` do container: os dois
    estão em UTC, e às 21h de São Paulo já seria amanhã.
    """
    return datetime.datetime.now(FUSO).date()


def segunda_de(dia: datetime.date) -> datetime.date:
    return dia - datetime.timedelta(days=dia.isoweekday() - 1)


@dataclass(frozen=True)
class Territorio:
    id: int
    numero: int
    cor: str | None
    tem_foto: bool
    # A atribuição deste território neste lugar, e a nota dela: até onde ele
    # foi feito. A mesma atribuição atravessa as semanas enquanto ele continua.
    atribuicao_id: int | None = None
    nota: Nota | None = None
    # As quadras e o que já foi feito delas (índice 0 = A).
    quadras: int = 1
    quadras_feitas: tuple[int, ...] = ()
    quadras_em_parte: tuple[int, ...] = ()


@dataclass(frozen=True)
class EmMaos:
    """Uma atribuição: o território de um lugar, de `inicio` até `fim`."""

    id: int
    territorio: Territorio
    dia_da_semana: int
    posicao: int
    saida_id: int | None
    inicio: datetime.date
    fim: datetime.date | None


@dataclass(frozen=True)
class Dados:
    """Tudo o que a regra precisa, já lido do banco."""

    # Só os dias de campo ligados, com os dirigentes fixos de cada um.
    fixos: dict[int, list[int]]
    # As saídas ativas de cada lugar (dia, posição): {id: nome}.
    variantes: dict[tuple[int, int], dict[int, str]]
    # A escala de cada lugar (data, posição): (dirigente, saída).
    escala: dict[tuple[datetime.date, int], tuple[int | None, int | None]]
    sem_saida: frozenset[tuple[datetime.date, int]]
    atribuicoes: list[EmMaos]
    # As segundas-feiras das semanas de visita.
    semanas_de_visita: frozenset[datetime.date]
    superintendente_id: int | None
    # A hora da enquete de cada dia ligado (0 a 23, em São Paulo).
    horas: dict[int, int] = field(default_factory=dict)
    # O que o dirigente respondeu na enquete, por atribuição e data.
    relatos: dict[tuple[int, datetime.date], Relato] = field(default_factory=dict)


@dataclass(frozen=True)
class MinhaSaida:
    data: datetime.date
    posicao: int
    # O dia tem mais de um lugar: a tela diz "Domingo 2", e não só "Domingo".
    varios_no_dia: bool
    # O nome da casa, só onde o lugar tem mais de uma.
    casa: str | None
    territorios: list[Territorio]
    # A resposta à enquete desta data, por atribuição.
    relatos: dict[int, Relato] = field(default_factory=dict)


def posicoes_do_dia(dia: int, dados: Dados) -> list[int]:
    """Os lugares de um dia ligado. Dia sem saída cadastrada conta como um só."""
    posicoes = sorted(p for d, p in dados.variantes if d == dia)
    return posicoes or [1]


def quem_dirige(data: datetime.date, posicao: int, dados: Dados) -> list[int]:
    """Quem dirige o lugar, na ordem da regra; a lista vazia é "ninguém"."""
    if (
        segunda_de(data) in dados.semanas_de_visita
        and data.isoweekday() >= 3
        and dados.superintendente_id
    ):
        return [dados.superintendente_id]
    escalado = dados.escala.get((data, posicao), (None, None))[0]
    if escalado is not None:
        return [escalado]
    return list(dados.fixos.get(data.isoweekday(), []))


def em_maos(data: datetime.date, posicao: int, dados: Dados) -> list[EmMaos]:
    """O que estava em mãos no lugar naquele dia, na ordem em que foi dado."""
    return sorted(
        (
            a
            for a in dados.atribuicoes
            if a.dia_da_semana == data.isoweekday()
            and a.posicao == posicao
            and a.inicio <= data
            and (a.fim is None or a.fim >= data)
        ),
        key=lambda a: a.id,
    )


def do_dia(data: datetime.date, dados: Dados) -> dict[int, list[MinhaSaida]]:
    """Todas as saídas da data, por quem as dirige.

    A saída marcada "sem saída nesta semana" não entra: não há o que dirigir.
    Na terça com dois fixos e sem escala, a saída vale para os dois.
    """
    dia = data.isoweekday()
    if dia not in dados.fixos:
        return {}
    por_pessoa: dict[int, list[MinhaSaida]] = {}
    posicoes = posicoes_do_dia(dia, dados)
    for posicao in posicoes:
        if (data, posicao) in dados.sem_saida:
            continue
        do_lugar = em_maos(data, posicao, dados)
        variantes = dados.variantes.get((dia, posicao), {})
        # A casa é a que a escala diz; sem ela, a do território em mãos.
        id_da_casa = dados.escala.get((data, posicao), (None, None))[1]
        if id_da_casa is None and do_lugar:
            id_da_casa = do_lugar[0].saida_id
        saida = MinhaSaida(
            data=data,
            posicao=posicao,
            varios_no_dia=len(posicoes) > 1,
            casa=(
                variantes.get(id_da_casa)
                if id_da_casa is not None and len(variantes) > 1
                else None
            ),
            territorios=[a.territorio for a in do_lugar],
            relatos={
                a.id: dados.relatos[(a.id, data)]
                for a in do_lugar
                if (a.id, data) in dados.relatos
            },
        )
        for pessoa_id in quem_dirige(data, posicao, dados):
            por_pessoa.setdefault(pessoa_id, []).append(saida)
    return por_pessoa


def para_a_enquete(
    data: datetime.date, hora: int, dados: Dados
) -> dict[int, list[MinhaSaida]]:
    """Quem deve receber a enquete na data, se `hora` é a hora do dia dela.

    A mesma regra de quem dirige (`do_dia`), com duas diferenças: só entra a
    saída que tem território em mãos e ainda sem resposta nesta data (não há o
    que perguntar de uma saída vazia, e quem já respondeu não é perguntado de
    novo), e só no dia cuja hora cadastrada é a dada.
    """
    if dados.horas.get(data.isoweekday()) != hora:
        return {}
    por_pessoa: dict[int, list[MinhaSaida]] = {}
    for pessoa_id, saidas in do_dia(data, dados).items():
        abertas = [
            s
            for s in saidas
            if any(t.atribuicao_id not in s.relatos for t in s.territorios)
        ]
        if abertas:
            por_pessoa[pessoa_id] = abertas
    return por_pessoa


def saidas_de(
    pessoa_id: int, segunda: datetime.date, dados: Dados, semanas: int = SEMANAS
) -> list[MinhaSaida]:
    """As saídas que a pessoa dirige a partir da segunda dada, em ordem."""
    return [
        saida
        for n in range(7 * semanas)
        for saida in do_dia(segunda + datetime.timedelta(days=n), dados).get(
            pessoa_id, []
        )
    ]


def territorios_de(saidas: Iterable[MinhaSaida]) -> set[int]:
    return {t.id for s in saidas for t in s.territorios}


def carregar(de: datetime.date, ate: datetime.date) -> Dados:
    """Lê do banco o que a regra precisa para as datas de `de` até `ate`."""
    calendario = escala.listar(de, ate)
    dias = territorios.listar_dias()
    ativa = visita.atual()
    semanas_de_visita = set(calendario.semanas_de_visita)
    if ativa is not None:
        semanas_de_visita.add(segunda_de(ativa.inicio))
        superintendente_id: int | None = ativa.superintendente_id
    else:
        marcado = visita.superintendente()
        superintendente_id = None if marcado is None else marcado.id
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT id, dia_da_semana, posicao, nome FROM saida_de_campo WHERE ativa"
        )
        variantes: dict[tuple[int, int], dict[int, str]] = {}
        for id_, dia, posicao, nome in cursor.fetchall():
            variantes.setdefault((int(dia), int(posicao)), {})[int(id_)] = str(nome)
        # O pausado pela visita e o que voltou para a fila sem ser feito não
        # estavam com ninguém.
        cursor.execute(
            """
            SELECT a.id, t.id, t.numero, t.cor,
                   EXISTS (SELECT 1 FROM territorio_foto f
                           WHERE f.territorio_id = t.id),
                   a.dia_da_semana, a.posicao, a.saida_id, a.inicio, a.fim,
                   a.nota, a.nota_em, p.nome,
                   t.quadras, a.quadras_feitas, a.quadras_em_parte
            FROM atribuicao a JOIN territorio t ON t.id = a.territorio_id
            LEFT JOIN pessoa p ON p.id = a.nota_por
            WHERE NOT a.pausada
              AND a.motivo_do_fim IS DISTINCT FROM 'interrompida'
              AND a.inicio <= %s AND (a.fim IS NULL OR a.fim >= %s)
            """,
            (ate, de),
        )
        atribuicoes = [
            EmMaos(
                id=int(f[0]),
                territorio=Territorio(
                    int(f[1]),
                    int(f[2]),
                    None if f[3] is None else str(f[3]),
                    bool(f[4]),
                    atribuicao_id=int(f[0]),
                    nota=None if f[10] is None else Nota(str(f[10]), f[11], f[12]),
                    quadras=int(f[13]),
                    quadras_feitas=tuple(int(q) for q in f[14]),
                    quadras_em_parte=tuple(int(q) for q in f[15]),
                ),
                dia_da_semana=int(f[5]),
                posicao=int(f[6]),
                saida_id=None if f[7] is None else int(f[7]),
                inicio=f[8],
                fim=f[9],
            )
            for f in cursor.fetchall()
        ]
    return Dados(
        fixos={d.dia_da_semana: list(d.dirigentes) for d in dias if d.ativo},
        variantes=variantes,
        escala={
            (e.data, e.posicao): (e.dirigente_id, e.saida_id) for e in calendario.escala
        },
        sem_saida=frozenset(calendario.sem_saida),
        atribuicoes=atribuicoes,
        semanas_de_visita=frozenset(semanas_de_visita),
        superintendente_id=superintendente_id,
        horas={d.dia_da_semana: d.hora_da_enquete for d in dias if d.ativo},
        relatos={(r.atribuicao_id, r.data): r for r in relatos.listar(de, ate)},
    )


def da_pessoa(pessoa_id: int, segunda: datetime.date | None = None) -> list[MinhaSaida]:
    """As saídas da pessoa nesta semana e na seguinte (ou a partir de `segunda`)."""
    inicio = segunda if segunda is not None else segunda_de(hoje())
    fim = inicio + datetime.timedelta(days=7 * SEMANAS - 1)
    return saidas_de(pessoa_id, inicio, carregar(inicio, fim))
