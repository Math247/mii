"""As rotas das pessoas da escala.

As dos tipos de parte moram em `rotas_partes.py`, desde que eles ganharam
cadastro próprio (Parte 20).

São as primeiras rotas desde o login que **gravam dados vindos de fora**,
e cada uma declara na assinatura o que exige:

- ler: sessão válida (`UsuarioAtual`) -- qualquer papel;
- gravar: papel de administrador (`ExigeAdministrador`) **e** token de
  CSRF (`ExigeCsrf`).

Pessoa se **desativa** (`ativa: false` no `PUT`) ou se **apaga** (`DELETE`). Apagar
leva junto tudo o que é dela (partes, ausências, o que dirigiu): o dono decidiu
assim, e a tela confirma com a contagem que vem de `GET .../impacto`.

As respostas levam `Cache-Control: no-store`, porque carregam nomes de
pessoas -- dado de terceiro. Sem isso, um proxy ou o cache do navegador
num computador compartilhado poderia guardar a lista.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field, ValidationInfo, field_validator, model_validator
from pydantic_core import PydanticCustomError

from . import pessoas
from .dependencias import ExigeAdministrador, ExigeCsrf, UsuarioAtual
from .respostas import recusa


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


# No roteador, e não em cada rota: uma rota nova que esquecesse a
# declaração iria para o cache sem ninguém notar. Ela só vale para as
# respostas de sucesso -- num `raise`, o FastAPI monta uma resposta nova --,
# e por isso cada HTTPException daqui também leva o `no-store`.
roteador = APIRouter(
    prefix="/api", tags=["pessoas"], dependencies=[Depends(_sem_cache)]
)

TAMANHO_MAXIMO_DO_NOME = pessoas.TAMANHO_MAXIMO_DO_NOME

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

    # Declarados antes de `partes` de propósito: o validador de `partes`
    # lê estes campos, e o Pydantic valida na ordem da declaração.
    so_ajudante: bool = False
    ativa: bool = True
    # Dirigente do campo (só irmão). Quem é dirigente pode não ter parte da
    # Escola, e a lista de partes deixa de ser obrigatória.
    dirigente: bool | None = None
    # Superintendente de circuito (só irmão, e só um): quem dirige tudo na semana da
    # visita. Também pode não ter parte da Escola.
    superintendente: bool | None = None
    # Ancião (só irmão): uma marca, sem parte nem fila. Pode haver vários, e o irmão
    # pode ser salvo só com ela.
    anciao: bool | None = None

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
        # e a de espaço seria invisível na tela. O mesmo para o acento
        # escrito de outro jeito e o espaço dobrado no meio.
        nome = pessoas.normalizar_nome(nome)
        # A regra mora em `pessoas.problema_no_nome`, para a carga do Notion
        # usar a mesma. O tamanho já foi conferido pelo `max_length`.
        problema = pessoas.problema_no_nome(nome)
        if problema == "nome_vazio":
            raise PydanticCustomError("nome_vazio", "informe o nome")
        if problema == "nome_caractere_invalido":
            raise PydanticCustomError(
                "nome_caractere_invalido", "o nome tem um caractere invisível"
            )
        return nome

    @field_validator("partes")
    @classmethod
    def _partes_combinam_com_o_papel(
        cls, partes: list[int], info: ValidationInfo
    ) -> list[int]:
        """As regras entre `so_ajudante`, `ativa` e `partes`.

        - quem **não** é só ajudante, dirigente do campo, superintendente nem
          ancião precisa de ao
          menos uma parte quando está **ativa** -- senão seria uma principal
          que não pode conduzir parte nenhuma; quando desativada, pode
          nascer ou ficar sem partes até ser reativada. O dirigente pode
          não fazer parte da Escola;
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
        ativa = info.data.get("ativa", True)
        dirigente = info.data.get("dirigente", False)
        superintendente = info.data.get("superintendente", False)
        anciao = info.data.get("anciao", False)
        if so_ajudante and partes:
            raise PydanticCustomError(
                "so_ajudante_sem_partes", "quem é só ajudante não tem partes"
            )
        sem_funcao = not (dirigente or superintendente or anciao)
        if ativa and not so_ajudante and sem_funcao and not partes:
            raise PydanticCustomError(
                "partes_obrigatorias", "escolha ao menos uma parte"
            )
        return partes


class NovaPessoa(DadosDaPessoa):
    """O corpo do cadastro: os dados, mais o grupo e se já nasce ativa.

    O grupo só entra aqui, e não na edição: ele é definido por onde a
    pessoa foi cadastrada (aba Irmãs ou Irmãos) e nunca muda. Trocar de
    grupo arrastaria um histórico de duplas para quem não faz dupla.
    """

    grupo: Literal["irma", "irmao"] = "irma"

    @model_validator(mode="after")
    def _irmao_nao_e_so_ajudante(self) -> "NovaPessoa":
        if self.grupo == "irmao" and self.so_ajudante:
            raise PydanticCustomError(
                "so_ajudante_e_de_irma", "só ajudante existe só em dupla"
            )
        return self

    @model_validator(mode="after")
    def _dirigente_e_de_irmao(self) -> "NovaPessoa":
        if self.grupo == "irma" and self.dirigente:
            raise PydanticCustomError(
                "dirigente_e_de_irmao", "dirigente de campo é só de irmão"
            )
        if self.grupo == "irma" and self.superintendente:
            raise PydanticCustomError(
                "superintendente_e_de_irmao",
                "superintendente de circuito é só de irmão",
            )
        if self.grupo == "irma" and self.anciao:
            raise PydanticCustomError("anciao_e_de_irmao", "ancião é só de irmão")
        return self


class AtualizacaoDaPessoa(DadosDaPessoa):
    """O corpo da edição: tudo do cadastro, mais se ela está ativa.

    `dirigente` omitido deixa a marca como está; o formulário sempre o envia.
    """

    ativa: bool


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
    grupo: Literal["irma", "irmao"]
    dirigente: bool = False
    superintendente: bool = False
    anciao: bool = False


def _resposta(pessoa: pessoas.Pessoa) -> PessoaResposta:
    return PessoaResposta(
        id=pessoa.id,
        nome=pessoa.nome,
        so_ajudante=pessoa.so_ajudante,
        ativa=pessoa.ativa,
        partes=list(pessoa.partes),
        grupo="irmao" if pessoa.grupo == "irmao" else "irma",
        dirigente=pessoa.dirigente,
        superintendente=pessoa.superintendente,
        anciao=pessoa.anciao,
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
def criar(dados: NovaPessoa, _: ExigeAdministrador, __: ExigeCsrf) -> PessoaResposta:
    try:
        pessoa = pessoas.criar(
            dados.nome,
            dados.so_ajudante,
            dados.partes,
            dados.grupo,
            dados.ativa,
            bool(dados.dirigente),
            bool(dados.superintendente),
            bool(dados.anciao),
        )
    except pessoas.TipoDeParteInvalido as erro:
        raise _tipo_invalido() from erro
    except pessoas.FilaIncompleta as erro:
        raise recusa("fila_incompleta") from erro
    # `SoAjudanteDeIrmao` não chega aqui: o validador de `NovaPessoa` barra
    # antes, com o grupo que veio no corpo.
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
            pessoa_id,
            dados.nome,
            dados.so_ajudante,
            dados.ativa,
            dados.partes,
            dados.dirigente,
            dados.superintendente,
            dados.anciao,
        )
    except pessoas.TipoDeParteInvalido as erro:
        raise _tipo_invalido() from erro
    except pessoas.FilaIncompleta as erro:
        raise recusa("fila_incompleta") from erro
    except pessoas.SoAjudanteDeIrmao as erro:
        raise recusa("so_ajudante_e_de_irma") from erro
    except pessoas.DirigenteDeIrma as erro:
        raise recusa("dirigente_e_de_irmao") from erro
    except pessoas.SuperintendenteDeIrma as erro:
        raise recusa("superintendente_e_de_irmao") from erro
    except pessoas.AnciaoDeIrma as erro:
        raise recusa("anciao_e_de_irmao") from erro
    except pessoas.DirigenteFixo as erro:
        raise recusa("dirigente_fixo", status.HTTP_409_CONFLICT) from erro
    if pessoa is None:
        raise _nao_encontrada()
    return _resposta(pessoa)


class ImpactoResposta(BaseModel):
    """O que some junto com a pessoa, para a tela confirmar antes de apagar."""

    partes: int
    ausencias: int
    territorios_feitos: int
    dias_de_campo: int
    tem_conta: bool


@roteador.get("/pessoas/{pessoa_id}/impacto")
def impacto(pessoa_id: int, _: ExigeAdministrador) -> ImpactoResposta:
    achado = pessoas.impacto(pessoa_id)
    if achado is None:
        raise _nao_encontrada()
    return ImpactoResposta(
        partes=achado.partes,
        ausencias=achado.ausencias,
        territorios_feitos=achado.territorios_feitos,
        dias_de_campo=achado.dias_de_campo,
        tem_conta=achado.tem_conta,
    )


@roteador.delete("/pessoas/{pessoa_id}", status_code=status.HTTP_204_NO_CONTENT)
def apagar(pessoa_id: int, _: ExigeAdministrador, __: ExigeCsrf) -> None:
    try:
        apagou = pessoas.apagar(pessoa_id)
    except pessoas.TemConta as erro:
        raise recusa("tem_conta", status.HTTP_409_CONFLICT) from erro
    if not apagou:
        raise _nao_encontrada()
