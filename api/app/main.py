"""Ponto de entrada da API do Mii.

Este arquivo é o que o uvicorn procura quando o container sobe. A variável
`app` aqui embaixo é a aplicação inteira: o comando `app.main:app` no
Dockerfile significa "no módulo app.main, pegue o objeto chamado app".
"""

import logging
import re
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from psycopg_pool import PoolTimeout

from .banco import abrir_pool, fechar_pool, versao_do_banco
from .cabecalhos import instalar_cabecalhos
from .campo import SemanaFechada
from .config import config
from .respostas import recusa, sobrecarregado
from .rotas_ausencias import roteador as roteador_ausencias
from .rotas_avisos import roteador as roteador_avisos
from .rotas_campo import roteador as roteador_campo
from .rotas_campo import roteador_da_campanha, roteador_da_visita
from .rotas_designacoes import roteador as roteador_designacoes
from .rotas_eventos import roteador as roteador_eventos
from .rotas_fotos import roteador as roteador_fotos
from .rotas_login import roteador as roteador_login
from .rotas_meu_campo import roteador as roteador_meu_campo
from .rotas_partes import roteador as roteador_partes
from .rotas_pessoas import roteador as roteador_pessoas
from .rotas_rodizio import roteador as roteador_rodizio
from .rotas_territorio import roteador as roteador_territorio
from .rotas_usuarios import roteador as roteador_usuarios

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
registro = logging.getLogger("mii.api")


@asynccontextmanager
async def ciclo_de_vida(_: FastAPI) -> AsyncIterator[None]:
    """Abre o pool de conexões na subida e o fecha no encerramento.

    O que estiver antes do `yield` roda quando a aplicação sobe; o que
    estiver depois, quando ela desce. É aqui que se põe trabalho de
    inicialização que precisa acontecer **uma vez**, e não a cada
    requisição.

    O pool não é aberto na importação do módulo de propósito: importar é
    o que acontece quando o pytest coleta os testes ou quando uma
    ferramenta inspeciona o código, e nenhum desses momentos deveria
    tentar falar com um banco de dados.
    """
    abrir_pool()
    try:
        yield
    finally:
        # No `finally` para que as conexões sejam devolvidas mesmo se o
        # encerramento vier de uma falha. Conexão pendurada continua
        # contando contra o limite do servidor até ele perceber sozinho
        # que o cliente sumiu.
        fechar_pool()


def enderecos_da_documentacao(ambiente: str) -> dict[str, str | None]:
    """Onde ficam `/docs`, `/redoc` e o esquema, ou `None` para fechá-los.

    O Swagger é ferramenta de desenvolvimento, e por padrão o FastAPI o
    deixa aberto em qualquer lugar. Em produção isso entrega, a quem
    acessar o endereço público, a lista completa de rotas, os campos que
    cada uma aceita e um botão "Try it out" para chamá-las. Não é uma
    brecha por si, mas é o mapa que um atacante levaria horas para
    montar.

    **Só o ambiente `desenvolvimento` as abre.** A lista é de quem pode, e
    não de quem não pode: um `MII_AMBIENTE` esquecido, vazio ou digitado
    com erro ("producão") cai no lado fechado, e o erro aparece como um
    `/docs` que não abre no desenvolvimento, que se nota na hora, e não
    como um mapa público em produção, que ninguém nota.
    """
    if ambiente == "desenvolvimento":
        return {
            "docs_url": "/docs",
            "redoc_url": "/redoc",
            "openapi_url": "/openapi.json",
        }
    return {"docs_url": None, "redoc_url": None, "openapi_url": None}


_documentacao = enderecos_da_documentacao(config.ambiente)

app = FastAPI(
    title="Mii",
    description="Sistema para montar a escala de duplas.",
    version="0.1.0",
    lifespan=ciclo_de_vida,
    docs_url=_documentacao["docs_url"],
    redoc_url=_documentacao["redoc_url"],
    openapi_url=_documentacao["openapi_url"],
)

app.include_router(roteador_login)
app.include_router(roteador_pessoas)
app.include_router(roteador_partes)
app.include_router(roteador_designacoes)
app.include_router(roteador_rodizio)
app.include_router(roteador_ausencias)
app.include_router(roteador_usuarios)
app.include_router(roteador_eventos)
app.include_router(roteador_territorio)
app.include_router(roteador_campo)
app.include_router(roteador_fotos)
app.include_router(roteador_meu_campo)
app.include_router(roteador_avisos)
app.include_router(roteador_da_campanha)
app.include_router(roteador_da_visita)

# Teto para o corpo de uma requisição. O maior corpo legítimo hoje é o
# de uma sugestão com o máximo de 20 partes, 30 recusas e 40 ocupadas, que
# mede cerca de 4 KB no formato real (com `grupo` em toda parte, desde a
# Parte 22) -- a folga é pequena, e o teste do maior pedido é quem avisa
# se um campo novo a estourar. Uma semana gravada mede cerca de 1,7 KB; o
# login e o cadastro de pessoa ficam bem abaixo. Quem for baixar este
# número, ou acrescentar um campo por parte, precisa conferir aquela conta
# antes.
TAMANHO_MAXIMO_DO_CORPO = 4096

# As fotos dos territórios são a única exceção, e só nas rotas de envio:
# até 3 MB. O corpo só é lido depois de a sessão e o CSRF serem conferidos.
TAMANHO_MAXIMO_DA_FOTO = 3 * 1024 * 1024
ROTA_DE_FOTO = re.compile(r"/api/(territorios/[0-9]+/foto|mapa-dos-territorios)")


@app.middleware("http")
async def limitar_tamanho_do_corpo(request: Request, seguir: Any) -> Any:
    """Recusa corpos grandes **antes** de lê-los.

    Este middleware corrige uma falha que só apareceu quando alguém foi
    medir. A validação do Pydantic tem um `max_length` na senha, e era
    fácil supor que ele bastasse. Não basta, porque a ordem real das
    coisas é esta:

        Starlette lê o corpo inteiro do socket
          -> desserializa o JSON inteiro em memória
            -> o Pydantic valida o max_length
              -> só então a função de login começa a rodar

    Ou seja, o `max_length` protege o *hash* de receber lixo, mas não
    protege nada do custo de ler e desserializar. E como o erro de
    validação é levantado **antes** de a função entrar, ele também passa
    por fora do limite de tentativas — que mora dentro dela.

    O resultado, medido: um corpo de 19 MB foi lido, processado, devolveu
    `422`, e a tabela de tentativas ficou com **zero linhas**. Um
    atacante de um único endereço repetiria isso indefinidamente, sem
    gastar nenhuma tentativa e sem tocar em nenhuma senha, até o processo
    morrer por falta de memória.

    Aqui a decisão acontece olhando o `Content-Length`, antes de o corpo
    virar bytes na memória. Requisição com corpo mas sem `Content-Length`
    (`Transfer-Encoding: chunked`) é recusada com `411`, porque sem esse
    cabeçalho não há como decidir antes de ler — e ler é o que se quer
    evitar.

    Isto não substitui o limite equivalente no proxy reverso, que entra
    na Fase 4. Mas a defesa não pode morar só lá: quem fala direto com a
    API continua chegando aqui.
    """
    if request.method in ("POST", "PUT", "PATCH"):
        declarado = request.headers.get("content-length")

        if declarado is None:
            return JSONResponse(
                status_code=status.HTTP_411_LENGTH_REQUIRED,
                content={"detail": "informe_content_length"},
                headers={"Cache-Control": "no-store"},
            )

        try:
            tamanho = int(declarado)
        except ValueError:
            tamanho = TAMANHO_MAXIMO_DO_CORPO + 1

        limite = (
            TAMANHO_MAXIMO_DA_FOTO
            if request.method == "PUT" and ROTA_DE_FOTO.fullmatch(request.url.path)
            else TAMANHO_MAXIMO_DO_CORPO
        )
        if tamanho > limite:
            return JSONResponse(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                content={"detail": "corpo_grande_demais"},
                headers={"Cache-Control": "no-store"},
            )

    resposta: Any = await seguir(request)
    return resposta


# Depois do limite de corpo, e não antes: o último middleware registrado é
# o mais externo, e é ele que precisa enxergar também o 413 e o 411 que o
# anterior devolve sozinho.
instalar_cabecalhos(app)


@app.exception_handler(PoolTimeout)
async def pool_esgotado(pedido: Request, _: PoolTimeout) -> JSONResponse:
    """Sem conexão livre no pool: o serviço está ocupado, não quebrado.

    O login e a validação de sessão já tratavam isto um a um. Com as
    rotas de pessoas, cada rota nova precisaria lembrar do mesmo `try` --
    e a que esquecesse devolveria `500`, que leva o orquestrador a
    reiniciar um processo que só estava cheio. Aqui vale para todas.

    E deixa rastro no log. Pool esgotado é justamente o sinal que quem
    opera o sistema precisa ver -- um 503 que ninguém registra é um
    problema que só se descobre pela reclamação de quem usa.
    """
    registro.warning("pool de conexões esgotado: %s %s", pedido.method, pedido.url.path)
    resposta = sobrecarregado()
    return JSONResponse(
        status_code=resposta.status_code,
        content={"detail": resposta.detail},
        headers=resposta.headers,
    )


@app.exception_handler(SemanaFechada)
async def semana_fechada(_: Request, __: SemanaFechada) -> JSONResponse:
    """A escrita com data numa semana que o dono já fechou.

    Um tratador só, e não um `try` em cada rota do campo: a rota nova que
    esquecesse dele devolveria `500`. Fechar a semana é decisão do dono, e o
    Mii a respeita em todo lugar que grava com data (só o Relatório corrige).
    """
    resposta = recusa("semana_fechada")
    return JSONResponse(
        status_code=resposta.status_code,
        content={"detail": resposta.detail},
        headers=resposta.headers,
    )


@app.exception_handler(RequestValidationError)
async def erro_de_validacao(_: Request, erro: RequestValidationError) -> JSONResponse:
    """Responde a entrada malformada sem devolver o que foi enviado.

    Este handler existe por causa de um vazamento discreto: quando um
    campo falha na validação, o Pydantic inclui no erro o **valor
    recebido**, no campo `input`. Numa rota de login, isso significa que
    mandar uma senha de 200 caracteres produziria um `422` trazendo a
    senha de volta no corpo — e daí para um log de acesso ou um relatório
    de erro é um passo.

    A senha já é `SecretStr`, o que a protege em `repr` e em log. Esta é
    a segunda camada, para o caminho específico da validação.

    Devolvemos onde o erro aconteceu e de que tipo ele é, que é o que
    ajuda quem está integrando, e descartamos `input` e `ctx`, que são o
    que carrega o valor.
    """
    problemas: list[dict[str, Any]] = [
        {"campo": problema.get("loc"), "tipo": problema.get("type")}
        for problema in erro.errors()
    ]

    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": problemas},
        headers={"Cache-Control": "no-store"},
    )


@app.get("/saude")
async def saude() -> dict[str, str]:
    """Prova de vida (*liveness*): o processo está de pé?

    Quem hospeda a aplicação chama este endereço de tempos em tempos. Se
    ele parar de responder, o orquestrador conclui que o processo travou
    e o reinicia.

    A regra é que ele seja barato e **não dependa de mais ninguém**. Se
    aqui consultasse o banco, uma instabilidade do banco faria o
    orquestrador reiniciar a API em loop — sendo que a API estava
    perfeitamente viva e o problema era do outro lado.

    **É `async def` de propósito, e isso não é detalhe.** O FastAPI roda
    funções comuns (`def`) num pool de threads compartilhado, com 40
    vagas. O login também é `def`, e as requisições que esperam vaga no
    semáforo do Argon2 ficam paradas ocupando thread. Se elas tomassem
    todas as vagas, a prova de vida entraria na fila atrás delas,
    estouraria o tempo do health check, e o orquestrador reiniciaria uma
    aplicação que estava apenas ocupada.

    Como esta função não faz I/O nenhum, ela roda direto no laço de
    eventos e nunca disputa thread com ninguém. **A prova de vida tem de
    ser o caminho mais barato do processo**, e não pode compartilhar
    orçamento com o caminho mais caro.
    """
    return {"status": "ok", "ambiente": config.ambiente}


@app.get("/saude/pronto")
def pronto() -> dict[str, str]:
    """Prova de prontidão (*readiness*): dá para atender usuário agora?

    Aqui sim o banco é consultado, porque sem banco a aplicação não
    consegue fazer nada de útil. A distinção entre as duas verificações é
    um conceito central de operação:

    - falhou o *liveness*  -> reinicie o processo, ele travou;
    - falhou o *readiness* -> não mande usuários para cá por enquanto,
      mas não reinicie: provavelmente o problema é uma dependência
      externa que vai voltar sozinha.

    Devolver 503 (Service Unavailable) é o jeito de dizer isso em HTTP.
    """
    try:
        versao_do_banco()
    except Exception as erro:
        # A mensagem original pode conter a URL de conexão, e a URL
        # contém a senha. Por isso ela não é repassada para quem chamou:
        # só o tipo do erro, que já ajuda a diagnosticar sem vazar nada.
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"banco indisponível ({type(erro).__name__})",
        ) from erro

    # A versão do banco não sai na resposta: o endereço é público, e a versão
    # exata do PostgreSQL só ajuda quem procura vulnerabilidade conhecida. O
    # que importa a quem vigia é o `status`; a consulta já provou a conexão.
    return {"status": "ok"}


# Os arquivos que o navegador precisa reler a cada visita (ver abaixo).
SEM_CACHE = frozenset({"sw.js", "manifest.webmanifest"})


def servir_o_front(aplicacao: FastAPI, pasta: Path) -> None:
    """Faz a API entregar o build do front, para haver uma origem só.

    Em produção não existe o Vite: o navegador fala só com a API, que
    devolve os arquivos estáticos e o `index.html` para qualquer rota do
    React Router (`/irmas`, `/semana`...). Sem isso, recarregar a página
    numa rota do front daria 404.

    É registrado por último, de propósito: as rotas da API vêm antes e
    têm precedência. Um caminho sob `/api` que não existe continua sendo
    404 em JSON, e não a tela inicial.

    Duas exceções para o app instalável (ADR 0019):

    - **Arquivo que falta é 404.** Um caminho com extensão (`/sw.js`,
      `/icone.png`) é um arquivo, e não uma rota do React. Devolver o
      `index.html` no lugar dele faria o registro do service worker falhar
      em silêncio, por tipo errado, em vez de dizer que o arquivo sumiu.
    - **O service worker e o manifesto não ficam em cache.** É o navegador
      quem confere se o `sw.js` mudou; se o Cloudflare guardasse uma cópia
      velha, a versão nova nunca chegaria aos celulares.
    """
    raiz = pasta.resolve()
    index = raiz / "index.html"

    @aplicacao.get("/{caminho:path}", include_in_schema=False)
    def front(caminho: str) -> FileResponse:
        if caminho == "api" or caminho.startswith("api/"):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
        candidato = (raiz / caminho).resolve()
        # `is_relative_to` barra `..` na URL: o arquivo precisa estar
        # dentro da pasta do build.
        if candidato.is_file() and candidato.is_relative_to(raiz):
            if caminho in SEM_CACHE:
                return FileResponse(candidato, headers={"Cache-Control": "no-cache"})
            return FileResponse(candidato)
        if "." in caminho.rsplit("/", 1)[-1]:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
        return FileResponse(index)


if config.pasta_estatica and Path(config.pasta_estatica).is_dir():
    servir_o_front(app, Path(config.pasta_estatica))
