"""criar tabela usuario

ID da revisao: 2b95d4bb597a
Revisa:
Criada em: 2026-09-23 04:18:31.070400+00:00

Primeira migracao do projeto. Cria a tabela de quem OPERA o sistema --
nao a de irmas, que e outra coisa e vem na Fase 5.

O desenho seguiu a auditoria de seguranca feita antes de qualquer linha
de codigo existir. Cada decisao esta comentada no proprio SQL, porque
migracao e o lugar onde o erro custa mais caro: depois que ha dados, toda
correcao vira outra migracao, com risco e com janela de manutencao.
"""

from collections.abc import Sequence

from alembic import op

# Identificadores que o Alembic usa para montar a corrente de migracoes.
# `down_revision` aponta para a migracao anterior; e o que garante que
# elas rodem sempre na mesma ordem, em qualquer banco.
revision: str = "2b95d4bb597a"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Cria a tabela de usuarios do sistema."""
    op.execute("""
        CREATE TABLE usuario (
            -- Chave sequencial. O que ela revela (quantos usuarios
            -- existem, a ordem de criacao) nao tem valor aqui, porque
            -- nao ha endpoint publico que receba id de usuario.
            --
            -- E vale fixar o principio: identificador dificil de
            -- adivinhar NAO e controle de acesso. Quem trata UUID como
            -- protecao acaba deixando de escrever a verificacao de
            -- permissao, que e a protecao de verdade. Onde a
            -- imprevisibilidade e inegociavel e no token de sessao --
            -- id de linha e dado, id de sessao e credencial.
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

            -- Identidade de login. Guardado sempre em minusculas e sem
            -- espacos nas pontas; a normalizacao acontece na aplicacao,
            -- ANTES da consulta.
            --
            -- Por que nao normalizar na consulta, com lower(email): isso
            -- ignoraria o indice criado pelo UNIQUE e faria uma varredura
            -- de tabela inteira -- justamente no endpoint que e alvo de
            -- forca bruta.
            email text NOT NULL UNIQUE,

            -- Exibicao. Dado pessoal: o minimo necessario, nada mais.
            nome text NOT NULL,

            -- `text` e nao `varchar(n)`. No PostgreSQL os dois tem o
            -- mesmo desempenho e o mesmo armazenamento -- o limite nao
            -- compra nada e pode custar caro: `varchar(97)` cabe o
            -- Argon2 de hoje e estoura no dia em que o custo subir,
            -- porque m=131072 tem mais digitos que m=19456. O sintoma
            -- seria uma excecao no meio de um rehash silencioso, durante
            -- um login.
            senha_hash text NOT NULL,

            -- Papel, com o CHECK no banco em vez de ENUM: acrescentar um
            -- valor e um ALTER TABLE trivial, enquanto ENUM exige
            -- ALTER TYPE.
            --
            -- O DEFAULT e o papel de MENOR privilegio, de proposito.
            -- Seguranca se projeta para falhar fechado: quando a
            -- informacao falta, o sistema concede o minimo. Se o padrao
            -- fosse 'administrador', qualquer insercao futura que
            -- esquecesse o campo criaria um administrador em silencio.
            papel text NOT NULL DEFAULT 'consulta'
                CHECK (papel IN ('administrador', 'consulta')),

            -- Revogar acesso sem apagar historico. O login precisa
            -- consultar este campo -- conta desativada que continua
            -- entrando nao esta desativada.
            --
            -- Mas a resposta para conta inativa tem de ser IDENTICA a de
            -- senha errada. "Sua conta foi desativada" confirma ao
            -- atacante que aquele e-mail existe.
            ativo boolean NOT NULL DEFAULT true,

            criado_em timestamptz NOT NULL DEFAULT now(),

            -- O campo que quase todo projeto esquece.
            --
            -- Cenario: a senha vaza, o dono troca a senha -- e a sessao
            -- que o atacante ja abriu continua viva, porque trocar senha
            -- nao toca em cookie nenhum. Ele segue dentro do sistema
            -- DEPOIS da correcao.
            --
            -- Com esta coluna, a validacao de sessao compara
            -- `sessao.criada_em > usuario.senha_alterada_em` e derruba
            -- tudo que e anterior a troca. Barata agora, cara depois.
            senha_alterada_em timestamptz NOT NULL DEFAULT now(),

            -- Ultima linha de defesa contra erro da aplicacao: impede
            -- que uma senha em texto puro, ou um hash de outro
            -- algoritmo, entre na tabela por um script distraido.
            --
            -- Usa starts_with em vez de LIKE de proposito: LIKE exigiria
            -- um `%` no padrao, e `%` tem significado especial no
            -- caminho que leva esta string ate o banco.
            CONSTRAINT senha_hash_e_argon2id
                CHECK (starts_with(senha_hash, '$argon2id$'))
        )
    """)

    op.execute("""
        COMMENT ON TABLE usuario IS
            'Quem opera o sistema. Nao confundir com as irmas da escala.'
    """)


def downgrade() -> None:
    """Remove a tabela de usuarios.

    Escrever o downgrade e obrigatorio mesmo quando parece obvio: e o que
    permite voltar atras quando uma migracao se revela errada.

    Repare no que ele significa aqui: derrubar esta tabela apaga todos os
    usuarios e suas senhas. Em desenvolvimento e trivial; em producao,
    seria perda de dado. Um downgrade correto nao e um downgrade seguro
    -- ele apenas desfaz o que a migracao fez.
    """
    op.execute("DROP TABLE usuario")
