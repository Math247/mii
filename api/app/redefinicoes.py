"""Redefinição de senha: o administrador gera um link, a pessoa define a nova.

Mesmo desenho do convite (ver `convites.py`): o token vai no link e o banco
guarda só o SHA-256; usar o link é uma transação só. A diferença é que a conta
já existe, então gerar o link **não toca na senha atual** -- ela vale até o
link ser usado, para um link gerado por engano não trancar ninguém.

Só o link mais novo de cada conta vale, e só para conta ativa.
"""

import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta

from . import sessoes
from .banco import conexao
from .seguranca import gerar_hash, validar_politica

# Menos que o convite (7 dias): este link troca a senha de uma conta que já
# existe, e um link esquecido numa conversa vale mais para quem o achar.
VALIDADE = timedelta(hours=24)


class RedefinicaoInvalida(Exception):
    """Não existe, já foi usado, expirou ou foi trocado por um mais novo --
    a API não diz qual."""


class ContaInvalida(Exception):
    """A conta não existe ou está desativada."""


@dataclass(frozen=True)
class RedefinicaoCriada:
    token: str
    expira_em: datetime


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def criar(usuario_id: int, criado_por: int) -> RedefinicaoCriada:
    """Gera o link de nova senha de uma conta ativa. Levanta ContaInvalida."""
    token = secrets.token_urlsafe(32)
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT ativo FROM usuario WHERE id = %s FOR UPDATE", (usuario_id,)
        )
        conta = cursor.fetchone()
        if conta is None or not conta[0]:
            raise ContaInvalida
        cursor.execute(
            """
            INSERT INTO redefinicao_senha
                (token_hash, usuario_id, criado_por, expira_em)
            VALUES (%s, %s, %s, now() + %s)
            RETURNING expira_em
            """,
            (_hash(token), usuario_id, criado_por, VALIDADE),
        )
        linha = cursor.fetchone()
    if linha is None:  # não acontece com RETURNING, mas o tipo permite
        raise RuntimeError("o banco não devolveu a redefinição criada")
    return RedefinicaoCriada(token=token, expira_em=linha[0])


# O que faz um link valer, nas duas consultas que o leem: não usado, no prazo,
# de conta ativa e o mais novo da conta (gerar outro invalida o anterior).
_VALIDO = """
    FROM redefinicao_senha r
    JOIN usuario u ON u.id = r.usuario_id
    LEFT JOIN pessoa p ON p.id = u.pessoa_id
    WHERE r.token_hash = %s AND r.usado_em IS NULL AND r.expira_em > now()
      AND u.ativo
      AND NOT EXISTS (
          SELECT 1 FROM redefinicao_senha mais_nova
          WHERE mais_nova.usuario_id = r.usuario_id AND mais_nova.id > r.id
      )
"""


def para_quem(token: str) -> str | None:
    """O primeiro nome de quem o link espera, ou None se ele não vale.

    Serve também de conferência **sem** gastar o link, antes de qualquer
    Argon2: token inventado não paga o hash de 19 MiB.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT COALESCE(p.nome, u.nome) " + _VALIDO, (_hash(token),))
        linha = cursor.fetchone()
    return None if linha is None else str(linha[0]).split()[0]


def usar(token: str, senha: str) -> None:
    """Gasta o link e troca a senha, ou não faz nada.

    Levanta ValueError (senha fora da política) ou RedefinicaoInvalida. A
    senha é validada e o hash gerado **antes** de tocar no link, para uma
    senha ruim não gastá-lo. Não abre sessão: a pessoa entra pelo login, e a
    troca derruba as sessões que existiam (`senha_alterada_em`).
    """
    validar_politica(senha)
    hash_da_senha = gerar_hash(senha)
    with conexao() as conn, conn.cursor() as cursor:
        # O FOR UPDATE é a trava: duas requisições ao mesmo tempo, a segunda
        # espera e já não encontra o link, porque `usado_em` deixou de ser NULL.
        cursor.execute(
            "SELECT r.id, r.usuario_id " + _VALIDO + " FOR UPDATE OF r",
            (_hash(token),),
        )
        link = cursor.fetchone()
        if link is None:
            raise RedefinicaoInvalida
        cursor.execute(
            "UPDATE redefinicao_senha SET usado_em = now() WHERE id = %s", (link[0],)
        )
        # O mesmo comando de `usuarios.trocar_senha` (hash e carimbo juntos),
        # aqui dentro da transação para o link e a senha nascerem ou morrerem
        # juntos. Nenhuma sessão é criada nela (armadilha do `now()`).
        cursor.execute(
            "UPDATE usuario SET senha_hash = %s, senha_alterada_em = now()"
            " WHERE id = %s",
            (hash_da_senha, link[1]),
        )
    # Reforço explícito: já caem pela `senha_alterada_em`, mas a revogação
    # deixa o registro das sessões coerente.
    sessoes.revogar_todas(int(link[1]))
