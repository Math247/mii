"""O papel `territorio`: vê e altera só o campo.

A lista exata do que ele altera está em `test_pessoas.py`
(`test_toda_rota_que_grava_exige_papel_e_csrf`), e a do que ele lê está aqui,
em `test_a_lista_exata_do_que_o_territorio_le`; as duas olham a estrutura. O
resto é o comportamento de quem entra de verdade com cada papel.

Nada aqui grava dado real: as recusas (403) acontecem antes de qualquer
escrita, e a aceitação é provada com um corpo inválido, que o servidor só
rejeita (422) depois de a permissão passar.
"""

from collections.abc import Callable, Iterator
from typing import Any

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from app.csrf import CABECALHO
from app.dependencias import exigir_administrador, qualquer_sessao, usuario_atual
from app.main import app
from app.sessoes import COOKIE_CSRF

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


@pytest.mark.banco
@pytest.mark.parametrize(("metodo", "caminho"), DA_REUNIAO)
def test_territorio_nao_altera_a_reuniao(
    cliente: TestClient, territorio: None, metodo: str, caminho: str
) -> None:
    resposta = cliente.request(metodo, caminho, json={}, headers=_csrf(cliente))

    assert resposta.status_code == 403
    assert resposta.json() == {"detail": "sem_permissao"}


@pytest.mark.banco
@pytest.mark.parametrize(("metodo", "caminho"), DO_CAMPO)
def test_territorio_passa_na_permissao_do_campo(
    cliente: TestClient, territorio: None, metodo: str, caminho: str
) -> None:
    resposta = cliente.request(metodo, caminho, json={}, headers=_csrf(cliente))

    # 422: a permissão passou e o corpo vazio foi o que reprovou.
    assert resposta.status_code == 422


@pytest.mark.banco
@pytest.mark.parametrize(("metodo", "caminho"), DO_CAMPO)
def test_quem_so_consulta_nao_altera_o_campo(
    cliente: TestClient, consulta: None, metodo: str, caminho: str
) -> None:
    resposta = cliente.request(metodo, caminho, json={}, headers=_csrf(cliente))

    assert resposta.status_code == 403


@pytest.mark.banco
@pytest.mark.parametrize(
    "caminho", ["/api/territorios", "/api/dias-do-campo", "/api/campo"]
)
def test_territorio_le_o_campo(
    cliente: TestClient, territorio: None, caminho: str
) -> None:
    assert cliente.get(caminho).status_code == 200


@pytest.mark.banco
@pytest.mark.parametrize(
    "caminho",
    ["/api/pessoas", "/api/semanas/2999-01-07", "/api/fila", "/api/eventos"],
)
def test_territorio_nao_le_a_reuniao(
    cliente: TestClient, territorio: None, caminho: str
) -> None:
    resposta = cliente.get(caminho)

    assert resposta.status_code == 403
    assert resposta.json() == {"detail": "sem_permissao"}


@pytest.mark.banco
@pytest.mark.parametrize("caminho", ["/api/pessoas", "/api/campo"])
def test_quem_so_consulta_le_a_reuniao_e_o_campo(
    cliente: TestClient, consulta: None, caminho: str
) -> None:
    assert cliente.get(caminho).status_code == 200


@pytest.mark.banco
def test_territorio_nao_administra_usuarios(
    cliente: TestClient, territorio: None
) -> None:
    assert cliente.get("/api/usuarios").status_code == 403


def _rotas(rotas: list[Any]) -> Iterator[APIRoute]:
    for rota in rotas:
        if isinstance(rota, APIRoute):
            yield rota
        interno = getattr(rota, "original_router", None)
        if interno is not None:
            yield from _rotas(interno.routes)


def _chamadas(dependente: Any) -> list[Callable[..., Any]]:
    todas: list[Callable[..., Any]] = []
    for sub in dependente.dependencies:
        todas.append(sub.call)
        todas.extend(_chamadas(sub))
    return todas


def test_a_lista_exata_do_que_o_territorio_le() -> None:
    """O `territorio` lê só as rotas com sessão que não passam por
    `usuario_atual` nem pelo administrador: as do campo (`leitura_do_campo`) e
    as abertas a qualquer sessão.

    `usuario_atual` o recusa, e por isso uma rota de leitura nova nasce fechada
    para ele. Abrir uma é trocar a dependência, e esta lista muda junto.
    """
    fechadas = {usuario_atual, exigir_administrador}
    le = set()
    com_sessao = 0
    for rota in _rotas(app.routes):
        if "GET" not in (rota.methods or set()):
            continue
        feitas = _chamadas(rota.dependant)
        if qualquer_sessao not in feitas:
            continue
        com_sessao += 1
        if fechadas.isdisjoint(feitas):
            le.add(rota.path)
    assert le == {
        # O campo (`leitura_do_campo`).
        "/api/territorios",
        "/api/dirigentes",
        "/api/dias-do-campo",
        "/api/saidas-do-campo",
        "/api/campo",
        "/api/campo/proposta",
        "/api/campo/propostas",
        "/api/campo/relatorio",
        "/api/campo/escala",
        "/api/fotos-dos-territorios",
        "/api/mapa-dos-territorios",
        # Abertas a qualquer sessão (as do dirigente).
        "/api/eu",
        "/api/meu-campo",
        "/api/territorios/{territorio_id}/foto",
        "/api/avisos/chave",
    }
    # Sem isto, uma lista de rotas vazia passaria em silêncio.
    assert com_sessao > 20
