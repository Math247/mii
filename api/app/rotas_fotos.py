"""As rotas das fotos dos territórios.

- `GET/PUT/DELETE /api/territorios/{id}/foto`: a foto de um território
  (`?baixar=1` no GET a entrega como arquivo, para mandar com a mensagem).
- `GET/PUT/DELETE /api/mapa-dos-territorios`: a foto geral.
- `GET /api/fotos-dos-territorios`: quais fotos existem.

Ver: qualquer sessão de quem lê a congregação; o dirigente (ADR 0018) vê só
a foto dos territórios das saídas dele, nesta semana e na seguinte. Enviar e
apagar: administrador e CSRF. O envio manda a imagem **crua** no corpo (sem
multipart, que pediria uma dependência nova); o limite de 3 MB vale só para
estas rotas, no middleware do `main.py`, e o corpo só é lido depois de a
sessão e o CSRF serem conferidos.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from . import fotos, meu_campo
from .dependencias import (
    PAPEL_DIRIGENTE,
    ExigeCsrf,
    ExigeEscritaDoTerritorio,
    LeituraDoCampo,
    QualquerSessao,
)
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
def existentes(_: LeituraDoCampo) -> FotosExistentes:
    geral, ids = fotos.quais_existem()
    return FotosExistentes(geral=geral, territorios=ids)


def _entregar(territorio_id: int | None, baixar: bool = False) -> Response:
    achada = fotos.buscar(territorio_id)
    if achada is None:
        raise recusa("sem_foto", status.HTTP_404_NOT_FOUND)
    tipo, dados = achada
    # `inline` mostra a imagem na aba; `attachment` com nome faz o navegador
    # salvar o arquivo, e esse nome vale mais que o atributo `download` do link.
    disposicao = "inline"
    if baixar and territorio_id is not None:
        nome = fotos.nome_para_baixar(territorio_id, tipo)
        if nome is None:
            raise recusa("sem_foto", status.HTTP_404_NOT_FOUND)
        disposicao = f'attachment; filename="{nome}"'
    return Response(
        content=dados,
        media_type=tipo,
        headers={
            # O que foi guardado é o que sai: sem adivinhar outro tipo.
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": disposicao,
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
def ver(territorio_id: Id, quem: QualquerSessao, baixar: bool = False) -> Response:
    """`?baixar=1` entrega como arquivo, com o nome `territorio-21.jpg`.

    O dirigente só vê a foto de um território que está numa saída dele. O
    território dos outros responde como o que não tem foto (404), e não 403:
    a recusa não diz que ele existe.
    """
    if quem.papel == PAPEL_DIRIGENTE and (
        quem.pessoa_id is None
        or territorio_id
        not in meu_campo.territorios_de(meu_campo.da_pessoa(quem.pessoa_id))
    ):
        raise recusa("sem_foto", status.HTTP_404_NOT_FOUND)
    return _entregar(territorio_id, baixar)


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
def ver_mapa(_: LeituraDoCampo) -> Response:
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
