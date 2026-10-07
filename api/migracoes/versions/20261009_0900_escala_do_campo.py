"""a escala do campo: quem dirige e qual a casa, por data

ID da revisao: c1e7a4d9b352
Revisa: b9f4d6e2a813
Criada em: 2026-10-09 09:00:00.000000+00:00

O dono monta os dirigentes do mes de uma vez, olhando o calendario, e hoje isso
nao fica gravado em lugar nenhum: o "quem dirige" da mensagem de segunda e um
select que se perde ao fechar a tela.

A escala e guardada por **lugar** (data e posicao), como `lugar_sem_saida`, e nao
na `atribuicao`: ela existe antes do territorio (o mes e montado quando ainda nao
ha atribuicao), e uma saida de fim de semana pode levar varios territorios com um
dirigente so. `saida_id` e a casa do domingo (a variante escolhida naquela data).

Linha vazia nao existe: quem nao tem dirigente nem casa tem a linha apagada.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "c1e7a4d9b352"
down_revision: str | None = "b9f4d6e2a813"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text(
            """
            CREATE TABLE escala_do_campo (
                data date NOT NULL,
                posicao smallint NOT NULL CHECK (posicao BETWEEN 1 AND 9),
                dirigente_id integer REFERENCES pessoa (id) ON DELETE RESTRICT,
                saida_id integer REFERENCES saida_de_campo (id) ON DELETE CASCADE,
                criado_em timestamptz NOT NULL DEFAULT now(),
                PRIMARY KEY (data, posicao),
                CONSTRAINT escala_nao_vazia
                    CHECK (dirigente_id IS NOT NULL OR saida_id IS NOT NULL)
            )
            """
        )
    )


def downgrade() -> None:
    op.execute(text("DROP TABLE escala_do_campo"))
