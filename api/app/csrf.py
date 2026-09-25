"""Proteção contra CSRF (*Cross-Site Request Forgery*).

## O ataque, em uma frase

Você está logado no Mii. Abre outra aba, num site qualquer, que contém um
formulário escondido apontando para `https://mii/api/algo-destrutivo` e
que se envia sozinho. **O navegador anexa o seu cookie de sessão**, porque
ele anexa cookies por destino, não por quem pediu. O servidor recebe uma
requisição perfeitamente autenticada que você nunca quis fazer.

Repare no ponto central: o atacante **não precisa ler nada**. Ele não vê
a sua sessão nem a resposta. Ele só precisa que a requisição saia com o
seu cookie — e é o seu próprio navegador que faz esse favor.

Daí a ironia que confunde muita gente: o `httpOnly`, que protege o cookie
de ser **lido** por JavaScript, não ajuda em nada aqui. Contra CSRF ele é
irrelevante, porque o ataque nunca lê o cookie.

## As duas camadas que usamos

**`SameSite=Strict` no cookie de sessão.** É a defesa principal e ela é
do navegador: ele simplesmente não anexa o cookie em requisição que
nasceu de outro site. Isso já corta o ataque acima.

**Duplo envio de token.** É a segunda camada, e existe porque a primeira
depende inteiramente do navegador de quem usa. Um navegador antigo, uma
extensão que interfira, uma configuração incomum — e a única defesa some
sem ninguém perceber. Defesa em profundidade significa não depender de
uma peça só.

O mecanismo: junto da sessão, o servidor define um segundo cookie,
**legível por JavaScript de propósito**, com um valor sorteado. O front
lê esse valor e o repete num cabeçalho. O servidor exige que os dois
batam.

Funciona porque o site atacante consegue *provocar* a requisição, mas não
consegue **ler** o cookie do Mii para descobrir o que pôr no cabeçalho —
a política de mesma origem do navegador impede. Ele mandaria o cookie
(que o navegador anexa sozinho) sem o cabeçalho correspondente.

E é aqui que o prefixo `__Host-` volta a importar: ele impede que um
subdomínio defina esse cookie, que seria a forma clássica de quebrar o
duplo envio.
"""

import hmac
import secrets

from fastapi import Request

CABECALHO = "X-CSRF-Token"


def gerar_token() -> str:
    """Sorteia um token de CSRF.

    Menor que o de sessão porque a exigência é diferente: este não
    precisa resistir a alguém tentando adivinhá-lo offline, precisa
    apenas ser imprevisível para quem não consegue lê-lo. Ainda assim
    são 128 bits, o que é muito acima do necessário.
    """
    return secrets.token_urlsafe(16)


def confere(do_cookie: str | None, do_cabecalho: str | None) -> bool:
    """Diz se o token do cabeçalho corresponde ao do cookie.

    Note o `hmac.compare_digest` no lugar de `==`. A comparação comum de
    strings em Python **para no primeiro byte diferente**, então um valor
    cujo começo está certo demora mensuravelmente mais que um que erra de
    cara. Medindo, um atacante descobriria o token byte a byte — algumas
    centenas de tentativas por posição, em vez do espaço inteiro.

    `compare_digest` percorre sempre o comprimento todo, qualquer que
    seja a entrada.

    Esta é **a** comparação de segredo escrita à mão no projeto. A da
    senha fica dentro da biblioteca de Argon2, e a do token de sessão foi
    evitada de propósito, procurando pelo hash num índice do banco.
    """
    if not do_cookie or not do_cabecalho:
        return False

    return hmac.compare_digest(do_cookie, do_cabecalho)


def confere_na_requisicao(request: Request, nome_do_cookie: str) -> bool:
    """Extrai os dois valores da requisição e os compara."""
    return confere(
        request.cookies.get(nome_do_cookie),
        request.headers.get(CABECALHO),
    )
