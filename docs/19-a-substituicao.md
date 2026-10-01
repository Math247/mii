# Parte 19 — A substituição

> O que esta parte entrega: duas colunas novas em `designacao`,
> `principal_substituta` e `ajudante_substituta`, `boolean NOT NULL DEFAULT
> false` — uma marca **por papel**, que diz que aquela irmã só cobriu a
> parte de outra. No motor, o `Rodizio` não atualiza a última parte de quem
> foi substituta, mas conta o par. Na página da irmã, a "Última parte"
> ignora a substituição, como a fila, e ganha a linha "Depois, cobriu uma
> parte em 30/09/2026, como ajudante. Substituição não mexe no lugar dela na
> fila."; para isso o histórico devolve `ultima_substituicao` e
> `substituicoes_depois`. Em Registrar semana, o botão de texto **Marcar
> substituição**, que abre em cada cartão um grupo com uma caixa por papel,
> e uma frase a mais no aviso de sucesso. A fila não mostra nada.

## O problema que existia

Numa quarta-feira de outubro, a escala dizia: Parte 2, Irmã Alfa como
principal, Irmã Beta como ajudante. Na segunda, a Irmã Beta avisou que não
ia poder. A Irmã Gama fez no lugar dela. A reunião aconteceu, a parte
aconteceu, e agora o dono abre a semana no Mii para deixar o registro
igual ao que houve.

Até esta parte, ele tinha duas saídas, e as duas erravam.

A primeira era **não mexer**: deixar Beta no registro. É mentira, e a fila
acredita nela. Para o sistema, Beta fez parte em outubro, e desce para o
fim da fila; Gama não fez, e continua no topo. O par Alfa com Gama, que
aconteceu, não conta — a regra 1 pode sugeri-lo de novo daqui a um mês,
como se fosse inédito. E o par Alfa com Beta, que não aconteceu, conta, e
some das sugestões para sempre.

A segunda era **trocar o nome**: pôr Gama no lugar de Beta. Agora o
registro diz a verdade sobre quem fez, e Beta volta sozinha ao lugar dela.
Mas Gama paga a conta. Ela fez uma parte que não era dela, num favor de
última hora, e a fila a manda para o fim, atrás de todas que ainda não
fizeram a delas. Na volta seguinte, Gama vai esperar a vez como se tivesse
tido a sua. O dono resumiu o incômodo numa frase: **"já que foi
substituição, não é justo retirá-la."**

O defeito não era de regra; era de **vocabulário**. O registro só sabia
dizer um fato — quem fez a parte —, e a situação tinha dois: quem fez, e
**se ela fez no lugar de outra**. Com um só, o sistema era obrigado a
escolher entre mentir sobre o par e ser injusto com a fila. Esta parte dá ao
registro a segunda palavra, e o capítulo mostra que quase todo o resto sai
de graça do modelo que as Partes 13 e 15 construíram.

## Os conceitos

### A escala de plantão: o plantão coberto aconteceu, e a vez não muda

A analogia é a escala de plantão de um hospital. A enfermeira que cobre o
plantão de uma colega doente **fez o plantão**: ele conta no mês dela, ela
trabalhou ao lado de quem estava lá, e ninguém finge que não. Mas ela
**não perde a vez** na roda: o plantão dela, o que a escala lhe deu,
continua marcado para quando era. A colega doente, por sua vez, não fez, e
volta a dever o plantão.

A substituição no Mii é exatamente isso, e a graça está em que "contar" não
é uma pergunta só. Cada parte do sistema faz uma pergunta diferente ao
mesmo registro, e cada uma tem a sua resposta:

| Quem pergunta | A pergunta | A parte coberta conta? |
| --- | --- | --- |
| A fila (regra 2) | há quanto tempo foi a vez dela? | **não** |
| A alternância (regra 3) | qual foi o papel da última vez dela? | **não** |
| A "Última parte" da página | quando foi a última parte dela? | **não** |
| O par (regra 1) | esta dupla já aconteceu? | sim |
| "Já foi" / "Ainda não" na página | quem já foi ajudante dela? | sim |
| A contagem de partes | quantas partes ela fez? | sim |

A linha que separa as duas metades é a mesma da analogia. As três de cima
falam da **vez** dela — do rodízio, de quem vem agora. As três de baixo
falam do que **aconteceu** — de com quem ela esteve e quanto ela fez. A
substituição mexe no que aconteceu e deixa a vez em paz.

### A marca é do papel, e não da designação

A primeira ideia de modelagem que ocorre é uma coluna só: `substituicao
boolean` na linha da designação, "esta parte teve substituição". Ela não
serve, e o motivo é o centro do desenho: **quem cobre é uma pessoa, e não
uma parte.**

Uma designação tem duas pessoas. Numa semana, quem não pôde foi a
ajudante, e a Gama cobriu; noutra, foi a principal; numa terceira, rara, as
duas designadas avisaram, e duas outras fizeram. Uma coluna por designação
diria "houve substituição aqui" sem dizer **quem** substituiu — e é
exatamente o "quem" que a fila precisa saber, porque é a posição dessa
pessoa que não pode mudar. A pergunta errada teria de ser respondida de
novo em algum outro lugar.

| | Uma coluna na designação | Uma coluna por papel |
| --- | --- | --- |
| O que afirma | "esta parte teve substituição" | "esta **principal** só cobriu", "esta **ajudante** só cobriu" |
| Diz quem cobriu | não | sim |
| As duas cobriram | não distingue de uma só | as duas marcadas |
| O que a fila faz com ela | teria de adivinhar qual das duas poupar | pula a última parte de quem está marcada |

Por isso são duas colunas, `principal_substituta` e `ajudante_substituta`,
e a docstring da migração diz a razão numa frase: "Uma marca por papel,
porque a principal pode ser a substituta, a ajudante pode ser, ou as duas."

E há uma coluna que **não** nasceu, e ela ensina tanto quanto as outras:
não há `substituida_id`, a irmã que não pôde. A migração explica: "Quem foi
substituída volta para a fila sozinha: ela sai do registro, e a fila é
calculada do histórico. Por isso não há coluna para ela." Guardá-la seria
guardar um fato que nenhuma regra lê — e, pelo mesmo raciocínio do motivo
das ausências na Parte 18, dado sem uso é só dado a proteger. Se um dia o
dono quiser saber "quantas vezes a Irmã Beta foi substituída", a pergunta
volta, com uma regra que a use.

### O fato é gravado; a interpretação é da leitura

A Parte 13 trocou a matriz de checkboxes do Notion por um **histórico**: o
banco guarda só as designações, e "quem já fez com quem" e a fila são
derivados na leitura. A Parte 15 levou a derivação para o `Rodizio`. Esta
parte é a prova de que a troca valeu, porque a marca nova entra no modelo
**sem mudar a natureza dele**.

A marca não é "a posição da Gama na fila é a 3ª". Isso seria dado derivado
armazenado — a fila congelada no banco, que envelheceria a cada semana
gravada. A marca é um **fato sobre o que aconteceu**: "nesta parte, a Gama
fez como ajudante, no lugar de outra". Quem decide o que esse fato
significa para a vez dela é o `Rodizio`, em tempo de leitura, toda vez que
alguém pede a fila:

```python
for d in sorted(designacoes, key=lambda d: d.data):
    # A substituta não sai do lugar na fila: "já que foi
    # substituição, não é justo retirá-la". A última parte dela
    # continua sendo a anterior -- e, com ela, o papel que conta
    # para a alternância.
    if not d.principal_substituta:
        self._ultima[d.principal_id] = UltimaParte(d.data, "principal")
    if not d.ajudante_substituta:
        self._ultima[d.ajudante_id] = UltimaParte(d.data, "ajudante")
    # O par aconteceu, e conta para a regra 1, substituta ou não.
    self._quando[(d.principal_id, d.ajudante_id)] = d.data
```

São dois dicionários, e a tabela de cima inteira está neles. `_ultima` é a
**vez** — a fila e a alternância leem dele —, e a substituta o pula.
`_quando` é o **que aconteceu** — a regra 1 lê dele —, e conta sempre.

A consequência prática é que a interpretação pode mudar sem migração. Se o
dono um dia decidir que a substituição deve, sim, mexer na fila — digamos,
só a partir da segunda no mesmo mês —, a mudança é neste laço, e vale para
todo o histórico de uma vez, inclusive o passado. Com a posição gravada, a
mesma mudança exigiria recalcular e regravar a fila de todas.

### A irmã que não pôde: a regra que não precisa ser escrita

Metade do problema desta parte se resolve **sem uma linha de código**, e
vale olhar por que.

Quando o dono troca Beta por Gama e salva, a designação de Beta naquela
data deixa de existir. A fila é derivada do histórico; para ela, a última
parte de Beta volta a ser a anterior, e Beta volta sozinha ao lugar em que
estaria se nunca tivesse sido designada. Não há "devolver Beta à fila",
porque ela nunca saiu de lugar nenhum: o lugar dela é uma conta, e a conta
mudou porque o dado mudou.

É o mesmo padrão da Parte 18, onde a ausente não precisou de regra para
voltar ao topo — quem não faz parte por um mês sobe sozinha. E é o que a
matriz do Notion não fazia. Lá, a mesma correção pedia mexer em dois
checkboxes na página da Irmã Alfa — desmarcar Beta, marcar Gama — e lembrar
que a ordem do rodízio, que ninguém anotava, também tinha mudado. **O
histórico transforma correções em edições de uma linha**, e as
consequências se recalculam sozinhas. O `CLAUDE.md` tem esta regra entre as
que não podem ser desfeitas por acidente: se uma mudança voltar a exigir
manutenção manual, ela está errada.

## As decisões, uma a uma

### As três do dono: a fila ignora, o par conta, a contagem conta

As decisões de **o quê** foram do dono, e cada uma responde uma pergunta
diferente.

**A fila ignora a participação da substituta.** É a frase dele sobre
justiça, e o teste `test_a_substituta_nao_sai_do_lugar_na_fila` a escreve
como afirmação: a Irmã Bravo do teste nunca fez parte, cobriu uma principal
em 14/10, e continua sem última parte — e na frente da fila.

**O par conta como feito.** A regra 1 existe para que as duplas variem —
para que cada irmã faça com cada outra, nas duas direções, antes de
repetir. Se Alfa e Gama fizeram a parte juntas, a dupla aconteceu,
substituição ou não; sugeri-la de novo como inédita seria repetir um par
achando que não repetia. A alternativa — a substituição não contar para o
par — teria parecido "mais coerente" com a fila, e erraria a pergunta: a
fila pergunta pela vez, o par pergunta pelo que houve.

**A contagem de partes conta.** "Partes como principal" responde quanto
ela fez, e ela fez. Um "(substituta)" ao lado do número, que a spec recusou,
pediria ao dono uma conta que o sistema já fez.

### A migração: `NOT NULL DEFAULT false`, e por que isso é barato

```sql
ALTER TABLE designacao
    ADD COLUMN principal_substituta boolean NOT NULL DEFAULT false,
    ADD COLUMN ajudante_substituta boolean NOT NULL DEFAULT false
```

A tabela `designacao` do banco de desenvolvimento tem as semanas reais, e
a escolha do tipo da coluna foi sobre elas.

**`NOT NULL`, e não uma coluna que aceita nulo.** Uma coluna booleana que
aceita `NULL` tem três estados, e a pergunta "ela só cobriu?" tem dois. O
terceiro obrigaria toda leitura a decidir o que `NULL` quer dizer — "não
sabemos"? "não"? —, e a Parte 15 já mostrou o que um `NULL` inesperado faz
com uma consulta: `NOT principal_substituta` com `NULL` dá `NULL`, e o
`WHERE` descarta a linha em silêncio. A última parte de todas as irmãs
sumiria da página.

**`DEFAULT false`, porque é a verdade sobre o passado.** Toda designação
gravada até aqui foi feita por quem estava designada — o Mii não sabia
registrar outra coisa. A docstring diz: "toda designação que já existe foi
feita por quem estava designada, e continua valendo como era." Com o
padrão `false`, as linhas antigas leem exatamente o comportamento
anterior, e a fila de amanhã é idêntica à de hoje.

**E é barato, porque não reescreve a tabela.** Até o PostgreSQL 10,
acrescentar uma coluna com valor padrão reescrevia a tabela inteira: cada
linha ganhava o `false` gravado no disco, com a tabela travada durante a
cópia. Do 11 em diante, para um padrão que não muda de uma linha para
outra, o banco guarda o valor **no catálogo**, e as linhas antigas o
recebem na leitura. A mudança é de metadado: dura o tempo de gravar uma
linha no catálogo, qualquer que seja o tamanho da tabela. O experimento 2
mostra o banco confirmando isso.

O caminho alternativo mais comum em tutorial — acrescentar a coluna
anulável, rodar um `UPDATE` para preencher, e depois um `SET NOT NULL` —
faria três passos, reescreveria cada linha no `UPDATE`, e varreria a tabela
inteira no terceiro para conferir que não há nulo. Numa tabela pequena
como a do Mii, a diferença não se mede em tempo; mede-se em passos que
podem falhar pela metade.

Antes de aplicar a migração no banco de dev, o backup da Parte 10, com a
restauração conferida: `mii_2026-09-30_185513.dump`. O `downgrade` apaga as
duas colunas e, com elas, todas as marcas — "as designações ficam, e a fila
volta a contá-las", diz a docstring —, então ele é o tipo de passo que
merece um backup antes, mesmo num banco que parece de teste.

### A alternância segue a última parte de verdade

Esta decisão não estava no pedido do dono; foi levada a ele com o
argumento, **e espera a confirmação dele** quando esta parte foi escrita.
O argumento está no comentário do laço: "A última parte dela
continua sendo a anterior -- e, com ela, o papel que conta para a
alternância."

O cenário é o do teste `test_a_alternancia_segue_o_papel_da_ultima_parte_de_verdade`.
A Irmã Alfa foi ajudante em 07/10, na vez dela. Em 14/10, cobriu uma
principal. Na próxima vez dela, deveria ser o quê?

Se a alternância contasse a substituição, a última vez da Alfa teria sido
como principal, e a regra 3 a empurraria para ajudante — de novo. Na
sequência das partes que eram **dela**, ela faria ajudante duas vezes
seguidas, porque um favor feito no meio entrou na conta. Com a alternância
seguindo a última parte de verdade, ela alterna nas vezes dela, e o favor
fica de fora, como ficou da fila.

E há um segundo motivo, que é de consistência e não de justiça. A fila, a
alternância e a opção da seleção ("foi principal") leem o mesmo
`_ultima`. Se a alternância lesse outra "última parte", a tela diria "foi
ajudante" na opção e o sistema a trataria como se tivesse sido principal:
duas respostas para a mesma pergunta, na mesma tela. **Um conceito, um
lugar onde ele é calculado.**

### A "Última parte" da página concorda com a fila — e diz o que ficou de fora

A página da irmã tem uma seção "Última parte", e a pergunta era qual
última: a mais recente de todas, ou a que conta para a fila?

A decisão foi a que conta, e o comentário da consulta diz por quê:

```python
# Sem as partes em que ela só cobriu outra irmã: a "última parte" da
# página é a do rodízio, e a fila ignora a substituição. As duas
# telas não podem discordar sobre a mesma irmã.
```

Se a página dissesse "30/09, como ajudante" e a fila, "23/09 · principal",
o dono teria duas respostas para a mesma irmã e nenhuma forma de saber qual
vale. Mas a decisão tem um custo, e a spec o nomeou: o dono abre a página
da Irmã Gama, lembra que ela fez parte semana passada, vê uma data de um
mês atrás — e conclui que o sistema **perdeu o registro**.

A resposta foi uma linha a mais, abaixo da "Última parte", só quando existe
uma substituição **mais recente** que ela:

```
Depois, cobriu uma parte em 30/09/2026, como ajudante. Substituição não mexe no lugar dela na fila.
```

A primeira frase diz que o registro existe. A segunda diz por que ele não
está na linha de cima. E há um caso em que um texto antigo ficaria falso:
se a única parte da irmã foi uma substituição, a frase de sempre, "Nenhuma
parte com data ainda", mentiria. Nesse caso ela vira **"Nenhuma parte que
conte para a fila ainda."**, seguida da mesma linha. O comentário no JSX:
"'Nenhuma parte com data' seria falso: ela fez, só que cobrindo."

Para a tela saber disso, o histórico devolve dois campos novos, e a conta
fica no backend:

```python
cursor.execute(
    """
    SELECT count(*)
      FROM designacao
     WHERE ((principal_id = %s AND principal_substituta)
         OR (ajudante_id = %s AND ajudante_substituta))
       AND data > %s
    """,
    (pessoa_id, pessoa_id, ultima.data if ultima else datetime.date.min),
)
```

O `data > %s` é o "depois" da frase. Substituições **anteriores** à última
parte de verdade não entram: elas já ficaram para trás, e a linha de cima é
mais nova que elas. E o `datetime.date.min` é a resposta para quem não tem
última parte nenhuma — a Parte 16 deixou anotado que **agregação sobre um
filtro precisa de resposta para a lista vazia**. Sem última parte, "depois"
quer dizer "desde sempre", e o menor dia que o tipo representa diz isso sem
um segundo texto de consulta. Esse `>` foi, aliás, a linha que uma mutação
tocou sem ser pega, na terceira armadilha.

### Um botão discreto, em qualquer semana

A decisão de **onde** marcar foi da spec do `ux-ui`, e a régua dela é uma
frase: substituição é **exceção rara** num formulário que já é denso no
celular. O controle precisa estar à mão no dia em que ela acontece e não
pesar nos outros onze meses.

Por isso ele é um botão de texto por cartão, "Marcar substituição", que
abre no lugar um grupo com uma caixa por papel. Duas caixas sempre à vista
custariam uns 100px por parte — numa semana de quatro partes, quase uma
tela de celular — e convidariam ao toque do polegar que desce para chegar a
Salvar. O rótulo de cada caixa traz o **nome e o papel**, "Irmã Delta, como
ajudante", porque quem marca está pensando na Irmã Delta, e não "no papel
de ajudante". A legenda é uma pergunta, "Quem fez a parte no lugar de outra
irmã?", porque quem usa a tela uma vez por mês pode não lembrar o que o
sistema chama de "substituta", mas não tem como não entender a pergunta.

A escolha que mais pesou, e que foi ao dono, é **em quais semanas** o botão
aparece. Três regras foram pesadas:

| Regra | O que ganha | Por que foi recusada ou aceita |
| --- | --- | --- |
| Só na semana reaberta | "substituir" pressupõe designação anterior | recusada: o dono registra semanas passadas do zero, copiando do Hourglass, e ali a substituição já pode estar anotada |
| Na reaberta ou numa data de hoje para trás | tira o botão do planejamento do mês | recusada: a regra é invisível — o botão some e volta conforme a data — e barra o caso da irmã que avisa antes, numa semana ainda não registrada |
| Em qualquer semana, com a dupla completa | o botão está sempre no mesmo lugar | **recomendada**, com o custo declarado: uma linha a mais em cada cartão do planejamento |

Foi a implementada, à espera da confirmação do dono. O custo vale ser dito
em voz alta: dá para marcar uma substituta
numa semana que ainda nem aconteceu. O sistema não impede, porque não tem
como saber se houve designação antes, e o princípio do `CLAUDE.md` é que a
escolha do dono é aceita.

"Com a dupla completa" é a mesma regra de Outra sugestão, e pelo mesmo
motivo: o grupo é rotulado pelos nomes, e sem os dois nomes não há o que
rotular. Não é bloqueio — salvar exige os dois nomes de qualquer jeito.

### Trocar o nome tira a marca daquele papel

A marca é uma afirmação sobre **uma pessoa**: "a Irmã Delta fez no lugar
de outra". Não é sobre uma cadeira. Se o nome da ajudante muda, a
afirmação era sobre alguém que já não está ali, e mantê-la seria
transferi-la, calada, para outra pessoa. O comentário de `mudar` dá o caso
mais comum, que nem é substituição:

```ts
// A marca de substituta é sobre uma pessoa, e não sobre o papel:
// trocar o nome a tira. O caso mais comum é corrigir um nome
// copiado errado, e a marca não pode passar, calada, para outra.
```

A alternativa — a marca ficar com o papel — era mais cômoda num caso só: o
dono marca a Irmã Delta, percebe que quem cobriu foi a Irmã Eco, e troca o
nome. Com a marca saindo, ele toca mais uma vez na caixa. Um toque a mais
num caso raro, contra uma marca que muda de dono sem ninguém ver: a
recomendação, implementada e levada ao dono para confirmar, é que ela saia.

Para a saída não passar despercebida, a caixa desmarca à vista, com o nome
novo no rótulo, e o grupo ganha a linha neutra "A marca da ajudante saiu,
porque o nome mudou." Outra sugestão, que troca a dupla inteira, segue a
mesma regra por papel: a marca de quem ficou, fica; a de quem saiu, sai; e,
se saíram as duas, "As marcas saíram, porque a dupla mudou." Não há caso
especial para Outra sugestão; há a regra, aplicada a cada papel.

### A marca mora no rascunho, e vai sempre ao salvar

No front, a marca não é um estado à parte. Ela mora no `Rascunho` de cada
parte, ao lado dos nomes:

```ts
/** Se a principal ou a ajudante só cobriram a parte de outra irmã. */
principalSubstituta: boolean;
ajudanteSubstituta: boolean;
```

com um terceiro campo, `substituicaoAberta`, que diz se o grupo está
aberto. Morar no rascunho quer dizer que a marca segue as mesmas regras
dos nomes sem código novo: ela sai ao recomeçar o formulário, some com as
partes de uma semana reaberta quando a data muda, fica com as partes feitas
do zero. E o grupo **não se fecha sozinho** depois de aberto — fechar
debaixo do dedo tiraria da vista o que a pessoa acabou de abrir.

A decisão mais importante dessa camada está em `comoParte`, que converte o
rascunho para o formato da API:

```ts
/**
 * A parte como a API a grava. As marcas de substituta vão sempre: uma
 * semana reaberta e salva de novo sem elas perderia a substituição sem
 * ninguém perceber.
 */
```

O raciocínio junta duas decisões de partes diferentes. Da Parte 13: salvar
**substitui a semana inteira** — apaga as partes daquela data e grava as da
tela. Desta parte: na API, os campos são opcionais, com `false` por padrão,
para que um cliente que não conhece a marca continue registrando partes
comuns. Cada decisão é boa sozinha. Juntas, criam uma armadilha: um
cliente que **esquecesse** de mandar a marca, ao salvar de novo uma semana
reaberta, gravaria `false` por cima do `true` — e a Irmã Gama perderia a
proteção na fila sem erro, sem aviso, e sem nenhuma mudança visível na
tela. Mandar as marcas sempre, inclusive quando são `false`, fecha essa
porta no único lugar que a abre. E é a mesma regra que dá ao dono o jeito
de **corrigir** uma marca feita por engano: desmarcar e salvar tira a marca
do registro, o que o teste `test_regravar_sem_a_marca_a_tira_do_registro`
confere.

Do lado da leitura, `comoRascunho` abre o grupo quando a semana reaberta
tem alguma marca: "a caixa marcada é o único lugar do cartão que diz isso".
Uma semana com substituta que chegasse com o grupo fechado esconderia o
único sinal de que há algo marcado.

### Marcar não é editar a semana

Na Parte 16, a tela aprendeu a descartar respostas velhas: cada mudança na
semana incrementa um contador de `edicoes`, e uma sugestão que volta com o
contador diferente do que tinha ao sair é jogada fora — ela foi calculada
para uma semana que já não existe. Trocar um nome ou um tipo passa por
`mudouASemana`, que incrementa o contador.

Marcar uma substituta **não passa**, e a docstring de `marcarSubstituta`
diz por quê: "não é troca de nome nem de tipo, e não deve descartar uma
sugestão em andamento nem apagar o resumo do Preencher." A sugestão não
depende da marca — fila, pares e sugestão já são calculados **sem** a data
em edição, então o que se marca nesta semana só pesa nas seguintes. Jogar
fora uma resposta certa porque a pessoa tocou numa caixa seria fazê-la
pedir de novo à toa. O teste "marcar com uma sugestão no ar não a descarta:
a resposta não depende da marca" confere isso, e a mutação S14, "marcar
conta como edição", é pega.

Pela mesma razão, **marcar não é trocar**: "Trocado por você" fala da
combinação de tipo, principal e ajudante, e a marca não muda nenhum dos
três. As etiquetas da sugestão ficam.

Essa decisão estava certa. E foi ela, somada a outra decisão certa da Parte
16, que produziu a falha silenciosa desta parte — a primeira das
armadilhas.

### Onde a marca aparece depois, e onde não aparece

A spec decidiu quatro lugares, e o mais instrutivo é o quarto.

**No cartão, só a caixa marcada**, e nenhuma etiqueta. A lista de
etiquetas é a de **regra afrouxada**, e substituição não afrouxa regra
nenhuma; misturá-la ali ensinaria a ler a lista como "coisas registradas".
**No aviso de sucesso, uma frase**: "A substituta continua no mesmo lugar
da fila." (ou "As substitutas continuam…"). O aviso existe para os efeitos
invisíveis do salvamento, e este é o mais invisível: a pessoa salvou uma
semana em que a Gama fez parte, e a Gama não foi para o fim. **Na página,
a linha do "Depois"**, contada acima.

**Na fila, nada.** A linha da Irmã Gama continua dizendo a data e o papel
da última parte que conta. Acrescentar "· cobriu em 30/09" foi pesado e
recusado: a fila responde "quem vem agora, e por quê", e o porquê é a parte
que conta; uma segunda data faria o dono comparar as duas para entender a
posição, e quebraria a linha do celular. **A página é para o histórico; a
fila, para a ordem.** A spec registra, com honestidade, que o argumento
contrário é bom — é na fila que aparece a pergunta "por que ela está tão
alto?" —, e a decisão foi ao dono.

## Os experimentos

Os testes de rota criam as próprias pessoas ("Irmã Teste Substituição X",
Y e Z) e gravam em junho de 2999, datas que só este arquivo usa: gravar
uma semana apaga o que houver naquela data. O único experimento que olhou
o banco de dev leu o catálogo, e não as designações.

### 1. A regra e as rotas, pelo nome dos testes

A suíte da substituição, rodada para este capítulo:

```
$ docker compose exec -T api pytest -v -p no:cacheprovider tests/test_substituicao.py
============================= test session starts ==============================
platform linux -- Python 3.13.15, pytest-9.1.1, pluggy-1.6.0 -- /usr/local/bin/python3.13
rootdir: /app
configfile: pyproject.toml
plugins: cov-7.1.0, anyio-4.15.1
collecting ... collected 9 items

tests/test_substituicao.py::test_a_substituta_nao_sai_do_lugar_na_fila PASSED [ 11%]
tests/test_substituicao.py::test_a_ajudante_substituta_tambem_nao_sai_do_lugar PASSED [ 22%]
tests/test_substituicao.py::test_o_par_com_a_substituta_conta_como_feito PASSED [ 33%]
tests/test_substituicao.py::test_a_alternancia_segue_o_papel_da_ultima_parte_de_verdade PASSED [ 44%]
tests/test_substituicao.py::test_a_marca_e_gravada_e_lida_de_volta PASSED [ 55%]
tests/test_substituicao.py::test_a_pagina_e_a_fila_ignoram_a_substituicao_mas_contam_o_par PASSED [ 66%]
tests/test_substituicao.py::test_a_substituicao_antes_da_ultima_parte_nao_entra_na_conta PASSED [ 77%]
tests/test_substituicao.py::test_quem_so_cobriu_nao_tem_ultima_parte_e_conta_todas PASSED [ 88%]
tests/test_substituicao.py::test_regravar_sem_a_marca_a_tira_do_registro PASSED [100%]

============================== 9 passed in 1.67s ===============================
```

Os quatro primeiros não tocam o banco: `Feita` ganhou as duas marcas, e o
`Rodizio` roda sobre uma lista em memória, como na Parte 15. São a tabela
da escala de plantão escrita como afirmações — não sai do lugar, nem como
ajudante, o par conta, a alternância segue a parte de verdade. O sexto é o
mesmo contrato visto de fora, pela API: numa única rodada ele confere que a
última parte da página e a da fila são **a mesma** (02/06, ajudante), que a
página sabe da substituição (09/06, principal), e que a contagem, a lista
de ajudantes e `/api/pares` contam a parte coberta. Os três últimos são os
que a terceira armadilha trouxe.

### 2. A migração que não reescreveu a tabela

Perguntado ao catálogo do Postgres, depois de a migração ter sido aplicada
no banco de dev:

```
$ docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT attname, atthasmissing, attmissingval FROM pg_attribute WHERE attrelid = '\''designacao'\''::regclass AND attname LIKE '\''%substituta'\'' ORDER BY attnum;" -c "SELECT version();"'
       attname        | atthasmissing | attmissingval 
----------------------+---------------+---------------
 principal_substituta | t             | {f}
 ajudante_substituta  | t             | {f}
(2 rows)

                                         version                                         
-----------------------------------------------------------------------------------------
 PostgreSQL 18.6 on x86_64-pc-linux-musl, compiled by gcc (Alpine 15.2.0) 15.2.0, 64-bit
(1 row)
```

`atthasmissing = t` quer dizer: existem linhas nesta tabela gravadas
**antes** de a coluna existir, e elas não têm o valor no disco. Quando uma
delas é lida, o Postgres entrega o `attmissingval` — aqui, `{f}`, o
`false` do `DEFAULT`. É o mecanismo do PostgreSQL 11 em diante, visto por
dentro: as semanas reais do banco de dev não foram tocadas pela migração, e
mesmo assim todas leem `false`. As linhas gravadas depois têm o valor no
disco, como qualquer coluna.

Isso vale para um padrão **constante**. Um padrão que muda de linha para
linha — `clock_timestamp()`, `random()`, `gen_random_uuid()` — não pode
morar no catálogo, porque cada linha antiga precisaria de um valor
diferente, e aí o Postgres reescreve a tabela como fazia antes do 11.
`false` é o caso mais barato que existe.

### 3. O nome acessível não é o `textContent`

A primeira armadilha de acessibilidade, reproduzida sem o código do Mii:
dois botões, com o jsdom e a `dom-accessibility-api` que o front já usa
nos testes. O primeiro com o espaço **dentro** do texto só para leitor de
tela; o segundo com o espaço **fora**:

```
$ docker compose exec -T front node -e '…'
a textContent: "Marcar substituição na Parte 1" | nome: "Marcar substituiçãona Parte 1"
b textContent: "Marcar substituição na Parte 1" | nome: "Marcar substituição na Parte 1"
```

O `textContent` dos dois é idêntico, com o espaço onde deveria estar. O
**nome acessível** do primeiro cola as palavras. O cálculo do nome
acessível não é o `textContent`: ele percorre os filhos do botão e monta o
nome pedaço a pedaço, e, nessa montagem, o espaço que abria o `<span>` se
perdeu. Fora do `<span>`, o espaço é um pedaço de texto próprio entre os
dois, e sobrevive. É o nome
acessível, e não o `textContent`, que o leitor de tela fala, que o controle
por voz procura, e que o `getByRole(..., { name })` do Testing Library
confere. A armadilha, com a história, está logo abaixo.

### 4. A tela, pelos nomes dos testes

Os testes de tela da substituição, rodados para este capítulo:

```
$ docker compose exec -T -e NO_COLOR=1 -e TZ=America/Sao_Paulo front npx vitest run --reporter=verbose src/telas/Semana.test.tsx | grep …
 ✓ src/telas/Semana.test.tsx > a substituição > só aparece com a dupla completa, e o foco vai para a primeira caixa 334ms
 ✓ src/telas/Semana.test.tsx > a substituição > salvar grava a marca, e o aviso diz que a substituta não sai do lugar 382ms
 ✓ src/telas/Semana.test.tsx > a substituição > com duas marcadas, o aviso vai para o plural; sem nenhuma, não diz nada 649ms
 ✓ src/telas/Semana.test.tsx > a substituição > marcar não é trocar: as etiquetas da sugestão ficam 658ms
 ✓ src/telas/Semana.test.tsx > a substituição > a semana reaberta chega com o grupo aberto, e trocar o nome tira só aquela marca 318ms
 ✓ src/telas/Semana.test.tsx > a substituição > esvaziar um papel tira a caixa dele, e o grupo continua aberto 556ms
 ✓ src/telas/Semana.test.tsx > a substituição > Outra sugestão troca a dupla, e a marca de quem saiu vai junto 1166ms
 ✓ src/telas/Semana.test.tsx > a substituição > marcar com uma sugestão no ar não a descarta: a resposta não depende da marca 949ms
 ✓ src/telas/Semana.test.tsx > a substituição > marcar com o Preencher no ar não se perde quando a resposta chega 712ms
 ✓ src/telas/Semana.test.tsx > a substituição > a fila não muda de lugar quem só cobriu 53ms
 ✓ src/telas/Semana.test.tsx > a página da irmã > depois da última parte que conta, diz a substituição mais recente 25ms
 ✓ src/telas/Semana.test.tsx > a página da irmã > se ela só cobriu, não diz que não há parte nenhuma 46ms
 Test Files  1 passed (1)
      Tests  72 passed (72)
```

De novo, como nas Partes 16 e 18, os testes que valem mais são os que
falam do que acontece **entre** duas coisas: marcar com uma sugestão no
ar, marcar com o Preencher no ar, trocar o nome de quem estava marcada. O
nono é o que a primeira armadilha trouxe.

### 5. As mutações do backend

O método das partes anteriores, com a rodada de controle na primeira linha
e, entre parênteses, quantos testes caíram. A primeira rodada, feita
durante a implementação:

```
B0 CONTROLE: sem mutacao: ESCAPOU (0) | ============================= 232 passed in 33.14s =============================
B1 substituta principal sai do lugar: PEGA (3) | ======================== 3 failed, 229 passed in 33.51s ========================
B2 substituta ajudante sai do lugar: PEGA (1) | ======================== 1 failed, 231 passed in 32.99s ========================
B3 carregar sem a marca: PEGA (1) | ======================== 1 failed, 231 passed in 32.92s ========================
B4 grava sem a marca: PEGA (1) | ======================== 1 failed, 231 passed in 33.36s ========================
B5 le sem a marca: PEGA (1) | ======================== 1 failed, 231 passed in 32.97s ========================
B6 ultima conta a substituicao: PEGA (1) | ======================== 1 failed, 231 passed in 33.32s ========================
B7 pagina sem a substituicao: PEGA (1) | ======================== 1 failed, 231 passed in 33.57s ========================
B8 conta todas as substituicoes: ESCAPOU (0) | ============================= 232 passed in 33.03s =============================
B9 contagem sem as substituicoes: PEGA (1) | ======================== 1 failed, 231 passed in 32.85s ========================
```

Repare na coluna da direita: o **resumo do pytest** ao lado do veredito.
É ele que deixa ver que o controle rodou os 232 testes, e que "escapou"
quer dizer "232 passaram", e não "nenhum rodou" — a régua conferida, como a
Parte 16 ensinou. B3, B4 e B5 são a marca perdida em cada
um dos três lugares por onde ela atravessa — o `carregar` do motor, o
`INSERT` e o `SELECT` da semana. A B8 escapou, e é a terceira armadilha.
Depois do teste novo:

```
B0 CONTROLE: sem mutacao: ESCAPOU (0) | ============================= 233 passed in 33.37s =============================
B8 conta todas as substituicoes: PEGA (1) | ======================== 1 failed, 232 passed in 33.43s ========================
```

### 6. As mutações do front

A rodada final, com o controle `S0`:

```
S0 CONTROLE: sem mutacao: ESCAPOU (0)
S1 trocar nome mantem a marca: PEGA (2)
S2 caixa marca o papel errado: PEGA (3)
S3 salvar sem a marca da ajudante: PEGA (1)
S4 reaberta chega fechada: PEGA (1)
S5 aviso sempre no singular: PEGA (1)
S6 outra sugestao mantem a marca: PEGA (1)
S7 outra sugestao tira as duas: PEGA (2)
S8 sem foco na caixa: PEGA (1)
S9 botao sem dupla completa: PEGA (1)
S10 pagina sem a linha: PEGA (3)
S11 pagina sempre uma parte: PEGA (1)
S12 pagina sem o Depois: PEGA (2)
S14 marcar conta como edicao: PEGA (2)
S15 preencher desfaz a marca: PEGA (1)
S16 anuncio sem a parte: PEGA (1)
S13 pagina com o texto antigo: PEGA (1)
```

S3 é o `comoParte` sem uma das marcas — a substituição que se perderia
calada ao salvar de novo. S6 e S7 são as duas maneiras de errar a regra
por papel em Outra sugestão: manter a marca de quem saiu, ou tirar também a
de quem ficou. S15 e S16 nasceram de duas armadilhas desta parte, e a S15
é a prova do teste da primeira.

### 7. As suítes inteiras

Rodadas durante a implementação, no fim: o backend terminou em `235 passed
in 34.20s`, com o ruff em "All checks passed!" e o mypy em "Success: no
issues found in 36 source files". O front terminou em:

```
 Test Files  10 passed (10)
      Tests  159 passed (159)
```

Eram 226 e 147 no fim da Parte 18; a substituição trouxe 9 testes ao
backend e 12 à tela.

## Armadilhas desta parte

Esta parte teve revisão de backend, revisão de front, auditoria de
segurança e 25 mutações, com duas rodadas de controle. A primeira
armadilha é a falha silenciosa da parte, e ela não nasceu de um erro: nasceu
de **duas decisões certas** que se encontraram.

**Marcar durante o Preencher era desfeito quando a resposta chegava.**
Achada pelo `revisor-front`. O Preencher pede sugestões para todas as
partes em branco de uma vez, e, até esta parte, funcionava assim: tirava
uma **foto** do estado `partes`, esperava a API, montava a lista nova a
partir da foto, e gravava a lista inteira de volta com `setPartes(novas)`.
Isso era seguro por causa do contador de `edicoes` da Parte 16: se a
pessoa mudasse qualquer coisa durante a espera, o contador mudava, e a
resposta era descartada. A foto nunca podia estar velha, porque, se
estivesse, a resposta não seria usada.

Esta parte decidiu, com razão, que **marcar não é edição** — não descarta
a sugestão no ar. E aí as duas decisões se encontraram. O dono toca em
Preencher. Enquanto a resposta não chega, ele abre a substituição da Parte
1 e marca a Irmã Gama. O contador não muda, porque marcar não conta. A
resposta chega, passa na conferência do contador, e `setPartes(novas)`
grava por cima de tudo a foto tirada **antes** da marca. A caixa desmarca.

Nenhum erro, nenhum aviso. Se o dono não estivesse olhando a Parte 1 no
instante em que a resposta chegou, salvaria a semana sem a marca — e a
Irmã Gama iria para o fim da fila, exatamente o que esta parte existe para
impedir. O nome técnico é **atualização perdida** (*lost update*): duas
escritas sobre o mesmo estado, em que a segunda foi calculada sobre uma
leitura anterior à primeira, e a apaga sem saber que ela existiu. É o
mesmo defeito que um banco de dados evita com transações e travas, só que
dentro de um componente React.

A correção foi parar de gravar a foto. A resposta passou a ser aplicada
**sobre o estado de agora**, com a forma funcional do `setPartes`, parte a
parte, pela chave estável da Parte 16 — e preservando o que não é da
sugestão:

```ts
// Aplicada sobre o estado de agora, e não sobre a foto do pedido: a
// marca de substituta e a abertura do grupo não contam como edição
// (não descartam a sugestão no ar), então podem ter mudado durante a
// espera -- e gravar a foto por cima as desfaria em silêncio.
const porChave = new Map(novas.map((p) => [p.chave, p]));
setPartes((atuais) =>
  atuais.map((p) => {
    const nova = porChave.get(p.chave);
    return nova
      ? {
          ...nova,
          principalSubstituta: p.principalSubstituta,
          ajudanteSubstituta: p.ajudanteSubstituta,
          substituicaoAberta: p.substituicaoAberta,
        }
      : p;
  }),
);
```

O teste que a prova é o nono do experimento 4, "marcar com o Preencher no
ar não se perde quando a resposta chega". Ele **segura** a resposta da
sugestão numa promessa — a técnica do teste que para o tempo, da Parte 15
—, marca a Irmã Gama enquanto o botão diz "Preenchendo…", solta a
resposta, e confere que a Parte 2 foi preenchida **e** que a caixa da
Parte 1 continua marcada. A mutação S15, que tira a preservação, é pega
por ele.

> **Toda exceção a uma proteção precisa ser conferida contra quem dependia
> dela.** O contador de edições protegia duas coisas: a resposta velha, e,
> sem ninguém ter escrito isso, a própria foto que o Preencher gravava. Ao
> decidir que marcar não conta como edição, a parte abriu uma exceção na
> primeira proteção — e desligou a segunda sem saber que ela existia.
> Quando uma regra ganha uma exceção, a pergunta é: quem, no código, estava
> contando que esta regra não tinha exceção?

**O botão tinha o nome certo na tela e o errado para o leitor.** O botão
de marcar diz "Marcar substituição" na tela, e o leitor de tela precisa de
"Marcar substituição na Parte 1", porque há um por cartão. A primeira
versão foi escrita assim:

```tsx
Marcar substituição<span className={soLeitor}> na Parte 1</span>
```

O teste procurava o botão pelo nome, e não o achava. O `textContent`
parecia certo — "Marcar substituição na Parte 1", com o espaço. O
diagnóstico foi perguntar à mesma biblioteca que o Testing Library usa, e o
`computeAccessibleName` dela devolveu `"Marcar substituiçãona Parte 1"`.

O espaço no começo do `<span>` some no cálculo do nome acessível, como o
experimento 3 reproduz. A correção foi o espaço **fora** do `<span>`, com
`{" "}` — o mesmo padrão que o `BotaoOcupavel` já usava desde que a Parte
18 o tirou de dentro de Registrar semana:

```tsx
Marcar substituição{" "}
<span className={estilo.soLeitor}>na Parte {numero}</span>
```

Esta só não foi silenciosa porque o teste procurava pelo nome acessível, e
não pelo texto. Um teste que procurasse o botão com `getByText` o teria
achado, e o leitor de tela falaria "substituiçãona", uma palavra que não
existe — e o controle por voz, que procura o botão pelo que a pessoa diz,
não o encontraria. **O nome que a tecnologia assistiva usa é calculado, e
o cálculo tem regras próprias**; o `textContent` é só uma aproximação.
Procurar "por **papel** e por **nome acessível**", como o Capítulo 7
ensinou, é o que torna o teste um teste de acessibilidade, e não de texto.

**Uma mutação da consulta passou, porque o teste não tinha o caso de
antes.** A B8 trocava, na contagem das substituições,

```sql
AND data > %s
```

por

```sql
AND data > %s - 100000
```

Uma data menos um inteiro, no Postgres, é a data de tantos dias antes; cem
mil dias são uns 270 anos. Na prática, a mutação conta **todas** as
substituições, inclusive as que vieram antes da última parte de verdade.
A página diria "Depois, cobriu 3 partes" sobre uma irmã cujas três
substituições foram todas anteriores à linha de cima — um "depois" falso.
E ela escapou: `232 passed`.

O motivo é o de sempre, na forma do Capítulo 12: o teste que existia
(`test_a_pagina_e_a_fila_ignoram_a_substituicao_mas_contam_o_par`) tinha
**uma** substituição, **depois** da última parte. Para esse dado, "contar
as de depois" e "contar todas" dão o mesmo número. O filtro `data > %s` não
tinha nada para filtrar. O teste novo inverte a ordem — a irmã cobre em
02/06 e faz uma parte de verdade em 09/06 — e espera
`substituicoes_depois == 0`. Com ele, a B8 passou a ser pega.

A revisão do backend pediu mais dois, pelo mesmo raciocínio aplicado aos
outros ramos da mesma linha. O `date.min`, para quem nunca teve parte que
conte, não tinha teste — `test_quem_so_cobriu_nao_tem_ultima_parte_e_conta_todas`
grava duas substituições e espera **2**, e não 1, porque um teste com uma
só não distinguiria "contou todas" de "contou a mais recente". E o caminho
de corrigir uma marca feita por engano — regravar a semana sem ela — não
tinha teste nenhum: `test_regravar_sem_a_marca_a_tira_do_registro`.

> **Um filtro só é testado por um dado que ele deveria excluir.** Se todos
> os dados do teste passam pelo `WHERE`, o `WHERE` pode ser apagado sem que
> nada fique vermelho. Para cada condição, a pergunta é: qual linha do
> teste esta condição tira da resposta? Se não há nenhuma, ela não está
> sendo testada.

**Um efeito colateral dentro do atualizador de estado.** Ao escrever o
anúncio "a marca saiu", a primeira versão de `mudar` incrementava o
contador de anúncios **dentro** da função passada ao `setPartes`:

```ts
setPartes((antes) => antes.map((p) => { … vez: ++sugestoes.current … }))
```

O React trata essa função como pura, e pode chamá-la duas vezes — o
`StrictMode` faz isso de propósito em desenvolvimento, para revelar
exatamente este tipo de código. Com duas chamadas, o contador avança dois,
e o número guardado no anúncio depende de qual das duas execuções o React
aproveitou. A correção tirou o incremento para fora, antes do
`setPartes`, e o comentário diz o porquê: "Fora do atualizador, que
precisa ser puro: o React pode chamá-lo duas vezes. Gasta um número à toa
quando nenhuma marca sai; só importa que ele seja único." É a lição da
Parte 11 sobre o `StrictMode` vista do outro lado: lá, um teste sem ele
provava menos do que parecia; aqui, é ele que torna visível o defeito que
passaria em produção.

**O anúncio não dizia de qual parte falava.** A região viva só para leitor
de tela anunciava "A marca da ajudante saiu, porque o nome mudou." Na
tela, a frase aparece dentro do cartão, e o cartão diz qual parte é. Mas a
região viva **tira a frase do cartão**: o leitor a fala onde quer que o
foco esteja, e numa semana de quatro partes "a marca da ajudante" não diz
de qual. A revisão do front pegou; o anúncio passou a ser "Parte 2: A marca
da ajudante saiu, porque o nome mudou.", como o de Outra sugestão já era, e
o ajuste ficou registrado na spec. A mutação S16, "anúncio sem a parte", o
vigia. **O que é claro pelo lugar na tela precisa dizer o lugar quando é
falado fora dele.**

## As bordas que ficaram, e por que ficaram

A auditoria do `seguranca-appsec` não achou nada explorável. Deixou uma
sugestão, e ela ficou para a Parte 9 por ser maior que esta.

**`StrictBool` nos modelos de entrada.** O Pydantic, no modo padrão
(*lax*), é generoso com booleanos: aceita `"true"`, `1`, `"yes"` num campo
`bool` e os converte. Para as marcas, isso não abre falha — o pior caso é
um cliente mal escrito mandar `"yes"` e a marca ser gravada —, mas é uma
entrada aceita que ninguém decidiu aceitar. O tipo `StrictBool` só aceita
`true` e `false` de JSON. A razão para não aplicar agora é que a mudança,
para ser coerente, vale para **todos** os modelos de entrada da API, e não
só para dois campos novos — é endurecimento, e o endurecimento tem parte
própria no roteiro. Aplicá-la só aqui deixaria a API com duas regras para
o mesmo tipo.

## Em resumo

- **O registro precisava de uma segunda palavra.** Com só "quem fez", o
  sistema escolhia entre mentir sobre o par e ser injusto com a fila; com
  "quem fez, e se só cobriu", as duas perguntas têm resposta.
- **"Contar" não é uma pergunta só.** A vez (fila, alternância, "Última
  parte") ignora a substituição; o que aconteceu (par, "Já foi",
  contagem) conta. No motor, são dois dicionários: `_ultima` pula a
  substituta, `_quando` conta sempre.
- **A marca é do papel, porque quem cobre é uma pessoa.** Uma coluna por
  designação não diria quem; e a substituída não tem coluna, porque volta
  sozinha à fila.
- **Fato gravado, interpretação na leitura.** A marca diz o que aconteceu;
  o `Rodizio` decide o que isso significa, e pode mudar de ideia sem
  migração.
- **`NOT NULL DEFAULT false` com padrão constante é só metadado** desde o
  Postgres 11: `atthasmissing` no catálogo, as linhas antigas intocadas e
  lendo `false`, o comportamento de antes preservado.
- **Um conceito, um lugar.** A alternância e a página leem a mesma "última
  parte" da fila; a linha do "Depois" diz o que ficou de fora dela, para a
  concordância não parecer perda.
- **A marca é sobre uma pessoa**: trocar o nome a tira, à vista e em voz
  alta.
- **Campo opcional com padrão, somado a salvar que substitui tudo, apaga
  calado.** Por isso o front manda as marcas sempre.
- **Toda exceção a uma proteção precisa ser conferida contra quem dependia
  dela.** Marcar não ser edição desligou, sem ninguém ver, a garantia de
  que a foto do Preencher nunca estava velha. Resposta assíncrona se aplica
  sobre o estado de agora, e não sobre a foto do pedido.
- **Um filtro só é testado por um dado que ele deveria excluir.**
- **O nome acessível é calculado, e não é o `textContent`**; o atualizador
  do `setState` é puro; e o que é claro pelo lugar na tela precisa dizer o
  lugar quando é falado.

---

Anterior: [Parte 18 — As ausências](18-as-ausencias.md)

Próximo: [Parte 20 — O cadastro de partes e os irmãos](20-o-cadastro-de-partes-e-os-irmaos.md)
