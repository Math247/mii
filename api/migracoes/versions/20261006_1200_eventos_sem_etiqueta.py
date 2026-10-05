"""eventos sem etiqueta: a descricao vale para os dois tipos

ID da revisao: f3a9b4d6c728
Revisa: e2f8a3c5b617
Criada em: 2026-10-06 12:00:00.000000+00:00

"Visita do superintendente" e, na pratica, mudar a reuniao de dia. O tipo
`etiqueta` nao mudava nada e sai; a descricao passa a ser um opcional de
`muda_dia` e de `sem_reuniao`. Etiquetas ja cadastradas sao apagadas: eram
so texto, sem efeito na reuniao.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "f3a9b4d6c728"
down_revision: str | None = "e2f8a3c5b617"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for comando in (
        "DELETE FROM evento WHERE tipo = 'etiqueta'",
        "ALTER TABLE evento DROP CONSTRAINT etiqueta_tem_descricao",
        "ALTER TABLE evento DROP CONSTRAINT evento_tipo_check",
        "ALTER TABLE evento ADD CONSTRAINT evento_tipo_check"
        " CHECK (tipo IN ('sem_reuniao', 'muda_dia'))",
    ):
        op.execute(text(comando))


def downgrade() -> None:
    for comando in (
        "ALTER TABLE evento DROP CONSTRAINT evento_tipo_check",
        "ALTER TABLE evento ADD CONSTRAINT evento_tipo_check"
        " CHECK (tipo IN ('sem_reuniao', 'muda_dia', 'etiqueta'))",
        "ALTER TABLE evento ADD CONSTRAINT etiqueta_tem_descricao"
        " CHECK (tipo <> 'etiqueta' OR coalesce(btrim(descricao), '') <> '')",
    ):
        op.execute(text(comando))
