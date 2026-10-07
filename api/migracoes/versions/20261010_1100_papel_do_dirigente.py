"""papel do dirigente: so ve o proprio campo

ID da revisao: a4d2e8c6f913
Revisa: f1c7a3e9b250
Criada em: 2026-10-10 11:00:00.000000+00:00

O dirigente entra no Mii para ver os territorios das saidas que ele dirige, e
nada mais: nem a reuniao, nem o cadastro, nem o campo inteiro (ADR 0018). O
papel `dirigente` entra nas duas tabelas que guardam papel, no mesmo molde do
`territorio`. Nenhuma linha muda.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "a4d2e8c6f913"
down_revision: str | None = "f1c7a3e9b250"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_ANTES = "('administrador', 'consulta', 'territorio')"
_DEPOIS = "('administrador', 'consulta', 'territorio', 'dirigente')"


def _trocar(tabela: str, papeis: str) -> None:
    op.execute(text(f"ALTER TABLE {tabela} DROP CONSTRAINT {tabela}_papel_check"))
    op.execute(
        text(
            f"ALTER TABLE {tabela} ADD CONSTRAINT {tabela}_papel_check"
            f" CHECK (papel IN {papeis})"
        )
    )


def upgrade() -> None:
    for tabela in ("usuario", "convite"):
        _trocar(tabela, _DEPOIS)


def downgrade() -> None:
    # O `dirigente` e o papel MAIS restrito: trocar por `consulta` seria dar a
    # quem so via o proprio campo a congregacao inteira. Falhar fechado: a
    # conta e desativada (o dono a reativa, de proposito, com outro papel), e
    # os convites de dirigente somem. O papel muda so porque a restricao
    # antiga nao o admite; desativada, a conta nao entra com nenhum.
    op.execute(
        text(
            "UPDATE usuario SET papel = 'consulta', ativo = false"
            " WHERE papel = 'dirigente'"
        )
    )
    op.execute(text("DELETE FROM convite WHERE papel = 'dirigente'"))
    for tabela in ("usuario", "convite"):
        _trocar(tabela, _ANTES)
