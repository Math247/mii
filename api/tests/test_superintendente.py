"""O superintendente de circuito: uma marca no cadastro do irmão, e só um.

Passar a marca para outro irmão **tira** a do atual, e isso mexe em linhas que não
são do teste. Por isso o cadastro de pessoas vive aqui numa transação isolada, que
nunca confirma: o irmão que o dono marcou de verdade no banco de desenvolvimento
não é tocado.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

import psycopg
import pytest
from conftest import csrf
from fastapi.testclient import TestClient

from app import pessoas, territorios
from app.config import config

pytestmark = pytest.mark.banco


@pytest.fixture
def isolado(
    administrador: None, monkeypatch: pytest.MonkeyPatch
) -> Iterator[psycopg.Connection]:
    conn = psycopg.connect(config.banco_url)

    @contextmanager
    def conexao_isolada() -> Iterator[psycopg.Connection]:
        yield conn

    monkeypatch.setattr(pessoas, "conexao", conexao_isolada)
    monkeypatch.setattr(territorios, "conexao", conexao_isolada)
    with conn.cursor() as cursor:
        cursor.execute(
            "UPDATE pessoa SET superintendente = false WHERE superintendente"
        )
    yield conn
    conn.rollback()
    conn.close()


def _irmao(cliente: TestClient, nome: str, **extra: Any) -> Any:
    corpo = {"nome": nome, "grupo": "irmao", "partes": []} | extra
    return cliente.post("/api/pessoas", json=corpo, headers=csrf(cliente))


def _marcados(conn: psycopg.Connection) -> list[str]:
    with conn.cursor() as cursor:
        cursor.execute("SELECT nome FROM pessoa WHERE superintendente ORDER BY nome")
        return [str(f[0]) for f in cursor.fetchall()]


def test_um_irmao_pode_ser_superintendente_sem_parte_e_sem_ser_dirigente(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    r = _irmao(cliente, "Irmão Superintendente de Teste", superintendente=True)
    assert r.status_code == 201, r.text
    assert r.json()["superintendente"] is True
    assert r.json()["dirigente"] is False
    assert _marcados(isolado) == ["Irmão Superintendente de Teste"]


def test_marcar_outro_tira_a_marca_do_atual(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    _irmao(cliente, "Irmão Atual de Teste", superintendente=True)
    r = _irmao(cliente, "Irmão Novo de Teste", superintendente=True)
    assert r.status_code == 201, r.text
    assert _marcados(isolado) == ["Irmão Novo de Teste"]


def test_editar_para_superintendente_tambem_passa_a_marca(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    _irmao(cliente, "Irmão Atual de Teste", superintendente=True)
    outro = _irmao(cliente, "Irmão Outro de Teste", dirigente=True).json()
    r = cliente.put(
        f"/api/pessoas/{outro['id']}",
        json={
            "nome": outro["nome"],
            "grupo": "irmao",
            "partes": [],
            "ativa": True,
            "dirigente": True,
            "superintendente": True,
        },
        headers=csrf(cliente),
    )
    assert r.status_code == 200, r.text
    assert _marcados(isolado) == ["Irmão Outro de Teste"]


def test_atualizar_sem_falar_de_superintendente_deixa_a_marca(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    """`None` deixa como está, como a marca de dirigente (o formulário sempre envia)."""
    sup = _irmao(cliente, "Irmão Atual de Teste", superintendente=True).json()
    pessoa = pessoas.atualizar(sup["id"], "Irmão Atual Renomeado", False, True, [])
    assert pessoa is not None and pessoa.superintendente
    assert _marcados(isolado) == ["Irmão Atual Renomeado"]


def test_tirar_a_marca_pelo_formulario_deixa_ninguem_como_superintendente(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    sup = _irmao(cliente, "Irmão Atual de Teste", superintendente=True).json()
    r = cliente.put(
        f"/api/pessoas/{sup['id']}",
        json={
            "nome": sup["nome"],
            "partes": [],
            "ativa": True,
            "dirigente": False,
            "superintendente": False,
            "so_ajudante": False,
        },
        headers=csrf(cliente),
    )
    # Sem marca nenhuma e sem partes, o formulário pede uma parte: não é só um irmão.
    assert r.status_code == 422
    assert _marcados(isolado) == ["Irmão Atual de Teste"]


def test_irma_nao_pode_ser_superintendente(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    r = cliente.post(
        "/api/pessoas",
        json={
            "nome": "Irmã de Teste",
            "grupo": "irma",
            "so_ajudante": True,
            "partes": [],
            "superintendente": True,
        },
        headers=csrf(cliente),
    )
    assert r.status_code == 422
    assert _marcados(isolado) == []


def test_a_lista_de_irmaos_do_campo_diz_quem_e_o_superintendente(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    sup = _irmao(cliente, "Irmão Superintendente de Teste", superintendente=True).json()
    por_id = {d["id"]: d for d in cliente.get("/api/dirigentes").json()}
    assert por_id[sup["id"]]["superintendente"] is True
    assert [d for d in por_id.values() if d["superintendente"]] == [por_id[sup["id"]]]
