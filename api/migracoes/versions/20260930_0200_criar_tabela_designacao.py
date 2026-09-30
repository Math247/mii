"""criar tabela designacao

ID da revisao: 49c5a3ec6839
Revisa: f60032e2bebe
Criada em: 2026-09-30 02:00:00.000000+00:00

A tabela que substitui a matriz de checkboxes do Notion. Ela guarda so o
fato -- nesta data, nesta parte, esta foi a principal e esta a ajudante.
"Quem ja fez com quem", a contagem por tipo e a ultima parte de cada irma
sao CALCULADOS a partir daqui, em tempo de leitura, e nunca guardados.

E essa a virada do projeto inteiro: cadastrar uma irma nova e inserir uma
linha em `pessoa`, e nada mais. Nao ha 30 checkboxes para acrescentar em
30 paginas, porque nao ha checkbox guardado em lugar nenhum.

O historico importado do Notion nao entra aqui. Ele nao tem data nem tipo
por par, e forca-lo nesta tabela exigiria colunas opcionais que so valem
para ele. Vira tabela propria na parte da carga inicial.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "49c5a3ec6839"
down_revision: str | None = "f60032e2bebe"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Cria a tabela de designacoes."""
    op.execute("""
        CREATE TABLE designacao (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

            -- A data da reuniao, e nao "a quarta-feira": o CLAUDE.md pede
            -- que o esquema nao fixe o dia da semana. Nada aqui confere
            -- que a data cai numa quarta.
            data date NOT NULL,

            tipo_de_parte_id bigint NOT NULL
                REFERENCES tipo_de_parte (id) ON DELETE RESTRICT,

            -- RESTRICT nas duas: uma irma que aparece no historico nao
            -- pode ser apagada. A regra mora no banco para nao depender
            -- de o codigo lembrar dela -- e e ela que faz o "desativar,
            -- nunca apagar" deixar de ser convencao e virar garantia.
            principal_id bigint NOT NULL
                REFERENCES pessoa (id) ON DELETE RESTRICT,
            ajudante_id bigint NOT NULL
                REFERENCES pessoa (id) ON DELETE RESTRICT,

            criado_em timestamptz NOT NULL DEFAULT now(),

            CONSTRAINT designacao_papeis_diferentes
                CHECK (principal_id <> ajudante_id)
        )
    """)

    # "Ninguem faz duas partes na mesma reuniao" NAO tem restricao aqui, e
    # vale explicar por que. A regra cruza duas colunas (a pessoa pode
    # estar como principal numa linha e como ajudante em outra), e um
    # UNIQUE nao alcanca isso. Os caminhos no banco seriam uma restricao
    # EXCLUDE com extensoes (btree_gist, e arrays de bigint, que o gist nao
    # indexa sem mais uma) ou um gatilho. Os dois custam mais do que valem
    # aqui: a semana e sempre gravada inteira, numa transacao so, com a
    # data travada -- e a validacao acontece nesse ponto unico. Esta e a
    # excecao consciente a "a regra mora no banco".

    # A pagina da irma pergunta "o que esta pessoa ja fez", como principal
    # e como ajudante. Sem estes indices, cada abertura de pagina leria a
    # tabela inteira.
    op.execute("CREATE INDEX designacao_por_principal ON designacao (principal_id)")
    op.execute("CREATE INDEX designacao_por_ajudante ON designacao (ajudante_id)")

    # Reabrir uma semana e buscar pela data.
    op.execute("CREATE INDEX designacao_por_data ON designacao (data)")


def downgrade() -> None:
    """Remove a tabela. Em producao, isto apaga o historico inteiro."""
    op.execute("DROP TABLE designacao")
