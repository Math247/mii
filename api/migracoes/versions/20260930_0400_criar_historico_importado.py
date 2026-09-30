"""criar historico importado

ID da revisao: 763afaec32e9
Revisa: 49c5a3ec6839
Criada em: 2026-09-30 04:00:00.000000+00:00

O historico que veio do Notion, em tabelas proprias.

Ele nao cabe em `designacao`, e forcar caberia mal: o Notion nao sabe
QUANDO cada par aconteceu nem EM QUE PARTE. Ele sabe duas coisas soltas,
e sao elas que entram aqui, cada uma na sua tabela:

- que A ja foi principal com B como ajudante (o checkbox marcado);
- quantas partes de cada tipo A fez como principal (a tabela da pagina).

As duas nao se derivam uma da outra -- no export, em 16 paginas os
marcados e a soma das contagens nem batem --, e por isso nao ha como
transformar uma na outra sem inventar dado. O Mii guarda o que o Notion
disse, do jeito que disse.

O nome `historico_importado` diz de onde a linha veio. Nada no sistema
grava aqui alem do importador: a partir da carga, o historico novo nasce
em `designacao`, com data e tipo. A pagina da irma soma as duas fontes.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "763afaec32e9"
down_revision: str | None = "49c5a3ec6839"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Cria as duas tabelas do historico importado."""
    op.execute("""
        CREATE TABLE historico_importado_par (
            -- RESTRICT, como em `designacao`: quem esta no historico nao
            -- pode ser apagada, venha o historico de onde vier.
            principal_id bigint NOT NULL
                REFERENCES pessoa (id) ON DELETE RESTRICT,
            ajudante_id bigint NOT NULL
                REFERENCES pessoa (id) ON DELETE RESTRICT,

            -- Um par por direcao, sem repetir. O checkbox do Notion so diz
            -- "ja aconteceu", nao quantas vezes.
            PRIMARY KEY (principal_id, ajudante_id),

            CONSTRAINT historico_importado_par_duas_pessoas
                CHECK (principal_id <> ajudante_id)
        )
    """)

    # A chave primaria serve a "quem ja foi ajudante de A". A pergunta
    # inversa ("de quem B ja foi ajudante") e a que a sugestao de duplas
    # vai fazer.
    op.execute("""
        CREATE INDEX historico_importado_par_por_ajudante
            ON historico_importado_par (ajudante_id)
    """)

    op.execute("""
        CREATE TABLE historico_importado_contagem (
            pessoa_id bigint NOT NULL
                REFERENCES pessoa (id) ON DELETE RESTRICT,
            tipo_de_parte_id bigint NOT NULL
                REFERENCES tipo_de_parte (id) ON DELETE RESTRICT,

            -- Maior que zero: a celula vazia do Notion e ausencia de
            -- linha, e nao uma linha com zero. Assim "nao ha contagem" tem
            -- um jeito so de ser escrito.
            quantidade integer NOT NULL
                CONSTRAINT historico_importado_contagem_positiva
                CHECK (quantidade > 0),

            PRIMARY KEY (pessoa_id, tipo_de_parte_id)
        )
    """)


def downgrade() -> None:
    """Remove as duas tabelas. Em producao, isto apaga a carga do Notion."""
    op.execute("DROP TABLE historico_importado_contagem")
    op.execute("DROP TABLE historico_importado_par")
