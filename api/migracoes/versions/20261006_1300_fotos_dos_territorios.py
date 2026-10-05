"""as fotos dos territorios

ID da revisao: a5c1d6f8e940
Revisa: f3a9b4d6c728
Criada em: 2026-10-06 13:00:00.000000+00:00

Uma foto por territorio e uma foto geral (o mapa com todos, numeros e
cores), guardadas no proprio Postgres (`bytea`): entram no backup, nao
pedem disco extra nem servico de arquivos. Sao poucas (31 no maximo) e
limitadas a 3 MB cada.

`territorio_id` vazio e a foto geral. O indice unico trata o vazio como
um valor so (`COALESCE(..., 0)`), entao ha no maximo uma foto por
territorio e uma geral.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "a5c1d6f8e940"
down_revision: str | None = "f3a9b4d6c728"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for comando in (
        """
        CREATE TABLE territorio_foto (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            territorio_id bigint REFERENCES territorio (id) ON DELETE CASCADE,
            tipo text NOT NULL CHECK (tipo IN ('image/jpeg', 'image/png', 'image/webp')),
            dados bytea NOT NULL CHECK (octet_length(dados) BETWEEN 1 AND 3145728),
            atualizada_em timestamptz NOT NULL DEFAULT now()
        )
        """,
        "CREATE UNIQUE INDEX territorio_foto_uma ON territorio_foto"
        " (COALESCE(territorio_id, 0))",
    ):
        op.execute(text(comando))


def downgrade() -> None:
    op.execute(text("DROP TABLE territorio_foto"))
