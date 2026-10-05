"""cor do territorio em hexadecimal e dias de campo configuraveis

ID da revisao: f6d1a47c3b90
Revisa: e5c38a02f6b1
Criada em: 2026-10-05 21:00:00.000000+00:00

- A cor do territorio deixa de ser texto livre: e um codigo `#rrggbb`, que
  a tela escolhe num seletor de cor. Nenhum territorio tinha cor ainda.
- `dia_do_campo.ativo`: o dono diz quais dias da semana tem campo (hoje
  nao ha na segunda, mas pode passar a haver). Desligar um dia guarda o
  dirigente e as preferencias, para voltar como estavam.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "f6d1a47c3b90"
down_revision: str | None = "e5c38a02f6b1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for comando in (
        "UPDATE territorio SET cor = NULL WHERE cor !~ '^#[0-9a-fA-F]{6}$'",
        "UPDATE territorio SET cor = lower(cor) WHERE cor IS NOT NULL",
        "ALTER TABLE territorio ADD CONSTRAINT cor_hexadecimal"
        " CHECK (cor IS NULL OR cor ~ '^#[0-9a-f]{6}$')",
        "ALTER TABLE dia_do_campo ADD COLUMN ativo boolean NOT NULL DEFAULT true",
    ):
        op.execute(text(comando))


def downgrade() -> None:
    for comando in (
        "ALTER TABLE dia_do_campo DROP COLUMN ativo",
        "ALTER TABLE territorio DROP CONSTRAINT cor_hexadecimal",
    ):
        op.execute(text(comando))
