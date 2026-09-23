# Parte 2 — O banco em container

> O que esta parte entrega: dois containers conversando por uma rede
> privada, com os dados do banco sobrevivendo a `docker compose down` e
> nenhuma senha dentro do código.

## O problema que existia

A Parte 1 deixou uma API no ar, mas ela não lembrava de nada. Todo sistema
com login precisa guardar usuários em algum lugar, e esse lugar é um banco
de dados.

Instalar o PostgreSQL no Windows resolveria — e traria de volta exatamente
o problema que o Docker acabou de eliminar. Seria mais uma peça instalada
na sua máquina, em uma versão, com uma configuração, sem nada disso escrito
no repositório. Quem clonasse o projeto teria de instalar o Postgres por
conta e torcer para acertar a versão.

Se o Docker vale para o Python, vale para o banco.

### E por que não SQLite?

O SQLite é um banco que vive num arquivo só, sem servidor — tentador para
começar. A escolha aqui foi outra, por um motivo específico: o banco de
produção vai ser Postgres, e **o ambiente de desenvolvimento deve ser o
mais parecido possível com o de produção**. Diferenças entre os dois viram
bugs que só aparecem depois do deploy.

Esse é mais um dos doze fatores: *dev/prod parity*. Usar Postgres desde o
primeiro dia custa um container a mais e evita uma classe inteira de
surpresas.

## Um arquivo, dois serviços

O `docker-compose.yml` agora tem dois blocos sob `services:`: `api` e `db`.
Repare numa diferença entre eles.

```yaml
api:
  build:
    context: ./api     # construído a partir do nosso Dockerfile

db:
  image: postgres:18-alpine   # baixado pronto, sem Dockerfile
```

Ninguém escreve um Dockerfile de Postgres. A imagem oficial já existe,
mantida por quem entende do assunto, e o trabalho é apenas configurá-la.
Essa é a regra geral: **construa a sua aplicação, use imagens prontas para
tudo o mais** — banco, cache, fila.

## A rede privada e o DNS interno

Este é o conceito mais importante da parte.

Ao subir, o Compose criou sozinho uma rede chamada `mii_default` e ligou os
dois containers nela. Dentro dessa rede existe um DNS interno onde **o nome
do serviço funciona como endereço de máquina**. Por isso a configuração diz
`POSTGRES_HOST=db`: `db` não é um apelido inventado, é a linha `db:` do
compose.

O experimento mostra isso diretamente:

```
$ docker compose exec api python -c "import socket; print(socket.gethostbyname('db'))"
db  -> 172.18.0.2
api -> 172.18.0.3

$ ping db          # do Windows
A solicitação ping não pôde encontrar o host db.
```

Dentro do Docker, `db` existe. Fora, não. São dois mundos de rede
diferentes, e a rede do Compose é um espaço fechado onde só os containers
daquele projeto se enxergam.

A consequência prática: o tráfego entre API e banco não passa pela rede da
sua casa nem pela internet. Ele nasce e morre dentro do Docker.

Se você renomear o serviço `db` para `banco`, precisa renomear
`POSTGRES_HOST` junto — são a mesma coisa.

## A porta publicada e o prefixo que quase ninguém escreve

```yaml
ports:
  - "127.0.0.1:5432:5432"
```

A API **não precisa** desta linha. Ela fala com o banco por dentro da rede
do Docker. A porta está publicada apenas para você poder abrir um DBeaver
ou um pgAdmin.

Mas repare no `127.0.0.1:` na frente. Sem ele, escrevendo apenas
`"5432:5432"`, o Docker abre a porta em **todas as interfaces de rede da
sua máquina** — inclusive a do Wi-Fi. Qualquer pessoa na mesma rede (um
café, um coworking, a rede de visitantes do escritório) poderia tentar se
conectar ao seu banco e ficar testando senhas à vontade.

Com o prefixo, só o seu próprio computador alcança a porta. É uma correção
de nove caracteres que raramente aparece em tutorial e que um revisor de
segurança procura de imediato.

## Volume nomeado: o que separa estado de processo

Na Parte 1 o volume apontava para uma pasta sua (*bind mount*). Aqui ele é
de outro tipo:

```yaml
volumes:
  - dados-postgres:/var/lib/postgresql
```

Não há caminho do seu disco à esquerda, e sim um nome. Isso é um **volume
nomeado**: um espaço gerenciado pelo próprio Docker, fora do ciclo de vida
do container.

|            | Bind mount (`./api/app:...`) | Volume nomeado (`dados-postgres:...`) |
| ---------- | ---------------------------- | ------------------------------------- |
| Aponta para | Uma pasta sua                | Espaço gerenciado pelo Docker         |
| Serve para  | Código em desenvolvimento    | Dados que precisam durar              |
| Você edita? | Sim, no VS Code              | Não, quem escreve é o banco           |

E é isso que faz os dados sobreviverem. O experimento:

```
$ docker compose exec db psql -U mii -d mii -c "CREATE TABLE teste_volume (mensagem text); INSERT INTO teste_volume VALUES ('eu sobrevivi ao docker compose down');"
CREATE TABLE
INSERT 0 1

$ docker compose down
 Container mii-db Removed
 Network mii_default Removed

$ docker compose up -d
 Container mii-db Healthy
 Container mii-api Started

$ docker compose exec db psql -U mii -d mii -c "SELECT mensagem FROM teste_volume;"
              mensagem
-------------------------------------
 eu sobrevivi ao docker compose down
(1 row)
```

Containers destruídos, containers novos criados, dado intacto. O container
é descartável; o volume não é.

Daí a diferença entre dois comandos que parecem primos:

- `docker compose down` — remove containers e rede, **preserva** volumes.
- `docker compose down -v` — remove os volumes junto. **Apaga o banco.**

Esse `-v` é um comando que você nunca digita distraído.

## A armadilha do Postgres 18

Praticamente todo tutorial de Docker com Postgres na internet traz esta
linha:

```yaml
- dados:/var/lib/postgresql/data     # ERRADO no Postgres 18
```

Antes de escrever o compose, conferimos a imagem:

```
$ docker inspect postgres:18-alpine --format '{{json .Config.Env}}' | grep PGDATA
PGDATA=/var/lib/postgresql/18/docker

$ docker inspect postgres:18-alpine --format '{{json .Config.Volumes}}'
{"/var/lib/postgresql":{}}
```

No Postgres 18 o diretório de dados mudou para
`/var/lib/postgresql/18/docker`, e o volume declarado pela imagem é
`/var/lib/postgresql`. Se você montar no caminho antigo, o banco **sobe
normalmente, sem erro nenhum** — e os dados reais ficam fora do volume,
dentro do container. No próximo `down`, somem.

É o tipo de defeito mais perigoso que existe: silencioso, e que só se
manifesta quando você já confiava no sistema.

A lição maior aqui não é decorar o caminho novo. É o hábito: **antes de
copiar configuração de tutorial, pergunte à imagem o que ela espera.** O
`docker inspect` responde em um segundo.

## Iniciado não é o mesmo que pronto

Um container de Postgres leva alguns segundos entre iniciar o processo e
aceitar conexões. Se a API subir nessa janela, ela falha.

O `depends_on` sozinho não resolve, porque ele só garante a **ordem de
partida** — manda iniciar o banco antes, e segue em frente. A solução
combina duas peças:

```yaml
db:
  healthcheck:
    test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]

api:
  depends_on:
    db:
      condition: service_healthy
```

O `pg_isready` é um utilitário que vem na imagem do Postgres e responde se
o banco já aceita conexões. O `condition: service_healthy` manda a API
esperar esse health check passar.

E você viu isso acontecer nos logs da subida:

```
 Container mii-db Waiting
 Container mii-db Healthy
 Container mii-api Starting
```

A distinção entre *iniciado* e *pronto* reaparece idêntica no Kubernetes e
em qualquer orquestrador. Vale internalizar.

> **Detalhe de sintaxe:** o cifrão dobrado (`$${POSTGRES_USER}`) escapa a
> variável. Com um cifrão só, o Compose tentaria resolvê-la na sua máquina
> ao ler o arquivo; dobrado, ele passa o texto adiante e quem resolve é o
> shell de dentro do container, que é onde a variável existe.

## Configuração vem do ambiente

O mesmo código roda na sua máquina e em produção. O que muda entre os dois
é a configuração: endereço do banco, senha, chaves. Se esses valores
estiverem no código, você precisa de um código diferente por ambiente — e
aí começa a confusão.

A regra é: **configuração mora em variáveis de ambiente.** É o terceiro dos
doze fatores.

Na prática, isso vira dois arquivos:

| Arquivo        | Vai para o Git? | Contém                          |
| -------------- | --------------- | ------------------------------- |
| `.env.example` | **Sim**         | Quais variáveis existem         |
| `.env`         | **Nunca**       | Os valores reais, com as senhas |

O `.env.example` é documentação viva: quem clona o projeto sabe
exatamente o que precisa preencher. O `.env` fica de fora pelo
`.gitignore`, e vale confirmar em vez de confiar:

```
$ git check-ignore -v .env
.gitignore:2:.env    .env
```

**Sobre segredo commitado:** apagar depois não resolve. Ele continua no
histórico do Git, recuperável por qualquer pessoa com acesso ao
repositório, para sempre. Se acontecer, o único caminho real é considerar
aquele segredo vazado e trocá-lo.

Note ainda que o `.env` é lido pelos **dois** serviços. O container do
Postgres usa `POSTGRES_USER` e `POSTGRES_PASSWORD` para *criar* o banco; a
API usa os mesmos valores para *se conectar*. Uma fonte única de verdade,
sem risco de as duas pontas discordarem.

## Validar a configuração em vez de confiar nela

O arquivo [`api/app/config.py`](../api/app/config.py) usa `pydantic-settings`
em vez de espalhar `os.getenv()` pelo código:

```python
class Configuracoes(BaseSettings):
    postgres_db: str
    postgres_user: str
    postgres_password: SecretStr
    postgres_port: int = 5432
```

Duas vantagens sobre ler as variáveis na mão.

**Falha cedo.** Campos sem valor padrão são obrigatórios. Se
`POSTGRES_PASSWORD` não existir, ou se `POSTGRES_PORT` vier como `"abc"`, a
aplicação morre na inicialização com uma mensagem clara. Com `os.getenv()`,
você receberia um `None` que atravessaria meio sistema em silêncio até
estourar em algum lugar sem relação com a causa.

**A senha não vaza por descuido.** O tipo `SecretStr` faz o valor aparecer
como `'**********'` em qualquer `print`, `repr` ou log de erro. Para usar o
conteúdo de verdade é preciso pedir explicitamente com
`.get_secret_value()`. Vazamento de senha por log é banal e completamente
evitável.

E há um detalhe fácil de subestimar na montagem da URL:

```python
senha = quote_plus(self.postgres_password.get_secret_value())
```

A URL de conexão tem o formato
`postgresql://usuario:senha@endereco:porta/banco`. Se a senha contiver `@`
ou `/`, ela parte a URL ao meio e o erro que aparece é de host inválido —
sem nenhuma pista de que o problema era a senha. O `quote_plus` escapa
esses caracteres.

## Liveness e readiness são perguntas diferentes

A API ganhou um segundo endereço de verificação, e a diferença entre os
dois é um conceito central de operação.

| | `/saude` (*liveness*) | `/saude/pronto` (*readiness*) |
| --- | --- | --- |
| Pergunta | O processo está vivo? | Consigo atender alguém agora? |
| Consulta o banco? | **Não** | Sim |
| Se falhar | Reinicie o processo | Pare de mandar usuários, **mas não reinicie** |

Por que o `/saude` não pode consultar o banco? Porque o orquestrador
**reinicia** o que falha no liveness. Se uma instabilidade do banco fizesse
o liveness falhar, a API entraria em loop de reinício — sendo que ela
estava perfeitamente viva e o defeito era do outro lado. Você teria dois
sistemas quebrados em vez de um.

Já o readiness falhando significa "estou de pé, mas no momento não consigo
trabalhar". A resposta certa é tirar essa instância do tráfego e esperar,
porque a dependência costuma voltar sozinha. Em HTTP isso se diz com o
código **503 Service Unavailable**.

Repare também em como o erro é devolvido em
[`main.py`](../api/app/main.py):

```python
except Exception as erro:
    raise HTTPException(
        status_code=503,
        detail=f"banco indisponível ({type(erro).__name__})",
    ) from erro
```

Só o **tipo** do erro vai para quem chamou, nunca a mensagem original. A
mensagem do psycopg pode conter a URL de conexão, e a URL contém a senha.
Repassar exceção crua para o cliente é um vazamento clássico.

## O resultado

```
$ curl -s http://localhost:8000/saude
{"status":"ok","ambiente":"desenvolvimento"}

$ curl -s http://localhost:8000/saude/pronto
{"status":"ok","banco":"PostgreSQL 18.6 on x86_64-pc-linux-musl, ..."}

$ docker compose ps
NAME      STATUS
mii-api   Up 12 seconds (healthy)
mii-db    Up 18 seconds (healthy)
```

## Armadilhas desta parte

**Trocar a senha no `.env` e nada acontecer.** O Postgres cria banco e
usuário apenas na **primeira** vez que sobe com o volume vazio. Depois
disso, mudar `POSTGRES_PASSWORD` não tem efeito nenhum, e o erro é um
`authentication failed` sem explicação. Para valer a senha nova:
`docker compose down -v && docker compose up -d` — lembrando que isso apaga
o banco.

**Montar o volume no caminho antigo do Postgres.** Silencioso e fatal. Veja
a seção sobre o Postgres 18.

**Publicar a porta do banco sem o `127.0.0.1:`.** Expõe seu banco à rede
local inteira.

**Repassar a exceção do banco para o cliente.** A mensagem pode conter a
senha.

**Confiar que o `.gitignore` está cobrindo o `.env`.** Custa um comando
verificar: `git check-ignore -v .env`.

## Em resumo

- Dentro da rede do Compose, o nome do serviço é o endereço da máquina.
- Volume nomeado guarda dados e sobrevive ao `down`; o `-v` apaga tudo.
- Pergunte à imagem o que ela espera (`docker inspect`) antes de copiar
  caminho de tutorial.
- `depends_on` garante ordem; `condition: service_healthy` garante
  prontidão. São coisas diferentes.
- Configuração vem do ambiente: `.env.example` no Git, `.env` fora.
- Validar configuração na subida faz o sistema falhar cedo e claramente.
- Liveness pergunta se está vivo; readiness, se consegue trabalhar. A
  reação a cada falha é oposta.

---

Anterior: [Parte 1 — Um container que responde](01-um-container-que-responde.md)

Próximo: [Parte 3 — A fundação de engenharia](03-a-fundacao-de-engenharia.md)
