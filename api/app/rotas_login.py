"""O endpoint de login.

Este arquivo é curto e quase todo ele é defesa. Vale ler os comentários
antes do código, porque várias linhas existem para impedir coisas que não
são visíveis olhando o caminho feliz.

Aqui moram as três rotas de autenticação: entrar, sair e saber quem está
logado. O login verifica as credenciais e **emite a sessão**; o logout a
revoga no servidor; e o `/api/eu` é o que o front chama ao abrir para
saber se já há alguém dentro.

A mecânica da sessão em si -- o token, o cookie e a validação -- mora no
`sessoes.py`. Aqui ficam só as rotas.
"""

import logging
import secrets
import threading

from fastapi import APIRouter, HTTPException, Request, Response, status
from psycopg_pool import PoolTimeout
from pydantic import BaseModel, Field, SecretStr

from . import csrf, sessoes, tentativas, usuarios
from .dependencias import ExigeCsrf, QualquerSessao
from .rede import ip_do_cliente
from .respostas import sobrecarregado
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
        raise sobrecarregado() from erro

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
        raise sobrecarregado()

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
    # Protegido pelo mesmo princípio das limpezas abaixo, que numa versão
    # anterior não se aplicava aqui. O rehash é trabalho acessório: se
    # ele falhar, um login com credenciais corretas viraria 500 — e, por
    # ser determinístico por pessoa, **toda** tentativa daquela conta
    # viraria 500 para sempre, até alguém mexer no banco à mão.
    if precisa_de_rehash(usuario.senha_hash):
        try:
            usuarios.atualizar_hash(
                usuario.id, gerar_hash(dados.senha.get_secret_value())
            )
            registro.info("senha_reforcada usuario=%s", usuario.id)
        except Exception:
            registro.warning("rehash_falhou usuario=%s", usuario.id)

    # A sessão nasce aqui, sorteada, e é a última coisa importante que
    # acontece no caminho feliz.
    #
    # Repare na ordem: os cookies vão para o objeto `resposta`, que só é
    # aplicado quando a função **retorna**. Todo `raise` acima descarta
    # esse objeto — que é exatamente o comportamento desejado, porque
    # nenhum dos caminhos de fracasso deve emitir cookie nenhum. Uma
    # diferença de cabeçalho entre os três fracassos seria vazamento
    # sobre quais contas existem, mesmo com status e corpo idênticos.
    token = sessoes.criar(usuario.id, ip)
    sessoes.entregar(resposta, token, csrf.gerar_token())

    # Limpezas oportunistas, aproveitando que este caminho é raro e não
    # está sob pressão.
    #
    # Dentro de try/except por um princípio que vale além daqui:
    # **trabalho acessório posto depois da decisão de autenticação não
    # pode ter poder de veto sobre ela.** Sem isto, uma falha na limpeza
    # transformaria em 500 um login que já tinha dado certo -- e, agora
    # que a sessão existe, significaria autenticar e não entregar o
    # cookie, deixando a pessoa numa porta que abriu e não deu passagem.
    # Dois `try` separados, e não um só: compartilhando o bloco, uma
    # falha na primeira limpeza impediria a segunda de rodar — sem que
    # nada indicasse que ela nem foi tentada.
    try:
        tentativas.limpar_antigas()
    except Exception:
        registro.warning("limpeza_de_tentativas_falhou")

    try:
        sessoes.limpar_expiradas()
    except Exception:
        registro.warning("limpeza_de_sessoes_falhou")


@roteador.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, resposta: Response, _: ExigeCsrf) -> None:
    """Encerra a sessão.

    Faz as duas coisas, e só a primeira conta de verdade: **revoga no
    servidor** e apaga os cookies do navegador. Apagar o cookie sozinho
    seria teatro — quem já copiou o valor continua com ele, e um logout
    que não invalida do lado de cá não invalida nada.

    **Exige CSRF, mas não exige sessão válida.** As duas decisões têm
    motivo.

    Exige CSRF porque logout também é alvo: um site atacante que force o
    seu logout é um aborrecimento pequeno, mas é o mesmo mecanismo que,
    noutra rota, seria estrago grande. A regra vale para tudo que muda
    estado.

    Não exige sessão válida porque alguém com uma sessão já expirada
    precisa conseguir limpar os cookies. Exigir sessão aqui deixaria a
    pessoa presa mandando um token morto a cada requisição.

    Responde 204 sempre, inclusive quando não havia sessão nenhuma. Um
    logout que informasse "não havia o que encerrar" diria a um atacante
    se o token que ele tem já valeu algum dia.
    """
    token = request.cookies.get(sessoes.COOKIE_SESSAO)

    if token:
        try:
            sessoes.revogar(token)
        except PoolTimeout as erro:
            # Ocupado, não quebrado. Aqui o 503 importa mais que em
            # outras rotas: quem está tentando sair precisa saber que
            # **não saiu**, para tentar de novo. Um 500 diria a mesma
            # coisa de forma confusa, e um 204 mentiria — a pessoa
            # acharia que encerrou uma sessão que continua aberta.
            raise sobrecarregado() from erro

    sessoes.apagar(resposta)
    resposta.headers["Cache-Control"] = "no-store"


@roteador.get("/eu")
def eu(
    usuario: QualquerSessao, request: Request, resposta: Response
) -> dict[str, str | bool]:
    """Diz quem está autenticado nesta sessão.

    É o endereço que o front chama ao abrir, para saber se já há alguém
    logado e o que mostrar. A existência dele é o que permite à tela de
    login não precisar guardar nada: a verdade sobre a sessão está sempre
    no servidor.

    Qualquer papel, inclusive o `dirigente`: é por aqui que o front sabe o que
    mostrar. `dirigente` diz se a pessoa da conta dirige o campo (é dela, e não
    do papel), para o front mostrar "Meu campo" (ADR 0018).

    Devolve apenas nome, papel e essa marca. **Não devolve o e-mail nem o id**, que
    não têm uso na tela, e evidentemente não devolve o `senha_hash` — o
    objeto `Usuario` que o carrega nunca vira resposta, e é por isso que
    o formato aqui é montado à mão em vez de serializar o que veio do
    banco.

    O `no-store` é obrigatório: sem ele, um cache intermediário poderia
    guardar esta resposta e entregá-la a outra pessoa.

    **Esta rota também repõe o cookie de CSRF quando ele falta**, e o
    motivo é uma forma curiosa de ficar preso. O cookie de CSRF é o único
    legível por JavaScript, e era emitido apenas no login. Se ele sumisse
    — um bug no front, uma limpeza seletiva, uma extensão — a pessoa
    ficaria com uma sessão **válida** e sem nenhuma forma de obter um
    token novo: o logout exige CSRF e responderia 403, e só o login
    reemitia. Ou seja, uma sessão que não se consegue encerrar, que é o
    oposto do que esta parte inteira foi construída para garantir.

    Repor só quando falta, e não sempre, é importante: reemitir a cada
    chamada faria o token girar debaixo de requisições concorrentes, e
    algumas seriam recusadas por comparar com um valor que acabou de ser
    substituído.
    """
    resposta.headers["Cache-Control"] = "no-store"

    if sessoes.COOKIE_CSRF not in request.cookies:
        sessoes.entregar_csrf(resposta, csrf.gerar_token())

    return {
        "nome": usuario.nome,
        "papel": usuario.papel,
        "dirigente": usuario.dirigente,
    }
