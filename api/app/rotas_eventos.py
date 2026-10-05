"""As rotas dos eventos da semana (reunião em outro dia, sem reunião, etiqueta).

- `GET /api/eventos?de=&ate=`: qualquer sessão.
- `PUT /api/eventos/{semana}`: administrador + CSRF; cria ou troca.
- `DELETE /api/eventos/{semana}`: administrador + CSRF; a semana volta ao normal.

`semana` é sempre a quarta-feira. "Sem reunião" numa semana que já tem
designações é recusado (409): limpar a semana antes é decisão do dono.
"""

import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query, Response, status
from pydantic import BaseModel, Field, model_validator
from pydantic_core import PydanticCustomError

from . import eventos
from .dependencias import ExigeAdministrador, ExigeCsrf, UsuarioAtual
from .respostas import recusa


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api", tags=["eventos"], dependencies=[Depends(_sem_cache)]
)

PRIMEIRA_DATA = datetime.date(2000, 1, 1)
ULTIMA_DATA = datetime.date(2100, 12, 31)
QUARTA = 2  # date.weekday(): segunda = 0

Data = Annotated[datetime.date, Field(ge=PRIMEIRA_DATA, le=ULTIMA_DATA)]


def _quarta(semana: datetime.date) -> datetime.date:
    if semana.weekday() != QUARTA:
        raise recusa("semana_nao_e_quarta")
    return semana


class DadosDoEvento(BaseModel):
    tipo: Literal["sem_reuniao", "muda_dia", "etiqueta"]
    dia: Data | None = None
    descricao: str | None = Field(default=None, max_length=120)

    @model_validator(mode="after")
    def _coerente(self) -> "DadosDoEvento":
        if self.descricao is not None:
            self.descricao = self.descricao.strip() or None
        if (self.tipo == "muda_dia") != (self.dia is not None):
            raise PydanticCustomError(
                "dia_so_quando_muda", "o dia só vale quando a reunião muda de dia"
            )
        if self.tipo == "etiqueta" and self.descricao is None:
            raise PydanticCustomError("descricao_obrigatoria", "escreva a etiqueta")
        return self


class EventoResposta(BaseModel):
    semana: datetime.date
    tipo: str
    dia: datetime.date | None
    descricao: str | None


def _resposta(e: eventos.Evento) -> EventoResposta:
    return EventoResposta(
        semana=e.semana, tipo=e.tipo, dia=e.dia, descricao=e.descricao
    )


@roteador.get("/eventos")
def listar(
    _: UsuarioAtual,
    de: Annotated[datetime.date, Query(ge=PRIMEIRA_DATA, le=ULTIMA_DATA)],
    ate: Annotated[datetime.date, Query(ge=PRIMEIRA_DATA, le=ULTIMA_DATA)],
) -> list[EventoResposta]:
    # Um intervalo enorme não vira varredura: o teto é de um ano e meio.
    if ate < de or (ate - de).days > 550:
        raise recusa("intervalo_invalido")
    return [_resposta(e) for e in eventos.listar(de, ate)]


@roteador.put("/eventos/{semana}")
def gravar(
    semana: Annotated[datetime.date, Path()],
    dados: DadosDoEvento,
    _: ExigeAdministrador,
    __: ExigeCsrf,
) -> EventoResposta:
    _quarta(semana)
    if dados.dia is not None and not (
        semana - datetime.timedelta(days=2)
        <= dados.dia
        <= semana + datetime.timedelta(days=4)
        and dados.dia != semana
    ):
        raise recusa("dia_fora_da_semana")
    try:
        gravado = eventos.gravar(semana, dados.tipo, dados.dia, dados.descricao)
    except eventos.SemanaComPartes as erro:
        raise recusa("semana_com_partes", status.HTTP_409_CONFLICT) from erro
    return _resposta(gravado)


@roteador.delete("/eventos/{semana}", status_code=status.HTTP_204_NO_CONTENT)
def apagar(
    semana: Annotated[datetime.date, Path()], _: ExigeAdministrador, __: ExigeCsrf
) -> None:
    _quarta(semana)
    if not eventos.apagar(semana):
        raise recusa("nao_encontrado", status.HTTP_404_NOT_FOUND)
