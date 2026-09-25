"""criar tabela sessao

ID da revisao: 04937881142d
Revisa: ffcdbb82289a
Criada em: 2026-09-25 20:19:00.000000+00:00

Guarda as sessoes abertas. E o que transforma "voce provou quem e agora"
em "o sistema lembra de voce nas proximas requisicoes".

A decisao que molda a tabela inteira esta na primeira coluna: guardamos o
**hash** do token, nunca o token. Se a tabela vazar, o atacante tem uma
lista de hashes SHA-256 de valores de 256 bits sorteados -- e nao ha o que
adivinhar ali. Guardar o token cru significaria que vazar esta tabela e
entregar todas as sessoes abertas, prontas para uso.

Repare que aqui um hash RAPIDO e o certo, e isso nao contradiz a escolha
do Argon2 para senha. Senha tem pouca entropia e precisa de um hash caro
para resistir a forca bruta; um token de 256 bits aleatorios nao tem o que
ser adivinhado, entao o hash so precisa ser irreversivel -- e precisa ser
rapido, porque ele roda em TODA requisicao autenticada.
"""

from collections.abc import Sequence

from alembic import op

# Identificadores que o Alembic usa para montar a corrente de migracoes.
# `down_revision` aponta para a migracao anterior; e o que garante que
# elas rodem sempre na mesma ordem, em qualquer banco.
revision: str = "04937881142d"
down_revision: str | None = "ffcdbb82289a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Cria a tabela de sessoes."""
    op.execute("""
        CREATE TABLE sessao (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

            -- SHA-256 do token, em hexadecimal: 64 caracteres fixos.
            -- UNIQUE cria o indice pelo qual toda requisicao autenticada
            -- vai procurar, e a busca por igualdade num indice tambem
            -- evita comparar segredo byte a byte em Python -- que seria
            -- um canal de tempo.
            token_hash text NOT NULL UNIQUE
                CHECK (length(token_hash) = 64),

            -- ON DELETE CASCADE: apagar um usuario apaga as sessoes
            -- dele. Sessao e estado derivado, nao historico -- diferente
            -- das designacoes, que na Fase 5 vao impedir o apagamento de
            -- uma irma justamente por serem historico.
            usuario_id bigint NOT NULL
                REFERENCES usuario(id) ON DELETE CASCADE,

            criada_em timestamptz NOT NULL DEFAULT now(),

            -- Toda sessao morre sozinha. Sessao sem prazo e uma chave
            -- que alguem copiou uma vez e usa para sempre.
            expira_em timestamptz NOT NULL,

            -- Preenchido no logout. E o que faz o logout valer do lado
            -- do SERVIDOR: apagar o cookie do navegador nao adianta
            -- nada contra quem ja copiou o valor.
            revogada_em timestamptz,

            -- De onde a sessao nasceu. Serve para investigar depois --
            -- "de onde veio a sessao que fez isso" -- e nao para
            -- validar: exigir que o IP nao mude quebraria o uso no
            -- celular, que troca de rede o tempo todo.
            ip inet
        )
    """)

    # Para achar (e revogar em massa) as sessoes de uma pessoa.
    op.execute("""
        CREATE INDEX sessao_por_usuario ON sessao (usuario_id)
    """)

    op.execute("""
        COMMENT ON TABLE sessao IS
            'Sessoes abertas. Guarda o hash do token, nunca o token.'
    """)


def downgrade() -> None:
    """Remove a tabela de sessoes.

    Derruba todo mundo que estiver logado. Inconveniente, nao destrutivo:
    sessao e estado derivado, e basta entrar de novo.
    """
    op.execute("DROP TABLE sessao")
