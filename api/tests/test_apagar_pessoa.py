"""Apagar uma pessoa: leva junto tudo o que é dela, e só o que é dela.

Roda no banco de dev com pessoas criadas pelo próprio teste, em datas do ano
2999 (como os testes das designações). O `criadas` apaga no fim o que sobrar.
"""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import pessoas
from app.banco import conexao
from app.csrf import CABECALHO
from app.sessoes import COOKIE_CSRF

pytestmark = pytest.mark.banco

DATA = "2999-02-03"


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@pytest.fixture
def trio(administrador: None, tipos: list[int], criadas: list[int]) -> list[int]:
    ids = []
    for letra in "ABC":
        pessoa = pessoas.criar(f"Irmã Apagar {letra}", False, tipos)
        criadas.append(pessoa.id)
        ids.append(pessoa.id)
    return ids


def _gravar(cliente: TestClient, tipo: int, principal: int, ajudante: int) -> Any:
    return cliente.put(
        f"/api/semanas/{DATA}",
        json={
            "partes": [
                {
                    "tipo_de_parte_id": tipo,
                    "principal_id": principal,
                    "ajudante_id": ajudante,
                    "principal_substituta": False,
                    "ajudante_substituta": False,
                }
            ]
        },
        headers=_csrf(cliente),
    )


def _existe(pessoa_id: int) -> bool:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1 FROM pessoa WHERE id = %s", (pessoa_id,))
        return cursor.fetchone() is not None


def test_apaga_quem_nao_tem_historico(cliente: TestClient, trio: list[int]) -> None:
    a, _, _ = trio
    r = cliente.delete(f"/api/pessoas/{a}", headers=_csrf(cliente))
    assert r.status_code == 204
    assert not _existe(a)
    assert cliente.get(f"/api/pessoas/{a}").status_code == 404


def test_o_impacto_conta_o_que_vai_junto(
    cliente: TestClient, trio: list[int], tipos: list[int]
) -> None:
    a, b, _ = trio
    assert _gravar(cliente, tipos[0], a, b).status_code in (200, 204)
    cliente.post(
        f"/api/pessoas/{a}/ausencias",
        json={"inicio": "2099-03-01", "fim": "2099-03-05"},
        headers=_csrf(cliente),
    )
    r = cliente.get(f"/api/pessoas/{a}/impacto")
    assert r.status_code == 200
    assert r.json() == {
        "partes": 1,
        "ausencias": 1,
        "territorios_feitos": 0,
        "dias_de_campo": 0,
        "tem_conta": False,
    }


def test_apagar_leva_as_partes_e_as_ausencias_dela_e_so_isso(
    cliente: TestClient, trio: list[int], tipos: list[int]
) -> None:
    a, b, c = trio
    assert _gravar(cliente, tipos[0], a, b).status_code in (200, 204)
    cliente.post(
        f"/api/pessoas/{a}/ausencias",
        json={"inicio": "2099-03-01", "fim": "2099-03-05"},
        headers=_csrf(cliente),
    )
    cliente.post(
        f"/api/pessoas/{c}/ausencias",
        json={"inicio": "2099-03-01", "fim": "2099-03-05"},
        headers=_csrf(cliente),
    )
    assert (
        cliente.delete(f"/api/pessoas/{a}", headers=_csrf(cliente)).status_code == 204
    )
    assert not _existe(a)
    # A parte em que ela aparecia sai inteira; as outras pessoas continuam.
    assert cliente.get(f"/api/semanas/{DATA}").json()["partes"] == []
    assert _existe(b) and _existe(c)
    # A ausência da outra pessoa fica.
    assert len(cliente.get(f"/api/pessoas/{c}/ausencias").json()) == 1


def test_apagar_quem_dirigiu_leva_os_territorios_feitos_dela(
    cliente: TestClient, administrador: None, criadas: list[int]
) -> None:
    irmao = pessoas.criar("Irmão Apagar D", False, [], "irmao", True, True)
    criadas.append(irmao.id)
    a = irmao.id
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO territorio (numero) VALUES (98765) RETURNING id",
        )
        linha = cursor.fetchone()
        assert linha is not None
        territorio = int(linha[0])
        cursor.execute(
            "INSERT INTO territorio_feito (territorio_id, data, dirigente_id)"
            " VALUES (%s, %s, %s)",
            (territorio, DATA, a),
        )
    try:
        impacto = cliente.get(f"/api/pessoas/{a}/impacto").json()
        assert impacto["territorios_feitos"] == 1
        assert (
            cliente.delete(f"/api/pessoas/{a}", headers=_csrf(cliente)).status_code
            == 204
        )
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                "SELECT count(*) FROM territorio_feito WHERE territorio_id = %s",
                (territorio,),
            )
            assert cursor.fetchone() == (0,)
    finally:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute("DELETE FROM territorio WHERE id = %s", (territorio,))


def test_pessoa_que_nao_existe_da_404(cliente: TestClient, trio: list[int]) -> None:
    assert cliente.get("/api/pessoas/999999999/impacto").status_code == 404
    assert (
        cliente.delete("/api/pessoas/999999999", headers=_csrf(cliente)).status_code
        == 404
    )


def test_so_administrador_apaga_e_precisa_de_csrf(
    cliente: TestClient, trio: list[int]
) -> None:
    a, _, _ = trio
    sem_csrf = cliente.delete(f"/api/pessoas/{a}")
    assert sem_csrf.status_code == 403
    assert _existe(a)


def test_quem_so_consulta_nao_apaga(cliente: TestClient, consulta: None) -> None:
    r = cliente.delete("/api/pessoas/1", headers=_csrf(cliente))
    assert r.status_code == 403
    assert cliente.get("/api/pessoas/1/impacto").status_code == 403
