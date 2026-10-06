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
from pydantic import BaseModel, Field, model_validator
from pydantic_core import PydanticCustomError

from . import campanha, campo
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
    # Vazio: o território é do dia, de quem dirigir nele.
    dirigente_id: int | None
    dia_da_semana: int
    inicio: datetime.date
    # Veio da rodada que está concluindo: o "terminou" conta nela.
    da_rodada_anterior: bool


class ConcluindoResposta(BaseModel):
    """A rodada anterior, que só espera os últimos territórios serem feitos."""

    rodada_id: int
    inicio: datetime.date
    feitos: int
    faltam: list[int]


class CampanhaResposta(BaseModel):
    nome: str | None
    inicio: datetime.date
    fim_previsto: datetime.date
    # A rodada comum que ficou em pausa (e quantos territórios já tinha).
    pausada_desde: datetime.date | None
    pausada_feitos: int | None


class EstadoResposta(BaseModel):
    campanha: CampanhaResposta | None
    rodada_id: int | None
    inicio: datetime.date | None
    feitos: list[FeitoResposta]
    # Tudo o que está em mãos: da rodada ativa e da que está concluindo.
    atribuicoes: list[AtribuicaoResposta]
    concluindo: ConcluindoResposta | None


@roteador.get("")
def ver(_: UsuarioAtual) -> EstadoResposta:
    e = campo.estado()
    c = campanha.atual()
    return EstadoResposta(
        campanha=None
        if c is None
        else CampanhaResposta(
            nome=c.nome,
            inicio=c.inicio,
            fim_previsto=c.fim_previsto,
            pausada_desde=c.pausada_desde,
            pausada_feitos=c.pausada_feitos,
        ),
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
                da_rodada_anterior=a.rodada_id != e.rodada_id,
            )
            for a in e.atribuicoes
        ],
        concluindo=None
        if e.concluindo is None
        else ConcluindoResposta(
            rodada_id=e.concluindo.rodada_id,
            inicio=e.concluindo.inicio,
            feitos=e.concluindo.feitos,
            faltam=e.concluindo.faltam,
        ),
    )


class PropostaResposta(BaseModel):
    territorio_id: int | None
    motivo: Literal[
        "preferido", "qualquer", "proxima_rodada", "todos_em_maos", "rodada_completa"
    ]


@roteador.get("/proposta")
def proposta(
    _: UsuarioAtual, dia: Annotated[int, Query(ge=1, le=7)]
) -> PropostaResposta:
    territorio_id, motivo = campo.propor(dia)
    return PropostaResposta(
        territorio_id=territorio_id,
        motivo=motivo,
    )


class PropostaDoDia(BaseModel):
    dia_da_semana: int
    territorio_id: int | None
    motivo: Literal[
        "preferido", "qualquer", "proxima_rodada", "todos_em_maos", "rodada_completa"
    ]


class PropostasResposta(BaseModel):
    propostas: list[PropostaDoDia]


@roteador.get("/propostas")
def propostas(
    _: UsuarioAtual,
    dias: Annotated[list[Dia], Query(min_length=1, max_length=7)],
    reservados: Annotated[
        list[Annotated[int, Field(gt=0)]] | None, Query(max_length=7)
    ] = None,
    excluidos: Annotated[
        list[Annotated[int, Field(gt=0)]] | None, Query(max_length=7)
    ] = None,
) -> PropostasResposta:
    """Um território para cada dia vazio pedido, sem repetir (o Preencher).

    `dias` repete o parâmetro (`?dias=6&dias=7`). O que o dono já escolheu e não
    salvou vai em `reservados` (vai gastar um livre); o que não se quer propor
    agora, como o território que um dia acabou de entregar, vai em `excluidos`
    (continua livre, e por isso não libera a rodada seguinte). Os dias que já
    têm território em mãos **não aparecem** na resposta: o território fica com o
    dia até terminar.
    """
    return PropostasResposta(
        propostas=[
            PropostaDoDia(dia_da_semana=dia, territorio_id=territorio_id, motivo=motivo)
            for dia, territorio_id, motivo in campo.propor_varios(
                dias, reservados or (), excluidos or ()
            )
        ]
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
    # A rodada ativa fechou: a próxima começa no próximo registro.
    rodada_encerrada: bool
    # A que estava concluindo fechou; a ativa segue.
    rodada_anterior_encerrada: bool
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
        rodada_anterior_encerrada=r.anterior_encerrada,
        precisam_de_territorio=[
            Precisa(dirigente_id=d, dia_da_semana=dia) for d, dia in r.precisam
        ],
    )


class NovaAtribuicao(BaseModel):
    # Sem dirigente: o território é sempre do dia (de quem dirigir nele).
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
        r = campo.atribuir(dados.dia_da_semana, dados.territorio_id, dados.data)
    except TerritorioInvalido as erro:
        raise recusa("territorio_invalido") from erro
    return AtribuicaoFeita(avisos=r.avisos)


# ---------------------------------------------------------------------
# Campanha
# ---------------------------------------------------------------------

roteador_da_campanha = APIRouter(
    prefix="/api/campanha", tags=["campo"], dependencies=[Depends(_sem_cache)]
)


class NovaCampanha(BaseModel):
    inicio: Data
    fim_previsto: Data
    nome: str | None = Field(default=None, max_length=80)

    @model_validator(mode="after")
    def _fim_depois_do_inicio(self) -> "NovaCampanha":
        if self.fim_previsto <= self.inicio:
            raise PydanticCustomError(
                "fim_antes_do_inicio", "o fim precisa ser depois do início"
            )
        # Um ou dois meses; folga até 4 para erro de digitação não virar ano.
        if (self.fim_previsto - self.inicio).days > 125:
            raise PydanticCustomError(
                "campanha_longa_demais", "uma campanha dura um ou dois meses"
            )
        self.nome = (self.nome or "").strip() or None
        return self


@roteador_da_campanha.post("", status_code=status.HTTP_201_CREATED)
def iniciar_campanha(dados: NovaCampanha, _: ExigeAdministrador, __: ExigeCsrf) -> None:
    try:
        campanha.iniciar(dados.inicio, dados.fim_previsto, dados.nome)
    except campanha.CampanhaEmAndamento as erro:
        raise recusa("campanha_em_andamento", status.HTTP_409_CONFLICT) from erro


class EncerramentoDaCampanha(BaseModel):
    data: Data


@roteador_da_campanha.post("/encerrar", status_code=status.HTTP_204_NO_CONTENT)
def encerrar_campanha(
    dados: EncerramentoDaCampanha, _: ExigeAdministrador, __: ExigeCsrf
) -> None:
    try:
        campanha.encerrar(dados.data)
    except campanha.SemCampanha as erro:
        raise recusa("sem_campanha", status.HTTP_409_CONFLICT) from erro
