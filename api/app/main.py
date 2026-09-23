"""Ponto de entrada da API do Mii.

Este arquivo e o que o uvicorn procura quando o container sobe. A variavel
`app` aqui embaixo e a aplicacao inteira: o comando `app.main:app` no
Dockerfile significa "no modulo app.main, pegue o objeto chamado app".
"""

from fastapi import FastAPI, HTTPException, status

from .banco import versao_do_banco
from .config import config

# O objeto que representa a API. O que aparece em title e version nao e
# enfeite: o FastAPI usa esses dados para gerar sozinho a documentacao
# interativa em /docs.
app = FastAPI(
    title="Mii",
    description="Sistema para montar a escala de duplas.",
    version="0.1.0",
)


@app.get("/saude")
def saude() -> dict[str, str]:
    """Prova de vida (*liveness*): o processo esta de pe?

    Quem hospeda a aplicacao chama este endereco de tempos em tempos. Se
    ele parar de responder, o orquestrador conclui que o processo travou e
    o reinicia.

    A regra e que ele seja barato e **nao dependa de mais ninguem**. Se
    aqui consultasse o banco, uma instabilidade do banco faria o
    orquestrador reiniciar a API em loop -- sendo que a API estava
    perfeitamente viva e o problema era do outro lado.
    """
    return {"status": "ok", "ambiente": config.ambiente}


@app.get("/saude/pronto")
def pronto() -> dict[str, str]:
    """Prova de prontidao (*readiness*): da para atender usuario agora?

    Aqui sim o banco e consultado, porque sem banco a aplicacao nao
    consegue fazer nada de util. A distincao entre as duas verificacoes e
    um conceito central de operacao:

    - falhou o *liveness*  -> reinicie o processo, ele travou;
    - falhou o *readiness* -> nao mande usuarios para ca por enquanto,
      mas nao reinicie: provavelmente o problema e uma dependencia
      externa que vai voltar sozinha.

    Devolver 503 (Service Unavailable) e o jeito de dizer isso em HTTP.
    """
    try:
        versao = versao_do_banco()
    except Exception as erro:
        # A mensagem original pode conter a URL de conexao, e a URL
        # contem a senha. Por isso ela nao e repassada para quem chamou:
        # so o tipo do erro, que ja ajuda a diagnosticar sem vazar nada.
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"banco indisponivel ({type(erro).__name__})",
        ) from erro

    return {"status": "ok", "banco": versao}
