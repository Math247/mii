"""Sessões: como o sistema lembra de quem já provou quem é.

O login da parte anterior verificava credenciais e respondia. Não guardava
nada — a requisição seguinte chegava anônima de novo. Este módulo é o que
transforma "você provou quem é agora" em "o sistema lembra de você".

## O que está em jogo

O token de sessão **é a credencial** a partir do momento em que existe.
Quem o tiver entra sem senha, sem passar pelo limite de tentativas, sem
disparar nada. É por isso que ele tem regras mais duras que a própria
senha em alguns pontos.

## As três decisões que moldam tudo aqui

**O token é sorteado, não derivado.** 32 bytes de `secrets`, o que dá 256
bits de entropia. Nunca `random` (que é previsível a partir de saídas
observadas), nunca o id do usuário (se o cookie carregasse `usuario=1`,
forjar sessão seria digitar `usuario=2`), nunca um UUID (que carrega
estrutura e, em algumas versões, tempo e endereço de máquina).

**Guardamos o hash, nunca o token.** Se a tabela vazar, o atacante tem
uma lista de SHA-256 de valores de 256 bits aleatórios — não há o que
adivinhar. Guardar o token cru significaria que vazar a tabela é entregar
todas as sessões abertas prontas para uso.

**Aqui um hash rápido é o certo**, e isso não contradiz o Argon2 da
senha. Senha tem pouca entropia e precisa de um hash caro para resistir à
força bruta. Um token de 256 bits sorteados não tem o que ser adivinhado:
o hash só precisa ser irreversível — e precisa ser rápido, porque roda em
**toda** requisição autenticada.
"""

import hashlib
import secrets
from dataclasses import dataclass
from datetime import timedelta
from ipaddress import IPv4Address, IPv6Address

from fastapi import Response

from .banco import conexao

Endereco = IPv4Address | IPv6Address

# Quanto tempo uma sessão dura. Doze horas cobre uma noite inteira
# montando a escala sem pedir a senha de novo, e não deixa uma sessão
# esquecida num celular valendo por semanas.
#
# Sessão sem prazo é uma chave que alguém copiou uma vez e usa para
# sempre.
DURACAO = timedelta(hours=12)

# ---------------------------------------------------------------------
# Os nomes dos cookies
# ---------------------------------------------------------------------
# O prefixo `__Host-` não é enfeite: é o navegador validando a nossa
# própria configuração. Um cookie com esse prefixo só é aceito se vier
# com `Secure`, **sem** atributo `Domain` e com `Path=/`.
#
# O que isso compra: sem `Domain`, o cookie é *host-only* e não vaza para
# subdomínios; e nenhum subdomínio consegue **definir** um cookie com
# esse nome para o domínio principal — que é justamente o ataque que
# derrubaria a defesa de CSRF por duplo envio, logo abaixo.
#
# Em desenvolvimento isso funciona em `http://localhost` porque os
# navegadores tratam localhost como contexto seguro. Não é preciso
# desligar o `Secure` em dev — e não se deve: flag que se desliga "só em
# dev" é flag que um dia vai para produção desligada.
COOKIE_SESSAO = "__Host-sessao"
COOKIE_CSRF = "__Host-csrf"


@dataclass(frozen=True)
class Autenticado:
    """Quem está do outro lado, depois de a sessão ser validada."""

    usuario_id: int
    nome: str
    papel: str
    sessao_id: int
    # A pessoa do cadastro (ADR 0017); vazia só na conta ainda não ligada.
    pessoa_id: int | None = None
    # A pessoa dirige o campo (ou é o superintendente). É marca da pessoa, e
    # não do papel: um administrador que dirige também tem "Meu campo".
    dirigente: bool = False


def gerar_token() -> str:
    """Sorteia um token de sessão.

    `token_urlsafe(32)` devolve 32 bytes aleatórios em base64 seguro para
    URL — 256 bits de entropia, vindos do gerador criptográfico do
    sistema operacional.

    A conta que importa: para adivinhar um token por tentativa e erro,
    seria preciso percorrer um espaço de 2^256. Não há hardware, tempo
    nem energia para isso. É por esse motivo que o token não precisa de
    limite de tentativas próprio, enquanto a senha precisa.
    """
    return secrets.token_urlsafe(32)


def digerir(token: str) -> str:
    """Devolve o SHA-256 do token, em hexadecimal.

    É o que vai para o banco e é por ele que a busca acontece. Procurar
    pelo hash num índice resolve dois problemas de uma vez: a consulta é
    rápida, e **não comparamos segredo byte a byte em Python** — o que
    seria um canal de tempo, já que a comparação comum para no primeiro
    byte diferente.
    """
    return hashlib.sha256(token.encode()).hexdigest()


def criar(usuario_id: int, ip: Endereco) -> str:
    """Abre uma sessão e devolve o token — a única vez em que ele existe.

    Depois daqui, o token vive apenas no cookie do navegador; o servidor
    guarda só o hash. Nem nós conseguimos recuperá-lo, o que é exatamente
    a propriedade desejada.

    **Uma sessão nova a cada login, sempre.** Reaproveitar um
    identificador que já existia antes da autenticação é a falha chamada
    *fixação de sessão*: o atacante planta um identificador no navegador
    da vítima, ela faz login, e o identificador que ele já conhece passa
    a valer como autenticado. Como aqui o token nasce sorteado dentro
    desta função, o ataque não tem por onde começar.
    """
    token = gerar_token()

    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO sessao (token_hash, usuario_id, expira_em, ip)
            VALUES (%s, %s, now() + %s, %s)
            """,
            (digerir(token), usuario_id, DURACAO, str(ip)),
        )

    return token


def validar(token: str) -> Autenticado | None:
    """Diz quem é o dono desta sessão, ou None se ela não vale.

    Cinco condições precisam valer, e a consulta as verifica todas de uma
    vez — sem caminho mais curto para nenhum caso, porque qualquer
    diferença de tempo entre "não existe" e "expirou" seria informação
    entregue de graça:

    1. a sessão existe;
    2. não foi revogada (logout);
    3. não expirou;
    4. o usuário continua ativo;
    5. **a sessão é mais nova que a última troca de senha.**

    A quinta é a razão de a coluna `senha_alterada_em` existir desde a
    parte 4, sem uso até agora. O cenário que ela cobre: a senha vaza, o
    dono troca — e a sessão que o atacante já tinha aberto continuaria
    valendo, porque trocar senha não toca em cookie nenhum. Ele seguiria
    dentro do sistema **depois** da correção, que é o pior desfecho
    possível de um incidente que a pessoa acha que resolveu.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT s.id, u.id, COALESCE(p.nome, u.nome), u.papel, p.id,
                   COALESCE(p.dirigente OR p.superintendente, false)
            FROM sessao s
            JOIN usuario u ON u.id = s.usuario_id
            -- O nome é o do cadastro (ADR 0017); o da conta fica de reserva
            -- para a conta ainda não ligada a uma pessoa.
            LEFT JOIN pessoa p ON p.id = u.pessoa_id
            WHERE s.token_hash = %s
              AND s.revogada_em IS NULL
              AND s.expira_em > now()
              AND u.ativo = true
              AND s.criada_em > u.senha_alterada_em
            """,
            (digerir(token),),
        )
        linha = cursor.fetchone()

    if linha is None:
        return None

    return Autenticado(
        sessao_id=int(linha[0]),
        usuario_id=int(linha[1]),
        nome=str(linha[2]),
        papel=str(linha[3]),
        pessoa_id=None if linha[4] is None else int(linha[4]),
        dirigente=bool(linha[5]),
    )


def revogar(token: str) -> None:
    """Encerra a sessão no servidor.

    É isto que faz um logout valer alguma coisa. Apagar o cookie do
    navegador é cosmético: quem já copiou o valor continua com ele, e um
    cookie apagado de um lado não invalida nada do outro.

    A operação é idempotente — chamar duas vezes não é erro, e um token
    que não existe simplesmente não afeta linha nenhuma. Isso importa
    porque o logout não deve revelar se o token era válido.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            UPDATE sessao SET revogada_em = now()
            WHERE token_hash = %s AND revogada_em IS NULL
            """,
            (digerir(token),),
        )


def revogar_todas(usuario_id: int) -> int:
    """Derruba todas as sessões de uma pessoa. Devolve quantas caíram.

    Ainda não é chamada por nenhuma rota. Existe porque é a operação que
    se precisa ter **antes** de precisar dela: no dia em que alguém
    desconfiar que a conta foi comprometida, a pergunta é "como eu tiro
    todo mundo de lá agora", e ter de escrever isso na pressa é a pior
    hora.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            UPDATE sessao SET revogada_em = now()
            WHERE usuario_id = %s AND revogada_em IS NULL
            """,
            (usuario_id,),
        )
        return cursor.rowcount


def limpar_expiradas() -> int:
    """Apaga sessões que já não valem. Devolve quantas saíram."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM sessao WHERE expira_em < now()")
        return cursor.rowcount


def entregar(resposta: Response, token: str, token_csrf: str) -> None:
    """Põe os dois cookies na resposta.

    Cada atributo do cookie de sessão responde a um ataque:

    **`httponly=True`** — o JavaScript da página não consegue ler o
    cookie. É o que neutraliza roubo de sessão por XSS: um script
    injetado passa a poder *agir* usando a sessão, mas não a *copiar*
    para fora. A diferença importa: um roubo dá ao atacante acesso
    persistente, de onde ele quiser; um XSS sem roubo só funciona
    enquanto a vítima está com a página aberta.

    **`secure=True`** — só viaja por HTTPS. Sem isso, uma única
    requisição em HTTP na rede de um café entrega a sessão inteira.
    Funciona em `http://localhost` porque navegadores tratam localhost
    como contexto seguro, então não é preciso desligá-lo em
    desenvolvimento — e não se deve.

    **`samesite="strict"`** — o navegador não anexa o cookie em
    requisição que nasceu de outro site. É a defesa principal contra
    CSRF. O preço: se um dia houver um link para o Mii numa mensagem, a
    primeira navegação chega sem cookie e a pessoa vê a tela de login. É
    um preço pequeno num sistema em que ninguém chega por link externo.

    **`path="/"` e nenhum `domain`** — exigências do prefixo `__Host-`.
    Sem `domain`, o cookie é *host-only* e não vaza para subdomínios.

    **`max_age`** — o navegador descarta o cookie sozinho quando a
    sessão expiraria. Não substitui o `expira_em` no banco, que é quem
    de fato decide: um cookie com prazo é uma conveniência para o
    cliente, não uma garantia para o servidor.

    O cookie de CSRF é o oposto em um ponto e igual no resto: ele
    **precisa** ser legível por JavaScript, porque é o front que vai
    copiá-lo para o cabeçalho.
    """
    segundos = int(DURACAO.total_seconds())

    resposta.set_cookie(
        COOKIE_SESSAO,
        token,
        max_age=segundos,
        httponly=True,
        secure=True,
        samesite="strict",
        path="/",
    )

    entregar_csrf(resposta, token_csrf)


def entregar_csrf(resposta: Response, token_csrf: str) -> None:
    """Põe apenas o cookie de CSRF.

    Separado de `entregar` porque a rota `/api/eu` precisa repô-lo
    sozinho quando ele falta, sem mexer na sessão. O cookie de CSRF é o
    único do projeto que **não** é HttpOnly, e isso é exigência do
    mecanismo: é o front que o lê para copiá-lo ao cabeçalho.
    """
    resposta.set_cookie(
        COOKIE_CSRF,
        token_csrf,
        max_age=int(DURACAO.total_seconds()),
        httponly=False,  # de propósito: o front precisa ler
        secure=True,
        samesite="strict",
        path="/",
    )


def apagar(resposta: Response) -> None:
    """Remove os cookies do navegador.

    Vale dizer o que isto **não** faz: não encerra a sessão. Quem encerra
    é o `revogar()`, no servidor. Apagar o cookie é arrumar a casa do
    lado do cliente — necessário para a pessoa não ficar mandando um
    token morto a cada requisição, e inútil contra quem já copiou o
    valor.

    O `secure=True` e o `path="/"` são indispensáveis aqui, e vale saber
    o motivo certo. Não é a regra de correspondência de cookies — a
    identidade de um cookie é **nome, domínio e caminho**, e `HttpOnly`
    ou `SameSite` não entram nessa conta.

    O motivo é o prefixo `__Host-`: o navegador **rejeita o `Set-Cookie`
    inteiro** se ele vier sem `Secure` ou sem `Path=/`. Um apagamento
    sem esses atributos falharia em silêncio, deixando o cookie no
    lugar — e nada acusaria.
    """
    for nome in (COOKIE_SESSAO, COOKIE_CSRF):
        resposta.delete_cookie(
            nome,
            path="/",
            httponly=(nome == COOKIE_SESSAO),
            secure=True,
            samesite="strict",
        )
