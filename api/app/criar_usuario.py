"""Cria um usuário do sistema. Executado à mão, nunca automaticamente.

    docker compose run --rm api python -m app.criar_usuario

Este arquivo existe para resolver um problema específico, e vale entender
qual, porque o caminho errado é o mais natural de todos.

**O caminho errado:** criar o primeiro usuário dentro da migração, com um
`INSERT` trazendo o hash pronto. Aquele arquivo é versionado, então o
hash da senha do administrador entraria no histórico do Git **para
sempre** — e hash roubado é hash que o atacante quebra offline, sem
pressa, sem limite de tentativas, sem ninguém vendo. Pior ainda é a
variante em que alguém deixa uma senha padrão conhecida "só para
desenvolver" e ela sobrevive até produção: aí não há nem o que quebrar.

Vale aqui a mesma regra que o `.env.example` já ensina neste repositório:
segredo commitado é segredo vazado, e apagar depois não resolve, porque
ele continua no histórico. Um hash de senha é segredo derivado, não dado
público. O repositório ser privado reduz a exposição, não a elimina.

**O caminho certo, que é este:** a migração cria apenas o esquema. A
conta nasce de um comando rodado uma vez, que lê a senha de quem está na
frente do teclado e grava só o hash. O comando é versionado; o valor que
ele consome, não.

Sobre a senha em si: gere uma longa e aleatória no seu gerenciador de
senhas. Um sistema usado uma dúzia de vezes por ano não deve depender de
memória humana, e o campo da tela já foi projetado para autopreenchimento.
"""

import getpass
import sys

import psycopg

from .config import config
from .seguranca import gerar_hash

PAPEIS = ("administrador", "consulta")


def normalizar_email(email: str) -> str:
    """Põe o e-mail na forma que será gravada e consultada.

    Minúsculas e sem espaços nas pontas. Sem isso, `Maria@exemplo.com` e
    `maria@exemplo.com` viram duas linhas distintas — o `UNIQUE` da
    tabela não impede nada — e quem digitar com a capitalização "errada"
    simplesmente não entra, sem entender por quê, porque a mensagem de
    erro do login é genérica de propósito e não explica nada.

    A normalização acontece **aqui, na aplicação**, e não na consulta com
    `lower(email)`: a versão com `lower()` ignoraria o índice do `UNIQUE`
    e faria uma varredura da tabela inteira, justamente no endpoint que é
    alvo de força bruta.
    """
    return email.strip().lower()


def perguntar_senha() -> str:
    """Lê a senha do teclado, duas vezes, sem ecoar na tela.

    O `getpass` não mostra o que é digitado — não por pudor, mas porque
    senha na tela acaba em captura de tela, em gravação de reunião e na
    memória de quem está atrás de você.

    A senha também **não** é aceita por variável de ambiente. Seria mais
    cômodo para automação, e deixaria a senha no histórico do shell e
    visível em `docker inspect`. Como este comando roda uma vez na vida
    do sistema, a comodidade não paga o risco.
    """
    while True:
        senha = getpass.getpass("Senha (não aparece na tela): ")
        confirmacao = getpass.getpass("Repita a senha: ")

        if senha != confirmacao:
            print("As duas senhas não conferem. Tente de novo.\n", file=sys.stderr)
            continue

        return senha


def criar(email: str, nome: str, senha: str, papel: str) -> int:
    """Grava o usuário e devolve o id. Levanta se o e-mail já existir."""
    hash_da_senha = gerar_hash(senha)

    with (
        psycopg.connect(config.banco_url, connect_timeout=5) as conexao,
        conexao.cursor() as cursor,
    ):
        # Consulta parametrizada: os `%s` NÃO são formatação de string do
        # Python. O valor viaja separado do comando e o banco nunca o
        # interpreta como SQL. Qualquer variante com f-string reabriria a
        # porta para injeção — inclusive aqui, num comando "interno",
        # porque o hábito é o que protege quando a atenção falha.
        cursor.execute(
            """
            INSERT INTO usuario (email, nome, senha_hash, papel)
            VALUES (%s, %s, %s, %s)
            RETURNING id
            """,
            (email, nome, hash_da_senha, papel),
        )
        linha = cursor.fetchone()

    if linha is None:  # não deve acontecer, mas o tipo permite
        raise RuntimeError("o banco não devolveu o id do usuário criado")

    return int(linha[0])


def main() -> int:
    """Conduz a criação do usuário pelo terminal."""
    print("Criar usuário do Mii\n")

    email = normalizar_email(input("E-mail: "))
    if not email:
        print("E-mail é obrigatório.", file=sys.stderr)
        return 1

    nome = input("Nome: ").strip()
    if not nome:
        print("Nome é obrigatório.", file=sys.stderr)
        return 1

    papel = input(f"Papel {PAPEIS} [administrador]: ").strip() or "administrador"
    if papel not in PAPEIS:
        print(f"Papel inválido. Use um destes: {', '.join(PAPEIS)}", file=sys.stderr)
        return 1

    senha = perguntar_senha()

    try:
        id_criado = criar(email, nome, senha, papel)
    except ValueError as erro:
        # Erro de política de senha: a mensagem é útil e não revela nada.
        print(f"\n{erro}", file=sys.stderr)
        return 1
    except psycopg.errors.UniqueViolation:
        print(f"\nJá existe um usuário com o e-mail {email}.", file=sys.stderr)
        return 1
    except Exception as erro:
        # Só o tipo do erro, nunca a mensagem: a mensagem do psycopg pode
        # conter a URL de conexão, e a URL contém a senha do banco. É o
        # mesmo cuidado que o main.py já toma no /saude/pronto.
        print(f"\nFalha ao gravar ({type(erro).__name__}).", file=sys.stderr)
        return 1

    print(f"\nUsuário criado: {email} (id {id_criado}, papel {papel}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
