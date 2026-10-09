"""As rotas do cadastro do território (Fase 6, parte 1).

- `/api/territorios`: listar, criar e editar. Não se apaga: sai de uso.
- `/api/dirigentes`: os irmãos ativos e a marca de dirigente.
- `/api/dias-do-campo`: o dirigente fixo e a preferência de cada dia de
  segunda a sexta.
- `/api/saidas-do-campo`: as saídas do campo, cada uma com o dia, a posição e os
  territórios que não pode ou que só pode usar.

Ler: qualquer sessão. Gravar: administrador e CSRF. Nada vai para cache.
"""

import re
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Response, status
from pydantic import BaseModel, Field, field_validator
from pydantic_core import PydanticCustomError

from . import territorios
from .dependencias import ExigeCsrf, ExigeEscritaDoTerritorio, LeituraDoCampo
from .respostas import recusa


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api", tags=["território"], dependencies=[Depends(_sem_cache)]
)

Id = Annotated[int, Path(gt=0)]


class DadosDoTerritorio(BaseModel):
    numero: int = Field(gt=0, le=9999)
    # `#rrggbb`, escolhido num seletor de cor; guardado em minúsculas.
    cor: str | None = Field(default=None, max_length=7)
    # 1 é a quadra A; 2, a A e a B; e assim até a Z.
    quadras: int = Field(default=1, ge=1, le=26)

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
    cor: str | None
    ativo: bool
    quadras: int


def _territorio(t: territorios.Territorio) -> TerritorioResposta:
    return TerritorioResposta(
        id=t.id, numero=t.numero, cor=t.cor, ativo=t.ativo, quadras=t.quadras
    )


@roteador.get("/territorios")
def listar(_: LeituraDoCampo) -> list[TerritorioResposta]:
    return [_territorio(t) for t in territorios.listar_territorios()]


@roteador.post("/territorios", status_code=status.HTTP_201_CREATED)
def criar(
    dados: DadosDoTerritorio, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> TerritorioResposta:
    try:
        return _territorio(
            territorios.criar_territorio(dados.numero, dados.cor, dados.quadras)
        )
    except territorios.NumeroRepetido as erro:
        raise recusa("numero_repetido", status.HTTP_409_CONFLICT) from erro


@roteador.put("/territorios/{territorio_id}")
def editar(
    territorio_id: Id,
    dados: TerritorioEditado,
    _: ExigeEscritaDoTerritorio,
    __: ExigeCsrf,
) -> TerritorioResposta:
    try:
        return _territorio(
            territorios.atualizar_territorio(
                territorio_id, dados.numero, dados.cor, dados.ativo, dados.quadras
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
    superintendente: bool = False


@roteador.get("/dirigentes")
def listar_dirigentes(_: LeituraDoCampo) -> list[DirigenteResposta]:
    return [
        DirigenteResposta(
            id=d.id,
            nome=d.nome,
            dirigente=d.dirigente,
            superintendente=d.superintendente,
        )
        for d in territorios.listar_irmaos()
    ]


class DiaResposta(BaseModel):
    dia_da_semana: int
    ativo: bool
    dirigentes: list[int]
    preferencias: list[int]
    hora_da_enquete: int
    # O fixo que vai ao relatório quando há mais de um.
    relatorio: int | None


class DadosDoDia(BaseModel):
    ativo: bool = True
    # A hora, em São Paulo, em que o Mii pergunta ao dirigente como foi o campo.
    hora_da_enquete: int = Field(
        default=territorios.HORA_PADRAO_DA_ENQUETE, ge=0, le=23
    )
    dirigentes: list[int] = Field(default_factory=list, max_length=10)
    relatorio: int | None = None
    preferencias: list[int] = Field(default_factory=list, max_length=100)


@roteador.get("/dias-do-campo")
def listar_dias(_: LeituraDoCampo) -> list[DiaResposta]:
    return [
        DiaResposta(
            dia_da_semana=d.dia_da_semana,
            ativo=d.ativo,
            dirigentes=d.dirigentes,
            preferencias=d.preferencias,
            hora_da_enquete=d.hora_da_enquete,
            relatorio=d.relatorio,
        )
        for d in territorios.listar_dias()
    ]


@roteador.put("/dias-do-campo/{dia}")
def gravar_dia(
    dia: Id, dados: DadosDoDia, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> DiaResposta:
    if dia not in territorios.DIAS_DO_CAMPO:
        raise recusa("dia_invalido")
    try:
        d = territorios.gravar_dia(
            dia,
            dados.ativo,
            dados.dirigentes,
            dados.preferencias,
            dados.hora_da_enquete,
            dados.relatorio,
        )
    except territorios.NaoEDirigente as erro:
        raise recusa("nao_e_dirigente") from erro
    except territorios.TerritorioInvalido as erro:
        raise recusa("territorio_invalido") from erro
    return DiaResposta(
        dia_da_semana=d.dia_da_semana,
        ativo=d.ativo,
        dirigentes=d.dirigentes,
        preferencias=d.preferencias,
        hora_da_enquete=d.hora_da_enquete,
        relatorio=d.relatorio,
    )


class DadosDaSaida(BaseModel):
    dia_da_semana: int = Field(ge=1, le=7)
    # Saídas no mesmo dia e posição são variantes: o dono escolhe uma por semana.
    posicao: int = Field(default=1, ge=1, le=9)
    nome: str = Field(min_length=1, max_length=40)
    # `todos_menos`: todos, menos os da lista. `somente`: só os da lista.
    modo: Literal["todos_menos", "somente"]
    territorios: list[int] = Field(default_factory=list, max_length=500)
    # Escolhida no Calendário, é a única saída do dia: as outras posições ficam
    # sem saída.
    unica_do_dia: bool = False

    @field_validator("nome")
    @classmethod
    def _nome_aparado(cls, valor: str) -> str:
        valor = valor.strip()
        if not valor:
            raise PydanticCustomError("nome_vazio", "diga o nome da saída")
        return valor


class SaidaEditada(DadosDaSaida):
    ativa: bool = True


class SaidaResposta(BaseModel):
    id: int
    dia_da_semana: int
    posicao: int
    nome: str
    modo: str
    ativa: bool
    territorios: list[int]
    unica_do_dia: bool


def _saida(s: territorios.Saida) -> SaidaResposta:
    return SaidaResposta(
        id=s.id,
        dia_da_semana=s.dia_da_semana,
        posicao=s.posicao,
        nome=s.nome,
        modo=s.modo,
        ativa=s.ativa,
        territorios=s.territorios,
        unica_do_dia=s.unica_do_dia,
    )


@roteador.get("/saidas-do-campo")
def listar_saidas(_: LeituraDoCampo) -> list[SaidaResposta]:
    return [_saida(s) for s in territorios.listar_saidas()]


@roteador.post("/saidas-do-campo", status_code=status.HTTP_201_CREATED)
def criar_saida(
    dados: DadosDaSaida, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> SaidaResposta:
    try:
        return _saida(
            territorios.criar_saida(
                dados.dia_da_semana,
                dados.posicao,
                dados.nome,
                dados.modo,
                dados.territorios,
                dados.unica_do_dia,
            )
        )
    except territorios.SaidaRepetida as erro:
        raise recusa("saida_repetida", status.HTTP_409_CONFLICT) from erro
    except territorios.TerritorioInvalido as erro:
        raise recusa("territorio_invalido") from erro


@roteador.put("/saidas-do-campo/{saida_id}")
def editar_saida(
    saida_id: Id, dados: SaidaEditada, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> SaidaResposta:
    try:
        return _saida(
            territorios.atualizar_saida(
                saida_id,
                dados.dia_da_semana,
                dados.posicao,
                dados.nome,
                dados.modo,
                dados.ativa,
                dados.territorios,
                dados.unica_do_dia,
            )
        )
    except territorios.SaidaRepetida as erro:
        raise recusa("saida_repetida", status.HTTP_409_CONFLICT) from erro
    except territorios.TerritorioInvalido as erro:
        raise recusa("territorio_invalido") from erro
    except territorios.NaoEncontrado as erro:
        raise recusa("nao_encontrado", status.HTTP_404_NOT_FOUND) from erro
