"""As rotas das semanas e do histórico de cada irmã.

- `GET /api/semanas`: as datas que já têm registro. É o que a tela usa para
  propor a próxima quarta-feira sem reunião registrada.
- `GET /api/semanas/{data}`: as partes registradas numa data. Uma data sem
  registro devolve a lista vazia, e não 404: "esta semana ainda não foi
  registrada" é o estado normal de toda semana futura, não um erro.
- `PUT /api/semanas/{data}`: grava a semana inteira, no lugar do que
  houvesse. Lista vazia apaga o registro daquela data.
- `GET /api/pessoas/{id}/historico`: o que a página da irmã (ou do
  irmão) mostra, calculado das designações.

As mesmas exigências das rotas de pessoas: ler com qualquer sessão,
gravar só como administrador e com CSRF, e nada vai para cache.
"""

import datetime
import logging
from typing import Literal

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, Field, field_validator, model_validator
from pydantic_core import PydanticCustomError

from . import designacoes
from .dependencias import ExigeAdministrador, ExigeCsrf, UsuarioAtual
from .respostas import recusa


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api", tags=["designações"], dependencies=[Depends(_sem_cache)]
)

# Uma reunião tem quatro ou cinco partes de estudantes. Vinte é folga de
# sobra e impede que alguém mande milhares de linhas numa requisição.
MAXIMO_DE_PARTES = 20

registro = logging.getLogger("mii.semanas")


class ParteDaSemana(BaseModel):
    tipo_de_parte_id: int = Field(gt=0)
    principal_id: int = Field(gt=0)
    # Vazio na parte de irmão, que é de uma pessoa só. Se o vazio combina
    # com quem está na parte, quem confere é `designacoes`, que conhece o
    # grupo de cada um.
    ajudante_id: int | None = Field(default=None, gt=0)
    # Opcionais, com falso por padrão: quem não manda a marca registra uma
    # parte comum, como sempre foi.
    principal_substituta: bool = False
    ajudante_substituta: bool = False

    @model_validator(mode="after")
    def _duas_pessoas(self) -> "ParteDaSemana":
        # Aqui o validador de modelo é o certo: o erro é da parte inteira,
        # e sai com o índice dela (`["body", "partes", 2]`).
        if self.principal_id == self.ajudante_id:
            raise PydanticCustomError(
                "ajudante_igual_a_principal", "a ajudante precisa ser outra pessoa"
            )
        # O banco também recusa (designacao_substituta_tem_ajudante), mas
        # com um erro que viraria 500. Aqui ele volta como 422, com motivo.
        if self.ajudante_id is None and self.ajudante_substituta:
            raise PydanticCustomError(
                "substituta_sem_ajudante", "não há ajudante para marcar"
            )
        return self


class Semana(BaseModel):
    partes: list[ParteDaSemana] = Field(max_length=MAXIMO_DE_PARTES)

    @field_validator("partes")
    @classmethod
    def _ninguem_em_duas_partes(
        cls, partes: list[ParteDaSemana]
    ) -> list[ParteDaSemana]:
        """Ninguém faz duas partes na mesma reunião, em papel nenhum.

        É a única regra que os requisitos marcam "sem exceção", e por
        isso ela é recusa aqui, e não aviso na tela. Ela mora na API, e não
        numa restrição do banco, pelo motivo explicado na migração: a
        regra cruza duas colunas, e a semana é sempre gravada inteira, por
        este único caminho.
        """
        vistas: set[int] = set()
        for parte in partes:
            for pessoa in (parte.principal_id, parte.ajudante_id):
                if pessoa is None:
                    continue
                if pessoa in vistas:
                    raise PydanticCustomError(
                        "pessoa_em_duas_partes",
                        "ninguém faz duas partes na mesma reunião",
                    )
                vistas.add(pessoa)
        return partes


class SemanaResposta(BaseModel):
    data: datetime.date
    partes: list[ParteDaSemana]


class ContagemResposta(BaseModel):
    tipo_de_parte_id: int
    quantidade: int


class UltimaParteResposta(BaseModel):
    data: datetime.date
    papel: Literal["principal", "ajudante"]
    # A parte que foi: a página do irmão diz "— Discurso".
    tipo_de_parte_id: int | None


class HistoricoResposta(BaseModel):
    contagem: list[ContagemResposta]
    ultima: UltimaParteResposta | None
    ajudantes: list[int]
    ultima_substituicao: UltimaParteResposta | None
    substituicoes_depois: int


def _semana(data: datetime.date, partes: list[designacoes.Parte]) -> SemanaResposta:
    return SemanaResposta(
        data=data,
        partes=[
            ParteDaSemana(
                tipo_de_parte_id=p.tipo_de_parte_id,
                principal_id=p.principal_id,
                ajudante_id=p.ajudante_id,
                principal_substituta=p.principal_substituta,
                ajudante_substituta=p.ajudante_substituta,
            )
            for p in partes
        ],
    )


class DatasRegistradas(BaseModel):
    datas: list[datetime.date]


@roteador.get("/semanas")
def datas_registradas(_: UsuarioAtual) -> DatasRegistradas:
    return DatasRegistradas(datas=designacoes.datas_registradas())


@roteador.get("/semanas/{data}")
def buscar_semana(data: datetime.date, _: UsuarioAtual) -> SemanaResposta:
    return _semana(data, designacoes.buscar_semana(data))


@roteador.put("/semanas/{data}")
def substituir_semana(
    data: datetime.date,
    semana: Semana,
    quem: ExigeAdministrador,
    __: ExigeCsrf,
) -> SemanaResposta:
    partes = [
        designacoes.Parte(
            tipo_de_parte_id=p.tipo_de_parte_id,
            principal_id=p.principal_id,
            ajudante_id=p.ajudante_id,
            principal_substituta=p.principal_substituta,
            ajudante_substituta=p.ajudante_substituta,
        )
        for p in semana.partes
    ]
    try:
        antes, gravadas = designacoes.substituir_semana(data, partes)
    except designacoes.PessoaInexistente as erro:
        raise recusa("pessoa_inexistente") from erro
    except designacoes.TipoInexistente as erro:
        raise recusa("tipo_de_parte_invalido") from erro
    except designacoes.ParteIncoerente as erro:
        raise recusa(erro.codigo) from erro

    # O rastro de quem mudou o quê. Gravar uma semana apaga a versão
    # anterior, e CSRF e papel respondem "quem pode fazer" -- não "o que
    # foi feito". Uma semana apagada por engano distorceria o rodízio em
    # silêncio; aqui, ao menos, fica escrito quando e por qual conta.
    #
    # Só ids e números, nunca nomes: o log não é lugar de dado pessoal.
    registro.info(
        "semana %s gravada pelo usuário %s: %s parte(s) antes, %s depois",
        data.isoformat(),
        quem.usuario_id,
        antes,
        len(gravadas),
    )
    return _semana(data, gravadas)


@roteador.get("/pessoas/{pessoa_id}/historico")
def historico(pessoa_id: int, _: UsuarioAtual) -> HistoricoResposta:
    resultado = designacoes.historico(pessoa_id)
    if resultado is None:
        raise recusa("pessoa_nao_encontrada", status.HTTP_404_NOT_FOUND)
    return HistoricoResposta(
        contagem=[
            ContagemResposta(tipo_de_parte_id=tipo, quantidade=n)
            for tipo, n in sorted(resultado.contagem.items())
        ],
        ultima=(
            None
            if resultado.ultima is None
            else UltimaParteResposta(
                data=resultado.ultima.data,
                papel=resultado.ultima.papel,
                tipo_de_parte_id=resultado.ultima.tipo_de_parte_id,
            )
        ),
        ajudantes=list(resultado.ajudantes),
        ultima_substituicao=(
            None
            if resultado.ultima_substituicao is None
            else UltimaParteResposta(
                data=resultado.ultima_substituicao.data,
                papel=resultado.ultima_substituicao.papel,
                tipo_de_parte_id=resultado.ultima_substituicao.tipo_de_parte_id,
            )
        ),
        substituicoes_depois=resultado.substituicoes_depois,
    )
