"""As rotas das fotos dos territórios.

- `GET/PUT/DELETE /api/territorios/{id}/foto`: a foto de um território.
- `GET/PUT/DELETE /api/mapa-dos-territorios`: a foto geral.
- `GET /api/fotos-dos-territorios`: quais fotos existem.

Ver: qualquer sessão. Enviar e apagar: administrador e CSRF. O envio manda a
imagem **crua** no corpo (sem multipart, que pediria uma dependência nova);
o limite de 3 MB vale só para estas rotas, no middleware do `main.py`, e o
corpo só é lido depois de a sessão e o CSRF serem conferidos.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from . import fotos
from .dependencias import ExigeCsrf, ExigeEscritaDoTerritorio, UsuarioAtual
from .respostas import recusa


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(prefix="/api", tags=["fotos"])
# Só as rotas que devolvem JSON levam `no-store`; a imagem tem o seu próprio.
_json = [Depends(_sem_cache)]

Id = Annotated[int, Path(gt=0)]


class FotosExistentes(BaseModel):
    geral: bool
    territorios: list[int]


@roteador.get("/fotos-dos-territorios", dependencies=_json)
def existentes(_: UsuarioAtual) -> FotosExistentes:
    geral, ids = fotos.quais_existem()
    return FotosExistentes(geral=geral, territorios=ids)


def _entregar(territorio_id: int | None) -> Response:
    achada = fotos.buscar(territorio_id)
    if achada is None:
        raise recusa("sem_foto", status.HTTP_404_NOT_FOUND)
    tipo, dados = achada
    return Response(
        content=dados,
        media_type=tipo,
        headers={
            # O que foi guardado é o que sai: sem adivinhar outro tipo.
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": "inline",
            # Atrás do login: só o navegador de quem pediu pode guardar.
            "Cache-Control": "private, max-age=60",
            # Defesa extra: se um dia o tipo guardado sair errado, a imagem
            # aberta numa aba própria não executa nada.
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )


async def _receber(territorio_id: int | None, request: Request) -> None:
    dados = await request.body()
    if not dados or len(dados) > fotos.TAMANHO_MAXIMO:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="foto_grande_demais",
            headers={"Cache-Control": "no-store"},
        )
    tipo = fotos.tipo_da_imagem(dados)
    if tipo is None:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="imagem_invalida",
            headers={"Cache-Control": "no-store"},
        )
    try:
        # A gravação usa o banco de forma síncrona: vai para o threadpool,
        # para não parar o laço de eventos (e o servidor) durante o INSERT.
        await run_in_threadpool(fotos.gravar, territorio_id, tipo, dados)
    except fotos.TerritorioInexistente as erro:
        raise recusa("nao_encontrado", status.HTTP_404_NOT_FOUND) from erro


@roteador.get("/territorios/{territorio_id}/foto")
def ver(territorio_id: Id, _: UsuarioAtual) -> Response:
    return _entregar(territorio_id)


@roteador.put(
    "/territorios/{territorio_id}/foto",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=_json,
)
async def enviar(
    territorio_id: Id, request: Request, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> None:
    await _receber(territorio_id, request)


@roteador.delete(
    "/territorios/{territorio_id}/foto",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=_json,
)
def tirar(territorio_id: Id, _: ExigeEscritaDoTerritorio, __: ExigeCsrf) -> None:
    if not fotos.apagar(territorio_id):
        raise recusa("sem_foto", status.HTTP_404_NOT_FOUND)


@roteador.get("/mapa-dos-territorios")
def ver_mapa(_: UsuarioAtual) -> Response:
    return _entregar(None)


@roteador.put(
    "/mapa-dos-territorios", status_code=status.HTTP_204_NO_CONTENT, dependencies=_json
)
async def enviar_mapa(
    request: Request, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> None:
    await _receber(None, request)


@roteador.delete(
    "/mapa-dos-territorios", status_code=status.HTTP_204_NO_CONTENT, dependencies=_json
)
def tirar_mapa(_: ExigeEscritaDoTerritorio, __: ExigeCsrf) -> None:
    if not fotos.apagar(None):
        raise recusa("sem_foto", status.HTTP_404_NOT_FOUND)
