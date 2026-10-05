"""a campanha do campo

ID da revisao: e2f8a3c5b617
Revisa: d1e7f2b4a506
Criada em: 2026-10-06 11:00:00.000000+00:00

Uma campanha dura um ou dois meses. Ao comecar, a rodada em andamento
**pausa** e uma rodada nova (do tipo campanha) comeca do zero; os
territorios que os dirigentes tinham em maos sao **interrompidos**. Ao
acabar, a rodada da campanha se encerra e a pausada **volta de onde
parou**: o que foi feito nela continua feito.

- `rodada.tipo` ganha `campanha`;
- `atribuicao.motivo_do_fim` ganha `interrompida`;
- `campanha`: no maximo uma ativa; guarda a rodada que pausou.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "e2f8a3c5b617"
down_revision: str | None = "d1e7f2b4a506"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for comando in (
        "ALTER TABLE rodada DROP CONSTRAINT rodada_tipo_check",
        "ALTER TABLE rodada ADD CONSTRAINT rodada_tipo_check"
        " CHECK (tipo IN ('comum', 'campanha'))",
        "ALTER TABLE atribuicao DROP CONSTRAINT atribuicao_motivo_do_fim_check",
        "ALTER TABLE atribuicao ADD CONSTRAINT atribuicao_motivo_do_fim_check"
        " CHECK (motivo_do_fim IN ('terminou', 'trocada', 'substituida', 'interrompida'))",
        """
        CREATE TABLE campanha (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            nome text CHECK (char_length(nome) <= 80),
            inicio date NOT NULL,
            fim_previsto date NOT NULL,
            fim date,
            estado text NOT NULL DEFAULT 'ativa'
                CHECK (estado IN ('ativa', 'encerrada')),
            rodada_pausada_id bigint REFERENCES rodada (id) ON DELETE RESTRICT,
            criado_em timestamptz NOT NULL DEFAULT now(),
            CHECK (fim_previsto > inicio),
            CHECK (fim IS NULL OR fim >= inicio)
        )
        """,
        "CREATE UNIQUE INDEX campanha_uma_ativa ON campanha ((true)) WHERE estado = 'ativa'",
    ):
        op.execute(text(comando))


def downgrade() -> None:
    for comando in (
        "DROP TABLE campanha",
        "DELETE FROM atribuicao WHERE motivo_do_fim = 'interrompida'",
        "ALTER TABLE atribuicao DROP CONSTRAINT atribuicao_motivo_do_fim_check",
        "ALTER TABLE atribuicao ADD CONSTRAINT atribuicao_motivo_do_fim_check"
        " CHECK (motivo_do_fim IN ('terminou', 'trocada', 'substituida'))",
        "DELETE FROM territorio_feito WHERE rodada_id IN"
        " (SELECT id FROM rodada WHERE tipo = 'campanha')",
        "DELETE FROM atribuicao WHERE rodada_id IN"
        " (SELECT id FROM rodada WHERE tipo = 'campanha')",
        "DELETE FROM rodada WHERE tipo = 'campanha'",
        "ALTER TABLE rodada DROP CONSTRAINT rodada_tipo_check",
        "ALTER TABLE rodada ADD CONSTRAINT rodada_tipo_check CHECK (tipo IN ('comum'))",
    ):
        op.execute(text(comando))
