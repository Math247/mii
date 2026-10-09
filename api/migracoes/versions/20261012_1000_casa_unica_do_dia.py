"""a casa que é a única saída do dia

ID da revisao: f2c7a5d9b364
Revisa: e1b6f4c8a253
Criada em: 2026-10-12 10:00:00.000000+00:00

No domingo há duas casas como variantes da mesma saída. Com uma delas há
duas saídas (o Domingo 1 e o Domingo 2); com a outra, só uma. Em vez de o
dono marcar "Sem saída" à mão no Domingo 1 toda vez que escolhe essa casa,
a saída ganha uma marca: quando ela é a escolhida no Calendário, as outras
posições do dia ficam sem saída. A regra é derivada na leitura, e nada é
gravado em `lugar_sem_saida`.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "f2c7a5d9b364"
down_revision: str | None = "e1b6f4c8a253"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text(
            "ALTER TABLE saida_de_campo"
            " ADD COLUMN unica_do_dia boolean NOT NULL DEFAULT false"
        )
    )


def downgrade() -> None:
    op.execute(text("ALTER TABLE saida_de_campo DROP COLUMN unica_do_dia"))
