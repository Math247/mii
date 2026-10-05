"""criar a tabela evento

ID da revisao: d4b27e8a19c3
Revisa: c3a91f0d52e7
Criada em: 2026-10-05 16:00:00.000000+00:00

Uma excecao na semana da reuniao: a reuniao mudou de dia, nao ha reuniao,
ou so ha uma etiqueta ("Visita do superintendente"). Semana sem linha
aqui e uma semana normal, na quarta.

A semana e identificada pela **quarta-feira** (a ancora), mesmo quando a
reuniao muda de dia. As designacoes continuam gravadas com a data real da
reuniao; a tabela so liga essa data a quarta da semana.

`tipo` e texto com CHECK, e nao ENUM, como o `papel` do usuario:
acrescentar um tipo e um ALTER TABLE trivial.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "d4b27e8a19c3"
down_revision: str | None = "c3a91f0d52e7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text(
            """
            CREATE TABLE evento (
                id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                -- A quarta-feira da semana. Uma excecao por semana.
                semana date NOT NULL UNIQUE
                    CHECK (extract(isodow FROM semana) = 3),
                tipo text NOT NULL
                    CHECK (tipo IN ('sem_reuniao', 'muda_dia', 'etiqueta')),
                -- O dia real da reuniao, so quando ela muda. Dentro da
                -- mesma semana (segunda a domingo) e diferente da quarta.
                dia date,
                descricao text CHECK (char_length(descricao) <= 120),
                criado_em timestamptz NOT NULL DEFAULT now(),
                CONSTRAINT dia_so_quando_muda CHECK ((tipo = 'muda_dia') = (dia IS NOT NULL)),
                CONSTRAINT dia_na_mesma_semana
                    CHECK (dia IS NULL OR (dia BETWEEN semana - 2 AND semana + 4 AND dia <> semana)),
                CONSTRAINT etiqueta_tem_descricao
                    CHECK (tipo <> 'etiqueta' OR coalesce(btrim(descricao), '') <> '')
            )
            """
        )
    )


def downgrade() -> None:
    op.execute(text("DROP TABLE evento"))
