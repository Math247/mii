"""O aviso da véspera: Web Push para quem dirige o campo amanhã (ADR 0019).

Como uma notificação chega a um celular com o Mii fechado:

1. Na tela Meu campo, o dirigente toca em "Receber aviso na véspera". O
   navegador pede a permissão e se inscreve no **serviço de push** dele (o do
   Google no Android, o da Apple no iPhone). A inscrição é um endereço nesse
   serviço e duas chaves; o front a entrega ao Mii, que a guarda.
2. Às 20h, um timer do systemd no servidor roda `python -m app.avisos vespera`.
   O comando calcula quem dirige amanhã, com a mesma regra do Meu campo, e
   para cada inscrição dessa pessoa manda um POST ao serviço de push.
3. O serviço acorda o celular, que entrega a mensagem ao service worker do
   Mii (`front/public/sw.js`), e é ele quem mostra a notificação.

Duas coisas protegem a mensagem no caminho, e as duas vêm de biblioteca, como o
ADR 0003 pede para criptografia:

- **a cifra** (`http_ece`, RFC 8291): a mensagem vai cifrada para as chaves do
  navegador, e o serviço de push, que a transporta, não consegue lê-la;
- **a assinatura** (`py_vapid`, RFC 8292): cada envio leva um token assinado
  com a chave privada do Mii, e o serviço só aceita o envio para uma inscrição
  feita com a chave pública correspondente. Quem roubasse um endereço de
  inscrição não conseguiria mandar nada por ele.

Montar e mandar o pedido é escrito aqui, com `urllib`, da biblioteca padrão.
"""

import argparse
import base64
import binascii
import datetime
import http.client
import json
import logging
import os
import re
import sys
import time
import urllib.error
import urllib.request
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from urllib.parse import urlsplit

import http_ece
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from py_vapid import Vapid02, b64urlencode

from . import meu_campo
from .banco import abrir_pool, conexao, fechar_pool
from .config import config
from .meu_campo import MinhaSaida

registro = logging.getLogger("mii.avisos")

# Os serviços de push conhecidos. O endereço da inscrição vem do navegador, e o
# servidor manda um POST para ele: sem esta lista, quem tem conta poderia
# cadastrar um endereço da rede interna (o banco, o roteador) e fazer o Mii
# bater lá -- o ataque se chama SSRF. Só https, e só estes domínios.
SERVICOS_DE_PUSH = (
    "fcm.googleapis.com",  # Chrome e Android
    ".push.apple.com",  # Safari, no iPhone e no Mac
    ".push.services.mozilla.com",  # Firefox
    ".notify.windows.com",  # Edge no Windows
)

# Quanto tempo o serviço de push guarda a mensagem se o celular estiver
# desligado: até a manhã seguinte. Depois disso, o aviso perdeu o sentido.
VALIDADE_S = 12 * 60 * 60
TEMPO_LIMITE_S = 15

# A janela em que o comando manda o aviso sem data explícita. O timer roda às
# 20h com `Persistent=true`, que o faz rodar ao ligar se o notebook estava
# desligado na hora: ligado às 2h, não pode acordar ninguém para "amanhã".
JANELA = range(18, 23)

DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]


# O host, letra por letra, como o DNS o aceita. `urlsplit` lê o texto cru, mas
# quem conecta é o `urllib`, que decodifica `%` no host: o que um aceita e o
# outro entende diferente é a brecha entre os dois. Só letras, números, hífen e
# ponto, e cada rótulo com até 63 caracteres.
_HOST = re.compile(r"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")

# Quantos aparelhos uma conta inscreve. Ninguém tem mais que uns poucos; sem
# teto, uma conta encheria a tabela e faria a rodada das 20h demorar.
MAXIMO_POR_CONTA = 10


class InscricaoInvalida(ValueError):
    """O que o navegador mandou não é uma inscrição de push que se aceite."""


def ligado() -> bool:
    """O aviso só existe com as duas chaves configuradas."""
    return bool(
        config.vapid_chave_privada.get_secret_value() and config.vapid_chave_publica
    )


def _decodificar(texto: str) -> bytes:
    """base64url, com ou sem o `=` do fim, como os navegadores mandam."""
    try:
        return base64.urlsafe_b64decode(texto + "=" * (-len(texto) % 4))
    except (binascii.Error, ValueError) as erro:
        raise InscricaoInvalida from erro


def conferir(endpoint: str, p256dh: str, auth: str) -> None:
    """Recusa o que não é uma inscrição de um serviço de push conhecido.

    A chave do navegador é um ponto da curva P-256 sem compressão (65 bytes,
    começando por 0x04), e o segredo de autenticação tem 16 bytes: é o que a
    RFC 8291 define, e qualquer outra coisa faria a cifra falhar na hora do
    envio, longe de quem cadastrou.
    """
    partes = urlsplit(endpoint)
    host = (partes.hostname or "").lower()
    try:
        porta = partes.port
    except ValueError as erro:
        raise InscricaoInvalida from erro
    if (
        not _HOST.match(host)
        or partes.scheme != "https"
        or porta not in (None, 443)
        or partes.username is not None
        or not any(
            host == s or (s.startswith(".") and host.endswith(s))
            for s in SERVICOS_DE_PUSH
        )
    ):
        raise InscricaoInvalida
    chave = _decodificar(p256dh)
    if len(chave) != 65 or chave[0] != 4 or len(_decodificar(auth)) != 16:
        raise InscricaoInvalida


def inscrever(usuario_id: int, endpoint: str, p256dh: str, auth: str) -> None:
    """Guarda a inscrição do aparelho. O mesmo aparelho com outra conta passa a
    ser dela: o endereço é do navegador, e não de quem entrou primeiro."""
    conferir(endpoint, p256dh, auth)
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO inscricao_aviso (usuario_id, endpoint, p256dh, auth)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (endpoint) DO UPDATE
            SET usuario_id = EXCLUDED.usuario_id, p256dh = EXCLUDED.p256dh,
                auth = EXCLUDED.auth, criada_em = now()
            """,
            (usuario_id, endpoint, p256dh, auth),
        )
        # Passou do teto, saem as mais antigas desta conta.
        cursor.execute(
            """
            DELETE FROM inscricao_aviso WHERE usuario_id = %(u)s AND id NOT IN (
                SELECT id FROM inscricao_aviso WHERE usuario_id = %(u)s
                ORDER BY criada_em DESC, id DESC LIMIT %(n)s
            )
            """,
            {"u": usuario_id, "n": MAXIMO_POR_CONTA},
        )


def cancelar(usuario_id: int, endpoint: str) -> None:
    """Apaga a inscrição do aparelho, só se for desta conta."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "DELETE FROM inscricao_aviso WHERE endpoint = %s AND usuario_id = %s",
            (endpoint, usuario_id),
        )


# ---------------------------------------------------------------------
# O texto do aviso: funções puras
# ---------------------------------------------------------------------


def _numeros(numeros: Sequence[int]) -> str:
    textos = [str(n) for n in numeros]
    if len(textos) == 1:
        return f"território {textos[0]}"
    return f"territórios {', '.join(textos[:-1])} e {textos[-1]}"


def texto(saidas: Sequence[MinhaSaida]) -> tuple[str, str]:
    """O título e o corpo do aviso de quem dirige as saídas (de um dia só)."""
    data = saidas[0].data
    titulo = f"Amanhã você dirige o campo ({DIAS[data.weekday()]}, {data:%d/%m})"
    linhas = []
    for s in saidas:
        onde = f" ({s.casa})" if s.casa else ""
        if s.territorios:
            numeros = _numeros([t.numero for t in s.territorios])
            linhas.append(f"{numeros[0].upper()}{numeros[1:]}{onde}")
        else:
            linhas.append(f"Território ainda não definido{onde}")
    return titulo, ". ".join(linhas) + "."


def texto_da_enquete(saidas: Sequence[MinhaSaida]) -> tuple[str, str]:
    """O título e o corpo da enquete de quem dirigiu as saídas (de um dia só).

    Só os territórios que ainda não têm resposta entram: quem respondeu um dos
    dois da saída não é perguntado do mesmo.
    """
    data = saidas[0].data
    titulo = f"Como foi o campo de hoje? ({DIAS[data.weekday()]}, {data:%d/%m})"
    numeros = [
        t.numero
        for s in saidas
        for t in s.territorios
        if t.atribuicao_id not in s.relatos
    ]
    return (
        titulo,
        f"{_numeros(numeros).capitalize()}: terminou ou vai continuar?"
        " Responda no Mii.",
    )


@dataclass(frozen=True)
class Inscricao:
    id: int
    pessoa_id: int
    endpoint: str
    p256dh: str
    auth: str


@dataclass(frozen=True)
class Aviso:
    pessoa_id: int
    titulo: str
    corpo: str
    inscricoes: list[Inscricao]


def montar(
    por_pessoa: dict[int, list[MinhaSaida]],
    inscricoes: Sequence[Inscricao],
    ja_avisados: set[int],
    redigir: Callable[[Sequence[MinhaSaida]], tuple[str, str]] = texto,
) -> list[Aviso]:
    """Um aviso por pessoa que dirige, tem inscrição e ainda não foi avisada."""
    avisos = []
    for pessoa_id, saidas in sorted(por_pessoa.items()):
        dela = [i for i in inscricoes if i.pessoa_id == pessoa_id]
        if not dela or pessoa_id in ja_avisados:
            continue
        titulo, corpo = redigir(saidas)
        avisos.append(Aviso(pessoa_id, titulo, corpo, dela))
    return avisos


# ---------------------------------------------------------------------
# O envio
# ---------------------------------------------------------------------


def _chave_do_mii() -> Vapid02:
    return Vapid02.from_raw(config.vapid_chave_privada.get_secret_value().encode())


def cifrar(conteudo: bytes, p256dh: str, auth: str) -> bytes:
    """Cifra para o navegador (aes128gcm). Cada envio sorteia uma chave e um sal
    novos: a mesma mensagem nunca sai igual duas vezes."""
    efemera = ec.generate_private_key(ec.SECP256R1())
    return bytes(
        http_ece.encrypt(
            conteudo,
            salt=os.urandom(16),
            private_key=efemera,
            dh=_decodificar(p256dh),
            auth_secret=_decodificar(auth),
            version="aes128gcm",
        )
    )


def pedido(
    inscricao: Inscricao, conteudo: bytes, chave: Vapid02
) -> urllib.request.Request:
    """O POST ao serviço de push, pronto para sair."""
    partes = urlsplit(inscricao.endpoint)
    assinatura = chave.sign(
        {
            # O token só vale para este serviço e por pouco tempo.
            "aud": f"{partes.scheme}://{partes.netloc}",
            "exp": int(time.time()) + VALIDADE_S,
            "sub": config.vapid_contato,
        }
    )
    return urllib.request.Request(  # noqa: S310 -- o esquema é conferido em `conferir`
        inscricao.endpoint,
        data=cifrar(conteudo, inscricao.p256dh, inscricao.auth),
        method="POST",
        headers={
            "Authorization": assinatura["Authorization"],
            "Content-Encoding": "aes128gcm",
            "Content-Type": "application/octet-stream",
            "TTL": str(VALIDADE_S),
            "Urgency": "normal",
        },
    )


class _SemRedirecionar(urllib.request.HTTPRedirectHandler):
    """Um redirecionamento levaria o POST para fora da lista de serviços, que é
    o que a lista existe para impedir. O 3xx volta como erro, e não é seguido."""

    def redirect_request(self, *_: object, **__: object) -> None:
        return None


_abrir = urllib.request.build_opener(_SemRedirecionar()).open


def enviar(inscricao: Inscricao, conteudo: bytes, chave: Vapid02) -> int:
    """Manda e devolve o status HTTP do serviço de push (0 se nem chegou lá).

    Nunca levanta: um aparelho com problema conta como falha dele, e a rodada
    segue para os outros. Uma exceção aqui calaria o aviso de todo mundo que
    viesse depois na ordem.
    """
    try:
        # Conferido ao cadastrar; de novo aqui, porque o que está no banco pode
        # ter entrado por outro caminho.
        conferir(inscricao.endpoint, inscricao.p256dh, inscricao.auth)
        pronto = pedido(inscricao, conteudo, chave)
        with _abrir(pronto, timeout=TEMPO_LIMITE_S) as resposta:
            return int(resposta.status)
    except urllib.error.HTTPError as erro:
        return int(erro.code)
    except (OSError, ValueError, http.client.HTTPException):
        # Rede fora, endereço que o `urllib` não aceita, inscrição inválida (o
        # `InscricaoInvalida` é um ValueError), cifra recusada.
        return 0


@dataclass(frozen=True)
class Resultado:
    avisados: int
    falhas: int
    removidas: int
    # Quem dirige mas não tem aparelho inscrito (ou a conta está desativada):
    # não é falha, mas sem esta conta o log diria só "0 avisado(s)", igual a
    # um dia sem campo.
    sem_aviso: int


def _avisar(
    data: datetime.date,
    por_pessoa: dict[int, list[MinhaSaida]],
    tipo: str,
    redigir: Callable[[Sequence[MinhaSaida]], tuple[str, str]],
) -> Resultado:
    """Manda o aviso a cada pessoa de `por_pessoa`, uma vez por tipo e data.

    Pode rodar de novo: quem já foi avisado do mesmo tipo na data não é de novo.
    `tipo` ("vespera" ou "enquete") também vai na notificação como `tag`: um
    aviso substitui outro do mesmo tipo no aparelho, e nunca o de outro tipo.
    """
    if not por_pessoa:
        return Resultado(0, 0, 0, 0)
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT i.id, u.pessoa_id, i.endpoint, i.p256dh, i.auth
            FROM inscricao_aviso i JOIN usuario u ON u.id = i.usuario_id
            WHERE u.ativo AND u.pessoa_id = ANY(%s)
            ORDER BY i.id
            """,
            (list(por_pessoa),),
        )
        inscricoes = [
            Inscricao(int(f[0]), int(f[1]), f[2], f[3], f[4]) for f in cursor.fetchall()
        ]
        cursor.execute(
            "SELECT pessoa_id FROM aviso_enviado WHERE data = %s AND tipo = %s",
            (data, tipo),
        )
        ja_avisados = {int(f[0]) for f in cursor.fetchall()}
    sem_aviso = len(set(por_pessoa) - {i.pessoa_id for i in inscricoes})

    chave = _chave_do_mii()
    avisados = falhas = removidas = 0
    for aviso in montar(por_pessoa, inscricoes, ja_avisados, redigir):
        conteudo = json.dumps(
            {
                "titulo": aviso.titulo,
                "corpo": aviso.corpo,
                "url": "/meu-campo",
                "tag": f"aviso-{tipo}",
            },
            ensure_ascii=False,
        ).encode()
        chegou = False
        for inscricao in aviso.inscricoes:
            status = enviar(inscricao, conteudo, chave)
            if 200 <= status < 300:
                chegou = True
            elif status in (404, 410):
                # O serviço diz que a inscrição acabou (o aplicativo foi
                # desinstalado, a permissão retirada): não adianta insistir.
                with conexao() as conn, conn.cursor() as cursor:
                    cursor.execute(
                        "DELETE FROM inscricao_aviso WHERE id = %s", (inscricao.id,)
                    )
                removidas += 1
            else:
                registro.warning(
                    "aviso: o serviço de push respondeu %s (inscrição %s)",
                    status,
                    inscricao.id,
                )
        if chegou:
            with conexao() as conn, conn.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO aviso_enviado (pessoa_id, data, tipo)"
                    " VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
                    (aviso.pessoa_id, data, tipo),
                )
            avisados += 1
        else:
            falhas += 1
    return Resultado(avisados, falhas, removidas, sem_aviso)


def vespera(amanha: datetime.date) -> Resultado:
    """Avisa quem dirige na data. Pode rodar de novo: quem já foi avisado não é."""
    dados = meu_campo.carregar(amanha, amanha)
    return _avisar(amanha, meu_campo.do_dia(amanha, dados), "vespera", texto)


def enquete(dia: datetime.date, hora: int) -> Resultado:
    """Pergunta como foi o campo a quem dirigiu na data, se `hora` é a do dia.

    A hora vem do cadastro do dia (Dias de campo), e não do código. A enquete
    só vai a quem tem território em mãos sem resposta na data.
    """
    dados = meu_campo.carregar(dia, dia)
    return _avisar(
        dia, meu_campo.para_a_enquete(dia, hora, dados), "enquete", texto_da_enquete
    )


def gerar_chaves() -> tuple[str, str]:
    """Um par novo: a privada (32 bytes) e a pública (65), em base64url."""
    privada = ec.generate_private_key(ec.SECP256R1())
    numero = privada.private_numbers().private_value.to_bytes(32, "big")
    publica = privada.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    return b64urlencode(numero), b64urlencode(publica)


def _agora() -> datetime.datetime:
    return datetime.datetime.now(meu_campo.FUSO)


def _rodar_enquete(data: datetime.date | None, hora: int | None) -> int:
    """O comando `enquete`: sem argumentos, vale a data e a hora de agora."""
    if not ligado():
        print("Aviso desligado: faltam as chaves VAPID no .env.", file=sys.stderr)
        return 1
    agora = _agora()
    abrir_pool()
    try:
        # O timer roda de hora em hora e, ao ligar o notebook, uma vez para o que
        # perdeu: a enquete sai na hora do dia ou nas duas seguintes, mas não
        # de madrugada para quem esperava o meio-dia.
        horas = [hora] if hora is not None else [agora.hour - n for n in range(3)]
        r = Resultado(0, 0, 0, 0)
        for h in (h for h in horas if 0 <= h <= 23):
            feito = enquete(data or agora.date(), h)
            r = Resultado(
                r.avisados + feito.avisados,
                r.falhas + feito.falhas,
                r.removidas + feito.removidas,
                r.sem_aviso + feito.sem_aviso,
            )
    finally:
        fechar_pool()
    print(
        f"enquete: {r.avisados} avisado(s), {r.falhas} sem entrega,"
        f" {r.removidas} inscrição(ões) removida(s),"
        f" {r.sem_aviso} sem aviso ativado."
    )
    return 1 if r.falhas else 0


def main(argumentos: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.avisos")
    comandos = parser.add_subparsers(dest="comando", required=True)
    comandos.add_parser("chaves", help="gera um par de chaves VAPID")
    vesp = comandos.add_parser("vespera", help="avisa quem dirige amanhã")
    vesp.add_argument("--data", type=datetime.date.fromisoformat, help="AAAA-MM-DD")
    enq = comandos.add_parser("enquete", help="pergunta como foi o campo de hoje")
    enq.add_argument("--data", type=datetime.date.fromisoformat, help="AAAA-MM-DD")
    enq.add_argument("--hora", type=int, choices=range(24), help="0 a 23")
    args = parser.parse_args(argumentos)

    if args.comando == "chaves":
        privada, publica = gerar_chaves()
        print(f"MII_VAPID_CHAVE_PRIVADA={privada}")
        print(f"MII_VAPID_CHAVE_PUBLICA={publica}")
        return 0

    if args.comando == "enquete":
        return _rodar_enquete(args.data, args.hora)

    if not ligado():
        print("Aviso desligado: faltam as chaves VAPID no .env.", file=sys.stderr)
        return 1
    agora = _agora()
    if args.data is None and agora.hour not in JANELA:
        print(f"Fora da janela das {JANELA.start}h às {JANELA.stop}h; nada mandado.")
        return 0
    data = args.data or agora.date() + datetime.timedelta(days=1)
    abrir_pool()
    try:
        r = vespera(data)
    finally:
        fechar_pool()
    print(
        f"{data}: {r.avisados} avisado(s), {r.falhas} sem entrega,"
        f" {r.removidas} inscrição(ões) removida(s),"
        f" {r.sem_aviso} sem aviso ativado."
    )
    return 1 if r.falhas else 0


if __name__ == "__main__":
    sys.exit(main())
