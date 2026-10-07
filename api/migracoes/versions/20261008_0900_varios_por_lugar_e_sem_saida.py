"""varios territorios por lugar, e a marca "sem saida nesta semana"

ID da revisao: f7d2b9e3a481
Revisa: e6c1a8d4f927
Criada em: 2026-10-08 09:00:00.000000+00:00

Duas necessidades do campo, ditas pelo dono em 07/10/2026:

1. No fim de semana uma saida pode levar mais de um territorio na mesma
   semana. O indice `atribuicao_uma_aberta` garantia um so por lugar (dia e
   posicao); ele sai, e fica um indice comum so para a consulta. Quem decide
   quando substituir e quando acrescentar e o codigo (`campo.atribuir`).
2. Em algumas semanas uma saida nao acontece (o domingo do morro). Nao e
   `saida_de_campo.ativa`, que e permanente: e uma marca **por data**. Guarda-se o
   **lugar** (data e posicao), e nao a saida, porque as casas do domingo sao
   variantes do mesmo lugar. O dia da semana sai da data.

O downgrade fecha, como `substituida`, o que passar de um por lugar (fica o de
maior id) antes de recriar o indice unico.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "f7d2b9e3a481"
down_revision: str | None = "e6c1a8d4f927"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(text("DROP INDEX atribuicao_uma_aberta"))
    op.execute(
        text(
            "CREATE INDEX atribuicao_abertas_do_lugar"
            " ON atribuicao (dia_da_semana, posicao) WHERE fim IS NULL"
        )
    )
    op.execute(
        text(
            """
            CREATE TABLE lugar_sem_saida (
                data date NOT NULL,
                posicao smallint NOT NULL CHECK (posicao BETWEEN 1 AND 9),
                criado_em timestamptz NOT NULL DEFAULT now(),
                PRIMARY KEY (data, posicao)
            )
            """
        )
    )


def downgrade() -> None:
    op.execute(text("DROP TABLE lugar_sem_saida"))
    op.execute(text("DROP INDEX atribuicao_abertas_do_lugar"))
    # Quem passa de um por lugar volta a ser um: fica a mais nova.
    op.execute(
        text(
            """
            UPDATE atribuicao
            SET fim = GREATEST(CURRENT_DATE, inicio), motivo_do_fim = 'substituida'
            WHERE fim IS NULL AND id NOT IN (
                SELECT max(id) FROM atribuicao WHERE fim IS NULL
                GROUP BY dia_da_semana, posicao, COALESCE(dirigente_id, 0)
            )
            """
        )
    )
    op.execute(
        text(
            "CREATE UNIQUE INDEX atribuicao_uma_aberta"
            " ON atribuicao (dia_da_semana, posicao, COALESCE(dirigente_id, 0))"
            " WHERE fim IS NULL"
        )
    )
