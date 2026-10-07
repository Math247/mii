"""superintendente de circuito: uma marca no cadastro do irmao

ID da revisao: b9f4d6e2a813
Revisa: a8e3c5d1f702
Criada em: 2026-10-08 17:00:00.000000+00:00

O superintendente de circuito e **um** irmao, e so muda de quatro em quatro anos.
Em vez de escolhe-lo a cada visita, ele e uma marca no cadastro do irmao, como a de
dirigente do campo: a semana da visita o usa sozinha.

So irmao pode ser (CHECK, como a marca de dirigente), e so um de cada vez (indice
unico parcial). Passar a marca para outro irmao e feito pelo codigo, que tira a do
anterior na mesma transacao.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "b9f4d6e2a813"
down_revision: str | None = "a8e3c5d1f702"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text("ALTER TABLE pessoa ADD COLUMN superintendente boolean NOT NULL DEFAULT false")
    )
    op.execute(
        text(
            "ALTER TABLE pessoa ADD CONSTRAINT superintendente_e_irmao"
            " CHECK (NOT superintendente OR grupo = 'irmao')"
        )
    )
    op.execute(
        text("CREATE UNIQUE INDEX pessoa_um_superintendente ON pessoa ((true)) WHERE superintendente")
    )


def downgrade() -> None:
    op.execute(text("DROP INDEX pessoa_um_superintendente"))
    op.execute(text("ALTER TABLE pessoa DROP CONSTRAINT superintendente_e_irmao"))
    op.execute(text("ALTER TABLE pessoa DROP COLUMN superintendente"))
