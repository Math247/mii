"""semana da visita: o superintendente, e territorios pausados

ID da revisao: a8e3c5d1f702
Revisa: f7d2b9e3a481
Criada em: 2026-10-08 15:00:00.000000+00:00

Na semana da visita do superintendente o campo funciona de outro jeito: o dono
poe a mao os territorios que quiser em cada dia, e o dirigente de tudo e o
superintendente. E uma chave que se liga e se desliga, como a campanha: a tabela
`visita` guarda quem e o superintendente e quando a visita comecou e acabou, e so
pode haver uma ativa.

Ao ligar, o que estava em maos ou e terminado (feito de verdade) ou fica
**pausado** para depois da visita. Pausar nao fecha a atribuicao: ela continua
aberta, com o mesmo `inicio` (e portanto o mesmo "pegou" do relatorio), so que
`pausada`, e o campo a ignora enquanto isso. Nao ha `visita_id` na atribuicao:
ao ligar tudo o que havia foi terminado ou pausado, entao ao desligar toda aberta
que nao esta pausada e da visita.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "a8e3c5d1f702"
down_revision: str | None = "f7d2b9e3a481"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text("ALTER TABLE atribuicao ADD COLUMN pausada boolean NOT NULL DEFAULT false")
    )
    op.execute(
        text(
            """
            CREATE TABLE visita (
                id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                superintendente_id bigint NOT NULL
                    REFERENCES pessoa(id) ON DELETE RESTRICT,
                inicio date NOT NULL,
                fim date,
                estado text NOT NULL CHECK (estado IN ('ativa', 'encerrada')),
                criado_em timestamptz NOT NULL DEFAULT now(),
                CHECK (fim IS NULL OR fim >= inicio),
                CHECK ((estado = 'ativa') = (fim IS NULL))
            )
            """
        )
    )
    op.execute(
        text("CREATE UNIQUE INDEX visita_uma_ativa ON visita ((true)) WHERE estado = 'ativa'")
    )


def downgrade() -> None:
    # O que estava pausado volta a valer antes de a coluna sair.
    op.execute(text("UPDATE atribuicao SET pausada = false"))
    op.execute(text("DROP TABLE visita"))
    op.execute(text("ALTER TABLE atribuicao DROP COLUMN pausada"))
