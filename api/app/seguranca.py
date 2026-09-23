"""Hash de senha e a política que cerca a senha.

Este é o módulo mais delicado do projeto. Tudo aqui existe por causa de um
ataque concreto, e cada função traz o ataque no comentário — porque código
de segurança sem o porquê é código que alguém "simplifica" seis meses
depois sem perceber o que está removendo.

O que **não** está escrito à mão aqui é o algoritmo. O Argon2 vem do
`argon2-cffi`, como o ADR 0003 prevê: escrever criptografia à mão seria o
oposto do que aquele ADR pede. O que é nosso é a mecânica em volta — os
parâmetros, a normalização, a política e o caminho de reforço.
"""

import unicodedata

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

# ---------------------------------------------------------------------
# Os parâmetros do hash
# ---------------------------------------------------------------------
# Argon2id: a variante recomendada pela RFC 9106 para senha. Ela combina
# a resistência a ataque por canal lateral da variante `i` com a
# resistência a troca de tempo por memória da variante `d`.
#
# **memory_cost = 19 MiB.** É a propriedade que mais importa, e não é a
# lentidão. Lentidão pura o atacante compra com GPU, que tem milhares de
# núcleos. O custo de *memória* quebra essa vantagem: cada tentativa
# precisa dos seus próprios 19 MiB, então uma GPU de 24 GB roda cerca de
# 1.200 tentativas simultâneas em vez de dezenas de milhares.
#
# O padrão da biblioteca é 64 MiB — medimos. Usamos menos de propósito,
# porque essa mesma memória é uma faca de dois gumes: cada login **em
# voo** aloca esse tanto no nosso servidor. Num container gratuito de
# 512 MB, 64 MiB por hash significa que oito requisições simultâneas
# consomem a máquina e o processo morre — e o atacante consegue isso sem
# acertar senha nenhuma. Com 19 MiB a mesma pressão exige três vezes mais
# conexões, e o limite de concorrência (que entra junto com o endpoint de
# login) fecha o resto.
MEMORIA_KIB = 19456

# **time_cost = 8.** Calibrado com medição, não com chute. Nesta máquina
# de desenvolvimento (4 núcleos) dá entre 110 e 140 ms, variando de uma
# execução para outra -- o que já diz que a calibração serve para
# escolher a ordem de grandeza, não para cravar um número.
#
# A máquina gratuita de produção é bem mais lenta, o que deve colocar o
# tempo real na faixa de algumas centenas de milissegundos, dentro do
# alvo de 0,3 a 1 segundo.
#
# Subir o tempo é preferível a subir a memória quando é preciso encarecer
# o hash: o tempo **não** aumenta o consumo de RAM e portanto não piora o
# risco de derrubar o próprio serviço.
#
# Isto precisa ser recalibrado na Fase 4, medindo na máquina real. E a
# recalibração é barata por causa de `precisa_de_rehash` — veja lá
# embaixo.
CUSTO_TEMPO = 8

# **parallelism = 1.** A máquina gratuita tem um ou dois núcleos: pedir
# quatro faixas paralelas não acelera nada e só complica.
PARALELISMO = 1

_hasher = PasswordHasher(
    memory_cost=MEMORIA_KIB,
    time_cost=CUSTO_TEMPO,
    parallelism=PARALELISMO,
    hash_len=32,
    salt_len=16,
)

# ---------------------------------------------------------------------
# A política de senha
# ---------------------------------------------------------------------
# Mínimo de 12: abaixo disso o espaço de busca fica pequeno o bastante
# para que o Argon2 apenas atrase o inevitável.
TAMANHO_MINIMO = 12

# Máximo de 128, e ele é obrigatório. Sem limite, o corpo da requisição é
# ilimitado: a API lê e processa megabytes por tentativa, e uma dúzia de
# requisições derruba o serviço.
TAMANHO_MAXIMO = 128

# Repare no que NÃO existe aqui: nenhuma regra de composição, e nenhuma
# expiração forçada.
#
# Exigir maiúscula, número e símbolo produz `Senha@2026` — previsível,
# curta, e exatamente o que os dicionários de ataque tentam primeiro.
# Comprimento vence composição; isso é consenso atual (NIST SP 800-63B),
# não preferência. E troca periódica obrigatória produz `Senha1`,
# `Senha2`, `Senha3`. Troque quando houver motivo para trocar.


def normalizar(senha: str) -> str:
    """Põe a senha numa forma canônica antes de qualquer uso.

    O problema que isto resolve é silencioso e cruel: um caractere
    acentuado pode ser codificado de duas maneiras diferentes — `ç` como
    um único ponto de código, ou como `c` seguido de uma cedilha
    combinante. As duas formas aparecem idênticas na tela e produzem
    bytes diferentes, portanto hashes diferentes.

    Sem normalizar, alguém define a senha num sistema e fica trancado
    para fora em outro, sem nenhuma mensagem de erro que faça sentido.

    A regra é aplicar **na definição e na verificação, sempre igual** —
    por isso as duas funções abaixo chamam esta aqui.
    """
    return unicodedata.normalize("NFKC", senha)


def validar_politica(senha: str) -> None:
    """Confere o tamanho da senha. Levanta ValueError se não servir.

    Aceita espaço e qualquer caractere imprimível de propósito:
    frase-senha é a melhor defesa que existe, e boa parte dos sistemas a
    proíbe por acidente, ao "limpar" a entrada.
    """
    senha = normalizar(senha)

    if len(senha) < TAMANHO_MINIMO:
        raise ValueError(f"a senha precisa de pelo menos {TAMANHO_MINIMO} caracteres")

    if len(senha) > TAMANHO_MAXIMO:
        raise ValueError(f"a senha pode ter no máximo {TAMANHO_MAXIMO} caracteres")


def gerar_hash(senha: str) -> str:
    """Devolve o hash da senha, pronto para gravar no banco.

    O salt é sorteado pela biblioteca a cada chamada, com 16 bytes, e vem
    **embutido no resultado**. É por isso que não existe coluna `salt` na
    tabela: guardá-lo à parte só faria sentido se estivéssemos gerando o
    salt à mão, o que seria reimplementar pior o que a biblioteca faz.

    O salt existe para que duas pessoas com a mesma senha tenham hashes
    diferentes, e para que uma tabela pré-computada não sirva de nada.

    O resultado tem a forma:

        $argon2id$v=19$m=19456,t=8,p=1$<salt>$<hash>

    Repare que **os parâmetros viajam dentro do hash**. É isso que torna
    possível encarecer o custo no futuro sem obrigar ninguém a trocar de
    senha: o hash antigo continua verificável com os parâmetros antigos,
    que estão escritos nele mesmo.
    """
    validar_politica(senha)
    return _hasher.hash(normalizar(senha))


def conferir(hash_guardado: str, senha: str) -> bool:
    """Diz se a senha corresponde ao hash. Nunca levanta exceção.

    Note que **não há comparação escrita aqui**. Quem compara é o
    `verify` da biblioteca, e ele já o faz em tempo constante. Se você se
    pegar escrevendo `if hash_calculado == hash_guardado`, pare: isso
    significa estar reimplementando a verificação à mão, e uma comparação
    comum vaza informação pelo tempo que leva para achar o primeiro byte
    diferente.

    Devolver `False` em vez de propagar a exceção é deliberado: quem
    chama precisa tratar todos os fracassos do mesmo jeito, e um caminho
    de exceção a mais é um caminho a mais para o código responder
    diferente — e portanto em tempo diferente.
    """
    try:
        return _hasher.verify(hash_guardado, normalizar(senha))
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False
    except UnicodeEncodeError:
        # Um hash válido do Argon2 é sempre ASCII, e a biblioteca o
        # converte assumindo isso. Um valor com acento — vindo de uma
        # coluna corrompida, ou de um teste — levanta aqui, e não pelas
        # exceções da família acima.
        #
        # Este caso foi descoberto pelo teste, não previsto por mim: a
        # primeira versão desta função prometia nunca levantar e
        # levantava. Vale como lembrete de que o contrato de uma função
        # de segurança precisa ser verificado, não declarado.
        return False


def precisa_de_rehash(hash_guardado: str) -> bool:
    """Diz se o hash foi gerado com parâmetros mais fracos que os atuais.

    Os parâmetros bons de hoje serão fracos daqui a alguns anos, e **o
    único instante em que temos a senha em claro para gerar um hash novo
    é durante um login bem-sucedido**.

    Sem este caminho, encarecer o custo exigiria forçar todo mundo a
    redefinir a senha — justamente o tipo de operação que não se quer
    fazer com o sistema em uso. Com ele, basta alterar as constantes lá
    em cima: cada pessoa é migrada silenciosamente no próximo login.

    O login paga um hash a mais quando isso acontece, uma vez por pessoa
    por mudança de parâmetro. É ruído, não um canal de vazamento.
    """
    return _hasher.check_needs_rehash(hash_guardado)
