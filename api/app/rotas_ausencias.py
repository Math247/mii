"""As rotas das ausências de cada pessoa.

- `GET /api/pessoas/{id}/ausencias`: as ausências dela, da mais antiga
  para a mais nova.
- `POST /api/pessoas/{id}/ausencias`: acrescenta uma, de uma data a outra.
- `DELETE /api/pessoas/{id}/ausencias/{ausencia_id}`: tira uma.
- `GET /api/ausentes?em=<data>`: quem está ausente na data, com o último
  dia do período. É a etiqueta "Ausente até" da lista de irmãos, que não
  tem fila de onde tirá-la.

As mesmas exigências das outras rotas do cadastro: ler com qualquer
sessão, gravar só como administrador e com CSRF, e nada vai para cache.
Apagar uma ausência, ao contrário de apagar uma pessoa, é permitido: ela
não é histórico de nada, é um aviso sobre o futuro, e corrigir um aviso
errado é tirá-lo.
"""

import datetime
import logging
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Response, status
from pydantic import BaseModel, Field, model_validator
from pydantic_core import PydanticCustomError

from . import ausencias
from .dependencias import ExigeAdministrador, ExigeCsrf, UsuarioAtual
from .respostas import recusa


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api", tags=["ausências"], dependencies=[Depends(_sem_cache)]
)

registro = logging.getLogger("mii.ausencias")

# Ids positivos: um id zero ou negativo nunca existe, e recusá-lo na entrada
# poupa a consulta.
Id = Annotated[int, Path(gt=0)]


# Um intervalo de datas plausível. Não é regra de negócio: é o que recusa
# um ano digitado errado (9999 no lugar de 2026) na entrada, com mensagem,
# em vez de guardá-lo para sempre como uma ausência sem fim.
PRIMEIRA_DATA = datetime.date(2000, 1, 1)
ULTIMA_DATA = datetime.date(2100, 12, 31)


class NovaAusencia(BaseModel):
    inicio: datetime.date = Field(ge=PRIMEIRA_DATA, le=ULTIMA_DATA)
    fim: datetime.date = Field(ge=PRIMEIRA_DATA, le=ULTIMA_DATA)

    @model_validator(mode="after")
    def _fim_depois_do_inicio(self) -> "NovaAusencia":
        # O erro é da ausência inteira, e não de um campo: nenhuma das duas
        # datas está errada sozinha.
        if self.fim < self.inicio:
            raise PydanticCustomError(
                "fim_antes_do_inicio", "a data final vem antes da inicial"
            )
        return self


class AusenciaResposta(BaseModel):
    id: int
    inicio: datetime.date
    fim: datetime.date


def _resposta(ausencia: ausencias.Ausencia) -> AusenciaResposta:
    return AusenciaResposta(id=ausencia.id, inicio=ausencia.inicio, fim=ausencia.fim)


class AusenteResposta(BaseModel):
    pessoa_id: int
    ate: datetime.date


@roteador.get("/ausentes")
def ausentes(
    _: UsuarioAtual,
    # A data vem da tela, e não do relógio do servidor, pelo mesmo motivo
    # da fila: o container roda em UTC.
    em: Annotated[datetime.date, Query(ge=PRIMEIRA_DATA, le=ULTIMA_DATA)],
) -> list[AusenteResposta]:
    return [
        AusenteResposta(pessoa_id=pessoa_id, ate=ate)
        for pessoa_id, ate in sorted(ausencias.ausentes_na_data(em).items())
    ]


@roteador.get("/pessoas/{pessoa_id}/ausencias")
def listar(pessoa_id: Id, _: UsuarioAtual) -> list[AusenciaResposta]:
    lista = ausencias.listar(pessoa_id)
    if lista is None:
        raise recusa("pessoa_nao_encontrada", status.HTTP_404_NOT_FOUND)
    return [_resposta(a) for a in lista]


@roteador.post("/pessoas/{pessoa_id}/ausencias", status_code=status.HTTP_201_CREATED)
def criar(
    pessoa_id: Id, dados: NovaAusencia, quem: ExigeAdministrador, __: ExigeCsrf
) -> AusenciaResposta:
    try:
        ausencia = ausencias.criar(pessoa_id, dados.inicio, dados.fim)
    except ausencias.PessoaInexistente as erro:
        raise recusa("pessoa_nao_encontrada", status.HTTP_404_NOT_FOUND) from erro
    # Só ids: o log não é lugar de dado pessoal, e o período de uma ausência
    # já diz algo sobre a vida de alguém.
    registro.info(
        "ausência %s criada para a pessoa %s pelo usuário %s",
        ausencia.id,
        pessoa_id,
        quem.usuario_id,
    )
    return _resposta(ausencia)


@roteador.delete(
    "/pessoas/{pessoa_id}/ausencias/{ausencia_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def apagar(
    pessoa_id: Id, ausencia_id: Id, quem: ExigeAdministrador, __: ExigeCsrf
) -> None:
    if not ausencias.apagar(pessoa_id, ausencia_id):
        raise recusa("ausencia_nao_encontrada", status.HTTP_404_NOT_FOUND)
    registro.info(
        "ausência %s da pessoa %s apagada pelo usuário %s",
        ausencia_id,
        pessoa_id,
        quem.usuario_id,
    )
