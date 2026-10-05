"""A campanha: pausa a rodada, abre a sua e, ao acabar, devolve a pausada.

Estes testes mexem na rodada em andamento (pausam e retomam), que no banco
de quem desenvolve pode ser a de verdade. Por isso rodam numa conexão
**isolada**, que nunca confirma a transação: tudo que a campanha faz é
desfeito no fim, e a rodada real fica como estava.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import campanha, campo
from app.banco import conexao
from app.config import config
from app.csrf import CABECALHO
from app.sessoes import COOKIE_CSRF

pytestmark = pytest.mark.banco

QUARTA = "2097-03-06"
QUINTA = "2097-03-07"


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@pytest.fixture
def mundo(
    cliente: TestClient, administrador: None, criadas: list[int]
) -> Iterator[dict[str, Any]]:
    """Três territórios e dois dirigentes de teste, confirmados no banco."""
    ids = []
    for numero in (9201, 9202, 9203):
        r = cliente.post(
            "/api/territorios", json={"numero": numero}, headers=_csrf(cliente)
        )
        assert r.status_code == 201, r.text
        ids.append(r.json()["id"])
    dirigentes = []
    for nome in ("Irmão Campanha Alfa", "Irmão Campanha Beta"):
        r = cliente.post(
            "/api/pessoas",
            json={"nome": nome, "partes": [], "grupo": "irmao", "dirigente": True},
            headers=_csrf(cliente),
        )
        assert r.status_code == 201, r.text
        dirigentes.append(r.json()["id"])
        criadas.append(r.json()["id"])
    yield {"t": ids, "a": dirigentes[0], "b": dirigentes[1]}
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM territorio WHERE id = ANY(%s)", (ids,))


@pytest.fixture
def isolado(
    mundo: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> Iterator[dict[str, Any]]:
    """Faz campo e campanha usarem uma conexão que nunca confirma."""
    conn = psycopg.connect(config.banco_url)

    @contextmanager
    def conexao_isolada() -> Iterator[psycopg.Connection]:
        yield conn

    monkeypatch.setattr(campo, "conexao", conexao_isolada)
    monkeypatch.setattr(campanha, "conexao", conexao_isolada)
    monkeypatch.setattr(campo, "_dia_compartilhado", lambda _cur, _dia: False)
    yield mundo
    # Antes de `mundo` apagar os territórios: a transação os referencia.
    conn.rollback()
    conn.close()
    with conexao() as c, c.cursor() as cursor:
        # Garantia: nada de teste ficou confirmado.
        cursor.execute(
            "SELECT count(*) FROM atribuicao WHERE territorio_id = ANY(%s)",
            (mundo["t"],),
        )
        assert cursor.fetchone() == (0,)


def _feito(cliente: TestClient, territorio: int, quem: int, data: str = QUARTA) -> Any:
    return cliente.post(
        "/api/rodada/feitos",
        json={"territorio_id": territorio, "data": data, "dirigente_id": quem},
        headers=_csrf(cliente),
    )


def _dar(cliente: TestClient, quem: int, dia: int, territorio: int) -> Any:
    return cliente.post(
        "/api/rodada/atribuicoes",
        json={
            "dirigente_id": quem,
            "dia_da_semana": dia,
            "territorio_id": territorio,
            "data": QUARTA,
        },
        headers=_csrf(cliente),
    )


def _iniciar(cliente: TestClient, inicio: str = QUINTA, fim: str = "2097-04-07") -> Any:
    return cliente.post(
        "/api/campanha",
        json={"inicio": inicio, "fim_previsto": fim, "nome": "Memorial"},
        headers=_csrf(cliente),
    )


def _encerrar(cliente: TestClient, data: str = "2097-04-07") -> Any:
    return cliente.post(
        "/api/campanha/encerrar", json={"data": data}, headers=_csrf(cliente)
    )


def test_a_campanha_pausa_a_rodada_e_abre_a_sua(
    cliente: TestClient, isolado: dict[str, Any]
) -> None:
    t1, t2, _ = isolado["t"]
    _feito(cliente, t1, isolado["a"])
    _dar(cliente, isolado["a"], 4, t2)

    assert _iniciar(cliente).status_code == 201

    e = cliente.get("/api/rodada").json()
    assert e["campanha"]["nome"] == "Memorial"
    assert e["campanha"]["pausada_feitos"] >= 1  # a rodada comum guardou o que tinha
    # A rodada da campanha começa do zero, e o que estava em mãos foi interrompido.
    assert e["feitos"] == []
    assert e["atribuicoes"] == []


def test_ao_encerrar_a_rodada_pausada_volta_de_onde_parou(
    cliente: TestClient, isolado: dict[str, Any]
) -> None:
    t1, t2, t3 = isolado["t"]
    _feito(cliente, t1, isolado["a"])
    _dar(cliente, isolado["a"], 4, t2)
    _iniciar(cliente)
    _feito(cliente, t3, isolado["b"], QUINTA)  # feito durante a campanha

    assert _encerrar(cliente).status_code == 204

    e = cliente.get("/api/rodada").json()
    assert e["campanha"] is None
    feitos = {f["territorio_id"] for f in e["feitos"]}
    assert t1 in feitos  # o que foi feito antes continua feito
    assert t3 not in feitos  # o que a campanha fez ficou na rodada dela
    # O território que estava em mãos foi interrompido: voltou a pendente.
    assert all(a["territorio_id"] != t2 for a in e["atribuicoes"])


def test_nao_ha_duas_campanhas_ao_mesmo_tempo(
    cliente: TestClient, isolado: dict[str, Any]
) -> None:
    assert _iniciar(cliente).status_code == 201
    assert _iniciar(cliente).status_code == 409


def test_encerrar_sem_campanha_e_409(
    cliente: TestClient, isolado: dict[str, Any]
) -> None:
    assert _encerrar(cliente).status_code == 409


def test_a_duracao_e_validada(cliente: TestClient, isolado: dict[str, Any]) -> None:
    assert _iniciar(cliente, QUINTA, QUINTA).status_code == 422  # fim = início
    assert _iniciar(cliente, QUINTA, "2098-03-07").status_code == 422  # um ano


def test_so_administrador_mexe_na_campanha(cliente: TestClient, consulta: None) -> None:
    assert _iniciar(cliente).status_code == 403
    assert _encerrar(cliente).status_code == 403
