"""Testes da configuracao.

Duas protecoes contra vazamento de senha moram no `config.py`. Ambas sao
silenciosas quando funcionam -- ninguem percebe que estao la -- e caras
quando quebram. Exatamente o tipo de coisa que precisa de teste.
"""

from app.config import Configuracoes


def construir(senha: str) -> Configuracoes:
    """Monta uma configuracao de mentira, sem depender do ambiente."""
    return Configuracoes(
        postgres_db="mii",
        postgres_user="usuario",
        postgres_password=senha,
        postgres_host="db",
        postgres_port=5432,
    )


def test_url_do_banco_escapa_caracteres_especiais() -> None:
    """Senha com `@` ou `/` nao pode partir a URL de conexao ao meio.

    A URL tem o formato `postgresql://usuario:senha@endereco:porta/banco`.
    O `@` separa a credencial do endereco e a `/` separa o nome do banco.
    Uma senha que contenha esses caracteres, colocada crua, cria um
    segundo separador e o driver passa a ler o endereco errado.

    O sintoma e cruel: o erro fala de host invalido, sem nenhuma pista de
    que a culpa era da senha. Por isso o `quote_plus`.
    """
    config = construir("a@b/c")

    assert "a%40b%2Fc" in config.banco_url
    assert "a@b/c" not in config.banco_url


def test_a_senha_nao_aparece_ao_imprimir_a_configuracao() -> None:
    """Imprimir as configuracoes nao pode revelar a senha.

    O campo e do tipo `SecretStr` justamente para isso: em `print`,
    `repr` ou num log de erro que inclua o objeto, ele sai como
    `**********`. Quem precisa do valor de verdade tem de pedi-lo
    explicitamente, com `.get_secret_value()`.

    A protecao existe porque vazamento de senha por log e banal: basta
    uma excecao nao tratada carregando o objeto de configuracao junto.
    """
    config = construir("senha-secreta-de-verdade")

    assert "senha-secreta-de-verdade" not in repr(config)
    assert "senha-secreta-de-verdade" not in str(config)

    # E continua acessivel para quem realmente precisa dela.
    assert config.postgres_password.get_secret_value() == "senha-secreta-de-verdade"
