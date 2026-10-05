"""As rotas da rodada do campo.

- `GET /api/rodada`: a rodada em andamento (ou nenhuma), o que foi feito e o
  que cada dirigente tem em mãos. Qualquer sessão.
- `GET /api/rodada/proposta?dia=`: o território proposto para quem dirige
  naquele dia da semana (1 = segunda ... 7 = domingo).
- `POST /api/rodada/feitos`: o dirigente terminou um território.
- `POST /api/rodada/atribuicoes`: dá um território a um dirigente.

Gravar: administrador e CSRF. Nada vai para cache. O sistema propõe e
sinaliza; as recusas (`409`) são só para o que não faz sentido (território
já feito na rodada) ou para uma pergunta que a tela precisa fazer (a
troca).
"""

import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field

from . import campo
from .dependencias import ExigeAdministrador, ExigeCsrf, UsuarioAtual
from .respostas import recusa
from .territorios import NaoEDirigente, TerritorioInvalido


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api/rodada", tags=["campo"], dependencies=[Depends(_sem_cache)]
)

PRIMEIRA_DATA = datetime.date(2000, 1, 1)
ULTIMA_DATA = datetime.date(2100, 12, 31)
Data = Annotated[datetime.date, Field(ge=PRIMEIRA_DATA, le=ULTIMA_DATA)]
Dia = Annotated[int, Field(ge=1, le=7)]


class FeitoResposta(BaseModel):
    territorio_id: int
    data: datetime.date
    dirigente_id: int


class AtribuicaoResposta(BaseModel):
    id: int
    territorio_id: int
    # Vazio: o território é do dia, de todos os dirigentes fixos dele.
    dirigente_id: int | None
    dia_da_semana: int
    inicio: datetime.date


class EstadoResposta(BaseModel):
    rodada_id: int | None
    inicio: datetime.date | None
    feitos: list[FeitoResposta]
    atribuicoes: list[AtribuicaoResposta]


@roteador.get("")
def ver(_: UsuarioAtual) -> EstadoResposta:
    e = campo.estado()
    return EstadoResposta(
        rodada_id=e.rodada_id,
        inicio=e.inicio,
        feitos=[
            FeitoResposta(
                territorio_id=f.territorio_id, data=f.data, dirigente_id=f.dirigente_id
            )
            for f in e.feitos
        ],
        atribuicoes=[
            AtribuicaoResposta(
                id=a.id,
                territorio_id=a.territorio_id,
                dirigente_id=a.dirigente_id,
                dia_da_semana=a.dia_da_semana,
                inicio=a.inicio,
            )
            for a in e.atribuicoes
        ],
    )


class PropostaResposta(BaseModel):
    territorio_id: int | None
    motivo: Literal["preferido", "qualquer", "todos_em_maos", "rodada_completa"]


@roteador.get("/proposta")
def proposta(
    _: UsuarioAtual, dia: Annotated[int, Query(ge=1, le=7)]
) -> PropostaResposta:
    territorio_id, motivo = campo.propor(dia)
    return PropostaResposta(
        territorio_id=territorio_id,
        motivo=motivo,
    )


class NovoFeito(BaseModel):
    territorio_id: int = Field(gt=0)
    data: Data
    dirigente_id: int = Field(gt=0)
    troca: Literal["outro_fica_com_o_meu", "eu_fico_com_o_meu"] | None = None


class Precisa(BaseModel):
    dirigente_id: int | None
    dia_da_semana: int


class FeitoRegistrado(BaseModel):
    rodada_encerrada: bool
    precisam_de_territorio: list[Precisa]


@roteador.post("/feitos", status_code=status.HTTP_201_CREATED)
def feito(dados: NovoFeito, _: ExigeAdministrador, __: ExigeCsrf) -> FeitoRegistrado:
    try:
        r = campo.registrar_feito(
            dados.territorio_id, dados.data, dados.dirigente_id, dados.troca
        )
    except TerritorioInvalido as erro:
        raise recusa("territorio_invalido") from erro
    except NaoEDirigente as erro:
        raise recusa("nao_e_dirigente") from erro
    except campo.JaFeito as erro:
        raise recusa("ja_feito", status.HTTP_409_CONFLICT) from erro
    except campo.TrocaPendente as erro:
        # A tela pergunta o que fazer e repete o pedido com a escolha.
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "codigo": "troca_pendente",
                "com_dirigente": erro.com_dirigente,
                "com_dia": erro.com_dia,
                "deixou": erro.deixou,
            },
            headers={"Cache-Control": "no-store"},
        ) from erro
    return FeitoRegistrado(
        rodada_encerrada=r.rodada_encerrada,
        precisam_de_territorio=[
            Precisa(dirigente_id=d, dia_da_semana=dia) for d, dia in r.precisam
        ],
    )


class NovaAtribuicao(BaseModel):
    # Vazio nos dias com dirigente fixo: o território é do dia.
    dirigente_id: int | None = Field(default=None, gt=0)
    dia_da_semana: Dia
    territorio_id: int = Field(gt=0)
    data: Data


class AtribuicaoFeita(BaseModel):
    avisos: list[str]


@roteador.post("/atribuicoes", status_code=status.HTTP_201_CREATED)
def atribuir(
    dados: NovaAtribuicao, _: ExigeAdministrador, __: ExigeCsrf
) -> AtribuicaoFeita:
    try:
        r = campo.atribuir(
            dados.dirigente_id, dados.dia_da_semana, dados.territorio_id, dados.data
        )
    except TerritorioInvalido as erro:
        raise recusa("territorio_invalido") from erro
    except NaoEDirigente as erro:
        raise recusa("nao_e_dirigente") from erro
    except campo.DirigenteObrigatorio as erro:
        raise recusa("dirigente_obrigatorio") from erro
    return AtribuicaoFeita(avisos=r.avisos)
