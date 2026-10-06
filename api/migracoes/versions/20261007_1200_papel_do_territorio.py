"""papel do territorio: um terceiro papel, que altera so o campo

ID da revisao: d5b8f2a6c391
Revisa: c4a9e1d7b625
Criada em: 2026-10-07 12:00:00.000000+00:00

Os irmaos que cuidam do territorio precisam gravar nas telas do campo e so
ver as da reuniao. O papel `territorio` entra nas duas tabelas que guardam
papel: `usuario` (quem ja tem conta) e `convite` (quem vai ter).

A restricao e trocada, e nenhuma linha muda: quem e `administrador` ou
`consulta` continua sendo.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "d5b8f2a6c391"
down_revision: str | None = "c4a9e1d7b625"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for tabela in ("usuario", "convite"):
        op.execute(text(f"ALTER TABLE {tabela} DROP CONSTRAINT {tabela}_papel_check"))
        op.execute(
            text(
                f"ALTER TABLE {tabela} ADD CONSTRAINT {tabela}_papel_check"
                " CHECK (papel IN ('administrador', 'consulta', 'territorio'))"
            )
        )


def downgrade() -> None:
    # Quem tem o papel novo volta ao de menor privilegio, em vez de a
    # restricao antiga recusar o desfazer por haver linha que ela nao admite.
    for tabela in ("usuario", "convite"):
        op.execute(text(f"UPDATE {tabela} SET papel = 'consulta' WHERE papel = 'territorio'"))
        op.execute(text(f"ALTER TABLE {tabela} DROP CONSTRAINT {tabela}_papel_check"))
        op.execute(
            text(
                f"ALTER TABLE {tabela} ADD CONSTRAINT {tabela}_papel_check"
                " CHECK (papel IN ('administrador', 'consulta'))"
            )
        )
