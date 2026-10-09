"""Meu campo: as saídas que a pessoa da sessão dirige (ADR 0018).

- `GET /api/meu-campo`: esta semana e a seguinte. Qualquer papel: o que decide
  é a pessoa ligada à conta ser dirigente (ou o superintendente), e não o
  papel. Um administrador que dirige no sábado vê aqui o sábado dele, e quem
  não dirige recebe a lista vazia.
"""

import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, Field

from . import campo, meu_campo, relatos
from .dependencias import ExigeCsrf, QualquerSessao
from .respostas import recusa


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api", tags=["meu-campo"], dependencies=[Depends(_sem_cache)]
)


class RelatoResposta(BaseModel):
    """O que o dirigente respondeu na enquete desta data."""

    resposta: relatos.Resposta
    # O que ele marcou nesse dia (índice 0 = A).
    quadras_feitas: list[int]
    quadras_em_parte: list[int]
    pessoa_nome: str | None


class TerritorioResposta(BaseModel):
    id: int
    numero: int
    cor: str | None
    tem_foto: bool
    # A atribuição, para gravar a nota: até onde o território foi feito.
    atribuicao_id: int | None
    nota: str | None
    nota_em: datetime.datetime | None
    nota_por_nome: str | None
    # As quadras do território e o que já foi feito delas (índice 0 = A).
    quadras: int
    quadras_feitas: list[int]
    quadras_em_parte: list[int]
    # A resposta à enquete desta data; vazio enquanto ele não respondeu.
    relato: RelatoResposta | None


class SaidaResposta(BaseModel):
    data: datetime.date
    posicao: int
    varios_no_dia: bool
    casa: str | None
    territorios: list[TerritorioResposta]


class MeuCampoResposta(BaseModel):
    # A segunda-feira desta semana (em São Paulo): a tela separa as duas.
    segunda: datetime.date
    # O dia de hoje em São Paulo: a enquete só vale para o que já aconteceu.
    hoje: datetime.date
    saidas: list[SaidaResposta]


def _relato(r: relatos.Relato | None) -> RelatoResposta | None:
    if r is None:
        return None
    return RelatoResposta(
        resposta=r.resposta,
        quadras_feitas=list(r.quadras_feitas),
        quadras_em_parte=list(r.quadras_em_parte),
        pessoa_nome=r.pessoa_nome,
    )


@roteador.get("/meu-campo")
def ver(quem: QualquerSessao) -> MeuCampoResposta:
    segunda = meu_campo.segunda_de(meu_campo.hoje())
    if quem.pessoa_id is None or not quem.dirigente:
        return MeuCampoResposta(segunda=segunda, hoje=meu_campo.hoje(), saidas=[])
    return MeuCampoResposta(
        segunda=segunda,
        hoje=meu_campo.hoje(),
        saidas=[
            SaidaResposta(
                data=s.data,
                posicao=s.posicao,
                varios_no_dia=s.varios_no_dia,
                casa=s.casa,
                territorios=[
                    TerritorioResposta(
                        id=t.id,
                        numero=t.numero,
                        cor=t.cor,
                        tem_foto=t.tem_foto,
                        atribuicao_id=t.atribuicao_id,
                        nota=None if t.nota is None else t.nota.texto,
                        nota_em=None if t.nota is None else t.nota.em,
                        nota_por_nome=None if t.nota is None else t.nota.por_nome,
                        quadras=t.quadras,
                        quadras_feitas=list(t.quadras_feitas),
                        quadras_em_parte=list(t.quadras_em_parte),
                        relato=_relato(s.relatos.get(t.atribuicao_id or 0)),
                    )
                    for t in s.territorios
                ],
            )
            for s in meu_campo.da_pessoa(quem.pessoa_id, segunda)
        ],
    )


Quadra = Annotated[int, Field(ge=0, le=25)]


class RelatoNovo(BaseModel):
    atribuicao_id: int = Field(gt=0)
    data: datetime.date
    resposta: relatos.Resposta
    # O que ele marcou nesse dia, só em "continua" (índice 0 = A).
    quadras_feitas: list[Quadra] = Field(default_factory=list, max_length=26)
    quadras_em_parte: list[Quadra] = Field(default_factory=list, max_length=26)


@roteador.post("/meu-campo/relatos", status_code=status.HTTP_204_NO_CONTENT)
def responder(quem: QualquerSessao, dados: RelatoNovo, _: ExigeCsrf) -> None:
    """A resposta do dirigente à enquete do dia (ADR 0020).

    Só de quem dirige a saída naquela data, e só do que já aconteceu (hoje ou
    antes, dentro das semanas que o Meu campo mostra). Uma vez: a segunda
    resposta recebe 409, e quem errou pede a correção a quem altera o campo.
    O que não é dele responde como o que não existe, como a nota fazia.
    """
    segunda = meu_campo.segunda_de(meu_campo.hoje())
    pessoa_id = quem.pessoa_id
    if pessoa_id is None or not quem.dirigente or dados.data > meu_campo.hoje():
        raise recusa("sem_atribuicao", status.HTTP_404_NOT_FOUND)
    if not any(
        s.data == dados.data and t.atribuicao_id == dados.atribuicao_id
        for s in meu_campo.da_pessoa(pessoa_id, segunda)
        for t in s.territorios
    ):
        raise recusa("sem_atribuicao", status.HTTP_404_NOT_FOUND)
    try:
        relatos.responder(
            dados.atribuicao_id,
            dados.data,
            dados.resposta,
            dados.quadras_feitas,
            dados.quadras_em_parte,
            pessoa_id,
        )
    except relatos.JaRespondido as erro:
        raise recusa("ja_respondido", status.HTTP_409_CONFLICT) from erro
    except relatos.SemAtribuicao as erro:
        raise recusa("sem_atribuicao", status.HTTP_404_NOT_FOUND) from erro
    except campo.QuadraInvalida as erro:
        raise recusa("quadra_invalida") from erro
