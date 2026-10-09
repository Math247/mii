"""O ancião: uma marca no cadastro do irmão, que pode ser salvo só com ela.

Como o superintendente, mas sem o "só um": pode haver vários. O cadastro de pessoas
vive aqui numa transação isolada, que nunca confirma, para nada do banco de
desenvolvimento ser tocado.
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
    yield conn
    conn.rollback()
    conn.close()


def _irmao(cliente: TestClient, nome: str, **extra: Any) -> Any:
    corpo = {"nome": nome, "grupo": "irmao", "partes": []} | extra
    return cliente.post("/api/pessoas", json=corpo, headers=csrf(cliente))


def _editar(cliente: TestClient, pessoa: Any, **extra: Any) -> Any:
    corpo = {
        "nome": pessoa["nome"],
        "partes": pessoa["partes"],
        "ativa": True,
        "so_ajudante": False,
    } | extra
    url = f"/api/pessoas/{pessoa['id']}"
    return cliente.put(url, json=corpo, headers=csrf(cliente))


def test_um_irmao_e_salvo_so_com_a_marca_de_anciao(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    r = _irmao(cliente, "Irmão Ancião de Teste", anciao=True)
    assert r.status_code == 201, r.text
    corpo = r.json()
    assert corpo["anciao"] is True
    assert corpo["partes"] == []
    assert corpo["dirigente"] is False and corpo["superintendente"] is False


def test_pode_haver_varios_anciaos(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    primeiro = _irmao(cliente, "Irmão Ancião Um de Teste", anciao=True)
    segundo = _irmao(cliente, "Irmão Ancião Dois de Teste", anciao=True)
    assert primeiro.status_code == 201 and segundo.status_code == 201
    with isolado.cursor() as cursor:
        cursor.execute(
            "SELECT count(*) FROM pessoa WHERE anciao AND nome LIKE %s",
            ("Irmão Ancião % de Teste",),
        )
        linha = cursor.fetchone()
    assert linha is not None and linha[0] == 2


def test_sem_a_marca_e_sem_parte_continua_pedindo_uma_parte(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    r = _irmao(cliente, "Irmão Sem Nada de Teste")
    assert r.status_code == 422
    assert [e["tipo"] for e in r.json()["detail"]] == ["partes_obrigatorias"]


def test_editar_para_anciao_e_tirar_a_marca(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    irmao = _irmao(cliente, "Irmão Dirigente de Teste", dirigente=True).json()
    r = _editar(cliente, irmao, dirigente=True, anciao=True)
    assert r.status_code == 200, r.text
    assert r.json()["anciao"] is True

    # Sem a marca de ancião e sem nenhuma outra função nem parte, volta a pedir parte.
    sem = _editar(cliente, irmao, dirigente=False, anciao=False)
    assert sem.status_code == 422


def test_ancião_sozinho_pode_ser_editado_sem_perder_a_marca(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    irmao = _irmao(cliente, "Irmão Ancião de Teste", anciao=True).json()
    r = _editar(cliente, irmao, nome="Irmão Ancião Renomeado", anciao=True)
    assert r.status_code == 200, r.text
    assert r.json()["anciao"] is True


def test_atualizar_sem_falar_de_anciao_deixa_a_marca(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    """`None` deixa como está, como as outras marcas (o formulário sempre envia)."""
    irmao = _irmao(cliente, "Irmão Ancião de Teste", anciao=True).json()
    pessoa = pessoas.atualizar(irmao["id"], "Irmão Ancião Renomeado", False, True, [])
    assert pessoa is not None and pessoa.anciao


def test_irma_nao_pode_ser_anciao(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    r = cliente.post(
        "/api/pessoas",
        json={
            "nome": "Irmã de Teste",
            "grupo": "irma",
            "so_ajudante": True,
            "partes": [],
            "anciao": True,
        },
        headers=csrf(cliente),
    )
    assert r.status_code == 422
    assert [e["tipo"] for e in r.json()["detail"]] == ["anciao_e_de_irmao"]


def test_o_modulo_tambem_recusa_a_marca_para_irma(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    irma = pessoas.criar("Irmã de Teste", True, [])
    with pytest.raises(pessoas.AnciaoDeIrma):
        pessoas.criar("Outra Irmã de Teste", True, [], anciao=True)
    with pytest.raises(pessoas.AnciaoDeIrma):
        pessoas.atualizar(irma.id, irma.nome, True, True, [], anciao=True)


def test_o_banco_tambem_recusa_a_marca_para_irma(
    cliente: TestClient, isolado: psycopg.Connection
) -> None:
    irma = pessoas.criar("Irmã de Teste", True, [])
    with isolado.cursor() as cursor, pytest.raises(psycopg.errors.CheckViolation):
        cursor.execute("UPDATE pessoa SET anciao = true WHERE id = %s", (irma.id,))
