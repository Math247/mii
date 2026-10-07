"""Meu campo: as saídas que a pessoa da sessão dirige (ADR 0018).

- `GET /api/meu-campo`: esta semana e a seguinte. Qualquer papel: o que decide
  é a pessoa ligada à conta ser dirigente (ou o superintendente), e não o
  papel. Um administrador que dirige no sábado vê aqui o sábado dele, e quem
  não dirige recebe a lista vazia.
"""

import datetime

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel

from . import meu_campo
from .dependencias import QualquerSessao


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api", tags=["meu-campo"], dependencies=[Depends(_sem_cache)]
)


class TerritorioResposta(BaseModel):
    id: int
    numero: int
    cor: str | None
    tem_foto: bool


class SaidaResposta(BaseModel):
    data: datetime.date
    posicao: int
    varios_no_dia: bool
    casa: str | None
    territorios: list[TerritorioResposta]


class MeuCampoResposta(BaseModel):
    # A segunda-feira desta semana (em São Paulo): a tela separa as duas.
    segunda: datetime.date
    saidas: list[SaidaResposta]


@roteador.get("/meu-campo")
def ver(quem: QualquerSessao) -> MeuCampoResposta:
    segunda = meu_campo.segunda_de(meu_campo.hoje())
    if quem.pessoa_id is None or not quem.dirigente:
        return MeuCampoResposta(segunda=segunda, saidas=[])
    return MeuCampoResposta(
        segunda=segunda,
        saidas=[
            SaidaResposta(
                data=s.data,
                posicao=s.posicao,
                varios_no_dia=s.varios_no_dia,
                casa=s.casa,
                territorios=[
                    TerritorioResposta(
                        id=t.id, numero=t.numero, cor=t.cor, tem_foto=t.tem_foto
                    )
                    for t in s.territorios
                ],
            )
            for s in meu_campo.da_pessoa(quem.pessoa_id, segunda)
        ],
    )
