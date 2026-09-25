"""Acesso ao PostgreSQL, através de um pool de conexões.

Até aqui, cada chamada abria uma conexão e fechava. Era tolerável enquanto
o único endereço que consultava o banco era o `/saude/pronto`, chamado de
quinze em quinze segundos pelo health check.

Com um endpoint de login exposto, deixa de ser. Abrir conexão é caro — há
autenticação, alocação de memória no servidor e uma viagem de rede antes
de qualquer consulta — e o PostgreSQL aceita um número limitado delas (o
padrão é 100). Uma rajada de tentativas de login abriria uma conexão por
tentativa e esgotaria esse limite.

E repare no que esgotar o limite significa: **a aplicação inteira cai
junto**, inclusive o `/saude`, porque não sobra conexão nem para o health
check. O orquestrador então reinicia o processo, que sobe e é derrubado de
novo. O ataque não precisou acertar uma senha sequer.

O pool inverte isso. Ele mantém um punhado de conexões abertas e as
empresta; quem chega e não encontra nenhuma livre **espera na fila** em
vez de abrir mais uma. O limite deixa de ser uma parede e vira uma
represa.

O SQL continua escrito à mão, com consulta parametrizada. Não há ORM neste
projeto: veja o CLAUDE.md.
"""

from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
from psycopg_pool import ConnectionPool

from .config import config

# Quantas conexões o pool mantém.
#
# `min_size=1` deixa uma conexão pronta, para que o primeiro pedido depois
# de um período ocioso não pague o custo de abrir.
#
# `max_size=10` é o teto. O número não é mágico, mas tem lógica: a máquina
# gratuita roda um processo só, e o limite de concorrência do login (que
# protege a memória do Argon2) permite bem menos verificações simultâneas
# do que isso. Dez conexões dão folga para o health check e para consultas
# leves acontecerem enquanto alguém tenta entrar, sem chegar perto do
# limite do servidor.
TAMANHO_MINIMO = 1
TAMANHO_MAXIMO = 10

# Quanto tempo esperar por uma conexão livre antes de desistir.
#
# Esperar para sempre seria pior que falhar: as requisições se acumulam, a
# memória sobe e o serviço morre de um jeito difícil de diagnosticar.
# Falhar em cinco segundos devolve um 503 honesto e mantém o processo de
# pé -- de novo, o princípio de falhar cedo e alto.
ESPERA_MAXIMA_S = 5.0

# O pool é criado com `open=False` de propósito: abrir aqui significaria
# tentar conectar no banco durante a IMPORTAÇÃO do módulo, o que acontece
# antes de a aplicação estar de pé. Quem o abre e fecha é o ciclo de vida
# do FastAPI, no main.py.
_pool = ConnectionPool(
    conninfo=config.banco_url,
    min_size=TAMANHO_MINIMO,
    max_size=TAMANHO_MAXIMO,
    timeout=ESPERA_MAXIMA_S,
    open=False,
)


def abrir_pool() -> None:
    """Abre o pool. Chamado uma vez, quando a aplicação sobe."""
    _pool.open()


def fechar_pool() -> None:
    """Devolve as conexões ao servidor. Chamado no encerramento.

    Sem isto, as conexões ficam penduradas do lado do PostgreSQL até ele
    perceber que o cliente sumiu — o que pode demorar, e enquanto isso
    elas continuam contando contra o limite.
    """
    _pool.close()


@contextmanager
def conexao() -> Iterator[psycopg.Connection]:
    """Empresta uma conexão do pool e a devolve ao fim do bloco.

    Uso:

        with conexao() as conn, conn.cursor() as cur:
            cur.execute("SELECT 1")

    A devolução acontece mesmo se houver erro no meio, porque é um
    gerenciador de contexto. Esquecer de devolver conexão é uma das
    formas mais comuns de derrubar um sistema em produção: o vazamento é
    lento, não dá sintoma no começo, e um dia não há mais conexão para
    ninguém.
    """
    with _pool.connection() as conn:
        yield conn


def versao_do_banco() -> str:
    """Pergunta ao banco qual é a versão dele.

    Serve como prova de conexão para o `/saude/pronto`: se esta função
    responde, a rede entre os containers existe, a credencial está certa
    e há conexão disponível no pool.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT version()")
        linha = cursor.fetchone()

    if linha is None:  # não deve acontecer, mas o tipo permite
        raise RuntimeError("o banco respondeu sem conteúdo")

    return str(linha[0])
