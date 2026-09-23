"""${message}

ID da revisao: ${up_revision}
Revisa: ${down_revision | comma,n}
Criada em: ${create_date}
"""

from collections.abc import Sequence

from alembic import op

# Identificadores que o Alembic usa para montar a corrente de migracoes.
# `down_revision` aponta para a migracao anterior; e o que garante que
# elas rodem sempre na mesma ordem, em qualquer banco.
revision: str = ${repr(up_revision)}
down_revision: str | None = ${repr(down_revision)}
branch_labels: str | Sequence[str] | None = ${repr(branch_labels)}
depends_on: str | Sequence[str] | None = ${repr(depends_on)}


def upgrade() -> None:
    """Aplica a mudanca."""
    op.execute("""
    """)


def downgrade() -> None:
    """Desfaz a mudanca.

    Escreva sempre, mesmo que pareca desnecessario: e o que permite
    voltar atras quando uma migracao se revela errada em producao.
    """
    op.execute("""
    """)
