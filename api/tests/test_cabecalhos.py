"""Cabeçalhos de segurança (`app.cabecalhos`)."""

from typing import Any

import pytest
from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

from app.cabecalhos import (
    CABECALHOS_DE_SEGURANCA,
    POLITICA_DE_CONTEUDO,
    cabecalhos_para,
    instalar_cabecalhos,
)


@pytest.fixture
def minima() -> TestClient:
    """Uma aplicação só com a rota e os cabeçalhos, sem banco."""
    aplicacao = FastAPI()

    @aplicacao.get("/ola")
    def ola() -> dict[str, str]:
        return {"ola": "mundo"}

    @aplicacao.get("/escolhido")
    def escolhido() -> Response:
        return Response("x", headers={"X-Frame-Options": "SAMEORIGIN"})

    # Um middleware que responde sozinho, como o do limite de corpo. É
    # registrado ANTES: só assim o dos cabeçalhos o envolve.
    @aplicacao.middleware("http")
    async def recusa(request: Request, seguir: Any) -> Any:
        if request.url.path == "/recusado":
            return JSONResponse(status_code=413, content={"detail": "grande"})
        return await seguir(request)

    instalar_cabecalhos(aplicacao)
    return TestClient(aplicacao)


def test_toda_resposta_leva_os_cabecalhos(minima: TestClient) -> None:
    resposta = minima.get("/ola")
    for nome, valor in CABECALHOS_DE_SEGURANCA.items():
        assert resposta.headers[nome] == valor
    assert resposta.headers["Content-Security-Policy"] == POLITICA_DE_CONTEUDO


def test_o_erro_404_tambem_leva(minima: TestClient) -> None:
    resposta = minima.get("/nao-existe")
    assert resposta.status_code == 404
    assert "Content-Security-Policy" in resposta.headers
    assert resposta.headers["X-Content-Type-Options"] == "nosniff"


def test_a_resposta_que_outro_middleware_devolve_sozinho_tambem_leva(
    minima: TestClient,
) -> None:
    """É o caso do 413 do limite de corpo: a ordem de registro decide."""
    resposta = minima.get("/recusado")
    assert resposta.status_code == 413
    assert "Content-Security-Policy" in resposta.headers
    assert resposta.headers["X-Frame-Options"] == "DENY"


def test_o_que_a_rota_escolheu_nao_e_sobrescrito(minima: TestClient) -> None:
    resposta = minima.get("/escolhido")
    assert resposta.headers["X-Frame-Options"] == "SAMEORIGIN"
    assert resposta.headers["X-Content-Type-Options"] == "nosniff"


def test_a_politica_e_estrita() -> None:
    """Nenhuma das duas brechas que anulam a maior parte do CSP."""
    assert "'unsafe-inline'" not in POLITICA_DE_CONTEUDO
    assert "'unsafe-eval'" not in POLITICA_DE_CONTEUDO
    diretivas = {d.split()[0]: d for d in POLITICA_DE_CONTEUDO.split("; ")}
    assert diretivas["default-src"] == "default-src 'self'"
    assert diretivas["script-src"] == "script-src 'self'"
    assert diretivas["object-src"] == "object-src 'none'"
    assert diretivas["frame-ancestors"] == "frame-ancestors 'none'"


def test_o_hsts_nao_arrasta_os_subdominios() -> None:
    """Outras aplicações podem morar em outros subdomínios (ver o guia)."""
    hsts = CABECALHOS_DE_SEGURANCA["Strict-Transport-Security"]
    assert "includeSubDomains" not in hsts
    assert "preload" not in hsts


@pytest.mark.parametrize("caminho", ["/docs", "/redoc", "/docs/oauth2-redirect"])
def test_as_ferramentas_de_desenvolvimento_ficam_sem_a_politica(
    caminho: str,
) -> None:
    cabecalhos = cabecalhos_para(caminho)
    assert "Content-Security-Policy" not in cabecalhos
    # Os outros continuam valendo para elas.
    assert cabecalhos["X-Content-Type-Options"] == "nosniff"


@pytest.mark.parametrize("caminho", ["/", "/api/saude", "/irmas", "/documentos"])
def test_o_resto_leva_a_politica(caminho: str) -> None:
    """`/documentos` começa com `/doc`, mas não é `/docs`."""
    assert "Content-Security-Policy" in cabecalhos_para(caminho)


# --- A aplicação de verdade -------------------------------------------------
# Provam que `main.py` realmente chama `instalar_cabecalhos` e na ordem certa.


def test_a_aplicacao_real_responde_com_os_cabecalhos(cliente: TestClient) -> None:
    resposta = cliente.get("/saude")
    assert resposta.status_code == 200
    assert resposta.headers["Content-Security-Policy"] == POLITICA_DE_CONTEUDO
    assert resposta.headers["X-Content-Type-Options"] == "nosniff"


def test_o_413_do_limite_de_corpo_na_aplicacao_real_tambem_leva(
    cliente: TestClient,
) -> None:
    resposta = cliente.post("/api/login", content=b"x" * 5000)
    assert resposta.status_code == 413
    assert resposta.headers["Content-Security-Policy"] == POLITICA_DE_CONTEUDO
