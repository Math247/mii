"""As fotos dos territórios: uma por território e uma geral (o mapa).

Guardadas no Postgres. O tipo da imagem vem dos **primeiros bytes do
arquivo**, e não do `Content-Type` que o navegador declara: quem declara é
quem envia, e o servidor serve depois o que guardou. Só JPEG, PNG e WebP;
nada de SVG, que pode carregar script.
"""

from .banco import conexao

TAMANHO_MAXIMO = 3 * 1024 * 1024  # 3 MB


def tipo_da_imagem(dados: bytes) -> str | None:
    """O tipo pelos bytes de abertura, ou `None` se não for JPEG, PNG ou WebP."""
    if dados.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if dados.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if dados[:4] == b"RIFF" and dados[8:12] == b"WEBP":
        return "image/webp"
    return None


EXTENSAO = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def nome_para_baixar(territorio_id: int, tipo: str) -> str | None:
    """O nome do arquivo baixado: `territorio-21.jpg`, pelo número e pelo tipo.

    `None` se o território não existir mais (a foto teria ido junto, mas a
    leitura da foto e a do número são duas consultas)."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT numero FROM territorio WHERE id = %s", (territorio_id,))
        linha = cursor.fetchone()
    if linha is None:
        return None
    return f"territorio-{int(linha[0])}.{EXTENSAO[tipo]}"


class TerritorioInexistente(Exception):
    """O território da foto não existe."""


def gravar(territorio_id: int | None, tipo: str, dados: bytes) -> None:
    """Grava a foto, no lugar da que houvesse. `None` é a foto geral."""
    with conexao() as conn, conn.cursor() as cursor:
        if territorio_id is not None:
            cursor.execute("SELECT 1 FROM territorio WHERE id = %s", (territorio_id,))
            if cursor.fetchone() is None:
                raise TerritorioInexistente
        cursor.execute(
            "DELETE FROM territorio_foto"
            " WHERE COALESCE(territorio_id, 0) = COALESCE(%s, 0)",
            (territorio_id,),
        )
        cursor.execute(
            "INSERT INTO territorio_foto (territorio_id, tipo, dados)"
            " VALUES (%s, %s, %s)",
            (territorio_id, tipo, dados),
        )


def buscar(territorio_id: int | None) -> tuple[str, bytes] | None:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT tipo, dados FROM territorio_foto"
            " WHERE COALESCE(territorio_id, 0) = COALESCE(%s, 0)",
            (territorio_id,),
        )
        linha = cursor.fetchone()
    return None if linha is None else (str(linha[0]), bytes(linha[1]))


def apagar(territorio_id: int | None) -> bool:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "DELETE FROM territorio_foto"
            " WHERE COALESCE(territorio_id, 0) = COALESCE(%s, 0)",
            (territorio_id,),
        )
        return cursor.rowcount > 0


def quais_existem() -> tuple[bool, list[int]]:
    """(há foto geral?, os ids dos territórios que têm foto)."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT territorio_id FROM territorio_foto")
        ids = [linha[0] for linha in cursor.fetchall()]
    return None in ids, sorted(int(i) for i in ids if i is not None)
