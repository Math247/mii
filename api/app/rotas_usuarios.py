"""Administração de usuários e convites.

Toda conta é de uma pessoa do cadastro (ADR 0017): o convite nasce na página
do irmão ou da irmã, e a conta herda o nome dela.

- `GET/PUT /api/usuarios`: só administrador. Muda papel, ativa ou
  desativa, e liga a conta a uma pessoa; desativar derruba as sessões (a
  validação de sessão já confere `ativo`). Não existe rota de apagar: conta
  se desativa.
- `POST /api/convites`: só administrador. Devolve o token uma única vez.
- `GET /api/convites/{token}`: pública, diz para quem é o convite.
- `POST /api/convites/aceitar`: pública, é por onde a conta nasce.
- `POST /api/usuarios/{id}/redefinicao`: só administrador. Gera o link de nova
  senha (ADR 0022) e o devolve uma única vez.
- `GET /api/redefinicoes/{token}`: pública, diz para quem é o link.
- `POST /api/redefinicoes/usar`: pública, é por onde a senha nova entra.
"""

from datetime import datetime

from fastapi import APIRouter, Depends, Path, Response, status
from psycopg import errors
from pydantic import BaseModel, Field, SecretStr

from . import convites, redefinicoes, sessoes
from .banco import conexao
from .dependencias import ExigeAdministrador, ExigeCsrf
from .respostas import recusa, sobrecarregado
from .rotas_login import ESPERA_NA_FILA_S, _vagas
from .seguranca import TAMANHO_MAXIMO
from .usuarios import Papel, normalizar_email


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api", tags=["usuarios"], dependencies=[Depends(_sem_cache)]
)


class UsuarioResposta(BaseModel):
    id: int
    nome: str
    email: str
    papel: str
    ativo: bool
    # `None` só nas contas de antes do ADR 0017, até o dono ligá-las.
    pessoa_id: int | None


# O nome é o do cadastro; o da conta fica de reserva para a conta ainda solta.
_SELECIONAR = """
    SELECT u.id, COALESCE(p.nome, u.nome), u.email, u.papel, u.ativo, u.pessoa_id
    FROM usuario u LEFT JOIN pessoa p ON p.id = u.pessoa_id
"""


def _usuario(f: tuple[object, ...]) -> UsuarioResposta:
    return UsuarioResposta.model_validate(
        dict(zip(UsuarioResposta.model_fields, f, strict=True))
    )


@roteador.get("/usuarios")
def listar(_: ExigeAdministrador) -> list[UsuarioResposta]:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(_SELECIONAR + " ORDER BY 2, u.id")
        return [_usuario(f) for f in cursor.fetchall()]


class Alteracao(BaseModel):
    papel: Papel
    ativo: bool
    # Omitida, a ligação não muda. Não há desligar: a conta é sempre de
    # alguém, só pode passar a ser de outra pessoa (um engano na ligação).
    pessoa_id: int | None = None


@roteador.put("/usuarios/{usuario_id}")
def alterar(
    usuario_id: int, dados: Alteracao, quem: ExigeAdministrador, _: ExigeCsrf
) -> UsuarioResposta:
    """Troca papel e situação. Ninguém tira o próprio acesso de administrador.

    Sem esta trava, o último administrador poderia se rebaixar ou se
    desativar e o sistema ficaria sem ninguém que o administre.
    """
    if usuario_id == quem.usuario_id and (
        dados.papel != "administrador" or not dados.ativo
    ):
        raise recusa("nao_pode_tirar_o_proprio_acesso", status.HTTP_409_CONFLICT)
    with conexao() as conn, conn.cursor() as cursor:
        # Trava os administradores ativos: duas trocas ao mesmo tempo se
        # enfileiram, e a segunda enxerga o resultado da primeira.
        cursor.execute(
            "SELECT id FROM usuario WHERE papel = 'administrador' AND ativo FOR UPDATE"
        )
        administradores = {int(linha[0]) for linha in cursor.fetchall()}
        continua_administrador = dados.papel == "administrador" and dados.ativo
        if (
            usuario_id in administradores
            and not continua_administrador
            and administradores == {usuario_id}
        ):
            raise recusa("ultimo_administrador", status.HTTP_409_CONFLICT)
        # A mesma regra do convite: só pessoa ativa recebe conta. As duas
        # portas de entrada não podem ter regras diferentes, senão a mais
        # frouxa vira o caminho.
        if dados.pessoa_id is not None:
            cursor.execute(
                "SELECT 1 FROM pessoa WHERE id = %s AND ativa", (dados.pessoa_id,)
            )
            if cursor.fetchone() is None:
                raise recusa("pessoa_invalida")
        # A regra do convite, também aqui: o papel `dirigente` só para quem
        # dirige (a pessoa nova, se a ligação muda, ou a de agora).
        if dados.papel == "dirigente":
            cursor.execute(
                "SELECT 1 FROM usuario u"
                " JOIN pessoa p ON p.id = COALESCE(%s, u.pessoa_id)"
                " WHERE u.id = %s AND (p.dirigente OR p.superintendente)",
                (dados.pessoa_id, usuario_id),
            )
            if cursor.fetchone() is None:
                raise recusa("nao_e_dirigente")
        try:
            cursor.execute(
                """
                UPDATE usuario
                SET papel = %s, ativo = %s, pessoa_id = COALESCE(%s, pessoa_id)
                WHERE id = %s
                """,
                (dados.papel, dados.ativo, dados.pessoa_id, usuario_id),
            )
        except errors.UniqueViolation as erro:
            raise recusa("pessoa_ja_tem_conta", status.HTTP_409_CONFLICT) from erro
        cursor.execute(_SELECIONAR + " WHERE u.id = %s", (usuario_id,))
        f = cursor.fetchone()
    if f is None:
        raise recusa("nao_encontrado", status.HTTP_404_NOT_FOUND)
    # Mudou o papel ou a situação: as sessões abertas não ressuscitam se a
    # conta for reativada depois.
    if usuario_id != quem.usuario_id:
        sessoes.revogar_todas(usuario_id)
    return _usuario(f)


class NovoConvite(BaseModel):
    papel: Papel = "consulta"
    pessoa_id: int


class ConviteResposta(BaseModel):
    token: str
    papel: str
    expira_em: datetime


@roteador.post("/convites", status_code=status.HTTP_201_CREATED)
def convidar(
    dados: NovoConvite, quem: ExigeAdministrador, _: ExigeCsrf
) -> ConviteResposta:
    try:
        criado = convites.criar(dados.papel, quem.usuario_id, dados.pessoa_id)
    except convites.PessoaInvalida as erro:
        raise recusa("pessoa_invalida") from erro
    except convites.NaoEDirigente as erro:
        raise recusa("nao_e_dirigente") from erro
    except convites.PessoaJaTemConta as erro:
        raise recusa("pessoa_ja_tem_conta", status.HTTP_409_CONFLICT) from erro
    return ConviteResposta(
        token=criado.token, papel=criado.papel, expira_em=criado.expira_em
    )


class ParaQuem(BaseModel):
    nome: str


@roteador.get("/convites/{token}")
def para_quem(token: str = Path(max_length=100)) -> ParaQuem:
    """Para quem é o convite, ou 404 se ele não vale (pelos mesmos motivos
    do aceite, e sem dizer qual)."""
    nome = convites.para_quem(token)
    if nome is None:
        raise recusa("convite_invalido", status.HTTP_404_NOT_FOUND)
    return ParaQuem(nome=nome)


class Aceite(BaseModel):
    token: str = Field(max_length=100)
    email: str = Field(max_length=254)
    senha: SecretStr = Field(max_length=TAMANHO_MAXIMO)


@roteador.post("/convites/aceitar", status_code=status.HTTP_204_NO_CONTENT)
def aceitar(dados: Aceite) -> None:
    email = normalizar_email(dados.email)
    if "@" not in email:
        raise recusa("dados_invalidos")
    # Token falso não paga Argon2: confere antes, e o hash roda sob o mesmo
    # limite de vagas do login (19 MiB por verificação).
    if convites.para_quem(dados.token) is None:
        raise recusa("convite_invalido", status.HTTP_404_NOT_FOUND)
    if not _vagas.acquire(timeout=ESPERA_NA_FILA_S):
        raise sobrecarregado()
    try:
        convites.aceitar(dados.token, email, dados.senha.get_secret_value())
    except ValueError as erro:
        raise recusa("senha_fora_da_politica") from erro
    except convites.EmailEmUso as erro:
        raise recusa("email_em_uso", status.HTTP_409_CONFLICT) from erro
    except convites.ConviteInvalido as erro:
        raise recusa("convite_invalido", status.HTTP_404_NOT_FOUND) from erro
    finally:
        _vagas.release()


class RedefinicaoResposta(BaseModel):
    token: str
    expira_em: datetime


@roteador.post(
    "/usuarios/{usuario_id}/redefinicao", status_code=status.HTTP_201_CREATED
)
def gerar_redefinicao(
    usuario_id: int, quem: ExigeAdministrador, _: ExigeCsrf
) -> RedefinicaoResposta:
    try:
        criada = redefinicoes.criar(usuario_id, quem.usuario_id)
    except redefinicoes.ContaInvalida as erro:
        raise recusa("conta_invalida", status.HTTP_404_NOT_FOUND) from erro
    return RedefinicaoResposta(token=criada.token, expira_em=criada.expira_em)


@roteador.get("/redefinicoes/{token}")
def para_quem_e_a_redefinicao(token: str = Path(max_length=100)) -> ParaQuem:
    """Para quem é o link, ou 404 se ele não vale (sem dizer por quê)."""
    nome = redefinicoes.para_quem(token)
    if nome is None:
        raise recusa("redefinicao_invalida", status.HTTP_404_NOT_FOUND)
    return ParaQuem(nome=nome)


class NovaSenha(BaseModel):
    token: str = Field(max_length=100)
    senha: SecretStr = Field(max_length=TAMANHO_MAXIMO)


@roteador.post("/redefinicoes/usar", status_code=status.HTTP_204_NO_CONTENT)
def usar_redefinicao(dados: NovaSenha) -> None:
    # Token falso não paga Argon2: confere antes, e o hash roda sob o mesmo
    # limite de vagas do login (19 MiB por verificação).
    if redefinicoes.para_quem(dados.token) is None:
        raise recusa("redefinicao_invalida", status.HTTP_404_NOT_FOUND)
    if not _vagas.acquire(timeout=ESPERA_NA_FILA_S):
        raise sobrecarregado()
    try:
        redefinicoes.usar(dados.token, dados.senha.get_secret_value())
    except ValueError as erro:
        raise recusa("senha_fora_da_politica") from erro
    except redefinicoes.RedefinicaoInvalida as erro:
        raise recusa("redefinicao_invalida", status.HTTP_404_NOT_FOUND) from erro
    finally:
        _vagas.release()
