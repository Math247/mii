"""criar tabela tentativa de login

ID da revisao: ffcdbb82289a
Revisa: 2b95d4bb597a
Criada em: 2026-09-25 19:11:41.623176+00:00

Registra cada tentativa de entrar no sistema. A tabela existe para
sustentar o limite de tentativas -- sem ela, o unico freio contra alguem
adivinhar a senha seria o custo do Argon2, e com 140 ms por tentativa e
cinquenta conexoes em paralelo isso da centenas de tentativas por
segundo, sem nenhum alarme tocando.

Por que uma TABELA, e nao um contador em memoria ou na linha do usuario:

- **Em memoria do processo** morreria a cada reinicio, e se um dia o
  uvicorn subir com mais de um worker cada processo teria o seu -- o
  limite efetivo viraria N vezes o configurado, em silencio.

- **Na linha do usuario** criaria dois problemas. Primeiro, so existiria
  para e-mail que existe, o que reintroduz por outra porta a diferenca de
  comportamento entre conta real e inexistente. Segundo, e pior aqui:
  viraria uma arma apontada para o proprio dono. Qualquer pessoa que
  saiba o e-mail dele erra a senha cinco vezes e o tranca para fora --
  possivelmente na noite em que ele precisa montar a escala.
"""

from collections.abc import Sequence

from alembic import op

# Identificadores que o Alembic usa para montar a corrente de migracoes.
# `down_revision` aponta para a migracao anterior; e o que garante que
# elas rodem sempre na mesma ordem, em qualquer banco.
revision: str = "ffcdbb82289a"
down_revision: str | None = "2b95d4bb597a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Cria a tabela de tentativas e os indices que as consultas usam."""
    op.execute("""
        CREATE TABLE tentativa_login (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

            -- Tipo nativo do PostgreSQL para endereco de rede. Aceita
            -- IPv4 e IPv6, valida o formato na gravacao e ocupa menos
            -- que o texto equivalente.
            --
            -- Este e o IP REAL de quem chamou, nao o do proxy. Como
            -- extrai-lo com seguranca e assunto do app/rede.py.
            ip inet NOT NULL,

            -- O e-mail tentado, ja normalizado. Guardado mesmo quando
            -- nao existe conta com ele -- e justamente por isso que o
            -- limite por IP cobre tambem o e-mail inexistente, e que o
            -- proprio bloqueio nao vira um oraculo de enumeracao.
            --
            -- E dado pessoal de terceiro quando alguem tenta entrar com
            -- o e-mail de outra pessoa. Por isso a limpeza periodica da
            -- tabela nao e so higiene de espaco: e reducao de exposicao.
            email text NOT NULL,

            momento timestamptz NOT NULL DEFAULT now(),

            sucesso boolean NOT NULL
        )
    """)

    # Os dois indices existem para as duas perguntas que o login faz, e
    # ambas sao "o que aconteceu nos ultimos N minutos". Por isso o
    # `momento DESC`: as linhas recentes ficam no inicio do indice, que e
    # exatamente por onde a consulta comeca a ler.
    op.execute("""
        CREATE INDEX tentativa_login_por_ip
            ON tentativa_login (ip, momento DESC)
    """)

    op.execute("""
        CREATE INDEX tentativa_login_por_email
            ON tentativa_login (email, momento DESC)
    """)

    op.execute("""
        COMMENT ON TABLE tentativa_login IS
            'Tentativas de entrar no sistema. Alimenta o limite de tentativas. Limpa periodicamente.'
    """)


def downgrade() -> None:
    """Remove a tabela de tentativas.

    Aqui o downgrade e realmente inofensivo: perder o historico de
    tentativas nao perde nada que o sistema precise para funcionar.
    Diferente da tabela de usuarios, cujo downgrade apaga contas.
    """
    op.execute("DROP TABLE tentativa_login")
