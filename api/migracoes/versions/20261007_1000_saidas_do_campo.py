"""as saidas do campo: a fila continua no lugar da rodada

ID da revisao: c4a9e1d7b625
Revisa: b7d2e9a31c54
Criada em: 2026-10-07 10:00:00.000000+00:00

ADR 0010. A rodada sai do modelo, e cada saida do campo passa a dizer, **como
dado**, quais territorios aceita:

- `saida_de_campo`: um dia da semana e uma posicao nele (domingo 1 e domingo 2).
  Varias saidas no mesmo dia e posicao sao **variantes**, e o dono escolhe uma a
  cada semana (a casa onde a saida 2 do domingo acontece). O `modo` diz como ler
  a lista: `todos_menos` (todos, menos os da lista) ou `somente` (so os da lista).
- `saida_territorio`: a lista de territorios da saida.
- `atribuicao` ganha a saida e a posicao, e o indice de unicidade passa a ser por
  dia, posicao e dirigente: o domingo tem duas saidas abertas ao mesmo tempo.
- `atribuicao.rodada_id` e `territorio_feito.rodada_id` passam a aceitar vazio.
  O que a rodada guardou fica como historia, e **nada novo a usa**: o que nasce
  agora tem a rodada vazia. Como a fila so le o que tem a rodada vazia, ela
  comeca zerada, sem apagar nada.
- `territorio_feito` perde a unicidade por rodada: com a rodada vazia, o mesmo
  territorio e feito de novo, e de novo.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "c4a9e1d7b625"
down_revision: str | None = "b7d2e9a31c54"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for comando in (
        """
        CREATE TABLE saida_de_campo (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            dia_da_semana smallint NOT NULL CHECK (dia_da_semana BETWEEN 1 AND 7),
            posicao smallint NOT NULL DEFAULT 1 CHECK (posicao BETWEEN 1 AND 9),
            nome text NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 40),
            modo text NOT NULL CHECK (modo IN ('todos_menos', 'somente')),
            ativa boolean NOT NULL DEFAULT true,
            criado_em timestamptz NOT NULL DEFAULT now(),
            UNIQUE (dia_da_semana, posicao, nome)
        )
        """,
        """
        CREATE TABLE saida_territorio (
            saida_id bigint NOT NULL REFERENCES saida_de_campo (id) ON DELETE CASCADE,
            territorio_id bigint NOT NULL REFERENCES territorio (id) ON DELETE RESTRICT,
            PRIMARY KEY (saida_id, territorio_id)
        )
        """,
        "ALTER TABLE atribuicao ADD COLUMN saida_id bigint"
        " REFERENCES saida_de_campo (id) ON DELETE RESTRICT",
        "ALTER TABLE atribuicao ADD COLUMN posicao smallint NOT NULL DEFAULT 1",
        "ALTER TABLE atribuicao ALTER COLUMN rodada_id DROP NOT NULL",
        "DROP INDEX atribuicao_uma_aberta",
        "CREATE UNIQUE INDEX atribuicao_uma_aberta ON atribuicao"
        " (dia_da_semana, posicao, COALESCE(dirigente_id, 0)) WHERE fim IS NULL",
        "ALTER TABLE territorio_feito ALTER COLUMN rodada_id DROP NOT NULL",
        "ALTER TABLE territorio_feito"
        " DROP CONSTRAINT territorio_feito_rodada_id_territorio_id_key",
        "CREATE INDEX territorio_feito_ultima_vez ON territorio_feito"
        " (territorio_id, data DESC, id DESC) WHERE rodada_id IS NULL",
    ):
        op.execute(text(comando))


def downgrade() -> None:
    # O modelo antigo exige rodada e uma atribuicao por dia. O que nasceu sem
    # rodada nao tem onde morar nele e sai; as saidas cadastradas tambem.
    for comando in (
        "DROP INDEX territorio_feito_ultima_vez",
        "DELETE FROM territorio_feito WHERE rodada_id IS NULL",
        "ALTER TABLE territorio_feito ADD CONSTRAINT"
        " territorio_feito_rodada_id_territorio_id_key UNIQUE (rodada_id, territorio_id)",
        "ALTER TABLE territorio_feito ALTER COLUMN rodada_id SET NOT NULL",
        "DELETE FROM atribuicao WHERE rodada_id IS NULL",
        "ALTER TABLE atribuicao ALTER COLUMN rodada_id SET NOT NULL",
        "DROP INDEX atribuicao_uma_aberta",
        "CREATE UNIQUE INDEX atribuicao_uma_aberta ON atribuicao"
        " (dia_da_semana, COALESCE(dirigente_id, 0)) WHERE fim IS NULL",
        "ALTER TABLE atribuicao DROP COLUMN posicao",
        "ALTER TABLE atribuicao DROP COLUMN saida_id",
        "DROP TABLE saida_territorio",
        "DROP TABLE saida_de_campo",
    ):
        op.execute(text(comando))
