"""Os eventos da semana."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.banco import conexao
from app.csrf import CABECALHO
from app.sessoes import COOKIE_CSRF

pytestmark = pytest.mark.banco

# Quartas de um ano distante, para não esbarrar nos dados reais.
QUARTA = "2097-03-06"
OUTRA_QUARTA = "2097-03-13"


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@pytest.fixture(autouse=True)
def _limpar(usuario: dict[str, str]) -> Iterator[None]:
    yield
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM evento WHERE semana >= '2097-01-01'")


def _put(cliente: TestClient, semana: str, **corpo: object):  # type: ignore[no-untyped-def]
    return cliente.put(f"/api/eventos/{semana}", json=corpo, headers=_csrf(cliente))


def test_so_administrador_grava(cliente: TestClient, consulta: None) -> None:
    assert _put(cliente, QUARTA, tipo="sem_reuniao").status_code == 403
    assert cliente.get(f"/api/eventos?de={QUARTA}&ate={QUARTA}").status_code == 200


def test_grava_lista_troca_e_apaga(cliente: TestClient, administrador: None) -> None:
    r = _put(cliente, QUARTA, tipo="muda_dia", dia="2097-03-04")
    assert r.status_code == 200
    lista = cliente.get(f"/api/eventos?de={QUARTA}&ate={OUTRA_QUARTA}").json()
    assert lista == [
        {
            "semana": QUARTA,
            "tipo": "muda_dia",
            "dia": "2097-03-04",
            "descricao": None,
            "visita": False,
        }
    ]
    r = _put(cliente, QUARTA, tipo="sem_reuniao", descricao="  Visita  ")
    assert r.json()["descricao"] == "Visita" and r.json()["dia"] is None
    apagado = cliente.delete(f"/api/eventos/{QUARTA}", headers=_csrf(cliente))
    assert apagado.status_code == 204
    assert cliente.get(f"/api/eventos?de={QUARTA}&ate={QUARTA}").json() == []


def test_semana_precisa_ser_quarta(cliente: TestClient, administrador: None) -> None:
    assert _put(cliente, "2097-03-07", tipo="sem_reuniao").status_code == 422


def test_dia_fora_da_semana_ou_igual_a_quarta_e_recusado(
    cliente: TestClient, administrador: None
) -> None:
    assert _put(cliente, QUARTA, tipo="muda_dia", dia="2097-03-13").status_code == 422
    assert _put(cliente, QUARTA, tipo="muda_dia", dia=QUARTA).status_code == 422


def test_dia_so_com_muda_dia_e_etiqueta_nao_existe_mais(
    cliente: TestClient, administrador: None
) -> None:
    assert (
        _put(cliente, QUARTA, tipo="sem_reuniao", dia="2097-03-04").status_code == 422
    )
    assert _put(cliente, QUARTA, tipo="muda_dia").status_code == 422
    assert _put(cliente, QUARTA, tipo="etiqueta", descricao="Visita").status_code == 422


def test_a_descricao_e_opcional_nos_dois_tipos(
    cliente: TestClient, administrador: None
) -> None:
    sem = _put(cliente, QUARTA, tipo="sem_reuniao")
    assert sem.status_code == 200 and sem.json()["descricao"] is None
    muda = _put(
        cliente,
        QUARTA,
        tipo="muda_dia",
        dia="2097-03-05",
        descricao="Visita do superintendente",
    )
    assert muda.json()["descricao"] == "Visita do superintendente"
    vazia = _put(cliente, QUARTA, tipo="muda_dia", dia="2097-03-05", descricao="  ")
    assert vazia.json()["descricao"] is None


def test_sem_reuniao_numa_semana_com_partes_e_409(
    cliente: TestClient, administrador: None, criadas: list[int], tipos: list[int]
) -> None:
    ids = []
    for nome in ("Irmã Eventos A", "Irmã Eventos B"):
        r = cliente.post(
            "/api/pessoas",
            json={"nome": nome, "partes": [tipos[0]], "grupo": "irma"},
            headers=_csrf(cliente),
        )
        ids.append(r.json()["id"])
        criadas.append(r.json()["id"])
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO designacao (data, tipo_de_parte_id, principal_id, ajudante_id)"
            " VALUES (%s, %s, %s, %s)",
            (QUARTA, tipos[0], ids[0], ids[1]),
        )
    assert _put(cliente, QUARTA, tipo="sem_reuniao").status_code == 409
    # A mudança de dia não esbarra nas partes.
    assert _put(cliente, QUARTA, tipo="muda_dia", dia="2097-03-05").status_code == 200


def test_intervalo_enorme_e_recusado(cliente: TestClient, administrador: None) -> None:
    r = cliente.get("/api/eventos?de=2000-01-01&ate=2100-01-01")
    assert r.status_code == 422


def test_a_marca_de_visita_se_grava_e_volta_ao_trocar_sem_ela(
    cliente: TestClient, administrador: None
) -> None:
    r = _put(cliente, QUARTA, tipo="muda_dia", dia="2097-03-05", visita=True)
    assert r.status_code == 200 and r.json()["visita"] is True
    lista = cliente.get(f"/api/eventos?de={QUARTA}&ate={QUARTA}").json()
    assert lista[0]["visita"] is True
    # Trocar o evento sem a marca a tira: a marca é parte do que o evento diz.
    assert _put(cliente, QUARTA, tipo="sem_reuniao").json()["visita"] is False
