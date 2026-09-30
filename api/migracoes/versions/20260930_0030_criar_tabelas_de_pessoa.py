"""criar tabelas de pessoa

ID da revisao: f60032e2bebe
Revisa: 04937881142d
Criada em: 2026-09-30 00:30:00.000000+00:00

Primeira migracao do dominio. Cria as pessoas da escala, os tipos de
parte e a ligacao entre os dois ("partes que pode fazer").

A tabela se chama `pessoa`, e nao `irma`, por uma decisao do dono: no
futuro ele quer cadastrar tambem irmaos, para outros tipos de designacao.
Renomear uma tabela com o sistema em uso e uma migracao arriscada; dar o
nome certo agora nao custa nada. A tela continua dizendo "Irmas" -- o
banco so nao precisa mentir sobre o que guarda.

O que NAO entra, de proposito: coluna de sexo, de tipo de pessoa, de
reuniao. Os irmaos ainda nao chegaram, e coluna sem regra que a use e
futuro construido antes da hora.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "f60032e2bebe"
down_revision: str | None = "04937881142d"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Cria pessoa, tipo_de_parte e pessoa_pode_fazer."""
    op.execute("""
        CREATE TABLE pessoa (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

            -- Sem UNIQUE, de proposito: duas irmas podem ter o mesmo
            -- nome. A tela avisa quando o nome ja existe, mas nao
            -- impede -- o sistema sinaliza, nunca bloqueia.
            --
            -- Os dois CHECK repetem o que a API ja valida. E defesa em
            -- profundidade, como no `usuario`: um script distraido que
            -- escreva direto no banco nao consegue gravar um nome vazio
            -- nem um texto de um megabyte. O nome da tabela vai no nome
            -- da restricao porque e ele que aparece na mensagem de erro,
            -- e "nome_nao_vazio" sozinho nao diria de qual tabela.
            nome text NOT NULL
                CONSTRAINT pessoa_nome_nao_vazio CHECK (btrim(nome) <> '')
                CONSTRAINT pessoa_nome_curto CHECK (char_length(nome) <= 100),

            -- Quem so ajuda nunca e principal. Nao ha "partes que pode
            -- fazer" para ela: a lista de partes restringe quem conduz.
            so_ajudante boolean NOT NULL DEFAULT false,

            -- Desativar tira da escala; apagar, nunca. Quando existirem
            -- designacoes, a chave estrangeira delas sera ON DELETE
            -- RESTRICT, e o banco passa a impedir o apagamento de quem
            -- aparece no historico.
            ativa boolean NOT NULL DEFAULT true,

            criado_em timestamptz NOT NULL DEFAULT now()
        )
    """)

    op.execute("""
        COMMENT ON TABLE pessoa IS
            'Quem faz parte da escala. Nao confundir com usuario, que e quem opera o sistema.'
    """)

    op.execute("""
        CREATE TABLE tipo_de_parte (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

            -- Uma tabela, e nao um CHECK com os quatro nomes. O
            -- CLAUDE.md diz que outros tipos de designacao vao chegar;
            -- com tabela, um tipo novo e um INSERT, sem deploy.
            nome text NOT NULL UNIQUE
                CONSTRAINT tipo_de_parte_nome_nao_vazio CHECK (btrim(nome) <> ''),

            -- A ordem em que aparecem na tela, que e a da reuniao. Nao
            -- da para confiar na ordem do `id`: um tipo inserido depois
            -- pode precisar aparecer no meio.
            ordem integer NOT NULL,

            -- Tipo que deixou de existir sai das telas, mas continua
            -- aqui, porque designacoes antigas apontam para ele.
            ativo boolean NOT NULL DEFAULT true
        )
    """)

    # Os quatro tipos do piloto. Entram pela migracao, e nao por uma tela
    # de cadastro, porque sao parte do esquema: sem eles o sistema nao
    # funciona, e todo banco novo precisa nascer com eles.
    op.execute("""
        INSERT INTO tipo_de_parte (nome, ordem) VALUES
            ('Iniciando conversas', 1),
            ('Cultivando o interesse', 2),
            ('Explicando suas crenças', 3),
            ('Fazendo discípulos', 4)
    """)

    op.execute("""
        CREATE TABLE pessoa_pode_fazer (
            -- CASCADE aqui e o certo: "o que ela pode fazer" e um
            -- atributo da pessoa, e nao faz sentido sobreviver a ela.
            pessoa_id bigint NOT NULL
                REFERENCES pessoa (id) ON DELETE CASCADE,

            -- RESTRICT: um tipo em uso nao pode sumir. Tipo que sai de
            -- cena e desativado.
            tipo_de_parte_id bigint NOT NULL
                REFERENCES tipo_de_parte (id) ON DELETE RESTRICT,

            -- A chave composta e o que impede marcar o mesmo tipo duas
            -- vezes para a mesma pessoa.
            PRIMARY KEY (pessoa_id, tipo_de_parte_id)
        )
    """)

    # A chave primaria ja indexa (pessoa_id, tipo_de_parte_id), o que
    # serve para "o que esta pessoa pode fazer". A pergunta inversa --
    # "quem pode fazer esta parte", que a sugestao de duplas vai fazer --
    # nao usa aquele indice, porque a coluna vem em segundo lugar.
    op.execute("""
        CREATE INDEX pessoa_pode_fazer_por_tipo
            ON pessoa_pode_fazer (tipo_de_parte_id)
    """)


def downgrade() -> None:
    """Remove as tres tabelas, na ordem inversa das dependencias.

    Em producao, isto apaga o cadastro inteiro. O downgrade existe para
    desfazer uma migracao errada em desenvolvimento, nao para ser rodado
    num banco com dados de verdade.
    """
    op.execute("DROP TABLE pessoa_pode_fazer")
    op.execute("DROP TABLE tipo_de_parte")
    op.execute("DROP TABLE pessoa")
