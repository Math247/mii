"""A semana da visita do superintendente: ligar, pausar, desligar.

Tudo no cenário isolado do `conftest.py`: o que o campo e a visita gravam vai para
uma transação que nunca confirma.
"""

from typing import Any

import pytest
from conftest import DOMINGO, QUARTA, Cenario, csrf
from fastapi.testclient import TestClient

SEMANA_ANTES = "2097-02-27"  # uma quarta, a anterior à QUARTA


def _marcar(cenario: Cenario, quem: int | None) -> None:
    """Marca o superintendente de circuito (na transação isolada, que não confirma)."""
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "UPDATE pessoa SET superintendente = false WHERE superintendente"
        )
        if quem is not None:
            cursor.execute(
                "UPDATE pessoa SET superintendente = true WHERE id = %s", (quem,)
            )


def _ligar(cenario: Cenario, **corpo: Any) -> Any:
    # Por padrão, o superintendente é o primeiro dirigente de teste.
    if "marcar" not in corpo:
        _marcar(cenario, cenario.a)
    corpo.pop("marcar", None)
    corpo = {"inicio": QUARTA, "pausar": False} | corpo
    return cenario.cliente.post(
        "/api/campo/visita", json=corpo, headers=csrf(cenario.cliente)
    )


def _desligar(cenario: Cenario, data: str = DOMINGO) -> Any:
    return cenario.cliente.post(
        "/api/campo/visita/encerrar",
        json={"data": data},
        headers=csrf(cenario.cliente),
    )


def _pausadas(cenario: Cenario) -> list[int]:
    return [a["territorio_id"] for a in cenario.estado()["pausadas"]]


@pytest.mark.banco
def test_sem_visita_o_estado_diz_nulo_e_nada_pausado(cenario: Cenario) -> None:
    e = cenario.estado()
    assert e["visita"] is None
    assert e["pausadas"] == []


@pytest.mark.banco
def test_ligar_com_a_visita_aparece_no_estado(cenario: Cenario) -> None:
    r = _ligar(cenario)
    assert r.status_code == 201, r.text
    visita = cenario.estado()["visita"]
    assert visita["superintendente_id"] == cenario.a
    assert visita["inicio"] == QUARTA
    assert visita["superintendente_nome"]


@pytest.mark.banco
def test_ligar_pausando_tira_o_que_estava_em_maos_e_guarda_o_inicio(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    assert _ligar(cenario, pausar=True).status_code == 201
    e = cenario.estado()
    assert e["atribuicoes"] == []
    assert _pausadas(cenario) == [t[0]]
    assert e["pausadas"][0]["inicio"] == SEMANA_ANTES
    # O pausado não conta como em mãos: a fila o vê livre.
    assert cenario.maos() == {}


@pytest.mark.banco
def test_desligar_devolve_o_pausado_com_o_mesmo_inicio(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    _ligar(cenario, pausar=True)
    assert _desligar(cenario).status_code == 204
    e = cenario.estado()
    assert e["visita"] is None
    assert e["pausadas"] == []
    assert cenario.maos() == {t[0]: (3, 1)}
    assert e["atribuicoes"][0]["inicio"] == SEMANA_ANTES


@pytest.mark.banco
def test_ligar_sem_pausar_com_algo_em_maos_e_recusado(cenario: Cenario) -> None:
    cenario.atribuir(cenario.quarta, cenario.t[0])
    r = _ligar(cenario, pausar=False)
    assert (r.status_code, r.json()["detail"]) == (409, "ainda_ha_em_maos")
    assert cenario.estado()["visita"] is None
    assert cenario.maos() == {cenario.t[0]: (3, 1)}


@pytest.mark.banco
def test_so_ha_uma_visita_por_vez(cenario: Cenario) -> None:
    assert _ligar(cenario).status_code == 201
    r = _ligar(cenario)
    assert (r.status_code, r.json()["detail"]) == (409, "visita_em_andamento")


@pytest.mark.banco
def test_sem_superintendente_marcado_nao_liga(cenario: Cenario) -> None:
    _marcar(cenario, None)
    r = _ligar(cenario, marcar=False)
    assert (r.status_code, r.json()["detail"]) == (409, "sem_superintendente")
    assert cenario.estado()["visita"] is None


@pytest.mark.banco
def test_superintendente_desativado_nao_conta(cenario: Cenario) -> None:
    _marcar(cenario, cenario.a)
    with cenario.conn.cursor() as cursor:
        cursor.execute("UPDATE pessoa SET ativa = false WHERE id = %s", (cenario.a,))
    assert cenario.estado()["superintendente"] is None
    r = _ligar(cenario, marcar=False)
    assert (r.status_code, r.json()["detail"]) == (409, "sem_superintendente")


@pytest.mark.banco
def test_o_superintendente_da_visita_e_o_marcado_no_cadastro(cenario: Cenario) -> None:
    _marcar(cenario, cenario.b)
    assert cenario.estado()["superintendente"]["id"] == cenario.b
    assert _ligar(cenario, marcar=False).status_code == 201
    assert cenario.estado()["visita"]["superintendente_id"] == cenario.b
    # Mudar a marca depois não troca o superintendente de uma visita em andamento.
    _marcar(cenario, cenario.a)
    assert cenario.estado()["visita"]["superintendente_id"] == cenario.b


@pytest.mark.banco
def test_o_superintendente_pode_registrar_feito_sem_ser_dirigente(
    cenario: Cenario,
) -> None:
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "UPDATE pessoa SET dirigente = false WHERE id = %s", (cenario.a,)
        )
    _ligar(cenario)
    r = cenario.feito(cenario.t[0], cenario.a, QUARTA)
    assert r.status_code == 201, r.text


@pytest.mark.banco
def test_encerrar_sem_visita_da_409(cenario: Cenario) -> None:
    r = _desligar(cenario)
    assert (r.status_code, r.json()["detail"]) == (409, "sem_visita")


@pytest.mark.banco
def test_na_visita_vale_acrescentar_vários_e_so_avisa_o_que_esta_em_maos(
    cenario: Cenario,
) -> None:
    t = cenario.t
    _ligar(cenario)
    # t[4] está fora do que a quarta usa, e t[3] também: na visita não há aviso disso.
    r = cenario.atribuir(cenario.quarta, t[4], acrescentar=True)
    assert r.status_code == 201
    assert r.json()["avisos"] == []
    r = cenario.atribuir(cenario.quarta, t[3], acrescentar=True)
    assert r.json()["avisos"] == []
    # Dar o que já está em mãos avisa.
    r = cenario.atribuir(cenario.quarta, t[4], acrescentar=True)
    assert r.json()["avisos"] == ["com_outro"]
    assert set(cenario.maos()) == {t[3], t[4]}


@pytest.mark.banco
def test_fora_da_visita_os_avisos_de_grupo_continuam(cenario: Cenario) -> None:
    t = cenario.t
    r = cenario.atribuir(cenario.quarta, t[4])
    assert "fora_do_grupo" in r.json()["avisos"]


@pytest.mark.banco
def test_terminar_na_visita_vira_feito_normal_e_vai_para_o_fim_da_fila(
    cenario: Cenario,
) -> None:
    t = cenario.t
    _ligar(cenario)
    cenario.atribuir(cenario.quarta, t[0], QUARTA)
    assert cenario.feito(t[0], cenario.a, QUARTA).status_code == 201
    assert cenario.fila() == [*t[1:], t[0]]
    vezes = cenario.cliente.get(
        "/api/campo/relatorio", params={"inicio": "2097-01-01", "fim": "2097-12-31"}
    ).json()["territorios"]
    feitos = next(x["feitos"] for x in vezes if x["territorio_id"] == t[0])
    assert [f["dirigente_id"] for f in feitos] == [cenario.a]


@pytest.mark.banco
def test_desligar_fecha_o_da_visita_como_interrompida_e_a_fila_nao_muda(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    _ligar(cenario, pausar=True)
    cenario.atribuir(cenario.quarta, t[1], QUARTA, acrescentar=True)
    fila_antes = cenario.fila()
    assert _desligar(cenario).status_code == 204
    # O t[1], da visita, voltou para a fila sem ser feito; o t[0] voltou a valer.
    assert cenario.maos() == {t[0]: (3, 1)}
    assert cenario.fila() == fila_antes
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "SELECT motivo_do_fim FROM atribuicao WHERE territorio_id = %s"
            " AND fim IS NOT NULL",
            (t[1],),
        )
        assert cursor.fetchall() == [("interrompida",)]
        cursor.execute(
            "SELECT count(*) FROM territorio_feito WHERE territorio_id = %s", (t[1],)
        )
        assert cursor.fetchone() == (0,)


@pytest.mark.banco
def test_o_pausado_nao_atrapalha_a_visita_nem_a_proposta(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    _ligar(cenario, pausar=True)
    r = cenario.cliente.get("/api/campo/propostas", params={"saidas": [cenario.quarta]})
    # O t[0], pausado, não está em mãos: volta a ser o primeiro da fila.
    assert r.json()["propostas"][0]["territorio_id"] == t[0]


@pytest.mark.banco
def test_quem_so_consulta_nao_liga_nem_desliga(
    cliente: TestClient, consulta: None
) -> None:
    corpo = {"inicio": QUARTA, "pausar": False}
    assert (
        cliente.post("/api/campo/visita", json=corpo, headers=csrf(cliente)).status_code
        == 403
    )
    assert (
        cliente.post(
            "/api/campo/visita/encerrar", json={"data": DOMINGO}, headers=csrf(cliente)
        ).status_code
        == 403
    )
