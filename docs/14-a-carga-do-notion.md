# Parte 14 — A carga do Notion

> O que esta parte entrega: as duas tabelas que guardam o histórico vindo
> do Notion, do jeito que o Notion o conhecia; a página da irmã somando
> essa fonte ao que for registrado no Mii; e o comando que faz a carga —
> **simulação por padrão**, gravação numa transação só e uma vez só, e os
> casos que só o dono sabe resolver decididos por **código**, sem que nome
> nenhum precise sair do terminal dele. É a parte em que o Mii deixa de
> começar do zero.

## O problema que existia

No fim da Parte 13, o Mii sabia registrar o que acontece de agora em
diante e não sabia nada do que já tinha acontecido. A página de cada irmã
abria com "Ainda não" em todas as linhas. Os anos de duplas que o dono
marcou no Notion continuavam lá, e só lá.

Isso não é só incômodo. A sugestão de duplas da Parte 15 existe para
cumprir a primeira regra do domínio — **nunca repetir o par na mesma
direção** —, e uma regra dessas é tão boa quanto o histórico que ela
consulta. Com a página vazia, o sistema sugeriria, com toda a confiança,
pares que já aconteceram três vezes. Sem a carga, a primeira coisa que o
Mii faria de útil seria errar.

O capítulo anterior já contou o export em números, e eles dizem que a
carga não é uma cópia. São 45 páginas, das quais 10 vazias; 49 nomes nas
listas, 6 sem página própria; 2 nomes com outra grafia; uma página que
lista a própria irmã; 186 pares marcados contra 172 partes somadas nas
tabelas, discordando em 16 páginas. Cada uma dessas linhas é uma pergunta
que o importador **não pode responder sozinho**. A Irmã que só aparece nas
listas das outras é uma ajudante que nunca ganhou página, ou alguém que
saiu da congregação? A página vazia é de uma irmã nova ou de uma que parou?
"Gamma" nas listas é a "Gama" da página, digitada errado, ou outra pessoa?

E há uma segunda dor, que não é técnica. Quem escreveu o importador foi o
dono conversando com um assistente — e essa conversa passa pela conta
corporativa do Claude, para onde o `CLAUDE.md` proíbe que vá qualquer dado
do Mii. O export tem **nomes reais de terceiros**. As perguntas acima só se
respondem olhando os nomes; e quem ajudava a escrever o código não podia
vê-los. A carga precisava de um jeito de a decisão acontecer com os nomes à
vista de quem decide, e só dele.

## Os conceitos

### Histórico com data e histórico sem data

A Parte 13 deixou uma promessa na tabela `designacao`: **toda linha tem
data e tipo**. Um par do Notion não tem nem uma coisa nem outra. O
checkbox marcado na página da Irmã Alfa diz "a Beta já foi ajudante dela,
alguma vez"; a tabela da mesma página diz "a Alfa conduziu 3 partes de
Iniciando conversas". São dois fatos **soltos**: não há como saber em qual
das 3 partes a Beta estava, nem se estava em alguma delas.

| | `designacao` (o Mii) | `historico_importado_*` (o Notion) |
| --- | --- | --- |
| O que uma linha diz | nesta data, nesta parte, esta principal com esta ajudante | "A já foi principal com B" **ou** "A fez N partes deste tipo" |
| Data | sempre | nunca |
| Tipo por par | sempre | nunca |
| Quantas vezes o par aconteceu | uma linha por vez | só "já aconteceu" |
| Quem grava | a rota da semana, toda semana | o importador, uma vez na vida |
| Pode discordar de si mesma? | não: há uma fonte só | sim — em 16 páginas, os pares e a soma não batem |

A última linha é a que decide o desenho. Transformar um par do Notion
numa `designacao` exigiria **inventar** a data e o tipo. E conciliar pares
e contagens — decidir qual das duas cópias das 16 páginas está certa —
exigiria inventar também. O Mii faz o contrário: guarda o que o Notion
disse, do jeito que disse, em duas tabelas, e deixa as duas discordarem em
paz. A migração diz isso no cabeçalho:

```
As duas nao se derivam uma da outra -- no export, em 16 paginas os
marcados e a soma das contagens nem batem --, e por isso nao ha como
transformar uma na outra sem inventar dado. O Mii guarda o que o Notion
disse, do jeito que disse.
```

### Simular antes de gravar

Um comando de carga tem dois modos possíveis de existir. No primeiro, ele
lê e grava de uma vez: descobre-se o que ele fez olhando o banco depois. No
segundo, ele primeiro **mostra** o que faria, e só grava quando pedido. O
segundo tem nome em inglês, *dry run*; aqui se chama **simulação**.

A analogia é a revisão do carrinho antes de pagar a compra. A loja não
cobra quando você põe o item no carrinho; ela mostra o total, o frete, o
endereço, e só cobra no clique final. Não é porque o comprador seja
descuidado — é porque desfazer uma cobrança é muito mais caro que olhar o
carrinho de novo.

| | Simulação | Gravação |
| --- | --- | --- |
| Toca no banco? | não abre nem conexão | uma transação só |
| Quantas vezes se pode rodar | quantas quiser | uma |
| O que produz | o relatório: números, casos e avisos | o mesmo relatório, e as linhas |
| Custo de errar | rodar de novo | desfazer uma carga com o sistema em uso |
| Como se pede | é o padrão | `--gravar`, de propósito |

A última linha é o princípio do **caminho preguiçoso** mais uma vez:
esquecer a opção leva ao resultado inofensivo. Quem quiser gravar precisa
escrever que quer.

### Idempotente e "uma vez só"

A Parte 13 fez a semana ser gravada por um `PUT` **idempotente**: repetir
o pedido deixa o banco igual, porque ele substitui. A tentação seria fazer
a carga do mesmo jeito — apagar o histórico importado e gravar de novo.
Seria um erro, e a diferença entre os dois casos ensina.

| | O `PUT` da semana | A carga do Notion |
| --- | --- | --- |
| Repetir o mesmo pedido | grava o mesmo estado | somaria as contagens em dobro, se acrescentasse |
| "Substituir" seria seguro? | sim: a semana chega inteira | não: apagaria as pessoas que o dono já editou depois da carga |
| O que fazer na repetição | aceitar | **recusar** e dizer que já foi feita |

Uma semana é um pedaço fechado do histórico, que chega inteiro a cada
gravação. A carga não: depois dela, o dono vai desativar pessoas, acertar
partes, cadastrar gente nova — e uma segunda carga que "substituísse"
passaria por cima disso tudo. Quando repetir não pode ser inofensivo, a
alternativa honesta é **não repetir**. O importador levanta
`ImportacaoRepetida` se o histórico importado já tiver qualquer linha.

### `UNION` e `UNION ALL`

A página da irmã passa a ler de duas fontes, e o SQL tem dois jeitos de
juntar os resultados de duas consultas. Eles parecem iguais, e a diferença
entre eles é a diferença entre uma página certa e uma errada.

| | `UNION ALL` | `UNION` |
| --- | --- | --- |
| O que faz | empilha as linhas das duas consultas | empilha e **tira as repetidas** |
| O mesmo valor nas duas | aparece duas vezes | aparece uma |
| Custo | nenhum além de ler | uma ordenação ou um hash para achar as repetidas |
| Serve para | **somar**: cada linha é uma quantidade que conta | **unir conjuntos**: a pergunta é "está ou não está" |

As duas perguntas da página caem uma de cada lado. "Quantas partes de
Iniciando conversas a Alfa conduziu?" é uma soma: 2 do Notion mais 1 do Mii
são 3, e tirar a "repetida" daria a resposta errada. "Quem já foi ajudante
da Alfa?" é um conjunto: se a Beta está marcada no Notion **e** registrada
de novo no Mii, ela é uma ajudante só, e aparecer duas vezes na lista seria
um defeito. O experimento 6 quebra isso de propósito.

### Distância de Levenshtein

Para achar "Gamma" nas listas quando a página se chama "Gama", o
importador precisa de uma medida de "quase igual". A mais conhecida é a
**distância de Levenshtein**: quantas letras é preciso trocar, pôr ou tirar
para ir de uma palavra à outra. "Gama" e "Gamma" estão a 1 (põe-se um
"m"); "Gama" e "Gema", também a 1 (troca-se uma letra); "Alfa" e "Zeta",
a 3.

Uma letra de diferença é o erro de digitação típico, e é o limite que o
importador usa. A comparação é feita depois de tirar acento, caixa e
espaço sobrando — o que a função `normal` faz —, porque "Ágata" e "agata"
não são um erro de digitação, são a mesma grafia com outro teclado. Esses
o importador une sozinho, e avisa quantos uniu; os de uma letra ele
**pergunta**, porque "Gama" e "Gema" podem muito bem ser duas pessoas.

## As decisões, uma a uma

### Duas tabelas, cada uma com o que o Notion sabe

As tabelas têm o mínimo, e cada restrição conta uma decisão. A de pares:

```sql
CREATE TABLE historico_importado_par (
    principal_id bigint NOT NULL
        REFERENCES pessoa (id) ON DELETE RESTRICT,
    ajudante_id bigint NOT NULL
        REFERENCES pessoa (id) ON DELETE RESTRICT,
    PRIMARY KEY (principal_id, ajudante_id),
    CONSTRAINT historico_importado_par_duas_pessoas
        CHECK (principal_id <> ajudante_id)
)
```

A chave primária é o próprio par, e isso diz o que o checkbox diz: "já
aconteceu", uma vez, sem contagem. Não há `id` artificial porque não há o
que distinguir entre duas linhas com o mesmo par — elas seriam a mesma
informação escrita duas vezes. O `RESTRICT` é o da Parte 13, estendido:
quem está no histórico não pode ser apagada, **venha o histórico de onde
vier**. E o índice extra, `historico_importado_par_por_ajudante`, existe
porque a chave primária começa pela principal e responde a "quem já foi
ajudante da Alfa"; a pergunta inversa, "de quem a Beta já foi ajudante", é
a que a sugestão de duplas vai fazer.

A de contagens tem uma regra que parece detalhe:

```sql
quantidade integer NOT NULL
    CONSTRAINT historico_importado_contagem_positiva
    CHECK (quantidade > 0),
```

No Notion, célula vazia vale zero. No Mii, **zero é ausência de linha**. Sem
o `CHECK`, "a Alfa não fez Fazendo discípulos" poderia ser escrito de dois
jeitos — sem linha, ou com uma linha de zero —, e toda consulta futura
precisaria lembrar dos dois. Um estado com duas representações é um convite
a que uma consulta trate só uma delas.

O nome `historico_importado` também é decisão. Ele diz **de onde a linha
veio**, e com isso diz que nada mais grava ali. Um teste estrutural, irmão
do que a Parte 13 escreveu para `designacao`, exige que só
`importar_notion.py` contenha `INSERT`, `UPDATE` ou `DELETE` nessas
tabelas. Se um dia outra parte do código quiser escrever ali, a suíte
quebra e obriga a pergunta: esse dado é mesmo importado?

### A página soma, une, e não inventa a data

A consulta da contagem passou a juntar as duas fontes antes de agrupar:

```sql
SELECT tipo_de_parte_id, sum(n)
  FROM (
        SELECT tipo_de_parte_id, count(*) AS n
          FROM designacao
         WHERE principal_id = %s
         GROUP BY tipo_de_parte_id
        UNION ALL
        SELECT tipo_de_parte_id, quantidade
          FROM historico_importado_contagem
         WHERE pessoa_id = %s
       ) AS as_duas_fontes
 GROUP BY tipo_de_parte_id
```

E a de ajudantes, a união dos dois conjuntos:

```sql
SELECT ajudante_id FROM designacao WHERE principal_id = %s
UNION
SELECT ajudante_id FROM historico_importado_par WHERE principal_id = %s
ORDER BY ajudante_id
```

A terceira pergunta da página, a última parte, **não mudou**: continua
lendo só `designacao`. O Notion nunca soube datas, e não há o que somar ali.
A página de uma irmã recém-importada mostra as contagens e os pares do
Notion e "Nenhuma parte com data ainda" — que é exatamente a verdade. A
alternativa de preencher a última parte com alguma data fictícia, como o
dia da carga, faria a fila do rodízio da Parte 15 tratar todas as irmãs
como se tivessem feito parte no mesmo dia, e ordenar por um dado inventado.

Repare também que o front não mudou uma linha. A rota devolve o mesmo
formato de antes, e a página continua desenhando o que recebe. Juntar as
fontes no servidor, e não na tela, é o que permite isso: para quem lê a
API, o histórico é um só.

### Um comando rodado à mão, e não uma rota

A carga poderia ser uma tela: "Importar do Notion", um botão, um upload. Não
é, pelo mesmo raciocínio que fez do `criar_usuario` um comando na Parte 4.
Ela roda **uma vez na vida do sistema**. Uma rota de upload ficaria no ar
para sempre, aceitando zip de quem tivesse sessão de administrador, para
servir um único uso — superfície de ataque permanente para uma tarefa de
um dia. E um zip vindo da internet é justamente o tipo de entrada que
precisou de tetos contra bomba, como conta a última decisão.

O comando roda no container da API, com o export montado **só para
leitura** e de uma pasta **fora do repositório**:

```
docker compose run --rm -v /home/cliente/mii-dados:/dados:ro api \
    python -m app.importar_notion /dados/export-notion.zip
```

O `:ro` é o menor privilégio de sempre: o importador não tem motivo para
escrever no export, e então não pode. E a pasta fora do Git não é
detalhe: um arquivo com nomes reais dentro do diretório do repositório está
a um `git add .` de virar dado pessoal no histórico, para sempre.

### Ler, planejar, gravar

O importador tem três funções principais, e a separação é o que torna o
resto possível.

`ler` abre o zip e devolve páginas: título, itens com o checkbox, a tabela.
Não sabe nada de banco. `planejar` recebe as páginas e as decisões do dono,
e devolve um **plano** — quem vira pessoa, com que papel, quais pares,
quais contagens, quais casos estão pendentes, quais avisos dar. Também não
toca em banco. `gravar` recebe o plano e uma conexão, e escreve.

A simulação é `ler` e `planejar`. A gravação é as três. Como as duas
primeiras são funções puras — mesma entrada, mesma saída —, a maior parte
dos testes roda sem banco nenhum, com um zip fictício montado dentro do
teste. E `gravar` **recebe a conexão pronta, em vez de abri-la**, e não
confirma a transação: quem confirma é o `main`, ao sair do `with
psycopg.connect(...)` sem erro. É esse detalhe que deixa os testes rodarem
a carga inteira numa transação que eles mesmos desfazem no fim.

### Tudo ou nada, uma vez só, e um de cada vez

A gravação acontece numa transação só. Se o `INSERT` dos pares falhar
depois de as pessoas já terem sido criadas, as pessoas somem junto. Uma
carga pela metade — 46 pessoas e nenhum par, digamos — seria pior que
nenhuma, porque a página das irmãs pareceria pronta e estaria vazia. Há um
teste que provoca exatamente essa falha no meio e confere que o número de
pessoas voltou ao de antes.

A primeira coisa que a transação faz é travar:

```python
cursor.execute("LOCK TABLE historico_importado_par IN EXCLUSIVE MODE")
```

Sem isso, "uma vez só" tem um buraco: duas cargas disparadas ao mesmo
tempo — dois terminais, um comando repetido sem querer — veriam, cada uma,
as tabelas vazias, e as duas gravariam. A trava faz a segunda esperar a
primeira terminar; quando ela finalmente olha, a carga já está lá, e ela
recusa. A Parte 13 usou uma trava **consultiva** porque a semana nova não
tinha linha nem tabela própria para travar; aqui há uma tabela que é
exatamente a coisa a proteger, e travá-la é mais direto. O modo `EXCLUSIVE`
deixa outras sessões lerem a tabela enquanto a carga roda, e impede que
escrevam — e que outra carga pegue a mesma trava.

E, antes de qualquer coisa, a gravação **recusa com caso pendente**. Se uma
das perguntas do dono ficou sem resposta, `--gravar` sai com código 2 e a
lista dos códigos que faltam. A alternativa — gravar o que dá e deixar o
resto para depois — produziria uma carga que depois precisaria de uma
segunda carga, que é justamente o que "uma vez só" proíbe.

### Os casos, e os códigos que não mudam

Os casos que só o dono resolve caem em três grupos, e cada caso ganha um
código:

- **A** — o nome aparece nas listas das outras e não tem página. Opções:
  `ajudante`, `principal`, `desativada`, `fora`.
- **B** — a página existe e está vazia. Mesmas opções, com `principal` como
  padrão quando ela entra.
- **C** — o nome das listas difere em uma letra do título de uma página.
  Opções: `mesma` ou `diferente`.

O relatório da simulação mostra cada caso com o código e, no terminal do
dono, com o nome; a decisão volta **pelo código**:

```
--decisoes "A1=desativada,A2=fora,B9=fora,C1=mesma" --gravar
```

Isso só funciona se o código for uma promessa: **o A1 da simulação tem de
ser o A1 da gravação**. O dono lê a simulação, pensa, talvez durma sobre o
assunto, e grava no dia seguinte com os códigos anotados. Se os códigos
dependessem de algo que muda entre uma rodada e outra, a decisão cairia na
pessoa errada — e em silêncio, porque "A1=fora" continua sendo uma decisão
válida sobre **alguma** pessoa.

Duas coisas poderiam mudar os códigos, e as duas foram fechadas.

A primeira é a **ordem das páginas dentro do zip**. Um export feito de novo
pode trazer os arquivos em outra ordem. Por isso cada grupo é numerado pela
ordem **alfabética dos nomes**, nunca pela ordem em que o zip os entrega, e
há um teste que monta o mesmo export nas duas ordens e compara os códigos.

A segunda foi um **defeito de desenho**, pego antes de os testes existirem.
Quem responde `diferente` num caso C está dizendo "esta é outra pessoa, sem
página" — que é a definição do grupo A. A primeira ideia era empurrar o
nome para o grupo A. Só que aí o grupo A ganharia um membro conforme a
**resposta** dada em C, e os códigos A seguintes andariam uma casa: o A2
anotado na simulação viraria o A3 na gravação. A versão final dá à pessoa
separada o tratamento do grupo A — só ajudante, porque ela não tem página —
sem renumerar nada. Há um teste com esse nome: responder `diferente` não
muda os outros códigos.

> **Um identificador que o usuário anota precisa ser estável contra tudo
> que o usuário pode mudar** — inclusive as respostas que ele mesmo dá.

### "Desativada", a opção que nasceu da resposta do dono

A primeira versão tinha três opções para os grupos A e B: `ajudante`,
`principal` e `fora`. Diante da lista, o dono respondeu duas delas de um
jeito que não cabia: "são principal e ajudante, mas estão fora". Eram
irmãs que participaram e não participam mais.

`fora` estaria errado para elas. `fora` quer dizer "esta pessoa não entra",
e os pares com ela são descartados — o que apagaria do histórico das outras
irmãs que elas já fizeram parte juntas. Se uma delas voltasse, o Mii a
sugeriria com quem ela já fez par. A opção nova, `desativada`, é o mesmo
que desativar pela tela na Parte 12: a pessoa entra, os pares com ela
entram, e ela fica fora da escala até alguém a reativar.

A distinção que o dono fez sem jargão é a de **dado histórico** e **estado
atual**. "Já fez parte com a Alfa" é um fato, e continua verdadeiro depois
que ela saiu; "está na escala" é um estado, e mudou. Descartar o fato
porque o estado mudou é perder informação que não volta.

As respostas finais, só em códigos: A1 e A3, `desativada`; A2 e A4,
`fora`; de B1 a B8 e B10, `principal`; B9, `fora`; C1 e C2, `mesma` — nos
dois casos C, a grafia certa era a do título da página.

### Quem pode ser principal ganha os quatro tipos

O Notion não diz quais partes cada irmã faz. O importador podia deixar
todas sem tipo nenhum, ou marcar todos. A decisão do dono foi **marcar
todos** e desmarcar depois o que não se aplica: é mais rápido tirar uma
marca de quem não faz Fazendo discípulos do que pôr quatro em cada uma das
46. E o erro que sobra é o menos grave: uma irmã com tipo a mais aparece na
lista de principais daquela parte, pelo cadastro, e o dono a vê; uma com
tipo a menos apareceria em "Fora do cadastro", como se não pudesse.

Só os tipos **ativos** entram, e se um dos quatro que o Notion conhece
estiver faltando ou inativo, a carga para e diz qual — nome de tipo não é
dado pessoal, e pode aparecer na mensagem.

### Pessoa já cadastrada: reaproveitar é decisão

Se o dono cadastrou uma irmã à mão antes da carga, o importador a encontra
pelo nome normalizado e usa o cadastro que existe, **sem alterá-lo**: o que
o dono escreveu vale mais que o palpite do importador. Mas só com
`--reaproveitar`.

A razão é que juntar pelo nome normalizado é juntar "Irmã Ágata Teste" com "Irmã Agata
Teste", e essas podem ser duas pessoas. Sem a opção, a carga recusa e diz
**quantas** coincidiram — não quais, porque a mensagem sai também nos
caminhos sem nomes. O dono confere no Mii e decide.

E o nome não é único no cadastro, de propósito, desde a Parte 12. Duas
homônimas cadastradas à mão que nada têm a ver com o export não travam a
carga. Só trava o caso em que a carga **precisaria escolher** entre duas —
um nome do export que bate com duas pessoas já cadastradas —, porque aí
qualquer escolha seria um chute.

### Uma regra só para quem grava nome

A tela de cadastro recusava, desde a Parte 12, nomes vazios, longos demais
ou com caracteres invisíveis do Unicode — o espaço de largura zero, a
inversão bidirecional. O importador, na primeira versão, gravava o que viesse
do Notion. Os nomes do export entravam no banco **por outra porta**, e a
porta dos fundos não tinha fechadura.

A correção foi mover a regra para uma função só, `pessoas.problema_no_nome`,
e fazer as duas portas a usarem:

```python
def problema_no_nome(nome: str) -> str | None:
    """O que há de errado com um nome já sem espaços nas pontas, ou `None`.

    Uma regra só, usada por quem grava pessoa: a rota de cadastro e a carga
    do Notion. Se cada uma tivesse a sua, a carga poderia gravar o nome que
    a tela recusaria.
```

A rota traduz o código de problema na mensagem da tela; a carga conta
quantos nomes falharam e para, pedindo que se corrija no Notion. E a regra
vale para **todos** os nomes do arquivo, não só os que viram pessoa: um nome
que a decisão tirou da carga ainda aparece no relatório, e um escape de
terminal num nome — uma sequência que muda a cor, apaga a linha ou move o
cursor — mexeria na tela de quem roda o comando.

É a instrução do `CLAUDE.md` — "antes de escrever código novo, verifique
se já existe função que resolve" — aplicada ao contrário: a função existia,
só que presa dentro de um validador do Pydantic, onde a carga não a
alcançava.

### Decidir vendo os nomes, sem mostrar os nomes

Esta é a decisão que não aparece no código, e é a mais importante da
parte.

O dono precisava ver os nomes para responder às perguntas; o assistente com
quem ele escrevia o importador não podia vê-los, porque a conversa passa
pela conta corporativa. A saída foi fazer o **terminal do dono** ser o
único lugar onde nome e caso aparecem juntos, e fazer a resposta voltar por
um canal que não carrega nome — o código.

Na prática, foram dois passos. Antes de o importador existir, um script
**fora do repositório**, na mesma pasta do export, listou os casos com
nomes para o dono. Depois, o próprio importador passou a fazer isso na
simulação. Para ter certeza de que os códigos do script e do importador
apontavam para as mesmas pessoas — senão as respostas dadas ao primeiro
cairiam em outras pessoas no segundo —, a conferência foi feita dentro do
container, comparando os dois lados e imprimindo **só `True`**, dezesseis
vezes. Nos dois casos C, a pergunta "qual das duas grafias é a certa?" foi
respondida do mesmo jeito: uma comparação que imprime um booleano, e nunca
a string.

Depois da carga, a limpeza: o zip foi movido para fora da pasta do Git; as
cópias extraídas usadas na análise foram apagadas; e os nomes do export
foram procurados em todos os arquivos da branch, com zero coincidências.

O modo `--sem-nomes` existe para o mesmo fim, do lado do comando: ele troca
cada nome do relatório por `<nome oculto>`, e é o que se pode colar numa
conversa, num chamado ou num capítulo como este. É também onde a revisão
achou o defeito mais instrutivo da parte, contado nas armadilhas.

### Tetos na leitura, porque o cabeçalho do zip pode mentir

Um zip guarda, para cada arquivo, o tamanho comprimido e o tamanho
original. Um arquivo feito de um caractere repetido milhões de vezes se
comprime a quase nada: é a **bomba de zip**, e a auditoria de segurança
mediu 443 MB de memória ocupados ao ler, do jeito ingênuo, um zip de
200 KB. O export real tem 45 páginas e poucos KB; nada nele é perigoso.
Mas o comando lê um arquivo que veio de fora, e um comando que cai sem
memória leva junto o container em que roda.

O importador tem três tetos: mil páginas, 256 KB por página, 8 MB no
total. Muito acima do export real, muito abaixo do que derrubaria algo. E
o teto por página é aplicado **lendo**, e não perguntando:

```python
with z.open(info) as arquivo:
    conteudo = arquivo.read(MAXIMO_POR_PAGINA + 1)
```

Conferir o `file_size` do cabeçalho antes de ler seria mais simples e não
protegeria de nada: quem monta um zip malicioso escreve no cabeçalho o
tamanho que quiser. Pedir no máximo o teto mais um byte é a medida que não
depende de o arquivo dizer a verdade — se vierem mais bytes que o teto, a
página é grande demais, e o importador para sem ter lido o resto. O
experimento 5 mede as duas formas.

### Mensagens de erro que não levam nome, nem senha

Toda mensagem de erro do importador cita a **posição** da página no
export — "página 3 do export: contagem não numérica" — e nunca o nome.
Parece exagero até se lembrar do formato do export: cada página é um
arquivo cujo nome é o nome da irmã. As exceções do próprio módulo `zipfile`
citam o nome do arquivo, e por isso o importador não as repassa: ele as
captura e levanta a própria mensagem, com `from None`, para que nem a
cadeia de exceções carregue a original.

A falha do banco segue a regra do `criar_usuario`: o comando mostra só o
**tipo** do erro, e não a mensagem, porque a mensagem do psycopg pode
trazer a URL de conexão — com a senha. Um teste simula a falha com uma
mensagem que contém `senha-secreta` e confere que a palavra não aparece.

## Os experimentos

Os experimentos 1 e 6 mexem só com o esquema e com uma cópia do código;
os de 2 a 5 usam um export **fictício**, montado no diretório temporário
com o mesmo formato do real — Irmã Alfa, Beta, Gama, Delta, Épsilon e uma
Irmã D'Ômega, com apóstrofo de propósito. O export verdadeiro não foi
aberto para escrever este capítulo, e o banco foi consultado só por
contagens.

### 1. As tabelas, como o banco as vê

```
$ docker compose run --rm -T migracao alembic history
49c5a3ec6839 -> 763afaec32e9 (head), criar historico importado
f60032e2bebe -> 49c5a3ec6839, criar tabela designacao
04937881142d -> f60032e2bebe, criar tabelas de pessoa
ffcdbb82289a -> 04937881142d, criar tabela sessao
2b95d4bb597a -> ffcdbb82289a, criar tabela tentativa de login
<base> -> 2b95d4bb597a, criar tabela usuario
```

```
$ docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d historico_importado_par" -c "\d historico_importado_contagem"'
         Table "public.historico_importado_par"
    Column    |  Type  | Collation | Nullable | Default 
--------------+--------+-----------+----------+---------
 principal_id | bigint |           | not null | 
 ajudante_id  | bigint |           | not null | 
Indexes:
    "historico_importado_par_pkey" PRIMARY KEY, btree (principal_id, ajudante_id)
    "historico_importado_par_por_ajudante" btree (ajudante_id)
Check constraints:
    "historico_importado_par_duas_pessoas" CHECK (principal_id <> ajudante_id)
Foreign-key constraints:
    "historico_importado_par_ajudante_id_fkey" FOREIGN KEY (ajudante_id) REFERENCES pessoa(id) ON DELETE RESTRICT
    "historico_importado_par_principal_id_fkey" FOREIGN KEY (principal_id) REFERENCES pessoa(id) ON DELETE RESTRICT

         Table "public.historico_importado_contagem"
      Column      |  Type   | Collation | Nullable | Default 
------------------+---------+-----------+----------+---------
 pessoa_id        | bigint  |           | not null | 
 tipo_de_parte_id | bigint  |           | not null | 
 quantidade       | integer |           | not null | 
Indexes:
    "historico_importado_contagem_pkey" PRIMARY KEY, btree (pessoa_id, tipo_de_parte_id)
Check constraints:
    "historico_importado_contagem_positiva" CHECK (quantidade > 0)
Foreign-key constraints:
    "historico_importado_contagem_pessoa_id_fkey" FOREIGN KEY (pessoa_id) REFERENCES pessoa(id) ON DELETE RESTRICT
    "historico_importado_contagem_tipo_de_parte_id_fkey" FOREIGN KEY (tipo_de_parte_id) REFERENCES tipo_de_parte(id) ON DELETE RESTRICT
```

O que **não** está ali diz tanto quanto o que está: nenhuma coluna de
data, nenhuma de tipo no par, nenhum `id` artificial. E o `downgrade`
existe, mas não foi rodado; o docstring dele avisa que, em produção, ele
apaga a carga do Notion.

### 2. A simulação, com nomes

É o que o dono vê no terminal dele — aqui, com o export fictício. O
`$S` é o diretório temporário; as linhas de progresso do Compose foram
omitidas:

```
$ docker compose run --rm -T -v "$S"/dados:/dados:ro api python -m app.importar_notion /dados/ficticio.zip

Pessoas: 5 (0 só ajudante, 0 desativada(s))
Pares (principal -> ajudante): 5
Contagens por tipo: 5, somando 8 partes

A. Só nas listas das outras, sem página (opções: ajudante, principal, desativada, fora)
   A1. Irmã Delta  -- sem página, em 1 listas, marcada 1 vez(es)  (sem decisão)

B. Páginas vazias (opções: principal, ajudante, desativada, fora)
   B1. Irmã Épsilon  -- página vazia, em 1 listas das outras, marcada 0 vez(es)  (sem decisão)

C. Diferem em uma letra de uma página (opções: mesma, diferente)
   C1. na lista: Irmã Gamma  |  página: Irmã Gama  (sem decisão)

Aviso: a página de Irmã D'Ômega marca a própria irmã; ignorado
Aviso: 1 nome(s) escrito(s) com outro acento ou caixa nas listas; unido(s) à página
Simulação: nada foi gravado. Use --gravar para gravar.
```

Cada caso vem com o que ajuda a decidir: em quantas listas o nome aparece e
quantas vezes foi marcado. Uma irmã sem página, marcada em doze listas, é
quase certamente uma ajudante frequente; uma presente em uma lista e nunca
marcada talvez nem seja da congregação. O segundo aviso é o "irma beta",
em minúsculas e sem acento na página da Alfa, unido à Beta sem pergunta. E
os números de cima já contam as pendências do jeito mais conservador: a
Épsilon, sem decisão, entra como principal; a Delta, sem decisão, não entra.

### 3. O `--sem-nomes`, com um apóstrofo e uma decisão errada

O mesmo export, sem nomes, com uma decisão válida e outra com código que
não existe:

```
$ docker compose run --rm -T -v "$S"/dados:/dados:ro api python -m app.importar_notion /dados/ficticio.zip --sem-nomes --decisoes "A1=desativada,Z9=fora"

Pessoas: 6 (0 só ajudante, 1 desativada(s))
Pares (principal -> ajudante): 5
Contagens por tipo: 5, somando 8 partes

A. Só nas listas das outras, sem página (opções: ajudante, principal, desativada, fora)
   A1. <nome oculto>

B. Páginas vazias (opções: principal, ajudante, desativada, fora)
   B1. <nome oculto>  (sem decisão)

C. Diferem em uma letra de uma página (opções: mesma, diferente)
   C1. <nome oculto>  (sem decisão)

Aviso: uma página marca a própria irmã; ignorado
Aviso: 1 nome(s) escrito(s) com outro acento ou caixa nas listas; unido(s) à página
Aviso: a decisão Z9=fora não corresponde a caso nenhum
Simulação: nada foi gravado. Use --gravar para gravar.
```

Três coisas a ler. A Delta, decidida como `desativada`, passou a contar:
6 pessoas, 1 desativada, e o A1 perdeu o "(sem decisão)". O aviso da
página que marca a si mesma é justamente o da Irmã D'Ômega, a do
apóstrofo — e saiu sem nome, porque este aviso **nasceu** com uma versão
sem nome, em vez de ser mascarado depois. E o `Z9=fora`, um código que não
existe, virou aviso: sem ele, o dono acharia que decidiu e só descobriria o
erro na hora de gravar — ou nunca, se o código errado coincidisse com outro
caso.

### 4. As recusas

Gravar com casos pendentes (só a saída de erro):

```
$ docker compose run --rm -T -v "$S"/dados:/dados:ro api python -m app.importar_notion /dados/ficticio.zip --sem-nomes --gravar 2>&1 >/dev/null
Faltam decisões: A1, B1, C1
```

Com tudo decidido — e contra o banco de desenvolvimento, que **já tem a
carga real**:

```
$ docker compose run --rm -T -v "$S"/dados:/dados:ro api python -m app.importar_notion /dados/ficticio.zip --sem-nomes --decisoes "A1=ajudante,B1=principal,C1=mesma" --gravar 2>&1 >/dev/null

o histórico do Notion já foi importado. Nada foi gravado.
```

Este é o `ImportacaoRepetida` na prática: a transação abriu, travou a
tabela, contou as linhas das duas tabelas importadas, achou a carga real e
desistiu antes do primeiro `INSERT`.
Uma contagem depois, para confirmar que nada entrou — pessoas e pares:

```
$ docker compose exec -T db sh -c 'psql … -At -c "select (select count(*) from pessoa), (select count(*) from historico_importado_par)"'
46|178
```

### 5. A bomba de zip, medida

Uma página fictícia de 200 milhões de espaços, comprimida. Um script lê a
página das duas formas, cada uma num processo novo, e mostra o pico de
memória do processo:

```
comprimido: 194,423 bytes | declarado: 200,000,013 bytes
ingenuo: leu 200,000,013 bytes, pico de memória 396 MB
comprimido: 194,423 bytes | declarado: 200,000,013 bytes
com_teto: leu 262,145 bytes, pico de memória 15 MB
```

Menos de 200 KB no disco, quase 400 MB na memória do jeito ingênuo — a
mesma ordem de grandeza dos 443 MB da auditoria. Com o teto, o processo
leu 262.145 bytes, que são exatamente 256 KB mais um: o byte que prova que
havia mais. E o importador, diante do mesmo arquivo:

```
$ docker compose run --rm -T -v "$S"/dados:/dados:ro api python -m app.importar_notion /dados/bomba.zip --sem-nomes
Não foi possível ler o export: página 1 do export grande demais
```

"Página 1", e não o nome do arquivo — que, no zip de teste, é
`Irmã Alfa 1a2b3c.md`, como no export do Notion.

### 6. Quebrar o `UNION` de propósito

O método das partes anteriores: numa cópia do código **dentro do
container**, trocar os dois `UNION` de `designacoes.py` por `UNION ALL` e
rodar o teste que junta as duas fontes:

```
$ docker compose run --rm -T api sh -c 'cp -r /app /tmp/m && cd /tmp/m && sed -i "s/^            UNION$/            UNION ALL/" app/designacoes.py && grep -n "UNION" app/designacoes.py && pytest -q -p no:cacheprovider tests/test_designacoes.py -k "soma_o_que_veio"'
144:                    UNION ALL
172:        # UNION, e não UNION ALL: o mesmo par pode estar nas duas fontes
178:            UNION ALL
        assert de_a["contagem"] == [{"tipo_de_parte_id": tipos[0], "quantidade": 3}]
>       assert de_a["ajudantes"] == sorted([b, c])
E       assert [1350, 1351, 1351] == [1350, 1351]
E         
E         Left contains one more item: 1351
E         Use -v to get more diff
======================= 1 failed, 19 deselected in 0.44s =======================
```

A linha 144 já era `UNION ALL` — é a soma das contagens, e ali ele é o
certo; a primeira asserção, a do 3, passou. A 178 é a mutação, e o teste
pegou: a irmã `1351` aparece duas vezes entre as ajudantes. É a irmã que o
teste inseriu **de propósito** nas duas fontes — marcada no Notion e
registrada de novo no Mii. Sem esse par repetido, o teste passaria com a
mutação dentro, porque nenhum par estaria nas duas fontes para ser
duplicado. **Um teste de `UNION` sem dado repetido não testa o `UNION`.**

### 7. A carga real, só em números

A carga verdadeira foi feita pelo dono, no terminal dele. As linhas
abaixo são as do relatório que o comando imprime — as que não levam nome
— e a simulação e a gravação deram as mesmas:

```
Pessoas: 46 (0 só ajudante, 2 desativada(s))
Pares (principal -> ajudante): 178
Contagens por tipo: 78, somando 172 partes
Aviso: 8 par(es) com quem ficou de fora não entram
Aviso: 2 nome(s) escrito(s) com outro acento ou caixa nas listas; unido(s) à página
```

E o banco, consultado agora, só por contagens:

```
$ docker compose exec -T db sh -c 'psql … -c "SELECT (SELECT count(*) FROM pessoa) AS pessoas, (SELECT count(*) FROM pessoa WHERE NOT ativa) AS desativadas, …"'
 pessoas | desativadas | so_ajudante | pares | contagens | partes | designacoes 
---------+-------------+-------------+-------+-----------+--------+-------------
      46 |           2 |           0 |   178 |        78 |    172 |           0
(1 row)

 pessoas_com_as_4_partes 
-------------------------
                      46
(1 row)
```

As contas fecham com o que o capítulo anterior contou no export. Pessoas:
45 páginas, menos a B9, que ficou de fora, mais A1 e A3, que entraram
desativadas — 46. Os outros quatro nomes sem página são A2 e A4, fora, e
os dois casos C, unidos às páginas. Pares: os 186 marcados, menos os 8 que
envolviam A2 e A4 — 178. As 172 partes são exatamente as 172 somadas nas
tabelas; como a B9 tinha página vazia, não havia contagem dela a perder. E
nenhuma irmã ficou "só ajudante": as duas únicas candidatas naturais eram
as do grupo A, e o dono as quis desativadas, não ajudantes.

As 46 com os quatro tipos incluem as duas desativadas, e está certo: o
cadastro diz o que ela **pode** fazer; a desativação diz que ela não está
na escala. Se voltar, volta com o que podia.

### 8. A suíte, e o skip que não é defeito

```
$ docker compose run --rm api pytest -q
collected 151 items

tests/test_config.py ..                                                  [  1%]
tests/test_designacoes.py ....................                           [ 14%]
tests/test_importar_notion.py ............ssss................sssss..s   [ 41%]
tests/test_login.py ..........                                           [ 47%]
tests/test_pessoas.py .......................................            [ 73%]
tests/test_rede.py .......                                               [ 78%]
tests/test_saude.py .....                                                [ 81%]
tests/test_seguranca.py ..........                                       [ 88%]
tests/test_sessao.py ..................                                  [100%]

======================= 141 passed, 10 skipped in 26.36s =======================

$ docker compose run --rm api sh -c 'ruff check . && mypy'
All checks passed!
Success: no issues found in 29 source files
```

Os dez `s` são os testes que gravam uma carga. Eles pedem a fixture
`transacao`, que olha o histórico importado antes de começar; com o banco
de desenvolvimento já carregado, ela pula:

```
$ docker compose run --rm -T api pytest -q -rs tests/test_importar_notion.py
SKIPPED [1] tests/test_importar_notion.py:256: o banco de desenvolvimento já tem a carga real do Notion
…
```

Pular é a escolha certa aqui, e vale entender por quê. Esses testes rodam a
carga numa transação que desfazem no fim; o banco sai intacto de qualquer
jeito. Mas a primeira coisa que `gravar` faz é recusar se já houver carga —
e, no banco de desenvolvimento, sempre haverá. Rodar ali seria ver dez
testes falharem por `ImportacaoRepetida`, o que ensinaria o dono a ignorar
vermelho. Na esteira de CI, o banco nasce vazio a cada rodada, e os dez
rodam. O skip diz o motivo em voz alta, em vez de o teste passar sem
testar.

E a conferência que esta parte tornou obrigatória, contada nas armadilhas —
as sessões válidas no banco, depois da suíte:

```
 sessoes_validas 
-----------------
               1
(1 row)
```

A sessão do dono, no navegador, sobreviveu à suíte inteira e aos
experimentos.

## Armadilhas desta parte

Duas revisões leram o importador antes de ele ser dado como pronto —
backend e segurança. Nenhuma achou nada explorável; a de segurança achou
três caminhos por onde nomes vazariam no modo que existia para não
vazá-los. E a armadilha que mais ensina nem estava no código desta parte.

**O reload que deslogava.** Durante o trabalho desta parte, o dono fez uma
pergunta: "sempre que dou reload sou deslogado; é por isso que se
implementa WebSocket?". A pergunta mistura duas coisas que vale separar.

| | Cookie de sessão | WebSocket |
| --- | --- | --- |
| Para que serve | o servidor **reconhecer** quem pede | o servidor **empurrar** dados sem ser perguntado |
| Sobrevive ao reload? | sim: o navegador o manda de novo a cada pedido | não: a conexão cai e é reaberta |
| Resolve "continuar logado"? | é exatamente o papel dele | não — e ele mesmo precisaria da sessão para saber quem está do outro lado |

O Mii já tinha, desde a Parte 6, a peça certa: um cookie `httpOnly` com a
sessão, validado no servidor a cada pedido. Um reload manda o cookie de
novo, e `/api/eu` diz quem é. Se o reload deslogava, o problema não era de
arquitetura; era a sessão deixando de valer. E o log da API contou isso:
`/api/eu` respondendo `200` em vários reloads seguidos e, de repente,
`401`. O cookie continuava sendo enviado; era o servidor que não o
reconhecia mais. A sessão tinha sido **invalidada no banco**.

A causa estava num teste da Parte 6:

```python
cursor.execute("UPDATE sessao SET expira_em = now() - interval '1 minute'")
```

Sem `WHERE`. O teste queria envelhecer a sessão do usuário de teste para
provar que sessão expirada não vale — e envelhecia **todas**. Como a suíte
roda no banco de desenvolvimento, cada rodada expirava também a sessão do
dono no navegador. O defeito existia desde a Parte 6, e demorou a aparecer
porque só se manifesta numa combinação específica: alguém logado no
navegador **enquanto** a suíte roda no mesmo banco. É a falha silenciosa em estado puro: a suíte passava, a sessão
expirada era o comportamento correto do sistema, e o sintoma aparecia em
outro lugar — o navegador —, na hora errada, com cara de outro problema.

A correção restringe o `UPDATE` às sessões do usuário de teste:

```python
UPDATE sessao SET expira_em = now() - interval '1 minute'
 WHERE usuario_id = (SELECT id FROM usuario WHERE email = %s)
```

E a prova foi a que importa: sessões válidas do dono contadas antes da
suíte, `1`; depois, `1`. O experimento 8 repete a conferência.

Procurando o mesmo padrão, apareceu um irmão no `conftest.py`:
`DELETE FROM tentativa_login`, também sem filtro, limpando a tabela antes e
depois de cada teste de login. No banco de desenvolvimento, isso apagava o
histórico de tentativas **reais** — que é a defesa contra força bruta da
Parte 5. Ninguém notaria: a tabela só serve para barrar um ataque, e um
ataque em desenvolvimento não acontece. Mas o hábito iria para qualquer
ambiente em que a suíte rodasse. A correção filtra pelo endereço com que o
cliente de teste aparece. O `TestClient` se apresenta como `testclient`,
que não é um IP, e o `ip_do_cliente` da Parte 5 o registra como `0.0.0.0`
— endereço que nenhum navegador tem. O `ruff` acusou a constante com a
regra S104, que fala de servidor escutando em todas as interfaces; aqui é
só um valor de filtro, e o `noqa` ganhou um comentário dizendo isso.

> A Parte 12 estabeleceu que **os testes só apagam o que criaram**. A regra
> valia para `DELETE` e faltava para `UPDATE`. **Teste que roda no banco
> de desenvolvimento compartilha o banco com uma pessoa**, e todo comando
> dele que não diga `WHERE` está mexendo no dado dela.

**A máscara que não cobria o apóstrofo.** A primeira versão do
`--sem-nomes` montava o relatório com nomes e, no fim, trocava por
`<nome oculto>` tudo o que estivesse entre aspas simples. Os avisos
citavam nomes com `{nome!r}`, e o `repr` de uma string do Python usa aspas
simples — **a não ser que a string tenha um apóstrofo**. Uma reconstrução
do mecanismo, com a Irmã D'Ômega:

```
$ docker compose run --rm -T api python -c "…"
a página de "Irmã D'Ômega" marca a própria irmã
a página de "Irmã D'Ômega" marca a própria irmã
```

A primeira linha é o aviso; a segunda, o aviso depois da máscara.
Idênticas. O `repr` escolheu aspas duplas, a expressão regular procurava
simples, e o nome passou inteiro — no único modo cuja razão de existir é
não mostrar nomes. Nada acusaria: o relatório tinha `<nome oculto>` em
todo caso A, B e C, e parecia limpo.

A correção não foi uma expressão regular melhor. Cada aviso agora **nasce**
com as duas versões:

```python
@dataclass(frozen=True)
class Aviso:
    com_nomes: str
    sem_nomes: str
```

Quem escreve o aviso escreve as duas frases, e o relatório escolhe uma. Não
há mais o que mascarar, e não há mais caractere que escape. O teste
`test_sem_nomes_nao_vaza_nome_nenhum_nem_com_apostrofo` usa justamente um
nome com apóstrofo.

> **Privacidade que depende de máscara falha no primeiro caractere
> inesperado.** A máscara tenta adivinhar, depois, onde está o dado; a
> separação decide, antes, que ele não entra.

**O nome da irmã no nome do arquivo.** A revisão achou mais dois caminhos
do mesmo vazamento. Duas mensagens de erro do importador citavam o nome
da página; e as exceções do `zipfile` citam o nome do arquivo, que no
export do Notion **é** o nome da irmã. Um zip fictício com um byte
estragado:

```
BadZipFile -> Bad CRC-32 for file 'Designações Irmãs/Irmã Alfa 1a2b3c.md'
```

Repassar essa mensagem ao terminal, num `--sem-nomes`, seria vazar o nome
pelo lugar em que ninguém procura: a mensagem de erro de uma biblioteca.
Por isso o importador cita a posição da página e descarta a exceção
original. A lição cabe numa pergunta a fazer sempre que um dado sensível
estiver num nome de arquivo, numa URL ou numa chave: **quem mais imprime
isso sem me perguntar?**

**O código que mudaria de dono.** Contado nas decisões, e repetido aqui
porque é o tipo exato de falha silenciosa que o projeto teme. Se responder
`diferente` num caso C renumerasse os códigos A, o dono gravaria
"A2=fora" pensando numa pessoa e descartaria outra. Nenhum erro: A2 existe,
`fora` é opção válida. O histórico de uma irmã sumiria da página das
outras, e ninguém saberia por quê. Foi pego no desenho, antes de haver
teste; o teste veio depois, para que continue pego.

**Os nomes que entravam pela porta dos fundos.** A validação de nome
morava num validador do Pydantic, na rota. Qualquer outro caminho que
gravasse pessoa — e a carga foi o primeiro — simplesmente não passava por
ela. Um espaço de largura zero num título do Notion viraria uma irmã de
nome que parece vazio, cadastrada por um caminho que a tela jamais
permitiria. **Validação que mora na porta da frente só protege quem entra
por ela.** Regra de integridade de dado mora onde todos os caminhos passam
— a função compartilhada, ou o banco.

**O cabeçalho que mente.** Proteger-se da bomba de zip conferindo o
`file_size` é a armadilha dentro da armadilha: o número vem do próprio
arquivo, escrito por quem o montou. O experimento 5 mostra o custo de não
ter teto; a decisão conta por que o teto é aplicado lendo.

**Juntar por nome parecido sem perguntar.** A primeira versão reaproveitava
sozinha a pessoa já cadastrada com o mesmo nome normalizado. Com o dono
cadastrando irmãs à mão antes da carga, "Irmã Ágata Teste" no Mii e "Irmã Agata Teste" no
Notion seriam unidas em silêncio — e, se fossem duas pessoas, o histórico
de uma passaria a ser da outra. É uma decisão, e decisão é do dono: daí o
`--reaproveitar`.

## Em resumo

- **Guarde o que a fonte disse, do jeito que disse.** Histórico sem data
  vai em tabela própria; transformá-lo em `designacao` seria inventar data
  e tipo.
- Somar é `UNION ALL`; unir conjuntos é `UNION`. E o teste do `UNION`
  precisa ter um valor nas duas fontes, ou não testa nada.
- Carga é **simulação por padrão**, numa transação só, uma vez só, com
  trava contra duas ao mesmo tempo. Quando repetir não pode ser inofensivo,
  recuse.
- Decisão do usuário por **código estável** — estável contra a ordem do
  arquivo e contra as próprias respostas dele.
- Fato histórico e estado atual são coisas diferentes: quem saiu fica
  **desativada**, com os pares, e não **fora**.
- Uma regra só para quem grava o mesmo dado; validação na porta da frente
  não protege a dos fundos.
- **Privacidade não se mascara depois; se separa antes.** E nome em nome
  de arquivo aparece em mensagem de erro de biblioteca.
- Teto de leitura se aplica lendo, porque o cabeçalho do zip pode mentir.
- **Teste no banco de desenvolvimento compartilha o banco com uma pessoa.**
  `UPDATE` e `DELETE` sem `WHERE` num teste mexem no dado dela — e o
  sintoma aparece longe, como "o reload desloga".
- Continuar logado é papel do cookie de sessão; WebSocket serve para o
  servidor empurrar dados.

---

Anterior: [Parte 13 — As designações](13-as-designacoes.md)

Próximo: [Parte 15 — As regras do rodízio](15-as-regras-do-rodizio.md)
