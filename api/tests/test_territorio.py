"""O cadastro do território: territórios, dirigentes e dias do campo."""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.banco import conexao
from app.csrf import CABECALHO
from app.sessoes import COOKIE_CSRF

pytestmark = pytest.mark.banco

# Números altos, para não esbarrar nos territórios reais.
N1, N2 = 9001, 9002


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@pytest.fixture(autouse=True)
def _limpar(usuario: dict[str, str]) -> Iterator[None]:
    """Guarda os dias do campo como estavam e apaga só o que o teste criou."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT dia_da_semana, ativo FROM dia_do_campo")
        dias = cursor.fetchall()
        cursor.execute("SELECT dia_da_semana, pessoa_id FROM dirigente_do_dia")
        dirigentes = cursor.fetchall()
        cursor.execute(
            "SELECT dia_da_semana, posicao, territorio_id FROM preferencia_do_dia"
        )
        preferencias = cursor.fetchall()
    yield
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM preferencia_do_dia")
        cursor.execute("DELETE FROM dirigente_do_dia")
        cursor.execute("DELETE FROM dia_do_campo")
        for linha in dias:
            cursor.execute(
                "INSERT INTO dia_do_campo (dia_da_semana, ativo) VALUES (%s, %s)",
                linha,
            )
        for linha in dirigentes:
            cursor.execute(
                "INSERT INTO dirigente_do_dia (dia_da_semana, pessoa_id)"
                " VALUES (%s, %s)",
                linha,
            )
        for linha in preferencias:
            cursor.execute(
                "INSERT INTO preferencia_do_dia (dia_da_semana, posicao, territorio_id)"
                " VALUES (%s, %s, %s)",
                linha,
            )
        cursor.execute("DELETE FROM territorio WHERE numero >= 9000")


def _novo(cliente: TestClient, numero: int, **extra: Any) -> dict[str, Any]:
    r = cliente.post(
        "/api/territorios", json={"numero": numero} | extra, headers=_csrf(cliente)
    )
    assert r.status_code == 201, r.text
    return dict(r.json())


def test_so_administrador_grava_mas_todos_leem(
    cliente: TestClient, consulta: None
) -> None:
    assert cliente.get("/api/territorios").status_code == 200
    r = cliente.post("/api/territorios", json={"numero": N1}, headers=_csrf(cliente))
    assert r.status_code == 403


def test_cria_edita_e_tira_de_uso(cliente: TestClient, administrador: None) -> None:
    t = _novo(cliente, N1, cor="")
    assert t["cor"] is None and t["ativo"] is True
    r = cliente.put(
        f"/api/territorios/{t['id']}",
        json={"numero": N2, "cor": "#1e90ff", "ativo": False},
        headers=_csrf(cliente),
    )
    assert r.status_code == 200
    assert r.json()["numero"] == N2 and r.json()["ativo"] is False


def test_numero_repetido_e_409(cliente: TestClient, administrador: None) -> None:
    _novo(cliente, N1)
    r = cliente.post("/api/territorios", json={"numero": N1}, headers=_csrf(cliente))
    assert r.status_code == 409


def test_territorio_inexistente_e_404(cliente: TestClient, administrador: None) -> None:
    r = cliente.put(
        "/api/territorios/999999999",
        json={"numero": N1},
        headers=_csrf(cliente),
    )
    assert r.status_code == 404


def _irmao(cliente: TestClient, criadas: list[int], **extra: Any) -> int:
    corpo = {"nome": "Irmão Campo Teste", "partes": [], "grupo": "irmao"} | extra
    r = cliente.post("/api/pessoas", json=corpo, headers=_csrf(cliente))
    assert r.status_code == 201, r.text
    criadas.append(r.json()["id"])
    return int(r.json()["id"])


@pytest.fixture
def irmao(
    cliente: TestClient, administrador: None, criadas: list[int]
) -> Iterator[int]:
    """Um irmão dirigente de campo, sem nenhuma parte da Escola."""
    pessoa = _irmao(cliente, criadas, dirigente=True)
    yield pessoa
    # Antes de `criadas` apagar a pessoa: o dia do campo a referencia.
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM dirigente_do_dia WHERE pessoa_id = %s", (pessoa,))


def test_dirigente_e_so_de_irmao_e_dispensa_as_partes(
    cliente: TestClient, irmao: int, criadas: list[int], tipos: list[int]
) -> None:
    lista = cliente.get("/api/dirigentes").json()
    assert any(d["id"] == irmao and d["dirigente"] for d in lista)
    # Irmão que não é dirigente continua precisando de uma parte.
    r = cliente.post(
        "/api/pessoas",
        json={"nome": "Irmão Sem Campo", "partes": [], "grupo": "irmao"},
        headers=_csrf(cliente),
    )
    assert r.status_code == 422
    # Irmã não pode ser dirigente.
    r = cliente.post(
        "/api/pessoas",
        json={"nome": "Irmã Campo Teste", "partes": [tipos[0]], "dirigente": True},
        headers=_csrf(cliente),
    )
    assert r.status_code == 422


def test_dia_do_campo_grava_dirigente_e_preferencias_em_ordem(
    cliente: TestClient, irmao: int
) -> None:
    a, b = _novo(cliente, N1), _novo(cliente, N2)
    r = cliente.put(
        "/api/dias-do-campo/1",
        json={"dirigentes": [irmao], "preferencias": [b["id"], a["id"]]},
        headers=_csrf(cliente),
    )
    assert r.status_code == 200
    dia = next(
        d for d in cliente.get("/api/dias-do-campo").json() if d["dia_da_semana"] == 1
    )
    assert dia["dirigentes"] == [irmao]
    assert dia["preferencias"] == [b["id"], a["id"]]
    # Trocar a lista substitui a anterior.
    cliente.put(
        "/api/dias-do-campo/1",
        json={"dirigentes": [irmao], "preferencias": [a["id"]]},
        headers=_csrf(cliente),
    )
    dia = next(
        d for d in cliente.get("/api/dias-do-campo").json() if d["dia_da_semana"] == 1
    )
    assert dia["preferencias"] == [a["id"]]


def test_dia_recusa_quem_nao_e_dirigente_e_territorio_ruim(
    cliente: TestClient, irmao: int, criadas: list[int]
) -> None:
    t = _novo(cliente, N1)
    leitura = [
        x["id"] for x in cliente.get("/api/tipos-de-parte").json() if x["primeira"]
    ]
    comum = _irmao(cliente, criadas, nome="Irmão Comum Teste", partes=leitura)
    r = cliente.put(
        "/api/dias-do-campo/2",
        json={"dirigentes": [comum], "preferencias": []},
        headers=_csrf(cliente),
    )
    assert r.status_code == 422  # não é dirigente
    for ruim in ([t["id"], t["id"]], [999999999]):
        r = cliente.put(
            "/api/dias-do-campo/2",
            json={"dirigentes": [], "preferencias": ruim},
            headers=_csrf(cliente),
        )
        assert r.status_code == 422
    # Só existem os sete dias da semana.
    r = cliente.put(
        "/api/dias-do-campo/8", json={"preferencias": []}, headers=_csrf(cliente)
    )
    assert r.status_code == 422


def test_dirigente_fixo_nao_perde_a_marca(cliente: TestClient, irmao: int) -> None:
    cliente.put(
        "/api/dias-do-campo/3",
        json={"dirigentes": [irmao], "preferencias": []},
        headers=_csrf(cliente),
    )
    pessoa = cliente.get(f"/api/pessoas/{irmao}").json()
    leitura = [
        t["id"] for t in cliente.get("/api/tipos-de-parte").json() if t["primeira"]
    ]
    # Com uma parte, a regra das partes não atrapalha: só o dia fixo barra.
    r = cliente.put(
        f"/api/pessoas/{irmao}",
        json={
            "nome": pessoa["nome"],
            "partes": leitura,
            "ativa": True,
            "dirigente": False,
        },
        headers=_csrf(cliente),
    )
    assert r.status_code == 409


def test_cor_e_hexadecimal_em_minusculas(
    cliente: TestClient, administrador: None
) -> None:
    assert _novo(cliente, N1, cor="#A1B2C3")["cor"] == "#a1b2c3"
    for ruim in ("azul", "#12345", "#gggggg"):
        r = cliente.post(
            "/api/territorios", json={"numero": N2, "cor": ruim}, headers=_csrf(cliente)
        )
        assert r.status_code == 422, ruim


def test_dia_sem_campo_guarda_o_que_estava(
    cliente: TestClient, administrador: None
) -> None:
    a = _novo(cliente, N1)

    def dias() -> dict[int, dict[str, Any]]:
        lista = cliente.get("/api/dias-do-campo").json()
        return {d["dia_da_semana"]: d for d in lista}

    assert len(dias()) == 7
    cliente.put(
        "/api/dias-do-campo/7",
        json={"ativo": True, "preferencias": [a["id"]]},
        headers=_csrf(cliente),
    )
    assert dias()[7]["ativo"] is True
    cliente.put(
        "/api/dias-do-campo/7",
        json={"ativo": False, "preferencias": [a["id"]]},
        headers=_csrf(cliente),
    )
    assert dias()[7]["ativo"] is False
    assert dias()[7]["preferencias"] == [a["id"]]


def test_dois_dirigentes_no_mesmo_dia_e_sem_repetir(
    cliente: TestClient, irmao: int, criadas: list[int]
) -> None:
    outro = _irmao(cliente, criadas, nome="Irmão Dirigente Dois", dirigente=True)
    r = cliente.put(
        "/api/dias-do-campo/2",
        json={"dirigentes": [irmao, outro], "preferencias": []},
        headers=_csrf(cliente),
    )
    assert r.status_code == 200
    dia = next(
        d for d in cliente.get("/api/dias-do-campo").json() if d["dia_da_semana"] == 2
    )
    assert sorted(dia["dirigentes"]) == sorted([irmao, outro])
    repetido = cliente.put(
        "/api/dias-do-campo/2",
        json={"dirigentes": [irmao, irmao], "preferencias": []},
        headers=_csrf(cliente),
    )
    assert repetido.status_code == 422
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM dirigente_do_dia WHERE pessoa_id = %s", (outro,))


def test_o_dirigente_do_relatorio_e_um_dos_fixos_e_so_um(
    cliente: TestClient, irmao: int, criadas: list[int]
) -> None:
    outro = _irmao(cliente, criadas, nome="Irmão Dirigente Tres", dirigente=True)
    fora = _irmao(cliente, criadas, nome="Irmão Dirigente Quatro", dirigente=True)

    def dia2() -> dict[str, Any]:
        lista = cliente.get("/api/dias-do-campo").json()
        return next(d for d in lista if d["dia_da_semana"] == 2)

    def gravar(**corpo: Any) -> Any:
        return cliente.put(
            "/api/dias-do-campo/2",
            json={"preferencias": []} | corpo,
            headers=_csrf(cliente),
        )

    try:
        r = gravar(dirigentes=[irmao, outro], relatorio=outro)
        assert r.status_code == 200
        assert r.json()["relatorio"] == outro
        assert dia2()["relatorio"] == outro
        # Trocar a marca move: não ficam dois no relatório.
        assert gravar(dirigentes=[irmao, outro], relatorio=irmao).status_code == 200
        assert dia2()["relatorio"] == irmao
        # Quem não é fixo do dia não pode ir ao relatório.
        assert gravar(dirigentes=[irmao, outro], relatorio=fora).status_code == 422
        assert dia2()["relatorio"] == irmao
        # Com um fixo só a marca não faz sentido, e some.
        assert gravar(dirigentes=[irmao], relatorio=irmao).json()["relatorio"] is None
        # Sem a marca no pedido, ninguém vai ao relatório.
        gravar(dirigentes=[irmao, outro], relatorio=outro)
        assert gravar(dirigentes=[irmao, outro]).json()["relatorio"] is None
    finally:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                "DELETE FROM dirigente_do_dia WHERE pessoa_id = ANY(%s)",
                ([outro, fora],),
            )
