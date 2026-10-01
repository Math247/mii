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

- `POST /api/sugestao`: as duplas sugeridas para as partes vazias da
  semana, com as etiquetas do que foi afrouxado. Não grava nada: a
  semana só é gravada pelo `PUT /api/semanas/{data}`, quando o dono
  salva. É POST porque o pedido leva as partes da tela, e exige o mesmo
  que uma escrita -- administrador e CSRF -- porque sugerir é trabalho
  de quem monta a escala.

A fila é calculada a cada pedido, do histórico inteiro, e nunca guardada.
Ela só devolve ids: os nomes a tela já tem, da lista de pessoas.

A sugestão de duplas já existe em `rodizio.py`, mas ainda não tem rota:
ela nasce junto com a tela que a usa, "Montar a semana".
"""

import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, Field, model_validator
from pydantic_core import PydanticCustomError

from . import partes, rodizio
from .dependencias import ExigeAdministrador, ExigeCsrf, UsuarioAtual
from .respostas import recusa
from .rotas_designacoes import MAXIMO_DE_PARTES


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
    # O último dia da ausência de quem está ausente na data `em`. A fila
    # não muda de ordem por isso: quem volta de uma ausência já está no
    # topo, porque não fez parte no período.
    ausente_ate: datetime.date | None


class ParFeito(BaseModel):
    principal_id: int
    ajudante_id: int


# `date` como tipo faz o FastAPI validar a data: "2026-02-30" ou texto
# qualquer voltam 422 antes de chegar à consulta.
Sem = Annotated[
    datetime.date | None,
    Query(description="Data da semana em edição, deixada de fora da conta."),
]

# A data em que se pergunta quem está ausente. Vem da tela, e não do
# relógio do servidor: o container roda em UTC, e às nove da noite em São
# Paulo já é o dia seguinte lá. A tela sabe a data de quem está usando.
Em = Annotated[
    datetime.date | None,
    Query(description="Data de referência das ausências (sem ela, ninguém é ausente)."),
]


@roteador.get("/fila")
def fila(_: UsuarioAtual, sem: Sem = None, em: Em = None) -> list[PosicaoNaFila]:
    atual = rodizio.carregar(sem, ausentes_em=em)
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
                ausente_ate=atual.ausente_ate(pessoa.id),
            )
        )
    return resposta


@roteador.get("/pares")
def pares(_: UsuarioAtual, sem: Sem = None) -> list[ParFeito]:
    return [
        ParFeito(principal_id=p, ajudante_id=a)
        for p, a in rodizio.carregar(sem).pares()
    ]


# Quantas duplas recusadas, somadas todas as partes, um pedido pode levar.
# A conta é a do teto de corpo do `main.py` (4 KB): o maior pedido
# possível, com 20 partes e 30 recusas, fica abaixo dele -- e há um teste
# que monta esse pedido e mede. Com mais recusas do que isso, a tela
# guarda só as mais recentes; a mais antiga pode voltar a ser sugerida,
# o que é aceitável depois de trinta "Outra sugestão".
MAXIMO_DE_RECUSAS = 30


class ParteParaSugerir(BaseModel):
    # Só a parte a completar precisa do tipo, porque ele restringe a
    # principal. A parte completa volta como está, e o dono pode não ter
    # escolhido o tipo dela ainda -- Salvar é que vai pedir.
    tipo_de_parte_id: int | None = Field(default=None, gt=0)
    principal_id: int | None = Field(default=None, gt=0)
    ajudante_id: int | None = Field(default=None, gt=0)
    evitar: list[ParFeito] = Field(default_factory=list)

    @model_validator(mode="after")
    def _duas_pessoas(self) -> "ParteParaSugerir":
        if self.principal_id is not None and self.principal_id == self.ajudante_id:
            raise PydanticCustomError(
                "ajudante_igual_a_principal", "a ajudante precisa ser outra pessoa"
            )
        completa = self.principal_id is not None and self.ajudante_id is not None
        if not completa and self.tipo_de_parte_id is None:
            raise PydanticCustomError(
                "tipo_obrigatorio", "a parte a completar precisa do tipo"
            )
        return self


class PedidoDeSugestao(BaseModel):
    # A data não muda a conta das regras -- o histórico inteiro vale, e o
    # dono decidiu assim --, mas é ela que sai da conta como `sem`: a
    # semana em edição vai ser substituída ao salvar.
    data: datetime.date
    partes: list[ParteParaSugerir] = Field(min_length=1, max_length=MAXIMO_DE_PARTES)
    # Quem está em partes que ficam fora do pedido. "Outra sugestão" pede
    # uma parte só, mas as irmãs das outras continuam ocupadas -- mesmo as
    # de uma parte pela metade, que nem tipo tem ainda.
    ocupadas: list[int] = Field(default_factory=list, max_length=2 * MAXIMO_DE_PARTES)

    @model_validator(mode="after")
    def _recusas_com_teto(self) -> "PedidoDeSugestao":
        if sum(len(p.evitar) for p in self.partes) > MAXIMO_DE_RECUSAS:
            raise PydanticCustomError("recusas_demais", "recusas demais no pedido")
        return self


class DuplaSugerida(BaseModel):
    principal_id: int
    ajudante_id: int
    etiquetas: list[rodizio.Etiqueta]


class SemanaSugerida(BaseModel):
    # `None` na posição de uma parte para a qual não sobrou dupla: o
    # sistema não inventa.
    partes: list[DuplaSugerida | None]


@roteador.post("/sugestao")
def sugestao(
    pedido: PedidoDeSugestao, _: ExigeAdministrador, __: ExigeCsrf
) -> SemanaSugerida:
    # O que é barato vem primeiro: um tipo desconhecido é recusado antes
    # de o histórico inteiro ser lido.
    # Só as partes de irmãs: a sugestão é de duplas. As partes de irmão a
    # tela nem manda, porque o Mii ainda não sugere irmãos (Parte 22).
    tipos = {t.id for t in partes.listar() if t.para_irmas}
    if any(
        p.tipo_de_parte_id is not None and p.tipo_de_parte_id not in tipos
        for p in pedido.partes
    ):
        raise recusa("tipo_nao_encontrado")

    # Quem está ausente na data da reunião não é sugerida.
    atual = rodizio.carregar(pedido.data, ausentes_em=pedido.data)
    ids = set(pedido.ocupadas) | {
        i
        for p in pedido.partes
        for i in (p.principal_id, p.ajudante_id)
        if i is not None
    }
    if not all(atual.conhece(i) for i in ids):
        raise recusa("pessoa_nao_encontrada")

    sugeridas = atual.sugerir_semana(
        [
            rodizio.PedidoDeParte(
                tipo_de_parte_id=p.tipo_de_parte_id,
                principal=p.principal_id,
                ajudante=p.ajudante_id,
                evitar=tuple((e.principal_id, e.ajudante_id) for e in p.evitar),
            )
            for p in pedido.partes
        ],
        pedido.ocupadas,
    )
    return SemanaSugerida(
        partes=[
            None
            if s is None
            else DuplaSugerida(
                principal_id=s.principal_id,
                ajudante_id=s.ajudante_id,
                etiquetas=list(s.etiquetas),
            )
            for s in sugeridas
        ]
    )
