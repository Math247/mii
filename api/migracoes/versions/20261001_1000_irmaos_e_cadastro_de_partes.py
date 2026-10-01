"""irmaos e cadastro de partes

ID da revisao: b0efb20d5766
Revisa: 669e7ac7f0e0
Criada em: 2026-10-01 10:00:00.000000+00:00

Entram os irmaos. Eles fazem as partes deles sozinhos, sempre; as irmas
fazem em dupla. Tres mudancas, todas para o cadastro:

- **cada pessoa pertence a um grupo**, irma ou irmao. Ate aqui toda pessoa
  era irma, e o DEFAULT diz exatamente isso sobre as linhas que existem;
- **cada parte diz para quem e**: irmas, irmaos ou os dois. Duas colunas
  booleanas com um CHECK de que ao menos uma vale, e nao um texto com tres
  valores: o estado "parte que ninguem pode fazer" fica impossivel, e as
  consultas perguntam `t.para_irmaos` em vez de comparar texto;
- **as partes de irmaos pertencem a uma fila**. "Quem faz Discurso faz
  Explicando" e regra do dono, e o rodizio da Parte 22 tera duas filas de
  irmaos: Leitura, e Discurso com Explicando. A fila e guardada como o id
  de uma parte que a representa (`fila_dos_irmaos`); sem valor, a parte e
  a propria fila. Assim nao ha nome magico no banco, e uma parte nova
  nasce com fila propria sem precisar de nada.

A Leitura da Biblia e a primeira parte da semana, a unica com lugar fixo
(decisao do dono). Ela e reconhecida pela coluna `primeira`, e nao pelo
nome: renomear a parte nao pode desfazer a regra. Um indice unico parcial
garante que so uma parte e a primeira, e um CHECK, que ela nunca fica
desativada nem fechada aos irmaos: "o sistema sempre tem de ter Leitura
da Biblia", nas palavras do dono.

Por que Leitura e Discurso entram aqui, e nao pela tela de cadastro: o
sistema precisa reconhece-las -- a Leitura por ser a primeira, o Discurso
pela fila que divide com Explicando. Como as quatro partes do piloto, elas
sao parte do esquema.

**A premissa**: o banco de partida tem as quatro partes do piloto, e
nenhuma chamada "Leitura da Biblia" ou "Discurso". Se a premissa falhar, a
migracao para com uma mensagem que diz o que fazer, em vez de um erro de
indice -- e, como o DDL do PostgreSQL e transacional, nada fica pela
metade.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "b0efb20d5766"
down_revision: str | None = "669e7ac7f0e0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Cria o grupo da pessoa, o "para quem" das partes, e as partes novas."""
    op.execute("""
        ALTER TABLE pessoa
            ADD COLUMN grupo text NOT NULL DEFAULT 'irma'
                CONSTRAINT pessoa_grupo_valido CHECK (grupo IN ('irma', 'irmao')),
            -- "So ajudante" so existe em dupla. Repete o que a API ja recusa,
            -- como os outros CHECK de `pessoa`.
            ADD CONSTRAINT pessoa_so_ajudante_e_de_irma
                CHECK (grupo = 'irma' OR NOT so_ajudante)
    """)
    op.execute("""
        ALTER TABLE tipo_de_parte
            ADD COLUMN para_irmas boolean NOT NULL DEFAULT true,
            ADD COLUMN para_irmaos boolean NOT NULL DEFAULT false,
            ADD CONSTRAINT tipo_de_parte_para_alguem
                CHECK (para_irmas OR para_irmaos),
            -- RESTRICT, como as outras chaves para `tipo_de_parte`: parte
            -- nao se apaga, se desativa.
            ADD COLUMN fila_dos_irmaos bigint
                REFERENCES tipo_de_parte (id) ON DELETE RESTRICT,
            ADD COLUMN primeira boolean NOT NULL DEFAULT false,
            -- O mesmo teto do nome de pessoa. Antes nao havia, porque nenhum
            -- nome de parte vinha de fora.
            ADD CONSTRAINT tipo_de_parte_nome_curto CHECK (char_length(nome) <= 100),
            -- Repete o que a API recusa, como os outros CHECK: um script
            -- distraido nao tira a Leitura de cena.
            ADD CONSTRAINT tipo_de_parte_primeira_sempre_de_irmaos
                CHECK (NOT primeira OR (ativo AND para_irmaos))
    """)
    # O UNIQUE (nome) que ja existe distingue "Discurso" de "discurso". Para
    # quem le o seletor, sao a mesma parte cadastrada duas vezes.
    op.execute("""
        CREATE UNIQUE INDEX tipo_de_parte_nome_sem_caixa
            ON tipo_de_parte (lower(btrim(nome)))
    """)
    op.execute("""
        CREATE UNIQUE INDEX tipo_de_parte_uma_primeira
            ON tipo_de_parte (primeira) WHERE primeira
    """)

    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM tipo_de_parte
                 WHERE lower(nome) IN ('leitura da bíblia', 'discurso')
            ) THEN
                RAISE EXCEPTION 'ja existe uma parte chamada Leitura da Biblia ou'
                    ' Discurso; renomeie-a antes de migrar';
            END IF;
        END
        $$
    """)
    op.execute("""
        INSERT INTO tipo_de_parte (nome, ordem, para_irmas, para_irmaos, primeira)
        VALUES ('Leitura da Bíblia', 0, false, true, true)
    """)
    op.execute("""
        INSERT INTO tipo_de_parte (nome, ordem, para_irmas, para_irmaos)
        SELECT 'Discurso', max(ordem) + 1, false, true FROM tipo_de_parte
    """)
    # Explicando suas crencas e a mesma parte das irmas, aberta tambem aos
    # irmaos, na fila do Discurso. Encontrada pelo nome que a migracao das
    # pessoas lhe deu: e o unico momento em que o nome e a identidade.
    # Sem o FOUND, um nome diferente faria o UPDATE afetar zero linhas e a
    # migracao terminar "com sucesso" -- sem a regra do Discurso com
    # Explicando, que so existe por causa dele.
    op.execute("""
        DO $$
        BEGIN
            UPDATE tipo_de_parte
               SET para_irmaos = true,
                   fila_dos_irmaos = (
                       SELECT id FROM tipo_de_parte WHERE nome = 'Discurso'
                   )
             WHERE nome = 'Explicando suas crenças';
            IF NOT FOUND THEN
                RAISE EXCEPTION 'a parte Explicando suas crencas nao foi encontrada';
            END IF;
        END
        $$
    """)


def downgrade() -> None:
    """Desfaz tudo. Em producao, apaga os irmaos e as partes so deles.

    Os irmaos saem antes das colunas: sem o grupo, eles virariam irmas.

    Saem **todas** as partes que nao sao de irmas, e nao so as duas que a
    migracao criou, nem pelo nome: depois do upgrade, o dono pode ter
    renomeado a Leitura ou criado outra parte de irmaos. Sem a coluna
    `para_irmas`, qualquer uma delas viraria, calada, uma parte de irmas no
    seletor delas. As partes dos dois grupos ficam, e voltam a ser so de
    irmas, que e o que eram.

    Se alguma dessas partes ja tiver semana registrada, a chave da designacao
    e RESTRICT, e o downgrade falha em vez de apagar historico.
    """
    op.execute("DELETE FROM pessoa WHERE grupo = 'irmao'")
    op.execute("""
        DELETE FROM pessoa_pode_fazer
         WHERE tipo_de_parte_id IN (SELECT id FROM tipo_de_parte WHERE NOT para_irmas)
    """)
    op.execute("UPDATE tipo_de_parte SET fila_dos_irmaos = NULL")
    op.execute("DELETE FROM tipo_de_parte WHERE NOT para_irmas")
    op.execute("DROP INDEX tipo_de_parte_uma_primeira")
    op.execute("DROP INDEX tipo_de_parte_nome_sem_caixa")
    op.execute("""
        ALTER TABLE tipo_de_parte
            DROP CONSTRAINT tipo_de_parte_primeira_sempre_de_irmaos,
            DROP CONSTRAINT tipo_de_parte_nome_curto,
            DROP COLUMN primeira,
            DROP COLUMN fila_dos_irmaos,
            DROP CONSTRAINT tipo_de_parte_para_alguem,
            DROP COLUMN para_irmaos,
            DROP COLUMN para_irmas
    """)
    op.execute("""
        ALTER TABLE pessoa
            DROP CONSTRAINT pessoa_so_ajudante_e_de_irma,
            DROP COLUMN grupo
    """)
