# Parte 13 — As designações

> O que esta parte entrega: a tabela `designacao`, que guarda o que
> aconteceu em cada reunião; as rotas que leem e gravam uma semana inteira
> de uma vez; o histórico de cada irmã, **calculado** a cada leitura; e as
> duas telas que o piloto prometeu — **Registrar semana** e a **página da
> irmã**. É a parte em que o projeto troca a matriz de checkboxes do Notion
> por um histórico, e essa troca é a razão de o Mii existir.

## O problema que existia

No fim da Parte 12, o Mii sabia **quem** existe e não sabia nada do que
aconteceu. A lista de irmãs estava pronta, e tocar numa delas abria a
edição do cadastro. A página que o dono consulta toda semana — a que diz
com quem ela já fez parte — não existia, e o item **Registrar semana** do
menu levava a uma tela "em construção".

Para entender o que essa página precisa ser, vale olhar de perto o que ela
substitui. No Notion do dono, cada irmã tem uma página **como principal**.
Nela há uma lista com todas as outras irmãs, cada uma com um checkbox:
marcado quer dizer "esta já foi ajudante dela". Abaixo, uma tabela com
quantas partes de cada tipo ela conduziu. É uma **matriz**: uma linha por
principal, uma coluna por ajudante, um quadradinho em cada cruzamento.

O `CLAUDE.md` já dizia qual era a dor — a **manutenção quadrática**: cada
irmã nova exige criar uma página com trinta checkboxes e acrescentar um
checkbox em outras trinta. Antes de desenhar a tabela, o export do Notion
foi conferido, e a conferência transformou a dor em números. O arquivo tem
nomes reais e ficou fora do repositório; o que segue são só contagens.

| O que se contou | Quanto |
| --- | --- |
| Páginas | 45 — 35 com lista e tabela, 10 vazias |
| Tamanho das listas | 38 itens na maioria, mas também 37, 43 e 44 |
| Nomes distintos nas listas | 49 — 6 deles sem página própria |
| Com página e fora de todas as listas | 2 |
| Página que lista a si mesma | 1 |
| Mesmo nome com grafia diferente (acento ou caixa) | 2 |
| Pares marcados × partes somadas nas tabelas | 186 × 172 |
| Páginas em que as duas contagens não batem | 16 |

Nenhum desses números foi decidido por alguém. Ninguém resolveu que uma
lista teria 37 nomes e outra 44, nem que uma irmã seria sua própria
ajudante possível. Cada linha da tabela é um instante em que alguém
cadastrou uma irmã nova e atualizou vinte páginas em vez de trinta, ou
digitou um nome sem acento, ou marcou um checkbox e esqueceu de somar na
tabela. **É assim que uma matriz mantida à mão envelhece**: não por um erro
grande, mas por dezenas de esquecimentos pequenos, cada um invisível no dia
em que aconteceu.

E a última linha é a que mais ensina. Uma página guarda **duas vezes** a
mesma informação — o checkbox e a contagem — e, em 16 de 35 páginas, as
duas cópias discordam. Qual está certa? Não há como saber olhando só o
Notion. Dado guardado duas vezes é dado que pode brigar consigo mesmo.

## Os conceitos

### A matriz e o histórico

A virada desta parte cabe numa frase: **em vez de guardar a matriz, guarda-se
o que aconteceu, e a matriz é calculada.**

| | A matriz (Notion) | O histórico (Mii) |
| --- | --- | --- |
| O que se guarda | um checkbox por par possível, e uma contagem por tipo | uma linha por parte feita: data, tipo, principal, ajudante |
| Irmã nova | 1 página nova com ~30 caixas, e 1 caixa a mais em ~30 páginas | **um `INSERT` em `pessoa`**, e só |
| Registrar uma reunião | marcar a caixa certa e somar na tabela certa, à mão | uma linha por parte |
| "Quem já fez com quem" | lido da caixa | calculado das linhas |
| Quando duas coisas discordam | não há como saber qual vale | não há duas coisas: só existe a linha |
| O que se perde | a data, o tipo de cada par | nada — a matriz sai do histórico, o contrário não |

A última linha da tabela é a assimetria que decide. Do histórico dá para
tirar a matriz a qualquer momento: basta perguntar quais pares aparecem. Da
matriz não dá para tirar o histórico: um checkbox marcado não diz **quando**
nem **em que parte**. E a sugestão de duplas da Parte 15 vai precisar
exatamente do "quando", porque a fila do rodízio é ordenada por quem fez há
mais tempo.

A migração que cria a tabela diz isso no próprio cabeçalho:

```
A tabela que substitui a matriz de checkboxes do Notion. Ela guarda so o
fato -- nesta data, nesta parte, esta foi a principal e esta a ajudante.
"Quem ja fez com quem", a contagem por tipo e a ultima parte de cada irma
sao CALCULADOS a partir daqui, em tempo de leitura, e nunca guardados.
```

E a consequência que o `CLAUDE.md` marca como irreversível por acidente
aparece sem esforço nenhum: como não há checkbox guardado em lugar nenhum,
**não há checkbox para acrescentar**. A irmã cadastrada hoje aparece em
todas as páginas amanhã porque cada página é montada, na hora, a partir da
lista de pessoas e do histórico.

### Dado derivado e dado armazenado

A distinção por trás da virada tem nome, e vale ter o nome na ponta da
língua. Um dado é **armazenado** quando está gravado como tal; é
**derivado** quando é calculado a partir de outros.

A analogia é o extrato bancário. O extrato é a lista de lançamentos: cada
depósito, cada saque, com data. O saldo é derivado — é a soma do extrato.
Agora imagine que, além do extrato, você anotasse o saldo num caderninho, à
mão, a cada lançamento. No dia em que esquecesse de anotar um saque, o
caderninho e o extrato passariam a discordar, e o caderninho não diria que
está errado. Ele continuaria com cara de certo. As 16 páginas do Notion em
que a contagem não bate com os checkboxes são esse caderninho.

| | Armazenar o derivado | Calcular a cada leitura |
| --- | --- | --- |
| Custo de ler | nenhum: está pronto | uma consulta a mais |
| Custo de escrever | atualizar o original **e** cada cópia derivada | só o original |
| Pode ficar inconsistente? | sim, e em silêncio | não: só há uma fonte |
| Corrigir um erro | corrigir o original e **lembrar** de recalcular | corrigir o original |
| Quando vale a pena | leitura muito cara, escrita rara, e um mecanismo que garanta a atualização | quase sempre, até medir o contrário |

No Mii, a conta é fácil de fazer. Uma página de irmã faz quatro consultas
pequenas numa tabela que vai ter, depois de uma década de reuniões, alguns
milhares de linhas — o experimento 5 mede isso. Guardar a contagem pronta
economizaria milissegundos e compraria a possibilidade de a contagem mentir.
**Não se guarda um dado derivado para economizar um trabalho que ninguém
mediu.**

A página do front diz o mesmo, no comentário do componente:

```tsx
/**
 * **Nada aqui é guardado.** A contagem, a última parte e a lista de quem
 * já foi ajudante dela são calculadas das designações a cada vez que a
 * página abre. É por isso que uma irmã nova aparece em todas as páginas
 * sozinha: não há lista para ninguém atualizar.
 */
```

### O par tem direção

Os requisitos do piloto corrigiram uma afirmação antiga do `CLAUDE.md`: o
Notion sempre foi **direcionado**. A página é da principal; o checkbox é a
ajudante. "Irmã Alfa principal com Irmã Beta" e "Irmã Beta principal com
Irmã Alfa" são duas designações diferentes, e as duas precisam acontecer.

No histórico, a direção não custa nada: está nas próprias colunas. A
pergunta "quem já foi ajudante da Alfa?" é

```sql
SELECT DISTINCT ajudante_id FROM designacao WHERE principal_id = <alfa>
```

e a direção inversa é a mesma consulta com as colunas trocadas. Um teste
do backend grava a Alfa como principal da Beta duas vezes e confere que a
Beta aparece entre as ajudantes da Alfa, e que a Alfa **não** aparece entre
as ajudantes da Beta. Parece óbvio escrito assim — e é exatamente o tipo de
coisa que um `OR` a mais numa consulta quebraria sem erro nenhum.

### A semana como unidade de escrita

O Hourglass diz, para cada reunião, quais partes ela tem. O dono copia de
lá. A pergunta de desenho era: a API grava **uma parte por vez**, ou **a
semana inteira**?

| | Gravar parte por parte | Gravar a semana inteira |
| --- | --- | --- |
| Rotas | criar, editar e apagar parte | uma: `PUT /api/semanas/{data}` |
| Corrigir um nome trocado | achar a parte, editar | reabrir a semana, salvar |
| A mesma data registrada duas vezes | acrescenta? substitui? erro? | não existe: registrar de novo **é** corrigir |
| "Ninguém faz duas partes na mesma reunião" | cada gravação precisa olhar as outras partes daquela data, já gravadas | a semana chega inteira, e a regra olha a lista que chegou |
| Repetir o pedido por engano | pode duplicar uma parte | grava o mesmo estado de novo |

A última linha é o conceito de **idempotência** da Parte 12 de volta.
`PUT` com o mesmo corpo, repetido, deixa o banco igual. É por isso que o
`PUT` substitui em vez de acrescentar: um "tente de novo" depois de um
`503` não fabrica parte duplicada, que era o defeito mais grave do capítulo
anterior. E a lista vazia apaga o registro da semana — é o mesmo verbo, com
a mesma regra: "a semana de 23/09 passa a ser isto", e "isto" pode ser
nada.

### A trava consultiva

Gravar a semana são três passos dentro de uma transação: conferir as
pessoas e os tipos, apagar o que havia naquela data, inserir as partes
novas. Agora imagine duas gravações da mesma data ao mesmo tempo — dois
administradores, ou um duplo clique que escapou. As duas apagam a semana
antiga (que, para cada uma, ainda está lá); as duas inserem. A semana
termina com as partes **das duas**, e alguém pode ter ficado em duas partes
na mesma noite — a única regra que os requisitos marcam "sem exceção".

O PostgreSQL tem travas de linha, que o `SELECT … FOR UPDATE` usa. Elas não
servem aqui, porque na semana nova **ainda não há linha nenhuma** para
travar: a primeira gravação de uma data começa com zero linhas. O que se
precisa travar é uma **ideia** — "a semana de 06/01/2999" —, e é para isso
que existe a **trava consultiva** (*advisory lock*).

A analogia é a plaquinha de "ocupado" que se pendura numa porta combinada.
O banco não sabe o que a plaquinha protege; ele só garante que duas
pessoas não a pendurem ao mesmo tempo, e que a segunda espere a primeira
tirar. Ela é **consultiva** porque só funciona entre quem combinou de
consultá-la: um código que grave na tabela sem pedir a trava passa direto.

| | Trava de linha (`FOR UPDATE`) | Trava consultiva |
| --- | --- | --- |
| O que trava | linhas que já existem | um número que o código escolhe |
| Protege uma semana que ainda não tem linha? | não | sim |
| Quem é barrado | todo mundo que tente mexer na linha | só quem pedir a mesma trava |
| Quem define o significado | o banco | o código — e só o código |

## As decisões, uma a uma

### O esquema: `data`, e não "quarta-feira"

A tabela tem o mínimo para guardar o fato, e cada coluna tem uma razão:

```sql
CREATE TABLE designacao (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    data date NOT NULL,
    tipo_de_parte_id bigint NOT NULL
        REFERENCES tipo_de_parte (id) ON DELETE RESTRICT,
    principal_id bigint NOT NULL
        REFERENCES pessoa (id) ON DELETE RESTRICT,
    ajudante_id bigint NOT NULL
        REFERENCES pessoa (id) ON DELETE RESTRICT,
    criado_em timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT designacao_papeis_diferentes
        CHECK (principal_id <> ajudante_id)
)
```

A coluna é `data`, e nada no banco nem na API confere que ela cai numa
quarta-feira. O `CLAUDE.md` pede, na seção "Para onde o sistema vai", que o
esquema **não fixe "quarta-feira" nem "dupla" como verdades imutáveis**,
porque outras reuniões vão chegar. Uma validação de dia da semana seria uma
linha de código hoje e uma migração no dia em que a reunião mudasse de dia.
E a página da irmã mostra a última parte com o dia por extenso —
"quarta-feira, 23/09/2026" —, de modo que uma data digitada errada salta
aos olhos de quem lê, em vez de ser barrada por uma regra que talvez deixe
de valer.

As três chaves estrangeiras são `ON DELETE RESTRICT`. É o que a Parte 12
anunciou: "desativar, nunca apagar" era até aqui uma **convenção** — a
rota de apagar simplesmente não existia. Agora é **garantia**: nem um
script falando direto com o banco consegue apagar uma irmã que aparece no
histórico. O `CHECK` de papéis diferentes é a outra regra que cabe numa
linha só, e por isso mora no banco.

Os três índices respondem às três perguntas que o sistema faz:
`designacao_por_principal` e `designacao_por_ajudante` para a página da
irmã, `designacao_por_data` para reabrir uma semana. São grátis numa tabela
vazia — a "última hora barata" de novo. O experimento 5 mostra qual deles o
planejador realmente usa em cada consulta, e a resposta tem uma surpresa.

### O histórico do Notion não entra aqui

A tentação óbvia era carregar os 186 pares do export nesta mesma tabela.
Mas um par do Notion diz só "Alfa foi principal com Beta, alguma vez": não
tem data, e não tem tipo. Para caber em `designacao`, `data` e
`tipo_de_parte_id` teriam de virar colunas **opcionais** — e aí toda
consulta que ordena por data, toda regra de fila do rodízio e toda
contagem por tipo precisaria lembrar que algumas linhas não têm nem uma
coisa nem outra.

Uma coluna opcional que só existe por causa de um tipo de linha é um sinal
de que há **duas coisas diferentes** na mesma tabela. O histórico importado
vai ter tabelas próprias na Parte 14, e a página da irmã vai juntar as
duas fontes na leitura. `designacao` fica com a promessa simples: toda
linha tem data e tipo.

### Corrigir é reabrir a semana pela data

Os requisitos não tinham tela para ver ou corrigir uma semana já salva, e a
especificação visual registrava isso como "a lacuna mais provável de doer
no primeiro mês": o dono escolhe a ajudante errada, salva, e o erro acende
uma marca na página de alguém. Três caminhos foram postos na mesa, com o
dono:

- uma tela com a lista das semanas registradas, cada uma com editar;
- deixar para depois do piloto;
- **reabrir pela data**: escolher em Registrar semana uma data que já tem
  registro traz as partes gravadas de volta para a tela, com o aviso "Esta
  semana já está registrada", e salvar substitui.

O terceiro foi o escolhido, porque aproveita a decisão anterior em vez de
somar uma tela: se a semana é a unidade de escrita, corrigir é só escrever
a semana de novo. E ele fecha, de brinde, a segunda lacuna da
especificação — "a mesma data registrada duas vezes" deixa de ser uma
pergunta, porque não há como registrar duas vezes: registrar de novo é
corrigir.

Para a semana gravada na data errada, há **Apagar a semana**, que manda a
lista vazia. É o único ponto do sistema com confirmação, pelo raciocínio da
Parte 12: desativar uma irmã se desfaz com um toque, e por isso não pede
"tem certeza?"; apagar uma semana não se desfaz, e por isso pede. Uma
confirmação que só aparece quando importa continua sendo lida.

### Semana sem registro é lista vazia, e não `404`

`GET /api/semanas/2026-10-07`, para uma data sem nada gravado, responde
`200` com `{"partes": []}`. A alternativa, `404`, seria tecnicamente
defensável — "não há recurso ali" — e errada para o uso. Toda semana futura
começa sem registro: é o estado **normal**, não um erro. Com `404`, o front
teria de tratar o "não encontrado" como sucesso, e o registro de erros de
qualquer ferramenta de observabilidade que chegue na Fase 4 se encheria de
404 que não são problema de ninguém.

### O servidor aceita irmã desativada; a tela oferece só as ativas

Imagine corrigir a semana de março, em que a Irmã Gama foi ajudante, depois
de a Gama ter sido desativada em abril. Se o servidor recusasse pessoas
desativadas, a semana de março **não poderia mais ser salva** sem trocar
quem de fato fez a parte — o sistema forçaria o dono a registrar uma
mentira para corrigir um erro.

Por isso a conferência do servidor pergunta só se a pessoa **existe**:

```python
cursor.execute("SELECT count(*) FROM pessoa WHERE id = ANY(%s)", (list(pessoas),))
```

sem `AND ativa`. Quem filtra é a tela: as listas de principal e ajudante
oferecem só as ativas, **mais** quem já está escolhida naquela semana,
num grupo "Desativada". É a mesma divisão de responsabilidade da Parte 12,
lida pelo outro lado: a tela esconde o que não se deve escolher; o servidor
recusa o que não pode existir. "Não deve" e "não pode" são coisas
diferentes, e só a segunda é regra de integridade.

### "Ninguém faz duas partes na mesma reunião" mora na API — de propósito

Esta é a decisão mais discutida da parte, porque ela contradiz uma regra
que o próprio projeto escreveu: os requisitos dizem que a chave
estrangeira RESTRICT "mora no banco de propósito, para não depender de o
código lembrar dela". Por que esta regra, que é a mais dura do domínio,
não mora lá também?

Porque o banco não tem um jeito barato de dizê-la. A regra cruza **duas
colunas**: a Irmã Beta pode estar como ajudante numa linha e como principal
em outra linha da mesma data, e as duas violam a regra.

- Um `UNIQUE (data, principal_id)` pega a Beta principal duas vezes, e um
  `UNIQUE (data, ajudante_id)` a pega ajudante duas vezes. Nenhum dos dois
  pega a Beta ajudante numa e principal na outra — que é o caso mais
  provável de erro de digitação.
- Uma restrição `EXCLUDE` consegue, com a extensão `btree_gist` e um array
  com as duas pessoas de cada linha; só que o GiST não indexa array de
  `bigint` sem **mais** uma extensão. Duas extensões para instalar também
  no banco gerenciado de produção, por uma regra.
- Um gatilho consegue, e é código escondido no banco, que precisa de teste
  próprio e que ninguém lê quando lê a aplicação.

E há um fato que torna a regra na API segura de verdade: **a semana é
sempre gravada inteira, por um único caminho, sob uma trava**. A regra não
precisa consultar o banco para saber quem já está naquela data — a lista
que chegou **é** a semana inteira. Ela é um validador de Pydantic que
percorre a lista:

```python
vistas: set[int] = set()
for parte in partes:
    for pessoa in (parte.principal_id, parte.ajudante_id):
        if pessoa in vistas:
            raise PydanticCustomError(
                "pessoa_em_duas_partes",
                "ninguém faz duas partes na mesma reunião",
            )
        vistas.add(pessoa)
```

Agora o ponto que transforma uma exceção num desenho sustentável. A regra
na API só é segura **enquanto** a condição valer — um caminho único de
escrita. No dia em que a carga do Notion, ou a tela "Montar a semana",
ganhar um `INSERT` próprio em `designacao`, a regra passa a ter um buraco,
e nada avisaria. Uma exceção escrita só num comentário vira convenção, e
convenção é o que se esquece.

Por isso existe `test_so_um_lugar_do_codigo_grava_designacoes`:

```python
escrevem = sorted(
    arquivo.name
    for arquivo in raiz.rglob("*.py")
    if re.search(
        r"(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+designacao\b",
        arquivo.read_text(encoding="utf-8"),
        re.IGNORECASE,
    )
)

assert escrevem == ["designacoes.py"]
```

Ele não testa comportamento; ele lê o código da aplicação e exige que só um
arquivo escreva na tabela. Quem criar o segundo quebra a suíte no mesmo dia,
e é obrigado a decidir onde a regra passa a morar. É o mesmo tipo de teste
**estrutural** da Parte 12, que exige papel e CSRF em toda rota de
escrita — e, com a lição daquela parte aprendida, ele não pode passar
vazio: a igualdade exige que `designacoes.py` **tenha sido encontrado**.

### A trava: por que dois números, e onde ela acaba

A trava é a primeira linha da transação:

```python
cursor.execute(
    "SELECT pg_advisory_xact_lock(%s, %s)",
    (_TRAVA_DE_SEMANA, data.toordinal()),
)
```

Cada parte do nome e dos argumentos é uma escolha.

**`xact`.** Há duas famílias de trava consultiva: as de **sessão**, que
duram até alguém chamar `pg_advisory_unlock`, e as de **transação**, que o
PostgreSQL solta sozinho no `COMMIT` ou no `ROLLBACK`. Com a de sessão, uma
exceção entre travar e destravar deixaria a semana travada numa conexão
que volta para o pool — e a próxima gravação daquela data esperaria para
sempre. A de transação não tem como ser esquecida: é o "caminho preguiçoso
é o caminho correto" aplicado a uma trava.

**Dois números.** A trava é identificada por um `bigint` ou por um par de
`int4`. O primeiro número, `247`, é um espaço de nomes: quer dizer "trava de
semana do Mii". O segundo é a data. Se um dia outra parte do sistema travar
"a pessoa 1095003", ela usa outro primeiro número, e as duas travas não se
confundem. Com um número só, a semana de 06/01/2999 e a pessoa de id
1095003 disputariam a mesma plaquinha sem ninguém saber.

**`toordinal()`.** O dia como número inteiro: 1 para 01/01/0001, e a
contagem sobe um por dia. O maior valor que uma data do Python admite é
3.652.059 — muito abaixo do teto de um `int4`, que é 2.147.483.647. O
experimento 3 imprime os limites.

**O que ela não resolve.** A trava impede que duas gravações da mesma
semana **se intercalem**. Ela não impede que uma **apague a outra**: se dois
administradores abrirem a semana de 23/09 ao mesmo tempo, cada um trocar um
nome e salvar, as gravações acontecem uma depois da outra, inteiras — e a
segunda substitui a primeira. A última gravação vence, e a correção do
primeiro some sem aviso. É o problema clássico da **atualização perdida**.

Hoje existe uma conta só, e o problema não se apresenta. A saída conhecida
está anotada para quando houver vários usuários: **controle otimista** — a
tela manda, junto com a semana, uma marca da versão que ela leu; o servidor
só grava se a versão no banco ainda for aquela, e responde `409 Conflict`
se não for. É mais uma coluna e mais um estado na tela, e não vale o custo
com um único administrador.

### Os dois validadores, e onde cada erro aparece

A Parte 12 escolheu um validador **de campo** para que o erro saísse
pendurado no campo certo. Aqui há dois validadores, um de cada tipo, pelo
mesmo motivo.

"A ajudante precisa ser outra pessoa" é um validador **de modelo** em
`ParteDaSemana`. O erro é da parte inteira, e sai com o índice dela:
`["body", "partes", 1]` — o front sabe que é a segunda parte. "Ninguém em
duas partes" é um validador **do campo `partes`** de `Semana`, porque o
erro é da lista inteira: a colisão envolve duas partes, e não pertence a
nenhuma delas sozinha.

Na tela, a mesma regra ganha uma decisão a mais: **o erro vai na parte que
vem depois**. Se a Beta foi escolhida como ajudante na Parte 1 e de novo na
Parte 2, a primeira escolha estava certa; a segunda é que colide. A
mensagem aparece na Parte 2 — "Irmã Beta já está na Parte 1. Ninguém faz
duas partes na mesma reunião." — e o foco vai para lá.

### O rastro no log

Gravar uma semana **apaga** a versão anterior dela. CSRF e papel respondem
"quem pode fazer isto"; nenhum dos dois responde "o que foi feito". Uma
semana apagada por engano distorceria a fila do rodízio da Parte 15 em
silêncio, e ninguém saberia quando nem como.

Por isso cada `PUT` deixa uma linha no log com a data, a conta que gravou e
quantas partes a semana tinha antes e depois — o experimento 4 mostra a
linha. "2 antes, 0 depois" é a assinatura de uma semana apagada, e com a
hora e a conta dá para reconstruir o que aconteceu.

E a linha tem **só ids e números, nunca nomes**. O log vai para lugares que
o banco não vai — a saída do container, um serviço de logs na Fase 4, um
arquivo copiado para investigar um problema —, e cada um desses lugares
seria mais uma cópia de dado pessoal de terceiros, sem controle de acesso e
sem prazo para sumir. **Log não é lugar de dado pessoal.** Quem precisar do
nome, com permissão para isso, cruza o id com o banco.

### O histórico em quatro consultas pequenas

A página da irmã pergunta três coisas ao histórico: quantas partes de cada
tipo ela conduziu, qual foi a última (em qualquer papel) e quem já foi
ajudante dela. `designacoes.historico` faz uma consulta para cada, mais uma
para saber se a pessoa existe, todas na mesma conexão.

Uma consulta só, com `JOIN` e agregações, economizaria três idas ao banco
— na mesma conexão, dentro do mesmo container, uma fração de milissegundo
cada. Em troca, cada consulta separada é curta o bastante para ser lida e
conferida de uma vez, e um defeito numa delas não contamina as outras. Com
trinta irmãs, a legibilidade vale mais que a ida economizada.

A consulta da última parte tem um detalhe que vem da Parte 12:

```sql
ORDER BY data DESC, id DESC
LIMIT 1
```

Pela API, uma pessoa só tem um papel numa data, e não há empate. O `id`
desempata mesmo assim, para que, se a premissa um dia falhar — uma carga
que grave por outro caminho, digamos —, a resposta não passe a depender da
ordem em que o banco achou as linhas.

### A página da irmã: marca que não se marca

No Notion, o checkbox é clicável. No Mii, a marca é **só leitura**: "✓ Já
fez" ou "Ainda não", em texto, e não uma caixa de seleção.

A razão é a da seção dos conceitos. Uma caixa marcada à mão seria um dado
**sem origem**: ela diria que a Alfa já foi principal com a Beta sem dizer
quando, nem em que parte, e nenhuma designação a sustentaria. Era
exatamente o que o Notion fazia. Para uma marca acender no Mii, registra-se
a semana; e uma caixa desenhada, mesmo desabilitada, convidaria ao toque.
Um "✓ Já fez" não convida.

Outras decisões da página, uma frase cada.

**O zero aparece.** A API manda a contagem só dos tipos com pelo menos uma
parte; a tela desenha os quatro, com zero onde for zero. Uma parte omitida
faria o dono se perguntar se o sistema esqueceu dela.

**Desativada aparece em "Já foi", e não em "Ainda não".** O histórico é um
fato, e continua valendo depois da desativação — com a etiqueta
"Desativada". Mas ela não está mais na escala, e listá-la entre as que
ainda faltam seria uma sugestão que não se pode seguir.

**"Última parte" vazia diz por que está vazia.** "Nenhuma parte com data
ainda. Ela aparece aqui quando você registrar uma semana." Um traço sozinho
pareceria erro de carregamento, e o vazio, aqui, é o estado esperado de
toda irmã até a primeira semana registrada.

**Quem é só ajudante não tem página.** Os requisitos dizem isso, e a lista
de irmãs passou a levar cada linha para o lugar certo: a página, para quem
pode ser principal; a edição do cadastro, para quem só ajuda. E se alguém
abrir `/irmas/2` de uma irmã só ajudante, a página redireciona para a
edição, com `replace`.

### Registrar semana: seleção nativa, e o cadastro como sinal

Cada parte tem três `<select>` nativos — qual parte, principal, ajudante.
A alternativa seria uma caixa de busca feita à mão, e o argumento é o mesmo
do checkbox da Parte 12: no celular, o `<select>` abre o seletor do próprio
sistema, que a pessoa já sabe usar e que o leitor de tela já sabe anunciar.

A lista de principais aplica o princípio de interface do projeto — **o
sistema sinaliza, nunca bloqueia**. Ela não esconde quem está fora do
cadastro para aquela parte; divide a lista em dois grupos:

- **Pelo cadastro**: quem pode conduzir a parte escolhida;
- **Fora do cadastro**: quem não pode, com o motivo no próprio nome —
  "Irmã Gama — não faz esta parte", "Irmã Beta — só ajudante".

O dono está copiando do Hourglass o que **já aconteceu**. Se a Gama conduziu
Fazendo discípulos, esconder o nome dela obrigaria a editar o cadastro antes
de registrar a semana, e a tela teria impedido o registro da verdade. O
grupo à parte diz "isto contraria o cadastro"; a decisão continua sendo
dele.

Pelo mesmo raciocínio, quem já está em outra parte continua na lista, com
"— já na Parte 1" no nome. Sumir com o nome faria a pessoa achar que o
cadastro está errado; o sufixo diz o que está acontecendo **antes** de ela
escolher.

### As partes carregadas pertencem à semana de onde vieram

Esta regra não estava nos requisitos nem na especificação; ela apareceu na
revisão do front, e está contada nas armadilhas, porque o defeito que ela
corrige não dava erro nenhum. A regra é:

- partes que vieram de uma semana gravada **saem da tela** quando a data
  muda;
- partes preenchidas do zero, numa data sem registro, **ficam**.

A segunda metade protege o caso comum de digitar a data errada antes de
preencher tudo — refazer três partes por causa de um dígito seria punição.
A primeira metade é a que evita gravar numa semana o que pertence a outra.

A implementação guarda a data de onde as partes vieram:

```tsx
// De que data vieram as partes que estão na tela, se vieram de uma
// semana gravada. Uma ref, e não um estado, porque ela não muda o que
// se desenha -- e, como estado, faria o efeito da data rodar de novo.
const origem = useRef<string | null>(null);
```

A diferença entre `useRef` e `useState` é a pergunta que decide. Um
**estado** é algo que, quando muda, deve redesenhar a tela; o React refaz o
componente e reavalia os efeitos que dependem dele. Um **ref** é uma gaveta
que o componente guarda entre desenhos sem que ninguém seja avisado quando
o conteúdo muda. A origem das partes não aparece na tela — ela só é
consultada dentro do efeito que reage à troca de data. Como estado, ela
teria de entrar nas dependências do efeito, e o efeito que a atualiza
passaria a disparar a si mesmo. É a mesma escolha do `ultimoCaminho` da
Parte 11.

### Sem saber se a data tem registro, não se salva

Ao escolher a data, a tela pergunta ao servidor se ela já tem registro. Se
a pergunta **falhar** — a rede caiu por um instante —, a tela não sabe se
aquela data está vazia ou se tem uma semana gravada. E salvar, lembre, é
**substituir**.

A primeira versão deixava salvar assim mesmo, e o resultado possível é o
pior da parte: gravar três partes numa data que já tinha quatro, apagando
as quatro, sem que a tela tivesse mostrado que elas existiam. A versão
final falha fechado: mostra "Não foi possível conferir se esta data já tem
registro.", oferece **Tentar de novo** ao lado da data, e recusa salvar até
a conferência dar certo. Enquanto a conferência está em andamento, também
não salva — pela mesma razão, num intervalo menor.

## Os experimentos

### 1. A tabela, como o banco a vê

O job de migração, rodado agora, não tem nada a fazer — a migração já foi
aplicada durante a implementação —, e o histórico do Alembic mostra onde
ela entrou na corrente:

```
$ docker compose run --rm migracao
INFO  [alembic.runtime.migration] Context impl PostgresqlImpl.
INFO  [alembic.runtime.migration] Will assume transactional DDL.

$ docker compose run --rm -T migracao alembic history
f60032e2bebe -> 49c5a3ec6839 (head), criar tabela designacao
04937881142d -> f60032e2bebe, criar tabelas de pessoa
ffcdbb82289a -> 04937881142d, criar tabela sessao
2b95d4bb597a -> ffcdbb82289a, criar tabela tentativa de login
<base> -> 2b95d4bb597a, criar tabela usuario
```

A ausência de uma linha `Running upgrade` no primeiro comando é o
esperado: o Alembic confere a versão gravada no banco, vê que ela já é a
mais nova, e não faz nada. E o banco confirma cada decisão do esquema:

```
$ docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d designacao"'
                                     Table "public.designacao"
      Column      |           Type           | Collation | Nullable |           Default            
------------------+--------------------------+-----------+----------+------------------------------
 id               | bigint                   |           | not null | generated always as identity
 data             | date                     |           | not null | 
 tipo_de_parte_id | bigint                   |           | not null | 
 principal_id     | bigint                   |           | not null | 
 ajudante_id      | bigint                   |           | not null | 
 criado_em        | timestamp with time zone |           | not null | now()
Indexes:
    "designacao_pkey" PRIMARY KEY, btree (id)
    "designacao_por_ajudante" btree (ajudante_id)
    "designacao_por_data" btree (data)
    "designacao_por_principal" btree (principal_id)
Check constraints:
    "designacao_papeis_diferentes" CHECK (principal_id <> ajudante_id)
Foreign-key constraints:
    "designacao_ajudante_id_fkey" FOREIGN KEY (ajudante_id) REFERENCES pessoa(id) ON DELETE RESTRICT
    "designacao_principal_id_fkey" FOREIGN KEY (principal_id) REFERENCES pessoa(id) ON DELETE RESTRICT
    "designacao_tipo_de_parte_id_fkey" FOREIGN KEY (tipo_de_parte_id) REFERENCES tipo_de_parte(id) ON DELETE RESTRICT
```

Repare no que **não** está ali: nenhuma restrição sobre a mesma pessoa em
duas linhas da mesma data. O experimento seguinte mostra o que isso
significa.

### 2. O que o banco recusa, e o que ele aceita calado

Os três testes abaixo foram feitos dentro de transações terminadas em
`ROLLBACK`, com pessoas de id alto criadas ali mesmo — nada foi gravado. O
primeiro tenta apagar uma irmã que está no histórico; o segundo, gravar a
mesma pessoa como principal e ajudante:

```
ERROR:  23001: update or delete on table "pessoa" violates RESTRICT setting of foreign key constraint "designacao_ajudante_id_fkey" on table "designacao"
DETAIL:  Key (id)=(900002) is referenced from table "designacao".

ERROR:  23514: new row for relation "designacao" violates check constraint "designacao_papeis_diferentes"
DETAIL:  Failing row contains (93, 2999-01-06, 1, 900001, 900001, 2026-09-30 01:21:02.847993+00).
```

O número antes da mensagem é o **SQLSTATE**, o código de erro padronizado.
Guarde o `23001`: ele é a armadilha de um dos testes. (E repare no `93` da
linha recusada: o contador de identidade avançou mesmo com a linha
recusada e a transação desfeita. Sequências no PostgreSQL não voltam atrás
no `ROLLBACK` — buraco na numeração dos ids é normal e não indica dado
perdido.)

O terceiro é a Irmã Beta ajudante na primeira parte e principal na
segunda, na mesma data:

```
    data    | principal_id | ajudante_id 
------------+--------------+-------------
 2999-01-06 |       900001 |      900002
 2999-01-06 |       900002 |      900003
(2 rows)
```

O banco aceitou. É a exceção consciente, vista de frente: quem gravar em
`designacao` sem passar pela API grava o que a regra mais dura do domínio
proíbe. É por isso que o teste estrutural existe.

### 3. A trava, vista no `pg_locks`

Três sessões do `psql`: a primeira pega a trava da semana de 06/01/2999 e
dorme três segundos; a segunda pede a mesma trava; a terceira olha a visão
`pg_locks`, que é onde o PostgreSQL mostra quem segura e quem espera cada
trava:

```
 locktype | classid |  objid  | objsubid |     mode      | granted 
----------+---------+---------+----------+---------------+---------
 advisory |     247 | 1095003 |        2 | ExclusiveLock | t
 advisory |     247 | 1095003 |        2 | ExclusiveLock | f
(2 rows)
```

Os dois números da trava estão em `classid` e `objid` — `247`, o espaço de
nomes, e `1095003`, a data. O `objsubid = 2` é como o PostgreSQL marca uma
trava de dois números. A primeira linha tem a trava (`granted = t`); a
segunda está **na fila** (`granted = f`). É exatamente essa linha que o
teste da trava procura, como contam as armadilhas. Depois que as duas
transações terminaram, sem ninguém chamar destravar:

```
 count 
-------
     0
(1 row)
```

O `xact` cumprindo o que promete. E os limites do segundo número:

```
date.min: 1  date.max: 3652059  int4 max: 2147483647
2999-01-06 -> 1095003
```

### 4. O rastro de uma correção

O teste que grava uma semana com duas partes e depois a corrige para uma,
rodado com o log visível:

```
$ docker compose run --rm -T api pytest -q -o log_cli=true --log-cli-level=INFO "tests/test_designacoes.py::test_gravar_de_novo_substitui_a_semana_inteira"
INFO     mii.semanas:rotas_designacoes.py:162 semana 2999-01-06 gravada pelo usuário 667: 0 parte(s) antes, 2 depois
INFO     mii.semanas:rotas_designacoes.py:162 semana 2999-01-06 gravada pelo usuário 667: 2 parte(s) antes, 1 depois
============================== 1 passed in 0.28s ===============================
```

A primeira linha é o registro; a segunda, a correção. Só a data, o id da
conta e duas contagens — nenhum nome.

### 5. O índice que o planejador escolhe

Com a tabela vazia, o `EXPLAIN` não ensina nada: o planejador lê a tabela
inteira, porque ler zero linhas é mais barato que abrir um índice. Para uma
pergunta honesta, uma transação desfeita no fim criou 35 pessoas e **2.080
designações** — dez anos de quartas, quatro partes por noite —, atualizou
as estatísticas com `ANALYZE` e perguntou ao planejador. A consulta de quem
já foi ajudante:

```
 Sort  (cost=26.64..26.71 rows=29 width=8)
   Sort Key: ajudante_id
   ->  HashAggregate  (cost=25.64..25.93 rows=29 width=8)
         Group Key: ajudante_id
         ->  Bitmap Heap Scan on designacao  (cost=4.75..25.50 rows=60 width=8)
               Recheck Cond: (principal_id = 900007)
               ->  Bitmap Index Scan on designacao_por_principal  (cost=0.00..4.73 rows=60 width=0)
                     Index Cond: (principal_id = 900007)
```

`designacao_por_principal`, como previsto. Agora a última parte, que
pergunta `principal_id = X OR ajudante_id = X`:

```
 Limit  (cost=1.62..2.87 rows=1 width=44)
   ->  Incremental Sort  (cost=1.62..147.47 rows=117 width=44)
         Sort Key: data DESC, id DESC
         Presorted Key: data
         ->  Index Scan Backward using designacao_por_data on designacao  (cost=0.28..142.56 rows=117 width=44)
               Filter: ((principal_id = 900007) OR (ajudante_id = 900007))
```

Aqui está a surpresa. Os índices por principal e por ajudante foram
criados pensando nesta consulta — e o planejador não usou nenhum dos dois.
Ele percorre o índice **por data, de trás para frente**, a partir da
reunião mais recente, e para na primeira linha em que a pessoa aparece. Com
o `LIMIT 1` e uma irmã que faz parte a cada poucas semanas, isso lê meia
dúzia de linhas; é mais barato que juntar tudo o que ela já fez e ordenar.
O índice de data, criado para reabrir semanas, serve de graça a uma
pergunta para a qual não foi pensado.

A lição não é que os outros índices estão sobrando — o de principal
trabalha na consulta anterior. É que **quem escolhe o índice é o
planejador, com as estatísticas da tabela**, e a intenção de quem o criou
não entra na conta. A única forma de saber qual ele usa é perguntar, com
um volume parecido com o real. Um `EXPLAIN` numa tabela vazia teria
mostrado "leitura sequencial" e levado à conclusão errada de que nenhum
índice funciona.

### 6. O fuso que só existe fora do container

A API manda datas como `"2026-09-23"`. O mesmo trecho de JavaScript, no
container do front — que roda em UTC — e depois com o fuso de São Paulo:

```
$ docker run --rm mii-front:dev node -e '…'
TZ do container: undefined UTC
UTC: quarta-feira 23

$ docker run --rm -e TZ=America/Sao_Paulo mii-front:dev node -e '…'
Sao_Paulo: terça-feira, 22/09/2026 getDate = 22
Com timeZone UTC: quarta-feira
depois de TZ = undefined: "undefined" string
```

`new Date("2026-09-23")` é **meia-noite em UTC**. No container, que está
em UTC, meia-noite do dia 23 é dia 23. No Brasil, três horas antes, é
terça-feira, 22, às nove da noite — e a página da irmã diria que a última
parte dela foi numa terça. A terceira linha é a correção: formatar com
`timeZone: "UTC"` devolve a quarta. A quarta linha é uma armadilha à parte,
contada adiante.

### 7. Quebrar de propósito

O método da Parte 12: quebrar o código numa cópia **dentro do container**,
sem tocar no repositório, e ver se os testes percebem. No backend, duas
mutações de uma vez — trocar o `pg_advisory_xact_lock` por um `SELECT`
inofensivo, e criar um segundo arquivo, `carga_notion.py`, com um `INSERT
INTO designacao`:

```
$ docker compose run --rm -T api sh -c 'cp -r /app /tmp/m && cd /tmp/m && … && pytest -q tests/test_designacoes.py'
98:            "SELECT %s, %s",
=========================== short test summary info ============================
FAILED tests/test_designacoes.py::test_duas_gravacoes_da_mesma_semana_esperam_uma_pela_outra
FAILED tests/test_designacoes.py::test_so_um_lugar_do_codigo_grava_designacoes
========================= 2 failed, 17 passed in 9.00s =========================
```

Um vermelho para cada mutação. E a mensagem com que o teste da trava
falha, sem trava:

```
E               AssertionError: a outra gravação não chegou a esperar a trava
```

É o teste dizendo o que viu — nenhuma espera no `pg_locks` em cinco
segundos —, e não o que supôs.

No front, desligando a regra da troca de data (a condição da `origem`
trocada por `if (false)`):

```
$ docker run --rm -e NO_COLOR=1 mii-front:dev sh -c 'sed -i "…" src/telas/RegistrarSemana.tsx && npx vitest run src/telas/Semana.test.tsx'
153:    if (false) {
     × trocar de uma semana registrada para uma data vazia tira as partes da tela 1119ms
 Test Files  1 failed (1)
      Tests  1 failed | 18 passed (19)
```

E uma terceira mutação, que **não** ficou vermelha — a última armadilha do
capítulo é sobre ela. Voltando `dataLonga` ao jeito ingênuo (`new
Date(iso)` e o formatador sem `timeZone: "UTC"`) e rodando o teste de datas
como ele está:

```
--- com o fuso de Sao Paulo:
      Tests  3 passed (3)
```

Verde, com o defeito dentro. O mesmo teste, com o fuso definido no
processo inteiro em vez de pelo `vi.stubEnv`:

```
--- TZ do processo = Sao_Paulo:
     × mostram o dia certo no fuso do Brasil 8ms
Expected: "quarta-feira, 23/09/2026"
Received: "terça-feira, 23/09/2026"
      Tests  1 failed | 2 passed (3)
```

### 8. A suíte, e o banco depois dela

```
$ docker compose run --rm api pytest -q
collected 110 items

tests/test_config.py ..                                                  [  1%]
tests/test_designacoes.py ...................                            [ 19%]
tests/test_login.py ..........                                           [ 28%]
tests/test_pessoas.py .......................................            [ 63%]
tests/test_rede.py .......                                               [ 70%]
tests/test_saude.py .....                                                [ 74%]
tests/test_seguranca.py ..........                                       [ 83%]
tests/test_sessao.py ..................                                  [100%]

============================= 110 passed in 16.60s =============================

$ docker compose run --rm api sh -c 'ruff check . && mypy'
All checks passed!
Success: no issues found in 27 source files

$ docker run --rm -e NO_COLOR=1 mii-front:dev npm run teste
 ✓ src/api/cliente.test.ts (9 tests) 24ms
 ✓ src/datas.test.ts (3 tests) 6ms
 ✓ src/App.test.tsx (11 tests) 892ms
 ✓ src/componentes/TelaDeLogin.test.tsx (10 tests) 1127ms
 ✓ src/telas/Irmas.test.tsx (20 tests) 1880ms
 ✓ src/telas/Semana.test.tsx (19 tests) 2582ms

 Test Files  6 passed (6)
      Tests  72 passed (72)
```

Dezenove testes novos no backend, vinte e dois no front. Entre eles, o que
é a prova da parte inteira: "depois de registrar a semana, a página muda
sozinha". Ele registra, **pela tela**, a Irmã Alfa principal com a Irmã
Gama em 23/09; navega pelo menu até a página da Alfa; e encontra
"quarta-feira, 23/09/2026 — como principal", a contagem de Cultivando o
interesse em 1 e a Gama em "Já foi ajudante dela". Ninguém marcou caixa
nenhuma. A API falsa do teste guarda as semanas e **calcula** o histórico
delas, do mesmo jeito que o servidor — se ela guardasse o histórico
pronto, o teste provaria só que a API falsa foi bem preenchida.

E, porque a suíte do backend roda no banco de desenvolvimento, a
conferência que importa vem depois dela e depois das mutações — pessoas,
designações e contas:

```
$ docker compose exec -T db sh -c 'psql … -At -c "select (select count(*) from pessoa), (select count(*) from designacao), (select count(*) from usuario)"'
0|0|1
```

Nenhuma pessoa de teste, nenhuma designação de teste, e a conta do dono
intacta.

## Armadilhas desta parte

Três revisões leram a implementação antes de ela ser dada como pronta —
backend, segurança e front. A de segurança não achou nada explorável; as
outras duas acharam quase tudo o que segue, e quase nada daria erro.

**As partes de uma semana, prontas para serem gravadas em outra.** É a
falha silenciosa da parte. A primeira versão de Registrar semana carregava
as partes gravadas quando a data tinha registro — e não fazia nada quando a
data mudava de novo. O roteiro do defeito: o dono abre 23/09 para conferir;
as quatro partes aparecem; ele troca a data para 30/09, a semana seguinte,
ainda sem registro. A tela pergunta ao servidor, ouve "nada gravado",
apaga o aviso de "já registrada" — e **deixa as quatro partes de 23/09 na
tela**. Um toque em Salvar e a semana de 30/09 nasce como cópia da
anterior, com oito designações falsas acendendo marcas em quatro páginas.

Nada acusaria. A gravação é válida; a regra de duas partes é respeitada
dentro de cada semana; o aviso de sucesso aparece. A correção é a regra da
seção das decisões — as partes carregadas pertencem à semana de onde
vieram — e é ela que a mutação do experimento 7 desliga.

> A regra geral: **dado carregado de um lugar carrega a origem consigo.**
> Um formulário que troca de contexto sem trocar o conteúdo grava a
> verdade de um lugar no outro.

**Salvar sem saber o que se está substituindo.** Da mesma família: com a
conferência da data falhando, a primeira versão deixava salvar, e salvar
é substituir. Numa data que já tinha registro, isso apagaria a semana
gravada sem que ela tivesse aparecido na tela. A correção falha fechado:
quando a tela não sabe, não grava.

**O teste da trava que passaria sem trava.** A primeira versão do teste
segurava a trava numa conexão, disparava a gravação numa thread, **dormia
meio segundo** e conferia que a gravação ainda não tinha terminado. Parece
certo, e tem um buraco: "não terminou em meio segundo" pode querer dizer
"está esperando a trava" ou "a thread ainda nem começou". Numa esteira de
CI lenta, a segunda hipótese é comum — e o teste passaria **sem trava
nenhuma no código**, porque a gravação nem teria chegado ao banco.

A versão final não supõe; ela **observa**. Ela consulta o `pg_locks` em
laço até ver uma linha `advisory`, com `classid = 247`, `objid` igual à
data e `granted = false` — a outra conexão, parada na fila. Só então
confere que a gravação não terminou e solta a trava. Se a espera não
aparecer em cinco segundos, falha dizendo isso. O experimento 3 mostra a
linha que ela procura.

> **Um teste que dorme e confere que algo não aconteceu está medindo a
> própria pressa.** Teste de concorrência precisa ver o estado que afirma
> — a espera, a trava, a fila —, e não inferi-lo do relógio.

**O erro que o teste esperava e o banco não mandou.** O teste de que uma
irmã no histórico não pode ser apagada esperava
`psycopg.errors.ForeignKeyViolation`, que é o erro que todo tutorial
associa a chave estrangeira. O PostgreSQL levantou outra coisa:

```
RestrictViolation: update or delete on table "pessoa" violates RESTRICT setting of foreign key constraint "designacao_ajudante_id_fkey" on table "designacao"
```

SQLSTATE `23001`, e não `23503`. O PostgreSQL distingue a recusa de uma
chave declarada `ON DELETE RESTRICT` da violação comum de chave
estrangeira — que é o que aparece com o padrão `NO ACTION`. A diferença
parece acadêmica até alguém escrever `except ForeignKeyViolation` num
código de produção, confiando que ele trata o caso: o `except` não pega, e
a exceção sobe como `500`. Aqui foi um teste, e foi o banco que o
corrigiu. É o "pergunte à ferramenta" do `CLAUDE.md` mais uma vez: o nome
do erro é o que a versão em uso levanta, e não o que se lembra.

**O fuso que o container de teste esconde.** O defeito do experimento 6 —
toda data de reunião um dia antes, no Brasil — **nunca aparece** no
container em que os testes rodam, porque ele está em UTC. É o mesmo tipo de
armadilha do `StrictMode` da Parte 11: um ambiente de teste mais gentil
que o real. A correção de `datas.ts` não depende de fuso nenhum: o dia é
criado em UTC (`Date.UTC`) e formatado em UTC (`timeZone: "UTC"`), e a
forma curta, "23/09/2026", nem passa por `Date` — ela só reordena os três
pedaços do texto. O teste fixa `America/Sao_Paulo` e, para provar que o
fuso pegou, confere que naquele fuso `new Date("2026-09-23").getDate()` é
22.

**`process.env.TZ = undefined` grava a palavra "undefined".** Para
restaurar o fuso depois do teste, o reflexo é atribuir `undefined`. Mas o
`process.env` do Node só guarda texto, e converte o que recebe: a
atribuição grava a string `"undefined"`, um fuso inválido — a última linha
do experimento 6. O `vi.unstubAllEnvs()` devolve o valor de antes,
inclusive a **ausência** dele.

**A região de status que nasce falando.** O aviso "Esta semana já está
registrada" aparece justamente quando as partes mudam por baixo, sem o
foco sair do campo de data — e é quando o leitor de tela mais precisa
avisar. A primeira versão montava o `<div role="status">` já com o texto
dentro. Leitores de tela anunciam **mudanças** numa região que já existia;
uma região que nasce com conteúdo costuma não ser lida. A versão final
mantém a região sempre no DOM, vazia, e o texto entra nela.

**O foco que funcionava só na primeira vez.** "Acrescentar parte" leva o
foco ao primeiro campo da parte nova, por um efeito que depende do estado
`focoPara`. Acrescentar a Parte 2, removê-la e acrescentar de novo pedia o
foco para `tipo-1` duas vezes seguidas — e o React não dispara um efeito
quando o estado recebe **o mesmo valor** que já tinha. Na segunda vez, o
foco ficava para trás. A correção é guardar `{ id, vez }`, com o `vez`
subindo a cada pedido: o objeto é sempre novo, e o efeito sempre roda. Há
um teste que faz exatamente o vai e volta.

**A limpeza que o próprio RESTRICT quebraria.** A fixture `criadas` da
Parte 12 apagava as pessoas que o teste criou. Com o histórico apontando
para elas com `RESTRICT`, esse `DELETE` passaria a falhar — a limpeza
seria barrada pela regra que ela deveria respeitar. A fixture foi movida
para o `conftest.py`, para servir aos dois arquivos de teste, e agora
apaga primeiro as designações **dessas** pessoas, e só elas. As datas dos
testes ficam em 2999, longe de qualquer semana real. O `0|0|1` do
experimento 8 é a conferência.

**O formatador que leu o fuso cedo demais.** Esta foi encontrada ao
escrever o capítulo, na terceira mutação do experimento 7, e corrigida
antes do commit. O teste de datas afirma ser "a prova, no fuso onde o erro
apareceria", de que `datas.ts` não depende de fuso. Mas, com o código
voltado ao jeito ingênuo, ele continuou verde.

A causa é a ordem em que as coisas acontecem. O formatador de
`datas.ts` é criado **uma vez**, no nível do módulo:

```ts
const DIA_DA_SEMANA = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  timeZone: "UTC",
});
```

Um `Intl.DateTimeFormat` sem `timeZone` explícito resolve o fuso **no
momento em que é criado**, e o guarda. O módulo é importado quando o
arquivo de teste carrega; o `vi.stubEnv("TZ", …)` roda depois, no
`beforeEach`. O `Date` obedece ao fuso novo — por isso o `getDate() === 22`
passa —, mas o formatador já nasceu em UTC. O mesmo processo do Node
mostra os dois comportamentos lado a lado:

```
formatador criado antes de mudar o TZ: quarta-feira | getDate(): 22
formatador criado depois: terça-feira
resolvedOptions do primeiro: UTC
```

O código de produção está certo — ele passa `timeZone: "UTC"`, e não
depende do fuso de ninguém. O que falhava era a **guarda**: se alguém um
dia tirasse aquele `timeZone`, o teste não avisaria.

A correção foi fazer o fuso valer **antes** de o módulo carregar. Ele saiu
de dentro do teste e foi para o script, no `package.json`:

```json
"teste": "TZ=America/Sao_Paulo vitest run"
```

Com o fuso definido para o processo inteiro, o formatador e o `Date`
nascem os dois em São Paulo. E a guarda do próprio teste mudou de papel:
o `new Date("2026-09-23").getDate() === 22` virou um teste separado, o
primeiro do arquivo, que falha sozinho se um dia o fuso não pegar -- em
vez de os outros passarem por acaso. A mesma mutação de antes (o
`dataLonga` de volta ao jeito ingênuo, sem `timeZone`), agora pelo
`npm run teste`:

```
× mostram o dia certo no fuso do Brasil
Expected: "quarta-feira, 23/09/2026"
Received: "terça-feira, 23/09/2026"
Tests  1 failed | 2 passed (3)
```

Vermelho, como devia. Um efeito colateral bom: os outros testes do front
também passaram a rodar no fuso de quem usa o sistema, e não no do
container.

É a lição da Parte 11 e da Parte 12 pela terceira vez, numa forma nova: o
teste tinha duas metades, e a metade que provava "o fuso pegou" era
verdadeira — para o `Date`. **Um teste que prova a premissa num objeto e
confere o resultado em outro prova menos do que parece.**

## As bordas que ficaram, e por que ficaram

**A última gravação vence.** Contada nas decisões: a trava impede a
intercalação, não a atualização perdida. Com um administrador só, não
acontece. Quando o sistema tiver várias contas que montam a escala, o
controle otimista — versão lida, `409` se mudou — entra antes de a segunda
conta ser criada, e não depois.

**O rascunho que some ao trocar de seção.** Preencher três partes, tocar em
"Irmãs" para conferir um nome e voltar perde o que foi preenchido. A
especificação recomenda guardar o rascunho em memória enquanto a aba
estiver aberta, e isso depende de o dono concordar. Continua registrado lá
como lacuna.

**O histórico do Notion ainda não aparece.** As páginas das irmãs mostram,
por enquanto, só o que foi registrado no Mii. Os pares do export entram na
Parte 14, por tabelas próprias, e a página passa a juntar as duas fontes.

## Em resumo

- **Guarde o fato; calcule o resto.** A matriz sai do histórico, o
  histórico não sai da matriz. Irmã nova é um `INSERT`, e só.
- Dado derivado guardado é um caderninho de saldo: fica com cara de certo
  depois de errado. As 16 páginas do Notion em que duas contagens
  discordam são isso.
- Marca que se marca à mão é dado sem origem. Na página, a marca é só
  leitura; para acender, registra-se a semana.
- **A semana é a unidade de escrita**: `PUT` que substitui é idempotente,
  corrigir é reabrir, e a mesma data duas vezes deixa de existir.
- Uma regra fora do banco só é segura com um caminho único de escrita — e
  um teste estrutural que quebre no dia em que aparecer o segundo.
- Trava consultiva protege uma ideia, não uma linha; `xact` se solta
  sozinha; dois números evitam colisão. Ela não resolve a atualização
  perdida.
- **Teste de concorrência observa a espera** (`pg_locks`); não dorme e
  supõe.
- Nome de erro se pergunta ao banco: `RESTRICT` é `23001`, não `23503`.
- Quem escolhe o índice é o planejador, com volume real; `EXPLAIN` em
  tabela vazia engana.
- `"2026-09-23"` é um dia, não um instante. E o container em UTC nunca vai
  mostrar esse erro.
- Log guarda ids e números, nunca nomes.

---

Anterior: [Parte 12 — O cadastro de pessoas](12-o-cadastro-de-pessoas.md)

Próximo: [Parte 14 — A carga do Notion](14-a-carga-do-notion.md)
