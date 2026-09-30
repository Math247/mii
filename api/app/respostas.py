"""Respostas de erro que mais de uma rota precisa dar igual.

Existe para que a mesma situação produza sempre a mesma resposta. Quando
cada rota monta a sua, elas divergem devagar — e divergência de resposta
entre caminhos que deveriam ser iguais é, neste projeto, exatamente o que
vaza informação.
"""

from fastapi import HTTPException, status


def sobrecarregado() -> HTTPException:
    """A resposta para "não consigo atender agora, tente de novo".

    Vale para todas as formas de saturação: sem vaga no semáforo do
    Argon2, sem conexão livre no pool do banco, sem recurso em geral. As
    três são o mesmo fato do ponto de vista de quem chamou — o serviço
    está **ocupado, não quebrado**.

    Um `500` aqui mentiria sobre a natureza do problema, e mentira em
    código de status custa caro: ela leva o orquestrador a reiniciar um
    processo que estava apenas cheio, transformando pico de carga em
    queda.
    """
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="tente_novamente",
        headers={"Retry-After": "5", "Cache-Control": "no-store"},
    )


def recusa(
    detalhe: str, codigo: int = status.HTTP_422_UNPROCESSABLE_CONTENT
) -> HTTPException:
    """Um pedido recusado pelo conteúdo, com o motivo como código.

    Sem cache, como toda resposta das rotas logadas: uma recusa pode dizer
    algo sobre o que existe no cadastro.
    """
    return HTTPException(
        status_code=codigo, detail=detalhe, headers={"Cache-Control": "no-store"}
    )
