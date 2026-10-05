"""criar a tabela convite

ID da revisao: c3a91f0d52e7
Revisa: 5e21c0d7b4a9
Criada em: 2026-10-05 10:00:00.000000+00:00

Uma conta so nasce por convite: o administrador gera um link de uso unico
e validade curta, e quem o recebe define o proprio e-mail, nome e senha.

O banco guarda o **hash** do token (SHA-256), nunca o token. Quem lesse
a tabela, ou um backup, nao conseguiria montar um link valido. O token
tem 256 bits sorteados, entao SHA-256 sem salt basta: nao ha senha
humana para adivinhar.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "c3a91f0d52e7"
down_revision: str | None = "5e21c0d7b4a9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text(
            """
            CREATE TABLE convite (
                id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                token_hash text NOT NULL UNIQUE,
                papel text NOT NULL
                    CHECK (papel IN ('administrador', 'consulta')),
                criado_por bigint REFERENCES usuario (id) ON DELETE SET NULL,
                criado_em timestamptz NOT NULL DEFAULT now(),
                expira_em timestamptz NOT NULL,
                usado_em timestamptz,
                usado_por bigint REFERENCES usuario (id) ON DELETE SET NULL,
                -- E-mails ja em uso tentados com este convite. Passando de
                -- cinco, o convite deixa de valer: sem o teto, quem tem o
                -- link testaria e-mails sem limite pela resposta 409.
                falhas integer NOT NULL DEFAULT 0
            )
            """
        )
    )


def downgrade() -> None:
    op.execute(text("DROP TABLE convite"))
