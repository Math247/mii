"""Testes do endpoint de login.

Cada teste aqui corresponde a um ataque concreto. Não há teste por
cobertura: se um deles quebrar, alguma proteção real deixou de existir.

Todos precisam do PostgreSQL de pé, por isso o marcador `banco`. Para
rodar só o que dispensa o banco: `pytest -m "not banco"`.
"""

import time

import pytest
from fastapi.testclient import TestClient

from app.banco import conexao
from app.tentativas import LIMITE_POR_IP

pytestmark = pytest.mark.banco

SENHA_ERRADA = "esta senha nao e a certa"
INEXISTENTE = "nao.existe.ninguem@exemplo.com"


def test_senha_certa_entra(cliente: TestClient, usuario: dict[str, str]) -> None:
    resposta = cliente.post("/api/login", json=usuario)

    assert resposta.status_code == 204
    assert resposta.headers["cache-control"] == "no-store"


def test_os_tres_fracassos_sao_indistinguiveis(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """E-mail inexistente, senha errada e conta inativa: a mesma resposta.

    Esta é a defesa contra **enumeração de usuários**. Se as respostas
    diferissem, bastaria varrer uma lista de e-mails para descobrir quais
    têm conta — e num sistema que guarda designações de irmãs, essa lista
    já é vazamento de dado pessoal por si só, além de ser o insumo que
    torna a força bruta viável.

    O caso da conta inativa é o que mais gente erra, porque parece
    gentileza avisar. Note que comparamos **status e corpo**: um `403`
    para conta inativa contra `401` para senha errada entregaria o mesmo
    dado que a mensagem escondeu, e o atacante lê a resposta direto, sem
    passar por tela nenhuma.
    """
    inexistente = cliente.post(
        "/api/login", json={"email": INEXISTENTE, "senha": SENHA_ERRADA}
    )
    senha_errada = cliente.post(
        "/api/login", json={"email": usuario["email"], "senha": SENHA_ERRADA}
    )

    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET ativo = false WHERE email = %s", (usuario["email"],)
        )

    inativa = cliente.post("/api/login", json=usuario)  # senha CERTA, conta desativada

    assert inexistente.status_code == senha_errada.status_code == inativa.status_code
    assert inexistente.content == senha_errada.content == inativa.content


def test_os_tempos_nao_entregam_se_a_conta_existe(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """A mensagem genérica não vale nada se o cronômetro responde.

    Sem o hash descartável, o fluxo devolve em poucos milissegundos
    quando o e-mail não existe — a consulta volta vazia e acabou — e em
    centenas de milissegundos quando existe, porque paga o Argon2. Não é
    um canal sutil: é uma diferença de ordens de grandeza, visível no
    painel de rede do navegador.

    A asserção é folgada de propósito. Medir tempo em CI é instável, e um
    teste que falha sozinho de vez em quando é um teste que as pessoas
    desativam. Uma razão abaixo de três já descarta a diferença de
    ordem de grandeza, que é o que importa.
    """

    def medir(email: str) -> float:
        inicio = time.perf_counter()
        cliente.post("/api/login", json={"email": email, "senha": SENHA_ERRADA})
        return time.perf_counter() - inicio

    sem_conta = min(medir(INEXISTENTE) for _ in range(3))
    com_conta = min(medir(usuario["email"]) for _ in range(3))

    maior, menor = max(sem_conta, com_conta), min(sem_conta, com_conta)

    assert maior / menor < 3, (
        f"tempos muito diferentes: sem conta {sem_conta:.3f}s, "
        f"com conta {com_conta:.3f}s"
    )


def test_a_senha_nao_volta_no_erro_de_validacao(cliente: TestClient) -> None:
    """Senha comprida demais não pode ser devolvida no corpo do erro.

    O Pydantic inclui o valor recebido no campo `input` do erro. Sem o
    handler que o remove, uma senha de 200 caracteres voltaria no `422` —
    e dali para um log de acesso é um passo.
    """
    senha = "x" * 200

    resposta = cliente.post(
        "/api/login", json={"email": "a@exemplo.com", "senha": senha}
    )

    assert resposta.status_code == 422
    assert senha not in resposta.text
    assert "input" not in resposta.text


def test_o_email_nunca_volta_na_resposta(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Nem o e-mail, nem o hash, nem qualquer eco da entrada.

    O `senha_hash` na resposta daria ao atacante o alvo para quebrar
    offline sem precisar do banco. Vale para qualquer rota, e o teste
    existe aqui porque é aqui que o objeto de usuário é lido.
    """
    resposta = cliente.post(
        "/api/login", json={"email": usuario["email"], "senha": SENHA_ERRADA}
    )

    assert "senha_hash" not in resposta.text
    assert "argon2" not in resposta.text
    assert usuario["email"] not in resposta.text


def test_falhas_demais_bloqueiam_o_endereco(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Depois do limite, a resposta muda para 429 com Retry-After.

    Sem isto, o único freio é o custo do Argon2 — que a paralelização
    resolve para o atacante.

    Repare que o bloqueio é por **endereço**, e não por conta. Contar na
    linha do usuário pareceria mais simples e criaria uma arma apontada
    para o dono: quem soubesse o e-mail dele poderia trancá-lo do lado de
    fora de propósito.
    """
    for _ in range(LIMITE_POR_IP):
        cliente.post(
            "/api/login", json={"email": usuario["email"], "senha": SENHA_ERRADA}
        )

    bloqueada = cliente.post(
        "/api/login", json={"email": usuario["email"], "senha": SENHA_ERRADA}
    )

    assert bloqueada.status_code == 429
    assert int(bloqueada.headers["retry-after"]) > 0

    # E o bloqueio vale mesmo com a senha certa: ele acontece antes de a
    # senha ser olhada, o que é o que impede o custo do Argon2 de ser
    # usado contra nós.
    com_senha_certa = cliente.post("/api/login", json=usuario)
    assert com_senha_certa.status_code == 429


def test_cabecalho_forjado_nao_escapa_do_limite(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Inventar um `X-Forwarded-For` a cada tentativa não contorna nada.

    Esta é a falha que **parece funcionar** quando não se testa: um
    limite que confia no cabeçalho sem restrição conta até um e nunca
    dispara, e nada no comportamento normal denuncia isso.

    Como não há proxy declarado na configuração, o cabeçalho é ignorado e
    todas as tentativas caem no mesmo endereço real.
    """
    for i in range(LIMITE_POR_IP):
        cliente.post(
            "/api/login",
            json={"email": usuario["email"], "senha": SENHA_ERRADA},
            headers={"X-Forwarded-For": f"203.0.113.{i + 1}"},
        )

    resposta = cliente.post(
        "/api/login",
        json={"email": usuario["email"], "senha": SENHA_ERRADA},
        headers={"X-Forwarded-For": "203.0.113.200"},
    )

    assert resposta.status_code == 429


def test_corpo_grande_e_recusado_antes_de_ser_lido(cliente: TestClient) -> None:
    """Corpo enorme leva 413, e não 422.

    A diferença não é cosmética. O `422` significa "li o seu corpo
    inteiro, desserializei e não gostei" — ou seja, o custo já foi pago.
    O `413` significa "nem li", e é decidido pelo `Content-Length`.

    Esta falha foi encontrada por uma auditoria, medindo: um corpo de
    19 MB era lido e processado, devolvia `422`, e **não gerava linha na
    tabela de tentativas** — porque o erro de validação acontece antes de
    a função de login começar, e o limitador mora dentro dela. Um
    atacante repetiria isso sem gastar tentativa e sem tocar em senha,
    até o processo morrer por falta de memória.
    """
    resposta = cliente.post(
        "/api/login",
        json={"email": "a@exemplo.com", "senha": "x" * 100_000},
    )

    assert resposta.status_code == 413


def test_requisicao_sem_content_length_e_recusada(cliente: TestClient) -> None:
    """Sem `Content-Length` não há como decidir antes de ler.

    É o caso do `Transfer-Encoding: chunked`. Recusar com `411` é o lado
    seguro: aceitar significaria ler para descobrir o tamanho, que é
    exatamente o custo que se quer evitar.
    """
    resposta = cliente.post(
        "/api/login",
        content=iter([b'{"email":"a@exemplo.com","senha":"12345678901234"}']),
    )

    assert resposta.status_code == 411


def test_os_tres_fracassos_tambem_tem_os_mesmos_cabecalhos(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Igualdade de status e corpo não basta: os cabeçalhos também contam.

    Este teste existe por antecipação. Hoje os três caminhos já são
    idênticos, mas é aqui que a próxima diferença vai nascer: quando o
    `Set-Cookie` existir, o jeito mais natural de errar é emiti-lo apenas
    no caminho da conta ativa — e status e corpo continuariam iguais,
    escondendo o vazamento.
    """
    inexistente = cliente.post(
        "/api/login", json={"email": INEXISTENTE, "senha": SENHA_ERRADA}
    )
    senha_errada = cliente.post(
        "/api/login", json={"email": usuario["email"], "senha": SENHA_ERRADA}
    )

    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET ativo = false WHERE email = %s", (usuario["email"],)
        )

    inativa = cliente.post("/api/login", json=usuario)

    def relevantes(resposta: object) -> dict[str, str]:
        # `date` muda entre requisições e não carrega informação sobre a
        # conta; o resto precisa ser idêntico.
        cabecalhos = dict(resposta.headers)  # type: ignore[attr-defined]
        cabecalhos.pop("date", None)
        return cabecalhos

    assert relevantes(inexistente) == relevantes(senha_errada) == relevantes(inativa)
