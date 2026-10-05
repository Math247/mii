"""Convites: o único caminho para uma conta nova nascer.

O token vai no link e nunca é guardado: o banco tem só o SHA-256 dele.
Aceitar um convite é uma transação só -- marca como usado e cria a conta
-- para que um convite não sirva a duas contas nem se perca se a criação
falhar.
"""

import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta

from psycopg import errors

from .banco import conexao
from .seguranca import gerar_hash, validar_politica

VALIDADE = timedelta(days=3)
MAXIMO_DE_FALHAS = 5


class ConviteInvalido(Exception):
    """Não existe, já foi usado ou expirou -- a API não diz qual."""


class EmailEmUso(Exception):
    """Já há uma conta com este e-mail."""


@dataclass(frozen=True)
class ConviteCriado:
    token: str
    papel: str
    expira_em: datetime


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def criar(papel: str, criado_por: int) -> ConviteCriado:
    token = secrets.token_urlsafe(32)
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO convite (token_hash, papel, criado_por, expira_em)
            VALUES (%s, %s, %s, now() + %s)
            RETURNING expira_em
            """,
            (_hash(token), papel, criado_por, VALIDADE),
        )
        linha = cursor.fetchone()
    if linha is None:  # não acontece com RETURNING, mas o tipo permite
        raise RuntimeError("o banco não devolveu o convite criado")
    return ConviteCriado(token=token, papel=papel, expira_em=linha[0])


def existe_valido(token: str) -> bool:
    """Confere o convite **sem** gastá-lo, antes de qualquer Argon2.

    O hash da senha custa 19 MiB; um token inventado não pode custar isso.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT 1 FROM convite
            WHERE token_hash = %s AND usado_em IS NULL AND expira_em > now()
              AND falhas < %s
            """,
            (_hash(token), MAXIMO_DE_FALHAS),
        )
        return cursor.fetchone() is not None


def aceitar(token: str, email: str, nome: str, senha: str) -> None:
    """Gasta o convite e cria a conta, ou não faz nada.

    Levanta ValueError (senha fora da política), ConviteInvalido ou
    EmailEmUso. A senha é validada e o hash gerado **antes** de tocar no
    convite, para uma senha ruim não gastá-lo.
    """
    validar_politica(senha)
    hash_da_senha = gerar_hash(senha)
    try:
        with conexao() as conn, conn.cursor() as cursor:
            # O UPDATE condicional é a trava: só uma requisição consegue
            # mudar `usado_em` de NULL, mesmo com duas ao mesmo tempo.
            cursor.execute(
                """
                UPDATE convite SET usado_em = now()
                WHERE token_hash = %s AND usado_em IS NULL AND expira_em > now()
                  AND falhas < %s
                RETURNING id, papel
                """,
                (_hash(token), MAXIMO_DE_FALHAS),
            )
            convite = cursor.fetchone()
            if convite is None:
                raise ConviteInvalido
            cursor.execute(
                """
                INSERT INTO usuario (email, nome, senha_hash, papel)
                VALUES (%s, %s, %s, %s)
                RETURNING id
                """,
                (email, nome, hash_da_senha, convite[1]),
            )
            novo = cursor.fetchone()
            if novo is None:  # não acontece com RETURNING
                raise RuntimeError("o banco não devolveu o usuário criado")
            cursor.execute(
                "UPDATE convite SET usado_por = %s WHERE id = %s",
                (novo[0], convite[0]),
            )
    except errors.UniqueViolation as erro:
        # O `with conexao()` desfez a transação: o convite voltou a valer.
        # A falha é contada numa transação nova, que o rollback não leva.
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                "UPDATE convite SET falhas = falhas + 1 WHERE token_hash = %s",
                (_hash(token),),
            )
        raise EmailEmUso from erro
