"""o dirigente que vai ao relatório, quando o dia tem mais de um

ID da revisao: e1b6f4c8a253
Revisa: d9a5e3b7c142
Criada em: 2026-10-12 09:00:00.000000+00:00

Um dia de campo pode ter dois dirigentes fixos que dirigem juntos. Na
mensagem de segunda e no Calendário vão os dois, mas o relatório de
território guarda um nome só (`territorio_feito.dirigente_id`). O dono diz
uma vez, no cadastro do dia, qual deles vai ao relatório, e o Fechar a
semana deixa de perguntar. O índice único parcial garante que só um fixo
de cada dia tem a marca.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "e1b6f4c8a253"
down_revision: str | None = "d9a5e3b7c142"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for comando in (
        "ALTER TABLE dirigente_do_dia"
        " ADD COLUMN vai_ao_relatorio boolean NOT NULL DEFAULT false",
        "CREATE UNIQUE INDEX dirigente_do_dia_um_no_relatorio"
        " ON dirigente_do_dia (dia_da_semana) WHERE vai_ao_relatorio",
    ):
        op.execute(text(comando))


def downgrade() -> None:
    op.execute(text("DROP INDEX dirigente_do_dia_um_no_relatorio"))
    op.execute(text("ALTER TABLE dirigente_do_dia DROP COLUMN vai_ao_relatorio"))
