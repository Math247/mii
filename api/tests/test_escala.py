"""A escala do campo (ADR 0014): quem dirige e a casa, por data.

Roda no `cenario`, que isola o que o campo grava numa transação que nunca
confirma. Nomes e datas são inventados.
"""

from typing import Any

import pytest
from conftest import DOMINGO, QUARTA, QUINTA, Cenario, csrf
from fastapi.testclient import TestClient

pytestmark = pytest.mark.banco


def _escala(c: Cenario, de: str = QUARTA, ate: str = DOMINGO) -> dict[str, Any]:
    r = c.cliente.get(f"/api/campo/escala?de={de}&ate={ate}")
    assert r.status_code == 200, r.text
    return dict(r.json())


def _gravar(c: Cenario, data: str, posicao: int, **corpo: Any) -> Any:
    return c.cliente.put(
        f"/api/campo/escala/{data}/{posicao}", json=corpo, headers=csrf(c.cliente)
    )


def test_gravar_atualizar_e_apagar(cenario: Cenario) -> None:
    c = cenario
    assert _escala(c)["escala"] == []

    assert _gravar(c, QUARTA, 1, dirigente_id=c.a).status_code == 204
    assert _escala(c)["escala"] == [
        {"data": QUARTA, "posicao": 1, "dirigente_id": c.a, "saida_id": None}
    ]

    assert _gravar(c, QUARTA, 1, dirigente_id=c.b).status_code == 204
    assert _escala(c)["escala"][0]["dirigente_id"] == c.b

    r = c.cliente.delete(f"/api/campo/escala/{QUARTA}/1", headers=csrf(c.cliente))
    assert r.status_code == 204
    assert _escala(c)["escala"] == []


def test_os_dois_vazios_apagam_a_linha(cenario: Cenario) -> None:
    c = cenario
    _gravar(c, QUARTA, 1, dirigente_id=c.a)
    assert _gravar(c, QUARTA, 1).status_code == 204
    assert _escala(c)["escala"] == []


def test_a_casa_do_domingo_se_grava_com_o_dirigente(cenario: Cenario) -> None:
    c = cenario
    r = _gravar(c, DOMINGO, 2, dirigente_id=c.a, saida_id=c.casa_b)
    assert r.status_code == 204
    assert _escala(c)["escala"] == [
        {"data": DOMINGO, "posicao": 2, "dirigente_id": c.a, "saida_id": c.casa_b}
    ]


def test_data_sem_saida_naquela_posicao_e_recusada(cenario: Cenario) -> None:
    c = cenario
    r = _gravar(c, QUARTA, 2, dirigente_id=c.a)
    assert r.status_code == 422
    assert r.json() == {"detail": "saida_invalida"}
    assert _escala(c)["escala"] == []


def test_casa_de_outro_dia_ou_posicao_e_recusada(cenario: Cenario) -> None:
    c = cenario
    # A quarta é de outro dia; a casa A é da posição 2, e não da 1.
    assert _gravar(c, DOMINGO, 2, saida_id=c.quarta).status_code == 422
    assert _gravar(c, DOMINGO, 1, saida_id=c.casa_a).status_code == 422
    assert _escala(c)["escala"] == []


def test_quem_nao_e_dirigente_e_recusado(
    cenario: Cenario, criadas: list[int], tipos: list[int]
) -> None:
    c = cenario
    r = c.cliente.post(
        "/api/pessoas",
        json={"nome": "Irmã Escala Comum", "partes": [tipos[0]]},
        headers=csrf(c.cliente),
    )
    assert r.status_code == 201, r.text
    criadas.append(r.json()["id"])

    r = _gravar(c, QUARTA, 1, dirigente_id=r.json()["id"])
    assert r.status_code == 422
    assert r.json() == {"detail": "nao_e_dirigente"}


def test_intervalo_de_tras_para_frente_ou_longo_demais_e_recusado(
    cenario: Cenario,
) -> None:
    c = cenario.cliente
    assert c.get(f"/api/campo/escala?de={DOMINGO}&ate={QUARTA}").status_code == 422
    r = c.get("/api/campo/escala?de=2097-01-01&ate=2097-03-31")
    assert r.status_code == 422
    assert r.json() == {"detail": "intervalo_invalido"}


def test_o_calendario_traz_sem_saida_e_os_territorios_do_lugar(
    cenario: Cenario,
) -> None:
    c = cenario
    assert c.atribuir(c.quarta, c.t[3], QUARTA).status_code == 201
    r = c.cliente.put(f"/api/campo/sem-saida/{DOMINGO}/2", headers=csrf(c.cliente))
    assert r.status_code == 204

    visto = _escala(c)
    assert visto["sem_saida"] == [{"data": DOMINGO, "posicao": 2, "pela_casa": None}]
    assert [
        (t["territorio_id"], t["data"], t["posicao"], t["em_maos"])
        for t in visto["territorios"]
    ] == [(c.t[3], QUARTA, 1, True)]
    # Fora do intervalo, nada.
    assert _escala(c, QUINTA, DOMINGO)["territorios"] == []


def test_quem_so_consulta_le_mas_nao_grava_a_escala(
    cliente: TestClient, consulta: None
) -> None:
    assert (
        cliente.get(f"/api/campo/escala?de={QUARTA}&ate={DOMINGO}").status_code == 200
    )
    caminho = f"/api/campo/escala/{QUARTA}/1"
    assert cliente.put(caminho, json={}, headers=csrf(cliente)).status_code == 403
    assert cliente.delete(caminho, headers=csrf(cliente)).status_code == 403


def test_o_calendario_traz_as_segundas_das_semanas_com_visita(cenario: Cenario) -> None:
    c = cenario
    assert _escala(c)["semanas_de_visita"] == []
    with c.conn.cursor() as cursor:
        # QUARTA (2097-03-06) é a quarta da semana que começa na segunda 2097-03-04.
        cursor.execute(
            "INSERT INTO evento (semana, tipo, visita)"
            " VALUES (%s, 'sem_reuniao', true)"
            " ON CONFLICT (semana) DO UPDATE SET visita = true",
            (QUARTA,),
        )
    assert _escala(c)["semanas_de_visita"] == ["2097-03-04"]
    # Uma semana que só toca o intervalo (o domingo) também conta.
    assert _escala(c, DOMINGO, DOMINGO)["semanas_de_visita"] == ["2097-03-04"]
    assert _escala(c, "2097-03-11", "2097-03-12")["semanas_de_visita"] == []


# ---------------------------------------------------------------------
# A casa que é a única saída do dia
# ---------------------------------------------------------------------


def _unica_do_dia(c: Cenario, ligada: bool) -> None:
    """Liga ou desliga a marca na casa B (a segunda do Domingo 2)."""
    r = c.cliente.put(
        f"/api/saidas-do-campo/{c.casa_b}",
        json={
            "dia_da_semana": 7,
            "posicao": 2,
            "nome": "Casa B de teste",
            "modo": "somente",
            "territorios": [c.t[2], c.t[4]],
            "ativa": True,
            "unica_do_dia": ligada,
        },
        headers=csrf(c.cliente),
    )
    assert r.status_code == 200, r.text
    assert r.json()["unica_do_dia"] is ligada


def _sem_saida(c: Cenario) -> dict[tuple[str, int], int | None]:
    """lugar -> a casa que o derrubou (None: marcado à mão), na escala e no campo."""
    da_escala = {
        (s["data"], s["posicao"]): s["pela_casa"] for s in _escala(c)["sem_saida"]
    }
    do_campo = {
        (s["data"], s["posicao"]): s["pela_casa"] for s in c.estado()["sem_saida"]
    }
    # As duas leituras (a do Calendário e a do campo) dizem o mesmo do que importa.
    assert da_escala.get((DOMINGO, 1)) == do_campo.get((DOMINGO, 1))
    return da_escala


def test_a_casa_unica_derruba_as_outras_posicoes_do_dia(cenario: Cenario) -> None:
    c = cenario
    _unica_do_dia(c, True)

    # Sem escala, nada muda: a marca só vale para a casa escolhida.
    assert (DOMINGO, 1) not in _sem_saida(c)

    # Escolhida a casa A (sem a marca): o Domingo 1 acontece.
    _gravar(c, DOMINGO, 2, saida_id=c.casa_a)
    assert (DOMINGO, 1) not in _sem_saida(c)

    # Escolhida a casa B (com a marca): o Domingo 1 fica sem saída, pela casa.
    _gravar(c, DOMINGO, 2, saida_id=c.casa_b)
    assert _sem_saida(c)[(DOMINGO, 1)] == c.casa_b
    # A própria posição da casa continua acontecendo.
    assert (DOMINGO, 2) not in _sem_saida(c)

    # Trocar a casa desfaz sozinho, sem ninguém mexer no Domingo 1.
    _gravar(c, DOMINGO, 2, saida_id=c.casa_a)
    assert (DOMINGO, 1) not in _sem_saida(c)


def test_o_sem_saida_marcado_a_mao_sobrevive_a_troca_da_casa(cenario: Cenario) -> None:
    c = cenario
    _unica_do_dia(c, True)
    r = c.cliente.put(f"/api/campo/sem-saida/{DOMINGO}/1", headers=csrf(c.cliente))
    assert r.status_code == 204

    _gravar(c, DOMINGO, 2, saida_id=c.casa_b)
    assert _sem_saida(c)[(DOMINGO, 1)] == c.casa_b

    # Com a casa trocada, sobra só o que foi marcado à mão.
    _gravar(c, DOMINGO, 2, saida_id=c.casa_a)
    assert _sem_saida(c)[(DOMINGO, 1)] is None
