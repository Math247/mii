"""quadras do territorio e a enquete do dirigente

ID da revisao: d9a5e3b7c142
Revisa: c8f4d2a6b931
Criada em: 2026-10-11 09:00:00.000000+00:00

Tres coisas que andam juntas (ADR 0020):

1. `territorio.quadras`: quantas quadras o territorio tem (1 = A, 2 = A e B...).
2. `atribuicao.quadras_feitas` e `quadras_em_parte`: o estado de cada quadra do
   territorio em maos, pelo indice (0 = A). Mora na atribuicao pelo mesmo motivo
   da nota: atravessa as semanas enquanto o territorio continua e recomeca
   vazio quando ele e dado de novo. Pendente e o que nao esta em nenhuma das
   duas listas; o CHECK impede a mesma quadra nas duas.
3. `relato_do_campo`: a resposta do dirigente a enquete do dia. UNIQUE por
   atribuicao e data: e isso que a torna impossivel de editar depois (quem
   corrige e o administrador, na nota). `dia_do_campo.hora_da_enquete` e a hora
   em que o Mii pergunta, por dia (nada fixo no codigo).
4. `aviso_enviado.tipo`: a mesma tabela passa a registrar tambem a enquete, para
   nao mandar duas vezes. A chave primaria ganha o tipo.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "d9a5e3b7c142"
down_revision: str | None = "c8f4d2a6b931"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text(
            "ALTER TABLE territorio"
            " ADD COLUMN quadras smallint NOT NULL DEFAULT 1"
            " CHECK (quadras BETWEEN 1 AND 26)"
        )
    )
    op.execute(
        text(
            "ALTER TABLE atribuicao"
            " ADD COLUMN quadras_feitas smallint[] NOT NULL DEFAULT '{}',"
            " ADD COLUMN quadras_em_parte smallint[] NOT NULL DEFAULT '{}',"
            " ADD CONSTRAINT quadras_sem_repeticao"
            " CHECK (NOT (quadras_feitas && quadras_em_parte))"
        )
    )
    op.execute(
        text(
            "ALTER TABLE dia_do_campo"
            " ADD COLUMN hora_da_enquete smallint NOT NULL DEFAULT 12"
            " CHECK (hora_da_enquete BETWEEN 0 AND 23)"
        )
    )
    op.execute(
        text(
            """
            CREATE TABLE relato_do_campo (
                id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                atribuicao_id bigint NOT NULL
                    REFERENCES atribuicao (id) ON DELETE CASCADE,
                data date NOT NULL,
                resposta text NOT NULL
                    CHECK (resposta IN ('terminou', 'continua', 'sem_campo')),
                quadras_feitas smallint[] NOT NULL DEFAULT '{}',
                quadras_em_parte smallint[] NOT NULL DEFAULT '{}',
                pessoa_id bigint REFERENCES pessoa (id) ON DELETE SET NULL,
                respondido_em timestamptz NOT NULL DEFAULT now(),
                UNIQUE (atribuicao_id, data)
            )
            """
        )
    )
    op.execute(
        text(
            "ALTER TABLE aviso_enviado"
            " ADD COLUMN tipo text NOT NULL DEFAULT 'vespera'"
            " CHECK (tipo IN ('vespera', 'enquete')),"
            " DROP CONSTRAINT aviso_enviado_pkey,"
            " ADD PRIMARY KEY (pessoa_id, data, tipo)"
        )
    )


def downgrade() -> None:
    op.execute(
        text(
            "DELETE FROM aviso_enviado WHERE tipo <> 'vespera'"
        )
    )
    op.execute(
        text(
            "ALTER TABLE aviso_enviado DROP CONSTRAINT aviso_enviado_pkey,"
            " DROP COLUMN tipo, ADD PRIMARY KEY (pessoa_id, data)"
        )
    )
    op.execute(text("DROP TABLE relato_do_campo"))
    op.execute(text("ALTER TABLE dia_do_campo DROP COLUMN hora_da_enquete"))
    op.execute(
        text(
            "ALTER TABLE atribuicao DROP CONSTRAINT quadras_sem_repeticao,"
            " DROP COLUMN quadras_feitas, DROP COLUMN quadras_em_parte"
        )
    )
    op.execute(text("ALTER TABLE territorio DROP COLUMN quadras"))
