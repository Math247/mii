"""marcar substituta na designacao

ID da revisao: 669e7ac7f0e0
Revisa: e10dfc2b35f2
Criada em: 2026-09-30 20:00:00.000000+00:00

Numa semana, uma irma designada nao pode fazer a parte, e outra a
substitui. O registro guarda quem de fato fez -- e, agora, se ela so
cobriu. Uma marca por papel, porque a principal pode ser a substituta, a
ajudante pode ser, ou as duas.

A marca muda uma coisa so: a fila. A participacao de quem cobriu nao
conta para o rodizio, e a posicao dela na fila fica onde estava ("ja que
foi substituicao, nao e justo retira-la", nas palavras do dono). O par
com ela conta como feito, porque aconteceu, e a contagem de partes conta,
porque ela fez a parte.

Quem foi substituida volta para a fila sozinha: ela sai do registro, e a
fila e calculada do historico. Por isso nao ha coluna para ela.

As colunas nascem com DEFAULT false: toda designacao que ja existe foi
feita por quem estava designada, e continua valendo como era.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "669e7ac7f0e0"
down_revision: str | None = "e10dfc2b35f2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Acrescenta as duas marcas de substituta."""
    op.execute("""
        ALTER TABLE designacao
            ADD COLUMN principal_substituta boolean NOT NULL DEFAULT false,
            ADD COLUMN ajudante_substituta boolean NOT NULL DEFAULT false
    """)


def downgrade() -> None:
    """Remove as marcas. As designacoes ficam, e a fila volta a conta-las."""
    op.execute("""
        ALTER TABLE designacao
            DROP COLUMN principal_substituta,
            DROP COLUMN ajudante_substituta
    """)
