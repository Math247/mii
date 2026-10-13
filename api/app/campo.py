"""O campo: a fila dos territórios e o que cada saída tem em mãos.

Duas camadas, como no rodízio das designações:

- `proxima` e `propostas_para`: a regra de decisão, **pura** -- recebe listas
  e devolve o território proposto. Não fala com o banco, e por isso se testa
  sem ele.
- o resto: leitura e escrita, numa transação por operação.

Não há rodada (ADR 0010). Cada **saída** do campo (um dia e uma posição nele)
aceita os territórios que o cadastro diz, e dentro deles vai o **feito há mais
tempo**. A fila é derivada: guarda-se o que foi feito, e o resto sai da conta.
O sistema propõe e sinaliza, e nunca bloqueia: o dono pode dar a uma saída
qualquer território, e o Mii só avisa.
"""

import datetime
from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any, Literal

import psycopg

from .banco import conexao
from .territorios import NaoEDirigente, Saida, TerritorioInvalido, _saidas


class JaFeito(Exception):
    """O território já foi registrado como feito nesta data."""


class FeitoInexistente(Exception):
    """Não há feito com esse número, ou é de uma rodada antiga (fica como história)."""


class PegouDepoisDeEntregar(ValueError):
    """O dia em que pegou vem depois do dia em que entregou."""


class AtribuicaoInvalida(Exception):
    """A atribuição a substituir não existe, já terminou ou é de outro lugar."""


class SaidaInvalida(Exception):
    """A saída não existe, ou está fora de uso."""


class SemanaFechada(Exception):
    """A data é de uma semana que o dono já fechou: ela não se altera mais.

    Só o Relatório (corrigir e apagar um feito) ainda mexe nela. Um tratador
    único em `main.py` a transforma em 422 `semana_fechada`.
    """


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

Motivo = Literal["fila", "sem_livre", "sem_permitidos"]

# Quando um território foi feito pela última vez: a data e, no empate, a ordem em
# que o registro entrou. Quem nunca foi feito vale o menor valor possível.
UltimaVez = Mapping[int, tuple[datetime.date, int]]
_NUNCA = (datetime.date.min, 0)

# ---------------------------------------------------------------------
# A regra
# ---------------------------------------------------------------------


def fila(candidatos: Sequence[int], ultima_vez: UltimaVez) -> list[int]:
    """Os candidatos, do feito há mais tempo ao feito há menos.

    Quem **nunca** foi feito vai primeiro. `candidatos` vem na ordem dos números,
    e `sorted` é estável: sem histórico, ou no empate total, a ordem é a dos
    números.

    A campanha não precisa de regra própria. "Os que ainda não foram feitos desde
    o início vêm primeiro" já é consequência desta ordem: quem não foi feito desde
    o início da campanha foi feito antes dela, ou nunca, e portanto é mais antigo
    que qualquer um que foi feito durante ela.
    """
    return sorted(candidatos, key=lambda t: ultima_vez.get(t, _NUNCA))


def permitidos(saida: Saida, ativos: Sequence[int]) -> list[int]:
    """Os territórios ativos que a saída aceita, na ordem de `ativos`."""
    lista = set(saida.territorios)
    if saida.modo == "somente":
        return [t for t in ativos if t in lista]
    return [t for t in ativos if t not in lista]


def proxima(
    aceitos: Sequence[int],
    ocupados: Collection[int],
    ultima_vez: UltimaVez,
) -> tuple[int | None, Motivo]:
    """O território a propor para uma saída, e por quê.

    `aceitos` são os que a saída permite; `ocupados`, os que não estão
    disponíveis (em mãos de outra saída). Vai o primeiro da fila entre os
    livres. Motivos: `fila`, `sem_livre` (todos os aceitos estão ocupados) e
    `sem_permitidos` (a saída não aceita nenhum território ativo).
    """
    if not aceitos:
        return None, "sem_permitidos"
    livres = [t for t in aceitos if t not in ocupados]
    ordenados = fila(livres, ultima_vez)
    if ordenados:
        return ordenados[0], "fila"
    return None, "sem_livre"


def propostas_para(
    saidas: Sequence[Saida],
    ativos: Sequence[int],
    em_maos: Collection[int],
    reservados: Collection[int] = (),
    ultima_vez: UltimaVez | None = None,
    excluidos: Collection[int] = (),
) -> list[tuple[int, int | None, Motivo]]:
    """Um território para **cada** saída pedida, sem repetir nenhum.

    É a `proxima` aplicada a várias saídas de uma vez, **na ordem da semana**
    (dia e posição): pedir uma por vez devolveria o mesmo território a duas
    saídas vazias, porque nenhuma sabe da outra. Cada uma leva o mais antigo do
    seu grupo **que sobrou**: se o sábado levou o 14, o domingo só usa o 14 se
    ele for o mais antigo do seu grupo entre os que restaram.

    `reservados` são os que o dono já escolheu e ainda não salvou; `excluidos`,
    os que não se quer propor agora (o que uma saída acabou de entregar). Os dois
    ficam de fora da conta, e só diferem para quem chama.

    Devolve `(saída, território ou None, motivo)`, na ordem da semana.
    """
    ultima_vez = ultima_vez or {}
    ocupados = set(em_maos) | set(reservados) | set(excluidos)
    resultado: list[tuple[int, int | None, Motivo]] = []
    for saida in sorted(saidas, key=lambda s: (s.dia_da_semana, s.posicao, s.id)):
        escolhido, motivo = proxima(permitidos(saida, ativos), ocupados, ultima_vez)
        if escolhido is not None:
            ocupados.add(escolhido)
        resultado.append((saida.id, escolhido, motivo))
    return resultado


# ---------------------------------------------------------------------
# Leitura
# ---------------------------------------------------------------------


@dataclass(frozen=True)
class Nota:
    """Até onde o território em mãos foi feito, e quem anotou por último."""

    texto: str
    em: datetime.datetime
    # Vazio se quem anotou foi apagado do cadastro (a nota fica).
    por_nome: str | None


@dataclass(frozen=True)
class Atribuicao:
    id: int
    territorio_id: int
    # Vazio: o território é da saída, de quem dirigir nela. É sempre vazio nas
    # atribuições novas; só as antigas (de antes de o território passar a ser
    # sempre da saída) podem ter dirigente.
    dirigente_id: int | None
    dia_da_semana: int
    posicao: int
    # Vazio nas atribuições de antes de a saída virar cadastro.
    saida_id: int | None
    inicio: datetime.date
    nota: Nota | None = None
    # As quadras do território e o que já foi feito delas (índice 0 = A).
    quadras: int = 1
    quadras_feitas: tuple[int, ...] = ()
    quadras_em_parte: tuple[int, ...] = ()


@dataclass(frozen=True)
class NaFila:
    territorio_id: int
    # Vazio: nunca foi feito.
    ultima_vez: datetime.date | None
    # O dia da semana em que está em mãos agora, se está.
    em_maos_no_dia: int | None


@dataclass(frozen=True)
class Estado:
    atribuicoes: list[Atribuicao]
    # Todos os territórios ativos, do feito há mais tempo ao feito há menos.
    fila: list[NaFila]
    # Os lugares (data e posição) marcados "sem saída nesta semana", da última
    # semana em diante.
    sem_saida: list[tuple[datetime.date, int]]
    # O que está pausado para a visita do superintendente (aberto, mas ignorado).
    pausadas: list[Atribuicao]
    # As segundas-feiras das semanas fechadas pelo dono (as últimas oito).
    semanas_fechadas: list[datetime.date]
    # Dos lugares em `sem_saida`, os que ficaram assim porque a casa escolhida no
    # Calendário é a única saída do dia: lugar -> a casa. Os marcados à mão não
    # aparecem aqui.
    sem_saida_pela_casa: dict[tuple[datetime.date, int], int] = field(
        default_factory=dict
    )


def sem_saida_pela_casa(
    cursor: psycopg.Cursor[Any], de: datetime.date, ate: datetime.date | None = None
) -> dict[tuple[datetime.date, int], int]:
    """Os lugares sem saída porque a casa escolhida é a única do dia.

    A regra é **derivada na leitura** (nada vai para `lugar_sem_saida`): trocar a
    casa no Calendário desfaz o efeito sozinho, e o "sem saída" marcado à mão
    nunca é apagado por engano. Para cada escala cuja casa tem `unica_do_dia`,
    ficam sem saída as outras posições com saída ativa no mesmo dia da semana.
    """
    cursor.execute(
        """
        SELECT e.data, o.posicao, e.saida_id
        FROM escala_do_campo e
        JOIN saida_de_campo c ON c.id = e.saida_id AND c.unica_do_dia
        JOIN (SELECT DISTINCT dia_da_semana, posicao
              FROM saida_de_campo WHERE ativa) o
          ON o.dia_da_semana = c.dia_da_semana AND o.posicao <> e.posicao
        WHERE e.data >= %s AND (%s::date IS NULL OR e.data <= %s)
          AND extract(isodow FROM e.data) = c.dia_da_semana
        ORDER BY e.data, o.posicao
        """,
        (de, ate, ate),
    )
    return {(f[0], int(f[1])): int(f[2]) for f in cursor.fetchall()}


def junto_com_as_marcadas(
    marcadas: list[tuple[datetime.date, int]],
    pela_casa: dict[tuple[datetime.date, int], int],
) -> list[tuple[datetime.date, int]]:
    """Os lugares sem saída: os marcados à mão e os que a casa única derruba."""
    return sorted({*marcadas, *pela_casa})


def _ultima_vez(cursor: psycopg.Cursor[Any]) -> dict[int, tuple[datetime.date, int]]:
    """Quando cada território foi feito pela última vez.

    Só conta o que tem a rodada vazia, ou seja, o que nasceu depois de a rodada
    sair do modelo: o que a rodada guardou fica como história, e a fila começa
    zerada.
    """
    cursor.execute(
        "SELECT DISTINCT ON (territorio_id) territorio_id, data, id"
        " FROM territorio_feito WHERE rodada_id IS NULL"
        " ORDER BY territorio_id, data DESC, id DESC"
    )
    return {int(f[0]): (f[1], int(f[2])) for f in cursor.fetchall()}


# As atribuições abertas, com a nota e o nome de quem a escreveu.
_ABERTAS = """
    SELECT a.id, a.territorio_id, a.dirigente_id, a.dia_da_semana, a.posicao,
           a.saida_id, a.inicio, a.nota, a.nota_em, p.nome,
           t.quadras, a.quadras_feitas, a.quadras_em_parte
    FROM atribuicao a LEFT JOIN pessoa p ON p.id = a.nota_por
    JOIN territorio t ON t.id = a.territorio_id
    WHERE a.fim IS NULL AND a.pausada = %s ORDER BY a.id
"""


def _abertas(cursor: psycopg.Cursor[Any]) -> list[Atribuicao]:
    """O que está em mãos agora. O pausado para a visita não conta."""
    cursor.execute(_ABERTAS, (False,))
    return _lidas(cursor)


def _pausadas(cursor: psycopg.Cursor[Any]) -> list[Atribuicao]:
    """O que está pausado para a visita: segue aberto, mas o campo o ignora."""
    cursor.execute(_ABERTAS, (True,))
    return _lidas(cursor)


def _lidas(cursor: psycopg.Cursor[Any]) -> list[Atribuicao]:
    return [
        Atribuicao(
            int(f[0]),
            int(f[1]),
            None if f[2] is None else int(f[2]),
            int(f[3]),
            int(f[4]),
            None if f[5] is None else int(f[5]),
            f[6],
            None if f[7] is None else Nota(str(f[7]), f[8], f[9]),
            int(f[10]),
            tuple(int(q) for q in f[11]),
            tuple(int(q) for q in f[12]),
        )
        for f in cursor.fetchall()
    ]


def _ativos(cursor: psycopg.Cursor[Any]) -> list[int]:
    cursor.execute("SELECT id FROM territorio WHERE ativo ORDER BY numero")
    return [int(f[0]) for f in cursor.fetchall()]


def estado() -> Estado:
    with conexao() as conn, conn.cursor() as cursor:
        abertas = _abertas(cursor)
        ativos = _ativos(cursor)
        ultima = _ultima_vez(cursor)
        em_maos = {a.territorio_id: a.dia_da_semana for a in abertas}
        cursor.execute(
            "SELECT data, posicao FROM lugar_sem_saida"
            " WHERE data >= CURRENT_DATE - 7 ORDER BY data, posicao"
        )
        marcadas = [(f[0], int(f[1])) for f in cursor.fetchall()]
        pela_casa = sem_saida_pela_casa(
            cursor, datetime.date.today() - datetime.timedelta(days=7)
        )
        sem_saida = junto_com_as_marcadas(marcadas, pela_casa)
        cursor.execute(
            "SELECT segunda FROM semana_fechada"
            " WHERE segunda >= CURRENT_DATE - 56 ORDER BY segunda"
        )
        semanas_fechadas = [f[0] for f in cursor.fetchall()]
        return Estado(
            abertas,
            [
                NaFila(
                    t,
                    ultima[t][0] if t in ultima else None,
                    em_maos.get(t),
                )
                for t in fila(ativos, ultima)
            ],
            sem_saida,
            _pausadas(cursor),
            semanas_fechadas,
            pela_casa,
        )


@dataclass(frozen=True)
class VezFeita:
    id: int
    dirigente_id: int
    # Vazio: o feito não tem atribuição ligada, e não se sabe quando foi pego.
    pegou: datetime.date | None
    entregou: datetime.date


@dataclass(frozen=True)
class DoRelatorio:
    territorio_id: int
    feitos: list[VezFeita]
    # Desde quando está em mãos agora, se está (sem olhar o período).
    em_maos_desde: datetime.date | None
    # A última vez em que foi feito, em qualquer época.
    ultima_vez: datetime.date | None
    # Desde quando espera pela visita (pausado), se espera. Quando volta para a saída,
    # passa a ser "em mãos" e isto deixa de valer.
    em_espera_desde: datetime.date | None = None
    # As atribuições abertas dele agora, em mãos e pausadas (com a marca): é por
    # elas que o Relatório corrige o que o fechamento deixou como "continua".
    abertas: tuple[tuple[Atribuicao, bool], ...] = ()


def relatorio(inicio: datetime.date, fim: datetime.date) -> list[DoRelatorio]:
    """O que cada território ativo teve no período, do número menor ao maior.

    Um território que não foi feito vem com a lista vazia: saber o que ficou de
    fora é metade do relatório. O dia em que foi pego é o início da atribuição
    que o feito fechou (`territorio_feito.atribuicao_id`).
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT id FROM territorio WHERE ativo ORDER BY numero")
        ativos = [int(f[0]) for f in cursor.fetchall()]
        cursor.execute(
            "SELECT f.territorio_id, f.id, f.dirigente_id, a.inicio, f.data"
            " FROM territorio_feito f"
            " LEFT JOIN atribuicao a ON a.id = f.atribuicao_id"
            " WHERE f.rodada_id IS NULL AND f.data BETWEEN %s AND %s"
            " ORDER BY f.data, f.id",
            (inicio, fim),
        )
        feitos = [
            (int(f[0]), VezFeita(int(f[1]), int(f[2]), f[3], f[4]))
            for f in cursor.fetchall()
        ]
        ultima = _ultima_vez(cursor)
        em_maos_agora = _abertas(cursor)
        em_espera_agora = _pausadas(cursor)
    em_maos = {a.territorio_id: a.inicio for a in em_maos_agora}
    em_espera = {a.territorio_id: a.inicio for a in em_espera_agora}
    abertas = [(a, False) for a in em_maos_agora] + [(a, True) for a in em_espera_agora]
    return [
        DoRelatorio(
            t,
            [v for dono, v in feitos if dono == t],
            em_maos.get(t),
            ultima[t][0] if t in ultima else None,
            em_espera.get(t),
            tuple((a, p) for a, p in abertas if a.territorio_id == t),
        )
        for t in ativos
    ]


def _conferir_dirigente(cursor: psycopg.Cursor[Any], dirigente_id: int) -> None:
    cursor.execute(
        "SELECT 1 FROM pessoa WHERE id = %s AND ativa"
        " AND (dirigente OR superintendente)",
        (dirigente_id,),
    )
    if cursor.fetchone() is None:
        raise NaoEDirigente


def _conferir_territorio(cursor: psycopg.Cursor[Any], territorio_id: int) -> None:
    cursor.execute("SELECT 1 FROM territorio WHERE id = %s AND ativo", (territorio_id,))
    if cursor.fetchone() is None:
        raise TerritorioInvalido


def _saida(cursor: psycopg.Cursor[Any], saida_id: int) -> Saida:
    achadas = _saidas(cursor, [saida_id])
    if not achadas or not achadas[0].ativa:
        raise SaidaInvalida
    return achadas[0]


# ---------------------------------------------------------------------
# Proposta
# ---------------------------------------------------------------------


def propor(saida_id: int) -> tuple[int | None, Motivo]:
    """O território a propor para uma saída, olhando o que as outras têm em mãos."""
    with conexao() as conn, conn.cursor() as cursor:
        saida = _saida(cursor, saida_id)
        em_maos = {
            a.territorio_id
            for a in _abertas(cursor)
            if (a.dia_da_semana, a.posicao) != (saida.dia_da_semana, saida.posicao)
        }
        return proxima(
            permitidos(saida, _ativos(cursor)),
            em_maos,
            _ultima_vez(cursor),
        )


def propor_varios(
    saidas: Sequence[int],
    reservados: Sequence[int] = (),
    excluidos: Sequence[int] = (),
) -> list[tuple[int, int | None, Motivo]]:
    """Os territórios a propor para as vagas pedidas, de uma vez.

    Cada id em `saidas` é **uma vaga**: a mesma saída repetida pede mais de um
    território (o sábado com dois), e nenhum se repete. Quem diz quais vagas estão
    vazias é a tela, que pede só o que falta; o servidor não adivinha, porque um
    lugar pode ter território em mãos e ainda querer outro. Duas variantes do
    mesmo dia e posição (as casas do domingo) disputam o mesmo lugar: vale a
    primeira do pedido, e só as vagas dela entram. Não grava nada.
    """
    with conexao() as conn, conn.cursor() as cursor:
        abertas = _abertas(cursor)
        cadastradas = {s.id: s for s in _saidas(cursor, list(saidas))}
        do_lugar: dict[tuple[int, int], int] = {}
        vagas: list[Saida] = []
        for pedido in saidas:
            saida = cadastradas.get(pedido)
            if saida is None or not saida.ativa:
                continue
            lugar = (saida.dia_da_semana, saida.posicao)
            if do_lugar.setdefault(lugar, saida.id) == saida.id:
                vagas.append(saida)
        return propostas_para(
            vagas,
            _ativos(cursor),
            {a.territorio_id for a in abertas},
            reservados,
            _ultima_vez(cursor),
            excluidos,
        )


# ---------------------------------------------------------------------
# Escrita
# ---------------------------------------------------------------------


@dataclass
class ResultadoDoFeito:
    # Quem ficou sem território e precisa de um novo: (dirigente, dia da semana).
    # Dirigente vazio: o território da saída.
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
    territorio_id: int,
    dirigente_id: int | None,
    dia: int,
    posicao: int,
    saida_id: int | None,
    data: datetime.date,
) -> int:
    cursor.execute(
        "INSERT INTO atribuicao"
        " (territorio_id, dirigente_id, dia_da_semana, posicao, saida_id, inicio)"
        " VALUES (%s, %s, %s, %s, %s, %s) RETURNING id",
        (territorio_id, dirigente_id, dia, posicao, saida_id, data),
    )
    linha = cursor.fetchone()
    if linha is None:  # não acontece: o INSERT ... RETURNING devolve a linha
        raise RuntimeError("o banco não devolveu o id da atribuição")
    return int(linha[0])


def _a_do_dirigente(
    abertas: Sequence[Atribuicao],
    dia: int,
    dirigente_id: int,
    territorio_id: int,
    saida_id: int | None,
    posicao_da_saida: int | None,
) -> Atribuicao | None:
    """O que o dirigente tinha em mãos naquele dia, entre as saídas do dia.

    O território do dia vale para quem dirigir nele. Quando o dia tem mais de
    uma saída (o domingo), vale a que tem o território feito; se não há, a da
    saída informada, se ela tem um território só; e, sem nenhuma pista, só se
    houver uma saída no dia.
    """
    do_dia = [
        a
        for a in abertas
        if a.dia_da_semana == dia and (a.dirigente_id in (None, dirigente_id))
    ]
    com_o_territorio = [a for a in do_dia if a.territorio_id == territorio_id]
    if com_o_territorio:
        return com_o_territorio[0]
    if saida_id is not None and posicao_da_saida is not None:
        da_saida = [a for a in do_dia if a.posicao == posicao_da_saida]
        if da_saida:
            # Com dois na mesma saída, só o território diz qual: sem ele, não se
            # adivinha (e não se pergunta uma troca que não existe).
            return da_saida[0] if len(da_saida) == 1 else None
    return do_dia[0] if len(do_dia) == 1 else None


def _abrir_ja_terminada(
    cursor: psycopg.Cursor[Any],
    territorio_id: int,
    posicao: int | None,
    saida_id: int | None,
    inicio: datetime.date,
    fim: datetime.date,
) -> int:
    """Uma atribuição que já nasce terminada: o território foi pego e entregue."""
    cursor.execute(
        "INSERT INTO atribuicao (territorio_id, dirigente_id, dia_da_semana,"
        " posicao, saida_id, inicio, fim, motivo_do_fim)"
        " VALUES (%s, NULL, %s, %s, %s, %s, %s, 'terminou') RETURNING id",
        (territorio_id, fim.isoweekday(), posicao or 1, saida_id, inicio, fim),
    )
    linha = cursor.fetchone()
    if linha is None:  # não acontece: o INSERT ... RETURNING devolve a linha
        raise RuntimeError("o banco não devolveu o id da atribuição")
    return int(linha[0])


def conferir_semana_aberta(cursor: psycopg.Cursor[Any], data: datetime.date) -> None:
    """Recusa a escrita com data numa semana já fechada (`SemanaFechada`)."""
    segunda = data - datetime.timedelta(days=data.isoweekday() - 1)
    cursor.execute("SELECT 1 FROM semana_fechada WHERE segunda = %s", (segunda,))
    if cursor.fetchone() is not None:
        raise SemanaFechada


def registrar_feito(
    territorio_id: int,
    data: datetime.date,
    dirigente_id: int,
    troca: str | None = None,
    saida_id: int | None = None,
    pegou: datetime.date | None = None,
    atribuicao_id: int | None = None,
) -> ResultadoDoFeito:
    """O dirigente terminou o território: ele passa a ser o último da fila.

    Se o dirigente fez um território que não era o dele e o território
    era de outro, o pedido precisa de `troca` (veja `TROCAS`); sem ela,
    levanta `TrocaPendente`. O território dele continua pendente com ele,
    salvo na troca que o passa ao outro. Nada trava.

    `saida_id` diz de qual saída o dirigente é, e só importa quando o dia tem
    mais de uma (o domingo) e o território feito não é nenhum dos que estão em
    mãos.

    `pegou` é o dia em que o dirigente saiu com o território. Serve para o que não
    passou pela semana do campo (nada em mãos para fechar): vira uma atribuição já
    terminada, ligada ao feito. Se há atribuição em mãos, `pegou` corrige o início
    dela.

    `atribuicao_id` diz qual atribuição em mãos este feito termina (o "Terminou" do
    cartão). Com ele, o dia da semana da data não decide nada: o território pode ser
    entregue num dia diferente do que o lugar tem na semana. Ele precisa estar em
    mãos e ser do território feito; senão, levanta `AtribuicaoInvalida`.
    """
    if troca is not None and troca not in TROCAS:
        raise TrocaInvalida(troca)
    if pegou is not None and pegou > data:
        raise PegouDepoisDeEntregar
    dia = data.isoweekday()
    resultado = ResultadoDoFeito()
    with conexao() as conn, conn.cursor() as cursor:
        conferir_semana_aberta(cursor, data)
        _conferir_territorio(cursor, territorio_id)
        _conferir_dirigente(cursor, dirigente_id)
        posicao_da_saida: int | None = None
        if saida_id is not None:
            posicao_da_saida = _saida(cursor, saida_id).posicao
        abertas = _abertas(cursor)
        if atribuicao_id is not None:
            minha = next((a for a in abertas if a.id == atribuicao_id), None)
            if minha is None or minha.territorio_id != territorio_id:
                raise AtribuicaoInvalida
        else:
            minha = _a_do_dirigente(
                abertas, dia, dirigente_id, territorio_id, saida_id, posicao_da_saida
            )
        # Quem mais tem este território em mãos (outra saída ou outro dirigente).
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
        cursor.execute(
            "SELECT 1 FROM territorio_feito"
            " WHERE territorio_id = %s AND data = %s AND rodada_id IS NULL",
            (territorio_id, data),
        )
        if cursor.fetchone() is not None:
            raise JaFeito
        if alheia is not None and deixada is not None and troca is None:
            raise TrocaPendente(
                alheia.dirigente_id, alheia.dia_da_semana, deixada.territorio_id
            )

        cursor.execute(
            "INSERT INTO territorio_feito (territorio_id, data, dirigente_id)"
            " VALUES (%s, %s, %s) RETURNING id",
            (territorio_id, data, dirigente_id),
        )
        linha = cursor.fetchone()
        if linha is None:  # não acontece: o INSERT ... RETURNING devolve a linha
            raise RuntimeError("o banco não devolveu o id do feito")
        feito_id = int(linha[0])
        # A atribuição que este feito fecha: a do próprio dirigente, ou a de quem
        # tinha o território. Só vale se foi pega até a data da entrega.
        fechada = minha if minha is not None and deixada is None else alheia
        ligada = fechada.id if fechada is not None and fechada.inicio <= data else None

        if minha is not None and deixada is None:
            _fechar(cursor, minha.id, data, "terminou")
            resultado.precisam.append((minha.dirigente_id, minha.dia_da_semana))
        if alheia is not None:
            if deixada is not None and troca == "outro_fica_com_o_meu":
                _fechar(cursor, alheia.id, data, "trocada")
                _fechar(cursor, deixada.id, data, "trocada")
                _abrir(
                    cursor,
                    deixada.territorio_id,
                    alheia.dirigente_id,
                    alheia.dia_da_semana,
                    alheia.posicao,
                    alheia.saida_id,
                    data,
                )
                resultado.precisam.append((deixada.dirigente_id, deixada.dia_da_semana))
            else:
                motivo = "trocada" if deixada is not None else "terminou"
                _fechar(cursor, alheia.id, data, motivo)
                resultado.precisam.append((alheia.dirigente_id, alheia.dia_da_semana))
        if ligada is not None and pegou is not None:
            cursor.execute(
                "UPDATE atribuicao SET inicio = %s WHERE id = %s", (pegou, ligada)
            )
        elif ligada is None and pegou is not None:
            ligada = _abrir_ja_terminada(
                cursor, territorio_id, posicao_da_saida, saida_id, pegou, data
            )
        if ligada is not None:
            cursor.execute(
                "UPDATE territorio_feito SET atribuicao_id = %s WHERE id = %s",
                (ligada, feito_id),
            )
    return resultado


def _feito(cursor: psycopg.Cursor[Any], feito_id: int) -> tuple[int, int | None]:
    """O território do feito e a atribuição ligada, travando a linha.

    O que a rodada antiga guardou fica como história: não se corrige por aqui.
    """
    cursor.execute(
        "SELECT territorio_id, atribuicao_id FROM territorio_feito"
        " WHERE id = %s AND rodada_id IS NULL FOR UPDATE",
        (feito_id,),
    )
    linha = cursor.fetchone()
    if linha is None:
        raise FeitoInexistente
    return int(linha[0]), None if linha[1] is None else int(linha[1])


def corrigir_feito(
    feito_id: int,
    data: datetime.date,
    dirigente_id: int,
    pegou: datetime.date | None,
) -> None:
    """Corrige um feito: quem fez, o dia em que entregou e o dia em que pegou.

    O pedido diz o registro **inteiro** como ele deve ficar. `pegou` vazio diz
    "não sei quando pegou": a atribuição ligada, se havia, é apagada, porque o
    que ela guardava era justamente esse dia.
    """
    if pegou is not None and pegou > data:
        raise PegouDepoisDeEntregar
    with conexao() as conn, conn.cursor() as cursor:
        territorio_id, atribuicao_id = _feito(cursor, feito_id)
        _conferir_dirigente(cursor, dirigente_id)
        cursor.execute(
            "SELECT 1 FROM territorio_feito WHERE territorio_id = %s AND data = %s"
            " AND rodada_id IS NULL AND id <> %s",
            (territorio_id, data, feito_id),
        )
        if cursor.fetchone() is not None:
            raise JaFeito
        cursor.execute(
            "UPDATE territorio_feito SET data = %s, dirigente_id = %s WHERE id = %s",
            (data, dirigente_id, feito_id),
        )
        if atribuicao_id is not None and pegou is None:
            # A ligação some junto (ON DELETE SET NULL).
            cursor.execute("DELETE FROM atribuicao WHERE id = %s", (atribuicao_id,))
        elif atribuicao_id is not None:
            cursor.execute(
                "UPDATE atribuicao SET inicio = %s, fim = %s WHERE id = %s",
                (pegou, data, atribuicao_id),
            )
        elif pegou is not None:
            ligada = _abrir_ja_terminada(cursor, territorio_id, None, None, pegou, data)
            cursor.execute(
                "UPDATE territorio_feito SET atribuicao_id = %s WHERE id = %s",
                (ligada, feito_id),
            )


def apagar_feito(feito_id: int) -> None:
    """Apaga o feito e a atribuição que ele fechou: o registro some inteiro.

    O território volta a valer o que valia antes na fila (a última vez dele é a
    do feito anterior, ou nunca). O que está em mãos agora não é tocado.
    """
    with conexao() as conn, conn.cursor() as cursor:
        _, atribuicao_id = _feito(cursor, feito_id)
        cursor.execute("DELETE FROM territorio_feito WHERE id = %s", (feito_id,))
        if atribuicao_id is not None:
            cursor.execute("DELETE FROM atribuicao WHERE id = %s", (atribuicao_id,))


@dataclass
class ResultadoDaAtribuicao:
    # Sinais, e nunca recusas: `com_outro`, `fora_do_grupo`, `fora_da_ordem`.
    avisos: list[str] = field(default_factory=list)
    # A atribuição que nasceu: a tela guarda os avisos nela.
    id: int = 0


def atribuir(
    saida_id: int,
    territorio_id: int,
    data: datetime.date,
    *,
    no_lugar_de: int | None = None,
    acrescentar: bool = False,
) -> ResultadoDaAtribuicao:
    """Dá o território à **saída**.

    O território é sempre da saída, e não de um dirigente: quem dirigir nela
    fica com ele até terminar, seja o dirigente fixo da semana ou quem vier de
    fora no sábado e no domingo. Por isso não se diz quem recebe.

    Três jeitos, conforme o que o lugar (dia e posição) já tinha em mãos:

    - `no_lugar_de`: o id de uma atribuição **aberta deste lugar**. Só ela é
      fechada (`substituida`) e o novo território entra no lugar dela; as outras
      do lugar seguem como estão. Sem ela, `AtribuicaoInvalida`.
    - `acrescentar`: nada é fechado, e o lugar ganha mais um (o sábado com dois).
    - nenhum dos dois: substitui **tudo** o que o lugar tinha, inclusive
      atribuições antigas de dirigente. É o que a troca de casa do domingo usa:
      escolher a outra casa troca o território da saída 2, e não abre uma terceira.

    Os avisos dizem o que o Mii não proporia: o território está em mãos em outra
    saída (`com_outro`), a saída não o aceita (`fora_do_grupo`) ou há um mais
    antigo na fila do grupo (`fora_da_ordem`).
    """
    if no_lugar_de is not None and acrescentar:
        raise ValueError("no_lugar_de e acrescentar não valem juntos")
    resultado = ResultadoDaAtribuicao()
    with conexao() as conn, conn.cursor() as cursor:
        conferir_semana_aberta(cursor, data)
        saida = _saida(cursor, saida_id)
        _conferir_territorio(cursor, territorio_id)
        lugar = (saida.dia_da_semana, saida.posicao)
        abertas = _abertas(cursor)
        do_lugar = [a for a in abertas if (a.dia_da_semana, a.posicao) == lugar]
        if no_lugar_de is not None:
            anteriores = [a for a in do_lugar if a.id == no_lugar_de]
            if not anteriores:
                raise AtribuicaoInvalida
        elif acrescentar:
            anteriores = []
        else:
            anteriores = do_lugar
        ids_anteriores = {a.id for a in anteriores}
        em_maos = {a.territorio_id for a in abertas if a.id not in ids_anteriores}
        aceitos = permitidos(saida, _ativos(cursor))
        proposto, _ = proxima(aceitos, em_maos, _ultima_vez(cursor))
        # De quarta a domingo na visita a fila e os grupos não valem: o dono escolhe
        # à mão, e o único sinal que sobra é o território que já está em mãos. Vale
        # a visita ligada e também a semana marcada em Eventos, porque ela só liga na
        # quarta e o dono prepara a semana antes (ADR 0023).
        cursor.execute(
            "SELECT 1 FROM visita WHERE estado = 'ativa'"
            " AND date_trunc('week', inicio) = date_trunc('week', %s::date)"
            " UNION ALL SELECT 1 FROM evento WHERE visita"
            " AND semana = date_trunc('week', %s::date)::date + 2",
            (data, data),
        )
        em_visita = data.isoweekday() >= 3 and cursor.fetchone() is not None
        if territorio_id in em_maos:
            resultado.avisos.append("com_outro")
        if em_visita:
            pass
        elif territorio_id not in aceitos:
            resultado.avisos.append("fora_do_grupo")
        elif territorio_id not in em_maos and proposto not in (None, territorio_id):
            resultado.avisos.append("fora_da_ordem")

        for anterior in anteriores:
            _fechar(cursor, anterior.id, data, "substituida")
        resultado.id = _abrir(
            cursor,
            territorio_id,
            None,
            saida.dia_da_semana,
            saida.posicao,
            saida.id,
            data,
        )
    return resultado


def marcar_sem_saida(data: datetime.date, posicao: int) -> None:
    """Marca que o lugar (a data e a posição nela) **não tem saída nesta semana**.

    É por data, e não o `ativa` do cadastro: a saída continua existindo, só não
    acontece naquele dia. Repetir a marca não faz nada. O lugar precisa ter uma
    saída ativa no dia da semana da data, senão `SaidaInvalida`.
    """
    with conexao() as conn, conn.cursor() as cursor:
        conferir_semana_aberta(cursor, data)
        cursor.execute(
            "SELECT 1 FROM saida_de_campo"
            " WHERE dia_da_semana = %s AND posicao = %s AND ativa",
            (data.isoweekday(), posicao),
        )
        if cursor.fetchone() is None:
            raise SaidaInvalida
        cursor.execute(
            "INSERT INTO lugar_sem_saida (data, posicao) VALUES (%s, %s)"
            " ON CONFLICT DO NOTHING",
            (data, posicao),
        )


def desmarcar_sem_saida(data: datetime.date, posicao: int) -> None:
    """Tira a marca: a saída volta a acontecer naquela semana."""
    with conexao() as conn, conn.cursor() as cursor:
        conferir_semana_aberta(cursor, data)
        cursor.execute(
            "DELETE FROM lugar_sem_saida WHERE data = %s AND posicao = %s",
            (data, posicao),
        )


def liberar(atribuicao_id: int, data: datetime.date) -> None:
    """Devolve o território à fila **sem** contar como feito.

    A atribuição precisa estar em mãos (aberta e não pausada), senão
    `AtribuicaoInvalida`. Fecha como `interrompida`, o mesmo fim que a visita dá ao
    que sobrou: a fila não muda, porque o território não foi feito.
    """
    with conexao() as conn, conn.cursor() as cursor:
        conferir_semana_aberta(cursor, data)
        cursor.execute(
            "SELECT 1 FROM atribuicao WHERE id = %s AND fim IS NULL AND NOT pausada"
            " FOR UPDATE",
            (atribuicao_id,),
        )
        if cursor.fetchone() is None:
            raise AtribuicaoInvalida
        _fechar(cursor, atribuicao_id, data, "interrompida")


def _aberta_para_corrigir(
    cursor: psycopg.Cursor[Any], atribuicao_id: int
) -> tuple[int, datetime.date]:
    """O território e o início da aberta, pausada ou não, travando a linha."""
    cursor.execute(
        "SELECT territorio_id, inicio FROM atribuicao"
        " WHERE id = %s AND fim IS NULL FOR UPDATE",
        (atribuicao_id,),
    )
    linha = cursor.fetchone()
    if linha is None:
        raise AtribuicaoInvalida
    return int(linha[0]), linha[1]


def _fechar_corrigida(
    cursor: psycopg.Cursor[Any], atribuicao_id: int, data: datetime.date, motivo: str
) -> None:
    # Sai da pausa junto: a escala e o Meu campo leem `NOT pausada` sem olhar o fim,
    # e um território fechado ainda pausado sumiria das semanas em que esteve em mãos.
    cursor.execute(
        "UPDATE atribuicao SET fim = %s, motivo_do_fim = %s, pausada = false"
        " WHERE id = %s",
        (data, motivo, atribuicao_id),
    )


def terminar_pelo_relatorio(
    atribuicao_id: int, data: datetime.date, dirigente_id: int
) -> None:
    """O território em mãos (ou pausado para a visita) terminou em `data`.

    É a correção do Relatório para o que o Fechar a semana deixou como "continua"
    por engano. Por isso, como o resto do Relatório (ADR 0021), não confere a semana
    fechada, e aceita o pausado. Fora isso é o "Terminou" do fechamento: o feito
    nasce ligado à atribuição, que fecha como `terminou`, e o território vai para o
    fim da fila.
    """
    with conexao() as conn, conn.cursor() as cursor:
        territorio_id, inicio = _aberta_para_corrigir(cursor, atribuicao_id)
        if data < inicio:
            raise PegouDepoisDeEntregar
        _conferir_dirigente(cursor, dirigente_id)
        cursor.execute(
            "SELECT 1 FROM territorio_feito"
            " WHERE territorio_id = %s AND data = %s AND rodada_id IS NULL",
            (territorio_id, data),
        )
        if cursor.fetchone() is not None:
            raise JaFeito
        cursor.execute(
            "INSERT INTO territorio_feito"
            " (territorio_id, data, dirigente_id, atribuicao_id)"
            " VALUES (%s, %s, %s, %s)",
            (territorio_id, data, dirigente_id, atribuicao_id),
        )
        _fechar_corrigida(cursor, atribuicao_id, data, "terminou")


def devolver_pelo_relatorio(atribuicao_id: int, data: datetime.date) -> None:
    """O território em mãos (ou pausado) volta para a fila sem contar como feito.

    O "Volta para a fila" do fechamento, feito depois, pelo Relatório: sem conferir
    a semana fechada e aceitando o pausado (veja `terminar_pelo_relatorio`).
    """
    with conexao() as conn, conn.cursor() as cursor:
        _, inicio = _aberta_para_corrigir(cursor, atribuicao_id)
        if data < inicio:
            raise PegouDepoisDeEntregar
        _fechar_corrigida(cursor, atribuicao_id, data, "interrompida")


def fechar_semana(segunda: datetime.date) -> None:
    """Marca a semana (pela segunda-feira) como fechada. Repetir não faz nada."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO semana_fechada (segunda) VALUES (%s) ON CONFLICT DO NOTHING",
            (segunda,),
        )


def pausar(atribuicao_id: int) -> None:
    """Põe o território em espera: segue aberto, com o mesmo início, e o campo o ignora.

    É o "Continua (depois da visita)" do fechamento da semana que antecede a visita: o
    território sai da semana da visita e volta para a saída quando a visita acaba
    (`retomar_pausadas`, ou o encerrar da visita). Precisa estar em mãos, senão
    `AtribuicaoInvalida`.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE atribuicao SET pausada = true"
            " WHERE id = %s AND fim IS NULL AND NOT pausada",
            (atribuicao_id,),
        )
        if cursor.rowcount == 0:
            raise AtribuicaoInvalida


def retomar_pausadas() -> None:
    """Devolve às saídas tudo o que estava em espera para a visita."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("UPDATE atribuicao SET pausada = false WHERE pausada")


TAMANHO_DA_NOTA = 500


class SemAtribuicao(Exception):
    """A atribuição não existe ou não está mais em mãos."""


class QuadraInvalida(ValueError):
    """Uma quadra que o território não tem, ou a mesma em dois estados."""


def avancar(
    feitas: Collection[int],
    em_parte: Collection[int],
    novas_feitas: Collection[int],
    novas_em_parte: Collection[int],
) -> tuple[list[int], list[int]]:
    """O estado das quadras depois de uma resposta do dirigente.

    Uma quadra só avança (pendente, em parte, feita) e nunca volta: o que já
    estava feito continua, mesmo que a resposta não o marque. Quem desfaz é o
    administrador, na nota. Feita sai de "em parte".
    """
    todas_feitas = set(feitas) | set(novas_feitas)
    parte = (set(em_parte) | set(novas_em_parte)) - todas_feitas
    return sorted(todas_feitas), sorted(parte)


def conferir_quadras(
    quadras: int, feitas: Collection[int], em_parte: Collection[int]
) -> None:
    """Recusa o que não cabe no território: fora do número de quadras, ou a
    mesma quadra feita e em parte ao mesmo tempo."""
    usadas = [*feitas, *em_parte]
    if len(set(usadas)) != len(usadas) or any(q < 0 or q >= quadras for q in usadas):
        raise QuadraInvalida


def anotar(
    atribuicao_id: int,
    texto: str,
    pessoa_id: int | None,
    quadras: tuple[Sequence[int], Sequence[int]] | None = None,
) -> None:
    """Grava até onde o território em mãos foi feito. Texto vazio apaga a nota.

    Só na atribuição aberta: a nota é do território enquanto ele está em mãos.
    Depois que ele termina, a nota fica como estava, guardada na atribuição.
    `quadras` (feitas, em parte) troca o estado das quadras de uma vez; sem ele,
    as quadras ficam como estão. Quem chama é quem altera o campo: ele pode pôr
    qualquer estado, inclusive desfazer.
    """
    nota = texto.strip()
    with conexao() as conn, conn.cursor() as cursor:
        if quadras is not None:
            cursor.execute(
                "SELECT t.quadras FROM atribuicao a"
                " JOIN territorio t ON t.id = a.territorio_id"
                " WHERE a.id = %s AND a.fim IS NULL",
                (atribuicao_id,),
            )
            linha = cursor.fetchone()
            if linha is None:
                raise SemAtribuicao
            conferir_quadras(int(linha[0]), *quadras)
        cursor.execute(
            """
            UPDATE atribuicao
            SET nota = %(nota)s::text,
                nota_em = CASE WHEN %(nota)s::text IS NULL THEN NULL ELSE now() END,
                nota_por = CASE WHEN %(nota)s::text IS NULL THEN NULL
                                ELSE %(por)s::bigint END,
                quadras_feitas = coalesce(%(feitas)s::smallint[], quadras_feitas),
                quadras_em_parte = coalesce(%(parte)s::smallint[], quadras_em_parte)
            WHERE id = %(id)s AND fim IS NULL
            RETURNING id
            """,
            {
                "nota": nota or None,
                "por": pessoa_id,
                "id": atribuicao_id,
                "feitas": None if quadras is None else sorted(quadras[0]),
                "parte": None if quadras is None else sorted(quadras[1]),
            },
        )
        if cursor.fetchone() is None:
            raise SemAtribuicao
