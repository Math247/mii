"""A rota do rodízio.

- `GET /api/fila`: as ativas na ordem do rodízio, com a última parte de
  cada uma. É o que a tela de registrar a semana mostra ao lado das
  seleções, para quem escolhe ver quem deveria vir primeiro.

A fila é calculada a cada pedido, do histórico inteiro, e nunca guardada.
Ela só devolve ids: os nomes a tela já tem, da lista de pessoas.

A sugestão de duplas já existe em `rodizio.py`, mas ainda não tem rota:
ela nasce junto com a tela que a usa, "Montar a semana".
"""

import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel

from . import rodizio
from .dependencias import UsuarioAtual


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api", tags=["rodízio"], dependencies=[Depends(_sem_cache)]
)


class UltimaParteResposta(BaseModel):
    data: datetime.date
    papel: Literal["principal", "ajudante"]


class PosicaoNaFila(BaseModel):
    pessoa_id: int
    # A partir de 1, como a tela mostra ("1º na fila").
    posicao: int
    ultima: UltimaParteResposta | None


@roteador.get("/fila")
def fila(_: UsuarioAtual) -> list[PosicaoNaFila]:
    atual = rodizio.carregar()
    resposta = []
    for posicao, pessoa in enumerate(atual.fila(), start=1):
        ultima = atual.ultima(pessoa.id)
        resposta.append(
            PosicaoNaFila(
                pessoa_id=pessoa.id,
                posicao=posicao,
                ultima=(
                    None
                    if ultima is None
                    else UltimaParteResposta(data=ultima.data, papel=ultima.papel)
                ),
            )
        )
    return resposta
