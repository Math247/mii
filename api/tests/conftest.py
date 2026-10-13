"""Peças compartilhadas pelos testes.

O `conftest.py` é um arquivo especial do pytest: tudo que estiver aqui
fica disponível para os testes da pasta, sem precisar importar. É o lugar
das *fixtures* — os pedaços de preparação que vários testes reutilizam.
"""

import datetime
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import campanha, campo, escala, meu_campo, relatos, territorios, visita
from app.banco import conexao
from app.config import config
from app.csrf import CABECALHO
from app.main import app
from app.seguranca import gerar_hash
from app.sessoes import COOKIE_CSRF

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
def territorio(cliente: TestClient, usuario: dict[str, str]) -> Iterator[None]:
    """Uma sessão de quem cuida do território (grava no campo, só lê o resto).

    Como em `consulta`: a conta de teste é rebaixada antes de entrar, só ela
    (filtrada pelo e-mail), e o `usuario` a apaga no fim.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET papel = 'territorio' WHERE email = %s",
            (usuario["email"],),
        )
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


# ---------------------------------------------------------------------
# O campo: territórios, saídas e dirigentes de teste, numa transação isolada
# ---------------------------------------------------------------------

QUARTA = "2097-03-06"  # isoweekday 3
QUINTA = "2097-03-07"  # isoweekday 4
DOMINGO = "2097-03-10"  # isoweekday 7
QUARTA_D = datetime.date(2097, 3, 6)


def csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@dataclass
class Cenario:
    cliente: TestClient
    t: list[int]  # cinco territórios de teste, na ordem dos números
    a: int  # dirigentes de teste
    b: int
    # A transação isolada em que o campo vive: nunca confirma.
    conn: psycopg.Connection
    # A quarta aceita todos menos os dois últimos; o domingo 1 só o quarto.
    quarta: int
    domingo1: int
    # As duas casas do domingo 2: a primeira só aceita t[0] e t[1]; a segunda,
    # t[2] e t[4].
    casa_a: int
    casa_b: int

    def feito(
        self, territorio: int, quem: int, data: str = QUARTA, **extra: Any
    ) -> Any:
        corpo = {
            "territorio_id": territorio,
            "data": data,
            "dirigente_id": quem,
        } | extra
        return self.cliente.post(
            "/api/campo/feitos", json=corpo, headers=csrf(self.cliente)
        )

    def atribuir(
        self, saida: int, territorio: int, data: str = QUARTA, **extra: Any
    ) -> Any:
        corpo = {"saida_id": saida, "territorio_id": territorio, "data": data} | extra
        return self.cliente.post(
            "/api/campo/atribuicoes", json=corpo, headers=csrf(self.cliente)
        )

    def estado(self) -> dict[str, Any]:
        return dict(self.cliente.get("/api/campo").json())

    def maos(self) -> dict[int, tuple[int, int]]:
        """território -> (dia da semana, posição), só do que está em mãos."""
        return {
            a["territorio_id"]: (a["dia_da_semana"], a["posicao"])
            for a in self.estado()["atribuicoes"]
        }

    def fila(self) -> list[int]:
        """Os territórios de teste, do feito há mais tempo ao feito há menos."""
        return [n["territorio_id"] for n in self.estado()["fila"]]


def _criar_saida(cliente: TestClient, **dados: Any) -> int:
    r = cliente.post("/api/saidas-do-campo", json=dados, headers=csrf(cliente))
    assert r.status_code == 201, r.text
    return int(r.json()["id"])


@pytest.fixture
def cenario(
    cliente: TestClient,
    administrador: None,
    criadas: list[int],
    monkeypatch: pytest.MonkeyPatch,
) -> Iterator[Cenario]:
    """Territórios, saídas e dirigentes de teste, e o campo **isolado** do banco real.

    Os territórios, as saídas e os dirigentes são confirmados (as outras rotas os
    criam), mas tudo o que o `campo` e a `campanha` gravam -- atribuições, feitos --
    vai para uma transação que **nunca confirma**. Não é cuidado a mais: `atribuir`
    substitui **tudo** o que o lugar tem em mãos, e num teste que confirma isso
    fechava o território que o dono tem de verdade, a cada vez que a suíte rodava.
    Dentro da transação, os territórios reais saem de uso e a campanha em andamento
    some, e o resultado dos testes não depende do que há no banco.
    """
    ids = []
    for numero in (9101, 9102, 9103, 9104, 9105):
        r = cliente.post(
            "/api/territorios", json={"numero": numero}, headers=csrf(cliente)
        )
        assert r.status_code == 201, r.text
        ids.append(r.json()["id"])
    dirigentes = []
    for nome in ("Irmão Campo Alfa", "Irmão Campo Beta"):
        r = cliente.post(
            "/api/pessoas",
            json={"nome": nome, "partes": [], "grupo": "irmao", "dirigente": True},
            headers=csrf(cliente),
        )
        assert r.status_code == 201, r.text
        dirigentes.append(r.json()["id"])
        criadas.append(r.json()["id"])
    saidas = [
        _criar_saida(
            cliente,
            dia_da_semana=3,
            nome="Quarta de teste",
            modo="todos_menos",
            territorios=ids[3:],
        ),
        _criar_saida(
            cliente,
            dia_da_semana=7,
            posicao=1,
            nome="Domingo 1 de teste",
            modo="somente",
            territorios=[ids[3]],
        ),
        _criar_saida(
            cliente,
            dia_da_semana=7,
            posicao=2,
            nome="Casa A de teste",
            modo="somente",
            territorios=[ids[0], ids[1]],
        ),
        _criar_saida(
            cliente,
            dia_da_semana=7,
            posicao=2,
            nome="Casa B de teste",
            modo="somente",
            territorios=[ids[2], ids[4]],
        ),
    ]

    isolada = psycopg.connect(config.banco_url)

    @contextmanager
    def conexao_isolada() -> Iterator[psycopg.Connection]:
        yield isolada

    monkeypatch.setattr(campo, "conexao", conexao_isolada)
    monkeypatch.setattr(campanha, "conexao", conexao_isolada)
    monkeypatch.setattr(visita, "conexao", conexao_isolada)
    monkeypatch.setattr(escala, "conexao", conexao_isolada)
    with isolada.cursor() as cursor:
        cursor.execute("DELETE FROM campanha")
        cursor.execute("DELETE FROM visita")
        cursor.execute(
            "UPDATE atribuicao SET fim = inicio, motivo_do_fim = 'interrompida',"
            " pausada = false WHERE fim IS NULL"
        )
        cursor.execute("UPDATE territorio SET ativo = false WHERE numero < 9000")
        # A visita real cadastrada em Eventos ligaria sozinha na leitura do campo,
        # conforme o dia em que a suíte roda.
        cursor.execute("UPDATE evento SET visita = false WHERE visita")

    yield Cenario(cliente, ids, dirigentes[0], dirigentes[1], isolada, *saidas)

    # Antes de `criadas` apagar as pessoas, e dos territórios: a transação isolada
    # os referencia, e ao desfazê-la não sobra nada deles.
    isolada.rollback()
    isolada.close()
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM saida_de_campo WHERE id = ANY(%s)", (saidas,))
        cursor.execute("DELETE FROM territorio WHERE id = ANY(%s)", (ids,))


# ---------------------------------------------------------------------
# Meu campo e o aviso (ADR 0018 e 0019), sobre o cenário isolado
# ---------------------------------------------------------------------


@pytest.fixture
def campo_isolado(
    cenario: Cenario, monkeypatch: pytest.MonkeyPatch
) -> Iterator[Cenario]:
    """O cenário, com Meu campo lendo a transação isolada.

    Ali dentro, só as saídas de teste ficam ativas, a quarta tem o irmão A como
    fixo e o "hoje" é a quarta de teste. Nada disso confirma.
    """
    isolada = cenario.conn

    @contextmanager
    def conexao_isolada() -> Iterator[psycopg.Connection]:
        yield isolada

    monkeypatch.setattr(meu_campo, "conexao", conexao_isolada)
    monkeypatch.setattr(relatos, "conexao", conexao_isolada)
    monkeypatch.setattr(territorios, "conexao", conexao_isolada)
    monkeypatch.setattr(meu_campo, "hoje", lambda: QUARTA_D)
    saidas = [cenario.quarta, cenario.domingo1, cenario.casa_a, cenario.casa_b]
    with isolada.cursor() as cursor:
        cursor.execute(
            "UPDATE saida_de_campo SET ativa = false WHERE id <> ALL(%s)", (saidas,)
        )
        cursor.execute("DELETE FROM dirigente_do_dia")
        cursor.execute("UPDATE dia_do_campo SET ativo = false")
        cursor.execute(
            "INSERT INTO dia_do_campo (dia_da_semana, ativo) VALUES (3, true)"
            " ON CONFLICT (dia_da_semana) DO UPDATE SET ativo = true"
        )
        cursor.execute(
            "INSERT INTO dirigente_do_dia (dia_da_semana, pessoa_id) VALUES (3, %s)",
            (cenario.a,),
        )
    yield cenario


@pytest.fixture
def ligada(campo_isolado: Cenario, usuario: dict[str, str]) -> Iterator[Cenario]:
    """A conta de teste ligada ao irmão A (desligada no fim, antes de `criadas`
    apagar a pessoa: a ligação é RESTRICT)."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET pessoa_id = %s WHERE email = %s",
            (campo_isolado.a, usuario["email"]),
        )
    yield campo_isolado
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET pessoa_id = NULL, papel = 'administrador'"
            " WHERE email = %s",
            (usuario["email"],),
        )
