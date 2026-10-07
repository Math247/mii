"""As fotos dos territórios."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app import fotos
from app.csrf import CABECALHO
from app.sessoes import COOKIE_CSRF

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 32
WEBP = b"RIFF\x24\x00\x00\x00WEBP" + b"\x00" * 24


# ---------------------------------------------------------------------
# O tipo pelos bytes: sem banco
# ---------------------------------------------------------------------


def test_reconhece_jpeg_png_e_webp_pelos_bytes() -> None:
    assert fotos.tipo_da_imagem(PNG) == "image/png"
    assert fotos.tipo_da_imagem(JPEG) == "image/jpeg"
    assert fotos.tipo_da_imagem(WEBP) == "image/webp"


def test_recusa_o_que_nao_e_imagem_aceita() -> None:
    assert fotos.tipo_da_imagem(b"") is None
    assert fotos.tipo_da_imagem(b"<svg xmlns='http://www.w3.org/2000/svg'/>") is None
    assert fotos.tipo_da_imagem(b"<html><script>alert(1)</script>") is None
    assert fotos.tipo_da_imagem(b"GIF89a" + b"\x00" * 20) is None
    # RIFF que não é WebP (um WAV, por exemplo).
    assert fotos.tipo_da_imagem(b"RIFF\x24\x00\x00\x00WAVE" + b"\x00" * 20) is None


# ---------------------------------------------------------------------
# As rotas
# ---------------------------------------------------------------------


def _csrf(
    cliente: TestClient, tipo: str = "application/octet-stream"
) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF], "Content-Type": tipo}


@pytest.fixture
def territorio(cliente: TestClient, administrador: None) -> Iterator[int]:
    r = cliente.post(
        "/api/territorios",
        json={"numero": 9301},
        headers={CABECALHO: cliente.cookies[COOKIE_CSRF]},
    )
    assert r.status_code == 201, r.text
    ident = int(r.json()["id"])
    yield ident
    from app.banco import conexao

    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "DELETE FROM territorio WHERE id = %s", (ident,)
        )  # a foto vai junto


@pytest.fixture
def preservar_mapa() -> Iterator[None]:
    """A foto geral é uma só: guarda a de verdade, se houver, e a devolve."""
    original = fotos.buscar(None)
    yield
    fotos.apagar(None)
    if original is not None:
        fotos.gravar(None, *original)


@pytest.mark.banco
def test_envia_e_devolve_a_foto_do_territorio(
    cliente: TestClient, territorio: int
) -> None:
    r = cliente.put(
        f"/api/territorios/{territorio}/foto", content=PNG, headers=_csrf(cliente)
    )
    assert r.status_code == 204

    vista = cliente.get(f"/api/territorios/{territorio}/foto")
    assert vista.status_code == 200
    assert vista.content == PNG
    assert vista.headers["content-type"] == "image/png"
    assert vista.headers["x-content-type-options"] == "nosniff"
    assert "sandbox" in vista.headers["content-security-policy"]
    assert "private" in vista.headers["cache-control"]
    assert territorio in cliente.get("/api/fotos-dos-territorios").json()["territorios"]


@pytest.mark.banco
def test_baixar_entrega_como_arquivo_com_o_numero_e_a_extensao(
    cliente: TestClient, territorio: int
) -> None:
    cliente.put(
        f"/api/territorios/{territorio}/foto", content=JPEG, headers=_csrf(cliente)
    )
    vista = cliente.get(f"/api/territorios/{territorio}/foto")
    assert vista.headers["content-disposition"] == "inline"

    baixada = cliente.get(f"/api/territorios/{territorio}/foto?baixar=1")
    assert baixada.status_code == 200
    assert baixada.content == JPEG
    assert (
        baixada.headers["content-disposition"]
        == 'attachment; filename="territorio-9301.jpg"'
    )
    # Baixar não afrouxa as outras defesas da imagem.
    assert baixada.headers["x-content-type-options"] == "nosniff"
    assert "sandbox" in baixada.headers["content-security-policy"]


@pytest.mark.banco
def test_baixar_sem_foto_e_404(cliente: TestClient, territorio: int) -> None:
    r = cliente.get(f"/api/territorios/{territorio}/foto?baixar=1")
    assert r.status_code == 404


@pytest.mark.banco
def test_o_tipo_vem_dos_bytes_e_nao_do_cabecalho(
    cliente: TestClient, territorio: int
) -> None:
    # Diz que é HTML, mas os bytes são de um JPEG: vale o que os bytes dizem.
    cliente.put(
        f"/api/territorios/{territorio}/foto",
        content=JPEG,
        headers=_csrf(cliente, "text/html"),
    )
    assert (
        cliente.get(f"/api/territorios/{territorio}/foto").headers["content-type"]
        == "image/jpeg"
    )


@pytest.mark.banco
def test_recusa_svg_e_html_mesmo_declarados_como_imagem(
    cliente: TestClient, territorio: int
) -> None:
    for corpo in (b"<svg xmlns='http://www.w3.org/2000/svg'/>", b"<html></html>"):
        r = cliente.put(
            f"/api/territorios/{territorio}/foto",
            content=corpo,
            headers=_csrf(cliente, "image/png"),
        )
        assert r.status_code == 415
    assert cliente.get(f"/api/territorios/{territorio}/foto").status_code == 404


@pytest.mark.banco
def test_recusa_foto_maior_que_o_limite(cliente: TestClient, territorio: int) -> None:
    grande = PNG + b"\x00" * fotos.TAMANHO_MAXIMO  # passa de 3 MB
    r = cliente.put(
        f"/api/territorios/{territorio}/foto", content=grande, headers=_csrf(cliente)
    )
    assert r.status_code == 413


@pytest.mark.banco
def test_o_limite_de_corpo_pequeno_continua_valendo_nas_outras_rotas(
    cliente: TestClient, administrador: None
) -> None:
    grande = b"x" * 10_000
    r = cliente.post(
        "/api/territorios",
        content=grande,
        headers={**_csrf(cliente, "application/json")},
    )
    assert r.status_code == 413


@pytest.mark.banco
def test_trocar_a_foto_substitui_e_apagar_remove(
    cliente: TestClient, territorio: int
) -> None:
    url = f"/api/territorios/{territorio}/foto"
    cliente.put(url, content=PNG, headers=_csrf(cliente))
    cliente.put(url, content=WEBP, headers=_csrf(cliente))
    assert cliente.get(url).headers["content-type"] == "image/webp"
    assert cliente.delete(url, headers=_csrf(cliente)).status_code == 204
    assert cliente.get(url).status_code == 404
    assert cliente.delete(url, headers=_csrf(cliente)).status_code == 404


@pytest.mark.banco
def test_so_administrador_envia_mas_todos_veem(
    cliente: TestClient, territorio: int, consulta: None
) -> None:
    r = cliente.put(
        f"/api/territorios/{territorio}/foto", content=PNG, headers=_csrf(cliente)
    )
    assert r.status_code == 403
    assert cliente.get("/api/fotos-dos-territorios").status_code == 200


@pytest.mark.banco
def test_foto_de_territorio_inexistente_e_404(
    cliente: TestClient, administrador: None
) -> None:
    r = cliente.put(
        "/api/territorios/999999999/foto", content=PNG, headers=_csrf(cliente)
    )
    assert r.status_code == 404


@pytest.mark.banco
def test_foto_geral(
    cliente: TestClient, administrador: None, preservar_mapa: None
) -> None:
    assert (
        cliente.put(
            "/api/mapa-dos-territorios", content=PNG, headers=_csrf(cliente)
        ).status_code
        == 204
    )
    assert cliente.get("/api/mapa-dos-territorios").content == PNG
    assert cliente.get("/api/fotos-dos-territorios").json()["geral"] is True
    assert (
        cliente.delete("/api/mapa-dos-territorios", headers=_csrf(cliente)).status_code
        == 204
    )
    assert cliente.get("/api/mapa-dos-territorios").status_code == 404


def test_o_teto_de_3_mb_nao_vale_para_um_caminho_com_quebra_de_linha() -> None:
    from app.main import ROTA_DE_FOTO

    assert ROTA_DE_FOTO.fullmatch("/api/mapa-dos-territorios")
    assert ROTA_DE_FOTO.fullmatch("/api/territorios/12/foto")
    # O `$` de uma regex aceitaria o \n no fim; o fullmatch não.
    assert not ROTA_DE_FOTO.fullmatch("/api/mapa-dos-territorios\n")
    assert not ROTA_DE_FOTO.fullmatch("/api/territorios/12/foto/")
    assert not ROTA_DE_FOTO.fullmatch("/api/territorios/x/foto")
