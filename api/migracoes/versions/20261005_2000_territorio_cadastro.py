"""cadastro do territorio: territorios, dirigentes e dias do campo

ID da revisao: e5c38a02f6b1
Revisa: d4b27e8a19c3
Criada em: 2026-10-05 20:00:00.000000+00:00

Fase 6, parte 1. Nada de rodada ainda: so o que ela vai consultar.

- `territorio`: o numero (1 a 30 hoje, mas o banco nao fixa o teto), nome
  e cor opcionais. Nao se apaga: territorio sai de uso com `ativo`.
- `pessoa.dirigente`: marca em quem dirige o campo. So irmao, e o banco
  garante com um CHECK.
- `dia_do_campo`: o dirigente fixo do dia (1 = segunda, ISO). Sabado e
  domingo nao entram: o dono informa a cada registro.
- `preferencia_do_dia`: a lista ordenada de territorios preferidos do dia;
  posicao 1 e a mais preferida.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "e5c38a02f6b1"
down_revision: str | None = "d4b27e8a19c3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for comando in (
        "ALTER TABLE pessoa ADD COLUMN dirigente boolean NOT NULL DEFAULT false",
        "ALTER TABLE pessoa ADD CONSTRAINT dirigente_e_irmao"
        " CHECK (NOT dirigente OR grupo = 'irmao')",
        """
        CREATE TABLE territorio (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            numero integer NOT NULL UNIQUE CHECK (numero > 0),
            nome text CHECK (char_length(nome) <= 60),
            cor text CHECK (char_length(cor) <= 30),
            ativo boolean NOT NULL DEFAULT true,
            criado_em timestamptz NOT NULL DEFAULT now()
        )
        """,
        """
        CREATE TABLE dia_do_campo (
            dia_da_semana smallint PRIMARY KEY CHECK (dia_da_semana BETWEEN 1 AND 7),
            dirigente_id bigint REFERENCES pessoa (id) ON DELETE RESTRICT
        )
        """,
        """
        CREATE TABLE preferencia_do_dia (
            dia_da_semana smallint NOT NULL CHECK (dia_da_semana BETWEEN 1 AND 7),
            posicao smallint NOT NULL CHECK (posicao > 0),
            territorio_id bigint NOT NULL REFERENCES territorio (id) ON DELETE RESTRICT,
            PRIMARY KEY (dia_da_semana, posicao),
            UNIQUE (dia_da_semana, territorio_id)
        )
        """,
    ):
        op.execute(text(comando))


def downgrade() -> None:
    for comando in (
        "DROP TABLE preferencia_do_dia",
        "DROP TABLE dia_do_campo",
        "DROP TABLE territorio",
        "ALTER TABLE pessoa DROP CONSTRAINT dirigente_e_irmao",
        "ALTER TABLE pessoa DROP COLUMN dirigente",
    ):
        op.execute(text(comando))
