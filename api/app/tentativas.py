"""Limite de tentativas de login.

Sem isto, o único freio contra alguém adivinhar a senha é o custo do
Argon2. Com 140 ms por tentativa e cinquenta conexões em paralelo, isso dá
centenas de tentativas por segundo, milhões por dia, e nenhum alarme
tocando.

## Dois limites, e por que os dois existem

**Por IP.** É o principal. Ele conta as falhas recentes vindas de um mesmo
endereço, independentemente de qual e-mail foi tentado — e é justamente
por cobrir também o e-mail inexistente que ele **não vira um oráculo de
enumeração**. Se o bloqueio só acontecesse para contas reais, receber um
`429` já seria a confirmação de que aquele e-mail existe.

**Por conta.** Existe para o caso em que o atacante distribui as
tentativas por muitos endereços, o que derrota o limite por IP. Ele tem um
teto mais alto de propósito, e a razão é incômoda: **limite por conta é
uma arma que pode ser apontada para o dono.** Quem souber o e-mail dele
pode errar a senha de propósito para trancá-lo do lado de fora — talvez na
noite em que ele precisa montar a escala. O teto alto e a janela curta
mantêm a proteção contra ataque distribuído e limitam o estrago desse uso
perverso.

Nenhum dos dois é permanente, e nenhum depende de alguém desbloquear à
mão. Bloqueio que exige intervenção humana é bloqueio que vira chamado de
suporte no fim de semana.
"""

from dataclasses import dataclass
from ipaddress import IPv4Address, IPv6Address

from .banco import conexao

Endereco = IPv4Address | IPv6Address

# A janela em que as falhas são contadas. Ela é *deslizante*: o que conta
# são as falhas dos últimos N minutos, e cada falha "expira" sozinha ao
# sair da janela.
JANELA_MINUTOS = 15

# Teto por endereço. Dez erros em quinze minutos é muito acima do que uma
# pessoa distraída produz, e muito abaixo do que um ataque precisa.
LIMITE_POR_IP = 10

# Teto por conta, deliberadamente mais alto — veja o texto lá em cima.
LIMITE_POR_CONTA = 20

# Por quanto tempo as tentativas ficam guardadas antes de serem apagadas.
# Elas deixam de ter utilidade assim que saem da janela; guardá-las além
# disso só acumula dado pessoal (o e-mail tentado) sem contrapartida.
RETENCAO_HORAS = 24


@dataclass(frozen=True)
class Veredito:
    """O que o limite decidiu sobre esta tentativa."""

    bloqueado: bool

    # Quantos segundos faltam para a tentativa mais antiga sair da
    # janela — ou seja, quando vale a pena tentar de novo. Vai para o
    # cabeçalho `Retry-After`.
    espere_segundos: int


def avaliar(ip: Endereco, email: str) -> Veredito:
    """Decide se esta tentativa deve ser recusada antes de tocar a senha.

    A verificação acontece **antes** de calcular qualquer hash. Isso não é
    só economia: é o que impede que o custo do Argon2 seja usado contra
    nós, já que uma tentativa recusada aqui não aloca memória nenhuma.

    A consulta devolve, para cada limite, quantas falhas há na janela e
    qual é a mais antiga — essa segunda parte é o que permite dizer
    quando a janela abre de novo, em vez de mandar o cliente adivinhar.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                count(*) FILTER (WHERE ip = %(ip)s),
                count(*) FILTER (WHERE email = %(email)s),
                extract(epoch FROM (
                    %(janela)s * interval '1 minute'
                    - (now() - min(momento) FILTER (WHERE ip = %(ip)s))
                )),
                extract(epoch FROM (
                    %(janela)s * interval '1 minute'
                    - (now() - min(momento) FILTER (WHERE email = %(email)s))
                ))
            FROM tentativa_login
            WHERE sucesso = false
              AND momento > now() - (%(janela)s * interval '1 minute')
              AND (ip = %(ip)s OR email = %(email)s)
            """,
            {"ip": str(ip), "email": email, "janela": JANELA_MINUTOS},
        )
        linha = cursor.fetchone()

    if linha is None:  # não acontece: a consulta sempre devolve uma linha
        return Veredito(bloqueado=False, espere_segundos=0)

    falhas_do_ip = int(linha[0] or 0)
    falhas_da_conta = int(linha[1] or 0)

    if falhas_do_ip >= LIMITE_POR_IP:
        return Veredito(bloqueado=True, espere_segundos=_segundos(linha[2]))

    if falhas_da_conta >= LIMITE_POR_CONTA:
        return Veredito(bloqueado=True, espere_segundos=_segundos(linha[3]))

    return Veredito(bloqueado=False, espere_segundos=0)


def _segundos(valor: object) -> int:
    """Converte a sobra da janela para segundos, com piso de 1."""
    try:
        return max(1, int(float(str(valor))))
    except (TypeError, ValueError):
        return JANELA_MINUTOS * 60


def registrar(ip: Endereco, email: str, sucesso: bool) -> None:
    """Grava a tentativa.

    Quando o login dá certo, as falhas **daquela conta** são apagadas —
    quem entrou provou que é dono dela, e não faz sentido continuar
    contando os erros de digitação que vieram antes.

    Repare no que **não** é apagado: as falhas daquele IP. Fosse assim,
    um atacante que tivesse uma conta própria válida poderia zerar o
    próprio contador a cada dez tentativas, bastando entrar na conta
    dele. O limite por IP deixaria de existir.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO tentativa_login (ip, email, sucesso)
            VALUES (%s, %s, %s)
            """,
            (str(ip), email, sucesso),
        )

        if sucesso:
            cursor.execute(
                "DELETE FROM tentativa_login WHERE email = %s AND sucesso = false",
                (email,),
            )


def limpar_antigas() -> int:
    """Apaga tentativas velhas demais para importar. Devolve quantas saíram.

    Chamado de vez em quando pelo próprio fluxo de login, para a tabela
    não crescer sem fim. Não há agendador no projeto, e acrescentar um
    seria peso desproporcional para uma limpeza que cabe numa linha de
    SQL — mas fica registrado que, num sistema com mais movimento, isto
    seria tarefa de manutenção e não trabalho no caminho da requisição.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            DELETE FROM tentativa_login
            WHERE momento < now() - (%s * interval '1 hour')
            """,
            (RETENCAO_HORAS,),
        )
        return cursor.rowcount
