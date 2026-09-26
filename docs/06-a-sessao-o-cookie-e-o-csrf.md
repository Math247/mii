# Parte 6 — A sessão, o cookie e o CSRF

> O que esta parte entrega: o sistema passa a **lembrar** de quem entrou.
> Um token sorteado, que o banco nunca vê em claro, viajando num cookie
> que o JavaScript não consegue ler; um logout que revoga do lado do
> servidor; e uma sessão que cai sozinha quando a senha muda, quando a
> conta é desativada ou quando as doze horas acabam.

## O problema que existia

A Parte 5 terminou com um endpoint que dizia sim ou não — e esquecia. O
`204` chegava, a pessoa estava autenticada, e a requisição seguinte
chegava tão anônima quanto a primeira. Não havia segunda tela possível:
qualquer endereço protegido que existisse a partir dali não teria como
saber quem estava do outro lado.

O jeito ingênuo de resolver isso é não resolver: mandar e-mail e senha em
**toda** requisição, que é o que a autenticação HTTP básica faz. Vale
olhar de perto por que isso é ruim, porque o motivo explica o formato da
solução.

A senha passaria a viajar a cada clique, e não uma vez por dia — cada
viagem é uma chance a mais de vazar, num log de proxy mal configurado,
num cabeçalho gravado por engano, numa rede hostil. O navegador teria de
guardá-la em algum lugar para reenviá-la, o que significa a senha em
claro na memória do cliente durante a sessão inteira. E, pior de tudo
neste projeto: cada requisição pagaria os 140 ms e os 19 MiB do Argon2
que a Parte 4 escolheu de propósito, transformando a navegação normal no
mesmo perfil de carga de um ataque de força bruta — o limite de
tentativas deixaria de conseguir distinguir os dois.

A saída é trocar a senha, uma vez, por uma credencial de vida curta que
não seja a senha. É isso que esta parte constrói.

## Autenticar e lembrar são dois problemas

A Parte 5 já tinha anunciado esta separação, e vale retomá-la de um
ângulo diferente agora que a segunda metade existe.

Do momento em que o token de sessão nasce, **ele é a credencial**. Quem o
tiver entra sem senha, sem passar pelo limite de tentativas, sem disparar
alarme nenhum, sem que o Argon2 seja chamado uma única vez. Todas as
defesas caras da parte anterior ficam para trás — elas guardam a porta da
frente, e o token é uma cópia da chave.

É por isso que, em alguns pontos, a sessão tem regras **mais duras** que
a própria senha. A senha pode ser lembrada por um ser humano; o token
não precisa ser lembrado por ninguém, então pode ter 256 bits. A senha
vive até alguém trocá-la; o token morre em doze horas, faça-se o que
fizer.

E os ataques mudam completamente de natureza. Contra a senha, o atacante
**adivinha**. Contra a sessão, ele **usa**: rouba um token que já é
válido, ou faz o navegador da vítima mandar uma requisição que ela nunca
quis. Em nenhum dos dois casos ele precisa acertar uma senha.

## O token: sorteado, e o banco guarda só o hash

```python
def gerar_token() -> str:
    return secrets.token_urlsafe(32)
```

Uma linha, e quatro decisões dentro dela.

**`secrets`, nunca `random`.** O módulo `random` do Python é um gerador
pseudoaleatório voltado para simulação: observando algumas saídas, dá
para reconstruir o estado interno e prever todas as próximas. O
`secrets` usa o gerador criptográfico do sistema operacional. A
diferença não aparece em teste nenhum — as duas listas de valores parecem
igualmente aleatórias a olho nu.

**Nunca o id do usuário.** Se o cookie carregasse `usuario=1`, forjar uma
sessão seria digitar `usuario=2`. Parece óbvio escrito assim, e é
exatamente o que acontece quando alguém resolve "simplificar" um cookie
de sessão.

**Nunca um UUID.** UUID carrega estrutura, e algumas versões carregam
tempo e endereço de máquina. É um identificador, não um segredo, e a
diferença entre as duas coisas é a origem de muita falha.

**32 bytes, ou 256 bits.** Para adivinhar um token por tentativa e erro,
seria preciso percorrer um espaço de 2^256. Não há hardware, tempo nem
energia para isso — e é por esse motivo que o token **não precisa de
limite de tentativas próprio**, enquanto a senha precisa.

### O hash rápido aqui é o certo, e isso não contradiz o Argon2

Esta é a parte que confunde, porque a Parte 4 passou páginas defendendo
um hash deliberadamente caro e agora o mesmo projeto usa SHA-256, que é
rápido.

Não há contradição, e a razão cabe numa frase: **o que justifica um hash
caro é entropia baixa, não "ser segredo".**

|                        | Senha (Parte 4)                  | Token de sessão (aqui)              |
| ---------------------- | -------------------------------- | ----------------------------------- |
| De onde vem            | da cabeça de uma pessoa          | sorteada pelo sistema operacional   |
| Entropia               | baixa, e concentrada em padrões  | 256 bits, uniformes                 |
| O ataque offline       | testar bilhões de palpites prováveis | não existe: não há palpite provável |
| Hash usado             | Argon2id, 19 MiB, ~140 ms        | SHA-256, microssegundos             |
| Quantas vezes roda     | uma por login                    | **uma por requisição autenticada**  |
| O que o hash precisa   | encarecer cada palpite           | apenas ser irreversível             |

O Argon2 existe para tornar cada tentativa cara, porque o atacante que
rouba uma tabela de senhas vai testar as prováveis primeiro — `123456`,
o nome do cachorro, a data de nascimento. Contra 256 bits sorteados não
existe "provável": a lista de palpites é o universo inteiro, e
encarecê-la em mil vezes não muda nada, porque mil vezes infinito ainda
é inviável.

Já a última linha da tabela é o argumento prático. Esse hash roda em
**toda** requisição autenticada. Se ele custasse 140 ms e 19 MiB, cada
clique na tela pagaria o preço do login — e uma pessoa navegando viraria
uma carga indistinguível de um ataque.

O que continua valendo é o que vai para o banco: **o hash, nunca o
token**. Se a tabela `sessao` vazar, o atacante fica com uma lista de
SHA-256 de valores de 256 bits sorteados, e não há o que fazer com isso.
Se guardássemos o token cru, vazar aquela tabela seria entregar todas as
sessões abertas prontas para uso — e o dono jamais saberia, porque nada
no sistema mudaria.

Há um terceiro benefício, mais discreto, e ele reaparece adiante: procurar
pelo hash num índice `UNIQUE` significa que **não comparamos segredo byte
a byte em Python**. O banco resolve isso numa busca de índice, e a
comparação que sobraria — a que vazaria tempo — simplesmente não é
escrita.

## Cada atributo do cookie responde a um ataque

O cookie de sessão sai assim:

```python
resposta.set_cookie(
    COOKIE_SESSAO, token,
    max_age=segundos, httponly=True, secure=True,
    samesite="strict", path="/",
)
```

Não há um atributo aí que seja enfeite. Cada um corta um ataque
específico, e faltar qualquer um deles é silencioso — o sistema continua
funcionando exatamente igual.

| Atributo                  | O ataque que ele corta                | O que acontece sem ele                                                    |
| ------------------------- | ------------------------------------- | ------------------------------------------------------------------------- |
| `HttpOnly`                | XSS **copiando** a sessão             | um script injetado exporta o token e o atacante entra de onde quiser, depois |
| `Secure`                  | escuta na rede                        | uma única requisição em HTTP entrega a sessão inteira                     |
| `SameSite=Strict`         | CSRF                                  | o navegador anexa o cookie em requisição nascida em outro site            |
| `Path=/`, sem `Domain`    | vazamento para subdomínio             | o cookie passa a valer para `qualquer.coisa.dominio`                      |
| prefixo `__Host-`         | subdomínio **plantando** um cookie    | um subdomínio define cookie para o domínio principal                      |
| `Max-Age`                 | sessão eterna no cliente              | o navegador guardaria o token além do prazo que o servidor reconhece      |

Três deles merecem mais do que uma linha.

### `HttpOnly` não impede o XSS — impede que ele leve a sessão embora

A distinção é fina e importa muito. Com `HttpOnly`, um script injetado na
página **ainda consegue agir**: ele está dentro da origem do Mii, o
navegador anexa o cookie nas requisições que ele disparar, e ele faz o que
a pessoa logada faria.

O que ele não consegue é **copiar** o token para fora. E isso muda a
natureza do estrago: sem `HttpOnly`, o atacante recebe a chave e usa
quando quiser, do computador dele, por doze horas, mesmo depois de a
vítima fechar tudo. Com `HttpOnly`, o ataque existe só enquanto a página
comprometida estiver aberta, e não sobrevive a um `F5`.

### `Secure` fica ligado em desenvolvimento também

A tentação é desligá-lo enquanto se trabalha em `http://localhost`. Não é
preciso: os navegadores tratam `localhost` como **contexto seguro** e
enviam cookies `Secure` mesmo em HTTP. E não se deve, por um motivo que
não é técnico — **flag que alguém desliga "só em dev" é flag que um dia
vai para produção desligada**, e o dia em que isso acontece ninguém
percebe, porque tudo continua funcionando.

O preço dessa decisão é uma armadilha real, que custou tempo e está na
seção própria mais adiante: clientes HTTP que não são navegadores não
abrem exceção para `localhost`.

### `__Host-` é o navegador auditando a nossa configuração

```python
COOKIE_SESSAO = "__Host-sessao"
COOKIE_CSRF = "__Host-csrf"
```

O prefixo não é convenção de nomenclatura: é uma regra que o navegador
aplica. Um cookie cujo nome começa com `__Host-` só é aceito se vier com
`Secure`, com `Path=/` e **sem** atributo `Domain`. Se algum desses
faltar, o navegador descarta o `Set-Cookie` inteiro.

Ou seja: escolhemos o nome do cookie e ganhamos de graça um fiscal
externo conferindo, a cada resposta, que não esquecemos de nenhum dos
três. É o caso raro de uma verificação que não custa linha de código
nenhuma.

O que ele compra em segurança são duas coisas. Sem `Domain`, o cookie é
*host-only*: ele vale para `mii.exemplo` e não vaza para
`blog.mii.exemplo`. E — a parte que volta a importar na seção de CSRF —
**nenhum subdomínio consegue definir** um cookie com esse prefixo para o
domínio principal.

### O cookie é persistente, e isso é um preço aceito

O `max_age` faz dele um cookie **persistente**: ele sobrevive a fechar o
navegador. A alternativa seria omitir o prazo, e aí o cookie morreria ao
fim da sessão do navegador.

A consequência merece ser dita em voz alta: num computador compartilhado,
a janela de exposição é de **doze horas**, não "até fechar a aba". Quem
sentar naquela máquina depois pode estar logado.

Foi escolhido assim porque o uso real do sistema é montar a escala do mês
em casa, possivelmente em várias sessões de trabalho na mesma noite, e
pedir a senha a cada reabertura de navegador é o tipo de atrito que faz a
pessoa escolher uma senha pior. Mas é um preço, não um detalhe — e o dia
em que houver várias pessoas usando o sistema, ele merece ser reavaliado.

O `max_age` também **não é a autoridade**. Quem decide se a sessão vale é
o `expira_em` no banco; o prazo no cookie é uma conveniência para o
cliente não ficar mandando um token morto. Um cookie editado à mão para
durar um ano continua sendo recusado na primeira consulta.

## A confusão mais comum da área: `httpOnly` não protege contra CSRF

Esta seção existe porque a frase "meu cookie é `httpOnly`, então estou
protegido contra CSRF" é dita o tempo todo, e está errada.

O ataque, em uma frase: você está logado no Mii; abre outra aba, num site
qualquer, que contém um formulário escondido apontando para
`https://mii/api/algo-destrutivo` e que se envia sozinho. **O navegador
anexa o seu cookie de sessão**, porque ele anexa cookies por *destino*,
não por *quem pediu*. O servidor recebe uma requisição perfeitamente
autenticada que você nunca quis fazer.

Leia de novo a parte que importa: **o atacante não precisa ler nada.**
Ele não vê o seu cookie, não vê a resposta, não sabe se deu certo. Ele só
precisa que a requisição saia com o seu cookie anexado — e quem faz esse
favor é o seu próprio navegador.

Daí a ironia. O `httpOnly` protege o cookie de ser **lido** por
JavaScript. Contra um ataque que nunca lê o cookie, ele é simplesmente
irrelevante.

|                          | XSS                                  | CSRF                                       |
| ------------------------ | ------------------------------------ | ------------------------------------------ |
| Onde o código dele roda  | dentro da **sua** origem             | em **outra** origem                        |
| Ele lê o cookie?         | só se não for `HttpOnly`             | **nunca**                                  |
| Ele lê a resposta?       | sim                                  | não                                        |
| Ele precisa de quê?      | injetar script na sua página         | que você esteja logado e visite a página dele |
| O que corta              | escapar saída, CSP, `HttpOnly`       | `SameSite`, token de duplo envio           |

São dois problemas diferentes, com duas defesas diferentes. Confundi-los
leva a um sistema que tem metade da proteção e acha que tem toda.

## O duplo envio, e por que ele funciona

Contra CSRF há duas camadas aqui.

**A primeira é o `SameSite=Strict`**, e ela é do navegador: ele
simplesmente não anexa o cookie numa requisição que nasceu de outro site.
Isso já corta o ataque descrito acima, inteiro.

O preço do `Strict` (em vez do `Lax`) é que **a primeira navegação vinda
de fora chega sem cookie**. Se um dia houver um link para o Mii numa
mensagem, quem clicar vai ver a tela de login mesmo estando logado; basta
recarregar. Num sistema em que ninguém chega por link externo — a pessoa
digita o endereço ou usa um favorito — isso é um preço pequeno por uma
defesa que não depende de mais nada.

**A segunda camada é o duplo envio**, e ela existe porque a primeira
depende inteiramente do navegador de quem usa. Um navegador antigo, uma
extensão que interfira, uma configuração incomum, e a única defesa some
sem que nada acuse. Defesa em profundidade é não depender de uma peça só.

O mecanismo: junto da sessão, o servidor define um **segundo cookie,
legível por JavaScript de propósito**, com um valor sorteado. O front lê
esse valor e o repete num cabeçalho `X-CSRF-Token`. O servidor exige que
os dois batam.

```python
def confere(do_cookie: str | None, do_cabecalho: str | None) -> bool:
    if not do_cookie or not do_cabecalho:
        return False
    return hmac.compare_digest(do_cookie, do_cabecalho)
```

Por que isso funciona: o site atacante consegue **provocar** a
requisição, mas não consegue **ler** o cookie do Mii para descobrir o que
pôr no cabeçalho — a política de mesma origem do navegador impede que
código de um site leia cookies de outro. Ele mandaria o cookie (que o
navegador anexa sozinho) sem o cabeçalho correspondente, e a requisição
morre.

Repare no desconforto aparente: o cookie de CSRF é o único do projeto que
**não** é `HttpOnly`. Marcá-lo como `HttpOnly` quebraria a proteção
inteira — e de um jeito que pareceria mais seguro, que é a pior espécie
de erro.

### E é aqui que o `__Host-` volta

Sem o prefixo, o duplo envio tem uma quebra clássica. Se qualquer
subdomínio — um blog, um ambiente de teste, um serviço hospedado por
terceiro em `algo.mii.exemplo` — conseguir definir um cookie chamado
`csrf` para o domínio principal, o atacante controla **o cookie e o
cabeçalho ao mesmo tempo**. Ele planta o par que ele escolheu, e a
comparação bate.

O `__Host-` fecha isso na raiz: subdomínio não consegue definir cookie com
esse prefixo para o pai. Um detalhe de nomenclatura que é, na verdade, o
que sustenta a segunda camada.

### `compare_digest`: a única comparação de segredo escrita à mão

O `==` de strings em Python **para no primeiro byte diferente**. Um valor
cujo começo está certo demora mensuravelmente mais que um que erra logo
de cara. Medindo com paciência, um atacante descobre o token posição por
posição — algumas centenas de tentativas por caractere, em vez do espaço
inteiro. O `hmac.compare_digest` percorre sempre o comprimento todo.

Vale reparar em quantas comparações de segredo existem neste projeto:
**três, e duas delas foram evitadas em vez de escritas com cuidado.** A
da senha mora dentro da biblioteca do Argon2, que já faz a comparação em
tempo constante. A do token de sessão foi evitada de propósito,
procurando pelo hash num índice do banco. Sobrou esta.

> A regra geral que sai daqui: **quando você se pegar escrevendo `==`
> entre dois segredos, pare.** Ou existe uma biblioteca que já faz a
> comparação, ou existe um jeito de não comparar — e só em último caso é
> `compare_digest`.

### Por que o `GET` não exige token

A exigência de CSRF só vale para métodos que mudam estado. Um `GET` não
deveria alterar nada, e exigir o token nele quebraria a navegação normal
sem trazer proteção nenhuma.

Isso é menos uma escolha e mais uma dívida com uma regra antiga do HTTP:
**`GET` não altera**. Ela costuma ser tratada como detalhe estético e é
uma regra de segurança — o dia em que alguém escrever um `GET
/api/apagar/42` neste projeto, essa rota nasce fora da proteção de CSRF, e
nada vai avisar.

## Fixação de sessão, e por que ela não existe aqui

Um ataque que só aparece em sistemas que criam a sessão cedo demais.

O padrão vulnerável é este: o sistema cria uma sessão para **toda**
visita, mesmo anônima, e no login apenas "promove" aquela sessão a
autenticada. O atacante então faz o trabalho pesado sozinho — consegue um
identificador de sessão, planta-o no navegador da vítima (por um link com
o id na URL, por um cookie definido a partir de um subdomínio, por um
XSS), e espera. Quando ela faz login, **o identificador que ele já conhece
passa a valer como autenticado**. Ele nunca soube a senha e está dentro.

A defesa não é detectar nada: é fazer o token nascer **depois** da
verificação de credenciais, sorteado, sem relação nenhuma com o que
existia antes.

```python
def criar(usuario_id: int, ip: Endereco) -> str:
    token = gerar_token()
    ...
```

Como o token nasce dentro desta função, que só é chamada depois de a
senha conferir, não há nada a plantar e nada a promover. O ataque perde o
ponto de apoio, em vez de ser bloqueado — e defesa que elimina a
possibilidade é sempre melhor que defesa que reconhece a tentativa.

O efeito visível disso é modesto: dois logins seguidos produzem tokens
diferentes, e o antigo continua valendo (o experimento mostra os dois).
Sessões simultâneas são desejáveis — computador e celular ao mesmo tempo
— e quem quiser derrubar todas tem o `revogar_todas`.

## A validação numa consulta só

```sql
SELECT s.id, u.id, u.nome, u.papel
FROM sessao s
JOIN usuario u ON u.id = s.usuario_id
WHERE s.token_hash = %s
  AND s.revogada_em IS NULL
  AND s.expira_em > now()
  AND u.ativo = true
  AND s.criada_em > u.senha_alterada_em
```

Cinco condições, uma consulta, nenhum caminho mais curto para nenhum
caso. Isso é de propósito: se "o token não existe" voltasse mais rápido
que "o token expirou", a diferença de tempo diria ao atacante que um
token que ele tem **já existiu** — o que é informação, e informação que
ele não deveria ter.

As duas primeiras condições são o básico de qualquer sessão. A terceira é
o prazo. Valem duas palavras sobre a quarta e um parágrafo inteiro sobre
a quinta.

**`u.ativo = true` é verificado a cada requisição, não só no login.** Se
fosse só no login, desativar uma conta não derrubaria ninguém: a pessoa
continuaria trabalhando até a sessão expirar sozinha, o que pode ser doze
horas depois. Conta desativada que continua entrando não está desativada.

**`s.criada_em > u.senha_alterada_em` é a coluna da Parte 4 finalmente
trabalhando.** Ela foi criada sem uso nenhum, com um comentário
explicando por que existia, e este é o momento em que ela ganha função.

O cenário que ela cobre é o pior dia possível: a senha vaza, alguém entra
na conta, o dono percebe e **troca a senha**. Sem esta condição, a sessão
que o atacante já tinha aberto continuaria valendo — porque trocar senha
não toca em cookie nenhum. Ele seguiria dentro do sistema **depois** da
correção, enquanto a pessoa acredita ter resolvido o problema. É o
desfecho mais cruel de um incidente: a vítima para de procurar.

> Vale notar o que isso custou. A coluna foi criada na Parte 4, meses
> antes de existir uma sessão para invalidar, por um raciocínio simples:
> **acrescentar coluna a uma tabela vazia é grátis; acrescentar a uma
> tabela em uso é outra migração, com janela e risco.** É a "última hora
> barata" do índice deste caderno, e aqui ela se pagou.

### O custo, e a alternativa que não foi escolhida

Cada requisição autenticada faz uma consulta indexada. É barato, mas não
é zero, e existe uma alternativa popular que custaria zero: um token
**autocontido**, que carrega dentro de si quem é a pessoa e até quando
vale, assinado pelo servidor — um JWT, tipicamente.

A troca é direta e desfavorável aqui. O token autocontido dispensa a
consulta porque o servidor não guarda nada; e é exatamente por não
guardar nada que **ele não sabe revogar**. Um logout não invalidaria
coisa alguma, desativar a conta não derrubaria ninguém, e trocar a senha
não expulsaria o atacante — as três coisas que esta parte inteira existe
para garantir. As soluções usuais para isso terminam em manter uma lista
de tokens revogados no servidor, que é uma consulta por requisição com
passos a mais.

Um índice `UNIQUE` sobre 64 caracteres, consultado uma vez por
requisição, é um preço que este sistema paga sem pestanejar.

## O logout revoga no servidor

```python
UPDATE sessao SET revogada_em = now()
WHERE token_hash = %s AND revogada_em IS NULL
```

Apagar o cookie do navegador é cosmético, e vale insistir no porquê: quem
já copiou o valor continua com ele. Um cookie apagado de um lado não
invalida nada do outro. Se o logout só limpasse o navegador, ele seria
teatro — e teatro particularmente perigoso, porque a pessoa acha que
saiu.

A rota faz as duas coisas, e só a primeira conta. Três decisões nela:

**Exige CSRF.** Um site atacante que force o seu logout é um aborrecimento
pequeno, mas é o mesmo mecanismo que, noutra rota, seria estrago grande.
A regra vale para tudo que muda estado, sem exceção por tamanho do
estrago — abrir exceção é como se perde a regra.

**Não exige sessão válida.** Quem tem uma sessão já expirada precisa
conseguir limpar os cookies. Exigir sessão aqui deixaria a pessoa presa
mandando um token morto a cada requisição.

**Responde `204` sempre**, inclusive quando não havia sessão nenhuma.
Um logout que informasse "não havia o que encerrar" diria a um atacante se
o token que ele tem já valeu algum dia. É a mesma disciplina de resposta
genérica da Parte 5, agora numa rota que parece inofensiva.

Ao lado dele existe o `revogar_todas`, que ainda não tem rota. Ele existe
por um motivo de operação: **é a função que se precisa ter antes de
precisar dela.** No dia em que alguém desconfiar que a conta foi
comprometida, a pergunta é "como eu tiro todo mundo de lá agora", e
escrever isso na pressa, com o incidente em curso, é a pior hora possível.

## Os experimentos

Todos rodados contra o ambiente local, com uma conta fictícia
(`ana@exemplo.com`) criada para isto e apagada no fim. Os tokens que
aparecem abaixo são de sessões já revogadas e de uma conta que não existe
mais.

### 1. O fluxo completo

Rodado com o cliente de teste do FastAPI, que fala com a aplicação em
memória:

```
$ POST /api/login
-> 204 No Content

$ GET /api/eu
-> 200 {"nome":"Ana","papel":"administrador"}

$ POST /api/logout   (sem o cabecalho X-CSRF-Token)
-> 403 {"detail":"csrf_invalido"}

$ GET /api/eu        (continua logada?)
-> 200

$ POST /api/logout   (com o X-CSRF-Token copiado do cookie)
-> 204
   set-cookie: __Host-sessao=""; expires=Fri, 25 Sep 2026 20:54:14 GMT; HttpOnly; Max-Age=0; Path=/; SameSite=strict; Secure
   set-cookie: __Host-csrf=""; expires=Fri, 25 Sep 2026 20:54:14 GMT; Max-Age=0; Path=/; SameSite=strict; Secure

$ GET /api/eu        (depois do logout)
-> 401 {"detail":"nao_autenticado"}
```

Três coisas para reparar. O `403` do logout sem cabeçalho **não derruba a
sessão** — a requisição seguinte ainda é `200`, porque a recusa foi "você
não provou que quis isso", não "você não é ninguém". O apagamento dos
cookies é um `Set-Cookie` com valor vazio e `Max-Age=0`, que carrega
`Secure` e `Path=/` — sem eles o navegador rejeitaria o `__Host-` e o
cookie ficaria no lugar, em silêncio. E o `401` final vem de uma sessão
revogada no banco, não de um cookie ausente.

### 2. Os atributos reais do `Set-Cookie`

Agora pelo `curl`, para ver o cabeçalho como ele sai pela rede:

```
$ curl -s -i -X POST http://localhost:8000/api/login \
    -H "Content-Type: application/json" \
    -d '{"email":"ana@exemplo.com","senha":"uma frase-senha da ana"}'
HTTP/1.1 204 No Content
date: Fri, 25 Sep 2026 20:54:46 GMT
server: uvicorn
content-type: application/json
cache-control: no-store
set-cookie: __Host-sessao=30ExByzEuxSaEpxDzmHjbWIHNWDTEh2QG56NLPKOldw; HttpOnly; Max-Age=43200; Path=/; SameSite=strict; Secure
set-cookie: __Host-csrf=moxb8E_HAPs1BuVGaz74vw; Max-Age=43200; Path=/; SameSite=strict; Secure
```

Os dois cookies, lado a lado, com a única diferença que importa: o de
sessão tem `HttpOnly`, o de CSRF **não** — e isso é exigência do
mecanismo, não descuido. `Max-Age=43200` são as doze horas. Nenhum dos
dois tem `Domain`, e os dois têm `Path=/`: é o que o prefixo `__Host-`
obriga.

O `cache-control: no-store` na mesma resposta é herança da Parte 5, e
agora ele tem uma função concreta: impedir que um cache intermediário
guarde uma resposta que carrega um `Set-Cookie`.

### 3. O banco guarda o hash, não o token

```
$ docker compose exec db psql -U mii -d mii -c "SELECT s.token_hash, s.expira_em, s.revogada_em, s.ip FROM sessao s JOIN usuario u ON u.id = s.usuario_id WHERE u.email = 'ana@exemplo.com';"
                            token_hash                            |           expira_em           | revogada_em |     ip
------------------------------------------------------------------+-------------------------------+-------------+------------
 0a44fbdfc4fa5e06f3ef55e309210f74d33af8f724a4e0feef06cdb36f526dd2 | 2026-09-26 08:54:47.261016+00 |             | 172.18.0.1
(1 row)

$ python -c "import hashlib; print(hashlib.sha256(token.encode()).hexdigest())"
0a44fbdfc4fa5e06f3ef55e309210f74d33af8f724a4e0feef06cdb36f526dd2
```

O valor no cookie era `30ExByzEuxSaEpxDzmHjbWIHNWDTEh2QG56NLPKOldw`. O
valor no banco é outro, tem 64 caracteres, e é exatamente o SHA-256 do
primeiro. A relação funciona só numa direção: de posse da linha do banco,
não há como voltar ao cookie.

### 4. Dois logins, dois tokens (fixação de sessão)

```
set-cookie: __Host-sessao=fIFnY6OnvQt8TxNIKBMayLYUI-moGU3uf1zGZ3Pxzc8; HttpOnly; Max-Age=43200; Path=/; SameSite=strict; Secure
set-cookie: __Host-sessao=fTpKAIkv4fBmLNGpUPa3CiPk-iMV3VCTMqfSaa4zUqY; HttpOnly; Max-Age=43200; Path=/; SameSite=strict; Secure

--- sessoes abertas para a ana ---
  hash_abreviado  |           criada_em
------------------+-------------------------------
 0a44fbdfc4fa5e06 | 2026-09-25 20:54:47.261016+00
 99a1666ce95e27ee | 2026-09-25 20:55:16.734321+00
 11bcdba02db04298 | 2026-09-25 20:55:17.356366+00
(3 rows)
```

Nada é reaproveitado: cada login cria uma linha nova, com um token novo.
E as três convivem, que é o comportamento desejado — a mesma pessoa no
computador e no celular.

### 5. O duplo envio, do ponto de vista do atacante

O `-b` do `curl` anexa os cookies à mão, que é exatamente o que o
navegador da vítima faria sozinho num ataque de CSRF:

```
$ 1) so os cookies, sem cabecalho: e tudo o que um site atacante consegue
   -> 403
$ 2) cookies + um cabecalho chutado
   -> 403
$ 3) cookies + o cabecalho copiado do cookie: so quem consegue LER o cookie
   -> 204
```

Os três casos mandaram o **mesmo cookie de sessão válido**. A única
diferença entre o `403` e o `204` é ter conseguido ler o cookie de CSRF —
e ler é justamente o que a política de mesma origem nega a um site de
fora. O caso 2 mostra que não basta o cabeçalho existir: ele precisa
bater.

### 6. Roubo de sessão, troca de senha e rehash

```
=== 1. roubo de sessao: o token copiado sobrevive ao logout? ===
o atacante copiou o token e guardou   -> MrpGfAUgDR3L...
com o token roubado, GET /api/eu      -> 200
a Ana faz logout                      -> 204
o atacante reapresenta o token        -> 401

=== 2. trocar a senha derruba o que estava aberto ===
sessao aberta, GET /api/eu            -> 200
senha_alterada_em antes               -> 2026-09-25 20:54:37.347296+00:00
senha_alterada_em depois              -> 2026-09-25 20:56:20.282719+00:00
a mesma sessao, GET /api/eu           -> 401

=== 3. o rehash NAO derruba ninguem ===
sessao aberta, GET /api/eu            -> 200
depois de atualizar_hash, GET /api/eu -> 200
```

O primeiro bloco é o teste que importa: o token foi **copiado antes** do
logout e reapresentado **depois**. Se o logout apenas apagasse cookies,
aquela última linha seria `200`.

O segundo mostra a quinta condição da validação em ação, e mostra o
carimbo mudando — é a diferença entre uma defesa armada e uma defesa
disparada.

O terceiro é o contraponto que justifica haver **duas** funções em
`usuarios.py`. Encarecer o hash não é trocar a senha; se o rehash mexesse
em `senha_alterada_em`, subir o custo do Argon2 na Fase 4 derrubaria todo
mundo de uma vez — justamente o que o rehash silencioso existe para
evitar.

### 7. A armadilha do `Secure`, medida

Este é o experimento que mais ensina, e ele nasceu de um erro real. O
mesmo script, a mesma aplicação, a mesma conta — muda só o esquema da URL
base do cliente:

```
--- base_url = http://testserver ---
login          -> 204
cookies guardados no cliente -> ['__Host-sessao', '__Host-csrf']
cabecalho Cookie que saiu    -> None
GET /api/eu    -> 401 {"detail":"nao_autenticado"}

--- base_url = https://testserver ---
login          -> 204
cookies guardados no cliente -> ['__Host-sessao', '__Host-csrf']
cabecalho Cookie que saiu    -> __Host-sessao=PQhZQOh_YEdLGqYM8BboF_4G0XavpjbSfjLk21RKlHk; __Host-csrf=sl7CH0HHDjMjF5oKdPmt5Q
GET /api/eu    -> 200 {"nome":"Ana","papel":"administrador"}
```

Olhe a linha do meio nos dois blocos: **o cliente guardou os dois cookies
nos dois casos**. O login respondeu `204` nos dois casos. A diferença
está numa linha só — em HTTP, o cabeçalho `Cookie` que saiu foi `None`.
O cliente guardou e **não enviou**, porque cookie `Secure` não viaja por
conexão insegura.

### 8. Revogar todas, e a limpeza

```
computador, GET /api/eu -> 200
celular,    GET /api/eu -> 200
revogar_todas() derrubou -> 2
computador, GET /api/eu -> 401
celular,    GET /api/eu -> 401
```

E a limpeza das expiradas, com as sessões envelhecidas à mão para não
esperar doze horas:

```
sessoes na tabela                 -> 9
envelhecidas a mao (para nao esperar 12h)
limpar_expiradas() apagou            -> 9
sessoes na tabela depois          -> 0
```

A limpeza roda de carona no login bem-sucedido, dentro de um `try`
próprio. Repare no arranjo: são **dois `try` separados**, um para a
limpeza de tentativas e outro para a de sessões. Compartilhando o bloco,
uma falha na primeira impediria a segunda de sequer ser tentada, e nada
indicaria isso.

## Armadilhas desta parte

Todas aconteceram de verdade, nesta ordem.

**Cookie `Secure` não volta por HTTP — e o cliente não reclama.** É a
falha silenciosa da parte. Todos os testes novos quebraram de uma vez, e
o sintoma não apontava para lugar nenhum: o login respondia `204`, os
cookies apareciam guardados no cliente, e **toda** requisição seguinte
vinha `401`. Nenhum erro, nenhum aviso, nenhuma pista.

A causa está no experimento 7: um cliente HTTP que respeita a norma
guarda um cookie `Secure` e se recusa a enviá-lo por uma conexão
insegura. O navegador não tem esse problema em desenvolvimento porque
abre uma exceção para `localhost`, tratando-o como contexto seguro;
clientes HTTP não abrem.

O que torna isso instrutivo é a correção que **não** foi feita. O caminho
mais rápido seria desligar o `secure=True` no ambiente de teste. Isso faz
os testes passarem e troca uma proteção real por uma conveniência de
laboratório — e, pior, deixa o teste exercitando um cookie diferente do
que a aplicação emite em produção. A correção certa foi ajustar o
cliente:

```python
with TestClient(app, base_url="https://testserver") as c:
```

> **Quando um teste falha por causa de uma defesa, a suspeita padrão deve
> ser o teste.** A defesa foi escrita de propósito; o teste foi escrito
> para conferi-la.

**Um teste que dependia da ordem de execução.** A primeira versão do
teste que compara token e hash fazia `SELECT token_hash FROM sessao` sem
cláusula nenhuma. Rodando sozinho, passava. Rodando na suíte completa,
falhava — porque pegava a sessão deixada por outro teste.

O defeito real não é a consulta larga: é que a aprovação passou a depender
de **quem rodou antes**. Teste assim falha um dia, sozinho, sem ninguém
ter mexido em nada, e queima a confiança na suíte inteira. A correção foi
filtrar pelo usuário do teste e ordenar por data.

É o mesmo problema que já tinha aparecido na Parte 5 com o pool
compartilhado. Quando os testes passam a dividir um banco, **toda**
consulta de teste precisa dizer de qual linha está falando.

**A defesa armada sem gatilho.** Esta é a mais instrutiva do capítulo, e
ela não foi encontrada por teste nem por ferramenta: foi encontrada por
uma auditoria lendo o caminho inteiro.

A validação de sessão exige `sessao.criada_em > usuario.senha_alterada_em`.
A coluna existia desde a Parte 4, com um comentário explicando sua razão
de ser. A consulta a lia. O teste a exercitava. E **nenhum código do
sistema escrevia nela** — o teste fazia o `UPDATE` à mão, e era só isso.

A defesa estava armada e não havia nada que a disparasse.

Repare onde mora o perigo, porque não é hoje: ainda não existe rota de
troca de senha, então não há nada quebrado no ar. O perigo é o dia em que
alguém for escrever essa rota, ler o comentário da migração afirmando que
a coluna protege contra sessão sobrevivente, concluir que está coberto, e
escrever o óbvio:

```sql
UPDATE usuario SET senha_hash = %s WHERE id = %s   -- e só
```

A pessoa troca a senha achando que expulsou o invasor. Ele continua lá.

A correção não foi um aviso nem um comentário maior — foi tornar o erro
impossível de cometer:

```python
UPDATE usuario
SET senha_hash = %s, senha_alterada_em = now()
WHERE id = %s
```

**Um comando, duas colunas.** Não há como escrever uma e esquecer a
outra, porque elas estão na mesma linha de código. É o mesmo princípio do
"caminho preguiçoso deve ser o caminho correto" que já aparece no índice
deste caderno, aplicado a uma função.

> **E uma armadilha dentro da armadilha, para quando a rota existir:** o
> `now()` do PostgreSQL é o instante de **início da transação**, não o do
> comando. A comparação da validação é `>` estrito. Se a rota de troca de
> senha gravar a senha nova e criar a sessão nova **na mesma transação**,
> os dois carimbos saem idênticos, `criada_em > senha_alterada_em` dá
> falso, e a pessoa é deslogada no exato instante em que trocou a senha.
> Transações separadas, nessa ordem.

**Dava para ficar preso sem poder sair.** O cookie de CSRF era emitido
apenas no login. Se ele sumisse — um erro no front, uma limpeza seletiva,
uma extensão zelosa — a pessoa ficaria com uma sessão **válida** e sem
nenhuma forma de obter outro token: o logout exige CSRF e responderia
`403`, e só o login reemitia.

Ou seja, uma sessão que não se consegue encerrar. Exatamente o oposto do
que esta parte inteira foi construída para garantir, e alcançável sem
atacante nenhum.

A correção foi o `/api/eu` repor o cookie quando ele falta. E o "quando
falta" é a parte cuidadosa: repor **sempre** faria o token girar debaixo
de requisições concorrentes — a segunda requisição compararia o cabeçalho
que leu há um instante com um cookie que acabou de ser substituído, e
levaria `403` sem motivo. O front ficaria com falhas intermitentes que
ninguém reproduz.

**O rehash tinha poder de veto sobre o login.** O trecho que encarece o
hash quando os parâmetros do Argon2 mudam rodava desprotegido, no meio do
caminho feliz. Um erro ali — um `deadlock`, um `timeout`, uma migração
acontecendo ao mesmo tempo — transformaria em `500` um login **que já
tinha dado certo**.

E há um agravante que o torna pior que as outras limpezas: o rehash é
**determinístico por pessoa**. Se os parâmetros mudaram, ele vai ser
tentado em toda tentativa daquela conta, e vai falhar toda vez. Não seria
um erro intermitente: seria aquela conta impossibilitada de entrar, para
sempre, até alguém mexer no banco à mão.

É a mesma família da armadilha da Parte 5: **trabalho acessório posto
depois da decisão principal não pode ter poder de veto sobre ela.** Aqui,
com a sessão existindo, o sintoma seria ainda mais confuso — autenticar
a pessoa e não entregar o cookie, uma porta que abriu e não deu passagem.

## As bordas que ficaram, e por que ficaram

Nem tudo que a auditoria levantou virou código. O que segue ficou de
fora de propósito, e está escrito aqui para não ser redescoberto do zero.

**O *login CSRF* está barrado por acidente feliz.** É um ataque pouco
conhecido e de efeito estranho: em vez de usar a sua sessão, o atacante
força **você a entrar na conta dele**. A partir daí, tudo o que você
fizer acontece na conta dele, sob os olhos dele. Numa aplicação que lida
com dados pessoais, isso é uma forma de coletar o que você digitar.

A rota de login não exige token de CSRF — não teria como, já que quem vai
entrar ainda não tem cookie nenhum. O que hoje impede o ataque é uma
combinação que ninguém escolheu: o FastAPI só aceita corpo `application/
json`; um `POST` JSON vindo de outra origem obriga o navegador a fazer
uma requisição de verificação (*preflight*) antes; e essa verificação
morre porque **não há `CORSMiddleware` na aplicação**.

> **O risco é o dia em que alguém acrescentar CORS.** Um
> `CORSMiddleware` com `allow_credentials=True` e uma origem permitida a
> mais faz essa proteção desaparecer **sem nenhum sinal** — nenhum teste
> quebra, nenhum log muda. Se isso for preciso um dia, o login precisa
> ganhar proteção própria antes.

**O endurecimento natural é o duplo envio assinado.** Em vez de comparar
dois valores iguais, o cookie de CSRF passaria a ser um HMAC ligando o
token à sessão específica — o que impede que um token de CSRF válido
sirva para outra sessão. Custa uma chave nova para administrar, com tudo
o que isso implica (guardar, rotacionar, injetar pelo ambiente). Não é
urgente enquanto o `SameSite=Strict` e o `__Host-` estiverem de pé, e
está anotado para quando houver mais gente usando o sistema.

**A trilha de IP das sessões dura pouco.** A coluna `ip` foi documentada
na migração como algo "para investigar depois". Vale saber que o
`limpar_expiradas` apaga a linha inteira assim que a sessão expira — ou
seja, o "depois" são no máximo doze horas. Se um dia essa trilha precisar
servir para investigação de verdade, ela precisa ir para outro lugar
antes de ser apagada. Hoje isso é privacidade barata e investigação
nenhuma, o que é uma troca razoável para um sistema de uma pessoa.

## Em resumo

- O token de sessão **é a credencial** assim que nasce: quem o tiver entra
  sem senha e sem acordar nenhuma das defesas da Parte 5.
- Token sorteado com `secrets`, 256 bits, nunca derivado de id nem de
  UUID. E o banco guarda **só o hash**.
- Hash rápido aqui é o certo: o que justifica hash caro é entropia baixa,
  não "ser segredo". E este roda em toda requisição.
- Cada atributo do cookie corta um ataque, e faltar qualquer um é
  silencioso. O prefixo `__Host-` é o navegador conferindo três deles de
  graça.
- **`httpOnly` não protege contra CSRF.** No CSRF o atacante nunca lê o
  cookie — o navegador da vítima o anexa sozinho.
- O duplo envio funciona porque o site atacante *provoca* a requisição mas
  não consegue *ler* o cookie para preencher o cabeçalho.
- Sessão nova a cada login elimina a fixação de sessão pela raiz, em vez
  de detectá-la.
- Cinco condições numa consulta só, sem caminho curto para nenhum caso. A
  quinta derruba a sessão do atacante quando a senha é trocada.
- Logout revoga no servidor; apagar o cookie é cosmético.
- Defesa que nenhum código dispara é defesa que não existe — e é pior que
  a ausência dela, porque o próximo leitor confia.
- Quando um teste falha por causa de uma defesa, a suspeita padrão é o
  teste.

---

Anterior: [Parte 5 — O endpoint de login](05-o-endpoint-de-login.md)

Próximo: [Parte 7 — A tela de login em React](07-a-tela-de-login-em-react.md)
