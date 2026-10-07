"""Configuracao da aplicacao, lida do ambiente.

Regra que vale para qualquer sistema serio: **configuracao nao mora no
codigo**. Senha, endereco de banco e chave de API mudam conforme o lugar
onde a aplicacao roda (sua maquina, homologacao, producao), enquanto o
codigo e o mesmo em todos eles. Por isso esses valores chegam por
variaveis de ambiente.

Esse principio tem nome: e o terceiro dos "doze fatores" (12-factor app),
o conjunto de praticas que virou padrao para aplicacoes em nuvem.
"""

from ipaddress import IPv4Network, IPv6Network, ip_network
from urllib.parse import quote_plus

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Configuracoes(BaseSettings):
    """As variaveis que a aplicacao espera encontrar no ambiente.

    Herdar de BaseSettings faz o pydantic procurar cada campo abaixo nas
    variaveis de ambiente (sem diferenciar maiusculas de minusculas).

    A vantagem sobre ler os.getenv() na mao e a validacao: se
    POSTGRES_PORT vier como "abc", ou se POSTGRES_PASSWORD nao existir, a
    aplicacao morre na inicializacao com uma mensagem clara. Falhar cedo e
    melhor que descobrir o problema no meio de um pedido do usuario.
    """

    model_config = SettingsConfigDict(
        # Util para rodar fora do container. Dentro do container quem
        # fornece as variaveis e o docker-compose, via env_file.
        env_file=".env",
        env_file_encoding="utf-8",
        # Ignora variaveis do ambiente que nao estejam declaradas aqui.
        extra="ignore",
    )

    # Campos com valor padrao sao opcionais; os sem valor sao obrigatorios.
    ambiente: str = Field(default="desenvolvimento", validation_alias="MII_AMBIENTE")

    # Pasta com o build do front, que a API entrega em producao. Vazio em
    # desenvolvimento, onde quem serve o front e o Vite.
    pasta_estatica: str = Field(default="", validation_alias="MII_PASTA_ESTATICA")

    postgres_db: str
    postgres_user: str

    # SecretStr e uma protecao contra vazamento por descuido. Se alguem
    # der print() nas configuracoes ou se elas cairem num log de erro, a
    # senha aparece como '**********' em vez do valor real. Para usar o
    # conteudo e preciso pedir explicitamente com .get_secret_value().
    postgres_password: SecretStr

    postgres_host: str = "db"
    postgres_port: int = 5432

    # Redes de onde um proxy reverso nosso pode falar com a API, em
    # notacao CIDR, separadas por virgula. Exemplo: "172.18.0.0/16".
    #
    # O padrao e VAZIO de proposito, e isso e uma decisao de seguranca:
    # sem nada declarado, o cabecalho X-Forwarded-For e ignorado por
    # completo e vale sempre o endereco da conexao. Um esquecimento de
    # configuracao leva ao comportamento restritivo, nao ao permissivo.
    #
    # Enquanto o front React nao existe, nao ha proxy e o campo fica
    # vazio mesmo.
    proxies_confiaveis: str = Field(
        default="", validation_alias="MII_PROXIES_CONFIAVEIS"
    )

    # As chaves VAPID do Web Push (ADR 0019): o par que identifica o Mii para
    # os servicos de notificacao do Google, da Apple e da Mozilla. A privada
    # assina cada envio e nunca sai do servidor; a publica vai para o
    # navegador na inscricao. Geradas uma vez, no servidor, por
    # `python -m app.avisos chaves`.
    #
    # Vazias, o aviso fica desligado (a tela diz isso, e o comando nao manda
    # nada): o desenvolvimento e a esteira rodam sem elas.
    vapid_chave_privada: SecretStr = Field(
        default=SecretStr(""), validation_alias="MII_VAPID_CHAVE_PRIVADA"
    )
    vapid_chave_publica: str = Field(
        default="", validation_alias="MII_VAPID_CHAVE_PUBLICA"
    )
    # Quem os servicos de notificacao procuram se o Mii abusar: um mailto.
    vapid_contato: str = Field(
        default="mailto:contato@miiracle.com.br", validation_alias="MII_VAPID_CONTATO"
    )

    @property
    def redes_de_proxy(self) -> tuple[IPv4Network | IPv6Network, ...]:
        """Converte a lista de CIDR em redes, ignorando o que for inválido.

        Entrada malformada aqui não derruba a aplicação: ela apenas faz
        aquela rede não ser considerada confiável. É o lado seguro do
        erro — o contrário (aceitar uma rede que não se entendeu) abriria
        a porta que o app/rede.py existe para fechar.
        """
        redes: list[IPv4Network | IPv6Network] = []

        for pedaco in self.proxies_confiaveis.split(","):
            texto = pedaco.strip()
            if not texto:
                continue
            try:
                redes.append(ip_network(texto, strict=False))
            except ValueError:
                continue

        return tuple(redes)

    @property
    def banco_url(self) -> str:
        """Monta a URL de conexao no formato que o driver espera.

        Fica assim:
            postgresql://usuario:senha@endereco:porta/nome_do_banco

        O quote_plus escapa caracteres que teriam significado especial
        dentro de uma URL. Sem ele, uma senha contendo "@" ou "/" partiria
        a URL ao meio e produziria um erro de conexao incompreensivel.
        """
        usuario = quote_plus(self.postgres_user)
        senha = quote_plus(self.postgres_password.get_secret_value())
        return (
            f"postgresql://{usuario}:{senha}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )


# Uma unica instancia, criada quando o modulo e importado pela primeira
# vez. Como a importacao acontece na subida da aplicacao, um .env faltando
# derruba o processo imediatamente, e nao depois de horas no ar.
config = Configuracoes()
