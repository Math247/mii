"""Ponte entre o Alembic e a configuracao do Mii.

O Alembic executa este arquivo antes de qualquer migracao. A unica coisa
que ele precisa daqui e saber a qual banco se conectar.

Repare no que **nao** existe neste arquivo: nenhum modelo, nenhuma tabela
declarada em Python, nenhum `target_metadata`. Num projeto com ORM, o
Alembic compara os modelos com o banco e gera a migracao sozinho
(`alembic revision --autogenerate`). Aqui nao ha modelos: as migracoes
sao escritas a mao, em SQL, e o Alembic entra apenas como o mecanismo que
guarda quais ja rodaram e em que ordem.

Ou seja: usamos o Alembic como *controle de versao do esquema*, nao como
gerador de esquema.
"""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.config import config as config_mii

# Objeto de configuracao do proprio Alembic, vindo do alembic.ini.
config = context.config

# A URL de conexao NAO esta no alembic.ini, porque ela carrega a senha do
# banco e aquele arquivo e versionado. Ela e injetada aqui, em tempo de
# execucao, a partir das variaveis de ambiente -- o mesmo caminho que a
# aplicacao usa.
#
# Duas transformacoes na URL, e as duas tem motivo:
#
# 1. `postgresql://` -> `postgresql+psycopg://`
#    O psycopg usa a URL sem sufixo. O SQLAlchemy, diante de
#    `postgresql://` puro, escolhe o driver PADRAO dele, que ainda e o
#    psycopg2 -- a geracao anterior, que nao esta instalada aqui. O erro
#    resultante e `ModuleNotFoundError: No module named 'psycopg2'`, que
#    nao diz nada sobre a causa real. O sufixo `+psycopg` e como se pede
#    explicitamente a versao 3.
#
# 2. `%` -> `%%`
#    O Alembic passa esta string por um interpolador de configuracao, que
#    trata `%` como caractere especial. Uma senha contendo `%` -- bem
#    possivel, ja que o quote_plus do config.py produz sequencias como
#    `%40` -- quebraria a leitura com um erro de interpolacao sem relacao
#    aparente com senha.
url = config_mii.banco_url.replace("postgresql://", "postgresql+psycopg://", 1)
config.set_main_option("sqlalchemy.url", url.replace("%", "%%"))

# Configura o logging conforme o alembic.ini.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)


def migrar_sem_conexao() -> None:
    """Modo *offline*: imprime o SQL em vez de executa-lo.

    Util para revisar o que sera feito, ou para entregar o script a um
    administrador que aplicara a mudanca por fora.
    """
    context.configure(
        url=config.get_main_option("sqlalchemy.url"),
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def migrar_com_conexao() -> None:
    """Modo normal: conecta no banco e aplica as migracoes pendentes.

    O `poolclass=pool.NullPool` desliga o pool de conexoes de proposito.
    Migracao e um processo curto que roda, aplica e morre; manter um pool
    aberto so atrasaria o encerramento.
    """
    conectavel = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with conectavel.connect() as conexao:
        context.configure(connection=conexao)

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    migrar_sem_conexao()
else:
    migrar_com_conexao()
