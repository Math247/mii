# Parte 1 — Um container que responde

> O que esta parte entrega: `docker compose up` e uma API no ar em
> http://localhost:8000, sem que nada tenha sido instalado no Windows.

## O problema que existia

A primeira coisa que fizemos foi olhar a máquina para ver o que ela tinha.
O Python instalado era o **3.7.9** — uma versão que saiu de manutenção em
2023 e que as versões atuais do FastAPI nem aceitam.

A reação natural é "então vou instalar o Python 3.13". Mas pare um instante
e veja o que essa reação implica. O seu Windows passaria a ter duas versões
de Python convivendo. O servidor onde o sistema vai rodar teria uma
terceira. Um colega que clonasse o projeto teria uma quarta. E cada uma
delas com um conjunto próprio de bibliotecas instaladas, em versões
próprias.

É daí que nasce a frase mais cara da engenharia de software:

> "Mas na minha máquina funciona."

Funciona mesmo. O problema é que a sua máquina não é a máquina de produção,
e ninguém sabe exatamente em que elas diferem — porque essa diferença nunca
foi escrita em lugar nenhum.

## A ideia do Docker

O Docker resolve isso invertendo a pergunta. Em vez de perguntar "o que
preciso instalar nesta máquina para o projeto rodar?", ele pergunta:

> "Qual é o ambiente que este projeto precisa? Vou levá-lo junto."

O ambiente vira um arquivo versionado no Git, ao lado do código. A partir
dele o Docker monta um pacote fechado com sistema operacional mínimo,
Python na versão certa, bibliotecas nas versões certas e o seu código. Esse
pacote roda igual em qualquer lugar que tenha Docker.

E repare no efeito colateral: a versão do Python deixou de ser assunto da
sua máquina. O Windows continua com o 3.7 e ninguém se importa, porque o
3.13 vive **dentro** do container.

## Imagem e container: a distinção que organiza tudo

Estes dois termos são usados como sinônimos no dia a dia e não são.

|            | Imagem              | Container                    |
| ---------- | ------------------- | ---------------------------- |
| O que é    | A receita, congelada | Uma execução daquela receita |
| Analogia   | A classe            | O objeto                     |
| Muda?      | Não, é imutável     | Sim, tem estado e morre      |
| Onde nasce | `docker build`      | `docker run`                 |

De uma imagem você cria quantos containers quiser. O `docker compose down`
mata o container; a imagem continua no disco, e subir outro leva segundos
porque não há nada para construir de novo.

Essa é a razão de containers serem chamados de **descartáveis**. Você não
conserta um container com problema: joga fora e sobe outro a partir da
mesma imagem. É um jeito diferente de pensar em servidor — e é o que
permite reiniciar e escalar sem medo.

## O Dockerfile, decisão por decisão

O arquivo está em [`api/Dockerfile`](../api/Dockerfile), comentado linha a
linha. Aqui está o raciocínio por trás de cada escolha.

### FROM python:3.13-slim

Toda imagem começa de outra. Esta parte de uma imagem oficial do Python.

O sufixo `slim` é uma variante enxuta: um Debian reduzido, com o Python
instalado e pouco mais. A variante completa traz compiladores, ferramentas
de build e utilitários que a aplicação não usa. Isso importa por dois
motivos: imagem menor sobe e baixa mais rápido, e **cada programa a mais
dentro da imagem é uma falha de segurança a mais que você herda**. Uma
falha no `git` afeta você se o `git` estiver lá dentro, mesmo que você
nunca o use.

Existe ainda a variante `alpine`, menor ainda. Para Python ela costuma dar
dor de cabeça, porque usa uma biblioteca C diferente (musl no lugar da
glibc) e muitas bibliotecas não têm pacote pronto para ela, o que obriga a
compilar tudo na mão. Para o Postgres, na Parte 2, o `alpine` foi ótimo;
para Python, o `slim` é o caminho tranquilo.

### A ordem das camadas

Esta é a parte que mais se aproveita numa entrevista de DevOps.

```dockerfile
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
```

Cada instrução do Dockerfile produz uma **camada**, e o Docker guarda cada
camada em cache. Ao refazer o build, ele reaproveita as camadas até
encontrar a primeira que mudou, e refaz dali para baixo.

Agora veja a consequência. O código muda dez vezes por dia; as dependências
mudam uma vez por mês. Na ordem acima, editar o `main.py` invalida apenas a
última camada — o `pip install` inteiro vem do cache. Se as duas linhas
estivessem invertidas, **cada vírgula corrigida no código obrigaria a
reinstalar o FastAPI do zero**.

A diferença é de segundos para minutos. Multiplique pelo número de builds
que uma esteira de CI faz por dia e você entende por que isso é levado a
sério.

### Rodar como usuário comum

```dockerfile
RUN useradd --create-home --uid 1000 mii && chown -R mii:mii /app
USER mii
```

Por padrão, o processo dentro de um container roda como **root**. Isso soa
inofensivo — "é só um container" — mas não é. Se alguém explorar uma falha
na sua aplicação, já entra com poder máximo ali dentro: pode instalar
ferramentas, ler tudo, alterar tudo. E, a partir daí, a distância até
escapar para a máquina hospedeira fica bem menor do que deveria.

Duas linhas eliminam essa vantagem. É o **princípio do menor privilégio**:
todo processo roda com o mínimo de poder necessário para fazer seu
trabalho. Custa nada, e é das primeiras coisas que um revisor procura num
Dockerfile.

### Versões fixadas

```
fastapi==0.141.1
uvicorn[standard]==0.53.0
```

Sem o `==`, o `pip` instala a versão mais recente **no momento do build**.
O build de hoje e o de amanhã podem então produzir imagens diferentes a
partir do mesmo código — e você ganha o pior tipo de bug, aquele que
aparece só no servidor e não se reproduz na sua máquina.

Fixar versão é o que se chama de **build reproduzível**, e é um dos
princípios centrais de DevOps: dado o mesmo código-fonte, o mesmo artefato
sai do forno, hoje ou daqui a um ano.

### As duas variáveis de ambiente

```dockerfile
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
```

A primeira evita gerar arquivos `.pyc`, inúteis num container que vai ser
descartado. A segunda é mais importante do que parece: sem ela, o Python
segura a saída em buffer, e os logs do container aparecem atrasados ou em
blocos — justamente quando você mais precisa deles, durante uma falha.

## O docker-compose.yml

O Dockerfile descreve **uma** imagem. O Compose descreve como os containers
sobem **juntos**: portas, volumes, ordem, rede. Nesta parte há um serviço
só, mas o arquivo já existe porque na Parte 2 entra o banco.

### A porta tem duas pontas

```yaml
ports:
  - "8000:8000"
```

À esquerda, a porta do seu Windows; à direita, a do container. Sem essa
linha, o container funciona perfeitamente e ninguém consegue falar com ele.

E há um par disto no comando do uvicorn: `--host 0.0.0.0`. Se o servidor
escutasse em `127.0.0.1`, estaria escutando apenas o "localhost do
container" — o mundo de fora bateria numa porta muda. É um erro que todo
mundo comete exatamente uma vez, e o sintoma é cruel: os logs dizem que o
servidor subiu, e o navegador diz que a conexão foi recusada.

### O volume é o que torna o desenvolvimento suportável

```yaml
volumes:
  - ./api/app:/app/app:ro
command: uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Sem isso, cada alteração de código exigiria refazer a imagem. O volume
monta a pasta do seu disco por cima da pasta de dentro do container, e o
`--reload` faz o uvicorn observar os arquivos e reiniciar sozinho.

O `:ro` no fim é *read-only*: o container executa o código, mas não pode
alterá-lo. É de novo o menor privilégio, agora aplicado a arquivos.

Duas observações importantes:

- Este tipo de volume, que aponta para uma pasta sua, chama-se **bind
  mount**. Ele serve para desenvolvimento. O outro tipo, o **volume
  nomeado**, aparece na Parte 2 e serve para dados.
- O `--reload` **não vai para produção**. Ele mantém um processo vigiando
  arquivos que nunca mudam, gastando memória à toa. Por isso ele está no
  `command:` do Compose e não no `CMD` do Dockerfile: a imagem continua
  pronta para produção, e é o ambiente de desenvolvimento que acrescenta o
  extra.

### O health check

```yaml
healthcheck:
  test: ["CMD", "python", "-c", "import urllib.request; ..."]
```

O Docker passa a perguntar de tempos em tempos se a API respondeu, e o
`docker compose ps` mostra `(healthy)` ou `(unhealthy)`.

Usamos `urllib` em vez de `curl` porque a imagem `slim` não traz `curl`
instalado — e instalar um programa só para o health check contraria a ideia
de manter a imagem enxuta.

O valor real disso aparece na Parte 2, quando a API precisa esperar o banco
ficar pronto.

## A aplicação

```python
app = FastAPI(title="Mii", version="0.1.0")

@app.get("/saude")
def saude() -> dict[str, str]:
    return {"status": "ok"}
```

Três coisas acontecem aqui sem que você as escreva.

**A documentação interativa.** Acesse http://localhost:8000/docs e há uma
página completa, com cada endpoint listado e um botão para testá-lo. O
FastAPI a gera a partir do próprio código — o `title` e a `version` que
você passou ao `FastAPI(...)` aparecem lá.

**A conversão para JSON.** A função devolve um dicionário Python; o FastAPI
o transforma em JSON e ajusta os cabeçalhos HTTP.

**A anotação de tipo trabalha.** O `-> dict[str, str]` não é enfeite nem
comentário: o FastAPI lê essa anotação para montar a documentação e para
validar a resposta. Em Python, anotações de tipo normalmente são ignoradas
durante a execução; o FastAPI é construído justamente sobre a ideia de
levá-las a sério.

**Sobre o `/saude`.** Um endereço cuja única função é dizer "estou vivo"
chama-se *health check*, e é um dos hábitos mais úteis de operação. Quem
hospeda a aplicação o chama periodicamente; se parar de responder, o
sistema sabe que a aplicação morreu e pode reiniciá-la. A regra é que ele
seja barato — nada de consultar banco aqui, e a Parte 2 explica por quê.

## O experimento

```
$ docker compose up --build -d
 Image mii-api Built
 Container mii-api Started

$ curl -s http://localhost:8000/saude
{"status":"ok"}

$ docker compose ps
NAME      STATUS
mii-api   Up 12 seconds (healthy)
```

E nos logs, esta linha:

```
mii-api  | INFO:  127.0.0.1:40888 - "GET /saude HTTP/1.1" 200 OK
```

Essa chamada não foi sua. É o próprio Docker executando o health check, de
dentro do container — por isso o endereço de origem é `127.0.0.1`.

## Armadilhas desta parte

**Escutar em `127.0.0.1` dentro do container.** O servidor sobe, os logs
parecem ótimos, e nada responde de fora. Use sempre `--host 0.0.0.0` em
container.

**Copiar o código antes de instalar as dependências.** Funciona, e torna
cada build lento sem motivo. Ordem: dependências primeiro.

**Fim de linha do Windows.** O Git avisou que converteria LF em CRLF. Num
container Linux, um script que chegue com CR+LF falha com a mensagem
enigmática `bad interpreter: no such file or directory`. O arquivo
[`.gitattributes`](../.gitattributes) com `* text=auto eol=lf` resolve isso
de uma vez, obrigando o Git a gravar sempre LF.

**Levar o `--reload` para produção.** Gasta memória vigiando arquivos
imutáveis. Ele pertence ao Compose de desenvolvimento, não ao Dockerfile.

## Em resumo

- A imagem é a receita; o container é uma execução dela, e é descartável.
- A ordem das instruções no Dockerfile é uma decisão de performance, por
  causa do cache de camadas.
- `0.0.0.0` dentro do container, sempre.
- Bind mount serve para código em desenvolvimento.
- Rodar como usuário comum custa duas linhas.
- Versão fixada é o que torna o build reproduzível.
- Health check é o jeito de a aplicação dizer que está viva.

---

Próximo: [Parte 2 — O banco em container](02-o-banco-em-container.md)
