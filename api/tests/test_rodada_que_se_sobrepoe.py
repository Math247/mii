"""A rodada seguinte já começa quando os territórios livres da atual acabam."""

import datetime
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import campanha, campo
from app.campo import Concluindo, Estado, propostas_para, proxima
from app.config import config

# ---------------------------------------------------------------------
# A regra pura: sem banco
# ---------------------------------------------------------------------

ATIVOS = [1, 2, 3, 4]
SEGUNDA, TERCA, QUARTA, QUINTA, SEXTA, SABADO, DOMINGO = range(1, 8)


def _d(dia: int) -> datetime.date:
    return datetime.date(2026, 9, dia)


def test_sem_preferido_vai_o_feito_ha_mais_tempo_e_nao_o_de_menor_numero() -> None:
    ultima = {1: _d(20), 2: _d(5), 3: _d(12), 4: _d(9)}
    assert proxima([], ATIVOS, set(), set(), ultima) == (2, "qualquer")


def test_quem_nunca_foi_feito_vai_antes_de_todos() -> None:
    assert proxima([], ATIVOS, set(), set(), {1: _d(1), 2: _d(2)}) == (3, "qualquer")


def test_no_empate_vale_o_menor_numero() -> None:
    ultima = {1: _d(7), 2: _d(7), 3: _d(7), 4: _d(7)}
    assert proxima([], ATIVOS, set(), set(), ultima) == (1, "qualquer")


def test_sem_historico_nenhum_continua_valendo_o_menor_numero() -> None:
    assert proxima([], ATIVOS, set(), set()) == (1, "qualquer")


def test_o_preferido_do_dia_continua_vindo_antes_do_feito_ha_mais_tempo() -> None:
    ultima = {1: _d(1), 2: _d(25), 3: _d(2), 4: _d(3)}
    assert proxima([2], ATIVOS, set(), set(), ultima) == (2, "preferido")


def test_quando_os_livres_acabam_a_proxima_rodada_ja_comeca() -> None:
    # Faltam o 3 e o 4, e os dois estão em mãos: o dia vazio recebe da seguinte.
    ultima = {1: _d(20), 2: _d(5)}
    r = proxima([], ATIVOS, {1, 2}, {3, 4}, ultima, pode_adiantar=True)
    assert r == (2, "proxima_rodada")  # o 2 foi feito há mais tempo


def test_na_proxima_rodada_o_preferido_do_dia_tambem_vem_primeiro() -> None:
    ultima = {1: _d(20), 2: _d(5)}
    r = proxima([1], ATIVOS, {1, 2}, {3, 4}, ultima, pode_adiantar=True)
    assert r == (1, "proxima_rodada")


def test_na_proxima_rodada_o_que_esta_em_maos_nao_e_proposto() -> None:
    # O 3 está em mãos da rodada que conclui: não pode ser dado de novo.
    r = proxima([3], ATIVOS, {1, 2, 4}, {3}, {1: _d(1), 2: _d(2), 4: _d(3)}, True)
    assert r == (1, "proxima_rodada")


def test_sem_pode_adiantar_continua_sendo_todos_em_maos() -> None:
    assert proxima([], ATIVOS, {1, 2}, {3, 4}, None, pode_adiantar=False) == (
        None,
        "todos_em_maos",
    )


def test_so_adianta_se_ha_livre_para_a_proxima() -> None:
    # Tudo está em mãos: nem a rodada seguinte tem o que dar.
    assert proxima([], ATIVOS, set(), {1, 2, 3, 4}, None, True) == (
        None,
        "todos_em_maos",
    )


def test_o_lote_usa_os_livres_da_rodada_antes_de_comecar_a_seguinte() -> None:
    # Resta o 4 na rodada atual (feitos 1, 2; em mãos o 3): dois dias vazios.
    r = propostas_para(
        [QUINTA, SEXTA],
        {},
        ATIVOS,
        {1, 2},
        {3},
        set(),
        {1: _d(20), 2: _d(5)},
        pode_adiantar=True,
    )
    # A quinta leva o último livre da rodada; a sexta já é da rodada seguinte.
    assert r == [(QUINTA, 4, "qualquer"), (SEXTA, 2, "proxima_rodada")]


def test_o_lote_da_rodada_seguinte_nao_repete_territorio() -> None:
    r = propostas_para(
        [QUINTA, SEXTA, SABADO],
        {},
        ATIVOS,
        {1, 2},
        {3, 4},
        set(),
        {1: _d(20), 2: _d(5)},
        pode_adiantar=True,
    )
    assert r == [
        (QUINTA, 2, "proxima_rodada"),
        (SEXTA, 1, "proxima_rodada"),
        (SABADO, None, "todos_em_maos"),
    ]


def test_o_lote_da_rodada_seguinte_prefere_o_preferido_ao_mais_antigo() -> None:
    r = propostas_para(
        [QUINTA, SABADO],
        {SABADO: [1]},
        ATIVOS,
        {1, 2},
        {3, 4},
        set(),
        {1: _d(20), 2: _d(5)},
        pode_adiantar=True,
    )
    assert r == [(QUINTA, 2, "proxima_rodada"), (SABADO, 1, "proxima_rodada")]


def test_o_lote_respeita_o_que_o_dono_reservou_na_proxima_rodada() -> None:
    r = propostas_para(
        [QUINTA],
        {},
        ATIVOS,
        {1, 2},
        {3, 4},
        {2},
        {1: _d(20), 2: _d(5)},
        pode_adiantar=True,
    )
    assert r == [(QUINTA, 1, "proxima_rodada")]


def test_o_lote_sem_pode_adiantar_nao_cruza_para_a_proxima() -> None:
    r = propostas_para(
        [QUINTA], {}, ATIVOS, {1, 2}, {3, 4}, set(), None, pode_adiantar=False
    )
    assert r == [(QUINTA, None, "todos_em_maos")]


def test_o_excluido_nao_e_proposto_e_nao_libera_a_proxima_rodada() -> None:
    """O que um dia acabou de entregar continua livre: ninguém vai gastá-lo."""
    # Resta só o 4 na atual, e ele é o excluído: o dia fica sem proposta, em vez
    # de começar a rodada seguinte com um livre ainda na atual.
    r = propostas_para(
        [QUINTA],
        {},
        ATIVOS,
        {1, 2},
        {3},
        set(),
        {1: _d(20), 2: _d(5)},
        pode_adiantar=True,
        excluidos={4},
    )
    assert r == [(QUINTA, None, "todos_em_maos")]


def test_o_excluido_tambem_nao_e_proposto_da_proxima_rodada() -> None:
    r = propostas_para(
        [QUINTA],
        {},
        ATIVOS,
        {1, 2},
        {3, 4},
        set(),
        {1: _d(20), 2: _d(5)},
        pode_adiantar=True,
        excluidos={2},
    )
    assert r == [(QUINTA, 1, "proxima_rodada")]


def test_o_reservado_pelo_dono_continua_liberando_a_proxima_rodada() -> None:
    """Diferente do excluído: o reservado vai ser salvo e gastar o livre da atual."""
    r = propostas_para(
        [QUINTA],
        {},
        ATIVOS,
        {1, 2},
        {3},
        {4},
        {1: _d(20), 2: _d(5)},
        pode_adiantar=True,
    )
    assert r == [(QUINTA, 2, "proxima_rodada")]


def test_o_lote_ordena_pelo_feito_ha_mais_tempo_dentro_da_rodada() -> None:
    r = propostas_para(
        [QUARTA, QUINTA],
        {},
        ATIVOS,
        set(),
        set(),
        set(),
        {1: _d(20), 2: _d(5), 3: _d(12), 4: _d(9)},
    )
    assert r == [(QUARTA, 2, "qualquer"), (QUINTA, 4, "qualquer")]


# ---------------------------------------------------------------------
# O banco: numa transação que nunca confirma
# ---------------------------------------------------------------------
# Estes testes mexem em rodadas, que no banco de quem desenvolve incluem a de
# verdade. Tudo o que existe sai da conta **dentro da transação** (as rodadas
# viram encerradas, os territórios reais saem de uso, as campanhas somem) e é
# desfeito no fim: nada é confirmado.


def _dia(n: int) -> datetime.date:
    """A data de um dia da semana (1 = segunda), numa semana de 2097."""
    return datetime.date(2097, 3, 3) + datetime.timedelta(days=n)


@dataclass
class Mundo:
    conn: psycopg.Connection
    t: list[int]  # quatro territórios de teste
    dirigente: int

    def rodadas(self) -> dict[int, str]:
        """As rodadas que não estão encerradas: id -> estado."""
        with self.conn.cursor() as cur:
            cur.execute("SELECT id, estado FROM rodada WHERE estado <> 'encerrada'")
            return {int(i): str(e) for i, e in cur.fetchall()}

    def rodada_do_feito(self, territorio: int) -> int:
        with self.conn.cursor() as cur:
            cur.execute(
                "SELECT rodada_id FROM territorio_feito WHERE territorio_id = %s"
                " ORDER BY id DESC",
                (territorio,),
            )
            linha = cur.fetchone()
            assert linha is not None
            return int(linha[0])

    def estado_de(self, rodada: int) -> str:
        with self.conn.cursor() as cur:
            cur.execute("SELECT estado FROM rodada WHERE id = %s", (rodada,))
            linha = cur.fetchone()
            assert linha is not None
            return str(linha[0])

    def feito(
        self, territorio: int, dia: int, quem: int | None = None
    ) -> campo.ResultadoDoFeito:
        return campo.registrar_feito(territorio, _dia(dia), quem or self.dirigente)


@pytest.fixture
def mundo(monkeypatch: pytest.MonkeyPatch) -> Iterator[Mundo]:
    conn = psycopg.connect(config.banco_url)

    @contextmanager
    def conexao_isolada() -> Iterator[psycopg.Connection]:
        yield conn

    monkeypatch.setattr(campo, "conexao", conexao_isolada)
    monkeypatch.setattr(campanha, "conexao", conexao_isolada)
    with conn.cursor() as cur:
        cur.execute("DELETE FROM campanha")
        # O índice de "uma aberta por dia" vale para o banco todo, não por rodada:
        # o que o dono tem em mãos de verdade (a semana dele) bateria no que o
        # teste dá aos mesmos dias. Tudo isto é desfeito no fim.
        cur.execute(
            "UPDATE atribuicao SET fim = inicio, motivo_do_fim = 'interrompida'"
            " WHERE fim IS NULL"
        )
        cur.execute(
            "UPDATE rodada SET estado = 'encerrada', pausada_como = NULL,"
            " fim = COALESCE(fim, inicio)"
        )
        cur.execute("UPDATE territorio SET ativo = false WHERE numero < 9000")
        ids = []
        for numero in (9601, 9602, 9603, 9604):
            cur.execute(
                "INSERT INTO territorio (numero) VALUES (%s) RETURNING id", (numero,)
            )
            linha = cur.fetchone()
            assert linha is not None
            ids.append(int(linha[0]))
        cur.execute(
            "INSERT INTO pessoa (nome, grupo, dirigente)"
            " VALUES ('Dirigente Sobreposicao Teste', 'irmao', true) RETURNING id"
        )
        linha = cur.fetchone()
        assert linha is not None
    yield Mundo(conn, ids, int(linha[0]))
    conn.rollback()
    conn.close()


def _quase_tudo_em_maos(m: Mundo) -> int:
    """Faltam só o t2 e o t3, e estão em mãos da terça e da quarta.

    O t1 foi feito há mais tempo que o t0. Devolve a rodada ativa.
    """
    t0, t1, t2, t3 = m.t
    campo.registrar_feito(t1, datetime.date(2097, 3, 1), m.dirigente)
    campo.registrar_feito(t0, _dia(1), m.dirigente)
    campo.atribuir(TERCA, t2, _dia(TERCA))
    campo.atribuir(QUARTA, t3, _dia(QUARTA))
    e = campo.estado()
    assert e.rodada_id is not None
    return e.rodada_id


@pytest.mark.banco
def test_propor_nao_cria_a_rodada_seguinte_so_salvar_cria(mundo: Mundo) -> None:
    t0, t1, *_ = mundo.t
    antiga = _quase_tudo_em_maos(mundo)
    propostas = campo.propor_varios([QUINTA, SEXTA])
    # O t1 foi feito há mais tempo (01/03) que o t0 (04/03): vem primeiro.
    assert propostas == [
        (QUINTA, t1, "proxima_rodada"),
        (SEXTA, t0, "proxima_rodada"),
    ]
    # Nada foi gravado: a rodada segue sendo uma só, e continua ativa.
    assert mundo.rodadas() == {antiga: "ativa"}
    assert campo.estado().concluindo is None


@pytest.mark.banco
def test_salvar_o_primeiro_da_proxima_faz_a_rodada_virar(mundo: Mundo) -> None:
    _t0, t1, t2, t3 = mundo.t
    antiga = _quase_tudo_em_maos(mundo)

    r = campo.atribuir(QUINTA, t1, _dia(QUINTA))
    assert r.avisos == []  # não é "já feito": é o começo da rodada seguinte

    estados = mundo.rodadas()
    assert estados[antiga] == "concluindo"
    nova = next(i for i, e in estados.items() if e == "ativa")
    assert nova != antiga

    e = campo.estado()
    assert e.rodada_id == nova
    assert e.feitos == []  # a rodada nova começa do zero
    assert e.concluindo is not None
    assert e.concluindo.rodada_id == antiga
    assert e.concluindo.feitos == 2
    assert e.concluindo.faltam == [t2, t3]
    em_maos = {a.territorio_id: a.rodada_id for a in e.atribuicoes}
    assert em_maos == {t1: nova, t2: antiga, t3: antiga}


@pytest.mark.banco
def test_o_segundo_dia_vazio_ja_cai_na_rodada_nova(mundo: Mundo) -> None:
    t0, t1, *_ = mundo.t
    _quase_tudo_em_maos(mundo)
    campo.atribuir(QUINTA, t1, _dia(QUINTA))
    r = campo.atribuir(SEXTA, t0, _dia(SEXTA))
    assert r.avisos == []  # na rodada nova, o t0 ainda não foi feito
    nova = campo.estado().rodada_id
    do_t0 = [a for a in campo.estado().atribuicoes if a.territorio_id == t0]
    assert {a.rodada_id for a in do_t0} == {nova}


@pytest.mark.banco
def test_terminou_conta_na_rodada_de_onde_o_territorio_saiu(mundo: Mundo) -> None:
    _t0, t1, t2, t3 = mundo.t
    antiga = _quase_tudo_em_maos(mundo)
    campo.atribuir(QUINTA, t1, _dia(QUINTA))
    nova = campo.estado().rodada_id

    # A terça terminou o t2, que era da rodada anterior: conta nela.
    campo.registrar_feito(t2, _dia(TERCA), mundo.dirigente)
    assert mundo.rodada_do_feito(t2) == antiga
    assert mundo.estado_de(antiga) == "concluindo"  # ainda falta o t3
    assert campo.estado().concluindo is not None
    assert campo.estado().concluindo.faltam == [t3]  # type: ignore[union-attr]

    # A quinta terminou o t1, que é da rodada nova: conta nela.
    campo.registrar_feito(t1, _dia(QUINTA), mundo.dirigente)
    assert mundo.rodada_do_feito(t1) == nova


@pytest.mark.banco
def test_a_rodada_anterior_fecha_sozinha_quando_o_ultimo_pendente_e_feito(
    mundo: Mundo,
) -> None:
    _t0, t1, t2, t3 = mundo.t
    antiga = _quase_tudo_em_maos(mundo)
    campo.atribuir(QUINTA, t1, _dia(QUINTA))
    campo.registrar_feito(t2, _dia(TERCA), mundo.dirigente)

    r = mundo.feito(t3, QUARTA)
    assert r.anterior_encerrada is True
    assert r.rodada_encerrada is False  # a ativa segue
    assert mundo.estado_de(antiga) == "encerrada"
    assert campo.estado().concluindo is None


@pytest.mark.banco
def test_a_anterior_fecha_se_ninguem_mais_tem_em_maos_o_que_falta(mundo: Mundo) -> None:
    t0, t1, _t2, _t3 = mundo.t
    antiga = _quase_tudo_em_maos(mundo)
    campo.atribuir(QUINTA, t1, _dia(QUINTA))
    # A terça e a quarta largam o que tinham da rodada anterior, trocando por
    # outros territórios: nada mais vai terminá-la.
    campo.atribuir(TERCA, t0, _dia(TERCA))
    assert mundo.estado_de(antiga) == "concluindo"  # ainda falta a quarta largar
    campo.atribuir(QUARTA, t1, _dia(QUARTA))
    assert mundo.estado_de(antiga) == "encerrada"
    assert campo.estado().concluindo is None


@pytest.mark.banco
def test_terminar_um_territorio_que_a_rodada_ja_tem_como_feito_libera_o_dia(
    mundo: Mundo,
) -> None:
    """O dia que o segura (escolha do dono, com o aviso de já feito) não trava."""
    t0, t1, _t2, _t3 = mundo.t
    campo.registrar_feito(t0, _dia(1), mundo.dirigente)
    r = campo.atribuir(QUARTA, t0, _dia(QUARTA))
    assert "ja_feito" in r.avisos
    res = campo.registrar_feito(t0, _dia(QUARTA), mundo.dirigente)
    assert res.precisam == [(None, QUARTA)]
    # O dia foi liberado, e o feito não foi contado duas vezes.
    assert campo.estado().atribuicoes == []
    with mundo.conn.cursor() as cur:
        cur.execute(
            "SELECT count(*) FROM territorio_feito WHERE territorio_id = %s", (t0,)
        )
        assert cur.fetchone() == (1,)
    # Registrá-lo de novo, sem ninguém o segurando, continua sendo recusado.
    with pytest.raises(campo.JaFeito):
        campo.registrar_feito(t0, _dia(QUINTA), mundo.dirigente)
    campo.atribuir(QUARTA, t1, _dia(QUARTA))


@pytest.mark.banco
def test_o_unico_livre_ser_o_entregue_nao_faz_o_dia_receber_o_de_outra_rodada(
    mundo: Mundo,
) -> None:
    """O estado que a simulação achou: um território feito, dois em mãos, e um
    único livre, que é justamente o que o dia acabou de entregar."""
    t0, t1, t2, t3 = mundo.t
    campo.registrar_feito(t0, _dia(1), mundo.dirigente)
    campo.atribuir(TERCA, t1, _dia(TERCA))
    campo.atribuir(QUARTA, t2, _dia(QUARTA))
    # Sem excluir nada, o livre é proposto.
    assert campo.propor_varios([QUINTA]) == [(QUINTA, t3, "qualquer")]
    # O dia acabou de entregar o t3: ele não volta, e o dia também não recebe o t0
    # (feito nesta rodada) como se a rodada seguinte já tivesse começado, porque
    # na atual o t3 continua livre. Salvar o t0 aqui o poria numa rodada que já o
    # tem como feito, e o dia nunca mais conseguiria terminá-lo.
    assert campo.propor_varios([QUINTA], excluidos=[t3]) == [
        (QUINTA, None, "todos_em_maos")
    ]


@pytest.mark.banco
def test_a_rodada_que_fecha_fecha_tambem_o_que_sobrou_em_maos(mundo: Mundo) -> None:
    """Um território que sai de uso com o dia não pode segurar o dia para sempre."""
    t0, t1, t2, t3 = mundo.t
    campo.registrar_feito(t0, _dia(1), mundo.dirigente)
    campo.registrar_feito(t1, _dia(1), mundo.dirigente)
    campo.atribuir(TERCA, t2, _dia(TERCA))
    # O t2 sai de uso enquanto está em mãos: não conta mais como pendente.
    with mundo.conn.cursor() as cur:
        cur.execute("UPDATE territorio SET ativo = false WHERE id = %s", (t2,))
    campo.registrar_feito(t3, _dia(QUARTA), mundo.dirigente)  # fecha a rodada
    assert campo.estado().rodada_id is None
    with mundo.conn.cursor() as cur:
        cur.execute(
            "SELECT count(*) FROM atribuicao WHERE territorio_id = %s AND fim IS NULL",
            (t2,),
        )
        assert cur.fetchone() == (0,)
    # E o dia fica livre para receber outro território, sem erro do banco.
    campo.atribuir(TERCA, t3, _dia(TERCA))


@pytest.mark.banco
def test_nao_vira_se_ainda_ha_livre_na_rodada(mundo: Mundo) -> None:
    t0, t1, _t2, _ = mundo.t
    campo.registrar_feito(t0, _dia(1), mundo.dirigente)
    campo.atribuir(TERCA, t1, _dia(TERCA))
    # O t2 e o t3 estão livres: dar o t0, já feito, é só uma escolha fora da ordem.
    r = campo.atribuir(QUARTA, t0, _dia(QUARTA))
    assert "ja_feito" in r.avisos
    assert len(mundo.rodadas()) == 1
    assert campo.estado().concluindo is None


@pytest.mark.banco
def test_com_uma_rodada_ja_concluindo_nao_ha_uma_terceira(mundo: Mundo) -> None:
    t0, t1, _t2, _t3 = mundo.t
    _quase_tudo_em_maos(mundo)
    campo.atribuir(QUINTA, t1, _dia(QUINTA))
    # Na rodada nova, o t0 já foi feito, e o resto está em mãos: o t1 dela, e o
    # t2 e o t3 da anterior. Uma terceira rodada seria tentadora (o t0 está livre),
    # mas há uma concluindo, e só pode haver uma.
    campo.registrar_feito(t0, _dia(SEXTA), mundo.dirigente)
    assert campo.propor_varios([SABADO]) == [(SABADO, None, "todos_em_maos")]
    r = campo.atribuir(SABADO, t0, _dia(SABADO))
    assert "ja_feito" in r.avisos  # é só uma escolha fora da ordem
    assert len(mundo.rodadas()) == 2


@pytest.mark.banco
def test_a_campanha_pausa_as_duas_e_devolve_cada_uma_como_estava(mundo: Mundo) -> None:
    _t0, t1, *_ = mundo.t
    antiga = _quase_tudo_em_maos(mundo)
    campo.atribuir(QUINTA, t1, _dia(QUINTA))
    nova = campo.estado().rodada_id
    assert nova is not None

    campanha.iniciar(_dia(SEXTA), _dia(SEXTA) + datetime.timedelta(days=30), "Teste")
    assert mundo.estado_de(antiga) == "pausada"
    assert mundo.estado_de(nova) == "pausada"
    # O que estava em mãos foi interrompido, nas duas.
    with mundo.conn.cursor() as cur:
        cur.execute(
            "SELECT count(*) FROM atribuicao WHERE rodada_id = ANY(%s) AND fim IS NULL",
            ([antiga, nova],),
        )
        assert cur.fetchone() == (0,)

    campanha.encerrar(_dia(SABADO))
    assert mundo.estado_de(antiga) == "concluindo"
    assert mundo.estado_de(nova) == "ativa"
    assert campo.estado().rodada_id == nova


@pytest.mark.banco
def test_na_campanha_a_rodada_seguinte_nao_comeca(mundo: Mundo) -> None:
    t0, t1, t2, t3 = mundo.t
    campanha.iniciar(_dia(1), _dia(1) + datetime.timedelta(days=30), "Teste")
    campo.registrar_feito(t0, _dia(1), mundo.dirigente)
    campo.registrar_feito(t1, _dia(2), mundo.dirigente)
    campo.atribuir(QUARTA, t2, _dia(QUARTA))
    campo.atribuir(QUINTA, t3, _dia(QUINTA))
    # Tudo o que falta está em mãos, mas a campanha é um ciclo só.
    assert campo.propor_varios([SEXTA]) == [(SEXTA, None, "todos_em_maos")]


# ---------------------------------------------------------------------
# A API
# ---------------------------------------------------------------------


@pytest.mark.banco
def test_a_rota_diz_qual_rodada_esta_concluindo_e_o_que_veio_dela(
    cliente: TestClient, consulta: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    hoje = datetime.date(2097, 3, 6)
    falso = Estado(
        rodada_id=20,
        inicio=hoje,
        feitos=[],
        atribuicoes=[
            campo.Atribuicao(1, 7, None, 2, hoje, rodada_id=19),
            campo.Atribuicao(2, 8, None, 4, hoje, rodada_id=20),
        ],
        concluindo=Concluindo(19, hoje, 28, [7]),
    )
    monkeypatch.setattr(campo, "estado", lambda: falso)
    corpo = cliente.get("/api/rodada").json()
    assert corpo["concluindo"] == {
        "rodada_id": 19,
        "inicio": "2097-03-06",
        "feitos": 28,
        "faltam": [7],
    }
    assert [a["da_rodada_anterior"] for a in corpo["atribuicoes"]] == [True, False]


@pytest.mark.banco
def test_sem_rodada_concluindo_a_rota_devolve_nulo(
    cliente: TestClient, consulta: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(campo, "estado", lambda: Estado(None, None, [], []))
    assert cliente.get("/api/rodada").json()["concluindo"] is None


@pytest.mark.banco
def test_a_proposta_de_um_dia_aceita_o_motivo_da_rodada_seguinte(
    cliente: TestClient, consulta: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(campo, "propor", lambda dia: (5, "proxima_rodada"))
    r = cliente.get("/api/rodada/proposta?dia=4")
    assert r.status_code == 200
    assert r.json() == {"territorio_id": 5, "motivo": "proxima_rodada"}
