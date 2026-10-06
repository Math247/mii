"""Administração de usuários e convites.

- `GET/PATCH /api/usuarios`: só administrador. Muda papel e ativa ou
  desativa; desativar derruba as sessões (a validação de sessão já
  confere `ativo`). Não existe rota de apagar: conta se desativa.
- `POST /api/convites`: só administrador. Devolve o token uma única vez.
- `POST /api/convites/aceitar`: pública, é por onde a conta nasce.
"""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, Field, SecretStr

from . import convites, sessoes
from .banco import conexao
from .dependencias import ExigeAdministrador, ExigeCsrf
from .respostas import recusa, sobrecarregado
from .rotas_login import ESPERA_NA_FILA_S, _vagas
from .seguranca import TAMANHO_MAXIMO
from .usuarios import normalizar_email


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api", tags=["usuarios"], dependencies=[Depends(_sem_cache)]
)

Papel = Literal["administrador", "consulta", "territorio"]


class UsuarioResposta(BaseModel):
    id: int
    nome: str
    email: str
    papel: str
    ativo: bool


@roteador.get("/usuarios")
def listar(_: ExigeAdministrador) -> list[UsuarioResposta]:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT id, nome, email, papel, ativo FROM usuario ORDER BY nome, id"
        )
        return [
            UsuarioResposta(id=f[0], nome=f[1], email=f[2], papel=f[3], ativo=f[4])
            for f in cursor.fetchall()
        ]


class Alteracao(BaseModel):
    papel: Papel
    ativo: bool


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
        cursor.execute(
            """
            UPDATE usuario SET papel = %s, ativo = %s WHERE id = %s
            RETURNING id, nome, email, papel, ativo
            """,
            (dados.papel, dados.ativo, usuario_id),
        )
        f = cursor.fetchone()
    if f is None:
        raise recusa("nao_encontrado", status.HTTP_404_NOT_FOUND)
    # Mudou o papel ou a situação: as sessões abertas não ressuscitam se a
    # conta for reativada depois.
    if usuario_id != quem.usuario_id:
        sessoes.revogar_todas(usuario_id)
    return UsuarioResposta(id=f[0], nome=f[1], email=f[2], papel=f[3], ativo=f[4])


class NovoConvite(BaseModel):
    papel: Papel = "consulta"


class ConviteResposta(BaseModel):
    token: str
    papel: str
    expira_em: datetime


@roteador.post("/convites", status_code=status.HTTP_201_CREATED)
def convidar(
    dados: NovoConvite, quem: ExigeAdministrador, _: ExigeCsrf
) -> ConviteResposta:
    criado = convites.criar(dados.papel, quem.usuario_id)
    return ConviteResposta(
        token=criado.token, papel=criado.papel, expira_em=criado.expira_em
    )


class Aceite(BaseModel):
    token: str = Field(max_length=100)
    email: str = Field(max_length=254)
    nome: str = Field(min_length=1, max_length=120)
    senha: SecretStr = Field(max_length=TAMANHO_MAXIMO)


@roteador.post("/convites/aceitar", status_code=status.HTTP_204_NO_CONTENT)
def aceitar(dados: Aceite) -> None:
    email = normalizar_email(dados.email)
    nome = dados.nome.strip()
    if "@" not in email or not nome:
        raise recusa("dados_invalidos")
    # Token falso não paga Argon2: confere antes, e o hash roda sob o mesmo
    # limite de vagas do login (19 MiB por verificação).
    if not convites.existe_valido(dados.token):
        raise recusa("convite_invalido", status.HTTP_404_NOT_FOUND)
    if not _vagas.acquire(timeout=ESPERA_NA_FILA_S):
        raise sobrecarregado()
    try:
        convites.aceitar(dados.token, email, nome, dados.senha.get_secret_value())
    except ValueError as erro:
        raise recusa("senha_fora_da_politica") from erro
    except convites.EmailEmUso as erro:
        raise recusa("email_em_uso", status.HTTP_409_CONFLICT) from erro
    except convites.ConviteInvalido as erro:
        raise recusa("convite_invalido", status.HTTP_404_NOT_FOUND) from erro
    finally:
        _vagas.release()
