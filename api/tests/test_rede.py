"""Testes da descoberta do endereço de quem chamou.

Estes testes não precisam de banco nem de servidor: montam uma requisição
à mão e conferem a decisão. São rápidos de propósito, porque a lógica que
eles cobrem é o tipo de coisa que se quer conferir a cada alteração.

O que está em jogo: se `ip_do_cliente` puder ser enganada, o limite de
tentativas deixa de existir — e deixa de existir **em silêncio**, porque
tudo continua parecendo funcionar.
"""

import ipaddress

import pytest
from starlette.requests import Request

from app.config import config
from app.rede import ip_do_cliente

PROXY = "172.18.0.5"
FORA = "203.0.113.7"


def requisicao(endereco_da_conexao: str, encaminhado: str | None = None) -> Request:
    """Monta uma requisição mínima, sem subir servidor."""
    cabecalhos = []
    if encaminhado is not None:
        cabecalhos.append((b"x-forwarded-for", encaminhado.encode()))

    return Request(
        {
            "type": "http",
            "client": (endereco_da_conexao, 51234),
            "headers": cabecalhos,
        }
    )


@pytest.fixture
def com_proxy(monkeypatch: pytest.MonkeyPatch) -> None:
    """Declara a rede do Docker como proxy confiável, só neste teste."""
    monkeypatch.setattr(config, "proxies_confiaveis", "172.18.0.0/16")


def test_sem_proxy_declarado_o_cabecalho_e_ignorado() -> None:
    """Este é o padrão do projeto, e é o comportamento seguro.

    Com a lista de proxies vazia, qualquer `X-Forwarded-For` é lixo
    vindo do cliente. Aceitá-lo permitiria que um atacante inventasse um
    endereço novo a cada requisição — o contador nunca passaria de um e o
    limite de tentativas nunca dispararia.
    """
    pedido = requisicao(FORA, encaminhado="1.2.3.4")

    assert ip_do_cliente(pedido) == ipaddress.ip_address(FORA)


def test_conexao_direta_vale_mesmo_havendo_proxy_declarado(com_proxy: None) -> None:
    """Quem fala direto com a API não ganha o direito de se apresentar.

    Mesmo com proxies declarados, o cabeçalho só conta quando a conexão
    **vem** de um deles. É isto que impede alguém de contornar o proxy e
    mandar o endereço que quiser.
    """
    pedido = requisicao(FORA, encaminhado="1.2.3.4")

    assert ip_do_cliente(pedido) == ipaddress.ip_address(FORA)


def test_vindo_do_proxy_o_cabecalho_e_respeitado(com_proxy: None) -> None:
    """Agora sim: a conexão veio do proxy, então o cabeçalho vale."""
    pedido = requisicao(PROXY, encaminhado="198.51.100.20")

    assert ip_do_cliente(pedido) == ipaddress.ip_address("198.51.100.20")


def test_le_da_direita_para_a_esquerda(com_proxy: None) -> None:
    """Com vários saltos, vale o último que não é nosso.

    O cabeçalho tem a forma `cliente, proxy1, proxy2`: cada proxy
    acrescenta ao fim quem falou com ele. A parte da esquerda pode ter
    sido escrita pelo próprio cliente, então é a parte em que não se
    pode confiar.

    Aqui o cliente tentou plantar `9.9.9.9` na frente. O valor correto é
    `198.51.100.20`, que foi o último salto que nós testemunhamos.
    """
    pedido = requisicao(PROXY, encaminhado="9.9.9.9, 198.51.100.20, 172.18.0.9")

    assert ip_do_cliente(pedido) == ipaddress.ip_address("198.51.100.20")


def test_cabecalho_com_lixo_nao_derruba_e_nao_engana(com_proxy: None) -> None:
    """Entrada malformada cai para o endereço da conexão.

    O lado seguro do erro: na dúvida, o endereço do proxy — que agrupa
    demais e no máximo bloqueia mais gente — em vez de um valor
    inventado, que não bloquearia ninguém.
    """
    pedido = requisicao(PROXY, encaminhado="nao-e-um-ip")

    assert ip_do_cliente(pedido) == ipaddress.ip_address(PROXY)


def test_cadeia_so_de_proxies_cai_para_a_conexao(com_proxy: None) -> None:
    pedido = requisicao(PROXY, encaminhado="172.18.0.8, 172.18.0.9")

    assert ip_do_cliente(pedido) == ipaddress.ip_address(PROXY)


def test_rede_invalida_na_configuracao_e_ignorada(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Configuração malformada não vira confiança acidental.

    Se `MII_PROXIES_CONFIAVEIS` tiver um valor que não é uma rede, ele é
    descartado — e não interpretado de algum jeito criativo. O resultado
    é que aquele suposto proxy não é confiável, que é o lado certo do
    erro.
    """
    monkeypatch.setattr(config, "proxies_confiaveis", "isto-nao-e-uma-rede, ,")
    pedido = requisicao(PROXY, encaminhado="1.2.3.4")

    assert ip_do_cliente(pedido) == ipaddress.ip_address(PROXY)
