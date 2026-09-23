# Parte 3 — A fundação de engenharia

> O que esta parte entrega: testes, lint e verificação de tipos rodando
> dentro do mesmo container do desenvolvimento, uma esteira no GitHub
> Actions que executa exatamente esses comandos, e uma imagem de produção
> que não carrega nenhuma dessas ferramentas.

## O problema que existia

A Parte 2 terminou com dois containers no ar e uma afirmação nunca
verificada.

O capítulo ensinou que `/saude/pronto` devolve **503** quando o banco cai, e
que a mensagem de erro do driver não pode chegar ao cliente porque ela
contém a senha. As duas coisas estavam escritas no código e explicadas no
texto. Nenhuma das duas tinha sido vista acontecer — para ver, seria
preciso derrubar o PostgreSQL de propósito, chamar o endereço, ler a
resposta e subir o banco de volta. Uma vez. E de novo a cada alteração no
código, para sempre.

O que existia, na prática, era verificação manual: abrir o navegador, bater
em `/saude`, olhar a tela. Isso se sustenta enquanto há dois endereços e um
arquivo. E o próximo item do roteiro é **autenticação**.

Aqui está a razão de fundo desta parte, e ela vale mais do que qualquer
ferramenta que apareça abaixo. Um bug numa tela de cadastro é barulhento: o
campo não salva, alguém reclama, você conserta. Um bug em autenticação é
silencioso — **ele deixa alguém entrar**. Não há tela vermelha, não há
exceção no log, não há usuário reclamando. A aplicação segue respondendo
`200 OK` e parecendo saudável enquanto a porta está aberta. A única forma de
saber que a verificação de senha continua funcionando depois de cada
mudança é ter um computador conferindo isso por você, todas as vezes.

E havia mesmo um defeito dormindo no código das Partes 1 e 2 — pequeno, mas
real — que ninguém tinha visto porque ninguém tinha olhado. Ele aparece
adiante, junto com a ferramenta que o encontrou.

### Por que a esteira não ficou para o fim

O roteiro original deste projeto tinha "esteira de CI/CD e publicação" como
o **último** dos sete itens — depois do banco, da senha, da sessão e da tela
de login. Primeiro fazer o sistema funcionar, depois embrulhá-lo em
automação. É a ordem intuitiva, e é a ordem errada, por dois motivos.

O primeiro é que **código escrito sem teste nasce difícil de testar**. Quem
nunca precisou chamar a própria função de fora acaba escrevendo funções que
dependem de estado global, que leem configuração no meio do caminho, que
fazem três coisas ao mesmo tempo. Nada disso incomoda enquanto o único
jeito de executar o código é subindo a aplicação inteira. No dia em que
você tenta testar, descobre que precisa reescrever antes. Começando agora,
cada parte seguinte já nasce no formato certo, sem custo adicional nenhum.

O segundo é o que acontece quando a esteira chega por último. Ela encontra
uma base de código que nunca precisou obedecer a nenhuma regra, e a
primeira execução volta com centenas de apontamentos. A reação natural
diante de uma parede vermelha não é corrigir tudo: é afrouxar a régua até
ficar verde — e aí a esteira passa a existir sem servir para nada. Ligando
as ferramentas com sete arquivos de código, o custo de ficar em dia é
próximo de zero, e ele continua próximo de zero para sempre, porque cada
mudança nova já entra sob a régua.

"Deixar o pipeline para quando o sistema estiver pronto" é, aliás, o
anti-padrão exato que a prática de DevOps existe para combater. Fazer
diferente aqui não é zelo: é o assunto do projeto.

## Uma receita, duas imagens: o multi-stage build

As ferramentas desta parte — pytest, ruff, mypy — precisam estar dentro do
container, porque **nada é instalado no Windows**. Mas elas não podem ir
para o servidor.

O motivo não é só tamanho. Todo programa a mais dentro de uma imagem é uma
falha de segurança a mais que você herda, como já vimos na Parte 1. Pior:
ferramenta de teste costuma carregar poder de execução arbitrária, que é
exatamente o que um invasor procura depois de entrar. Uma imagem de
produção ideal contém a sua aplicação, as dependências dela, e mais nada.

Manter dois Dockerfiles resolveria — e imediatamente criaria o problema de
os dois divergirem. Você atualiza o Python em um e esquece do outro, e a
imagem que você testa deixa de ser a imagem que você publica.

O **multi-stage build** existe para isso. Um Dockerfile pode descrever
vários *estágios*, cada um começando de uma imagem base — inclusive de
outro estágio do mesmo arquivo:

```dockerfile
FROM python:3.13-slim AS base
# ... dependências de produção, o código, o usuário sem privilégio

FROM base AS dev
# ... pytest, ruff, mypy, os testes

FROM base AS producao
# nada: é a base, e só
```

Repare que `dev` e `producao` **partem do mesmo `base`**. Não há duplicação
possível: o que é comum é escrito uma vez, e as duas imagens compartilham
fisicamente as mesmas camadas no disco.

|                | `dev`                                  | `producao`                      |
| -------------- | -------------------------------------- | ------------------------------- |
| Contém         | a base **mais** pytest, ruff, mypy e os testes | só a aplicação e suas dependências |
| Usada onde     | na sua máquina e na esteira de CI      | no servidor                     |
| Tamanho real   | 407 MB                                 | 260 MB                          |
| Como se pede   | `--target dev`, de propósito           | é o que sai por padrão          |

### A ordem dos estágios é uma decisão de segurança

Essa última linha da tabela é a parte que mais vale guardar, e ela não é
óbvia.

Quando você roda `docker build` sem dizer qual estágio quer, **o Docker
constrói o último estágio do arquivo**. É o padrão, e ninguém decora
padrões.

Então imagine o `dev` escrito por último. Um `docker build` distraído — num
script de deploy, numa esteira mal configurada, num comando digitado às
pressas — produziria a imagem de produção com pytest, ruff e mypy dentro.
E, o que é pior, ela **funcionaria perfeitamente**: a aplicação subiria, os
endereços responderiam, nada acusaria erro. Você só descobriria numa
auditoria, ou nunca.

Com `producao` por último, o mesmo descuido leva ao resultado seguro. Quem
quer a imagem de desenvolvimento precisa pedi-la explicitamente, e o
compose faz isso:

```yaml
api:
  build:
    context: ./api
    target: dev
```

Esse é um princípio de projeto que vale muito além de Dockerfile:
**arranje as coisas de modo que o caminho preguiçoso seja o caminho
correto.** Configuração que depende de alguém lembrar de fazer a coisa
certa é configuração que vai falhar um dia.

### O detalhe do `USER root` no meio

Um trecho do estágio `dev` parece contradizer a Parte 1:

```dockerfile
FROM base AS dev
USER root
COPY requirements-dev.txt .
RUN pip install --no-cache-dir --root-user-action=ignore -r requirements-dev.txt
# ...
RUN chown -R mii:mii /app
USER mii
```

Instalar pacote exige escrever em diretório do sistema, e o `base` já tinha
trocado para o usuário `mii`. A saída é voltar a root **durante o build** e
sair logo em seguida.

Isso não fere o menor privilégio, e a distinção é importante: o que importa
é o usuário com que o **container roda**, não o usuário que construiu a
imagem. O `USER` que vale em execução é o último declarado — e ele é `mii`
nos dois estágios. O root aqui existe por três instruções e morre no fim do
build.

## Três ferramentas, três perguntas diferentes

É comum tratar "teste, lint e tipos" como um bloco só de burocracia. São
três perguntas distintas, e nenhuma responde a pergunta da outra.

|         | Pergunta que responde                         | Quando roda            | Exemplo do que pega                       |
| ------- | --------------------------------------------- | ---------------------- | ----------------------------------------- |
| `ruff`  | Isto está escrito de um jeito defensável?     | sem executar o código  | import inútil, `except` vazio, senha fixa no código |
| `mypy`  | As peças se encaixam?                          | sem executar o código  | passar `str` onde se espera `SecretStr`   |
| `pytest`| O comportamento é o esperado?                  | executando o código    | `/saude/pronto` devolve 503 com o banco fora |

O ruff e o mypy fazem **análise estática** — leem o código como texto, sem
rodá-lo. Isso os torna baratíssimos (o ruff é escrito em Rust e termina em
milissegundos) e é também o limite deles: nenhum dos dois sabe se a sua
regra de negócio está certa. Só o teste sabe.

Na direção contrária, o teste só descobre o que você lembrou de testar. O
lint e o tipo cobrem o que você não lembrou.

### O que o ruff escolheu vigiar

A configuração está em [`api/pyproject.toml`](../api/pyproject.toml), e a
linha que decide tudo é esta:

```toml
select = ["E", "W", "F", "I", "UP", "B", "SIM", "S", "RUF"]
```

Cada letra é uma família de regras. Duas merecem destaque.

**`F` (pyflakes) pega bug, não gosto.** Variável que não existe, import que
não é usado, `f-string` sem nenhum campo para interpolar. Não é questão de
estilo: é código que já está errado.

**`S` (bandit) é segurança.** Senha escrita no código, uso de algoritmo de
hash fraco, `subprocess` montado a partir de string. Num projeto cuja fase
seguinte é escrever autenticação à mão, essa família deixa de ser opcional.
Ela não substitui revisão humana — nenhum linter entende a sua lógica de
sessão —, mas elimina de graça a classe inteira dos erros catalogados.

A contrapartida da família `S` aparece nos testes, e é honesta:

```toml
[tool.ruff.lint.per-file-ignores]
"tests/*" = ["S101", "S105", "S106"]
```

A regra `S101` proíbe `assert`, e com razão: quando o Python roda otimizado
(`python -O`), instruções `assert` simplesmente desaparecem, de modo que uma
verificação de segurança escrita com `assert` pode não existir em produção.
Só que em teste o `assert` é a ferramenta, não um risco. `S105` e `S106`
acusam senha literal no código — e todo teste tem uma senha de mentira. A
exceção é dirigida a um diretório, não ao projeto inteiro: afrouxar regra é
aceitável, afrouxar regra em silêncio e em todo lugar não é.

### O mypy em modo estrito desde o primeiro dia

Python não verifica anotação de tipo sozinho. `def f(x: int)` aceita uma
string sem reclamar, e o erro estoura mais adiante, longe da causa. O mypy
lê as anotações e avisa antes de rodar.

A decisão foi ligar `strict = true` de saída, o que exige, entre outras
coisas, anotação em **toda** função. É severo, e a severidade é justamente o
argumento: tipar sete arquivos custa nada, e tipar setecentos depois custa
uma refatoração. Do mesmo modo que a esteira, a régua alta é barata
enquanto o projeto é pequeno.

E o mypy provou o seu valor logo na primeira execução — junto com uma
limitação que valia aprender. Ele apontou três erros na última linha do
`config.py`:

```
# dentro do container, com uma configuração igual à do projeto mas sem o plugin
$ mypy --config-file /tmp/sem-plugin.ini
app/config.py:77: error: Missing named argument "postgres_db" for "Configuracoes"  [call-arg]
app/config.py:77: error: Missing named argument "postgres_user" for "Configuracoes"  [call-arg]
app/config.py:77: error: Missing named argument "postgres_password" for "Configuracoes"  [call-arg]
tests/test_config.py:16: error: Argument "postgres_password" to "Configuracoes" has incompatible type "str"; expected "SecretStr"  [arg-type]
Found 4 errors in 2 files (checked 7 source files)
```

A linha 77 é `config = Configuracoes()` — a chamada sem argumento nenhum
que a Parte 2 explicou. Do ponto de vista do mypy, é uma classe com três
campos obrigatórios sendo construída vazia. Ele está certo sobre o que vê e
errado sobre o que acontece: `BaseSettings` preenche esses campos a partir
das variáveis de ambiente, e isso é comportamento da biblioteca, invisível
na assinatura.

A saída preguiçosa seria um `# type: ignore` na linha. A saída correta é
ensinar o mypy:

```toml
plugins = ["pydantic.mypy"]
```

O pydantic distribui um *plugin* que explica ao mypy como os seus modelos
são construídos. Com ele, os três erros somem porque o mypy passa a
entender o mecanismo — e não porque foram silenciados. A diferença é que o
`type: ignore` apagaria também os erros **legítimos** daquela linha, para
sempre, e ninguém revisita um `ignore` antigo.

O quarto erro da lista é a melhor parte da história. Ele estava num teste,
que passava `postgres_password="senha"` como `str` onde a anotação pede
`SecretStr`. Antes do plugin, aquela linha carregava um `type: ignore` para
calar o mypy. Depois do plugin, o `ignore` virou desnecessário: o plugin
sabe que o pydantic converte a string em `SecretStr` na construção. Um
`type: ignore` a menos no projeto — e cada um deles é um pedaço de código
que deixou de ser verificado.

> A moral vale para qualquer verificador: **silenciar um aviso e entender um
> aviso produzem a mesma cor de tela e resultados opostos.** Quando o
> silêncio for inevitável, que seja estreito e comentado.

### O defeito que estava dormindo

O ruff, na primeira execução, encontrou isto no `banco.py` escrito na Parte
2:

```
$ git show HEAD:api/app/banco.py | docker compose run --rm -T --no-deps api ruff check --stdin-filename app/banco.py -
SIM117 Use a single `with` statement with multiple contexts instead of nested `with` statements
  --> app/banco.py:27:5
   |
25 |       das formas mais comuns de derrubar um sistema em producao.
26 |       """
27 | /     with psycopg.connect(config.banco_url, connect_timeout=5) as conexao:
28 | |         with conexao.cursor() as cursor:
   | |________________________________________^
29 |               # O cursor e por onde o SQL vai e os resultados voltam.
30 |               cursor.execute("SELECT version()")
   |
help: Combine `with` statements

Found 1 error.
```

Dois `with` aninhados viraram um só, com os dois contextos entre
parênteses. Não era um bug — o código funcionava. É exatamente o tipo de
apontamento que parece implicância, e é por isso que ele é um bom exemplo:
o valor do lint não está no achado isolado, está em **nunca mais precisar
discutir esse tipo de coisa**. A ferramenta decide, todo mundo aceita, e a
revisão de código fica livre para olhar o que importa.

## O que só o computador consegue testar

Os testes estão em [`api/tests/`](../api/tests/), e três decisões ali valem
mais do que a contagem de sete.

### O TestClient não sobe servidor

A *fixture* do `conftest.py` entrega um cliente HTTP que chama a aplicação
**em memória**, no mesmo processo do teste:

```python
@pytest.fixture
def cliente() -> Iterator[TestClient]:
    with TestClient(app) as c:
        yield c
```

Não há porta aberta, não há rede, não há uvicorn. O teste inteiro roda em
centésimos de segundo e, mais importante, não depende de o ambiente estar
no ar.

Isso não é só conveniência. Teste que falha por motivo alheio ao código —
porque a porta estava ocupada, porque o container ainda não tinha subido —
é teste que as pessoas aprendem a ignorar. E uma suíte que se aprendeu a
ignorar é pior que nenhuma, porque dá a sensação de proteção sem a
proteção.

O `conftest.py` é um arquivo especial do pytest: o que estiver ali fica
disponível para todos os testes da pasta sem precisar importar. E fixture
se conecta **pelo nome do parâmetro** — qualquer função de teste que declare
um parâmetro chamado `cliente` recebe o objeto pronto. É mágico demais na
primeira vez que se vê, e é a convenção central do pytest.

### O monkeypatch: derrubar o banco sem derrubar o banco

Volte à afirmação não verificada que abriu este capítulo. Como conferir que
`/saude/pronto` devolve 503 com o banco fora do ar, sem derrubar o
PostgreSQL?

```python
def test_pronto_devolve_503_quando_o_banco_falha(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def falhar() -> str:
        raise RuntimeError("conexao recusada")

    monkeypatch.setattr("app.main.versao_do_banco", falhar)

    resposta = cliente.get("/saude/pronto")

    assert resposta.status_code == 503
```

O `monkeypatch` troca a função que fala com o banco por outra que só levanta
erro — **durante este teste e somente ele**. O pytest desfaz a troca sozinho
ao terminar, de modo que o teste seguinte encontra tudo no lugar.

Isso muda o que é testável. Cenários de falha são justamente os que ninguém
verifica na mão, porque provocá-los dá trabalho: banco fora, rede lenta,
disco cheio, resposta malformada de um serviço externo. E são os cenários em
que o sistema mais erra, porque são os menos exercitados. Substituir a peça
vizinha por uma que falha de propósito é como se escreve teste de
resiliência.

Repare também em qual erro está sendo verificado. A diferença entre 503 e
500 não é cosmética: o 503 diz "estou de pé, uma dependência minha caiu, não
me mande usuários e **não me reinicie**"; o 500 diz "eu quebrei", e faz o
orquestrador reiniciar uma aplicação que não tinha defeito algum. É a
distinção entre liveness e readiness da Parte 2, agora presa por um teste.

### O teste de segurança que simula o erro perigoso de verdade

Este é o mais importante dos sete:

```python
def test_erro_do_banco_nao_vaza_a_senha(cliente, monkeypatch) -> None:
    senha = config.postgres_password.get_secret_value()

    def falhar_vazando_a_senha() -> str:
        raise RuntimeError(f"falha ao conectar em {config.banco_url}")

    monkeypatch.setattr("app.main.versao_do_banco", falhar_vazando_a_senha)

    resposta = cliente.get("/saude/pronto")

    assert resposta.status_code == 503
    assert senha not in resposta.text
```

Ele não testa um erro qualquer: ele **reconstrói o erro perigoso**. A
mensagem do psycopg costuma conter a URL de conexão, e a URL contém a
senha. O teste levanta uma exceção com a URL real dentro — senha e tudo — e
exige que ela não apareça na resposta.

A qualidade de um teste de segurança está em ele falhar quando a proteção
for removida. Se alguém, meses adiante, "melhorar" o tratamento de erro para
devolver `str(erro)` em vez do tipo — o que parece uma gentileza com quem
está depurando —, este teste fica vermelho na hora e diz exatamente o que
foi quebrado. Sem ele, a credencial passaria a ser servida a quem
conseguisse derrubar o banco, e ninguém saberia.

### Marcadores: nem todo teste custa o mesmo

Um dos sete precisa do PostgreSQL de pé. Ele é declarado assim:

```python
@pytest.mark.banco
def test_pronto_responde_quando_o_banco_esta_de_pe(cliente): ...
```

e o marcador permite separar as duas populações: `pytest -m "not banco"`
roda só os que não dependem de infraestrutura. É a base da ideia de
**pirâmide de testes** — muitos testes rápidos que rodam a todo instante,
poucos testes caros que rodam com menos frequência.

O marcador precisa estar declarado no `pyproject.toml`, e há uma linha ali
que evita uma falha silenciosa clássica:

```toml
addopts = "-v --strict-markers"
```

Sem `--strict-markers`, escrever `@pytest.mark.banko` por engano não dá
erro: o pytest aceita o marcador desconhecido, e o comando
`pytest -m "not banco"` passa a **incluir** aquele teste — ou o
`pytest -m banco` passa a nunca executá-lo. Um teste que silenciosamente
deixa de rodar é a pior espécie de teste, porque continua contando como
proteção. Com `--strict-markers`, o erro de digitação vira erro na hora.

## A esteira, e por que ela roda o mesmo `docker compose`

O arquivo é [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), e a
decisão central dele está registrada no
[ADR 0004](adr/0004-ci-roda-o-mesmo-compose.md).

O arranjo comum em GitHub Actions monta o ambiente com as ferramentas do
próprio *runner*: `actions/setup-python` instala o interpretador, `pip
install` traz as dependências, e um bloco `services:` sobe um PostgreSQL ao
lado. Funciona, é mais rápido, e está em todo tutorial.

O defeito aparece com o tempo, não no primeiro dia: esse arranjo **descreve o
ambiente uma segunda vez**. A versão do Python passa a existir no
`Dockerfile` e no workflow. A versão do Postgres, no `docker-compose.yml` e
no `services:`. As duas descrições nascem idênticas e vão divergindo devagar,
conforme uma é atualizada e a outra é esquecida — até o dia em que passa na
sua máquina e quebra no CI, ou, bem pior, passa no CI e quebra em produção.

Aqui a esteira roda exatamente o que você roda:

```yaml
- run: docker compose build api
- run: docker compose run --rm api ruff check .
- run: docker compose run --rm api ruff format --check .
- run: docker compose run --rm api mypy
- run: docker compose run --rm api pytest
```

Uma descrição de ambiente só. Trocar o Python 3.13 por 3.14 no `Dockerfile`
atualiza a esteira junto, sem nada a lembrar. E quando o CI fica vermelho, a
investigação é trivial: você roda o mesmo comando na sua máquina e vê a
mesma falha.

O custo aceito está no ADR e é honesto: reconstruir a imagem a cada execução
é mais lento que restaurar um cache de `pip`. Se um dia o tempo incomodar, a
resposta é cache de camadas Docker — não abandonar o compose.

Repare ainda que o `docker compose run` respeita o `depends_on` com
`condition: service_healthy` da Parte 2. O PostgreSQL sobe sozinho no CI e a
esteira espera ele ficar pronto, pela mesma mecânica de sempre. Nada foi
escrito de novo para isso.

### O `.env.example` como contrato

O compose exige um `.env`, e o `.env` real não está no repositório — nem
deveria. O workflow fabrica um descartável:

```yaml
- run: |
    cp .env.example .env
    sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" .env
```

Duas coisas acontecem aqui. A senha do banco do CI é **sorteada a cada
execução** e existe por poucos minutos: não há segredo a guardar, porque não
há segredo. E o `.env.example`, que na Parte 2 parecia documentação
simpática, revela a sua função real — ele é o **contrato** de quais variáveis
existem. Se alguém acrescentar uma variável obrigatória ao `config.py` e
esquecer de declará-la no exemplo, a esteira quebra imediatamente, porque a
aplicação valida a configuração na subida. O hábito de "falhar cedo" da
Parte 2 passa a ser cobrado por um robô.

### Menor privilégio, agora na esteira

```yaml
permissions:
  contents: read
```

Por padrão, o GitHub daria a este fluxo um token com permissão de **escrita**
no repositório. Ele só precisa ler o código. Se algum passo for
comprometido — uma dependência maliciosa, uma ação de terceiro atualizada
com código hostil —, o estrago fica limitado ao que aquele token permite. É
o mesmo princípio das duas linhas de `useradd` da Parte 1, aplicado a um
lugar onde quase ninguém pensa nele.

E há um cuidado de custo, que num plano gratuito não é detalhe:

```yaml
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true
```

Empurrar dois commits seguidos cancela a execução anterior em vez de manter
as duas rodando. Economiza minutos e evita ficar olhando o resultado de um
commit que já foi substituído.

### A verificação que protege a premissa do multi-stage

Este é o passo mais interessante da esteira, e o que melhor resume o
espírito da parte:

```yaml
- name: A imagem de producao nao pode conter ferramenta de teste
  run: |
    docker build --target producao -t mii-api:producao ./api
    if docker run --rm mii-api:producao python -c "import pytest" 2>/dev/null; then
      echo "FALHOU: pytest esta dentro da imagem de producao."
      exit 1
    fi
    echo "OK: a imagem de producao nao tem pytest."
```

A esteira constrói o estágio de produção e **falha se `pytest` for
importável lá dentro**.

Pense no que isso muda. Antes, a separação entre `dev` e `producao` dependia
de alguém manter a ordem dos estágios e não mover uma linha por engano — e
já vimos que o estrago desse engano seria silencioso, porque a aplicação
continuaria funcionando. Agora a premissa deixou de depender de disciplina.
Se alguém a quebrar, a tela fica vermelha antes do merge.

Essa é a diferença entre uma regra que está escrita num documento e uma
regra que está **executada**. Documento é combinado; teste é garantia. Sempre
que você escrever num comentário "cuidado para não…", pergunte se dá para
transformar aquilo num passo que falha.

## ADR: guardar a razão junto da decisão

A última entrega da parte não é código: são quatro
[registros de decisão de arquitetura](adr/README.md) em `docs/adr/`.

Um ADR é um texto curto e seco: contexto, decisão, consequências aceitas e
obtidas, alternativas descartadas. Ele existe porque, meses depois de uma
decisão, **o custo dela continua visível e a razão some**. Alguém — muito
provavelmente você mesmo — esbarra na restrição, não lembra por que ela
existe, e a remove. Aí o motivo original reaparece, agora como defeito.

O ADR 0002 é o exemplo perfeito no Mii. Ele registra que o front React é
servido na mesma origem da API. Daqui a seis meses, hospedar o front na
Vercel e a API em outro lugar vai parecer uma simplificação óbvia e
gratuita. Não é: ela empurra a sessão do cookie `httpOnly` para um token em
`localStorage`, legível por qualquer script injetado. Sem o ADR, essa
consequência não está escrita em lugar nenhum — ela vive na cabeça de quem
decidiu, e cabeça esquece.

E aqui está a parte que quase nunca se escreve: **a alternativa descartada
vale tanto quanto a decisão**. Saber que "JWT em `localStorage`" já foi
avaliado e recusado, e por qual motivo, poupa a discussão inteira de
acontecer de novo — com você mesmo, num domingo à noite, achando que teve
uma ideia nova.

Duas regras fazem o formato funcionar. **ADR não se edita depois de
aceito**: se a decisão mudar, escreve-se um ADR novo que substitui o
anterior, e o antigo fica marcado como substituído. O histórico de decisões
mostra como se chegou até aqui, e isso é informação. E **só merece ADR o que
é caro de reverter** — escolha de banco, de arquitetura de rede, de
linguagem. O nome de uma variável, não.

### ADR e caderno não são a mesma coisa

|                | Este capítulo                           | O ADR                             |
| -------------- | --------------------------------------- | --------------------------------- |
| Serve para     | **ensinar**                             | **registrar**                     |
| Leitor         | você daqui a seis meses, reaprendendo   | você daqui a seis meses, decidindo |
| Tamanho        | longo, com analogia e experimento       | uma página, seco                  |
| Pergunta       | "como isso funciona e por quê?"         | "podemos mudar isto?"             |

O mesmo assunto aparece nos dois, em profundidades opostas. O Capítulo 1
gasta páginas explicando o que é uma camada e por que a ordem do Dockerfile
importa; o ADR 0001 diz apenas "decidimos rodar tudo em container, por estes
motivos, aceitando estes custos". Quem está aprendendo lê o capítulo. Quem
está prestes a mudar algo lê o ADR.

## O resultado

```
$ docker compose run --rm api pytest
 Container mii-db Running
 Container mii-db Waiting
 Container mii-db Healthy
============================= test session starts ==============================
platform linux -- Python 3.13.15, pytest-9.1.1, pluggy-1.6.0
rootdir: /app
configfile: pyproject.toml
testpaths: tests
plugins: cov-7.1.0, anyio-4.15.1
collecting ... collected 7 items

tests/test_config.py::test_url_do_banco_escapa_caracteres_especiais PASSED [ 14%]
tests/test_config.py::test_a_senha_nao_aparece_ao_imprimir_a_configuracao PASSED [ 28%]
tests/test_saude.py::test_saude_responde_que_esta_viva PASSED            [ 42%]
tests/test_saude.py::test_saude_informa_o_ambiente PASSED                [ 57%]
tests/test_saude.py::test_pronto_responde_quando_o_banco_esta_de_pe PASSED [ 71%]
tests/test_saude.py::test_pronto_devolve_503_quando_o_banco_falha PASSED [ 85%]
tests/test_saude.py::test_erro_do_banco_nao_vaza_a_senha PASSED          [100%]

========================= 7 passed, 1 warning in 0.12s =========================
```

Repare que o `docker compose run` subiu o `mii-db` e esperou o health check
antes de começar — é o `depends_on` da Parte 2 trabalhando de graça.

O marcador separando as duas populações:

```
$ docker compose run --rm --no-deps api pytest -m "not banco"
================== 6 passed, 1 deselected, 1 warning in 0.13s ==================
```

Um foi *deselected*, não pulado por falha. E, com `--no-deps`, o banco nem
chegou a ser exigido.

As outras duas ferramentas:

```
$ docker compose run --rm api ruff check .
All checks passed!

$ docker compose run --rm api ruff format --check .
7 files already formatted

$ docker compose run --rm api mypy
Success: no issues found in 7 source files
```

A diferença de tamanho entre as duas imagens, que é o argumento inteiro do
multi-stage em um número:

```
$ docker images mii-api
IMAGE              ID             DISK USAGE   CONTENT SIZE
mii-api:latest     96c8a97f616e        407MB         96.7MB
mii-api:producao   adb85b4bccf4        260MB         61.2MB
```

147 MB e um punhado de programas executáveis que não vão para o servidor. E
a verificação da esteira, rodada aqui na mão:

```
$ docker build --target producao -t mii-api:producao ./api
 naming to docker.io/library/mii-api:producao done

$ docker run --rm mii-api:producao python -c "import pytest"
  File "<string>", line 1, in <module>
    import pytest
ModuleNotFoundError: No module named 'pytest'
```

Esse `ModuleNotFoundError` é o resultado desejado. A esteira inverte o sinal:
se o import funcionasse, ela é que falharia.

## Os dois erros que apareceram no caminho

Vale registrar, porque o caminho até os sete testes verdes não foi reto — e
os dois tropeços ensinam mais que o resultado.

### 1. `No module named 'app'`

A primeira execução do pytest nem chegou a rodar teste:

```
$ docker compose run --rm api pytest -o pythonpath=
ImportError while loading conftest '/app/tests/conftest.py'.
tests/conftest.py:13: in <module>
    from app.main import app
E   ModuleNotFoundError: No module named 'app'
```

(Acima, a falha foi reproduzida de propósito, zerando a configuração que a
corrige.)

A causa: ao coletar os testes, o pytest acrescenta ao caminho de busca do
Python a **pasta dos testes**, mas não a pasta acima dela. De dentro de
`/app/tests`, o pacote `app` — que está em `/app/app` — não existe.

A correção é uma linha:

```toml
[tool.pytest.ini_options]
pythonpath = ["."]
```

Não é uma peculiaridade do Docker: acontece igual fora de container. É um
dos atritos clássicos de quem escreve o primeiro teste num projeto Python, e
a solução costuma ser encontrada por tentativa. Vale conhecer o mecanismo.

### 2. A correção que não chegou ao container

Aqui está o tropeço que realmente ensina. Com o `pythonpath` corrigido e o
arquivo salvo, o erro **continuou exatamente igual**.

O motivo é que o `pyproject.toml` tinha sido **copiado para dentro da
imagem** no build:

```dockerfile
COPY pyproject.toml .
```

A cópia dentro da imagem é um retrato tirado no momento do build. Editar o
arquivo no Windows depois disso não mexe nesse retrato — o container
continua lendo a versão antiga, e vai continuar lendo até alguém refazer a
imagem.

Dá para ver a divergência diretamente, comparando o mesmo arquivo pelos dois
caminhos:

```
$ docker run --rm mii-api:latest stat -c '%y' /app/pyproject.toml
2026-09-23 03:23:33.000000000 +0000          <- o retrato, congelado no build

$ docker compose run --rm --no-deps api stat -c '%y' /app/pyproject.toml
2026-09-23 03:26:32.216994900 +0000          <- o arquivo do disco, via volume
```

Três minutos de edição que a imagem nunca viu.

A solução foi montar também esse arquivo como volume, juntando-o ao código e
aos testes:

```yaml
volumes:
  - ./api/app:/app/app:ro
  - ./api/tests:/app/tests:ro
  - ./api/pyproject.toml:/app/pyproject.toml:ro
```

Note que ele continua sendo copiado no Dockerfile, e isso é proposital: na
esteira de CI **não há volume nenhum montado**, porque não há uma "máquina do
desenvolvedor" ali. O `COPY` serve ao CI e à imagem; o volume serve ao seu
dia a dia e sobrepõe a cópia enquanto você trabalha. Os dois precisam existir.

A lição geral é a regra de ouro para depurar container: **se o comportamento
não mudou depois da sua correção, pergunte primeiro se a correção chegou lá
dentro.** Arquivo copiado na imagem não acompanha edição no host. Arquivo
montado por volume acompanha. Confundir os dois custa uma tarde.

## Armadilhas desta parte

**Deixar `dev` como último estágio do Dockerfile.** Um `docker build` sem
`--target` passa a produzir a imagem de produção com pytest, ruff e mypy
dentro — e ela **funciona normalmente**, sem erro nenhum. É falha silenciosa
pura: só uma auditoria descobriria. Deixe `producao` por último e verifique
isso na esteira.

**Editar arquivo que foi copiado na imagem e esperar efeito imediato.** O
container segue lendo a cópia do build. Ou monte como volume, ou refaça a
imagem. O sintoma é cruel, porque parece que a sua correção não funcionou.

**Usar `# type: ignore` para calar o mypy.** Ele apaga também os erros
legítimos daquela linha, para sempre, e ninguém revisita um `ignore` antigo.
Quando existir plugin ou anotação que ensine o verificador, prefira ensinar.

**Marcador de teste escrito errado sem `--strict-markers`.** O pytest aceita
`@pytest.mark.banko` em silêncio, e o teste some dos dois lados do filtro —
sem nunca aparecer como falha. Teste que deixou de rodar continua contando
como proteção, e essa é a pior forma de falsa segurança.

**Usar `assert` para verificação de segurança em código de produção.** Com
`python -O` os `assert` desaparecem do binário e a verificação simplesmente
deixa de existir. É por isso que a regra `S101` existe, e por isso a exceção
a ela vale só para `tests/`.

**Descrever o ambiente uma segunda vez no workflow de CI.** As duas
descrições começam iguais e divergem devagar, sem que nada acuse. Um dia o
CI e a sua máquina estão rodando Pythons diferentes e ninguém sabe desde
quando.

**Deixar o `permissions` do workflow no padrão.** Ele vem com escrita no
repositório, e a esteira só precisa ler.

**Ligar lint e tipos só depois que o projeto cresceu.** A primeira execução
volta com centenas de apontamentos, e a reação humana diante de uma parede
vermelha é baixar a régua — ficando com a cerimônia da ferramenta e nenhum
benefício dela.

## Em resumo

- Um bug em autenticação não dá tela vermelha: ele deixa alguém entrar. Por
  isso a rede de proteção vem **antes** do login, não depois.
- Multi-stage build descreve várias imagens num arquivo só, sem duplicação,
  porque os estágios partem de uma base comum.
- O Docker constrói o **último** estágio por padrão. Deixe o de produção por
  último, para que o descuido leve ao resultado seguro.
- Lint, tipos e testes respondem a três perguntas diferentes, e nenhum
  substitui os outros.
- Ensinar o verificador (plugin, anotação) é melhor do que silenciá-lo; o
  `type: ignore` apaga os erros legítimos junto.
- `monkeypatch` permite testar o cenário de falha sem provocar a falha — e
  cenário de falha é justamente o que ninguém verifica na mão.
- A esteira roda os mesmos comandos do desenvolvimento, porque ambiente
  descrito duas vezes diverge devagar.
- Regra escrita em documento é combinado; regra executada num passo que
  falha é garantia.
- Arquivo copiado na imagem não acompanha edição no host; arquivo montado
  por volume acompanha.
- ADR guarda a razão junto da decisão — e a alternativa descartada vale
  tanto quanto a decisão tomada.

---

Anterior: [Parte 2 — O banco em container](02-o-banco-em-container.md)

Próximo: [Parte 4 — A tabela de usuários e as migrações](04-a-tabela-de-usuarios-e-as-migracoes.md)
