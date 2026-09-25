"""O endpoint de login.

Este arquivo é curto e quase todo ele é defesa. Vale ler os comentários
antes do código, porque várias linhas existem para impedir coisas que não
são visíveis olhando o caminho feliz.

**O que este endpoint ainda NÃO faz:** emitir sessão. Ele verifica quem
você é e responde; lembrar-se disso entre uma requisição e outra é assunto
da parte seguinte do roteiro. A separação é proposital — autenticar e
manter sessão são dois problemas, e misturá-los é como a maior parte dos
sistemas erra os dois.
"""

import logging
import secrets
import threading

from fastapi import APIRouter, HTTPException, Request, Response, status
from psycopg_pool import PoolTimeout
from pydantic import BaseModel, Field, SecretStr

from . import tentativas, usuarios
from .rede import ip_do_cliente
from .seguranca import TAMANHO_MAXIMO, conferir, gerar_hash, precisa_de_rehash

registro = logging.getLogger("mii.login")

roteador = APIRouter(prefix="/api", tags=["autenticação"])

# ---------------------------------------------------------------------
# O hash que não pertence a ninguém
# ---------------------------------------------------------------------
# Serve para gastar exatamente o mesmo tempo quando o e-mail não existe.
#
# Sem ele, o fluxo natural responde em poucos milissegundos para e-mail
# inexistente (a consulta volta vazia e a função retorna) e em centenas de
# milissegundos quando existe (porque paga o Argon2). Não é um canal
# sutil que exija estatística: é uma diferença de ordens de grandeza,
# visível a olho nu no painel de rede do navegador.
#
# A mensagem genérica de erro não protege nada se o cronômetro responde a
# pergunta que ela se recusou a responder.
#
# Ele é gerado **na subida**, e não a cada requisição, por dois motivos:
# gerar por requisição custaria um hash a mais, e — mais importante —
# gerá-lo aqui garante que ele use sempre os parâmetros atuais, inclusive
# depois de um aumento de custo. Um hash falso escrito à mão no código,
# com parâmetros antigos, recriaria a diferença de tempo que ele existe
# para eliminar.
_HASH_FALSO = gerar_hash(secrets.token_urlsafe(32))

# ---------------------------------------------------------------------
# O limite de verificações simultâneas
# ---------------------------------------------------------------------
# Cada verificação de senha aloca os 19 MiB do Argon2 enquanto roda. Num
# container gratuito de 512 MB, isso significa que algumas dezenas de
# requisições simultâneas consomem a máquina e o processo morre por falta
# de memória — e o atacante consegue isso **sem acertar senha nenhuma e
# sem estourar o limite de tentativas**, porque o limite conta tentativas
# depois do fato, e o estrago acontece já na primeira leva.
#
# O semáforo é de `threading` e não de `asyncio` porque o endpoint abaixo
# é uma função comum (`def`), não `async def`. O FastAPI executa funções
# comuns num pool de threads, o que é o certo aqui: o psycopg é síncrono,
# e chamá-lo dentro de um endpoint assíncrono travaria o laço de eventos
# inteiro a cada consulta.
VERIFICACOES_SIMULTANEAS = 6
# Espera curta de propósito. Com o Argon2 em cerca de 140 ms, dez
# segundos admitiriam uma fila de umas setenta verificações -- e cada uma
# delas segura uma thread do pool que o FastAPI usa para funções comuns,
# que tem 40 vagas. Descartar carga cedo é o ponto do 503.
ESPERA_NA_FILA_S = 2.0
_vagas = threading.Semaphore(VERIFICACOES_SIMULTANEAS)


class Credenciais(BaseModel):
    """O corpo do pedido de login.

    Os limites de tamanho aqui protegem o **hash** de receber lixo: sem
    eles, o Argon2 processaria megabytes por tentativa.

    O que eles **não** fazem — e uma versão anterior deste comentário
    afirmava que faziam — é impedir a API de ler e desserializar o corpo.
    Quando o Pydantic valida, o corpo inteiro já está na memória. Quem
    protege disso é o middleware de tamanho no `main.py`, que decide pelo
    `Content-Length` antes de qualquer leitura.

    Vale a lição: um comentário que descreve uma proteção sem que alguém
    tenha medido é um palpite com aparência de garantia.

    A senha é `SecretStr` pelo mesmo motivo que a senha do banco é, no
    `config.py`: se este objeto cair num log de erro ou num `repr`, o
    valor aparece como `**********`.
    """

    email: str = Field(max_length=254)
    senha: SecretStr = Field(max_length=TAMANHO_MAXIMO)


def _recusar() -> HTTPException:
    """A única resposta de falha que existe.

    Os três casos de fracasso — e-mail inexistente, senha errada e conta
    inativa — devolvem **exatamente isto**: mesmo status, mesmo corpo,
    mesmos cabeçalhos.

    O caso da conta inativa é o que mais gente erra, porque parece
    gentileza avisar. Um `403` com "sua conta foi desativada" confirma ao
    atacante que aquele e-mail existe no sistema — e ele lê a resposta
    direto, sem passar por tela nenhuma, então não adianta o front
    esconder a diferença.

    O `Cache-Control` vai aqui, e não no objeto `Response` injetado na
    função, por um motivo que vale guardar: **aquele objeto só é aplicado
    quando a função retorna.** Num `raise`, o FastAPI monta uma resposta
    nova e descarta tudo o que foi escrito nele.

    Hoje isso é inofensivo — ninguém guarda cache de um `POST` com 401.
    Mas na parte da sessão o cookie será posto naquele mesmo objeto, e
    todo caminho de `raise` o jogaria fora em silêncio. Melhor aprender a
    regra agora, enquanto ela não custa nada.
    """
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="credenciais_invalidas",
        headers={"Cache-Control": "no-store"},
    )


def _sobrecarregado() -> HTTPException:
    """A resposta para "não consegui atender agora, tente de novo".

    Vale para as duas formas de saturação: sem vaga no semáforo do Argon2
    e sem conexão livre no pool do banco. As duas são o mesmo fato do
    ponto de vista de quem chamou — o serviço está ocupado, não quebrado
    — e por isso devolvem a mesma coisa.

    Um `500` aqui mentiria sobre a natureza do problema, e mentira em
    código de status custa caro: ela leva o orquestrador a reiniciar um
    processo que estava apenas cheio.
    """
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="tente_novamente",
        headers={"Retry-After": "5", "Cache-Control": "no-store"},
    )


@roteador.post("/login", status_code=status.HTTP_204_NO_CONTENT)
def login(dados: Credenciais, request: Request, resposta: Response) -> None:
    """Verifica um par de e-mail e senha.

    Repare na forma do corpo da função: **não há nenhum `return`
    antecipado**. Todos os fracassos caem no mesmo ponto de saída, depois
    de o mesmo trabalho ter sido feito. Cada saída antecipada seria um
    relógio contando para o atacante.
    """
    # Nenhuma resposta deste endpoint pode ser guardada em cache. Num
    # POST o ganho é pequeno, mas o hábito precisa nascer aqui: ele é
    # obrigatório nas respostas autenticadas que vêm na parte seguinte.
    resposta.headers["Cache-Control"] = "no-store"

    ip = ip_do_cliente(request)
    email = usuarios.normalizar_email(dados.email)

    # O limite é consultado ANTES de qualquer hash. Uma tentativa recusada
    # aqui não aloca memória nenhuma — é o que impede que o custo do
    # Argon2 seja virado contra nós.
    try:
        veredito = tentativas.avaliar(ip, email)
    except PoolTimeout as erro:
        # Sem conexão livre no pool. Note que falhar aqui é falhar
        # **fechado**: sem o limitador, ninguém entra. É o lado certo do
        # erro, e acontece de graça por a consulta vir antes de tudo.
        registro.warning("login_pool_cheio ip=%s", ip)
        raise _sobrecarregado() from erro

    if veredito.bloqueado:
        registro.warning("login_bloqueado ip=%s", ip)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="tentativas_demais",
            headers={
                "Retry-After": str(veredito.espere_segundos),
                "Cache-Control": "no-store",
            },
        )

    if not _vagas.acquire(timeout=ESPERA_NA_FILA_S):
        # A fila do Argon2 está cheia. Devolver 503 é mais honesto do que
        # esperar para sempre: a requisição que espera indefinidamente
        # segura thread, memória e conexão, e é assim que uma sobrecarga
        # vira uma queda.
        registro.warning("login_sem_vaga ip=%s", ip)
        raise _sobrecarregado()

    try:
        usuario = usuarios.buscar_por_email(email)

        # Aqui está o coração do tempo constante. Quando não há usuário,
        # verificamos contra o hash que não pertence a ninguém — e
        # gastamos o mesmo tempo que gastaríamos se houvesse.
        hash_alvo = usuario.senha_hash if usuario else _HASH_FALSO
        senha_confere = conferir(hash_alvo, dados.senha.get_secret_value())
    finally:
        _vagas.release()

    # Três condições, um único ponto de decisão. A checagem de `ativo`
    # está aqui, junto das outras, e não logo depois da busca: assim ela
    # não cria um caminho mais curto para conta desativada.
    if usuario is None or not senha_confere or not usuario.ativo:
        tentativas.registrar(ip, email, sucesso=False)

        # O log registra o IP e o fato, nunca o e-mail tentado quando ele
        # não corresponde a uma conta. Caso contrário o arquivo de log
        # viraria uma lista de endereços reais de terceiros — um
        # vazamento secundário, criado pela própria defesa. A força bruta
        # continua visível, porque ela aparece pelo volume e pelo IP.
        registro.info("login_falha ip=%s", ip)
        raise _recusar()

    tentativas.registrar(ip, email, sucesso=True)
    registro.info("login_sucesso ip=%s usuario=%s", ip, usuario.id)

    # Aproveita o único instante em que a senha em claro existe para
    # encarecer o hash, se os parâmetros tiverem mudado desde que ela foi
    # gravada. Silencioso e de uma vez por pessoa.
    if precisa_de_rehash(usuario.senha_hash):
        usuarios.atualizar_hash(usuario.id, gerar_hash(dados.senha.get_secret_value()))
        registro.info("senha_reforcada usuario=%s", usuario.id)

    # Limpeza oportunista da tabela de tentativas, aproveitando que este
    # caminho é raro e não está sob pressão.
    #
    # Dentro de try/except por um princípio que vale além daqui:
    # **trabalho acessório posto depois da decisão de autenticação não
    # pode ter poder de veto sobre ela.** Sem isto, uma falha na limpeza
    # transformaria em 500 um login que já tinha dado certo -- e, na
    # parte da sessão, significaria autenticar e não entregar o cookie.
    try:
        tentativas.limpar_antigas()
    except Exception:
        registro.warning("limpeza_de_tentativas_falhou", exc_info=False)
