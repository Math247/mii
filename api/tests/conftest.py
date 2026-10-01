"""Peças compartilhadas pelos testes.

O `conftest.py` é um arquivo especial do pytest: tudo que estiver aqui
fica disponível para os testes da pasta, sem precisar importar. É o lugar
das *fixtures* — os pedaços de preparação que vários testes reutilizam.
"""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.banco import conexao
from app.main import app
from app.seguranca import gerar_hash

EMAIL_DE_TESTE = "pessoa.de.teste@exemplo.com"
SENHA_DE_TESTE = "uma frase-senha de teste"


@pytest.fixture(scope="session")
def cliente() -> Iterator[TestClient]:
    """Um cliente HTTP que fala com a aplicação sem subir servidor.

    O TestClient chama a aplicação **em memória**, no mesmo processo do
    teste. Não há porta aberta, não há rede, não há uvicorn. Isso torna o
    teste rápido e, mais importante, deixa-o independente de o ambiente
    estar no ar.

    Um teste que depende de servidor rodando falha por motivos que não
    têm a ver com o código — e teste que falha sem motivo real é teste
    que as pessoas aprendem a ignorar.

    O `with` dispara o ciclo de vida da aplicação, que é o que abre e
    fecha o pool de conexões.

    **O escopo é de sessão, e isso não é otimização.** Um pool do psycopg
    não pode ser reaberto depois de fechado — ele levanta
    `PoolClosed: pool has already been opened/closed and cannot be
    reused`. Com escopo de função, o primeiro teste passaria e todos os
    seguintes quebrariam, porque cada um tentaria abrir de novo o pool
    que o anterior fechou.

    Faz sentido que seja assim: um pool é um recurso do processo, não da
    requisição. O que os testes exercitam aqui é o mesmo arranjo que
    existe em produção — abre na subida, fecha no encerramento, uma vez
    só.

    **A URL base é `https://` de propósito.** Os cookies de sessão são
    marcados com `Secure`, e um cliente HTTP que respeite a norma — como
    o deste TestClient — **guarda** esses cookies mas **não os envia** de
    volta por uma conexão HTTP.

    O sintoma, se isto estivesse errado, seria especialmente cruel: o
    login responderia 204, os cookies apareceriam guardados no cliente, e
    toda requisição seguinte viria 401. Nada indicaria a causa.

    O navegador não tem esse problema em desenvolvimento porque trata
    `localhost` como contexto seguro e envia cookies `Secure` mesmo em
    HTTP. O cliente de teste não faz essa exceção — daí a diferença.

    A saída certa é esta: ajustar o teste ao que a norma diz. Desligar o
    `Secure` para o teste passar seria trocar uma proteção real por uma
    conveniência de laboratório.
    """
    with TestClient(app, base_url="https://testserver") as c:
        yield c


@pytest.fixture
def usuario(cliente: TestClient, limpar_tentativas: None) -> Iterator[dict[str, str]]:
    """Cria uma conta de mentira, entrega os dados e apaga no fim.

    Depende de `limpar_tentativas` de propósito: um teste que comece com
    tentativas sobrando de outro pode receber um 429 inesperado e falhar
    por um motivo que não tem nada a ver com o que ele verifica.

    O nome é claramente fictício. O sistema lida com nomes de pessoas
    reais, que são dado de terceiro e não entram em teste nem em exemplo.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM usuario WHERE email = %s", (EMAIL_DE_TESTE,))
        cursor.execute(
            """
            INSERT INTO usuario (email, nome, senha_hash, papel)
            VALUES (%s, %s, %s, 'administrador')
            """,
            (EMAIL_DE_TESTE, "Pessoa de Teste", gerar_hash(SENHA_DE_TESTE)),
        )

    yield {"email": EMAIL_DE_TESTE, "senha": SENHA_DE_TESTE}

    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "DELETE FROM tentativa_login WHERE email = %s", (EMAIL_DE_TESTE,)
        )
        cursor.execute("DELETE FROM usuario WHERE email = %s", (EMAIL_DE_TESTE,))


@pytest.fixture
def limpar_tentativas(cliente: TestClient) -> Iterator[None]:
    """Esvazia o histórico de tentativas antes e depois do teste.

    Sem isto, a ordem em que os testes rodam passaria a importar — e
    teste cuja aprovação depende da ordem é teste que vai falhar um dia,
    sozinho, sem ninguém ter mexido em nada.

    Depende de `cliente` porque é ele quem abre o pool de conexões: sem
    essa dependência declarada, o pytest poderia executar esta fixture
    antes, e a consulta falharia por não haver pool aberto.
    """
    _esvaziar()
    yield
    _esvaziar()


# O endereço com que o cliente de teste aparece: ele se apresenta como
# "testclient", que não é um IP, e o `ip_do_cliente` o registra como
# 0.0.0.0 -- endereço que nenhum navegador de verdade tem.
# O `noqa`: a regra S104 fala de servidor escutando em todas as
# interfaces. Aqui é só o valor com que se filtra uma consulta.
IP_DOS_TESTES = "0.0.0.0"  # noqa: S104


def _esvaziar() -> None:
    # Só as tentativas feitas pelos testes. Apagar a tabela inteira
    # apagaria também o histórico de tentativas reais do banco de
    # desenvolvimento -- que é justamente a defesa contra força bruta.
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM tentativa_login WHERE ip = %s", (IP_DOS_TESTES,))


# ---------------------------------------------------------------------
# Sessões e pessoas, para os testes das rotas do domínio
# ---------------------------------------------------------------------


@pytest.fixture
def criadas() -> Iterator[list[int]]:
    """Anota o id de cada pessoa criada no teste e apaga só essas no fim.

    Os testes rodam no banco do desenvolvimento, então nada aqui apaga uma
    tabela inteira: só as linhas que o próprio teste criou.

    As designações dessas pessoas saem primeiro. A chave estrangeira da
    designação é RESTRICT -- quem aparece no histórico não pode ser
    apagado --, e sem isso a limpeza falharia justamente por causa da
    regra que ela existe para respeitar.
    """
    ids: list[int] = []
    yield ids
    if ids:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                "DELETE FROM designacao"
                " WHERE principal_id = ANY(%s) OR ajudante_id = ANY(%s)",
                (ids, ids),
            )
            cursor.execute(
                "DELETE FROM historico_importado_par"
                " WHERE principal_id = ANY(%s) OR ajudante_id = ANY(%s)",
                (ids, ids),
            )
            cursor.execute(
                "DELETE FROM historico_importado_contagem WHERE pessoa_id = ANY(%s)",
                (ids,),
            )
            cursor.execute("DELETE FROM pessoa WHERE id = ANY(%s)", (ids,))


def _entrar(cliente: TestClient, usuario: dict[str, str]) -> None:
    cliente.cookies.clear()
    resposta = cliente.post("/api/login", json=usuario)
    assert resposta.status_code == 204


@pytest.fixture
def administrador(cliente: TestClient, usuario: dict[str, str]) -> Iterator[None]:
    """Uma sessão de administrador aberta no cliente, fechada no fim."""
    _entrar(cliente, usuario)
    yield
    cliente.cookies.clear()


@pytest.fixture
def consulta(cliente: TestClient, usuario: dict[str, str]) -> Iterator[None]:
    """Uma sessão de quem só consulta.

    A conta de teste nasce administradora; aqui ela é rebaixada antes de
    entrar. O `usuario` a apaga no fim, então não sobra nada rebaixado.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET papel = 'consulta' WHERE email = %s",
            (usuario["email"],),
        )
    _entrar(cliente, usuario)
    yield
    cliente.cookies.clear()


@pytest.fixture
def tipos(cliente: TestClient, administrador: None) -> list[int]:
    """Os ids dos tipos de parte ativos, na ordem da reunião."""
    # Só as de irmãs: os testes montam duplas, e a Leitura da Bíblia, que
    # vem primeiro, é de irmãos.
    return [
        t["id"] for t in cliente.get("/api/tipos-de-parte").json() if t["para_irmas"]
    ]
