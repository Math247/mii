"""As rotas das pessoas da escala e dos tipos de parte.

São as primeiras rotas desde o login que **gravam dados vindos de fora**,
e cada uma declara na assinatura o que exige:

- ler: sessão válida (`UsuarioAtual`) -- qualquer papel;
- gravar: papel de administrador (`ExigeAdministrador`) **e** token de
  CSRF (`ExigeCsrf`).

Não existe rota de apagar. Pessoa se desativa, com `ativa: false` no
`PUT`; o histórico que vai apontar para ela não pode ficar órfão.

As respostas levam `Cache-Control: no-store`, porque carregam nomes de
pessoas -- dado de terceiro. Sem isso, um proxy ou o cache do navegador
num computador compartilhado poderia guardar a lista.
"""

import unicodedata
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field, ValidationInfo, field_validator
from pydantic_core import PydanticCustomError

from . import pessoas
from .dependencias import ExigeAdministrador, ExigeCsrf, UsuarioAtual


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


# No roteador, e não em cada rota: uma rota nova que esquecesse a
# declaração iria para o cache sem ninguém notar. Ela só vale para as
# respostas de sucesso -- num `raise`, o FastAPI monta uma resposta nova --,
# e por isso cada HTTPException daqui também leva o `no-store`.
roteador = APIRouter(
    prefix="/api", tags=["pessoas"], dependencies=[Depends(_sem_cache)]
)

TAMANHO_MAXIMO_DO_NOME = 100

# Um teto para a lista de partes. Hoje são quatro tipos; vinte deixa
# folga para os que vierem, e impede que alguém mande dez mil ids para o
# banco conferir.
MAXIMO_DE_PARTES = 20


class DadosDaPessoa(BaseModel):
    """O corpo do cadastro.

    As regras moram aqui, e não no front, porque o front é só um dos
    jeitos de chamar esta API.

    O `tipo` de cada erro (`partes_obrigatorias`, `nome_vazio`...) é o
    que chega ao front, junto com o campo: o tratador de validação do
    `main.py` devolve os dois e descarta a mensagem e o valor enviado.
    """

    nome: str = Field(max_length=TAMANHO_MAXIMO_DO_NOME)

    # Declarado antes de `partes` de propósito: o validador de `partes`
    # lê este campo, e o Pydantic valida na ordem da declaração.
    so_ajudante: bool = False

    # `validate_default`: sem ele, um corpo sem `partes` usaria a lista
    # vazia sem passar pelo validador -- e "não é só ajudante e não tem
    # parte nenhuma" passaria calado.
    partes: list[Annotated[int, Field(gt=0)]] = Field(
        default_factory=list, max_length=MAXIMO_DE_PARTES, validate_default=True
    )

    @field_validator("nome")
    @classmethod
    def _nome_legivel(cls, nome: str) -> str:
        # " Irmã Alfa" e "Irmã Alfa" seriam duas grafias da mesma pessoa,
        # e a de espaço seria invisível na tela.
        nome = nome.strip()
        if not nome:
            raise PydanticCustomError("nome_vazio", "informe o nome")

        # Caracteres das categorias "C" do Unicode -- controle, formatação,
        # não atribuídos -- ninguém digita, e eles fazem estrago:
        #
        # - o NUL (U+0000) o PostgreSQL recusa em `text`, e a rota
        #   responderia 500 em vez de dizer que a entrada é inválida;
        # - o espaço de largura zero (U+200B) passa pelo `strip()` e pelo
        #   CHECK do banco, e grava um nome que aparece vazio;
        # - a inversão bidirecional (U+202E) faz o nome se exibir de trás
        #   para frente, e se passar por outro.
        if any(unicodedata.category(c).startswith("C") for c in nome):
            raise PydanticCustomError(
                "nome_caractere_invalido", "o nome tem um caractere invisível"
            )
        return nome

    @field_validator("partes")
    @classmethod
    def _partes_combinam_com_o_papel(
        cls, partes: list[int], info: ValidationInfo
    ) -> list[int]:
        """As duas regras entre `so_ajudante` e `partes`.

        - quem **não** é só ajudante precisa de ao menos uma parte --
          senão seria uma principal que não pode conduzir parte nenhuma;
        - quem **é** só ajudante não tem partes, porque a lista diz o que
          ela pode conduzir, e ela não conduz.

        É validador do campo `partes`, e não do modelo inteiro, para o
        erro sair com `campo: ["body", "partes"]`: é onde o front precisa
        pendurar a mensagem. Se o próprio `so_ajudante` for inválido, ele
        não estará em `info.data`, e o erro dele é o que vale.
        """
        if "so_ajudante" not in info.data:
            return partes
        so_ajudante = info.data["so_ajudante"]
        if so_ajudante and partes:
            raise PydanticCustomError(
                "so_ajudante_sem_partes", "quem é só ajudante não tem partes"
            )
        if not so_ajudante and not partes:
            raise PydanticCustomError(
                "partes_obrigatorias", "escolha ao menos uma parte"
            )
        return partes


class AtualizacaoDaPessoa(DadosDaPessoa):
    """O corpo da edição: tudo do cadastro, mais se ela está ativa."""

    ativa: bool


class TipoDeParteResposta(BaseModel):
    id: int
    nome: str


class PessoaResposta(BaseModel):
    """O formato que sai para o navegador.

    Separado do `pessoas.Pessoa` pelo mesmo motivo que o usuário tem um
    formato de resposta próprio: o que a API devolve é uma decisão, e não
    um espelho automático do que a tabela tem. Uma coluna nova no banco
    não pode aparecer na resposta sem alguém ter decidido isso.
    """

    id: int
    nome: str
    so_ajudante: bool
    ativa: bool
    partes: list[int]


def _resposta(pessoa: pessoas.Pessoa) -> PessoaResposta:
    return PessoaResposta(
        id=pessoa.id,
        nome=pessoa.nome,
        so_ajudante=pessoa.so_ajudante,
        ativa=pessoa.ativa,
        partes=list(pessoa.partes),
    )


def _tipo_invalido() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        detail="tipo_de_parte_invalido",
        headers={"Cache-Control": "no-store"},
    )


def _nao_encontrada() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="pessoa_nao_encontrada",
        headers={"Cache-Control": "no-store"},
    )


@roteador.get("/tipos-de-parte")
def listar_tipos(_: UsuarioAtual) -> list[TipoDeParteResposta]:
    """Os tipos de parte em uso, na ordem da reunião."""
    return [TipoDeParteResposta(id=t.id, nome=t.nome) for t in pessoas.listar_tipos()]


@roteador.get("/pessoas")
def listar(_: UsuarioAtual) -> list[PessoaResposta]:
    """Todas as pessoas, ativas e desativadas. Quem ordena é o front."""
    return [_resposta(p) for p in pessoas.listar()]


@roteador.get("/pessoas/{pessoa_id}")
def buscar(pessoa_id: int, _: UsuarioAtual) -> PessoaResposta:
    pessoa = pessoas.buscar(pessoa_id)
    if pessoa is None:
        raise _nao_encontrada()
    return _resposta(pessoa)


@roteador.post("/pessoas", status_code=status.HTTP_201_CREATED)
def criar(dados: DadosDaPessoa, _: ExigeAdministrador, __: ExigeCsrf) -> PessoaResposta:
    try:
        pessoa = pessoas.criar(dados.nome, dados.so_ajudante, dados.partes)
    except pessoas.TipoDeParteInvalido as erro:
        raise _tipo_invalido() from erro
    return _resposta(pessoa)


@roteador.put("/pessoas/{pessoa_id}")
def atualizar(
    pessoa_id: int,
    dados: AtualizacaoDaPessoa,
    _: ExigeAdministrador,
    __: ExigeCsrf,
) -> PessoaResposta:
    try:
        pessoa = pessoas.atualizar(
            pessoa_id, dados.nome, dados.so_ajudante, dados.ativa, dados.partes
        )
    except pessoas.TipoDeParteInvalido as erro:
        raise _tipo_invalido() from erro
    if pessoa is None:
        raise _nao_encontrada()
    return _resposta(pessoa)
