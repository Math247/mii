"""Redefinição de senha por link gerado pelo administrador (ADR 0022)."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app import redefinicoes
from app.banco import conexao
from app.csrf import CABECALHO
from app.seguranca import gerar_hash
from app.sessoes import COOKIE_CSRF

pytestmark = pytest.mark.banco

EMAIL_ALVO = "alvo.da.redefinicao@exemplo.com"
SENHA_ANTIGA = "frase-senha antiga de teste"
SENHA_NOVA = "frase-senha nova de teste"


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@pytest.fixture
def alvo(usuario: dict[str, str]) -> Iterator[int]:
    """A conta fictícia que esqueceu a senha. Depende de `usuario` para ser
    desfeita antes dele; apagar a conta leva os links dela (CASCADE)."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM usuario WHERE email = %s", (EMAIL_ALVO,))
        cursor.execute(
            "INSERT INTO usuario (email, nome, senha_hash, papel)"
            " VALUES (%s, 'Esquecida Fictícia', %s, 'consulta') RETURNING id",
            (EMAIL_ALVO, gerar_hash(SENHA_ANTIGA)),
        )
        linha = cursor.fetchone()
    assert linha is not None
    yield int(linha[0])
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM tentativa_login WHERE email = %s", (EMAIL_ALVO,))
        cursor.execute("DELETE FROM usuario WHERE email = %s", (EMAIL_ALVO,))


def _gerar(cliente: TestClient, alvo: int) -> str:
    r = cliente.post(f"/api/usuarios/{alvo}/redefinicao", headers=_csrf(cliente))
    assert r.status_code == 201, r.text
    return str(r.json()["token"])


def _usar(cliente: TestClient, token: str, senha: str = SENHA_NOVA):  # type: ignore[no-untyped-def]
    return cliente.post("/api/redefinicoes/usar", json={"token": token, "senha": senha})


def _entrar(cliente: TestClient, senha: str) -> int:
    cliente.cookies.clear()
    return cliente.post(
        "/api/login", json={"email": EMAIL_ALVO, "senha": senha}
    ).status_code


def test_so_administrador_gera_o_link(
    cliente: TestClient, consulta: None, alvo: int
) -> None:
    r = cliente.post(f"/api/usuarios/{alvo}/redefinicao", headers=_csrf(cliente))
    assert r.status_code == 403


def test_o_link_troca_a_senha_e_so_serve_uma_vez(
    cliente: TestClient, administrador: None, alvo: int
) -> None:
    token = _gerar(cliente, alvo)
    cliente.cookies.clear()
    assert cliente.get(f"/api/redefinicoes/{token}").json() == {"nome": "Esquecida"}
    assert _usar(cliente, token).status_code == 204
    assert _usar(cliente, token, "outra frase-senha qualquer").status_code == 404
    assert _entrar(cliente, SENHA_ANTIGA) == 401
    assert _entrar(cliente, SENHA_NOVA) == 204


def test_gerar_o_link_nao_mexe_na_senha_atual(
    cliente: TestClient, administrador: None, alvo: int
) -> None:
    _gerar(cliente, alvo)
    assert _entrar(cliente, SENHA_ANTIGA) == 204


def test_usar_o_link_derruba_as_sessoes_abertas(
    cliente: TestClient, administrador: None, alvo: int
) -> None:
    token = _gerar(cliente, alvo)
    assert _entrar(cliente, SENHA_ANTIGA) == 204
    sessao_antiga = dict(cliente.cookies)
    assert cliente.get("/api/eu").status_code == 200
    cliente.cookies.clear()
    assert _usar(cliente, token).status_code == 204
    cliente.cookies.update(sessao_antiga)
    assert cliente.get("/api/eu").status_code == 401


def test_link_expirado_e_404(
    cliente: TestClient, administrador: None, alvo: int
) -> None:
    token = _gerar(cliente, alvo)
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE redefinicao_senha SET expira_em = now() - interval '1 minute'"
            " WHERE usuario_id = %s",
            (alvo,),
        )
    cliente.cookies.clear()
    assert cliente.get(f"/api/redefinicoes/{token}").status_code == 404
    assert _usar(cliente, token).status_code == 404


def test_senha_fraca_nao_gasta_o_link(
    cliente: TestClient, administrador: None, alvo: int
) -> None:
    token = _gerar(cliente, alvo)
    cliente.cookies.clear()
    assert _usar(cliente, token, "curta").status_code == 422
    assert _usar(cliente, token).status_code == 204


def test_gerar_outro_link_invalida_o_anterior(
    cliente: TestClient, administrador: None, alvo: int
) -> None:
    velho = _gerar(cliente, alvo)
    novo = _gerar(cliente, alvo)
    cliente.cookies.clear()
    assert _usar(cliente, velho).status_code == 404
    assert _usar(cliente, novo).status_code == 204


def test_conta_desativada_nao_recebe_nem_mantem_o_link(
    cliente: TestClient, administrador: None, alvo: int
) -> None:
    token = _gerar(cliente, alvo)
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("UPDATE usuario SET ativo = false WHERE id = %s", (alvo,))
    r = cliente.post(f"/api/usuarios/{alvo}/redefinicao", headers=_csrf(cliente))
    assert r.status_code == 404
    cliente.cookies.clear()
    assert _usar(cliente, token).status_code == 404


def test_o_banco_guarda_o_hash_e_nao_o_token(
    cliente: TestClient, administrador: None, alvo: int
) -> None:
    token = _gerar(cliente, alvo)
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT count(*) FROM redefinicao_senha WHERE token_hash = %s", (token,)
        )
        linha = cursor.fetchone()
    assert linha is not None and linha[0] == 0


def test_token_falso_nao_paga_argon2(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    chamadas: list[str] = []

    def espiao(senha: str) -> str:
        chamadas.append(senha)
        return gerar_hash(senha)

    monkeypatch.setattr(redefinicoes, "gerar_hash", espiao)
    assert _usar(cliente, "token-inventado").status_code == 404
    assert chamadas == []
