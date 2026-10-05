"""o territorio do dia: atribuicao sem dirigente

ID da revisao: d1e7f2b4a506
Revisa: c0d6e1a3f495
Criada em: 2026-10-06 10:00:00.000000+00:00

Na terca ha dois dirigentes que se alternam, e os dois usam o mesmo
territorio: ele e **do dia**, e nao de cada um. Nos dias com dirigente
fixo, a atribuicao fica sem `dirigente_id` e vale para todos os
dirigentes daquele dia. Nos demais (o fim de semana, em que o dirigente
muda a cada semana) continua por dirigente.

A unicidade passa a ser por dia e dirigente; o vazio conta como um so
(`COALESCE(..., 0)`), entao um dia tem no maximo um territorio do dia.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "d1e7f2b4a506"
down_revision: str | None = "c0d6e1a3f495"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for comando in (
        "ALTER TABLE atribuicao ALTER COLUMN dirigente_id DROP NOT NULL",
        "DROP INDEX atribuicao_uma_aberta",
        "CREATE UNIQUE INDEX atribuicao_uma_aberta ON atribuicao"
        " (dia_da_semana, COALESCE(dirigente_id, 0)) WHERE fim IS NULL",
    ):
        op.execute(text(comando))


def downgrade() -> None:
    # O territorio do dia passa a ser do primeiro dirigente cadastrado no dia.
    for comando in (
        "UPDATE atribuicao a SET dirigente_id = ("
        " SELECT min(pessoa_id) FROM dirigente_do_dia d"
        " WHERE d.dia_da_semana = a.dia_da_semana)"
        " WHERE a.dirigente_id IS NULL",
        "DELETE FROM atribuicao WHERE dirigente_id IS NULL",
        "DROP INDEX atribuicao_uma_aberta",
        "CREATE UNIQUE INDEX atribuicao_uma_aberta ON atribuicao"
        " (dirigente_id, dia_da_semana) WHERE fim IS NULL",
        "ALTER TABLE atribuicao ALTER COLUMN dirigente_id SET NOT NULL",
    ):
        op.execute(text(comando))
