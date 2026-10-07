"""as semanas do campo que o dono fechou

ID da revisao: e3a9c6b2d814
Revisa: d2f8b5a1c673
Criada em: 2026-10-09 14:00:00.000000+00:00

"Fechar a semana" (ADR 0016) e o passo em que o dono diz, de cada territorio em maos,
se continua, se terminou ou se volta para a fila. Guarda-se so **que a semana foi
fechada** (a segunda-feira dela): o aviso "a semana anterior ainda esta em aberto"
precisa saber isso, porque um territorio que continua atravessa semanas e, olhando
so as atribuicoes, nao se distingue de uma semana esquecida.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "e3a9c6b2d814"
down_revision: str | None = "d2f8b5a1c673"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text(
            """
            CREATE TABLE semana_fechada (
                segunda date PRIMARY KEY CHECK (extract(isodow FROM segunda) = 1),
                fechada_em timestamptz NOT NULL DEFAULT now()
            )
            """
        )
    )


def downgrade() -> None:
    op.execute(text("DROP TABLE semana_fechada"))
