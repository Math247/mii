"""a rodada do campo: o que foi feito e o que cada dirigente tem em maos

ID da revisao: c0d6e1a3f495
Revisa: b9c5d0f2e384
Criada em: 2026-10-06 09:00:00.000000+00:00

Fase 6, parte 2. Como nas designacoes, o que falta numa rodada e
**derivado**: nao se guarda "territorio 5 pendente", guarda-se o que foi
feito, e o resto sai da conta.

- `rodada`: um ciclo em que todos os territorios sao feitos antes de
  qualquer um repetir. No maximo uma ativa (indice parcial). O estado
  `pausada` e da campanha (parte seguinte).
- `territorio_feito`: qual territorio, em qual rodada, quando e por quem.
  Um por territorio por rodada.
- `atribuicao`: o territorio que o dirigente tem em maos, num dia da
  semana, ate terminar. `fim` vazio = em andamento. Um aberto por
  dirigente e dia.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "c0d6e1a3f495"
down_revision: str | None = "b9c5d0f2e384"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for comando in (
        """
        CREATE TABLE rodada (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            inicio date NOT NULL,
            fim date,
            tipo text NOT NULL DEFAULT 'comum' CHECK (tipo IN ('comum')),
            estado text NOT NULL DEFAULT 'ativa'
                CHECK (estado IN ('ativa', 'pausada', 'encerrada')),
            criado_em timestamptz NOT NULL DEFAULT now(),
            CHECK (fim IS NULL OR fim >= inicio)
        )
        """,
        "CREATE UNIQUE INDEX rodada_uma_ativa ON rodada ((true)) WHERE estado = 'ativa'",
        """
        CREATE TABLE territorio_feito (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            rodada_id bigint NOT NULL REFERENCES rodada (id) ON DELETE RESTRICT,
            territorio_id bigint NOT NULL REFERENCES territorio (id) ON DELETE RESTRICT,
            data date NOT NULL,
            dirigente_id bigint NOT NULL REFERENCES pessoa (id) ON DELETE RESTRICT,
            criado_em timestamptz NOT NULL DEFAULT now(),
            UNIQUE (rodada_id, territorio_id)
        )
        """,
        """
        CREATE TABLE atribuicao (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            rodada_id bigint NOT NULL REFERENCES rodada (id) ON DELETE RESTRICT,
            territorio_id bigint NOT NULL REFERENCES territorio (id) ON DELETE RESTRICT,
            dirigente_id bigint NOT NULL REFERENCES pessoa (id) ON DELETE RESTRICT,
            dia_da_semana smallint NOT NULL CHECK (dia_da_semana BETWEEN 1 AND 7),
            inicio date NOT NULL,
            fim date,
            motivo_do_fim text
                CHECK (motivo_do_fim IN ('terminou', 'trocada', 'substituida')),
            CHECK (fim IS NULL OR fim >= inicio),
            CHECK ((fim IS NULL) = (motivo_do_fim IS NULL))
        )
        """,
        "CREATE UNIQUE INDEX atribuicao_uma_aberta ON atribuicao"
        " (dirigente_id, dia_da_semana) WHERE fim IS NULL",
    ):
        op.execute(text(comando))


def downgrade() -> None:
    for comando in (
        "DROP TABLE atribuicao",
        "DROP TABLE territorio_feito",
        "DROP TABLE rodada",
    ):
        op.execute(text(comando))
