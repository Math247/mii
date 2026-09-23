"""Testes dos dois enderecos de verificacao de saude.

Vale reparar na diferenca entre eles, porque ela se repete em todo o
projeto: `/saude` nao toca em nada externo e por isso pode ser testado
sempre; `/saude/pronto` consulta o banco e so roda quando ha banco de pe,
o que o marcador `@pytest.mark.banco` sinaliza.
"""

import pytest
from fastapi.testclient import TestClient

from app.config import config


def test_saude_responde_que_esta_viva(cliente: TestClient) -> None:
    """O endereco de *liveness* responde 200 sem depender de ninguem."""
    resposta = cliente.get("/saude")

    assert resposta.status_code == 200
    assert resposta.json()["status"] == "ok"


def test_saude_informa_o_ambiente(cliente: TestClient) -> None:
    """A resposta diz em que ambiente a aplicacao acha que esta.

    Parece detalhe, mas evita a confusao mais cara que existe em
    operacao: achar que se esta olhando homologacao quando se esta
    olhando producao.
    """
    resposta = cliente.get("/saude")

    assert resposta.json()["ambiente"] == config.ambiente


@pytest.mark.banco
def test_pronto_responde_quando_o_banco_esta_de_pe(cliente: TestClient) -> None:
    """O endereco de *readiness* confirma que a API alcanca o banco.

    Marcado com `banco` porque precisa do PostgreSQL rodando. Para rodar
    so o que nao depende do banco: `pytest -m "not banco"`.
    """
    resposta = cliente.get("/saude/pronto")

    assert resposta.status_code == 200
    assert "PostgreSQL" in resposta.json()["banco"]


def test_pronto_devolve_503_quando_o_banco_falha(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Banco fora do ar deve virar 503, e nao 500.

    Aqui esta a graca do teste automatizado: para verificar isto na mao
    seria preciso derrubar o PostgreSQL de verdade. Com o `monkeypatch`,
    substituimos a funcao que fala com o banco por uma que so levanta
    erro, durante este teste e somente ele -- o pytest desfaz a troca
    sozinho ao terminar.

    A diferenca entre 503 e 500 nao e cosmetica. O 503 diz "estou de pe,
    mas uma dependencia minha caiu; nao me mande usuarios e nao me
    reinicie". O 500 diz "eu quebrei", e leva o orquestrador a reiniciar
    uma aplicacao que nao tinha defeito nenhum.
    """

    def falhar() -> str:
        raise RuntimeError("conexao recusada")

    monkeypatch.setattr("app.main.versao_do_banco", falhar)

    resposta = cliente.get("/saude/pronto")

    assert resposta.status_code == 503


def test_erro_do_banco_nao_vaza_a_senha(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A senha do banco nao pode aparecer na resposta de erro.

    Este e um teste de seguranca, e ele existe por um motivo concreto: a
    mensagem de erro do driver costuma conter a URL de conexao, e a URL
    contem a senha. Repassar a excecao crua para quem chamou e um
    vazamento classico -- basta alguem derrubar o banco de proposito para
    ler a credencial na resposta.

    Simulamos exatamente esse erro perigoso, com a senha real dentro da
    mensagem, e exigimos que ela nao chegue ao cliente.
    """
    senha = config.postgres_password.get_secret_value()

    def falhar_vazando_a_senha() -> str:
        raise RuntimeError(f"falha ao conectar em {config.banco_url}")

    monkeypatch.setattr("app.main.versao_do_banco", falhar_vazando_a_senha)

    resposta = cliente.get("/saude/pronto")

    assert resposta.status_code == 503
    assert senha not in resposta.text
