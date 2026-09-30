"""criar tabela ausencia

ID da revisao: e10dfc2b35f2
Revisa: 763afaec32e9
Criada em: 2026-09-30 18:00:00.000000+00:00

As ausencias de cada pessoa: de uma data a outra, as duas inclusivas.
Enquanto ela esta ausente, a sugestao nao a escolhe; na escolha manual, a
tela avisa e aceita -- o sistema sinaliza, nunca bloqueia.

O que NAO entra, de proposito: o motivo. Uma ausencia pode ser por saude,
e isso e dado sensivel que o sistema nao precisa para decidir nada. Dado
que nao se guarda nao vaza.

Pode haver varias ausencias por pessoa, e elas podem se sobrepor: juntar
duas ausencias que se tocam seria o sistema reescrever o que o dono
cadastrou, e a pergunta que importa -- "ela esta ausente nesta data?" --
tem a mesma resposta com uma ou com duas.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "e10dfc2b35f2"
down_revision: str | None = "763afaec32e9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Cria a tabela de ausencias."""
    op.execute("""
        CREATE TABLE ausencia (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            -- CASCADE, como em `pessoa_pode_fazer`: a ausencia e um
            -- atributo da pessoa, e nao faz sentido sobreviver a ela. (Pessoa
            -- nao se apaga, se desativa; o CASCADE so diz o que aconteceria.)
            pessoa_id bigint NOT NULL
                REFERENCES pessoa (id) ON DELETE CASCADE,
            inicio date NOT NULL,
            fim date NOT NULL,
            criado_em timestamptz NOT NULL DEFAULT now(),
            -- Repete o que a API ja valida, como os CHECK de `pessoa`: um
            -- script distraido nao grava uma ausencia que termina antes de
            -- comecar, e que nunca cobriria data nenhuma.
            CONSTRAINT ausencia_fim_depois_do_inicio CHECK (fim >= inicio)
        )
    """)
    # Um indice so, na ordem em que as duas leituras pedem as linhas: as
    # ausencias de uma pessoa, em ordem de inicio. Serve a pagina da irma
    # e o ORDER BY da conta do periodo continuo. A pergunta "quem esta
    # ausente nesta data?" le as ausencias que ainda nao terminaram, que
    # sao poucas; um indice so para ela custaria escrita sem ganho.
    op.execute("""
        CREATE INDEX ausencia_por_pessoa_e_inicio
            ON ausencia (pessoa_id, inicio, fim)
    """)


def downgrade() -> None:
    """Remove a tabela. Em producao, isto apaga as ausencias cadastradas."""
    op.execute("DROP TABLE ausencia")
