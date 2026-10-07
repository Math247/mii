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

VALIDADE = timedelta(days=7)
MAXIMO_DE_FALHAS = 5


class ConviteInvalido(Exception):
    """Não existe, já foi usado ou expirou -- a API não diz qual."""


class EmailEmUso(Exception):
    """Já há uma conta com este e-mail."""


class PessoaInvalida(Exception):
    """A pessoa do convite não existe ou está desativada."""


class NaoEDirigente(Exception):
    """O papel `dirigente` é só de quem dirige o campo (ou do superintendente)."""


class PessoaJaTemConta(Exception):
    """Uma pessoa, uma conta: esta já tem a dela."""


@dataclass(frozen=True)
class ConviteCriado:
    token: str
    papel: str
    expira_em: datetime


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def criar(papel: str, criado_por: int, pessoa_id: int) -> ConviteCriado:
    """Gera o convite **de uma pessoa** do cadastro (ADR 0017).

    Levanta PessoaInvalida, PessoaJaTemConta ou NaoEDirigente. O aceite
    confere as duas primeiras de novo, porque entre gerar e aceitar passam dias.
    """
    token = secrets.token_urlsafe(32)
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT p.ativa, u.id, p.dirigente OR p.superintendente FROM pessoa p"
            " LEFT JOIN usuario u ON u.pessoa_id = p.id"
            " WHERE p.id = %s",
            (pessoa_id,),
        )
        pessoa = cursor.fetchone()
        if pessoa is None or not pessoa[0]:
            raise PessoaInvalida
        if pessoa[1] is not None:
            raise PessoaJaTemConta
        # A conta que só vê "Meu campo" de quem não dirige não veria nada.
        if papel == "dirigente" and not pessoa[2]:
            raise NaoEDirigente
        cursor.execute(
            """
            INSERT INTO convite (token_hash, papel, criado_por, expira_em, pessoa_id)
            VALUES (%s, %s, %s, now() + %s, %s)
            RETURNING expira_em
            """,
            (_hash(token), papel, criado_por, VALIDADE, pessoa_id),
        )
        linha = cursor.fetchone()
    if linha is None:  # não acontece com RETURNING, mas o tipo permite
        raise RuntimeError("o banco não devolveu o convite criado")
    return ConviteCriado(token=token, papel=papel, expira_em=linha[0])


# O que faz um convite valer, nas duas consultas que o leem: não usado, no
# prazo, abaixo do teto de falhas, para uma pessoa ativa e ainda sem conta
# (dois convites para a mesma pessoa: o segundo deixa de valer quando o
# primeiro é aceito), e o de dirigente só enquanto ela dirige (ADR 0018). O
# convite sem pessoa, de antes do ADR 0017, não passa pelo JOIN.
_VALIDO = """
    FROM convite c JOIN pessoa p ON p.id = c.pessoa_id
    WHERE c.token_hash = %s AND c.usado_em IS NULL AND c.expira_em > now()
      AND c.falhas < %s AND p.ativa
      AND NOT EXISTS (SELECT 1 FROM usuario u WHERE u.pessoa_id = p.id)
      AND (c.papel <> 'dirigente' OR p.dirigente OR p.superintendente)
"""


def para_quem(token: str) -> str | None:
    """O primeiro nome de quem o convite espera, ou None se ele não vale.

    É o que a tela de aceite mostra ("Convite para Fulano"), para quem
    recebeu o link saber que é dele. Só o primeiro nome: a tela não precisa
    de mais, e o link pode ter ido parar com outra pessoa.

    Serve também de conferência **sem** gastar o convite, antes de qualquer
    Argon2: o hash da senha custa 19 MiB, e um token inventado não pode
    custar isso.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT p.nome " + _VALIDO, (_hash(token), MAXIMO_DE_FALHAS))
        linha = cursor.fetchone()
    return None if linha is None else str(linha[0]).split()[0]


def aceitar(token: str, email: str, senha: str) -> None:
    """Gasta o convite e cria a conta, ou não faz nada.

    A conta nasce ligada à pessoa do convite, e com o nome dela: quem aceita
    não escolhe quem é. Levanta ValueError (senha fora da política),
    ConviteInvalido ou EmailEmUso. A senha é validada e o hash gerado
    **antes** de tocar no convite, para uma senha ruim não gastá-lo.
    """
    validar_politica(senha)
    hash_da_senha = gerar_hash(senha)
    try:
        with conexao() as conn, conn.cursor() as cursor:
            # O FOR UPDATE é a trava: com duas requisições ao mesmo tempo, a
            # segunda espera a primeira terminar e então confere de novo o
            # `usado_em IS NULL` na linha já gasta, e não a encontra. A pessoa
            # é travada já aqui, e não só pela chave estrangeira no INSERT:
            # `pessoas.apagar` trava a pessoa e depois o convite (CASCADE), e
            # na ordem inversa as duas transações se travariam uma à outra.
            cursor.execute(
                "SELECT c.id, c.papel, c.pessoa_id "
                + _VALIDO
                + " FOR UPDATE OF c FOR KEY SHARE OF p",
                (_hash(token), MAXIMO_DE_FALHAS),
            )
            convite = cursor.fetchone()
            if convite is None:
                raise ConviteInvalido
            cursor.execute(
                "UPDATE convite SET usado_em = now() WHERE id = %s", (convite[0],)
            )
            # O nome da conta é o do cadastro. A coluna continua obrigatória
            # até todas as contas estarem ligadas; depois sai (ADR 0017).
            cursor.execute(
                """
                INSERT INTO usuario (email, nome, senha_hash, papel, pessoa_id)
                SELECT %s, nome, %s, %s, id FROM pessoa WHERE id = %s
                RETURNING id
                """,
                (email, hash_da_senha, convite[1], convite[2]),
            )
            novo = cursor.fetchone()
            if novo is None:  # não acontece com RETURNING
                raise RuntimeError("o banco não devolveu o usuário criado")
            cursor.execute(
                "UPDATE convite SET usado_por = %s WHERE id = %s",
                (novo[0], convite[0]),
            )
    except errors.UniqueViolation as erro:
        # A pessoa ganhou conta por outro convite no mesmo instante: este
        # deixou de valer, como se tivesse sido usado. Não é tentativa de
        # adivinhar e-mail, então não conta falha.
        if erro.diag.constraint_name == "usuario_pessoa_id_key":
            raise ConviteInvalido from erro
        # O `with conexao()` desfez a transação: o convite voltou a valer.
        # A falha é contada numa transação nova, que o rollback não leva.
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                "UPDATE convite SET falhas = falhas + 1 WHERE token_hash = %s",
                (_hash(token),),
            )
        raise EmailEmUso from erro
