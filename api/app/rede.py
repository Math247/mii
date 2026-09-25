"""Descobrir de qual endereço veio uma requisição.

Parece trivial e não é. A arquitetura do Mii (ADR 0002) coloca um proxy
reverso na frente da API — o Vite em desenvolvimento, o servidor estático
em produção. Isso significa que, do ponto de vista da aplicação, **todas
as requisições chegam do proxy**, e não de quem realmente as fez.

Há duas maneiras de errar aqui, e as duas anulam por completo o limite de
tentativas — a segunda sem dar nenhum sinal de que está anulada.

**Errado 1: usar o endereço da conexão direto.** Todo mundo aparece com
o IP do proxy. O limite então bloqueia o mundo inteiro depois de dez
erros de qualquer pessoa, ou é afrouxado até deixar de existir.

**Errado 2: confiar no cabeçalho `X-Forwarded-For` sem restrição.** O
cabeçalho é texto que o cliente envia; um atacante inventa um endereço
novo a cada requisição, o contador nunca passa de um e o limite nunca
dispara. É a pior das duas, porque **funciona perfeitamente nos testes** —
ela só falha quando alguém decide atacar.

O caminho certo é aceitar o cabeçalho **apenas quando a conexão vem de um
proxy que nós conhecemos**, e desconfiar dele em qualquer outro caso.
"""

import ipaddress
from ipaddress import IPv4Address, IPv6Address

from fastapi import Request

from .config import config

Endereco = IPv4Address | IPv6Address

# Endereço usado quando não há como descobrir o real. Não deve acontecer
# em operação normal, mas o tipo de `request.client` admite None e é
# melhor ter um valor explícito do que espalhar condicionais.
DESCONHECIDO: Endereco = ipaddress.ip_address("0.0.0.0")  # noqa: S104


def _confiavel(endereco: Endereco) -> bool:
    """Diz se este endereço é um dos nossos proxies."""
    return any(endereco in rede for rede in config.redes_de_proxy)


def ip_do_cliente(request: Request) -> Endereco:
    """Devolve o endereço de quem realmente fez a requisição.

    O `X-Forwarded-For` tem a forma `cliente, proxy1, proxy2`: cada
    proxy acrescenta ao fim o endereço de quem falou com ele. A parte da
    esquerda é a que o cliente pode ter escrito sozinho — portanto é a
    parte em que **não** se pode confiar.

    Por isso lemos da direita para a esquerda, descartando os nossos
    proxies, e paramos no primeiro endereço que não é nosso. Esse é o
    último salto que nós mesmos testemunhamos, e é o mais próximo da
    verdade que dá para chegar.

    Se a conexão não vier de um proxy conhecido, o cabeçalho é ignorado
    por completo e vale o endereço da conexão. É o que impede alguém de
    falar direto com a API mandando um `X-Forwarded-For` inventado.
    """
    if request.client is None:
        return DESCONHECIDO

    try:
        da_conexao = ipaddress.ip_address(request.client.host)
    except ValueError:
        return DESCONHECIDO

    # A conexão não veio de um proxy nosso: o cabeçalho não vale nada.
    if not _confiavel(da_conexao):
        return da_conexao

    cabecalho = request.headers.get("x-forwarded-for", "")
    if not cabecalho:
        return da_conexao

    for parte in reversed(cabecalho.split(",")):
        try:
            candidato = ipaddress.ip_address(parte.strip())
        except ValueError:
            # Lixo no cabeçalho. Como já passamos por endereços
            # confiáveis para chegar aqui, o que vem antes é suspeito:
            # paramos e ficamos com o proxy.
            return da_conexao

        if not _confiavel(candidato):
            return candidato

    # Só havia proxies nossos na cadeia.
    return da_conexao
