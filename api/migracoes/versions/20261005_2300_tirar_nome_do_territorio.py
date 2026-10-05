"""tirar o nome do territorio

ID da revisao: b9c5d0f2e384
Revisa: a8b4c9e1d273
Criada em: 2026-10-05 23:00:00.000000+00:00

O nome era opcional e nenhuma tela ou mensagem o usava: o territorio e
identificado pelo numero (e pela cor). O dono pediu para tirar.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "b9c5d0f2e384"
down_revision: str | None = "a8b4c9e1d273"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(text("ALTER TABLE territorio DROP COLUMN nome"))


def downgrade() -> None:
    op.execute(
        text("ALTER TABLE territorio ADD COLUMN nome text CHECK (char_length(nome) <= 60)")
    )
