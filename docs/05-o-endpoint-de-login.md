# Parte 5 — O endpoint de login

> O que esta parte entrega: um `POST /api/login` que diz sim ou não,
> responde a **todo** fracasso com o mesmo corpo, os mesmos cabeçalhos e
> o mesmo tempo, e recusa a força bruta antes de gastar um único
> megabyte. O que ele **não** entrega é sessão — e isso também é uma
> decisão.

## O problema que existia

A Parte 4 deixou a tabela `usuario` no banco, com o hash Argon2 dentro e
uma conta criada à mão. Faltava alguém para consumir aquilo. Todo o
trabalho de calibrar o hash não servia para nada enquanto não houvesse um
endereço em que alguém pudesse dizer "sou eu, esta é a minha senha".

O endpoint que resolve isso cabe em oito linhas, e quase todo mundo o
escreve assim na primeira vez:

```python
# o que NÃO foi feito — cada linha aqui tem um defeito
@app.post("/login")
def login(dados: Credenciais):
    usuario = buscar_por_email(dados.email)
    if usuario is None:
        raise HTTPException(404, "usuário não encontrado")
    if not usuario.ativo:
        raise HTTPException(403, "sua conta foi desativada")
    if not conferir(usuario.senha_hash, dados.senha):
        raise HTTPException(401, "senha incorreta")
    return {"ok": True}
```

Funciona. Passa em qualquer teste de caminho feliz. E entrega, de graça,
quatro coisas que não deveria.

Entrega a **lista de quem tem conta**, porque o `404` distingue e-mail
existente de inexistente. Entrega isso **uma segunda vez** pelo relógio,
porque o caminho do `404` retorna em milissegundos e o caminho da senha
errada paga o Argon2 — e o tempo continua falando mesmo depois de alguém
uniformizar as mensagens. Entrega **tentativas infinitas**, porque nada
conta quantas vezes o mesmo endereço já errou. E entrega uma **forma de
derrubar o serviço sem acertar senha nenhuma**, porque cada verificação
aloca os 19 MiB que a Parte 4 escolheu de propósito, e ninguém limita
quantas acontecem ao mesmo tempo.

Nenhum desses quatro problemas aparece durante o desenvolvimento. Os
quatro aparecem no primeiro dia em que alguém resolve atacar.

## A decisão de fundo: autenticar não é lembrar

Antes dos detalhes, a escolha que organiza o capítulo inteiro.

**Este endpoint autentica e não emite sessão.** Ele verifica se o par
e-mail/senha confere, responde `204` ou `401`, e pronto. Não há cookie,
não há token, não há nada que faça a próxima requisição ser reconhecida.

Isso parece uma entrega pela metade, e é deliberado. *Verificar quem é
alguém* e *lembrar-se disso entre requisições* são dois problemas
diferentes, com ataques diferentes:

|                    | Autenticar (esta parte)           | Manter sessão (Parte 6)            |
| ------------------ | --------------------------------- | ---------------------------------- |
| A pergunta         | esta senha é desta pessoa?        | quem é o dono desta requisição?    |
| Acontece           | uma vez                           | em toda requisição seguinte        |
| Ataques que sofre  | força bruta, enumeração, tempo    | roubo de cookie, XSS, CSRF, fixação |
| O que custa errar  | a conta é adivinhada              | a conta é usada sem nunca adivinhar |

Misturar os dois é como a maior parte dos sistemas erra **os dois**: a
sessão é emitida no meio do caminho de autenticação, numa linha que
ninguém revisa com o mesmo cuidado, e aí o cookie acaba indo só num dos
ramos, ou indo antes da verificação terminar, ou sem as flags que o
protegem. Separar custa uma parte a mais no roteiro e faz cada metade ser
revisada pelo que ela é.

Fica um rastro dessa decisão no código, e ele vai ser cobrado na parte
seguinte: o `Cache-Control: no-store` já está em todas as respostas, e há
um teste que compara os **cabeçalhos** dos três fracassos, não só o
corpo. Os dois existem porque é ali que o `Set-Cookie` vai nascer.

## O tempo é um canal de vazamento

Este é o conceito central da parte, e o mais fácil de subestimar.

A mensagem genérica — "credenciais inválidas", igual para tudo — é o
conselho que todo mundo já ouviu. O que quase ninguém diz é que ela
**não protege nada sozinha**, porque existe um segundo canal por onde a
mesma informação sai: quanto tempo o servidor demorou para responder.

Volte ao fluxo natural. Quando o e-mail não existe, a consulta volta
vazia e a função acaba ali — alguns milissegundos. Quando o e-mail
existe, a função paga o Argon2, que foi calibrado de propósito para
custar em torno de 140 ms. A diferença não é estatística, não exige
milhares de amostras nem análise sofisticada: é **uma ordem de grandeza**,
visível a olho nu na aba de rede do navegador.

Quem quiser a lista de e-mails com conta no sistema não precisa ler a
mensagem de erro. Precisa de um cronômetro.

A correção é fazer o caminho sem usuário custar o mesmo que o caminho com
usuário. Para isso existe um hash que não pertence a ninguém:

```python
_HASH_FALSO = gerar_hash(secrets.token_urlsafe(32))
```

E no corpo do endpoint:

```python
hash_alvo = usuario.senha_hash if usuario else _HASH_FALSO
senha_confere = conferir(hash_alvo, dados.senha.get_secret_value())
```

Quando não há usuário, verificamos a senha digitada contra o hash de uma
senha aleatória que ninguém jamais saberá. O resultado é sempre `False`,
e o custo é exatamente o mesmo do caminho verdadeiro — porque é o **mesmo
algoritmo com os mesmos parâmetros**.

### Por que na subida, e não a cada requisição

A linha do `_HASH_FALSO` roda uma vez, quando o módulo é importado. Duas
razões, e a segunda é a que ensina.

A primeira é banal: gerar o hash por requisição pagaria o Argon2 duas
vezes em toda tentativa com e-mail inexistente — e justamente no caminho
que o atacante mais exercita.

A segunda é que **os parâmetros precisam ser sempre os atuais**. A
tentação óbvia é colar uma string de hash pronta dentro do código, como
constante. Ela funcionaria hoje. No dia em que a Fase 4 subir o
`time_cost`, o hash falso continuaria com os parâmetros antigos — e como
os parâmetros viajam dentro do próprio hash, ele passaria a ser
verificado **mais rápido** que os hashes reais. A diferença de tempo
voltaria, agora invertida, sem nenhum erro e sem ninguém mexer naquela
linha. Gerá-lo na subida faz ele herdar a calibração corrente de graça.

> **Nota para a Fase 4, e ela é desconfortável.** Quando os parâmetros do
> Argon2 subirem, a enumeração por tempo **volta temporariamente e
> invertida**: os hashes já gravados no banco continuam com o custo
> antigo e verificam mais rápido que o `_HASH_FALSO`, recém-gerado com o
> custo novo. A janela dura até cada pessoa ser migrada pelo
> `precisa_de_rehash`, o que só acontece quando ela entra. Num sistema
> com poucos usuários, isso pode levar semanas. Não é motivo para não
> encarecer o hash; é motivo para saber que encarecer o hash tem esse
> efeito colateral, e não descobrir isso por acidente.

### Nenhum `return` antecipado — e a reviravolta

A consequência de tratar tempo como canal é uma regra de forma no corpo
da função: **não há nenhuma saída antecipada**.

Repare como as três condições de fracasso são avaliadas juntas, num ponto
só:

```python
if usuario is None or not senha_confere or not usuario.ativo:
    tentativas.registrar(ip, email, sucesso=False)
    registro.info("login_falha ip=%s", ip)
    raise _recusar()
```

A verificação de `ativo` é a que mais convida ao erro. O instinto é
testá-la logo depois da busca, porque é mais legível — e isso criaria um
caminho que não paga o Argon2, portanto mais curto, portanto um relógio
dizendo "esta conta existe e está desativada". Cada `return` ou `raise`
antes da hora é um relógio.

E aqui vem a parte que uma auditoria encontrou e que vale mais que a
regra: **havia um caminho de saída antecipada acima da função**. Um corpo
malformado faz o Pydantic levantar `RequestValidationError` antes de a
função sequer começar a rodar — e nenhum comentário sobre "não há
`return` antecipado" cobre isso, porque ele fala do código que enxerga.
A seção de armadilhas tem o caso medido.

## Os três fracassos são um só

Três situações diferentes levam ao mesmo lugar:

- o e-mail não existe;
- o e-mail existe e a senha está errada;
- o e-mail existe, a senha está **certa**, e a conta está desativada.

As três devolvem `401` com `{"detail":"credenciais_invalidas"}` e os
mesmos cabeçalhos.

O terceiro caso é o que mais gente erra, porque parece falta de educação
não avisar. "Sua conta foi desativada" é uma frase gentil que confirma ao
atacante que aquele e-mail existe no sistema — e num sistema que guarda
designações de irmãs de uma congregação, a simples lista de quem tem
conta já é vazamento de dado pessoal, antes mesmo de qualquer senha ser
adivinhada.

Não adianta o front esconder a diferença: o atacante lê a resposta HTTP
direto, com `curl`, sem passar por tela nenhuma.

A pessoa real cuja conta foi desativada descobre isso por outro canal —
quem desativou avisa. O sistema não é o lugar certo para essa conversa.

E a igualdade tem quatro dimensões, não duas. Status, corpo,
**cabeçalhos** e **tempo**. Vale insistir no terceiro, que é o único que
ainda não tem como dar problema hoje e que vai ter na parte seguinte:
quando o `Set-Cookie` existir, o jeito mais natural de errar é emiti-lo
só no ramo da conta ativa. Status e corpo continuariam idênticos, e o
vazamento estaria no cabeçalho. Por isso o teste que compara cabeçalhos
já existe, vazio de utilidade prática e cheio de utilidade futura.

## O limite de tentativas que não vira oráculo

Sem limite, o único freio contra adivinhação é o custo do Argon2. Faça a
conta: 140 ms por tentativa parecem muito até você lembrar que o atacante
não espera uma terminar para começar a próxima. Com cinquenta conexões em
paralelo, são centenas de tentativas por segundo, milhões por dia, e
nenhum alarme tocando.

A contagem vive numa tabela, `tentativa_login`, e a escolha do lugar foi
tão decidida quanto o resto:

|                          | Contador em memória            | Coluna na linha do usuário            | Tabela própria            |
| ------------------------ | ------------------------------ | ------------------------------------- | ------------------------- |
| Sobrevive a reinício?    | não                            | sim                                   | sim                       |
| Com mais de um processo  | cada um tem o seu; o limite vira N× o configurado, em silêncio | funciona | funciona |
| E-mail inexistente conta? | —                              | **não**, porque não há linha          | sim                       |
| Risco                    | limite inexistente na prática  | **tranca o dono de propósito**        | uma tabela a manter       |

A coluna na linha do usuário é a opção que parece mais simples e é a
pior. Primeiro porque só existe para e-mail que existe — e aí a diferença
de comportamento entre conta real e inexistente volta por outra porta,
desta vez com um `429` de brinde. Segundo, e mais grave: **limite por
conta é uma arma que pode ser apontada para o dono**. Quem souber o
e-mail dele erra a senha cinco vezes e o tranca do lado de fora,
possivelmente na noite em que ele precisa montar a escala.

Por isso o limite principal é **por endereço**, e é justamente por ele
contar também as tentativas contra e-mail inexistente que o bloqueio não
vira um oráculo de enumeração. Um `429` significa "você tentou demais",
nunca "você acertou um e-mail que existe". O experimento mostra os dois
casos dando o mesmo `429`.

O limite por conta existe, com teto mais alto (20 contra 10) e a mesma
janela de 15 minutos. Ele cobre o ataque distribuído, em que cada
tentativa vem de um endereço diferente; o teto alto limita o estrago do
uso perverso descrito acima. Nenhum dos dois é permanente, e nenhum
depende de alguém desbloquear à mão — bloqueio que exige intervenção
humana é bloqueio que vira chamado de suporte no domingo.

### O sucesso apaga por e-mail, nunca por IP

```python
if sucesso:
    cursor.execute(
        "DELETE FROM tentativa_login WHERE email = %s AND sucesso = false",
        (email,),
    )
```

Quem entrou provou que é dono da conta, e não faz sentido continuar
contando os erros de digitação que vieram antes. Até aí é conveniência.

O que **não** é apagado é o contador do endereço, e essa ausência é a
decisão. Se o sucesso zerasse o IP, um atacante com uma conta própria
válida teria um botão de reset: nove tentativas contra a conta da vítima,
uma entrada na conta dele, contador limpo, repetir para sempre. O limite
por IP deixaria de existir, e deixaria de existir de um jeito
particularmente cruel — parecendo funcionar em todos os testes.

O experimento mostra as duas coisas na mesma tabela: as falhas do e-mail
que entrou somem, as do outro e-mail continuam lá, contando para o mesmo
endereço.

### A janela é deslizante

Não há "bloqueado por 15 minutos". O que existe é "quantas falhas houve
nos últimos 15 minutos", e cada falha expira sozinha ao sair da janela. O
`Retry-After` devolvido é o tempo que falta para a **mais antiga** sair —
por isso ele aparece como `893` no experimento e não como um número
redondo: a tentativa mais velha tinha sete segundos de vida.

Dizer quando vale a pena tentar de novo é melhor que mandar o cliente
adivinhar, e não entrega nada: o atacante já sabe que foi bloqueado.

## O IP real atrás de um proxy

O limite por endereço depende de saber qual é o endereço. Isso parece
trivial e não é, porque o ADR 0002 põe um proxy reverso na frente da API
— o Vite em desenvolvimento, o servidor estático em produção. Do ponto de
vista da aplicação, **todas as requisições chegam do proxy**.

Há duas maneiras de errar, e elas não são igualmente ruins:

|                          | Errado 1: usar sempre o IP da conexão | Errado 2: confiar no `X-Forwarded-For` |
| ------------------------ | ------------------------------------- | -------------------------------------- |
| O que acontece           | todo mundo aparece com o IP do proxy  | o cliente escolhe o próprio endereço   |
| Efeito no limite         | bloqueia o mundo inteiro após 10 erros de qualquer um | o contador nunca passa de 1 |
| Como você descobre       | na primeira semana, por reclamação    | **nunca**, até alguém atacar           |

A segunda é a perigosa, e é perigosa por um motivo que se repete neste
caderno inteiro: **ela funciona perfeitamente nos testes**. O
desenvolvimento não manda `X-Forwarded-For` forjado. O usuário real não
manda. Só o atacante manda — e ele manda um diferente a cada requisição,
o que faz cada tentativa cair num balde novo e o limite nunca disparar.
Do lado de cá, tudo continua parecendo certo.

O `X-Forwarded-For` tem a forma `cliente, proxy1, proxy2`: cada proxy
acrescenta **ao fim** o endereço de quem falou com ele. A parte da
esquerda, portanto, é a que o cliente pode ter escrito sozinho. É a parte
em que não se pode confiar — e é exatamente a que a maioria dos exemplos
na internet lê, com um `split(",")[0]`.

O `rede.py` lê da direita para a esquerda, descartando os endereços que
estão na lista de proxies conhecidos, e para no primeiro que não é nosso.
Esse é o último salto que nós mesmos testemunhamos. E, antes de tudo
isso, há a condição que sustenta o resto: se a **conexão** não vier de um
proxy conhecido, o cabeçalho é ignorado por completo.

### O padrão é vazio, e isso é a decisão

```
MII_PROXIES_CONFIAVEIS=
```

Sem nada declarado, nenhum endereço é confiável, nenhum
`X-Forwarded-For` é respeitado, e vale sempre o endereço da conexão.
Esquecer de configurar leva ao comportamento **restritivo**. É o mesmo
falhar fechado do `DEFAULT 'consulta'` da Parte 4, aplicado a uma
variável de ambiente.

Vale o mesmo para entrada malformada: um CIDR que não faz sentido é
descartado em silêncio, e o efeito é aquela rede não ser confiável —
nunca o contrário.

> **E quando o proxy existir, declare o mais estreito possível.** A
> tentação vai ser escrever `172.18.0.0/16`, que é a rede inteira do
> Compose, porque funciona de primeira. O custo disso é que **qualquer
> container do projeto** passa a poder forjar o cabeçalho e escolher em
> qual balde do limite de tentativas cair. Prefira o `/32` do container
> do proxy, ou o CIDR exato que o provedor documentar.

## O pool de conexões, e o que ele tem a ver com o login

Até a Parte 4, cada chamada ao banco abria uma conexão e fechava. Era
tolerável porque o único endereço que consultava o banco era o
`/saude/pronto`, chamado de quinze em quinze segundos.

Com um endpoint de login exposto, deixa de ser. Abrir conexão é caro —
autenticação, alocação de memória no servidor, uma viagem de rede antes
de qualquer consulta — e o PostgreSQL aceita um número limitado delas (o
padrão é 100). Uma rajada de tentativas abriria uma conexão por
tentativa.

Repare no que esgotar esse limite significa: **a aplicação inteira cai
junto**, inclusive o `/saude`, porque não sobra conexão nem para o health
check. O orquestrador então reinicia o processo, que sobe e é derrubado
de novo. O ataque não precisou acertar uma senha sequer.

O pool inverte isso. Ele mantém um punhado de conexões abertas e as
empresta; quem chega e não encontra nenhuma livre **espera na fila** em
vez de abrir mais uma. O limite deixa de ser uma parede e vira uma
represa.

```python
_pool = ConnectionPool(
    conninfo=config.banco_url,
    min_size=1,
    max_size=10,
    timeout=5.0,
    open=False,
)
```

Três escolhas nessas cinco linhas.

**`timeout=5.0`, e não espera infinita.** Esperar para sempre seria pior
que falhar: as requisições se acumulam, cada uma segurando memória e
thread, e o serviço morre de um jeito difícil de diagnosticar. Falhar em
cinco segundos devolve um `503` honesto e mantém o processo de pé. É
falhar cedo e alto, de novo.

**`open=False`.** Abrir aqui significaria tentar conectar ao banco
durante a **importação** do módulo — que é o que acontece quando o pytest
coleta os testes ou quando o mypy inspeciona o código. Nenhum desses
momentos deveria falar com um banco de dados. Quem abre e fecha é o ciclo
de vida do FastAPI:

```python
@asynccontextmanager
async def ciclo_de_vida(_: FastAPI) -> AsyncIterator[None]:
    abrir_pool()
    try:
        yield
    finally:
        fechar_pool()
```

O que está antes do `yield` roda na subida; o que está depois, no
encerramento. O `finally` garante que as conexões sejam devolvidas mesmo
se o encerramento vier de uma falha — conexão pendurada continua contando
contra o limite do servidor até ele perceber sozinho que o cliente sumiu.

**A conexão não é segurada durante o Argon2.** Esta é a que mais ensina,
e ela não está no `banco.py`: está na forma do endpoint. Cada função de
`usuarios.py` e `tentativas.py` pega a conexão, faz a consulta e devolve
dentro do próprio `with`. O hash roda **fora** de qualquer um desses
blocos.

Se a conexão fosse aberta no começo do login e fechada no fim, cada
tentativa seguraria uma das dez conexões por todo o tempo do Argon2 —
140 ms de conexão ociosa, esperando trabalho de CPU que não tem nada a
ver com banco. Dez tentativas simultâneas esgotariam o pool, e o
`/saude/pronto` passaria a falhar durante qualquer pico de login.

A regra geral vale muito além daqui: **recurso escasso e compartilhado
se segura pelo menor tempo possível, e nunca durante trabalho que não
precisa dele.**

## Semáforo, threads, e por que o `/saude` virou `async`

Falta a última defesa, e ela é contra um ataque que a Parte 4 já
anunciava. Cada verificação de senha aloca os 19 MiB do Argon2 enquanto
roda. Num container gratuito de 512 MB, algumas dezenas de requisições
simultâneas consomem a máquina e o processo morre — **sem o atacante
acertar senha nenhuma e sem estourar o limite de tentativas**, porque o
limite conta tentativas depois do fato e o estrago acontece já na
primeira leva.

A resposta é um semáforo: no máximo seis verificações ao mesmo tempo.

```python
VERIFICACOES_SIMULTANEAS = 6
ESPERA_NA_FILA_S = 2.0
_vagas = threading.Semaphore(VERIFICACOES_SIMULTANEAS)
```

Seis vezes 19 MiB dão cerca de 114 MiB de teto no pior caso, que cabe com
folga. Quem não consegue vaga em dois segundos leva `503` com
`Retry-After` — descartar carga cedo é o ponto inteiro desse código.

Agora a parte que quase ninguém percebe.

O semáforo é de `threading` e não de `asyncio`, porque o endpoint de
login é uma função comum (`def`) e não `async def`. Isso também é
deliberado: o psycopg é síncrono, e chamá-lo de dentro de uma função
`async` travaria o laço de eventos inteiro a cada consulta.

Só que o FastAPI executa funções `def` num **pool de threads
compartilhado, com 40 vagas**. E uma requisição parada esperando vaga no
semáforo continua ocupando a thread dela. Ou seja: uma rajada de logins
pode encher as 40 threads com requisições que não estão fazendo nada
além de esperar.

O que entra na fila atrás delas? Todas as outras funções `def` da
aplicação — inclusive a prova de vida.

```python
@app.get("/saude")
async def saude() -> dict[str, str]:
    return {"status": "ok", "ambiente": config.ambiente}
```

Trocar `def` por `async def` tira o `/saude` daquela fila: como ele não
faz I/O nenhum, roda direto no laço de eventos e nunca disputa thread com
ninguém. Sem isso, um pico de login estouraria o tempo do health check, o
orquestrador concluiria que a aplicação travou, e reiniciaria um processo
que estava apenas **ocupado** — matando de vez as requisições legítimas
que estavam na fila.

> **A prova de vida tem de ser o caminho mais barato do processo, e não
> pode compartilhar orçamento com o caminho mais caro.** É o mesmo
> raciocínio do Capítulo 2, que proibiu o `/saude` de consultar o banco,
> agora aplicado a um recurso menos visível: o pool de threads.

O `/saude/pronto` continua `def`, e está certo assim — ele consulta o
banco, então precisa mesmo de uma thread. Se ele entrar na fila num pico,
o efeito é tirar a instância do tráfego por um momento, que é
exatamente a reação correta para um readiness.

> **Nota de operação, para quando houver mais de um worker.** O semáforo
> vive no processo. Com N workers, o teto de memória do Argon2 vira
> N × 6 × 19 MiB, e o limite efetivo de verificações simultâneas vira
> N × 6. O número 6 foi escolhido para um processo só; subir o número de
> workers sem revisá-lo é reintroduzir o problema que ele resolve.

## Os experimentos

Todos rodados contra o ambiente local, com uma conta fictícia
(`ana@exemplo.com`) criada para isto e apagada no fim.

### O tempo não entrega se a conta existe

Primeiro, a linha de base desta máquina. O `curl` no Windows falando com
o Docker Desktop paga uns 200 ms só para estabelecer a conexão de
loopback, e é preciso descontar isso para enxergar o trabalho do
servidor:

```
$ curl -s -o /dev/null -w "dns=%{time_namelookup}  conexao=%{time_connect}  primeiro_byte=%{time_starttransfer}  total=%{time_total}\n" http://localhost:8000/saude
dns=0.000046  conexao=0.204845  primeiro_byte=0.207426  total=0.207522
```

Ou seja: `total - conexao` é o que o servidor gastou. No `/saude`, três
milissegundos. Agora os dois casos de falha, cinco medições cada, com a
tabela de tentativas esvaziada entre os blocos para o limite não
interferir:

```
e-mail inexistente:
  conexao=0.218381s  total=0.344227s
  conexao=0.218350s  total=0.457742s
  conexao=0.217816s  total=0.349346s
  conexao=0.214768s  total=0.346015s
  conexao=0.204427s  total=0.326796s

conta real, senha errada:
  conexao=0.209545s  total=0.346197s
  conexao=0.207697s  total=0.336102s
  conexao=0.207316s  total=0.336074s
  conexao=0.205793s  total=0.328320s
  conexao=0.214475s  total=0.341767s
```

Descontada a conexão, o servidor gastou entre 122 e 239 ms para o e-mail
inexistente e entre 122 e 138 ms para a conta real. As faixas se
sobrepõem, e a maior medição de todas é justamente do caso **sem** conta.
Não há o que ler aí.

Compare com o que seria sem o `_HASH_FALSO`: o caso sem conta custaria o
mesmo que o `/saude`, três milissegundos, contra os 130 do caso com
conta. Quarenta vezes mais rápido. Nenhuma estatística é necessária para
notar isso.

### Os três fracassos, lado a lado

```
--- 1. e-mail que nao existe ---
HTTP/1.1 401 Unauthorized
date: Fri, 25 Sep 2026 19:58:27 GMT
server: uvicorn
cache-control: no-store
content-length: 34
content-type: application/json

{"detail":"credenciais_invalidas"}
--- 2. conta real, senha errada ---
HTTP/1.1 401 Unauthorized
date: Fri, 25 Sep 2026 19:58:28 GMT
server: uvicorn
cache-control: no-store
content-length: 34
content-type: application/json

{"detail":"credenciais_invalidas"}
--- 3. conta desativada, senha CERTA ---
HTTP/1.1 401 Unauthorized
date: Fri, 25 Sep 2026 19:58:30 GMT
server: uvicorn
cache-control: no-store
content-length: 34
content-type: application/json

{"detail":"credenciais_invalidas"}
```

O terceiro caso enviou a senha **correta**. A única diferença entre as
três respostas é o `date`, que muda entre requisições e não carrega
informação sobre conta nenhuma.

### O cabeçalho forjado não escapa do limite

Este é o experimento que prova a defesa mais silenciosa da parte. Dez
tentativas, cada uma com um `X-Forwarded-For` diferente — exatamente o
que um atacante faria para não ser contado:

```
tentativa  1 com X-Forwarded-For: 203.0.113.1   -> 401
tentativa  2 com X-Forwarded-For: 203.0.113.2   -> 401
tentativa  3 com X-Forwarded-For: 203.0.113.3   -> 401
tentativa  4 com X-Forwarded-For: 203.0.113.4   -> 401
tentativa  5 com X-Forwarded-For: 203.0.113.5   -> 401
tentativa  6 com X-Forwarded-For: 203.0.113.6   -> 401
tentativa  7 com X-Forwarded-For: 203.0.113.7   -> 401
tentativa  8 com X-Forwarded-For: 203.0.113.8   -> 401
tentativa  9 com X-Forwarded-For: 203.0.113.9   -> 401
tentativa 10 com X-Forwarded-For: 203.0.113.10  -> 401

a decima primeira, com mais um endereco inventado:
HTTP/1.1 429 Too Many Requests
date: Fri, 25 Sep 2026 19:58:55 GMT
server: uvicorn
retry-after: 893
cache-control: no-store
content-length: 30
content-type: application/json

{"detail":"tentativas_demais"}
```

E a tabela conta o que realmente aconteceu:

```
$ docker compose exec db psql -U mii -d mii -c "SELECT ip, count(*) FROM tentativa_login GROUP BY ip;"
     ip     | count
------------+-------
 172.18.0.1 |    10
(1 row)
```

Dez endereços inventados, **um único endereço registrado**: o real. É
esse `GROUP BY` que separa a implementação correta da que funciona nos
testes e falha no ataque — na versão ingênua, esta consulta devolveria
dez linhas com contagem 1, e o `429` nunca teria aparecido.

O `retry-after: 893` também merece um olhar: a janela é de 900 segundos e
a tentativa mais antiga tinha sete segundos de vida. Não é um bloqueio
fixo, é uma janela deslizante.

### O bloqueio vale para senha certa, e não é um oráculo

Com o endereço já bloqueado:

```
$ curl -s -o /dev/null -w "status=%{http_code}  tempo=%{time_total}s\n" ... senha CERTA
status=429  tempo=0.211211s
```

Duas coisas aqui. A primeira: o bloqueio acontece **antes** de a senha
ser olhada, e é isso que impede o custo do Argon2 de ser usado contra
nós. A segunda está no tempo — `0,211s` contra os `0,340s` de um `401`
normal, e contra os `0,208s` do `/saude`. O `429` custa praticamente
nada: nenhum hash foi calculado, nenhum dos 19 MiB foi alocado.

E, com dez falhas registradas contra um e-mail inexistente, os dois casos
devolvem a mesma coisa:

```
conta que EXISTE, senha certa ...... status 429
conta que NAO existe ............... status 429
```

O `429` diz "você tentou demais". Não diz "você acertou um e-mail".

### O sucesso limpa por e-mail, não por endereço

Três falhas contra a conta real e três contra um e-mail inexistente, tudo
do mesmo endereço:

```
--- antes do login certo ---
     ip     |        email        | sucesso | count
------------+---------------------+---------+-------
 172.18.0.1 | ana@exemplo.com     | f       |     3
 172.18.0.1 | ninguem@exemplo.com | f       |     3
(2 rows)
```

Agora um login bem-sucedido como `ana@exemplo.com`:

```
--- depois do login certo da ana ---
     ip     |        email        | sucesso | count
------------+---------------------+---------+-------
 172.18.0.1 | ana@exemplo.com     | t       |     1
 172.18.0.1 | ninguem@exemplo.com | f       |     3
(2 rows)
```

As falhas daquela conta sumiram; as três do outro e-mail continuam lá,
contando para o mesmo endereço. Se o sucesso zerasse o IP, aquelas três
teriam sumido junto — e um atacante com conta própria teria um botão de
reset para o contador.

### A senha comprida não volta no erro

```
$ curl ... -d '{"email":"ana@exemplo.com","senha":"xxxx...200 caracteres..."}'
HTTP/1.1 422 Unprocessable Content
cache-control: no-store
content-length: 57
content-type: application/json

{"detail":[{"campo":["body","senha"],"tipo":"too_long"}]}
```

O erro diz **onde** e **de que tipo**, que é o que ajuda quem está
integrando, e não diz **o quê**. Sem o handler que remove o campo
`input`, o Pydantic devolveria os 200 caracteres digitados — e uma senha
de verdade, digitada com um caractere a mais por engano, voltaria no
corpo da resposta, de onde segue para o log de acesso do proxy e para
qualquer ferramenta de erro conectada.

### O corpo de 19 MB, antes e depois

Este experimento tem duas metades, e a primeira foi **provocada de
propósito**: o middleware de tamanho foi comentado temporariamente para
reproduzir o comportamento anterior à correção, e o arquivo foi
restaurado logo em seguida.

Sem o middleware:

```
=== memoria antes ===
mii-api  77.64MiB / 7.756GiB

=== enviando 19 MB, sem o middleware ===
HTTP/1.1 100 Continue

HTTP/1.1 422 Unprocessable Content
cache-control: no-store
content-length: 57
content-type: application/json

{"detail":[{"campo":["body","senha"],"tipo":"too_long"}]}
(enviados 19922982 bytes, 0.583522s)

=== memoria depois ===
mii-api  150.9MiB / 7.756GiB

 linhas_de_tentativa
---------------------
                   0
(1 row)
```

Leia devagar. Quase vinte milhões de bytes **subiram**. A memória do
container saltou de 77 para 150 MiB — setenta e três megabytes para um
corpo de dezenove, porque o JSON desserializado em Python custa bem mais
que os bytes que chegaram. E a tabela de tentativas ficou com **zero
linhas**: o `422` foi levantado antes de a função de login começar, e o
limitador mora dentro dela.

Um atacante repetiria isso indefinidamente, de um único endereço, sem
gastar uma tentativa e sem tocar em senha nenhuma, até o processo morrer
por falta de memória.

Com o middleware de volta:

```
=== memoria antes ===
mii-api  97.38MiB / 7.756GiB

=== enviando 19 MB ===
HTTP/1.1 413 Content Too Large
cache-control: no-store
content-length: 32
content-type: application/json

{"detail":"corpo_grande_demais"}
(enviados 0 bytes, 0.212253s)

=== memoria depois ===
mii-api  97.38MiB / 7.756GiB
```

**Zero bytes enviados**, e a memória não se moveu um dígito. O `curl`,
diante de um corpo grande, manda primeiro um `Expect: 100-continue` e
espera a licença do servidor; a licença não veio, e o corpo nunca saiu da
máquina do cliente. O middleware decidiu olhando só o `Content-Length`.

(As duas linhas de base diferem — 77 contra 97 MiB — porque o processo
havia acabado de reiniciar na primeira metade. O que importa é a
variação: setenta e três megabytes contra zero.)

E o caso sem `Content-Length`, que é o do `Transfer-Encoding: chunked`:

```
HTTP/1.1 411 Length Required
cache-control: no-store

{"detail":"informe_content_length"}
```

Recusar é o lado seguro: aceitar significaria ler para descobrir o
tamanho, que é exatamente o custo que se quer evitar.

### O pool sob rajada

Quarenta logins disparados em paralelo, contando as conexões da API no
PostgreSQL durante a rajada:

```
$ ( for i in $(seq 1 40); do curl ... & done; wait ) &
$ sleep 0.5; docker compose exec db psql -U mii -d mii -t -c "SELECT 'durante a rajada: ' || count(*) FROM pg_stat_activity WHERE datname='mii' AND application_name <> 'psql';"
 durante a rajada: 2

respostas da rajada:
     40 204
```

Quarenta requisições bem-sucedidas, **duas** conexões de banco. Sem o
pool, seriam quarenta conexões abertas e fechadas. E o número ficou baixo
porque a conexão só é segurada durante a consulta, nunca durante o
Argon2 — que é onde as requisições de fato passaram o tempo delas.

### O que o log registra, e o que ele não registra

```
mii-api  | 2026-09-25 20:05:33,044 INFO mii.login login_falha ip=172.18.0.1
mii-api  | 2026-09-25 20:05:33,810 INFO mii.login login_falha ip=172.18.0.1
mii-api  | 2026-09-25 20:05:34,390 INFO mii.login login_falha ip=172.18.0.1
mii-api  | 2026-09-25 20:05:34,966 INFO mii.login login_falha ip=172.18.0.1
mii-api  | 2026-09-25 20:05:35,541 INFO mii.login login_falha ip=172.18.0.1
mii-api  | 2026-09-25 20:05:36,100 INFO mii.login login_falha ip=172.18.0.1
mii-api  | 2026-09-25 20:05:36,659 INFO mii.login login_falha ip=172.18.0.1
mii-api  | 2026-09-25 20:05:37,228 INFO mii.login login_falha ip=172.18.0.1
mii-api  | 2026-09-25 20:05:37,803 INFO mii.login login_falha ip=172.18.0.1
mii-api  | 2026-09-25 20:05:38,393 INFO mii.login login_falha ip=172.18.0.1
mii-api  | 2026-09-25 20:05:38,868 WARNING mii.login login_bloqueado ip=172.18.0.1
```

A primeira daquelas dez tentativas usou um e-mail inexistente e as outras
nove uma conta real — e **não há como saber qual foi qual** lendo o log.
Isso é de propósito: registrar o e-mail tentado transformaria o arquivo de
log numa lista de endereços de terceiros, um vazamento secundário criado
pela própria defesa. A força bruta continua perfeitamente visível, porque
ela aparece no volume e no endereço, que é o que o log guarda.

Repare também que o bloqueio sobe para `WARNING` enquanto a falha isolada
fica em `INFO`. Errar a senha é normal; ser bloqueado, não.

### A suíte, agora com 34 testes

```
$ docker compose run --rm api pytest
collected 34 items

tests/test_config.py::test_url_do_banco_escapa_caracteres_especiais PASSED [  2%]
tests/test_config.py::test_a_senha_nao_aparece_ao_imprimir_a_configuracao PASSED [  5%]
tests/test_login.py::test_senha_certa_entra PASSED                       [  8%]
tests/test_login.py::test_os_tres_fracassos_sao_indistinguiveis PASSED   [ 11%]
tests/test_login.py::test_os_tempos_nao_entregam_se_a_conta_existe PASSED [ 14%]
tests/test_login.py::test_a_senha_nao_volta_no_erro_de_validacao PASSED  [ 17%]
tests/test_login.py::test_o_email_nunca_volta_na_resposta PASSED         [ 20%]
tests/test_login.py::test_falhas_demais_bloqueiam_o_endereco PASSED      [ 23%]
tests/test_login.py::test_cabecalho_forjado_nao_escapa_do_limite PASSED  [ 26%]
tests/test_login.py::test_corpo_grande_e_recusado_antes_de_ser_lido PASSED [ 29%]
tests/test_login.py::test_requisicao_sem_content_length_e_recusada PASSED [ 32%]
tests/test_login.py::test_os_tres_fracassos_tambem_tem_os_mesmos_cabecalhos PASSED [ 35%]
tests/test_rede.py::test_sem_proxy_declarado_o_cabecalho_e_ignorado PASSED [ 38%]
tests/test_rede.py::test_conexao_direta_vale_mesmo_havendo_proxy_declarado PASSED [ 41%]
tests/test_rede.py::test_vindo_do_proxy_o_cabecalho_e_respeitado PASSED  [ 44%]
tests/test_rede.py::test_le_da_direita_para_a_esquerda PASSED            [ 47%]
tests/test_rede.py::test_cabecalho_com_lixo_nao_derruba_e_nao_engana PASSED [ 50%]
tests/test_rede.py::test_cadeia_so_de_proxies_cai_para_a_conexao PASSED  [ 52%]
tests/test_rede.py::test_rede_invalida_na_configuracao_e_ignorada PASSED [ 55%]
...
============================== 34 passed in 9.72s ==============================
```

```
$ docker compose run --rm --no-deps api ruff check .
All checks passed!

$ docker compose run --rm --no-deps api mypy
Success: no issues found in 16 source files
```

Vale repetir o que a Parte 4 já dizia, porque aqui a coisa fica literal:
**cada teste de `test_login.py` corresponde a um ataque concreto.** Se
`test_cabecalho_forjado_nao_escapa_do_limite` quebrar, o limite de
tentativas deixou de existir — e o nome do teste diz isso sem ninguém
precisar abrir o arquivo.

## Armadilhas desta parte

Todas aconteceram de verdade.

**`PoolClosed: pool has already been opened/closed and cannot be
reused`.** Onze testes quebraram de uma vez quando o pool entrou. A causa
é que cada teste abria o seu próprio `TestClient`, e o `with` do
`TestClient` dispara o ciclo de vida da aplicação — ou seja, abre e fecha
o pool. Um pool do psycopg não pode ser reaberto depois de fechado.
Reproduzido em duas linhas:

```
$ docker compose run --rm -T api python -
primeiro cliente: 200
Traceback (most recent call last):
  File "<stdin>", line 7, in <module>
  File "/usr/local/lib/python3.13/site-packages/starlette/testclient.py", line 517, in __enter__
    portal.call(self.wait_startup)
  ...
  File "/app/app/banco.py", line 72, in abrir_pool
    _pool.open()
  File "/usr/local/lib/python3.13/site-packages/psycopg_pool/base.py", line 133, in _check_open
    raise PoolClosed("pool has already been opened/closed and cannot be reused")
psycopg_pool.PoolClosed: pool has already been opened/closed and cannot be reused
```

A correção — `@pytest.fixture(scope="session")` — parece otimização e não
é. Ela é o teste passando a refletir a realidade: **pool é recurso do
processo, não da requisição.** Em produção ele abre uma vez na subida e
fecha uma vez no encerramento, e é exatamente isso que o escopo de sessão
reproduz. O escopo de função estava modelando um arranjo que não existe
em lugar nenhum.

O efeito colateral disso é que os testes passaram a compartilhar banco, e
daí nasceram as fixtures `limpar_tentativas` e `usuario`, que limpam
antes e depois. Sem elas, a **ordem** dos testes passaria a importar — e
teste cuja aprovação depende da ordem é teste que falha sozinho um dia,
sem ninguém ter mexido em nada.

**O comentário que descrevia uma proteção que não existia.** Esta é a
mais instrutiva do capítulo, e ela não foi encontrada por um teste nem
por uma ferramenta: foi encontrada porque alguém foi medir.

O docstring do modelo `Credenciais` afirmava que o `max_length` da senha
impedia a API de "ler e processar megabytes por tentativa". A frase é
plausível, soa técnica, e **era falsa**. A ordem real dos acontecimentos
numa requisição é esta:

```
Starlette lê o corpo inteiro do socket
  -> desserializa o JSON inteiro em memória
    -> o Pydantic valida o max_length
      -> só então a função de login começa a rodar
```

O `max_length` entra no terceiro passo. Quando ele reprova a senha, o
corpo inteiro **já está na memória há muito tempo**. Ele protege o hash
de receber lixo; não protege um byte do custo de ler.

E há a consequência que ninguém tinha visto: como o `422` é levantado
**antes** de a função entrar, ele passa por fora do limite de tentativas,
que mora dentro dela. Era o tal caminho de saída antecipada **acima** do
código — e o comentário "não há nenhum `return` antecipado", escrito com
todo cuidado três linhas abaixo, não o cobria, porque ele fala do que
enxerga.

Medido: 19 MB lidos, `422` devolvido, memória +73 MiB, **zero linhas** na
tabela de tentativas. O experimento está acima.

A correção foi o middleware que decide pelo `Content-Length`, antes de
qualquer leitura. A lição é maior que ela:

> **Um comentário que descreve uma proteção sem que alguém tenha medido é
> um palpite com aparência de garantia.** E é pior que a ausência de
> comentário, porque o próximo leitor — inclusive você — vai confiar nele
> e parar de procurar.

É a mesma família da armadilha da Parte 4, em que o docstring de
`conferir()` prometia "nunca levanta exceção" e o primeiro teste provou
que levantava. Duas vezes seguidas, o defeito estava numa frase em
português que ninguém tinha conferido.

**O `Cache-Control` que sumia em todo caminho de `raise`.** O FastAPI
permite injetar um objeto `Response` na função e escrever cabeçalhos
nele. A pegadinha é que **esse objeto só é aplicado quando a função
retorna**. Num `raise HTTPException(...)`, o FastAPI monta uma resposta
nova e descarta tudo o que foi escrito ali.

Resultado: o `resposta.headers["Cache-Control"] = "no-store"` da primeira
linha valia no sucesso e desaparecia nos três caminhos de falha. Por isso
o cabeçalho passou a ir também dentro da própria `HTTPException`:

```python
return HTTPException(
    status_code=401,
    detail="credenciais_invalidas",
    headers={"Cache-Control": "no-store"},
)
```

Hoje isso é inofensivo — ninguém guarda em cache um `POST` com `401`. O
motivo de corrigir agora é a Parte 6: o `Set-Cookie` da sessão vai ser
posto naquele mesmo objeto `Response`, e todo caminho de `raise` o
jogaria fora **em silêncio**. Melhor aprender a regra enquanto ela não
custa nada.

**Trabalho acessório com poder de veto sobre a autenticação.** A limpeza
da tabela de tentativas roda no fim do login bem-sucedido, e na primeira
versão rodava desprotegida. Pense no que isso significa: um erro
qualquer naquela linha — um *deadlock* de banco, um *timeout*, uma
migração acontecendo ao mesmo tempo — transformaria em `500` um login que
**já tinha dado certo**.

```python
try:
    tentativas.limpar_antigas()
except Exception:
    registro.warning("limpeza_de_tentativas_falhou", exc_info=False)
```

O princípio vale muito além daqui: **trabalho acessório posto depois da
decisão principal não pode ter poder de veto sobre ela.** Na parte da
sessão, o mesmo defeito significaria autenticar a pessoa e não entregar o
cookie — o pior dos dois mundos.

**Declarar a rede inteira do Compose como proxy confiável.** Não chegou a
acontecer porque o campo nasceu vazio, mas é a forma mais provável de
estragar o `rede.py` depois. `172.18.0.0/16` funciona de primeira e
entrega a **qualquer container** do projeto o poder de forjar o
`X-Forwarded-For`. O CIDR deve ser o mais estreito que resolver.

## Em resumo

- Autenticar e manter sessão são dois problemas. Misturá-los é como se
  erram os dois.
- A mensagem genérica não protege nada se o cronômetro responde. O hash
  descartável iguala os tempos — e precisa ser gerado na subida, para
  herdar sempre os parâmetros atuais.
- Cada saída antecipada da função é um relógio. E há caminhos de saída
  **acima** do seu código: a validação do corpo é um deles.
- Os três fracassos têm de ser idênticos em status, corpo, cabeçalhos e
  tempo. Conta inativa inclusive — sobretudo ela.
- O limite por endereço conta também as tentativas contra e-mail
  inexistente; é isso que impede o `429` de virar um oráculo de
  enumeração.
- Limite por conta é uma arma que pode ser apontada para o dono. Teto
  alto, janela curta.
- Sucesso apaga as falhas daquele e-mail, nunca as daquele endereço.
- Confiar no `X-Forwarded-For` sem restringir a origem anula o limite de
  tentativas — e funciona perfeitamente nos testes.
- Pool de conexões transforma "banco esgotado" em "requisição na fila". E
  a conexão nunca fica segurada durante o hash.
- O `/saude` é `async def` porque a prova de vida não pode disputar o
  pool de threads com o caminho mais caro do processo.
- Um comentário que descreve uma proteção sem que alguém tenha medido é
  um palpite com aparência de garantia.

---

Anterior: [Parte 4 — A tabela de usuários e as migrações](04-a-tabela-de-usuarios-e-as-migracoes.md)

Próximo: [Parte 6 — A sessão, o cookie e o CSRF](06-a-sessao-o-cookie-e-o-csrf.md)
