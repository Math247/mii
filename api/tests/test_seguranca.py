"""Testes do hash de senha e da política que o cerca.

Cada teste aqui corresponde a um ataque ou a uma falha concreta. Não há
teste de cobertura por cobertura: se um deles quebrar, alguma proteção
real deixou de existir.
"""

import unicodedata

import pytest
from argon2 import PasswordHasher

from app import seguranca

SENHA = "uma frase-senha bem comprida"


def test_o_hash_sai_no_formato_argon2id() -> None:
    """O formato importa porque o banco o exige.

    A tabela tem uma restrição `starts_with(senha_hash, '$argon2id$')`,
    que é a última linha de defesa contra gravar senha em texto puro ou
    hash de outro algoritmo. Se este formato mudar, a gravação passa a
    falhar no banco — e é melhor descobrir isso aqui.
    """
    resultado = seguranca.gerar_hash(SENHA)

    assert resultado.startswith("$argon2id$")
    assert f"m={seguranca.MEMORIA_KIB}" in resultado
    assert f"t={seguranca.CUSTO_TEMPO}" in resultado


def test_a_mesma_senha_gera_hashes_diferentes() -> None:
    """É o salt trabalhando, e é isso que torna a tabela inútil ao atacante.

    Sem salt, duas pessoas com a mesma senha teriam o mesmo hash — e
    quem roubasse o banco veria de imediato quem repetiu senha. Pior:
    uma tabela pré-computada quebraria todas de uma vez.

    Com salt aleatório por senha, cada hash precisa ser atacado
    separadamente.
    """
    assert seguranca.gerar_hash(SENHA) != seguranca.gerar_hash(SENHA)


def test_confere_a_senha_certa_e_recusa_a_errada() -> None:
    resultado = seguranca.gerar_hash(SENHA)

    assert seguranca.conferir(resultado, SENHA) is True
    assert seguranca.conferir(resultado, "outra frase-senha comprida") is False


def test_conferir_nunca_levanta_excecao() -> None:
    """Hash corrompido devolve False em vez de estourar.

    Isto não é conveniência: é uma exigência de segurança. Quem chama
    precisa tratar todos os fracassos do mesmo jeito, e um caminho de
    exceção a mais é um caminho a mais para o código responder diferente
    — e portanto em tempo diferente, que é o canal por onde vaza a
    informação sobre existir ou não uma conta.

    O caso do acento não foi previsto: ele apareceu quando este teste
    rodou pela primeira vez. Um hash válido é sempre ASCII, e a
    biblioteca o converte assumindo isso — então um valor acentuado
    levantava `UnicodeEncodeError`, que não estava tratado.
    """
    assert seguranca.conferir("não é um hash", SENHA) is False
    assert seguranca.conferir("", SENHA) is False
    assert seguranca.conferir("$argon2id$truncado", SENHA) is False


def test_senhas_iguais_escritas_de_formas_diferentes_conferem() -> None:
    """A normalização NFKC resolve uma armadilha invisível.

    O caractere `ç` pode ser escrito de duas maneiras: um único ponto de
    código, ou um `c` seguido de uma cedilha combinante. As duas são
    idênticas na tela e produzem bytes diferentes.

    Sem normalizar, alguém define a senha num teclado e fica trancado
    para fora em outro — sem nenhuma mensagem de erro que faça sentido.

    A forma decomposta é construída aqui com `NFD`, e não escrita à mão
    no arquivo, de propósito: escrita à mão, ela ficaria à mercê de
    qualquer editor que resolvesse normalizar o arquivo ao salvar — e o
    teste passaria a comparar duas strings idênticas sem que ninguém
    percebesse.
    """
    composta = unicodedata.normalize("NFC", "coração e alma seguras")
    decomposta = unicodedata.normalize("NFD", composta)

    assert composta != decomposta  # bytes diferentes...
    assert len(decomposta) > len(composta)  # ...porque os acentos se soltaram

    resultado = seguranca.gerar_hash(composta)
    assert seguranca.conferir(resultado, decomposta) is True  # ...e a mesma senha


def test_senha_curta_demais_e_recusada() -> None:
    with pytest.raises(ValueError, match="pelo menos"):
        seguranca.gerar_hash("curta")


def test_senha_longa_demais_e_recusada() -> None:
    """O limite máximo não é preciosismo: é proteção contra sobrecarga.

    Sem ele, o corpo da requisição é ilimitado e a API lê e processa
    megabytes por tentativa. Uma dúzia de requisições derruba o serviço.
    """
    with pytest.raises(ValueError, match="no máximo"):
        seguranca.gerar_hash("a" * (seguranca.TAMANHO_MAXIMO + 1))


def test_espaco_e_acento_sao_aceitos_na_senha() -> None:
    """Frase-senha é a melhor defesa, e muitos sistemas a proíbem sem querer.

    Acontece quando alguém "limpa" a entrada removendo espaços ou
    restringindo a caracteres ASCII.
    """
    frase = "  a manhã é bonita, não é?  "
    resultado = seguranca.gerar_hash(frase)

    assert seguranca.conferir(resultado, frase) is True


def test_hash_com_parametros_fracos_pede_rehash() -> None:
    """É o caminho que permite encarecer o custo sem trocar as senhas.

    Os parâmetros bons de hoje serão fracos em alguns anos. O único
    instante em que temos a senha em claro para gerar um hash novo é
    durante um login bem-sucedido — por isso o login consulta isto.

    Aqui simulamos um hash antigo, gerado com custo menor, e exigimos que
    ele seja reconhecido como desatualizado.
    """
    antigo = PasswordHasher(memory_cost=8192, time_cost=1, parallelism=1).hash(SENHA)

    assert seguranca.precisa_de_rehash(antigo) is True
    assert seguranca.precisa_de_rehash(seguranca.gerar_hash(SENHA)) is False


def test_o_hash_antigo_continua_verificavel() -> None:
    """E este é o motivo de o rehash poder ser silencioso.

    Os parâmetros viajam dentro do próprio hash. Um hash gerado com custo
    menor continua sendo verificável com aqueles parâmetros, mesmo depois
    que o sistema passou a usar outros — é isso que torna a migração de
    custo indolor, em vez de exigir que todo mundo redefina a senha.
    """
    antigo = PasswordHasher(memory_cost=8192, time_cost=1, parallelism=1).hash(SENHA)

    assert seguranca.conferir(antigo, SENHA) is True
