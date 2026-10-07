"""Testes da sessão, do cookie e do CSRF.

O token de sessão **é a credencial** a partir do momento em que existe:
quem o tiver entra sem senha, sem passar pelo limite de tentativas e sem
disparar nada. Por isso cada teste aqui corresponde a uma forma concreta
de essa credencial ser roubada, forjada ou sobreviver a um incidente.
"""

import pytest
from fastapi.testclient import TestClient

from app import sessoes, usuarios
from app.banco import conexao
from app.csrf import CABECALHO
from app.seguranca import gerar_hash
from app.sessoes import COOKIE_CSRF, COOKIE_SESSAO

pytestmark = pytest.mark.banco


def autenticar(cliente: TestClient, usuario: dict[str, str]) -> None:
    resposta = cliente.post("/api/login", json=usuario)
    assert resposta.status_code == 204


def test_o_login_entrega_os_dois_cookies(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    resposta = cliente.post("/api/login", json=usuario)

    assert resposta.status_code == 204
    assert COOKIE_SESSAO in cliente.cookies
    assert COOKIE_CSRF in cliente.cookies


def test_o_cookie_de_sessao_tem_os_atributos_certos(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Cada atributo responde a um ataque, e faltar um deles é silencioso.

    `HttpOnly` impede que um script injetado **copie** a sessão para
    fora; `Secure` impede que ela viaje em claro numa rede hostil;
    `SameSite=Strict` impede que o navegador a anexe numa requisição
    nascida em outro site, que é a base do CSRF.

    O prefixo `__Host-` é o navegador validando a nossa configuração:
    ele só aceita o cookie se vier com `Secure`, com `Path=/` e **sem**
    `Domain`.
    """
    resposta = cliente.post("/api/login", json=usuario)

    emitidos = resposta.headers.get_list("set-cookie")
    sessao = next(c for c in emitidos if c.startswith(COOKIE_SESSAO))

    assert "HttpOnly" in sessao
    assert "Secure" in sessao
    assert "SameSite=strict" in sessao.replace("SameSite=Strict", "SameSite=strict")
    assert "Path=/" in sessao
    assert "Domain" not in sessao


def test_o_cookie_de_csrf_precisa_ser_legivel(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Este é o único cookie que **não** pode ser HttpOnly.

    O mecanismo de duplo envio depende de o front conseguir ler o valor
    para repeti-lo num cabeçalho. Marcá-lo como HttpOnly quebraria a
    proteção inteira — e de um jeito que parece mais seguro.
    """
    resposta = cliente.post("/api/login", json=usuario)

    emitidos = resposta.headers.get_list("set-cookie")
    token_csrf = next(c for c in emitidos if c.startswith(COOKIE_CSRF))

    assert "HttpOnly" not in token_csrf
    assert "Secure" in token_csrf


def test_nenhum_fracasso_emite_cookie(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Fracasso não pode deixar rastro que distinga um caso do outro.

    Se o `Set-Cookie` aparecesse só no caminho da conta ativa, os três
    fracassos deixariam de ser indistinguíveis — e status e corpo
    iguais não esconderiam isso.
    """
    inexistente = cliente.post(
        "/api/login", json={"email": "ninguem@exemplo.com", "senha": "senha qualquer"}
    )
    errada = cliente.post(
        "/api/login", json={"email": usuario["email"], "senha": "senha errada aqui"}
    )

    assert inexistente.headers.get_list("set-cookie") == []
    assert errada.headers.get_list("set-cookie") == []


def test_o_banco_guarda_o_hash_e_nunca_o_token(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Vazar a tabela de sessões não pode entregar sessões utilizáveis.

    Com o hash guardado, o atacante teria uma lista de SHA-256 de
    valores de 256 bits sorteados — nada a adivinhar. Com o token cru,
    ele teria as sessões prontas para usar.
    """
    autenticar(cliente, usuario)
    token = cliente.cookies[COOKIE_SESSAO]

    # A consulta filtra pelo usuário de propósito. A primeira versão
    # deste teste lia `SELECT token_hash FROM sessao` sem cláusula:
    # passava sozinho e falhava na suíte completa, porque pegava a sessão
    # de outro teste. Teste que depende da ordem é teste que vai falhar
    # um dia, sozinho, sem ninguém ter mexido em nada.
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT s.token_hash
            FROM sessao s
            JOIN usuario u ON u.id = s.usuario_id
            WHERE u.email = %s
            ORDER BY s.criada_em DESC
            LIMIT 1
            """,
            (usuario["email"],),
        )
        guardado = str(cursor.fetchone()[0])  # type: ignore[index]

    assert guardado != token
    assert guardado == sessoes.digerir(token)
    assert len(guardado) == 64


def test_cada_login_gera_uma_sessao_nova(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Defesa contra **fixação de sessão**.

    O ataque: o agressor planta um identificador no navegador da vítima,
    ela faz login, e o identificador que ele já conhece passa a valer
    como autenticado. Reaproveitar um token que existia antes da
    autenticação é o que torna isso possível.

    Aqui o token nasce sorteado dentro da criação da sessão, então dois
    logins nunca produzem o mesmo.
    """
    autenticar(cliente, usuario)
    primeiro = cliente.cookies[COOKIE_SESSAO]

    autenticar(cliente, usuario)
    segundo = cliente.cookies[COOKIE_SESSAO]

    assert primeiro != segundo


def test_sem_cookie_nao_ha_acesso(cliente: TestClient) -> None:
    cliente.cookies.clear()

    assert cliente.get("/api/eu").status_code == 401


def test_token_inventado_nao_vale(cliente: TestClient) -> None:
    cliente.cookies.clear()
    cliente.cookies.set(COOKIE_SESSAO, "token-que-eu-inventei-agora")

    assert cliente.get("/api/eu").status_code == 401
    cliente.cookies.clear()


def test_logout_revoga_no_servidor(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Apagar o cookie não basta: quem copiou o valor continua com ele.

    Por isso o teste guarda o token, faz logout, e **reapresenta o token
    guardado**. É exatamente o que um atacante faria.
    """
    autenticar(cliente, usuario)
    token = cliente.cookies[COOKIE_SESSAO]
    token_csrf = cliente.cookies[COOKIE_CSRF]

    assert (
        cliente.post("/api/logout", headers={CABECALHO: token_csrf}).status_code == 204
    )

    cliente.cookies.clear()
    cliente.cookies.set(COOKIE_SESSAO, token)

    assert cliente.get("/api/eu").status_code == 401
    cliente.cookies.clear()


def test_logout_sem_token_de_csrf_e_recusado(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """403, e não 401: a pessoa está autenticada, falta a prova de intenção."""
    autenticar(cliente, usuario)

    assert cliente.post("/api/logout").status_code == 403
    assert cliente.get("/api/eu").status_code == 200  # continua logada


def test_csrf_com_token_errado_e_recusado(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """O cabeçalho precisa bater com o cookie, não apenas existir.

    É o ponto do duplo envio: o site atacante consegue provocar a
    requisição, mas não consegue **ler** o cookie do Mii para descobrir
    o que pôr no cabeçalho.
    """
    autenticar(cliente, usuario)

    recusada = cliente.post("/api/logout", headers={CABECALHO: "nao-e-o-token"})

    assert recusada.status_code == 403


def test_trocar_a_senha_derruba_as_sessoes_anteriores(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """A razão de a coluna `senha_alterada_em` existir desde a parte 4.

    O cenário que ela cobre: a senha vaza, o dono troca — e a sessão que
    o atacante já tinha aberto continuaria valendo, porque trocar senha
    não toca em cookie nenhum. Ele seguiria dentro do sistema **depois**
    da correção que a pessoa acha que resolveu o problema.
    """
    autenticar(cliente, usuario)
    assert cliente.get("/api/eu").status_code == 200

    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET senha_alterada_em = now() WHERE email = %s",
            (usuario["email"],),
        )

    assert cliente.get("/api/eu").status_code == 401


def test_desativar_a_conta_derruba_a_sessao(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Conta desativada que continua entrando não está desativada.

    A verificação acontece a cada requisição, e não só no login — senão
    a desativação só valeria quando a sessão expirasse sozinha, o que
    pode ser horas depois.
    """
    autenticar(cliente, usuario)

    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET ativo = false WHERE email = %s", (usuario["email"],)
        )

    assert cliente.get("/api/eu").status_code == 401


def test_sessao_expirada_nao_vale(cliente: TestClient, usuario: dict[str, str]) -> None:
    """Sessão sem prazo é uma chave que alguém copiou e usa para sempre.

    O teste envelhece a sessão no banco em vez de esperar doze horas.
    """
    autenticar(cliente, usuario)

    # Só as sessões do usuário de teste. A primeira versão deste teste
    # envelhecia a tabela inteira -- e, como os testes rodam no banco do
    # desenvolvimento, derrubava a sessão de quem estivesse usando o Mii no
    # navegador ao mesmo tempo. O sintoma parecia "o reload desloga".
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            UPDATE sessao SET expira_em = now() - interval '1 minute'
             WHERE usuario_id = (SELECT id FROM usuario WHERE email = %s)
            """,
            (usuario["email"],),
        )

    assert cliente.get("/api/eu").status_code == 401


def test_o_que_o_eu_devolve_e_so_o_necessario(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Nem hash, nem e-mail, nem id — nada além do que a tela precisa.

    `dirigente` entrou com o "Meu campo" (ADR 0018): a tela precisa saber se
    mostra a entrada, e é um booleano, não um identificador.
    """
    autenticar(cliente, usuario)

    resposta = cliente.get("/api/eu")

    assert resposta.status_code == 200
    assert set(resposta.json()) == {"nome", "papel", "dirigente"}
    assert "senha" not in resposta.text
    assert usuario["email"] not in resposta.text
    assert resposta.headers["cache-control"] == "no-store"


def test_trocar_senha_marca_o_instante_e_derruba_as_sessoes(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """A função que existe para a defesa ter um gatilho.

    Uma auditoria encontrou o buraco: a validação de sessão exigia
    `criada_em > senha_alterada_em`, o teste exercitava isso com um
    `UPDATE` à mão, e **nenhum código do sistema escrevia na coluna**. A
    defesa estava armada e nada a disparava.

    Este teste é o que impede que ela volte a ficar assim: ele usa a
    função de verdade, e não SQL escrito no próprio teste.
    """
    autenticar(cliente, usuario)
    assert cliente.get("/api/eu").status_code == 200

    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT id FROM usuario WHERE email = %s", (usuario["email"],))
        id_usuario = int(cursor.fetchone()[0])  # type: ignore[index]

    usuarios.trocar_senha(id_usuario, gerar_hash("uma senha nova e comprida"))

    assert cliente.get("/api/eu").status_code == 401


def test_o_rehash_nao_marca_troca_de_senha(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """O contraponto do teste acima, e a razão de haver duas funções.

    Encarecer o hash não é trocar a senha. Se o rehash mexesse em
    `senha_alterada_em`, subir o custo do Argon2 derrubaria **todo
    mundo** de uma vez — justamente o que o caminho de rehash
    silencioso existe para evitar.
    """
    autenticar(cliente, usuario)

    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT id FROM usuario WHERE email = %s", (usuario["email"],))
        id_usuario = int(cursor.fetchone()[0])  # type: ignore[index]

    usuarios.atualizar_hash(id_usuario, gerar_hash("outra senha bem comprida"))

    assert cliente.get("/api/eu").status_code == 200


def test_o_eu_repoe_o_cookie_de_csrf_quando_ele_falta(
    cliente: TestClient, usuario: dict[str, str]
) -> None:
    """Sem isto dá para ficar com uma sessão que não se consegue encerrar.

    O cookie de CSRF é o único legível por JavaScript, e era emitido só
    no login. Se sumisse, a pessoa ficaria com sessão **válida** e sem
    como obter outro: o logout exige CSRF e responderia 403, e só o
    login reemitia.
    """
    autenticar(cliente, usuario)
    cliente.cookies.delete(COOKIE_CSRF)
    assert COOKIE_CSRF not in cliente.cookies

    resposta = cliente.get("/api/eu")

    assert resposta.status_code == 200
    assert COOKIE_CSRF in cliente.cookies

    # E com o token de volta, o logout funciona de novo.
    saida = cliente.post(
        "/api/logout", headers={CABECALHO: cliente.cookies[COOKIE_CSRF]}
    )
    assert saida.status_code == 204
