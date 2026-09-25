# Parte 4 — A tabela de usuários e as migrações

> O que esta parte entrega: o esquema do banco versionado em arquivos que
> aplicam do zero, uma tabela `usuario` desenhada contra ataques
> concretos, o hash de senha calibrado por medição, e um comando que cria
> a primeira conta sem deixar rastro no Git.

## O problema que existia

A Parte 2 colocou um PostgreSQL no ar. Ele subia saudável, a API o
alcançava, e **não havia uma única tabela dentro**.

O caminho natural para resolver isso é abrir o `psql` e digitar um
`CREATE TABLE`. Leva trinta segundos e funciona. Repare, porém, no que
essa solução deixa de fora.

Ela funciona **na sua máquina**. A esteira de CI sobe um banco vazio a
cada execução e não sabe nada sobre a tabela. O servidor de produção,
quando existir, vai subir outro banco vazio. E daqui a três meses, quando
a tabela precisar de uma coluna nova, o `ALTER TABLE` que você digitar
vai valer só para o banco em que você digitou — os outros ficam para trás,
e ninguém tem como saber quais ficaram.

O que acontece aí é que o esquema do banco passa a existir em dois
lugares que ninguém consegue comparar: dentro de cada banco, e na cabeça
de quem lembra o que digitou. Não há `git diff` que mostre a diferença,
não há revisão possível, não há como voltar atrás.

E há um agravante que é exclusivo do banco. As Partes 1 e 2 ensinaram que
container é **descartável**: deu problema, joga fora e sobe outro. O banco
é a única peça do sistema para a qual isso não vale. Os dados dele são
insubstituíveis, e é por isso que eles moram num volume nomeado e não
dentro do container. A consequência é dura e vale internalizar:

> **Erro em migração é a categoria de erro mais cara do projeto.** Um bug
> na aplicação se conserta com um deploy. Um erro de esquema descoberto
> depois que há dados reais se conserta com outra migração — escrita com
> cuidado, testada contra dados de verdade, aplicada em janela de
> manutenção, e sem garantia de que o dado já corrompido volte.

É por causa disso que esta parte começa por uma decisão que não é técnica.

## A auditoria veio antes do código, de propósito

Antes de escrever uma linha de autenticação, o agente de segurança do
repositório (`seguranca-appsec`) foi acionado para auditar **o que ainda
não existia**. Soa estranho — auditoria é o que se faz depois, para achar
defeito.

A inversão é deliberada, e a razão está no custo. Auditoria feita depois
produz uma lista de defeitos, e cada item dela custa uma correção com
risco. Auditoria feita antes produz um **roteiro**, e cada item dele custa
escrever a linha certa em vez da errada — o que custa a mesma coisa que
escrever a errada.

Num esquema de banco esse efeito é máximo. Decidir agora que a coluna
`papel` tem `DEFAULT 'consulta'` custa uma palavra. Descobrir
daqui a um ano que o padrão era `'administrador'` custa uma migração de
correção, uma varredura em busca de contas criadas por engano com poder
demais, e a dúvida — que não se resolve — sobre se alguma delas foi usada.

**A hora de projetar a tabela é a última hora barata.**

E a auditoria justificou-se antes mesmo de chegar ao login: ela encontrou
**três divergências nas partes já concluídas**, todas invisíveis enquanto
o sistema só tinha endpoints de saúde.

A porta da API estava publicada em todas as interfaces de rede da
máquina. O Capítulo 2 explica, com todas as letras, por que a porta do
banco leva o prefixo `127.0.0.1:` — e o mesmo raciocínio simplesmente não
tinha sido aplicado à API. Enquanto havia só `/saude`, não fazia
diferença. A partir do login, exporia a tela de entrada e o cookie de
sessão, em HTTP puro, a qualquer pessoa na mesma rede.

O docstring do `banco.py` prometia SQLAlchemy para a Parte 3, enquanto o
`CLAUDE.md` mantinha SQL à mão com psycopg. Duas fontes de verdade
discordando é exatamente como se produz código inconsistente: o próximo a
mexer ali acredita na que leu primeiro.

E o ADR 0003 tinha uma cláusula de revisão que o ADR 0005 acionou sem
endereçar. Nada quebrou por causa disso — mas uma decisão mantida sem
registro é indistinguível de uma decisão esquecida, e daqui a um ano
ninguém saberia qual das duas tinha acontecido.

As três foram corrigidas antes desta parte começar (commit
`Corrige o que a auditoria previa ao login apontou`, com o ADR 0006 para
a terceira). O ponto que fica não é o conteúdo dos três achados. É que
**nenhum deles teria aparecido sem alguém ter sido encarregado de
procurar**. Código que passa no lint, nos tipos e em toda a suíte de
testes continua podendo estar errado nas decisões que nenhuma ferramenta
verifica — e as três estavam.

## O que é uma migração

Uma migração é um arquivo que descreve **uma mudança** no esquema do
banco, numerado e versionado junto com o código.

O Alembic — a ferramenta usada aqui — guarda no próprio banco uma tabela
chamada `alembic_version`, com uma linha só: o identificador da última
migração aplicada. Quando você manda aplicar, ele lê essa linha, compara
com a corrente de arquivos que existe no repositório e executa **apenas o
que falta**, na ordem certa.

|                         | `CREATE TABLE` no psql | Migração versionada          |
| ----------------------- | ---------------------- | ---------------------------- |
| Onde o esquema existe   | só dentro do banco     | em arquivo, no Git           |
| Vai para o CI/produção? | por cópia manual       | pelo mesmo `git pull`        |
| Dá para revisar?        | não                    | sim, em pull request         |
| Dá para voltar atrás?   | de memória             | `alembic downgrade`          |
| Dois bancos divergem?   | e ninguém percebe      | a corrente não deixa         |

Cada arquivo declara dois identificadores que formam uma corrente:

```python
revision: str = "2b95d4bb597a"
down_revision: str | None = None      # None = esta é a primeira
```

O `down_revision` aponta para a migração anterior. É isso — e não a data
no nome do arquivo — que garante que elas rodem sempre na mesma ordem, em
qualquer banco. A data no nome existe só para que a listagem da pasta
apareça em ordem cronológica.

### O Alembic sem ORM, e por que isso não é contradição

O uso comum do Alembic é acoplado a um ORM: você declara as tabelas como
classes Python, e o comando `alembic revision --autogenerate` compara
essas classes com o banco e escreve a migração sozinho.

Este projeto decidiu não usar ORM — o SQL é escrito à mão, com psycopg. A
consequência disso está no `migracoes/env.py`, e ela é uma ausência:
nenhum modelo declarado, nenhum `target_metadata`, e portanto nenhum
`--autogenerate` possível. O docstring do arquivo diz isso com todas as
letras, para que ninguém tente "consertar" a ausência depois.

Ou seja: o Alembic entra aqui como **controle de versão do esquema**, não
como gerador de esquema. Ele guarda quais migrações rodaram e em que
ordem; o conteúdo de cada uma é SQL que alguém escreveu e revisou.

Isso custa digitar o `CREATE TABLE` à mão, e paga com duas coisas. A
primeira é que o SQL que roda é exatamente o SQL que está escrito no
arquivo — sem uma camada traduzindo, e portanto sem surpresa sobre o que
o banco recebeu. A segunda aparece quando se lê a migração desta parte:
ela tem **mais comentário do que SQL**, e cada comentário é uma decisão de
segurança. Migração gerada automaticamente não tem onde guardar isso.

## As decisões de empacotamento

### O Alembic num estágio próprio do Dockerfile

O Alembic parece leve, e não é. Ele depende do SQLAlchemy, e o número
está aí para ser olhado:

```
$ docker run --rm mii-api:migracao sh -c "cd /usr/local/lib/python3.13/site-packages && du -sh sqlalchemy alembic mako greenlet"
23M     sqlalchemy
2.7M    alembic
784K    mako
2.5M    greenlet
```

Vinte e três megabytes de um ORM que este projeto decidiu não usar,
arrastados por uma ferramenta que a aplicação **nunca chama enquanto está
no ar**.

Por isso o Dockerfile ganhou um quarto estágio, ao lado dos três da Parte
3:

```dockerfile
FROM base AS migracao
USER root
COPY requirements-migracao.txt .
RUN pip install --no-cache-dir --root-user-action=ignore -r requirements-migracao.txt
COPY alembic.ini .
COPY migracoes ./migracoes
RUN chown -R mii:mii /app
USER mii
```

É o mesmo raciocínio que separou `dev` de `producao` naquela parte, agora
aplicado a uma terceira população de ferramentas. E o resultado é
mensurável:

```
$ docker images mii-api
IMAGE              ID             DISK USAGE   CONTENT SIZE   EXTRA
mii-api:latest     6d6887b12f97        410MB         97.3MB   U
mii-api:migracao   d3cbd622564b        301MB           70MB
mii-api:producao   9cd54f10142a        262MB         61.8MB
```

Trinta e nove megabytes que a imagem de produção não carrega — cerca de
15% do tamanho dela. Mas o argumento de fundo não é disco barato: é o
mesmo da Parte 1. **Todo programa a mais dentro da imagem é uma falha de
segurança a mais que você herda**, e uma biblioteca capaz de montar e
executar SQL arbitrário é exatamente o tipo de ferramenta que um invasor
agradece encontrar.

Repare ainda que o estágio `migracao` fica **antes** de `producao` no
arquivo. Isso não é estética: o Docker constrói o último estágio quando
nenhum alvo é informado, e a Parte 3 fez disso uma decisão de segurança.
Acrescentar um estágio no fim do arquivo teria desfeito aquela proteção
em silêncio.

O hábito que fica: **ferramenta de manutenção não precisa viajar junto com
o que está em produção.** Ele vai reaparecer no backup, na Fase 4.

### O job que não é um serviço

No `docker-compose.yml`, o bloco `migracao` tem uma linha que os outros
não têm:

```yaml
migracao:
  build:
    context: ./api
    target: migracao
  profiles: ["ferramentas"]
  command: alembic upgrade head
```

Migração não é um serviço. Serviço fica de pé esperando pedidos;
migração roda, aplica o que falta e **morre**. Sem o `profiles`, o
`docker compose up` tentaria manter esse container no ar, e ele apareceria
para sempre como "saiu com código 0" no meio dos serviços saudáveis.

Com o `profiles`, o bloco fica fora do `up` e só é invocado quando
chamado pelo nome. O experimento mais adiante mostra o `up` subindo dois
containers e ignorando o terceiro.

Essa distinção entre **serviço** e **job** (ou *task*) é a mesma que
aparece no Kubernetes — lá são objetos diferentes, `Deployment` e `Job`,
justamente porque a resposta a "o processo terminou" é oposta nos dois
casos: num serviço é falha, num job é sucesso.

### A pasta de migrações é o único volume gravável do projeto

```yaml
volumes:
  - ./api/app:/app/app:ro
  - ./api/migracoes:/app/migracoes        # sem :ro
  - ./api/alembic.ini:/app/alembic.ini:ro
```

Desde a Parte 1, todo volume deste projeto é montado como somente-leitura
— o container executa o código, não o altera. Esta é a exceção, e a
exceção tem motivo: `alembic revision` **gera um arquivo novo** ali dentro.
A pasta de migrações não é código que a ferramenta apenas executa; é a
área de trabalho dela.

O código da aplicação continua `:ro` no mesmo serviço, e a distinção é
exatamente o menor privilégio bem aplicado: o job de migração precisa
*ler* o `config.py` para saber o endereço do banco, e não tem nenhum
motivo para escrever nele.

### A URL de conexão não mora no `alembic.ini`

O arquivo de configuração do Alembic, num tutorial qualquer, tem esta
linha:

```ini
sqlalchemy.url = postgresql://usuario:senha@localhost/banco
```

Aqui ela não existe. A URL carrega a senha do banco, e o `alembic.ini` é
versionado — seria o mesmo erro do `.env` commitado, com as mesmas
consequências permanentes no histórico.

Quem fornece a URL é o `env.py`, em tempo de execução, a partir das
mesmas variáveis de ambiente que a aplicação usa:

```python
url = config_mii.banco_url.replace("postgresql://", "postgresql+psycopg://", 1)
config.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
```

As duas transformações dessa linha têm história.

A primeira — o sufixo `+psycopg` — custou a primeira execução do Alembic,
e está na seção de armadilhas.

A segunda — dobrar os `%` — é preventiva, e é primo direto do
`quote_plus` que a Parte 2 explicou. O Alembic passa a URL por um
interpolador de configuração, que trata `%` como caractere especial. E a
URL deste projeto tem boa chance de conter `%`: o `quote_plus` do
`config.py` escapa caracteres especiais da senha justamente produzindo
sequências como `%40`. Uma senha com `@` viraria, portanto, uma URL com
`%`, e o Alembic quebraria com um erro de interpolação que não menciona
senha em lugar nenhum.

Esse `%` reaparece no `CHECK` da tabela, aliás. A restrição usa
`starts_with(senha_hash, '$argon2id$')` e não `LIKE '$argon2id$%'`
exatamente porque um `%` a mais no caminho entre o arquivo de migração e
o banco é um problema que ninguém quer depurar duas vezes.

## A tabela `usuario`, coluna por coluna

A migração inteira está em
[`api/migracoes/versions/`](../api/migracoes/versions/20260923_0418_criar_tabela_usuario.py),
e cada decisão
está comentada no próprio SQL. Vale percorrer as que ensinam alguma coisa.

### A chave é sequencial, e isso é uma decisão

```sql
id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY
```

A alternativa óbvia seria UUID, e o argumento a favor dele costuma ser
"assim ninguém adivinha o id de outro usuário". Esse argumento merece ser
desmontado, porque ele é uma das confusões mais caras que existem em
segurança de aplicação:

> **Identificador imprevisível não é controle de acesso.**

Se o seu sistema entrega o usuário 42 para quem pedir o usuário 42, o
problema não é o 42 ser fácil de adivinhar — é não haver verificação de
permissão. Trocar por um UUID apenas torna o ataque mais trabalhoso, e faz
algo pior: dá a sensação de que a proteção existe, e quem se sente
protegido não escreve a verificação. É a categoria de falha que a OWASP
chama de *Broken Access Control*, e ela é a número um da lista.

Aqui o id é sequencial porque o que ele revela — quantos usuários existem,
em que ordem foram criados — não tem valor para ninguém, e não há endpoint
público que receba id de usuário.

Há um lugar, porém, em que a imprevisibilidade é inegociável, e a
distinção é o que vale guardar:

|                    | `usuario.id`            | Token de sessão             |
| ------------------ | ----------------------- | --------------------------- |
| O que é            | **dado**                | **credencial**              |
| Quem o vê          | o sistema               | vai no cookie do navegador  |
| Quem o apresenta prova o quê? | nada         | que é aquela pessoa         |
| Precisa ser sorteado? | não                  | **sim**, com fonte criptográfica |

Um id de linha identifica; um id de sessão **autoriza**. Adivinhar o
primeiro não dá acesso a nada; adivinhar o segundo é entrar na conta. Essa
segunda metade é assunto da Parte 6.

### O e-mail e o lugar onde a normalização acontece

```sql
email text NOT NULL UNIQUE
```

`Maria@exemplo.com` e `maria@exemplo.com` são a mesma pessoa e bytes
diferentes. Sem tratamento, o `UNIQUE` não impede as duas linhas de
existirem, e quem digitar com a capitalização "errada" no login
simplesmente não entra — sem entender por quê, porque a mensagem de erro
do login é genérica de propósito e não explica nada.

A solução tem dois caminhos possíveis, e a escolha entre eles é de
desempenho:

```sql
-- o caminho que parece mais simples
SELECT ... FROM usuario WHERE lower(email) = lower(%s);
```

Esse `lower(email)` **ignora o índice** criado pelo `UNIQUE`. O banco não
tem como usar um índice sobre `email` para responder uma pergunta sobre
`lower(email)`, então faz varredura da tabela inteira — justamente no
endpoint que é alvo de força bruta, onde as consultas chegam aos milhares.

Por isso a normalização acontece **na aplicação, antes da consulta**, e o
banco guarda sempre a forma já normalizada. É uma linha em
`criar_usuario.py`:

```python
def normalizar_email(email: str) -> str:
    return email.strip().lower()
```

### `text` e não `varchar(n)` — e a armadilha dos 97 caracteres

No PostgreSQL, `text` e `varchar(n)` têm o mesmo desempenho e o mesmo
armazenamento. O limite não compra nada. E, na coluna do hash, ele pode
custar caro.

Um hash Argon2 tem hoje 97 caracteres. É tentador medir a coluna por esse
número, e o motivo de não fazer isso é que **os parâmetros viajam dentro
do hash**:

```
$argon2id$v=19$m=19456,t=8,p=1$Ylke5HcnX70ZWXc1ZCskQg$ZaIC+CeaRmdKoq0jt...
               ^^^^^^^^^^^^^^^
               este pedaço muda de tamanho quando o custo muda
```

No dia em que o custo de memória subir de `m=19456` para `m=131072`, a
string ganha um caractere. Um `varchar(97)` — o tamanho exato de hoje —
passa a estourar; e estoura no pior lugar possível: no meio de um *rehash*
silencioso, durante o login de alguém, num caminho de código que quase
nunca é exercitado.

Não é que a conta seja difícil de fazer. É que ela precisa ser refeita
toda vez que os parâmetros mudarem, e ninguém vai lembrar disso daqui a
três anos. Um limite que não compra nada e que precisa de manutenção é
pior que nenhum limite.

### O `DEFAULT` do papel é o de menor privilégio

```sql
papel text NOT NULL DEFAULT 'consulta'
    CHECK (papel IN ('administrador', 'consulta')),
```

Duas decisões nessa linha.

A primeira é `CHECK` em vez de `ENUM`. Os dois restringem os valores
aceitos; a diferença aparece na manutenção. Acrescentar um papel com
`CHECK` é um `ALTER TABLE` trivial numa migração; com `ENUM` é um
`ALTER TYPE`, que tem regras próprias e menos flexibilidade. Como o ADR
0005 declarou que o sistema nasce preparado para papéis, a chance de mexer
nessa lista não é pequena.

A segunda é qual valor vira padrão, e ela é a que ensina. O padrão é
`'consulta'` — o papel que **menos** pode fazer.

Pense no que aconteceria com o padrão invertido. Um script futuro, uma
importação, um `INSERT` distraído que esquecesse de informar o campo
criaria, em silêncio, um administrador. Ninguém veria: não há erro, não
há log, a linha entra perfeitamente válida.

Isso tem nome: **falhar fechado**. Quando a informação falta, o sistema
concede o mínimo, não o máximo. É o mesmo princípio de um cofre que tranca
quando falta energia em vez de abrir, e vale para muito mais que uma
coluna de banco — vale para regra de firewall, para permissão de arquivo,
para verificação de token que não conseguiu decidir.

O experimento mais adiante mostra esse `DEFAULT` funcionando: um `INSERT`
sem o campo cria uma conta `consulta`.

### `ativo`, e a resposta que não pode denunciar nada

```sql
ativo boolean NOT NULL DEFAULT true
```

Revogar acesso sem apagar histórico. O login precisa consultar este campo
— conta desativada que continua entrando não está desativada.

Mas há uma exigência colada nele, e ela é fácil de violar com a melhor das
intenções: a resposta para conta inativa tem de ser **idêntica** à de
senha errada. "Sua conta foi desativada" é uma mensagem gentil que
confirma ao atacante que aquele e-mail existe no sistema — e a lista de
e-mails válidos é metade do trabalho dele. Esse assunto (a *enumeração de
usuários*) volta com força na parte seguinte, quando o endpoint de login
existir.

### `senha_alterada_em`, a coluna que quase todo projeto esquece

```sql
senha_alterada_em timestamptz NOT NULL DEFAULT now()
```

Esta é a coluna mais fácil de não escrever, porque hoje ela não serve para
nada. Ela existe por causa de um cenário concreto:

A senha de alguém vaza. A pessoa percebe e troca a senha. E a sessão que o
atacante já tinha aberto **continua viva** — porque trocar senha não toca
em cookie nenhum. Ele segue dentro do sistema depois da correção, e a
vítima acredita ter resolvido o problema.

Com esta coluna, a validação de sessão compara
`sessao.criada_em > usuario.senha_alterada_em` e derruba tudo que é
anterior à troca. Sem ela, essa comparação é impossível — e acrescentá-la
depois exige uma migração numa tabela com dados, com a complicação extra
de que as linhas existentes não têm data real para preencher.

**Barata agora, cara depois.** É a forma mais concreta do argumento que
abriu este capítulo.

### O `CHECK` do hash: a última linha de defesa

```sql
CONSTRAINT senha_hash_e_argon2id
    CHECK (starts_with(senha_hash, '$argon2id$'))
```

A aplicação já garante que só entra hash Argon2 nessa coluna — a função
`gerar_hash` é o único caminho. Então por que duplicar a regra no banco?

Porque "a aplicação já garante" é uma afirmação sobre o código de hoje. O
banco vai receber, ao longo da vida do sistema, comandos de um script de
importação, de uma correção manual num incidente, de uma rotina de
migração de dados, de um `psql` aberto às três da manhã. Nenhum deles
passa pela `gerar_hash`.

Essa restrição é o que se chama de **defesa em profundidade**: a mesma
regra verificada em mais de uma camada, de modo que o erro de uma não seja
suficiente para causar o dano. Ela não substitui a validação da aplicação
— ela cobre o dia em que a aplicação for contornada.

E há o detalhe de implementação já mencionado: `starts_with` e não
`LIKE '$argon2id$%'`, para não pôr mais um `%` num caminho que já tem
interpolador demais.

## O hash de senha, calibrado por medição

O hash entrou nesta parte, e não na seguinte, por um motivo concreto: a
coluna `senha_hash` precisa de uma forma, e a forma depende do algoritmo
e dos parâmetros escolhidos. Decidir a tabela sem decidir o hash seria
decidir metade. O que fica para a parte seguinte é o **uso** disso — o
endpoint de login, a resposta genérica, o limite de tentativas.

O algoritmo não foi escrito à mão — o ADR 0003 é explícito sobre isso, e
o ADR 0006 reafirmou. Escrever Argon2 à mão seria inventar criptografia,
que é o oposto do que aquele ADR pede. O que é nosso, em
[`api/app/seguranca.py`](../api/app/seguranca.py), é a mecânica em volta:
os parâmetros, a política, a normalização e o caminho de reforço.

### Por que hash lento, e por que lentidão não basta

Um hash comum — SHA-256, por exemplo — é rápido de propósito, porque foi
feito para verificar integridade de arquivos. Aplicado a senha, essa
velocidade trabalha para o atacante: quem rouba o banco testa bilhões de
candidatas por segundo, offline, sem limite de tentativas e sem ninguém
vendo.

Daí a ideia de um algoritmo **lento de propósito**, com custo ajustável.
Se cada tentativa custa 0,3 segundo, o mesmo ataque que levava horas passa
a levar séculos.

Só que lentidão pura tem um defeito: o atacante a **compra**. Uma GPU tem
milhares de núcleos pequenos, e um algoritmo que só gasta tempo de CPU
roda nela dezenas de milhares de vezes em paralelo. A conta que você fez
com a sua máquina não vale contra a máquina dele.

É aí que entra a escolha do Argon2, e a propriedade que importa nele não é
o tempo:

|                        | Custo de **tempo** (`time_cost`)  | Custo de **memória** (`memory_cost`) |
| ---------------------- | --------------------------------- | ------------------------------------ |
| O que encarece         | o número de passagens             | a RAM exigida por tentativa          |
| O atacante contorna com | mais núcleos                     | não contorna: a RAM da GPU é finita  |
| Custa ao nosso servidor | CPU durante o hash               | **RAM por login em voo**             |
| Risco de subir demais  | login lento                       | **derrubar o próprio serviço**       |

Cada tentativa precisa dos seus próprios 19 MiB. Uma GPU de 24 GB, que
rodaria dezenas de milhares de threads, fica limitada a cerca de mil e
duzentas tentativas simultâneas. É o custo de memória que anula a
vantagem do hardware especializado — e é por isso que o Argon2 venceu a
*Password Hashing Competition*, em 2015, e virou a recomendação da RFC
9106.

### A faca de dois gumes

E aqui está a parte que quase nenhum tutorial menciona: **essa mesma
memória é um vetor de ataque contra nós.**

Cada login em voo aloca o `memory_cost` no nosso servidor. O padrão da
biblioteca é 64 MiB. Num container gratuito de 512 MB — que é exatamente
o alvo deste projeto, dada a restrição de só usar plano gratuito —, oito
requisições simultâneas de login consomem a máquina inteira e o processo
morre.

Repare no que isso significa: **o atacante derruba o serviço sem acertar
senha nenhuma.** Ele nem precisa de conta válida; oito conexões e um
`POST` malformado bastam. A proteção contra quebra de senha virou uma
negação de serviço.

A saída foi escolher 19 MiB — o mínimo recomendado pela RFC 9106 para o
perfil de segunda opção — e comprar a segurança que falta no eixo do
tempo, que não consome RAM:

```python
MEMORIA_KIB = 19456   # 19 MiB
CUSTO_TEMPO = 8       # medido, não copiado
PARALELISMO = 1       # a máquina gratuita tem um ou dois núcleos
```

Com 19 MiB, a mesma pressão exige três vezes mais conexões simultâneas —
e o limite de tentativas, que entra junto com o endpoint de login, fecha o
resto. **Subir o tempo é sempre preferível a subir a memória quando é
preciso encarecer o hash**, porque o tempo não piora o risco de derrubar o
próprio serviço.

### A calibração foi medida, não copiada

O valor `time_cost = 8` não veio de um blog. Ele veio disto:

```
$ docker compose run --rm --no-deps api python -     # o script de medição, por stdin
nucleos disponiveis no container: 4

memory_cost fixo em 19456 KiB (19 MiB), parallelism=1

  t   tempo medio
  --  -----------
   2        31 ms
   4        56 ms
   8       110 ms
  12       182 ms
  16       228 ms
  20       285 ms
```

O alvo é a faixa de **0,3 a 1 segundo** no login real. Nesta máquina de
desenvolvimento, com quatro núcleos, `t=8` custa 110 ms; a máquina
gratuita de produção é bem mais lenta, o que deve colocar o tempo real na
faixa de 400 a 700 ms.

Duas coisas a aprender aqui.

**Parâmetro de hash se mede na máquina onde ele vai rodar.** Copiar o
número de um artigo é copiar a máquina de outra pessoa. Um valor
calibrado num laptop moderno pode custar três vezes mais num container
gratuito — e a diferença aparece como login de dois segundos, ou como fila
de requisições num pico.

**E a medição varia entre execuções.** O comentário do código registra
"cerca de 140 ms" para `t=8`; a execução acima deu 110 ms, na mesma
máquina, com carga diferente. Isso não invalida nada — significa apenas
que a calibração serve para escolher a ordem de grandeza, não para cravar
um número. Quem precisa de precisão mede várias vezes, com a máquina
ociosa.

### O `check_needs_rehash` é o que torna a decisão reversível

Esta é a parte que transforma a calibração de uma decisão permanente numa
decisão barata.

Os parâmetros bons de hoje serão fracos daqui a alguns anos. O problema é
que **o único instante em que o sistema tem a senha em claro para gerar um
hash novo é durante um login bem-sucedido** — fora dali, ele só tem o
hash, e hash não se desfaz.

A solução está numa propriedade do formato:

```
$argon2id$v=19$m=19456,t=8,p=1$<salt>$<hash>
```

Os parâmetros viajam **dentro** do hash. Um hash gerado com `t=2` continua
verificável para sempre, porque o `t=2` está escrito nele mesmo. Isso
permite o arranjo:

```python
def precisa_de_rehash(hash_guardado: str) -> bool:
    return _hasher.check_needs_rehash(hash_guardado)
```

Alterar `CUSTO_TEMPO` de 8 para 12 passa a ser uma mudança de um número.
Ninguém é obrigado a trocar de senha; cada pessoa é migrada em silêncio no
próximo login, que paga um hash a mais — uma vez, por pessoa, por mudança
de parâmetro.

Sem esse caminho, encarecer o custo exigiria forçar todo mundo a redefinir
a senha: justamente o tipo de operação que ninguém faz com o sistema em
uso, e que por isso nunca é feita. A calibração ficaria congelada no valor
escolhido hoje, para sempre.

### O salt está embutido, e é por isso que não há coluna `salt`

Sem salt, duas pessoas com a mesma senha teriam exatamente o mesmo hash —
e quem roubasse o banco veria de imediato quem repetiu senha. Pior: uma
tabela pré-computada (*rainbow table*) quebraria todas de uma vez, porque
o trabalho de calcular o hash de "123456" seria feito uma única vez para o
mundo inteiro.

O salt é um valor aleatório, diferente por senha, misturado antes do hash.
Ele torna cada linha um problema separado.

Ele **não é segredo** — precisa estar disponível na hora de verificar, e
por isso viaja dentro do próprio hash, no penúltimo campo daquela string.
É por isso que não existe coluna `salt` na tabela: guardá-lo à parte só
faria sentido se estivéssemos sorteando o salt à mão, o que seria
reimplementar pior o que a biblioteca já faz com 16 bytes de fonte
criptográfica.

### A política de senha, e o que deliberadamente não está nela

```python
TAMANHO_MINIMO = 12
TAMANHO_MAXIMO = 128
```

O mínimo de 12 existe porque abaixo disso o espaço de busca fica pequeno o
bastante para que o Argon2 apenas atrase o inevitável. O hash lento compra
tempo; ele não salva uma senha de seis caracteres.

O **máximo** é menos óbvio e é obrigatório. Sem limite, o corpo da
requisição de login é ilimitado: a API lê e processa megabytes por
tentativa, e o Argon2 os processa lentamente, de propósito. Uma dúzia de
requisições derruba o serviço — de novo, sem o atacante precisar acertar
senha nenhuma. Este é um caso em que a proteção vira o buraco, se não for
limitada.

E repare no que **não** está ali: nenhuma regra de composição e nenhuma
expiração forçada.

Exigir maiúscula, número e símbolo produz `Senha@2026` — previsível,
curta, e exatamente o que os dicionários de ataque tentam primeiro.
Comprimento vence composição, e isso não é preferência: é a recomendação
atual do NIST (SP 800-63B), que reverteu o conselho anterior depois de
medir o que as pessoas de fato digitam. Troca periódica obrigatória,
pelo mesmo motivo, produz `Senha1`, `Senha2`, `Senha3`.

A regra aceita espaço e qualquer caractere imprimível de propósito:
frase-senha é a melhor defesa que existe, e boa parte dos sistemas a
proíbe por acidente, ao "limpar" a entrada.

### A normalização Unicode, ou como ficar trancado para fora sem erro

`ç` pode ser escrito de duas maneiras: um único ponto de código, ou um `c`
seguido de uma cedilha combinante. São idênticos na tela e produzem bytes
diferentes — portanto hashes diferentes.

O resultado, sem tratamento: alguém define a senha num teclado, num
sistema operacional ou num navegador, e não consegue entrar de outro. Sem
mensagem de erro que faça sentido, porque do ponto de vista do sistema a
senha está simplesmente errada.

```python
def normalizar(senha: str) -> str:
    return unicodedata.normalize("NFKC", senha)
```

O detalhe que faz isso funcionar é que a normalização precisa ser aplicada
**na definição e na verificação, sempre igual**. Aplicar num lugar só é
pior que não aplicar em nenhum, porque quebra as senhas já gravadas.

## Por que a conta não nasce na migração

O caminho natural para criar o primeiro administrador é um `INSERT` dentro
da migração, com o hash pronto. Ele é errado, e o motivo é definitivo:

**a migração é versionada.** O hash entraria no histórico do Git para
sempre. E hash roubado é hash que o atacante quebra offline — sem pressa,
sem limite de tentativas, sem nenhum registro do lado de cá. Todo o
trabalho de calibrar o Argon2 compra tempo contra esse ataque; não compra
imunidade.

Pior ainda é a variante em que alguém deixa uma senha padrão conhecida
"só para desenvolver". Aí não há nem o que quebrar, e ela sobrevive até
produção com uma frequência que assusta.

Vale aqui exatamente a regra que o `.env.example` já estabeleceu na Parte
2: **segredo commitado é segredo vazado, e apagar depois não resolve**,
porque ele continua no histórico. O repositório ser privado reduz a
exposição; não a elimina.

O caminho certo é o de
[`api/app/criar_usuario.py`](../api/app/criar_usuario.py): a migração cria
**apenas o esquema**, e a conta nasce de um comando rodado à mão, que lê a
senha de quem está na frente do teclado e grava só o hash. O comando é
versionado; o valor que ele consome, não.

Duas decisões dentro dele merecem nota.

**A senha é lida com `getpass`**, que não ecoa o que é digitado. Não por
pudor: senha na tela acaba em captura de tela, em gravação de reunião e na
memória de quem está atrás de você.

**A senha não é aceita por variável de ambiente.** Seria mais cômodo para
automação, e deixaria a senha no histórico do shell e visível em
`docker inspect`. Como este comando roda uma vez na vida do sistema, a
comodidade não paga o risco.

E o `INSERT` usa consulta parametrizada:

```python
cursor.execute(
    "INSERT INTO usuario (email, nome, senha_hash, papel) VALUES (%s, %s, %s, %s) RETURNING id",
    (email, nome, hash_da_senha, papel),
)
```

Aqueles `%s` **não são formatação de string do Python**. O valor viaja
separado do comando, e o banco nunca o interpreta como SQL. Qualquer
variante com f-string reabriria a porta para injeção — inclusive aqui, num
comando interno que só o dono roda, porque o que protege quando a atenção
falha é o hábito, não a exceção bem justificada.

## A esteira ganhou um passo

```yaml
- name: Migracoes aplicam num banco vazio
  run: docker compose run --rm migracao
```

Ele roda antes dos testes e tem valor próprio: prova que a corrente de
migrações aplica **do zero**, num banco limpo, a cada push.

O defeito que isso previne é específico e comum. Você escreve uma migração
que depende, sem perceber, de algo que já existe no seu banco local — uma
tabela criada à mão meses atrás, uma coluna de uma migração que você
editou depois de aplicar. Na sua máquina passa. Num banco novo, quebra. E
você só descobre no dia do deploy, que é o pior dia possível para
descobrir.

É a mesma ideia da Parte 3, aplicada ao esquema: **regra escrita em
documento é combinado; regra executada num passo que falha é garantia.**

## Os experimentos

### O padrão da biblioteca contra o nosso

```
$ docker compose run --rm --no-deps api python -
PADRAO DA BIBLIOTECA
  memory_cost=65536 (64 MiB), time_cost=3, parallelism=4
  tempo medio: 91 ms
  hash: $argon2id$v=19$m=65536,t=3,p=4$OxeFhiK5YBA8iSMYWUpMQA$+OnrrF1jPZ9ywI200I9dIsFRGxHhggG4F9NHg71cszw
  comprimento: 97 caracteres

OS NOSSOS PARAMETROS (com time_cost=2, antes da calibracao)
  memory_cost=19456 (19 MiB), time_cost=2, parallelism=1
  tempo medio: 31 ms
  hash: $argon2id$v=19$m=19456,t=2,p=1$Ylke5HcnX70ZWXc1ZCskQg$ZaIC+CeaRmdKoq0jtfQ1l3E/z+n5L5zMb1H+2SnnUas
  comprimento: 97 caracteres
```

Três coisas para reparar. Os parâmetros estão **escritos dentro do hash**
— é o que permite o rehash silencioso. Os dois hashes têm exatamente **97
caracteres**, o que explica a tentação de dimensionar a coluna por esse
número — e o perigo dela, já que `m=65536` e `m=19456` só coincidem em
tamanho por acaso.
E o padrão de 64 MiB custa três vezes mais tempo e mais que o triplo da
memória: é ele que derrubaria o container de 512 MB.

### A calibração

Está transcrita acima, na seção sobre a escolha de `time_cost`. O que
importa dela é a forma da curva: o tempo cresce de modo aproximadamente
linear com `t`, e a memória não se mexe. É exatamente o eixo que se quer
usar para encarecer.

### Os `CHECK` recusando de verdade

Senha em texto puro:

```
$ docker compose exec db psql -U mii -d mii
INSERT INTO usuario (email, nome, senha_hash, papel)
VALUES ('ana@exemplo.com', 'Ana', 'senha123', 'administrador');

ERROR:  new row for relation "usuario" violates check constraint "senha_hash_e_argon2id"
DETAIL:  Failing row contains (1, ana@exemplo.com, Ana, senha123, administrador, t, 2026-09-23 04:33:11.782972+00, 2026-09-23 04:33:11.782972+00).
```

Papel inventado (o hash abaixo é um valor de mentira, com o prefixo certo
só para passar pela outra restrição):

```
INSERT INTO usuario (email, nome, senha_hash, papel)
VALUES ('bia@exemplo.com', 'Bia',
        '$argon2id$v=19$m=19456,t=8,p=1$c2FsdHNhbHRzYWx0c2E$0000000000000000000000000000000000000000000',
        'superusuario');

ERROR:  new row for relation "usuario" violates check constraint "usuario_papel_check"
DETAIL:  Failing row contains (2, bia@exemplo.com, Bia, $argon2id$v=19$m=19456,t=8,p=1$c2FsdHNhbHRzYWx0c2E$0000000000000..., superusuario, t, 2026-09-23 04:33:24.680188+00, 2026-09-23 04:33:24.680188+00).
```

Nos dois casos o banco recusou, nomeando a restrição violada. Não foi a
aplicação: foi a última linha de defesa, contra um `psql` aberto à mão —
que é precisamente o cenário para o qual ela existe.

E o `DEFAULT` fechado, omitindo o papel:

```
INSERT INTO usuario (email, nome, senha_hash)
VALUES ('clara@exemplo.com', 'Clara',
        '$argon2id$v=19$m=19456,t=8,p=1$c2FsdHNhbHRzYWx0c2E$0000000000000000000000000000000000000000000');
INSERT 0 1

SELECT email, papel, ativo FROM usuario WHERE email = 'clara@exemplo.com';
       email       |  papel   | ativo
-------------------+----------+-------
 clara@exemplo.com | consulta | t
(1 row)
```

O descuido produziu a conta de **menor** privilégio. Com o padrão
invertido, teria produzido um administrador, em silêncio, sem nenhuma
linha de erro.

### O comando de criar usuário, e a normalização que acontece antes

As respostas foram alimentadas por um cano, para que a saída pudesse ser
capturada literalmente — por isso elas não aparecem ecoadas ao lado dos
rótulos, e por isso os avisos do `getpass` estão ali. Os valores
digitados foram `Pessoa@Exemplo.COM  ` (com maiúsculas e dois espaços no
fim), `Pessoa de Teste`, papel em branco e a frase-senha duas vezes:

```
$ printf 'Pessoa@Exemplo.COM  \nPessoa de Teste\n\numa frase-senha bem comprida\numa frase-senha bem comprida\n' | docker compose run --rm -T api python -m app.criar_usuario
Criar usuário do Mii

E-mail: Nome: Papel ('administrador', 'consulta') [administrador]: /usr/local/lib/python3.13/getpass.py:90: GetPassWarning: Can not control echo on the terminal.
  passwd = fallback_getpass(prompt, stream)
Warning: Password input may be echoed.
Senha (não aparece na tela):
Warning: Password input may be echoed.
Repita a senha:

Usuário criado: pessoa@exemplo.com (id 1, papel administrador).
```

Entrou `Pessoa@Exemplo.COM  `; foi gravado `pessoa@exemplo.com`.

O `GetPassWarning` merece um parêntese, porque ele é o `getpass` sendo
honesto: sem um terminal de verdade, ele não consegue desligar o eco, e
avisa **antes** de aceitar a senha assim mesmo, em vez de fingir que
cumpriu a promessa. No uso normal — uma pessoa digitando num terminal —
esse aviso não aparece e a senha não é exibida.

Agora a tentativa de criar a "outra" pessoa, com o mesmo e-mail escrito de
outro jeito:

```
$ printf 'PESSOA@exemplo.com\nOutra Pessoa\n\numa frase-senha bem comprida\numa frase-senha bem comprida\n' | docker compose run --rm -T api python -m app.criar_usuario
Criar usuário do Mii

E-mail: Nome: Papel ('administrador', 'consulta') [administrador]: /usr/local/lib/python3.13/getpass.py:90: GetPassWarning: Can not control echo on the terminal.
  passwd = fallback_getpass(prompt, stream)
Warning: Password input may be echoed.
Senha (não aparece na tela):
Warning: Password input may be echoed.
Repita a senha:

Já existe um usuário com o e-mail pessoa@exemplo.com.
```

Repare na mensagem: ela fala de `pessoa@exemplo.com`, minúsculo, e não do
que foi digitado. Isso é a prova de que a normalização aconteceu **antes**
da consulta, que é o ponto inteiro da decisão — o `UNIQUE` da coluna
recusou a linha porque o valor já chegou nela na forma canônica, sem que
nenhum `lower()` precisasse aparecer no `WHERE`.

E a linha gravada:

```
$ docker compose exec db psql -U mii -d mii -c "SELECT id, email, nome, papel, ativo, left(senha_hash, 30) AS inicio_do_hash, length(senha_hash) AS tamanho FROM usuario;"
 id |       email        |      nome       |     papel     | ativo |         inicio_do_hash         | tamanho
----+--------------------+-----------------+---------------+-------+--------------------------------+---------
  1 | pessoa@exemplo.com | Pessoa de Teste | administrador | t     | $argon2id$v=19$m=19456,t=8,p=1 |      97
(1 row)
```

Noventa e sete caracteres, e os parâmetros do hash visíveis na própria
coluna. Nenhuma senha em lugar nenhum.

### A migração aplicando num banco do zero

```
$ docker compose down -v
 Volume mii_dados-postgres Removed

$ docker compose up -d
 Container mii-db Waiting
 Container mii-db Healthy
 Container mii-api Started

$ docker compose exec db psql -U mii -d mii -c '\dt'
Did not find any tables.
```

O banco nasceu vazio — e note que o `up` subiu **dois** containers. O job
de migração ficou de fora, por causa do `profiles`.

```
$ docker compose run --rm migracao
INFO  [alembic.runtime.migration] Context impl PostgresqlImpl.
INFO  [alembic.runtime.migration] Will assume transactional DDL.
INFO  [alembic.runtime.migration] Running upgrade  -> 2b95d4bb597a, criar tabela usuario

$ docker compose exec db psql -U mii -d mii -c '\dt'
              List of tables
 Schema |      Name       | Type  | Owner
--------+-----------------+-------+-------
 public | alembic_version | table | mii
 public | usuario         | table | mii
(2 rows)
```

Duas tabelas: a nossa e a de controle do Alembic, com uma linha só:

```
$ docker compose exec db psql -U mii -d mii -c 'SELECT * FROM alembic_version;'
 version_num
--------------
 2b95d4bb597a
(1 row)
```

Rodar de novo não faz nada — e é assim que tem de ser, porque o comando
vai ser executado a cada deploy:

```
$ docker compose run --rm migracao
INFO  [alembic.runtime.migration] Context impl PostgresqlImpl.
INFO  [alembic.runtime.migration] Will assume transactional DDL.
```

Nenhuma linha de `Running upgrade`. O Alembic comparou a corrente com a
`alembic_version`, viu que não falta nada e encerrou.

O caminho de volta também funciona:

```
$ docker compose run --rm migracao alembic downgrade -1
INFO  [alembic.runtime.migration] Running downgrade 2b95d4bb597a -> , criar tabela usuario

$ docker compose exec db psql -U mii -d mii -c '\dt'
              List of tables
 Schema |      Name       | Type  | Owner
--------+-----------------+-------+-------
 public | alembic_version | table | mii
(1 row)
```

A tabela `usuario` sumiu, e a de controle voltou a apontar para o vazio.
Vale insistir num ponto que o próprio `downgrade` documenta: **um
downgrade correto não é um downgrade seguro.** Este aqui funciona
perfeitamente e apaga todos os usuários e suas senhas. Em desenvolvimento
é trivial; em produção seria perda de dado.

### Os volumes, e qual deles é gravável

```
$ docker compose run --rm --no-deps migracao sh -c 'touch /app/app/sonda; test -w /app/migracoes && echo "migracoes: gravavel"; test -w /app/app || echo "app: somente leitura"'
touch: cannot touch '/app/app/sonda': Read-only file system
migracoes: gravavel
app: somente leitura
```

O mesmo container tem uma pasta que ele pode escrever e outra que não. A
que ele pode escrever é a área de trabalho da ferramenta; a que ele não
pode é o código da aplicação, que ele só precisa ler.

### A suíte, agora com 17 testes

```
$ docker compose run --rm api pytest
collecting ... collected 17 items

tests/test_config.py::test_url_do_banco_escapa_caracteres_especiais PASSED [  5%]
tests/test_config.py::test_a_senha_nao_aparece_ao_imprimir_a_configuracao PASSED [ 11%]
tests/test_saude.py::test_saude_responde_que_esta_viva PASSED            [ 17%]
tests/test_saude.py::test_saude_informa_o_ambiente PASSED                [ 23%]
tests/test_saude.py::test_pronto_responde_quando_o_banco_esta_de_pe PASSED [ 29%]
tests/test_saude.py::test_pronto_devolve_503_quando_o_banco_falha PASSED [ 35%]
tests/test_saude.py::test_erro_do_banco_nao_vaza_a_senha PASSED          [ 41%]
tests/test_seguranca.py::test_o_hash_sai_no_formato_argon2id PASSED      [ 47%]
tests/test_seguranca.py::test_a_mesma_senha_gera_hashes_diferentes PASSED [ 52%]
tests/test_seguranca.py::test_confere_a_senha_certa_e_recusa_a_errada PASSED [ 58%]
tests/test_seguranca.py::test_conferir_nunca_levanta_excecao PASSED      [ 64%]
tests/test_seguranca.py::test_senhas_iguais_escritas_de_formas_diferentes_conferem PASSED [ 70%]
tests/test_seguranca.py::test_senha_curta_demais_e_recusada PASSED       [ 76%]
tests/test_seguranca.py::test_senha_longa_demais_e_recusada PASSED       [ 82%]
tests/test_seguranca.py::test_espaco_e_acento_sao_aceitos_na_senha PASSED [ 88%]
tests/test_seguranca.py::test_hash_com_parametros_fracos_pede_rehash PASSED [ 94%]
tests/test_seguranca.py::test_o_hash_antigo_continua_verificavel PASSED  [100%]

======================== 17 passed, 1 warning in 1.67s =========================
```

E as outras duas ferramentas, que agora olham dez arquivos em vez de
sete:

```
$ docker compose run --rm --no-deps api ruff check .
All checks passed!

$ docker compose run --rm --no-deps api mypy
Success: no issues found in 10 source files
```

Nomes como `test_o_hash_antigo_continua_verificavel` não são decoração:
cada teste deste arquivo corresponde a um ataque ou a uma falha concreta.
Se um deles quebrar, alguma proteção real deixou de existir — e o nome
diz qual.

## Armadilhas desta parte

Todas as cinco aconteceram de verdade, nesta ordem.

**`ModuleNotFoundError: No module named 'psycopg2'`.** A primeira execução
do Alembic morreu assim:

```
$ docker compose run --rm --no-deps migracao python -      # reproduzido de propósito
Traceback (most recent call last):
  File "<stdin>", line 2, in <module>
  ...
  File "/usr/local/lib/python3.13/site-packages/sqlalchemy/dialects/postgresql/psycopg2.py", line 697, in import_dbapi
    import psycopg2
ModuleNotFoundError: No module named 'psycopg2'
```

A mensagem não diz nada sobre a causa real, e a reação natural — "então
falta instalar o psycopg2" — leva a instalar a biblioteca errada. O que
acontece é que o SQLAlchemy, diante de `postgresql://` puro, escolhe o
*driver padrão dele*, que ainda é o psycopg2 — a geração anterior. O
projeto usa o psycopg 3. O sufixo `+psycopg` na URL é como se pede a
versão certa, e por isso o `env.py` faz aquele `replace`. Repare que a
pista está no caminho do arquivo dentro do traceback, não na mensagem.

**`OSError: Read-only file system` ao gerar uma migração.** O
`alembic revision` falhou porque a pasta `migracoes` estava montada `:ro`,
como todo volume deste projeto desde a Parte 1. A correção exigiu entender
uma distinção que é fácil de passar batido: aquela pasta **não é código
que a ferramenta executa**, é a área de trabalho dela. Hoje é o único
volume gravável do compose, e essa exceção está comentada no próprio
arquivo para que ninguém a "conserte" depois.

**`FileNotFoundError: migracoes/script.py.mako`.** O comando
`alembic init` cria a estrutura inteira, incluindo o template a partir do
qual cada migração nova é gerada. Como aqui o Alembic foi configurado à
mão — para que cada arquivo fosse entendido em vez de aceito —, o template
simplesmente não existia. É o preço honesto de não usar o gerador; e o
template escrito à mão ficou melhor, porque já nasce com o `downgrade`
comentado e com os tipos anotados que o mypy estrito exige.

**O contrato que a função prometia e não cumpria.** Esta é a mais valiosa
do capítulo.

A função `conferir()` tem, no docstring, a frase "Nunca levanta exceção".
Isso não é conveniência: é exigência de segurança, porque quem chama
precisa tratar todos os fracassos do mesmo jeito — um caminho de exceção a
mais é um caminho a mais para o código responder em tempo diferente, e
tempo diferente é o canal por onde vaza a informação de que a conta
existe.

Na primeira execução do teste que verifica isso, a função levantou. Abaixo
a falha reproduzida: dois valores inválidos entram, `"$argon2id$truncado"`
e `"não é um hash"`. O primeiro devolve `False`, como prometido; o segundo
não devolve nada.

```
# a versão original de conferir(), reproduzida tratando só as exceções do argon2
$ docker compose run --rm --no-deps api python -
False
Traceback (most recent call last):
  File "<stdin>", line 15, in <module>
  File "<stdin>", line 10, in conferir_versao_original
  File "/usr/local/lib/python3.13/site-packages/argon2/_password_hasher.py", line 252, in verify
    hash = _ensure_bytes(hash, "ascii")
  File "/usr/local/lib/python3.13/site-packages/argon2/_password_hasher.py", line 35, in _ensure_bytes
    return s.encode(encoding)
           ~~~~~~~~^^^^^^^^^^
UnicodeEncodeError: 'ascii' codec can't encode character '\xe3' in position 1: ordinal not in range(128)
```

Um hash Argon2 válido é sempre ASCII, e a biblioteca o converte assumindo
isso. Um valor com acento — vindo de uma coluna corrompida, de uma
importação malfeita, ou de um teste — estoura antes de chegar às exceções
da família do argon2, que eram as únicas tratadas.

A correção é de três linhas. A lição é maior:

> **O contrato de uma função de segurança precisa ser verificado, não
> declarado.** "Nunca levanta exceção" escrito no docstring é uma
> intenção. Escrito num teste, é um fato. E a diferença entre os dois só
> aparece quando alguém tenta.

**O teste de Unicode que quase virou um teste vazio.** A versão original
do teste de normalização trazia a forma decomposta escrita à mão no
arquivo-fonte, na forma de sequências de escape: um `c` seguido do escape
do sinal de cedilha combinante. Uma edição posterior converteu esses
escapes nos caracteres que eles representam, e o teste passou a depender
da **codificação do arquivo** para continuar significando alguma coisa.

(Este parágrafo, aliás, descreve as tais sequências em vez de exibi-las,
porque dentro deste arquivo elas correriam exatamente o mesmo risco.)

Pense no que isso significa. Qualquer editor que normalizasse o arquivo ao
salvar transformaria a forma decomposta na composta, e as duas strings
comparadas passariam a ser **idênticas**. O teste continuaria verde,
continuaria contando como proteção, e não estaria testando absolutamente
nada.

A correção foi parar de confiar no arquivo e construir a forma decomposta
em tempo de execução:

```python
composta = unicodedata.normalize("NFC", "coração e alma seguras")
decomposta = unicodedata.normalize("NFD", composta)

assert composta != decomposta          # bytes diferentes...
assert len(decomposta) > len(composta) # ...porque os acentos se soltaram
```

As duas primeiras asserções existem para o teste **provar a própria
premissa** antes de testar o que se propõe a testar. Se um dia elas
deixarem de valer, ele falha dizendo isso, em vez de passar sem motivo.

É primo da armadilha do `--strict-markers` da Parte 3, e a família toda
tem o mesmo nome: **teste que silenciosamente deixou de testar continua
contando como proteção**, e essa é a pior forma de falsa segurança que
existe.

## Em resumo

- Erro em migração é o mais caro do projeto, porque a correção acontece
  com dados reais. Projetar a tabela é a última hora barata.
- Auditoria feita antes do código produz um roteiro; feita depois, uma
  lista de defeitos. O mesmo item custa escrever uma linha no primeiro
  caso e uma migração de correção no segundo.
- Migração versionada tira o esquema de dentro do banco e o põe no Git,
  onde ele pode ser revisado, aplicado igual em todo lugar e desfeito.
- O Alembic aqui é controle de versão do esquema, não gerador: não há
  ORM, e o SQL é escrito e comentado à mão.
- Ferramenta de manutenção não viaja com o que está em produção — daí o
  estágio próprio e o `profiles`. Migração é um **job**, não um serviço.
- No Argon2, o que quebra a vantagem da GPU é o custo de **memória** — e
  é essa mesma memória que pode derrubar o nosso servidor. Encareça pelo
  tempo.
- Parâmetro de hash se mede na máquina onde vai rodar; e o
  `check_needs_rehash` torna essa escolha reversível, porque os
  parâmetros viajam dentro do próprio hash.
- O salt não é segredo e vem embutido no hash; por isso não existe coluna
  `salt`.
- Segurança se projeta para **falhar fechado**: quando a informação falta,
  conceda o mínimo.
- Identificador imprevisível não é controle de acesso. Id de linha é
  dado; id de sessão é credencial.
- Hash de senha nunca entra no Git — nem numa migração, nem como "senha
  padrão de desenvolvimento".
- O contrato de uma função de segurança precisa ser verificado, não
  declarado.

---

Anterior: [Parte 3 — A fundação de engenharia](03-a-fundacao-de-engenharia.md)

Próximo: [Parte 5 — O endpoint de login](05-o-endpoint-de-login.md)
