"""O aviso da véspera (ADR 0019).

A cifra e a assinatura são provadas de ponta a ponta sem rede: o teste faz o
papel do navegador (gera as chaves dele e decifra o que o Mii mandou) e o do
serviço de push (confere a assinatura com a chave pública do Mii). O envio de
verdade é trocado por um dublê.
"""

import base64
import datetime
import http.client
import json
from collections.abc import Iterator
from typing import Any

import http_ece
import pytest
from conftest import QUARTA_D, Cenario, csrf
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, utils
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app import avisos, meu_campo
from app.avisos import Inscricao
from app.banco import conexao
from app.config import config
from app.meu_campo import MinhaSaida, Territorio

ENDPOINT = "https://fcm.googleapis.com/fcm/send/inscricao-de-teste"


def _b64(dados: bytes) -> str:
    return base64.urlsafe_b64encode(dados).rstrip(b"=").decode()


def _de_b64(texto: str) -> bytes:
    return base64.urlsafe_b64decode(texto + "=" * (-len(texto) % 4))


class Navegador:
    """As chaves que um navegador gera ao se inscrever."""

    def __init__(self) -> None:
        self.privada = ec.generate_private_key(ec.SECP256R1())
        self.p256dh = _b64(
            self.privada.public_key().public_bytes(
                serialization.Encoding.X962,
                serialization.PublicFormat.UncompressedPoint,
            )
        )
        self.auth_bytes = b"0123456789abcdef"
        self.auth = _b64(self.auth_bytes)


@pytest.fixture
def chaves(monkeypatch: pytest.MonkeyPatch) -> tuple[str, str]:
    privada, publica = avisos.gerar_chaves()
    monkeypatch.setattr(config, "vapid_chave_privada", SecretStr(privada))
    monkeypatch.setattr(config, "vapid_chave_publica", publica)
    return privada, publica


# ---------------------------------------------------------------------
# A inscrição: só serviços de push conhecidos (SSRF)
# ---------------------------------------------------------------------


@pytest.mark.parametrize(
    "endpoint",
    [
        ENDPOINT,
        "https://web.push.apple.com/QGz",
        "https://updates.push.services.mozilla.com/wpush/v2/x",
        "https://wns2-bl2p.notify.windows.com/w/?token=x",
    ],
)
def test_aceita_os_servicos_de_push(endpoint: str) -> None:
    n = Navegador()
    avisos.conferir(endpoint, n.p256dh, n.auth)


@pytest.mark.parametrize(
    "endpoint",
    [
        "http://fcm.googleapis.com/fcm/send/x",  # sem TLS
        "https://db:5432/",  # a rede interna: o ataque que a lista fecha
        "https://127.0.0.1/",
        "https://exemplo.com/push",
        "https://fcm.googleapis.com.exemplo.com/x",  # o domínio de outro
        "https://naoapple.com/x",
        "https://fcm.googleapis.com:8443/x",
        "https://alguem@fcm.googleapis.com/x",
        # O que `urlsplit` aceita e o `urllib` entende diferente (auditoria).
        "https://a%00.push.apple.com/x",
        "https://" + "a" * 64 + ".push.apple.com/x",
        "https://fcm.googleapis.com:abc/x",
    ],
)
def test_recusa_o_que_nao_e_servico_de_push(endpoint: str) -> None:
    n = Navegador()
    with pytest.raises(avisos.InscricaoInvalida):
        avisos.conferir(endpoint, n.p256dh, n.auth)


def test_recusa_chaves_fora_do_formato() -> None:
    n = Navegador()
    with pytest.raises(avisos.InscricaoInvalida):
        avisos.conferir(ENDPOINT, _b64(b"\x04" + b"x" * 10), n.auth)
    with pytest.raises(avisos.InscricaoInvalida):
        avisos.conferir(ENDPOINT, n.p256dh, _b64(b"curto"))
    with pytest.raises(avisos.InscricaoInvalida):
        avisos.conferir(ENDPOINT, "não é base64!", n.auth)


# ---------------------------------------------------------------------
# A cifra e a assinatura
# ---------------------------------------------------------------------


def test_o_navegador_decifra_o_que_o_mii_manda() -> None:
    n = Navegador()
    cifrado = avisos.cifrar(b'{"titulo": "oi"}', n.p256dh, n.auth)
    assert b"oi" not in cifrado
    claro = http_ece.decrypt(
        cifrado, private_key=n.privada, auth_secret=n.auth_bytes, version="aes128gcm"
    )
    assert claro == b'{"titulo": "oi"}'
    # Cada envio sorteia chave e sal: a mesma mensagem não sai igual.
    assert cifrado != avisos.cifrar(b'{"titulo": "oi"}', n.p256dh, n.auth)


def test_o_servico_de_push_confere_a_assinatura_do_mii(
    chaves: tuple[str, str],
) -> None:
    n = Navegador()
    inscricao = Inscricao(1, 1, ENDPOINT, n.p256dh, n.auth)
    pedido = avisos.pedido(inscricao, b"{}", avisos._chave_do_mii())
    assert pedido.full_url == ENDPOINT and pedido.get_method() == "POST"
    assert pedido.headers["Content-encoding"] == "aes128gcm"
    assert pedido.headers["Ttl"] == str(avisos.VALIDADE_S)

    esquema, campos = pedido.headers["Authorization"].split(" ", 1)
    assert esquema == "vapid"
    partes = dict(c.split("=", 1) for c in campos.split(","))
    # A chave que vai no pedido é a pública configurada, a mesma do navegador.
    assert partes["k"] == chaves[1]
    cabecalho, carga, assinatura = partes["t"].split(".")
    claims = json.loads(_de_b64(carga))
    assert claims["aud"] == "https://fcm.googleapis.com"
    assert claims["sub"] == config.vapid_contato
    assert claims["exp"] <= datetime.datetime.now().timestamp() + 24 * 3600
    # ES256: a assinatura é r||s, 32 bytes cada.
    bruta = _de_b64(assinatura)
    publica = ec.EllipticCurvePublicKey.from_encoded_point(
        ec.SECP256R1(), _de_b64(chaves[1])
    )
    publica.verify(
        utils.encode_dss_signature(
            int.from_bytes(bruta[:32], "big"), int.from_bytes(bruta[32:], "big")
        ),
        f"{cabecalho}.{carga}".encode(),
        ec.ECDSA(hashes.SHA256()),
    )


def test_redirecionamento_nao_e_seguido(
    chaves: tuple[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:
    """Um 3xx do serviço de push volta como status, e o Mii não vai atrás."""
    import io
    import urllib.request

    pedidos: list[str] = []

    class Servico(urllib.request.BaseHandler):
        # Antes do tratador HTTPS de verdade (500): sem isto, o pedido sairia
        # para a internet, e o teste dependeria do Google.
        handler_order = 100

        def https_open(self, req: urllib.request.Request) -> Any:
            pedidos.append(req.full_url)
            resposta = urllib.response.addinfourl(
                io.BytesIO(b""),
                {"Location": "https://db:5432/"},  # type: ignore[arg-type]
                req.full_url,
                307,
            )
            resposta.msg = "Temporary Redirect"  # type: ignore[attr-defined]
            return resposta

    abridor = urllib.request.build_opener(avisos._SemRedirecionar(), Servico())
    monkeypatch.setattr(avisos, "_abrir", abridor.open)
    n = Navegador()
    inscricao = Inscricao(1, 1, ENDPOINT, n.p256dh, n.auth)
    assert avisos.enviar(inscricao, b"{}", avisos._chave_do_mii()) == 307
    assert pedidos == [ENDPOINT]


def test_um_aparelho_ruim_nao_cala_os_outros(
    chaves: tuple[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:
    """Qualquer erro num envio vira status 0, e não exceção."""

    def explode(*_: object, **__: object) -> Any:
        raise http.client.InvalidURL("host estranho")

    monkeypatch.setattr(avisos, "_abrir", explode)
    n = Navegador()
    for endpoint in (ENDPOINT, "https://a%00.push.apple.com/x"):
        inscricao = Inscricao(1, 1, endpoint, n.p256dh, n.auth)
        assert avisos.enviar(inscricao, b"{}", avisos._chave_do_mii()) == 0


def test_o_par_de_chaves_gerado_e_um_par() -> None:
    privada, publica = avisos.gerar_chaves()
    assert len(_de_b64(privada)) == 32 and len(_de_b64(publica)) == 65
    numero = int.from_bytes(_de_b64(privada), "big")
    calculada = ec.derive_private_key(numero, ec.SECP256R1()).public_key()
    assert (
        _b64(
            calculada.public_bytes(
                serialization.Encoding.X962,
                serialization.PublicFormat.UncompressedPoint,
            )
        )
        == publica
    )


# ---------------------------------------------------------------------
# O texto e quem recebe
# ---------------------------------------------------------------------

SABADO = datetime.date(2026, 10, 10)


def _saida(numeros: list[int], casa: str | None = None) -> MinhaSaida:
    return MinhaSaida(
        SABADO,
        1,
        False,
        casa,
        [Territorio(n, n, None, False) for n in numeros],
    )


def test_o_texto_do_aviso() -> None:
    assert avisos.texto([_saida([21])]) == (
        "Amanhã você dirige o campo (sábado, 10/10)",
        "Território 21.",
    )
    assert avisos.texto([_saida([21, 23, 25])])[1] == "Territórios 21, 23 e 25."
    assert avisos.texto([_saida([], "Casa Fictícia")])[1] == (
        "Território ainda não definido (Casa Fictícia)."
    )
    assert avisos.texto([_saida([21]), _saida([30], "Casa Fictícia")])[1] == (
        "Território 21. Território 30 (Casa Fictícia)."
    )


def test_so_avisa_quem_tem_inscricao_e_ainda_nao_foi_avisado() -> None:
    n = Navegador()
    inscricoes = [
        Inscricao(1, 7, ENDPOINT, n.p256dh, n.auth),
        Inscricao(2, 7, ENDPOINT + "2", n.p256dh, n.auth),
        Inscricao(3, 8, ENDPOINT + "3", n.p256dh, n.auth),
    ]
    por_pessoa = {7: [_saida([21])], 8: [_saida([21])], 9: [_saida([21])]}
    avisos_ = avisos.montar(por_pessoa, inscricoes, ja_avisados={8})
    # A 9 não tem inscrição; a 8 já foi avisada; a 7, nos dois aparelhos.
    assert [(a.pessoa_id, [i.id for i in a.inscricoes]) for a in avisos_] == [
        (7, [1, 2])
    ]


def test_fora_da_janela_nao_manda(
    chaves: tuple[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:
    """O timer roda às 20h, mas com `Persistent=true` também ao ligar o
    notebook: ligado às 2h, o comando não pode avisar ninguém."""
    chamadas: list[datetime.date] = []
    monkeypatch.setattr(avisos, "vespera", chamadas.append)
    madrugada = datetime.datetime(2026, 10, 10, 2, 0, tzinfo=meu_campo.FUSO)
    monkeypatch.setattr(avisos, "_agora", lambda: madrugada)
    assert avisos.main(["vespera"]) == 0
    assert chamadas == []


def test_sem_chaves_o_comando_falha_e_avisa() -> None:
    assert not avisos.ligado()
    assert avisos.main(["vespera", "--data", "2026-10-10"]) == 1


# ---------------------------------------------------------------------
# No banco: as rotas e a véspera, sobre o cenário isolado
# ---------------------------------------------------------------------


def _inscrever(cliente: TestClient, endpoint: str = ENDPOINT) -> Any:
    n = Navegador()
    return cliente.post(
        "/api/avisos/inscricao",
        json={"endpoint": endpoint, "keys": {"p256dh": n.p256dh, "auth": n.auth}},
        headers=csrf(cliente),
    )


def _inscricoes(email: str) -> list[str]:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT i.endpoint FROM inscricao_aviso i"
            " JOIN usuario u ON u.id = i.usuario_id WHERE u.email = %s",
            (email,),
        )
        return [f[0] for f in cursor.fetchall()]


@pytest.mark.banco
def test_desligado_a_chave_e_nula_e_nao_inscreve(
    cliente: TestClient, administrador: None
) -> None:
    assert cliente.get("/api/avisos/chave").json() == {"chave_publica": None}
    assert _inscrever(cliente).status_code == 503


@pytest.mark.banco
def test_inscreve_e_cancela_so_a_propria(
    cliente: TestClient,
    administrador: None,
    usuario: dict[str, str],
    chaves: tuple[str, str],
) -> None:
    assert cliente.get("/api/avisos/chave").json() == {"chave_publica": chaves[1]}
    assert _inscrever(cliente).status_code == 204
    assert _inscrever(cliente, "https://db:5432/").status_code == 422
    assert _inscricoes(usuario["email"]) == [ENDPOINT]
    # Inscrever de novo o mesmo aparelho não duplica.
    assert _inscrever(cliente).status_code == 204
    assert _inscricoes(usuario["email"]) == [ENDPOINT]
    r = cliente.request(
        "DELETE",
        "/api/avisos/inscricao",
        json={"endpoint": ENDPOINT},
        headers=csrf(cliente),
    )
    assert r.status_code == 204
    assert _inscricoes(usuario["email"]) == []


@pytest.mark.banco
def test_cada_conta_tem_no_maximo_dez_aparelhos(
    cliente: TestClient,
    administrador: None,
    usuario: dict[str, str],
    chaves: tuple[str, str],
) -> None:
    for n in range(avisos.MAXIMO_POR_CONTA + 2):
        assert _inscrever(cliente, f"{ENDPOINT}-{n}").status_code == 204
    restantes = _inscricoes(usuario["email"])
    assert len(restantes) == avisos.MAXIMO_POR_CONTA
    # Saem as mais antigas.
    assert f"{ENDPOINT}-0" not in restantes and f"{ENDPOINT}-11" in restantes


@pytest.mark.banco
def test_inscrever_exige_csrf(
    cliente: TestClient, administrador: None, chaves: tuple[str, str]
) -> None:
    n = Navegador()
    r = cliente.post(
        "/api/avisos/inscricao",
        json={"endpoint": ENDPOINT, "keys": {"p256dh": n.p256dh, "auth": n.auth}},
    )
    assert r.status_code == 403


class Enviados(list[tuple[str, dict[str, str]]]):
    """O que sairia, em ordem, e o status que o serviço responde a cada um."""

    def __init__(self) -> None:
        super().__init__()
        self.respostas: dict[str, int] = {}


@pytest.fixture
def enviados(monkeypatch: pytest.MonkeyPatch) -> Iterator[Enviados]:
    """O dublê do envio: anota o que sairia e responde o que o teste mandar."""
    lista = Enviados()

    def enviar(inscricao: Inscricao, conteudo: bytes, chave: Any) -> int:
        lista.append((inscricao.endpoint, json.loads(conteudo)))
        return lista.respostas.get(inscricao.endpoint, 201)

    monkeypatch.setattr(avisos, "enviar", enviar)
    yield lista


@pytest.mark.banco
def test_avisa_quem_dirige_amanha_uma_vez_so(
    ligada: Cenario,
    usuario: dict[str, str],
    chaves: tuple[str, str],
    enviados: Enviados,
) -> None:
    assert ligada.atribuir(ligada.quarta, ligada.t[0]).status_code in (200, 201)
    assert _inscrever(ligada.cliente).status_code == 204

    r = avisos.vespera(QUARTA_D)
    assert (r.avisados, r.falhas, r.removidas) == (1, 0, 0)
    assert enviados == [
        (
            ENDPOINT,
            {
                "titulo": "Amanhã você dirige o campo (quarta, 06/03)",
                "corpo": "Território 9101.",
                "url": "/meu-campo",
                # Um aviso de cada tipo por vez no aparelho: a enquete tem o dela.
                "tag": "aviso-vespera",
            },
        )
    ]
    # Rodar de novo (o timer, ou alguém à mão) não manda outra vez.
    assert avisos.vespera(QUARTA_D).avisados == 0
    assert len(enviados) == 1
    # E num dia sem campo, nada.
    assert avisos.vespera(QUARTA_D + datetime.timedelta(days=1)).avisados == 0


@pytest.mark.banco
def test_inscricao_que_acabou_e_apagada(
    ligada: Cenario,
    usuario: dict[str, str],
    chaves: tuple[str, str],
    enviados: Enviados,
) -> None:
    assert _inscrever(ligada.cliente).status_code == 204
    enviados.respostas[ENDPOINT] = 410
    r = avisos.vespera(QUARTA_D)
    assert (r.avisados, r.falhas, r.removidas) == (0, 1, 1)
    assert _inscricoes(usuario["email"]) == []


@pytest.mark.banco
def test_conta_desativada_nao_recebe(
    ligada: Cenario,
    usuario: dict[str, str],
    chaves: tuple[str, str],
    enviados: Enviados,
) -> None:
    assert _inscrever(ligada.cliente).status_code == 204
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET ativo = false WHERE email = %s", (usuario["email"],)
        )
    r = avisos.vespera(QUARTA_D)
    assert (r.avisados, r.sem_aviso) == (0, 1)
    assert enviados == []


@pytest.mark.banco
def test_quem_dirige_sem_aviso_ativado_aparece_na_conta(
    ligada: Cenario,
    usuario: dict[str, str],
    chaves: tuple[str, str],
    enviados: Enviados,
) -> None:
    """Sem inscrição, ninguém é avisado, mas o log diz quantos ficaram sem.

    Não é falha (o check segue verde): falta o dirigente ativar o aviso, e não
    conserto no servidor. Sem a conta, "0 avisado(s)" pareceria dia sem campo.
    """
    r = avisos.vespera(QUARTA_D)
    assert r == avisos.Resultado(0, 0, 0, 1)
    assert enviados == []
    # Num dia sem campo, ninguém fica sem aviso.
    assert avisos.vespera(QUARTA_D + datetime.timedelta(days=1)).sem_aviso == 0


def _atribuir_na_quarta(c: Cenario) -> int:
    r = c.atribuir(c.quarta, c.t[0])
    assert r.status_code in (200, 201), r.text
    return int(r.json()["id"])


@pytest.mark.banco
def test_a_enquete_vai_na_hora_do_dia_uma_vez_so_e_nao_a_quem_ja_respondeu(
    ligada: Cenario,
    usuario: dict[str, str],
    chaves: tuple[str, str],
    enviados: Enviados,
) -> None:
    c = ligada
    _atribuir_na_quarta(c)
    assert _inscrever(c.cliente).status_code == 204
    # O padrão é meio-dia: às 11h não sai.
    assert avisos.enquete(QUARTA_D, 11).avisados == 0
    assert enviados == []
    assert avisos.enquete(QUARTA_D, 12).avisados == 1
    [(_, conteudo)] = enviados
    assert conteudo["tag"] == "aviso-enquete"
    assert conteudo["titulo"] == "Como foi o campo de hoje? (quarta, 06/03)"
    # Rodar de novo na mesma hora não avisa duas vezes.
    assert avisos.enquete(QUARTA_D, 12).avisados == 0
    # E a enquete não gasta o aviso da véspera, que é de outro tipo.
    assert avisos.vespera(QUARTA_D).avisados == 1


@pytest.mark.banco
def test_quem_ja_respondeu_nao_recebe_a_enquete(
    ligada: Cenario,
    usuario: dict[str, str],
    chaves: tuple[str, str],
    enviados: Enviados,
) -> None:
    c = ligada
    atribuicao = _atribuir_na_quarta(c)
    assert _inscrever(c.cliente).status_code == 204
    assert (
        c.cliente.post(
            "/api/meu-campo/relatos",
            json={
                "atribuicao_id": atribuicao,
                "data": "2097-03-06",
                "resposta": "sem_campo",
            },
            headers=csrf(c.cliente),
        ).status_code
        == 204
    )
    assert avisos.enquete(QUARTA_D, 12).avisados == 0
    assert enviados == []
