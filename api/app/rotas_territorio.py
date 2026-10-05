"""As rotas do cadastro do território (Fase 6, parte 1).

- `/api/territorios`: listar, criar e editar. Não se apaga: sai de uso.
- `/api/dirigentes`: os irmãos ativos e a marca de dirigente.
- `/api/dias-do-campo`: o dirigente fixo e a preferência de cada dia de
  segunda a sexta.

Ler: qualquer sessão. Gravar: administrador e CSRF. Nada vai para cache.
"""

import re
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Response, status
from pydantic import BaseModel, Field, field_validator
from pydantic_core import PydanticCustomError

from . import territorios
from .dependencias import ExigeAdministrador, ExigeCsrf, UsuarioAtual
from .respostas import recusa


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api", tags=["território"], dependencies=[Depends(_sem_cache)]
)

Id = Annotated[int, Path(gt=0)]


class DadosDoTerritorio(BaseModel):
    numero: int = Field(gt=0, le=9999)
    nome: str | None = Field(default=None, max_length=60)
    # `#rrggbb`, escolhido num seletor de cor; guardado em minúsculas.
    cor: str | None = Field(default=None, max_length=7)

    @field_validator("nome")
    @classmethod
    def _vazio_vira_nulo(cls, valor: str | None) -> str | None:
        return (valor or "").strip() or None

    @field_validator("cor")
    @classmethod
    def _cor_hexadecimal(cls, valor: str | None) -> str | None:
        if valor is None or valor == "":
            return None
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", valor):
            raise PydanticCustomError("cor_invalida", "use o formato #rrggbb")
        return valor.lower()


class TerritorioEditado(DadosDoTerritorio):
    ativo: bool = True


class TerritorioResposta(BaseModel):
    id: int
    numero: int
    nome: str | None
    cor: str | None
    ativo: bool


def _territorio(t: territorios.Territorio) -> TerritorioResposta:
    return TerritorioResposta(
        id=t.id, numero=t.numero, nome=t.nome, cor=t.cor, ativo=t.ativo
    )


@roteador.get("/territorios")
def listar(_: UsuarioAtual) -> list[TerritorioResposta]:
    return [_territorio(t) for t in territorios.listar_territorios()]


@roteador.post("/territorios", status_code=status.HTTP_201_CREATED)
def criar(
    dados: DadosDoTerritorio, _: ExigeAdministrador, __: ExigeCsrf
) -> TerritorioResposta:
    try:
        return _territorio(
            territorios.criar_territorio(dados.numero, dados.nome, dados.cor)
        )
    except territorios.NumeroRepetido as erro:
        raise recusa("numero_repetido", status.HTTP_409_CONFLICT) from erro


@roteador.put("/territorios/{territorio_id}")
def editar(
    territorio_id: Id, dados: TerritorioEditado, _: ExigeAdministrador, __: ExigeCsrf
) -> TerritorioResposta:
    try:
        return _territorio(
            territorios.atualizar_territorio(
                territorio_id, dados.numero, dados.nome, dados.cor, dados.ativo
            )
        )
    except territorios.NumeroRepetido as erro:
        raise recusa("numero_repetido", status.HTTP_409_CONFLICT) from erro
    except territorios.NaoEncontrado as erro:
        raise recusa("nao_encontrado", status.HTTP_404_NOT_FOUND) from erro


class DirigenteResposta(BaseModel):
    id: int
    nome: str
    dirigente: bool


@roteador.get("/dirigentes")
def listar_dirigentes(_: UsuarioAtual) -> list[DirigenteResposta]:
    return [
        DirigenteResposta(id=d.id, nome=d.nome, dirigente=d.dirigente)
        for d in territorios.listar_irmaos()
    ]


class DiaResposta(BaseModel):
    dia_da_semana: int
    ativo: bool
    dirigente_id: int | None
    preferencias: list[int]


class DadosDoDia(BaseModel):
    ativo: bool = True
    dirigente_id: int | None = None
    preferencias: list[int] = Field(default_factory=list, max_length=100)


@roteador.get("/dias-do-campo")
def listar_dias(_: UsuarioAtual) -> list[DiaResposta]:
    return [
        DiaResposta(
            dia_da_semana=d.dia_da_semana,
            ativo=d.ativo,
            dirigente_id=d.dirigente_id,
            preferencias=d.preferencias,
        )
        for d in territorios.listar_dias()
    ]


@roteador.put("/dias-do-campo/{dia}")
def gravar_dia(
    dia: Id, dados: DadosDoDia, _: ExigeAdministrador, __: ExigeCsrf
) -> DiaResposta:
    if dia not in territorios.DIAS_DO_CAMPO:
        raise recusa("dia_invalido")
    try:
        d = territorios.gravar_dia(
            dia, dados.ativo, dados.dirigente_id, dados.preferencias
        )
    except territorios.NaoEncontrado as erro:
        raise recusa("dirigente_nao_encontrado") from erro
    except territorios.NaoEDirigente as erro:
        raise recusa("nao_e_dirigente") from erro
    except territorios.TerritorioInvalido as erro:
        raise recusa("territorio_invalido") from erro
    return DiaResposta(
        dia_da_semana=d.dia_da_semana,
        ativo=d.ativo,
        dirigente_id=d.dirigente_id,
        preferencias=d.preferencias,
    )
