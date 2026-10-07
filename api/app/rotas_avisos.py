"""As rotas do aviso da véspera (ADR 0019).

- `GET /api/avisos/chave`: a chave pública do Mii, que o navegador usa para
  se inscrever (`null` se o aviso está desligado).
- `POST /api/avisos/inscricao`: guarda a inscrição deste aparelho.
- `DELETE /api/avisos/inscricao`: apaga a deste aparelho.

Qualquer papel, inclusive o `dirigente`: o aviso é de quem dirige, e não do
papel. As duas escritas exigem CSRF, mas nenhum papel que grava: cada uma
mexe só na inscrição da própria conta.
"""

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, Field

from . import avisos
from .config import config
from .dependencias import ExigeCsrf, QualquerSessao
from .respostas import recusa


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api/avisos", tags=["avisos"], dependencies=[Depends(_sem_cache)]
)


class Chave(BaseModel):
    chave_publica: str | None


@roteador.get("/chave")
def chave(_: QualquerSessao) -> Chave:
    return Chave(chave_publica=config.vapid_chave_publica if avisos.ligado() else None)


class Chaves(BaseModel):
    p256dh: str = Field(max_length=128)
    auth: str = Field(max_length=64)


class Inscricao(BaseModel):
    """O formato de `PushSubscription.toJSON()`, como o navegador entrega."""

    endpoint: str = Field(max_length=2048)
    keys: Chaves


class Cancelamento(BaseModel):
    endpoint: str = Field(max_length=2048)


@roteador.post("/inscricao", status_code=status.HTTP_204_NO_CONTENT)
def inscrever(dados: Inscricao, quem: QualquerSessao, _: ExigeCsrf) -> None:
    if not avisos.ligado():
        raise recusa("aviso_desligado", status.HTTP_503_SERVICE_UNAVAILABLE)
    try:
        avisos.inscrever(
            quem.usuario_id, dados.endpoint, dados.keys.p256dh, dados.keys.auth
        )
    except avisos.InscricaoInvalida as erro:
        raise recusa("inscricao_invalida") from erro


@roteador.delete("/inscricao", status_code=status.HTTP_204_NO_CONTENT)
def cancelar(dados: Cancelamento, quem: QualquerSessao, _: ExigeCsrf) -> None:
    avisos.cancelar(quem.usuario_id, dados.endpoint)
