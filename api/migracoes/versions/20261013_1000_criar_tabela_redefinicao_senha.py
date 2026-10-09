"""criar a tabela redefinicao_senha

ID da revisao: a4d7c1e8f053
Revisa: f2c7a5d9b364
Criada em: 2026-10-13 10:00:00.000000+00:00

Quem esquece a senha pede ao administrador um link de nova senha (ADR 0022).
Como o convite, o banco guarda so o **hash** do token (SHA-256): o token tem
256 bits sorteados, entao nao ha o que adivinhar e salt nao faria diferenca.

Diferente do convite, a conta ja existe: o link e de um usuario, nao de uma
pessoa sem conta, e por isso e uma tabela a parte.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "a4d7c1e8f053"
down_revision: str | None = "f2c7a5d9b364"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text(
            """
            CREATE TABLE redefinicao_senha (
                id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
                usuario_id bigint NOT NULL
                    REFERENCES usuario (id) ON DELETE CASCADE,
                criado_por bigint REFERENCES usuario (id) ON DELETE SET NULL,
                criado_em timestamptz NOT NULL DEFAULT now(),
                expira_em timestamptz NOT NULL,
                usado_em timestamptz
            )
            """
        )
    )
    op.execute(
        text(
            "CREATE INDEX redefinicao_senha_por_usuario"
            " ON redefinicao_senha (usuario_id)"
        )
    )


def downgrade() -> None:
    op.execute(text("DROP TABLE redefinicao_senha"))
