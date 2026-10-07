"""a nota do territorio em maos: ate onde ele foi feito

ID da revisao: c8f4d2a6b931
Revisa: b7e3c1f5a842
Criada em: 2026-10-10 15:00:00.000000+00:00

Um territorio pode continuar de uma semana para a outra, e quem o pega de novo
precisa saber ate onde ele ja foi feito. A nota mora na **atribuicao**, e nao no
territorio: a atribuicao e exatamente "este territorio em maos neste lugar, do
inicio ao fim". Assim a nota atravessa as semanas sozinha, e a proxima vez que o
territorio for dado (uma atribuicao nova) comeca sem nota. A da vez anterior
continua guardada na atribuicao terminada.

`nota_por` e de quem escreveu por ultimo, para a tela dizer quem anotou. SET
NULL: apagar a pessoa nao apaga a nota.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "c8f4d2a6b931"
down_revision: str | None = "b7e3c1f5a842"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text(
            "ALTER TABLE atribuicao"
            " ADD COLUMN nota text CHECK (char_length(nota) BETWEEN 1 AND 500),"
            " ADD COLUMN nota_em timestamptz,"
            " ADD COLUMN nota_por bigint REFERENCES pessoa (id) ON DELETE SET NULL"
        )
    )


def downgrade() -> None:
    op.execute(
        text(
            "ALTER TABLE atribuicao DROP COLUMN nota, DROP COLUMN nota_em,"
            " DROP COLUMN nota_por"
        )
    )
