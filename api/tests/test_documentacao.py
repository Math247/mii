"""A documentação interativa só existe em desenvolvimento."""

import os
import subprocess
import sys

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import enderecos_da_documentacao

FECHADA = {"docs_url": None, "redoc_url": None, "openapi_url": None}


def test_em_desenvolvimento_a_documentacao_abre() -> None:
    assert enderecos_da_documentacao("desenvolvimento") == {
        "docs_url": "/docs",
        "redoc_url": "/redoc",
        "openapi_url": "/openapi.json",
    }


@pytest.mark.parametrize(
    "ambiente",
    ["producao", "homologacao", "", "producão", "Desenvolvimento", "dev"],
)
def test_em_qualquer_outro_ambiente_ela_fecha(ambiente: str) -> None:
    """Só o valor exato abre. Um erro de digitação cai no lado fechado."""
    assert enderecos_da_documentacao(ambiente) == FECHADA


@pytest.mark.parametrize("caminho", ["/docs", "/redoc", "/openapi.json"])
def test_fechada_de_verdade_numa_aplicacao(caminho: str) -> None:
    """Não basta o dicionário: o FastAPI precisa deixar de servir."""
    enderecos = enderecos_da_documentacao("producao")
    aplicacao = FastAPI(
        docs_url=enderecos["docs_url"],
        redoc_url=enderecos["redoc_url"],
        openapi_url=enderecos["openapi_url"],
    )
    assert TestClient(aplicacao).get(caminho).status_code == 404


@pytest.mark.parametrize("caminho", ["/docs", "/redoc", "/openapi.json"])
def test_aberta_de_verdade_em_desenvolvimento(caminho: str) -> None:
    enderecos = enderecos_da_documentacao("desenvolvimento")
    aplicacao = FastAPI(
        docs_url=enderecos["docs_url"],
        redoc_url=enderecos["redoc_url"],
        openapi_url=enderecos["openapi_url"],
    )
    assert TestClient(aplicacao).get(caminho).status_code == 200


# --- A aplicação de verdade -------------------------------------------------
# O `MII_AMBIENTE` é lido na importação, então cada caso precisa de um
# processo novo: é o único jeito de ver o `main.py` ligado à função.

LER_OS_ENDERECOS = (
    "from app.main import app; print(app.docs_url, app.redoc_url, app.openapi_url)"
)


def _enderecos_da_aplicacao_com(ambiente: str) -> list[str]:
    # Os argumentos são fixos: o interpretador do próprio teste e um texto
    # constante. Nada que venha de fora chega aqui.
    saida = subprocess.run(  # noqa: S603
        [sys.executable, "-c", LER_OS_ENDERECOS],
        env={**os.environ, "MII_AMBIENTE": ambiente},
        capture_output=True,
        text=True,
        check=True,
    )
    return saida.stdout.strip().splitlines()[-1].split()


def test_a_aplicacao_real_fecha_a_documentacao_em_producao() -> None:
    assert _enderecos_da_aplicacao_com("producao") == ["None", "None", "None"]


def test_a_aplicacao_real_abre_a_documentacao_em_desenvolvimento() -> None:
    assert _enderecos_da_aplicacao_com("desenvolvimento") == [
        "/docs",
        "/redoc",
        "/openapi.json",
    ]
