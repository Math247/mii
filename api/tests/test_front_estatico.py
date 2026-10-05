"""O front servido pela API em producao (`servir_o_front`)."""

from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import servir_o_front


@pytest.fixture
def cliente(tmp_path: Path) -> TestClient:
    (tmp_path / "index.html").write_text("<p>inicio</p>")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "app.js").write_text("console.log(1)")
    (tmp_path.parent / "segredo.txt").write_text("nao sai")
    aplicacao = FastAPI()

    @aplicacao.get("/api/ola")
    def ola() -> dict[str, str]:
        return {"ola": "mundo"}

    servir_o_front(aplicacao, tmp_path)
    return TestClient(aplicacao)


def test_a_raiz_devolve_o_index(cliente: TestClient) -> None:
    assert "inicio" in cliente.get("/").text


def test_rota_do_react_devolve_o_index(cliente: TestClient) -> None:
    resposta = cliente.get("/irmas/nova")
    assert resposta.status_code == 200
    assert "inicio" in resposta.text


def test_arquivo_do_build_e_servido(cliente: TestClient) -> None:
    assert cliente.get("/assets/app.js").text == "console.log(1)"


def test_a_api_continua_com_precedencia(cliente: TestClient) -> None:
    assert cliente.get("/api/ola").json() == {"ola": "mundo"}


def test_api_inexistente_e_404_e_nao_o_index(cliente: TestClient) -> None:
    assert cliente.get("/api/nao-existe").status_code == 404


def test_nao_sai_da_pasta_do_build(cliente: TestClient) -> None:
    resposta = cliente.get("/%2e%2e/segredo.txt")
    assert "nao sai" not in resposta.text
