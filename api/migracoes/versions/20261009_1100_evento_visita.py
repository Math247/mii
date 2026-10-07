"""a marca "visita do superintendente" no evento da semana

ID da revisao: d2f8b5a1c673
Revisa: c1e7a4d9b352
Criada em: 2026-10-09 11:00:00.000000+00:00

O dono cadastra a visita em Eventos, com a data, e o Territorio nao sabia. O evento
ganha uma marca explicita (`visita`), e nao a leitura da descricao livre, que um erro
de digitacao quebraria em silencio. O Territorio liga a visita sozinho na semana do
evento, e o Calendario mostra o superintendente nos dias dela (ADR 0015).
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "d2f8b5a1c673"
down_revision: str | None = "c1e7a4d9b352"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text("ALTER TABLE evento ADD COLUMN visita boolean NOT NULL DEFAULT false")
    )


def downgrade() -> None:
    op.execute(text("ALTER TABLE evento DROP COLUMN visita"))
