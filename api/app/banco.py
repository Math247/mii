"""Conversa com o PostgreSQL.

Por enquanto a conexao e aberta e fechada a cada uso, com SQL escrito a
mao. E o suficiente para provar que os dois containers se enxergam, e tem
a vantagem de deixar visivel o que normalmente fica escondido.

Na Parte 3 isto sera substituido por um pool de conexoes e por um ORM
(SQLAlchemy), que reaproveita conexoes e traduz tabelas em classes.
"""

import psycopg

from .config import config


def versao_do_banco() -> str:
    """Pergunta ao banco qual e a versao dele.

    Serve como prova de conexao: se esta funcao responde, entao a rede
    entre os containers existe, o usuario e a senha estao certos e o
    banco aceitou a conexao.

    O `with` garante que a conexao seja fechada mesmo se der erro no meio.
    Conexao de banco e recurso caro e limitado; esquecer de fechar e uma
    das formas mais comuns de derrubar um sistema em producao.
    """
    with (
        psycopg.connect(config.banco_url, connect_timeout=5) as conexao,
        conexao.cursor() as cursor,
    ):
        # O cursor e por onde o SQL vai e os resultados voltam.
        cursor.execute("SELECT version()")
        linha = cursor.fetchone()

    if linha is None:  # nao deve acontecer, mas o tipo permite
        raise RuntimeError("o banco respondeu sem conteudo")

    return str(linha[0])
