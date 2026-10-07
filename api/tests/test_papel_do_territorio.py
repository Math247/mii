"""O papel `territorio`: grava no campo, só lê a reunião.

A lista exata do que ele altera está em `test_pessoas.py`
(`test_toda_rota_que_grava_exige_papel_e_csrf`), que olha a estrutura. Aqui
está o comportamento de quem entra de verdade com cada papel.

Nada aqui grava dado real: as recusas (403) acontecem antes de qualquer
escrita, e a aceitação é provada com um corpo inválido, que o servidor só
rejeita (422) depois de a permissão passar.
"""

import pytest
from fastapi.testclient import TestClient

from app.csrf import CABECALHO
from app.sessoes import COOKIE_CSRF

pytestmark = pytest.mark.banco

# Gravações da reunião e da administração: o papel `territorio` não pode.
DA_REUNIAO = [
    ("POST", "/api/pessoas"),
    ("PUT", "/api/semanas/2999-01-07"),
    ("PUT", "/api/eventos/2999-01-07"),
    ("POST", "/api/convites"),
]

# Gravações do campo que ele pode (o corpo `{}` é inválido de propósito).
DO_CAMPO = [
    ("POST", "/api/territorios"),
    ("POST", "/api/saidas-do-campo"),
    ("POST", "/api/campo/feitos"),
    ("PUT", "/api/campo/feitos/1"),
    # A data antes de 2000 é inválida de propósito: o servidor só a recusa depois
    # de a permissão passar, e nada é gravado.
    ("PUT", "/api/campo/sem-saida/1999-01-01/1"),
    ("PUT", "/api/campo/escala/1999-01-01/1"),
    ("PUT", "/api/campo/semanas-fechadas/1999-01-04"),
    ("POST", "/api/campo/atribuicoes/1/liberar"),
    # O 0 é recusado pelo caminho antes de tocar em dado algum.
    ("POST", "/api/campo/atribuicoes/0/pausar"),
    ("POST", "/api/campanha"),
    ("POST", "/api/campo/visita/encerrar"),
]


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@pytest.mark.parametrize(("metodo", "caminho"), DA_REUNIAO)
def test_territorio_nao_altera_a_reuniao(
    cliente: TestClient, territorio: None, metodo: str, caminho: str
) -> None:
    resposta = cliente.request(metodo, caminho, json={}, headers=_csrf(cliente))

    assert resposta.status_code == 403
    assert resposta.json() == {"detail": "sem_permissao"}


@pytest.mark.parametrize(("metodo", "caminho"), DO_CAMPO)
def test_territorio_passa_na_permissao_do_campo(
    cliente: TestClient, territorio: None, metodo: str, caminho: str
) -> None:
    resposta = cliente.request(metodo, caminho, json={}, headers=_csrf(cliente))

    # 422: a permissão passou e o corpo vazio foi o que reprovou.
    assert resposta.status_code == 422


@pytest.mark.parametrize(("metodo", "caminho"), DO_CAMPO)
def test_quem_so_consulta_nao_altera_o_campo(
    cliente: TestClient, consulta: None, metodo: str, caminho: str
) -> None:
    resposta = cliente.request(metodo, caminho, json={}, headers=_csrf(cliente))

    assert resposta.status_code == 403


@pytest.mark.parametrize(
    "caminho", ["/api/pessoas", "/api/territorios", "/api/dias-do-campo"]
)
def test_territorio_le_a_reuniao_e_o_campo(
    cliente: TestClient, territorio: None, caminho: str
) -> None:
    assert cliente.get(caminho).status_code == 200


def test_territorio_nao_administra_usuarios(
    cliente: TestClient, territorio: None
) -> None:
    assert cliente.get("/api/usuarios").status_code == 403
