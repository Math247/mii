"""feito liga a atribuicao: o dia em que pegou deixa de ser inferido

ID da revisao: e6c1a8d4f927
Revisa: d5b8f2a6c391
Criada em: 2026-10-07 15:00:00.000000+00:00

O relatorio do territorio mostra quando cada um foi pego e quando foi
entregue. A entrega esta no feito (`territorio_feito.data`); a pegada, no
inicio da atribuicao que ele fechou. Ate aqui nao havia ligacao gravada entre
as duas, e o relatorio a inferia pela data. Para corrigir um registro (mudar o
dia em que pegou) a inferencia nao serve: a ligacao passa a ser gravada.

`atribuicao_id` e opcional (um feito lancado sem atribuicao continua valendo) e
sai sozinho se a atribuicao for apagada. A carga dos feitos que ja existem usa a
mesma regra que o relatorio usava: o mesmo territorio, com o fim na data do
feito; na duvida, a atribuicao de inicio mais recente, e cada atribuicao serve a
um feito so. O que nao casar fica sem ligacao, e o relatorio diz "nao
registrado".
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "e6c1a8d4f927"
down_revision: str | None = "d5b8f2a6c391"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text(
            "ALTER TABLE territorio_feito"
            " ADD COLUMN atribuicao_id bigint REFERENCES atribuicao(id)"
            " ON DELETE SET NULL"
        )
    )
    # Cada atribuicao serve a um feito so, e o banco garante.
    op.execute(
        text(
            "CREATE UNIQUE INDEX territorio_feito_atribuicao"
            " ON territorio_feito (atribuicao_id) WHERE atribuicao_id IS NOT NULL"
        )
    )
    op.execute(
        text(
            """
            UPDATE territorio_feito f SET atribuicao_id = escolhido.atribuicao
            FROM (
                -- Passo 2: se dois feitos escolheram a mesma atribuicao, fica
                -- o de menor id.
                SELECT DISTINCT ON (atribuicao) atribuicao, feito
                FROM (
                    -- Passo 1: cada feito escolhe a atribuicao de inicio mais
                    -- recente que terminou na data dele.
                    SELECT DISTINCT ON (f2.id) f2.id AS feito, a.id AS atribuicao
                    FROM territorio_feito f2
                    JOIN atribuicao a
                      ON a.territorio_id = f2.territorio_id
                     AND a.fim = f2.data
                     AND a.inicio <= f2.data
                     AND a.motivo_do_fim IN ('terminou', 'trocada')
                    WHERE f2.rodada_id IS NULL
                    ORDER BY f2.id, a.inicio DESC, a.id DESC
                ) por_feito
                ORDER BY atribuicao, feito
            ) escolhido
            WHERE f.id = escolhido.feito
            """
        )
    )


def downgrade() -> None:
    op.execute(text("DROP INDEX territorio_feito_atribuicao"))
    op.execute(text("ALTER TABLE territorio_feito DROP COLUMN atribuicao_id"))
