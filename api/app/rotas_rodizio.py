"""A rota do rodízio.

- `GET /api/fila`: as ativas na ordem do rodízio, com a última parte de
  cada uma. É o que a tela de registrar a semana mostra ao lado das
  seleções, para quem escolhe ver quem deveria vir primeiro.
- `GET /api/pares`: os pares que já aconteceram, cada um na sua direção,
  nas duas fontes (o que foi registrado e o que veio do Notion). É o que
  deixa a tela avisar "Este par já aconteceu antes" sem pedir nada ao
  servidor a cada troca de nome.

As duas aceitam `?sem=AAAA-MM-DD`: a data da semana que está sendo
registrada fica de fora da conta (veja `rodizio.carregar`).

A fila é calculada a cada pedido, do histórico inteiro, e nunca guardada.
Ela só devolve ids: os nomes a tela já tem, da lista de pessoas.

A sugestão de duplas já existe em `rodizio.py`, mas ainda não tem rota:
ela nasce junto com a tela que a usa, "Montar a semana".
"""

import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response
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


class ParFeito(BaseModel):
    principal_id: int
    ajudante_id: int


# `date` como tipo faz o FastAPI validar a data: "2026-02-30" ou texto
# qualquer voltam 422 antes de chegar à consulta.
Sem = Annotated[
    datetime.date | None,
    Query(description="Data da semana em edição, deixada de fora da conta."),
]


@roteador.get("/fila")
def fila(_: UsuarioAtual, sem: Sem = None) -> list[PosicaoNaFila]:
    atual = rodizio.carregar(sem)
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


@roteador.get("/pares")
def pares(_: UsuarioAtual, sem: Sem = None) -> list[ParFeito]:
    return [
        ParFeito(principal_id=p, ajudante_id=a)
        for p, a in rodizio.carregar(sem).pares()
    ]
