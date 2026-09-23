"""Ponto de entrada da API do Mii.

Este arquivo e o que o uvicorn procura quando o container sobe. A variavel
`app` aqui embaixo e a aplicacao inteira: o comando `app.main:app` no
Dockerfile significa "no modulo app.main, pegue o objeto chamado app".
"""

from fastapi import FastAPI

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
    """Responde se a API esta de pe.

    Isto se chama *health check* e e um dos habitos mais uteis de DevOps.
    Quem hospeda a aplicacao (o Docker, o Kubernetes, o Render) chama este
    endereco de tempos em tempos. Se ele parar de responder, o orquestrador
    sabe que a aplicacao morreu e pode reinicia-la ou parar de mandar
    usuarios para ela.

    A regra e que ele seja barato: nada de consultar banco ou chamar outro
    servico aqui, senao a verificacao vira peso em vez de ajuda.
    """
    return {"status": "ok"}
