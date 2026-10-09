"""anciao: uma marca no cadastro do irmao

ID da revisao: b5e8d2f9a164
Revisa: a4d7c1e8f053
Criada em: 2026-10-14 10:00:00.000000+00:00

Anciao e uma marca no cadastro do irmao, como a de dirigente do campo e a de
superintendente: o irmao pode ser salvo so com ela, sem parte nenhuma e sem
entrar em fila nem em escala. Diferente do superintendente, **pode haver varios**,
entao nao ha indice unico.

So irmao pode ser (CHECK, como as outras marcas).
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "b5e8d2f9a164"
down_revision: str | None = "a4d7c1e8f053"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text("ALTER TABLE pessoa ADD COLUMN anciao boolean NOT NULL DEFAULT false")
    )
    op.execute(
        text(
            "ALTER TABLE pessoa ADD CONSTRAINT anciao_e_irmao"
            " CHECK (NOT anciao OR grupo = 'irmao')"
        )
    )


def downgrade() -> None:
    op.execute(text("ALTER TABLE pessoa DROP CONSTRAINT anciao_e_irmao"))
    op.execute(text("ALTER TABLE pessoa DROP COLUMN anciao"))
