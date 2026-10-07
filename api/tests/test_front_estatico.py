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
    (tmp_path / "sw.js").write_text("self.addEventListener('push', () => {})")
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


def test_arquivo_que_falta_e_404_e_nao_o_index(cliente: TestClient) -> None:
    """Sem isto, um `sw.js` que sumisse do build chegaria como HTML, e o
    registro do service worker falharia em silêncio (ADR 0019)."""
    assert cliente.get("/icone-que-nao-existe.png").status_code == 404
    assert cliente.get("/assets/sumiu.js").status_code == 404


def test_o_service_worker_nao_fica_em_cache(cliente: TestClient) -> None:
    resposta = cliente.get("/sw.js")
    assert resposta.status_code == 200
    assert resposta.headers["cache-control"] == "no-cache"
    assert "javascript" in resposta.headers["content-type"]
    # Os outros arquivos continuam como antes.
    assert "cache-control" not in cliente.get("/assets/app.js").headers
