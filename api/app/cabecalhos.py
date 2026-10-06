"""Cabeçalhos de segurança: o que o navegador é instruído a recusar.

O navegador faz, por padrão, muito do que um site honesto nunca pede:
adivinha o tipo de um arquivo, deixa outro site pôr esta página dentro de
um quadro, carrega script de qualquer lugar. Cada cabeçalho aqui desliga
uma dessas permissões. Nenhum corrige um defeito do código; limitam o
estrago de um defeito que ainda não se descobriu, que é o motivo de eles
valerem a pena.

**O `Content-Security-Policy` é o que mais pesa, e foi escrito contra o
que o build do front realmente carrega**, e não contra o que se supõe que
ele carregue. O `index.html` gerado tem um único `<script>` e um único
`<link rel="stylesheet">`, os dois da própria origem; não há script nem
estilo embutido, nem `eval`, nem `url()` no CSS. Por isso a política pode
ser estrita: `default-src 'self'`, sem `'unsafe-inline'` nem `'unsafe-eval'`.
Se um dia o front passar a carregar uma fonte ou um script de fora, o
navegador o recusará, e a mudança precisa vir **junto** com a política: o
erro aparece no console do navegador como `Refused to load ...`.

O `style` que o React escreve nos componentes (`style={{ width: "45%" }}`)
não é bloqueado: ele altera o estilo pelo DOM, e o que o CSP proíbe é o
atributo `style` escrito no HTML. A tela de login e o resto continuam
inteiros.

**`/docs` e `/redoc` ficam de fora do CSP**, de propósito: o Swagger carrega
script e estilo de um CDN e usa código embutido, e a política estrita o
deixaria em branco. Eles são ferramenta de desenvolvimento. Os outros
cabeçalhos valem para eles também.
"""

from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response

# O `'self'` é a origem única do ADR 0002: o front e a API moram no mesmo
# endereço, então nada precisa vir de fora.
POLITICA_DE_CONTEUDO = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        # `data:` só para imagem: o Vite embute em base64 as imagens
        # pequenas que o CSS ou o JS importarem, e hoje não há nenhuma.
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        # O que o `X-Frame-Options` faz, na forma que o navegador moderno
        # segue. Os dois ficam: o cabeçalho antigo cobre navegador velho.
        "frame-ancestors 'none'",
    ]
)

CABECALHOS_DE_SEGURANCA = {
    # Um ano. Depois da primeira visita por HTTPS, o navegador **recusa**
    # falar HTTP com este domínio, o que fecha o ataque de rebaixar a
    # conexão. Sem `includeSubDomains`, de propósito: outras aplicações
    # podem morar em outros subdomínios deste domínio, e a decisão de
    # arrastá-las junto não é desta API. Sem `preload`, que é uma lista
    # da qual não se sai com facilidade. O navegador ignora o cabeçalho em
    # HTTP puro, então ele não atrapalha o acesso por `localhost`.
    "Strict-Transport-Security": "max-age=31536000",
    # Sem isto, o navegador pode tratar uma imagem enviada (as fotos dos
    # territórios) como página ou script, se achar que o conteúdo parece
    # um. Com `nosniff`, vale o `Content-Type` que a API declarou.
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    # O Mii não tem link para fora, então não há o que informar de onde
    # a pessoa veio.
    "Referrer-Policy": "no-referrer",
    # O Mii não usa nada disto. Desligar não custa nada e fecha a porta
    # para um script injetado que tentasse.
    "Permissions-Policy": (
        "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
    ),
}

# Ferramentas de desenvolvimento que a política estrita quebraria.
CAMINHOS_SEM_POLITICA_DE_CONTEUDO = ("/docs", "/redoc")


def cabecalhos_para(caminho: str) -> dict[str, str]:
    """Os cabeçalhos de segurança que valem para este caminho.

    Separada do middleware para o teste poder perguntar "e para `/docs`?"
    sem montar uma aplicação.
    """
    cabecalhos = dict(CABECALHOS_DE_SEGURANCA)
    if not caminho.startswith(CAMINHOS_SEM_POLITICA_DE_CONTEUDO):
        cabecalhos["Content-Security-Policy"] = POLITICA_DE_CONTEUDO
    return cabecalhos


def instalar_cabecalhos(aplicacao: FastAPI) -> None:
    """Acrescenta os cabeçalhos a **toda** resposta da aplicação.

    A ordem de registro importa: o middleware registrado por último é o
    mais externo, e é ele que enxerga também as respostas que os outros
    devolvem sozinhos, como o `413` do limite de corpo. Chame esta função
    **depois** de registrar os demais.

    O `setdefault` respeita um cabeçalho que a rota tenha escolhido de
    propósito: aqui entra o que falta, e nada é sobrescrito.
    """

    @aplicacao.middleware("http")
    async def acrescentar(
        request: Request, seguir: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        resposta = await seguir(request)
        for nome, valor in cabecalhos_para(request.url.path).items():
            resposta.headers.setdefault(nome, valor)
        return resposta
