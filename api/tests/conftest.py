"""Pecas compartilhadas pelos testes.

O `conftest.py` e um arquivo especial do pytest: tudo que estiver aqui
fica disponivel para os testes da pasta, sem precisar importar. E o lugar
das *fixtures* -- os pedacos de preparacao que varios testes reutilizam.
"""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def cliente() -> Iterator[TestClient]:
    """Um cliente HTTP que fala com a aplicacao sem subir servidor.

    O TestClient chama a aplicacao **em memoria**, no mesmo processo do
    teste. Nao ha porta aberta, nao ha rede, nao ha uvicorn. Isso torna o
    teste rapido e, mais importante, deixa-o independente de o ambiente
    estar no ar.

    Um teste que depende de servidor rodando falha por motivos que nao
    tem a ver com o codigo -- e teste que falha sem motivo real e teste
    que as pessoas aprendem a ignorar.

    Qualquer funcao de teste que declare um parametro chamado `cliente`
    recebe este objeto pronto. E assim que fixture funciona: pelo nome.
    """
    with TestClient(app) as c:
        yield c
