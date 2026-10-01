"""As rotas do Cadastro de partes.

As mesmas exigências das rotas de pessoas: ler pede sessão válida
(`UsuarioAtual`), de qualquer papel -- quem só consulta vê a página de
partes, em modo de leitura --; gravar pede administrador (`ExigeAdministrador`)
**e** o token de CSRF (`ExigeCsrf`).

Não há rota de apagar: parte se desativa, com `ativo: false` no `PUT`.
"""

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, Field, field_validator, model_validator
from pydantic_core import PydanticCustomError

from . import partes, pessoas
from .dependencias import ExigeAdministrador, ExigeCsrf, UsuarioAtual
from .respostas import recusa


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(prefix="/api", tags=["partes"], dependencies=[Depends(_sem_cache)])


class DadosDaParte(BaseModel):
    """O corpo do cadastro de uma parte.

    "Para quem" são duas marcas, e não um texto com três valores, como no
    banco: as duas desmarcadas é o estado que não pode existir, e o
    validador o recusa com um nome que a tela entende.
    """

    nome: str = Field(max_length=pessoas.TAMANHO_MAXIMO_DO_NOME)
    para_irmas: bool
    para_irmaos: bool

    @field_validator("nome")
    @classmethod
    def _nome_legivel(cls, nome: str) -> str:
        # A mesma regra do nome de pessoa: sem espaço nas pontas, sem
        # caractere invisível. Um nome de parte aparece no seletor de toda
        # semana, e um invisível nele seria um item que parece repetido.
        nome = pessoas.normalizar_nome(nome)
        problema = pessoas.problema_no_nome(nome)
        if problema == "nome_vazio":
            raise PydanticCustomError("nome_vazio", "informe o nome")
        if problema == "nome_caractere_invalido":
            raise PydanticCustomError(
                "nome_caractere_invalido", "o nome tem um caractere invisível"
            )
        return nome

    @model_validator(mode="after")
    def _para_alguem(self) -> "DadosDaParte":
        if not (self.para_irmas or self.para_irmaos):
            raise PydanticCustomError(
                "para_quem_obrigatorio", "escolha quem pode fazer esta parte"
            )
        return self


class AtualizacaoDaParte(DadosDaParte):
    """O corpo da edição: tudo do cadastro, mais se ela está ativa."""

    ativo: bool


class ParteResposta(BaseModel):
    """Uma parte, como a tela precisa.

    `fila` é a chave da fila dos irmãos: duas partes com a mesma fila andam
    juntas para irmão ("quem faz Discurso faz Explicando"). A tela a usa
    para montar uma caixa por fila no formulário do irmão, e para dizer, na
    lista, com quem uma parte anda junto.
    """

    id: int
    nome: str
    ativo: bool
    para_irmas: bool
    para_irmaos: bool
    fila: int
    primeira: bool


class MarcadasResposta(BaseModel):
    irmas: int
    irmaos: int


class ParteComMarcadas(ParteResposta):
    """Uma parte, com quantas pessoas ativas estão marcadas para ela.

    O número é do aviso de quem perde a parte ao mudar "para quem": "Hoje,
    14 irmãs estão marcadas para esta parte."
    """

    marcadas: MarcadasResposta


def _resposta(tipo: partes.TipoDeParte) -> ParteResposta:
    return ParteResposta(
        id=tipo.id,
        nome=tipo.nome,
        ativo=tipo.ativo,
        para_irmas=tipo.para_irmas,
        para_irmaos=tipo.para_irmaos,
        fila=tipo.fila,
        primeira=tipo.primeira,
    )


def _nome_repetido(erro: partes.NomeRepetido) -> Exception:
    return recusa(
        "nome_repetido_desativada" if erro.desativada else "nome_repetido",
        status.HTTP_409_CONFLICT,
    )


@roteador.get("/tipos-de-parte")
def listar(_: UsuarioAtual, todas: bool = False) -> list[ParteResposta]:
    """As partes, na ordem da lista. Com `todas`, também as desativadas.

    Sem `todas`, só as ativas, como sempre foi: é o que os formulários e
    Registrar semana pedem, e uma parte desativada não pode reaparecer
    neles por engano.
    """
    return [_resposta(t) for t in partes.listar(incluir_desativados=todas)]


@roteador.get("/tipos-de-parte/{tipo_id}")
def buscar(tipo_id: int, _: UsuarioAtual) -> ParteComMarcadas:
    tipo = partes.buscar(tipo_id)
    if tipo is None:
        raise recusa("parte_nao_encontrada", status.HTTP_404_NOT_FOUND)
    marcadas = partes.contar_marcadas(tipo_id)
    return ParteComMarcadas(
        **_resposta(tipo).model_dump(),
        marcadas=MarcadasResposta(irmas=marcadas.irmas, irmaos=marcadas.irmaos),
    )


@roteador.post("/tipos-de-parte", status_code=status.HTTP_201_CREATED)
def criar(dados: DadosDaParte, _: ExigeAdministrador, __: ExigeCsrf) -> ParteResposta:
    try:
        tipo = partes.criar(dados.nome, dados.para_irmas, dados.para_irmaos)
    except partes.NomeRepetido as erro:
        raise _nome_repetido(erro) from erro
    return _resposta(tipo)


@roteador.put("/tipos-de-parte/{tipo_id}")
def atualizar(
    tipo_id: int,
    dados: AtualizacaoDaParte,
    _: ExigeAdministrador,
    __: ExigeCsrf,
) -> ParteResposta:
    try:
        tipo = partes.atualizar(
            tipo_id, dados.nome, dados.para_irmas, dados.para_irmaos, dados.ativo
        )
    except partes.NomeRepetido as erro:
        raise _nome_repetido(erro) from erro
    except partes.PrimeiraFixa as erro:
        raise recusa("primeira_fixa", status.HTTP_409_CONFLICT) from erro
    if tipo is None:
        raise recusa("parte_nao_encontrada", status.HTTP_404_NOT_FOUND)
    return _resposta(tipo)
