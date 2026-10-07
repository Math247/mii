"""a conta de acesso e de uma pessoa do cadastro

ID da revisao: f1c7a3e9b250
Revisa: e3a9c6b2d814
Criada em: 2026-10-10 09:00:00.000000+00:00

Ate aqui `usuario` (quem entra no Mii) e `pessoa` (quem esta na escala) eram
duas coisas sem ligacao, de proposito: em setembro a conta era so do dono, e as
irmas nunca entrariam no sistema. Isso mudou (ADR 0017): os dirigentes vao
entrar para ver o proprio territorio e receber aviso, e o dono quer que a conta
**seja** a de um irmao ou irma do cadastro.

`usuario.pessoa_id` e UNIQUE (uma pessoa, uma conta) e anulavel so por um
motivo: as contas que ja existem ainda nao estao ligadas. O dono as liga na tela
de Usuarios, e uma migracao posterior torna a coluna NOT NULL. RESTRICT porque
apagar uma pessoa nao pode apagar, em silencio, a conta de alguem que entra no
sistema: a aplicacao recusa antes, e o banco segura quem fala direto com ele.

`convite.pessoa_id` diz para quem e o convite. CASCADE: um convite pendente para
uma pessoa apagada nao tem mais para quem ir. Os convites pendentes de antes
desta migracao nao dizem para quem sao, e expiram aqui, em vez de continuarem
aceitaveis por um caminho que deixou de existir.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "f1c7a3e9b250"
down_revision: str | None = "e3a9c6b2d814"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text(
            "ALTER TABLE usuario ADD COLUMN pessoa_id bigint"
            " CONSTRAINT usuario_pessoa_id_key UNIQUE"
            " REFERENCES pessoa (id) ON DELETE RESTRICT"
        )
    )
    op.execute(
        text(
            "ALTER TABLE convite ADD COLUMN pessoa_id bigint"
            " REFERENCES pessoa (id) ON DELETE CASCADE"
        )
    )
    op.execute(
        text(
            "UPDATE convite SET expira_em = now()"
            " WHERE usado_em IS NULL AND expira_em > now()"
        )
    )


def downgrade() -> None:
    op.execute(text("ALTER TABLE convite DROP COLUMN pessoa_id"))
    op.execute(text("ALTER TABLE usuario DROP COLUMN pessoa_id"))
