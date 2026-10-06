"""Administração de usuários e convites."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app import convites
from app.banco import conexao
from app.csrf import CABECALHO
from app.dependencias import PAPEL_ADMINISTRADOR, PAPEL_TERRITORIO
from app.seguranca import gerar_hash
from app.sessoes import COOKIE_CSRF
from app.usuarios import PAPEIS

pytestmark = pytest.mark.banco

EMAIL_NOVO = "convidada.de.teste@exemplo.com"
SENHA_NOVA = "outra frase-senha de teste"


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@pytest.fixture(autouse=True)
def _limpar(usuario: dict[str, str]) -> Iterator[None]:
    # Depende de `usuario` para ser desfeita ANTES dele: depois que a conta
    # de teste some, o criado_por dos convites vira NULL e não os acharíamos.
    yield
    with conexao() as conn, conn.cursor() as cursor:
        # Só o que o teste criou: convites desta conta de teste e a conta nova.
        cursor.execute(
            "DELETE FROM convite WHERE usado_por IN"
            " (SELECT id FROM usuario WHERE email = %s)"
            " OR criado_por IN (SELECT id FROM usuario WHERE email = %s)",
            (EMAIL_NOVO, "pessoa.de.teste@exemplo.com"),
        )
        cursor.execute("DELETE FROM usuario WHERE email = %s", (EMAIL_NOVO,))


def _convidar(cliente: TestClient, papel: str = "consulta") -> str:
    r = cliente.post("/api/convites", json={"papel": papel}, headers=_csrf(cliente))
    assert r.status_code == 201, r.text
    return str(r.json()["token"])


def _aceitar(cliente: TestClient, token: str, **extra: str):  # type: ignore[no-untyped-def]
    corpo = {
        "token": token,
        "email": EMAIL_NOVO,
        "nome": "Convidada Teste",
        "senha": SENHA_NOVA,
    }
    return cliente.post("/api/convites/aceitar", json=corpo | extra)


def test_so_administrador_convida_e_lista(cliente: TestClient, consulta: None) -> None:
    assert cliente.get("/api/usuarios").status_code == 403
    r = cliente.post("/api/convites", json={}, headers=_csrf(cliente))
    assert r.status_code == 403


def test_convite_cria_conta_com_o_papel_e_so_serve_uma_vez(
    cliente: TestClient, administrador: None
) -> None:
    token = _convidar(cliente, "consulta")
    cliente.cookies.clear()
    assert _aceitar(cliente, token).status_code == 204
    outra = _aceitar(cliente, token, email="outra.conta@exemplo.com")
    assert outra.status_code == 404
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT papel FROM usuario WHERE email = %s", (EMAIL_NOVO,))
        linha = cursor.fetchone()
        cursor.execute(
            "SELECT count(*) FROM usuario WHERE email = 'outra.conta@exemplo.com'"
        )
        sobra = cursor.fetchone()
    assert linha is not None and linha[0] == "consulta"
    assert sobra is not None and sobra[0] == 0


def test_convite_de_territorio_cria_conta_que_altera_so_o_campo(
    cliente: TestClient, administrador: None
) -> None:
    token = _convidar(cliente, "territorio")
    cliente.cookies.clear()
    assert _aceitar(cliente, token).status_code == 204
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT papel FROM usuario WHERE email = %s", (EMAIL_NOVO,))
        linha = cursor.fetchone()
    assert linha is not None and linha[0] == "territorio"

    # E o papel vale de verdade: entra, passa na permissão do campo (422, o
    # corpo vazio é que reprova) e é barrado na reunião (403).
    cliente.post("/api/login", json={"email": EMAIL_NOVO, "senha": SENHA_NOVA})
    cabecalhos = _csrf(cliente)
    assert (
        cliente.post("/api/territorios", json={}, headers=cabecalhos).status_code == 422
    )
    assert cliente.post("/api/pessoas", json={}, headers=cabecalhos).status_code == 403


def test_a_conta_nova_consegue_entrar(cliente: TestClient, administrador: None) -> None:
    token = _convidar(cliente)
    cliente.cookies.clear()
    assert _aceitar(cliente, token).status_code == 204
    r = cliente.post("/api/login", json={"email": EMAIL_NOVO, "senha": SENHA_NOVA})
    assert r.status_code == 204


def test_token_inventado_e_404(cliente: TestClient) -> None:
    assert _aceitar(cliente, "token-que-nunca-existiu").status_code == 404


def test_convite_expirado_e_404(cliente: TestClient, administrador: None) -> None:
    token = _convidar(cliente)
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE convite SET expira_em = now() - interval '1 minute'"
            " WHERE criado_por IN (SELECT id FROM usuario WHERE email = %s)"
            " AND usado_em IS NULL",
            ("pessoa.de.teste@exemplo.com",),
        )
    cliente.cookies.clear()
    assert _aceitar(cliente, token).status_code == 404


def test_senha_fraca_nao_gasta_o_convite(
    cliente: TestClient, administrador: None
) -> None:
    token = _convidar(cliente)
    cliente.cookies.clear()
    assert _aceitar(cliente, token, senha="curta").status_code == 422
    assert _aceitar(cliente, token).status_code == 204


def test_email_em_uso_nao_gasta_o_convite(
    cliente: TestClient, administrador: None
) -> None:
    token = _convidar(cliente)
    cliente.cookies.clear()
    r = _aceitar(cliente, token, email="pessoa.de.teste@exemplo.com")
    assert r.status_code == 409
    assert _aceitar(cliente, token).status_code == 204


def test_o_banco_guarda_o_hash_e_nao_o_token(
    cliente: TestClient, administrador: None
) -> None:
    token = _convidar(cliente)
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT count(*) FROM convite WHERE token_hash = %s", (token,))
        linha = cursor.fetchone()
    assert linha is not None and linha[0] == 0


def test_desativar_derruba_a_sessao(cliente: TestClient, administrador: None) -> None:
    token = _convidar(cliente)
    cliente.cookies.clear()
    _aceitar(cliente, token)
    cliente.post("/api/login", json={"email": EMAIL_NOVO, "senha": SENHA_NOVA})
    assert cliente.get("/api/eu").status_code == 200
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET ativo = false WHERE email = %s", (EMAIL_NOVO,)
        )
    assert cliente.get("/api/eu").status_code == 401


def test_nao_tira_o_proprio_acesso(cliente: TestClient, administrador: None) -> None:
    usuarios = cliente.get("/api/usuarios").json()
    eu = next(u for u in usuarios if u["email"] == "pessoa.de.teste@exemplo.com")
    r = cliente.put(
        f"/api/usuarios/{eu['id']}",
        json={"papel": "consulta", "ativo": True},
        headers=_csrf(cliente),
    )
    assert r.status_code == 409


def test_alterar_papel_de_outro(cliente: TestClient, administrador: None) -> None:
    token = _convidar(cliente)
    c2 = _aceitar(cliente, token)
    assert c2.status_code == 204
    usuarios = cliente.get("/api/usuarios").json()
    nova = next(u for u in usuarios if u["email"] == EMAIL_NOVO)
    r = cliente.put(
        f"/api/usuarios/{nova['id']}",
        json={"papel": "administrador", "ativo": True},
        headers=_csrf(cliente),
    )
    assert r.status_code == 200 and r.json()["papel"] == "administrador"


def test_lista_nunca_devolve_hash(cliente: TestClient, administrador: None) -> None:
    assert "senha" not in cliente.get("/api/usuarios").text


def test_token_falso_nao_paga_argon2(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    chamadas: list[str] = []

    def espiao(senha: str) -> str:
        chamadas.append(senha)
        return gerar_hash(senha)

    monkeypatch.setattr(convites, "gerar_hash", espiao)
    assert _aceitar(cliente, "token-inventado").status_code == 404
    assert chamadas == []


def test_cinco_emails_em_uso_invalidam_o_convite(
    cliente: TestClient, administrador: None
) -> None:
    token = _convidar(cliente)
    cliente.cookies.clear()
    for _ in range(5):
        r = _aceitar(cliente, token, email="pessoa.de.teste@exemplo.com")
        assert r.status_code == 409
    # O sexto pedido, até com e-mail livre, já não encontra convite.
    assert _aceitar(cliente, token).status_code == 404


def test_reativar_nao_ressuscita_a_sessao_antiga(
    cliente: TestClient, administrador: None
) -> None:
    token = _convidar(cliente)
    cliente.cookies.clear()
    _aceitar(cliente, token)
    cliente.post("/api/login", json={"email": EMAIL_NOVO, "senha": SENHA_NOVA})
    cookies_da_nova = dict(cliente.cookies)

    cliente.cookies.clear()
    cliente.post(
        "/api/login",
        json={
            "email": "pessoa.de.teste@exemplo.com",
            "senha": "uma frase-senha de teste",
        },
    )
    nova = next(
        u for u in cliente.get("/api/usuarios").json() if u["email"] == EMAIL_NOVO
    )
    for ativo in (False, True):
        r = cliente.put(
            f"/api/usuarios/{nova['id']}",
            json={"papel": "consulta", "ativo": ativo},
            headers=_csrf(cliente),
        )
        assert r.status_code == 200

    cliente.cookies.clear()
    for nome, valor in cookies_da_nova.items():
        cliente.cookies.set(nome, valor)
    assert cliente.get("/api/eu").status_code == 401


def test_os_papeis_do_python_sao_os_que_o_banco_aceita() -> None:
    """A lista do Python e o CHECK do banco são as duas pontas da mesma regra.

    Se um papel entrasse numa e não na outra, a API aceitaria o que o banco
    recusa (erro 500) ou o contrário. Aqui as duas são lidas e comparadas,
    nas duas tabelas que guardam papel.
    """
    assert set(PAPEIS) == {"administrador", "consulta", "territorio"}
    assert {PAPEL_ADMINISTRADOR, PAPEL_TERRITORIO} <= set(PAPEIS)
    with conexao() as conn, conn.cursor() as cursor:
        for restricao in ("usuario_papel_check", "convite_papel_check"):
            cursor.execute(
                "SELECT pg_get_constraintdef(oid) FROM pg_constraint"
                " WHERE conname = %s",
                (restricao,),
            )
            linha = cursor.fetchone()
            assert linha is not None, restricao
            aceitos = {p for p in PAPEIS if f"'{p}'" in linha[0]}
            assert aceitos == set(PAPEIS), restricao
            # E nenhum a mais no banco: conta as aspas simples de valores.
            assert linha[0].count("'") // 2 == len(PAPEIS), restricao
