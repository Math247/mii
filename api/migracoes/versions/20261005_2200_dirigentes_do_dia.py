"""varios dirigentes por dia de campo

ID da revisao: a8b4c9e1d273
Revisa: f6d1a47c3b90
Criada em: 2026-10-05 22:00:00.000000+00:00

Na terca ha dois dirigentes que se alternam semana a semana, entao um dia
de campo pode ter mais de um dirigente fixo. O dirigente sai de
`dia_do_campo` (uma coluna) para `dirigente_do_dia` (uma linha por par
dia-pessoa). Quem alterna a cada semana e decisao da rodada, na parte
seguinte; aqui so se cadastra quem dirige o dia.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "a8b4c9e1d273"
down_revision: str | None = "f6d1a47c3b90"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for comando in (
        """
        CREATE TABLE dirigente_do_dia (
            dia_da_semana smallint NOT NULL
                REFERENCES dia_do_campo (dia_da_semana) ON DELETE CASCADE,
            pessoa_id bigint NOT NULL REFERENCES pessoa (id) ON DELETE RESTRICT,
            PRIMARY KEY (dia_da_semana, pessoa_id)
        )
        """,
        "INSERT INTO dirigente_do_dia (dia_da_semana, pessoa_id)"
        " SELECT dia_da_semana, dirigente_id FROM dia_do_campo"
        " WHERE dirigente_id IS NOT NULL",
        "ALTER TABLE dia_do_campo DROP COLUMN dirigente_id",
    ):
        op.execute(text(comando))


def downgrade() -> None:
    # Com dois dirigentes no mesmo dia, so um cabe na coluna antiga.
    for comando in (
        "ALTER TABLE dia_do_campo ADD COLUMN dirigente_id bigint"
        " REFERENCES pessoa (id) ON DELETE RESTRICT",
        "UPDATE dia_do_campo d SET dirigente_id = ("
        " SELECT min(pessoa_id) FROM dirigente_do_dia x"
        " WHERE x.dia_da_semana = d.dia_da_semana)",
        "DROP TABLE dirigente_do_dia",
    ):
        op.execute(text(comando))
