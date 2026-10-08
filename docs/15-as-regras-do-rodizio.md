# Parte 15 — As regras do rodízio

> O que esta parte entrega: as três regras do domínio escritas como
> **funções puras**, numa classe `Rodizio` que recebe o cadastro e o
> histórico e responde — a fila, "este par já aconteceu?" e a sugestão de
> uma dupla com as **etiquetas** do que foi afrouxado; uma função só,
> `carregar()`, que busca esses dados no banco; as rotas `GET /api/fila` e
> `GET /api/pares`, que sabem deixar de fora a semana em edição; e, dentro
> de **Registrar semana**, a fila ao lado do formulário, as opções das
> seleções na ordem dela e o aviso "Este par já aconteceu antes". É a
> parte em que o Mii passa a ter opinião, e a mostra no lugar onde o dono
> escolhe. Ela chegou em dois pull requests — o das regras e o da tela —, e
> este capítulo cobre os dois; a rota da sugestão nasce na Parte 16, com
> "Montar a semana".

## O problema que existia

No fim da Parte 14, o Mii sabia tudo o que tinha acontecido e não sabia
dizer nada sobre o que deveria acontecer. O dono abria **Registrar semana**,
via duas seleções — principal e ajudante — e escolhia de cabeça. A página
de cada irmã respondia "com quem ela já fez", mas a pergunta que ele faz
toda semana é outra: **quem é a próxima?**

Responder essa pergunta de cabeça, com mais de trinta irmãs, é o mesmo
trabalho que o Notion exigia, com outro nome. Para saber quem fez parte há
mais tempo, era preciso abrir página por página e comparar a última data.
Para saber se um par era inédito, abrir a página da principal e procurar a
ajudante na lista. E a terceira regra — alternar principal e ajudante —
exigia lembrar, para cada uma, o papel da última vez. Três consultas
manuais por dupla, quatro duplas por semana.

As regras estavam escritas desde o começo, no `CLAUDE.md`, em prosa: nunca
repetir o par na mesma direção; rodízio pela parte mais antiga; alternar os
papéis, como preferência. E já tinham sido implementadas uma vez, em
JavaScript, na versão do Mii apagada em setembro — o commit `840809c`
guarda o arquivo `src/regras.js` e treze testes. Faltava trazê-las para a
reconstrução.

Mas havia uma dor antes dessa, e ela vinha da parte anterior. A carga do
Notion trouxe 178 pares **sem data**. A fila do rodízio ordena por "quem fez
parte há mais tempo", e um par sem data não diz quando aconteceu. Uma irmã
com dez pares importados e uma irmã cadastrada ontem seriam, para a fila,
exatamente iguais: as duas sem nenhuma parte com data, as duas no topo. A
fila sairia com cara de resposta e não responderia nada. Os requisitos
do piloto tinham avisado: "a fila do rodízio, quando existir, também só
funcionará bem depois de algum histórico com data acumular". Nesta parte, esse aviso virou uma decisão do
dono, e ela é a primeira do capítulo.

E havia uma terceira dor, que só apareceu quando as regras já estavam
prontas: uma resposta que fica no servidor não tira trabalho de ninguém. As
três consultas manuais continuariam existindo enquanto a fila não
estivesse **na frente** do dono, no instante em que ele abre a seleção da
Parte 3. Levar a fila até lá revelou uma pergunta que as regras sozinhas
nunca tinham feito — o que é "antes", numa semana que está sendo
corrigida? —, e a segunda metade do capítulo nasce dela.

## Os conceitos

### A fila é uma ordenação, e não uma volta

A Parte 13 ensinou a distinção entre dado **armazenado** e dado
**derivado**. A fila é o exemplo mais puro de derivado que o projeto tem:
ela não existe em tabela nenhuma. É o cadastro das ativas, **ordenado** pela
data da última parte de cada uma, com quem nunca fez na frente. Irmã nova
entra no topo sozinha, porque não tem data; quem acabou de fazer vai para o
fim sozinha, porque tem a data mais recente. Ninguém "move" ninguém na fila.

A versão anterior do Mii tinha outra ideia, e ela foi corrigida pelo dono em
26/09: um **ciclo**, uma volta que zera quando todas fazem. As duas ideias
parecem a mesma coisa e se comportam de modo diferente.

| | O ciclo (removido) | A fila (o que ficou) |
| --- | --- | --- |
| O que guarda | quem já fez nesta volta | nada: é calculada |
| Quando reinicia | quando a última da volta faz | nunca: não há o que reiniciar |
| Irmã nova no meio da volta | entra na volta atual? na próxima? precisa de regra | entra no topo, porque nunca fez |
| Irmã que faltou três semanas | continua "devendo" a volta | sobe sozinha, porque a data dela envelhece |
| Uma pergunta que ela responde | "quem ainda falta nesta volta?" | "quem fez há mais tempo?" |

A fila é mais simples e responde à pergunta que o dono faz. O ciclo exigia
um conceito a mais — o começo da volta — que ninguém sabia dizer onde
estava.

### Três tipos de regra: as que não cedem, a que cede por último, as que cedem

As regras do domínio não pesam o mesmo, e a ordem entre elas foi decidida
com o dono. Vale separá-las em três grupos, porque o código trata cada
grupo de um jeito.

| | Exemplos | O que a sugestão faz |
| --- | --- | --- |
| **Regra dura** | quem é só ajudante nunca é principal; a principal precisa ter aquele tipo de parte no cadastro; ninguém faz duas partes na mesma noite | nunca quebra; se não há como cumprir, devolve `None` |
| **Regra forte** | regra 1: nunca repetir o par na mesma direção | só quebra no beco sem saída, e com a etiqueta `par_repetido` |
| **Preferência** | regra 2, o rodízio; regra 3, a alternância | cedem quando precisam, e cada uma deixa a sua etiqueta |

A diferença entre as duas primeiras linhas é a diferença entre
"impossível" e "indesejável". Uma irmã só ajudante como principal é uma
designação que **não pode** acontecer: ela não conduz partes. Um par
repetido é uma designação que **não deveria** acontecer, mas acontece se
não houver outra saída — e o dono decide. É o princípio de interface do
`CLAUDE.md`, "o sistema propõe e sinaliza, nunca bloqueia", com o limite
dele: o sistema não bloqueia o dono, mas também não inventa o que não
existe.

### Núcleo puro, borda que fala com o banco

A analogia é a calculadora e o caixa do supermercado. A calculadora recebe
números e devolve um número; não sabe de onde eles vieram, não guarda nada,
e a mesma conta dá sempre o mesmo resultado. O caixa busca os preços no
sistema, passa o cartão, imprime o cupom. Se a conta sai errada, ninguém
precisa de um supermercado inteiro para descobrir por quê: basta a
calculadora.

`rodizio.py` foi escrito assim. A classe `Rodizio` é a calculadora: recebe
três listas — o cadastro, as designações, os pares importados — e responde.
Ela não abre conexão, não lê relógio, não grava nada. A única função que
fala com o banco é `carregar()`, e ela faz só isso: busca as três listas e
entrega à classe.

| | Regra com consulta ao banco dentro | Regra como função pura |
| --- | --- | --- |
| Montar um cenário de teste | inserir pessoas e designações, e apagar depois | escrever três listas no próprio teste |
| Tempo de um teste | dezenas de milissegundos, com rede | microssegundos |
| Risco para o banco de desenvolvimento | cada teste escreve no banco que tem a carga real | nenhum: não há banco |
| Ler o teste | o cenário está espalhado entre fixtures e SQL | o cenário está nas três linhas acima do `assert` |
| Onde mora um erro | na regra, na consulta ou nos dados | na regra |

O nome em inglês da ideia é *functional core, imperative shell* — núcleo
funcional, casca imperativa. A consequência prática está no experimento 2:
dos 31 testes do pull request das regras, 29 passam com o banco
**inalcançável**.

### O que está gravado numa data não é o passado dela

Registrar semana faz duas coisas com a mesma tela, desde a Parte 13:
registra uma semana nova e **reabre** uma já registrada, para corrigir. E
salvar não acrescenta — **substitui**: `substituir_semana` apaga o que há
naquela data e grava o que está na tela. Isso muda o sentido de "antes", e
a diferença só aparece na semana reaberta.

| | Semana nova | Semana reaberta |
| --- | --- | --- |
| O que está gravado na data | nada | as duplas que o dono está corrigindo |
| O que salvar faz com isso | nada a apagar | apaga e grava de novo |
| Se a fila e os pares contarem a data | não muda nada | cada dupla na tela "já aconteceu" — com ela mesma |
| A pergunta que o dono está fazendo | "quem vem agora?" | "quem viria, se esta semana ainda estivesse por fazer?" |

A coluna da direita é a armadilha. O histórico inteiro é a verdade do
banco, mas não é a resposta à pergunta da tela: o que está gravado na data
em edição é justamente o que vai deixar de existir quando ele clicar em
salvar. A resposta certa é "o histórico, **menos** a data que está aberta".
É um dado derivado de novo, como a fila — e derivado de uma pergunta, e não
só do banco.

### Esconder por CSS não é o mesmo que não desenhar

A fila tem dois desenhos: painel ao lado do formulário na tela larga,
`<details>` recolhido no celular. Há dois jeitos de fazer isso, e eles se
confundem porque, para quem olha, dão o mesmo resultado.

| | Desenhar os dois, esconder um por CSS | Desenhar um só, conforme a largura |
| --- | --- | --- |
| Quem decide | uma media query no CSS | um `matchMedia` no JavaScript (`useTelaLarga`) |
| O que existe no DOM | duas listas, dois botões "Tentar de novo", duas referências para o foco | uma lista |
| O leitor de tela | depende de **como** se esconde: `display: none` some da árvore; a classe que esconde só dos olhos, não | ouve uma lista, sempre |
| O teste em jsdom | vê as duas, porque não tem `matchMedia` | vê a que o código escolheu, e pode pedir a outra |

A primeira é a solução de costume, e funciona até o dia em que alguém troca
o jeito de esconder. Esta mesma tela usa a classe que esconde só dos olhos
— é assim que "última parte em" chega ao leitor de tela sem aparecer —, e
basta a cópia errada ganhar essa classe para a fila ser lida duas vezes,
sem erro e sem nada visível na tela. A segunda põe a garantia no código,
onde um teste a alcança.

## As decisões, uma a uma

### O histórico foi zerado, e as tabelas ficaram

Em 30/09/2026, o dono decidiu que **todas começam como "nunca fez"**. O
Notion passa a servir só para dizer quem são as irmãs e quem é só
ajudante. As duas tabelas `historico_importado_*` foram **esvaziadas** no
banco de desenvolvimento, com uma cópia guardada fora do repositório. As
tabelas continuam existindo, e o código que as lê também — "só esvaziar"
foi a escolha do dono.

A razão é a dor contada no começo. A fila ordena por data, e o histórico
importado não tem data. Havia três jeitos de conviver com isso, e os três
eram piores:

- **Inventar uma data** para os pares do Notion — o dia da carga, digamos.
  O capítulo 14 já tinha recusado isso: todas as irmãs com par importado
  teriam "feito parte" no mesmo dia, e a fila seria ordenada por um dado
  fictício.
- **Usar a contagem de partes** do Notion como substituta da data: quem
  fez menos vai antes. Mas quantidade não é antiguidade. Uma irmã com
  poucas partes pode ter feito a última na semana passada.
- **Deixar como estava**: quem só tem par importado fica empatada, no
  topo, com quem nunca fez nada. A fila pareceria funcionar — ela ordena,
  ela desempata — e estaria ordenando o que não sabe.

Com o histórico zerado, a fila começa **honesta**: todas empatadas, em
ordem alfabética, e cada semana registrada a partir de agora a torna mais
informativa. O custo foi aceito às claras: **a regra 1 esquece os pares do
Notion**. O sistema pode sugerir, nas primeiras semanas, um par que já
aconteceu na época do Notion. O dono sabe disso e confere.

Por que esvaziar, e não apagar as tabelas? Porque esvaziar é reversível
sem código. `Rodizio` continua recebendo `importados`, e `carregar()`
continua lendo `historico_importado_par`. Se um dia o dono quiser a regra 1
com a memória do Notion de volta, basta recarregar a cópia guardada — e a
regra volta a valer sem uma linha de código, sem migração, sem deploy.
Apagar as tabelas exigiria uma migração para ir e outra para voltar, e um
código de leitura a reescrever. É a "última hora barata" pelo avesso: a
decisão mais barata de desfazer é a que não mexe no esquema.

### A fila vai para onde se escolhe, e não para onde se consulta

A primeira recomendação, na conversa com o assistente, foi mostrar a fila
no **Início**: uma lista ordenada, na tela de abertura, para o dono olhar.
O dono objetou com uma frase:

> Quando eu for registrar a semana, não vou conseguir enxergar quem eu
> devo colocar.

Ele tinha razão, e a razão ensina. A fila não é uma informação que o dono
consulta por curiosidade; é uma informação que ele usa **no momento de
escolher** a principal e a ajudante. No Início, ela estaria a uma troca de
tela de distância do lugar onde é necessária — e ele teria de decorar a
ordem, ir para Registrar semana, e escolher de memória. Exatamente o
trabalho que a fila existe para tirar.

Por isso ela vai para **dentro** de Registrar semana: ao lado das seleções
no computador, recolhida no celular, e com a posição na fila escrita em
cada opção das seleções. E, quando a dupla
escolhida já aconteceu naquela direção, o aviso "Este par já aconteceu
antes". Como a tela faz isso — e o que o backend precisou aprender para
ela não mentir ao reabrir uma semana — está mais adiante, de "`?sem=` tira
uma data, e só ela" em diante.

> **Desenhe para o uso real, não para o lugar natural.** "A tela inicial
> mostra um resumo" é um costume; "a informação fica onde a decisão
> acontece" é um motivo. Quem sabe onde a decisão acontece é quem a toma.

### A rota devolve ids, posição e última parte — e nada mais

`GET /api/fila` devolve, para cada ativa, o id, a posição a partir de 1 e a
última parte, com data e papel:

```python
class PosicaoNaFila(BaseModel):
    pessoa_id: int
    # A partir de 1, como a tela mostra ("1º na fila").
    posicao: int
    ultima: UltimaParteResposta | None
```

**Não devolve nomes.** A tela já tem os nomes, da lista de pessoas que ela
carrega de qualquer jeito; repetir aqui seria mandar dado pessoal duas
vezes pela rede, e manter duas listas de nomes que poderiam discordar.

A posição vem pronta do servidor, e não calculada no front pela ordem do
array. Parece redundante — o índice mais um é a posição — e é deliberado:
o front mostra "2º na fila" dentro de uma seleção dividida em grupos,
"Pelo cadastro" e "Fora do cadastro", e aí a ordem do array se perde — a
2ª da fila, se for só ajudante, abre o segundo grupo da seleção de
principal. O número a partir de 1, e não de
zero, é o que a tela escreve; o experimento 5 tem uma mutação só para ele.

A rota exige sessão, mas **não** exige papel de administrador: quem só
consulta também lê a fila, porque ler não muda nada. E responde com
`Cache-Control: no-store`, como as outras rotas de dados do Mii: a fila
muda a cada semana registrada, e um navegador que a guardasse mostraria a
ordem de antes.

A fila é **calculada a cada pedido**, lendo o histórico inteiro para a
memória. O docstring de `carregar()` faz a conta: são algumas partes por
semana, poucas centenas de linhas por ano. Ter tudo à mão deixa cada regra
ser uma função simples, em vez de uma consulta SQL por pergunta. Quando o
histórico tiver dez mil linhas, a conta se refaz — com medição, como a
Parte 13 ensinou, e não antes.

### O empate se desfaz em ordem alfabética, sem acento, em Python

Com o histórico zerado, **todas empatam**. O desempate decide a fila
inteira nas primeiras semanas, e o dono o escolheu: **ordem alfabética**.
Previsível e fácil de conferir — ele olha a fila, vê que a Alfa vem antes
da Bravo, e sabe por quê. Um desempate aleatório seria "mais justo" em
teoria e inconferível na prática: a mesma fila pedida duas vezes sairia
diferente, e o dono não teria como saber se o sistema estava certo.

"Ordem alfabética" parece não precisar de decisão, e precisa. O `sorted()`
do Python compara códigos de caractere, e o `É` tem código 201, depois do
`Z`, que tem 90. "Épsilon" iria para o fim da fila, depois de "Zeta". A
chave de ordenação tira o acento antes de comparar:

```python
def _sem_acento(nome: str) -> str:
    decomposto = unicodedata.normalize("NFD", nome)
    return "".join(c for c in decomposto if not unicodedata.combining(c)).casefold()
```

A forma **NFD** separa cada letra acentuada em duas: a letra base e uma
marca combinante — `É` vira `E` seguido do acento agudo sozinho. O filtro
descarta as marcas, e o `casefold` iguala maiúsculas e minúsculas (é a
versão do `lower` feita para comparar, que acerta também casos como o `ß`
alemão). A chave completa da fila é a tupla:

```python
return (
    self._data_na_fila(pessoa),
    _sem_acento(pessoa.nome),
    pessoa.nome,
    pessoa.id,
)
```

Data primeiro; depois o nome sem acento; depois o nome como está, para que
"Epsilon" e "Épsilon", se as duas existirem, fiquem sempre na mesma ordem; e o
id no fim, porque o cadastro permite duas homônimas desde a Parte 12. Uma
chave que não desempata tudo deixa a ordem final a cargo de como os dados
chegaram — e aí a mesma fila pode sair diferente em dois pedidos.

E por que ordenar em Python, e não com `ORDER BY nome` no banco? O
docstring de `pessoas.listar()` já respondia, desde a Parte 12: a ordem
alfabética certa em português depende de uma *collation*, e a imagem Alpine
do PostgreSQL não oferece uma de forma confiável. A lista de pessoas deixa
a ordenação para o `Intl.Collator` do front. A fila não pode fazer o
mesmo, porque a ordem dela **é** a resposta — e a posição que o servidor
devolve precisa estar certa no servidor. A regra que decide a ordem mora
junto das outras regras, onde os testes a alcançam sem navegador.

### A alternância escolhe o papel da primeira, e não quem é a primeira

Esta é a decisão mais sutil da parte, e o docstring do módulo a explica
antes de qualquer código. As regras 2 e 3 parecem conviver sem conflito,
até o dia em que conflitam.

Imagine a Irmã Alfa no topo da fila. Ela foi **principal** da última vez; a
regra 3 prefere que agora ela seja **ajudante**. Mas as únicas duas irmãs
que poderiam ser principais com ela — Bravo e Charlie — já foram, e a
regra 1 não deixa repetir. O que fazer?

Há duas leituras possíveis das regras:

- **A alternância manda em quem entra.** Alfa não pode ser ajudante sem
  repetir par, então fica de fora, e a sugestão passa para a seguinte:
  Bravo principal com Charlie.
- **O rodízio manda em quem entra, e a alternância em como entra.** O
  rodízio diz que a irmã do topo precisa **fazer uma parte** — ele não diz
  em que papel. Então Alfa entra, e entra como principal, repetindo o
  papel; a etiqueta `repetiu_principal` avisa.

A primeira leitura parece respeitar as duas regras e, na verdade, põe a
regra 3 acima da 2. Alfa, a que fez parte há mais tempo, perderia a vez por
causa de uma **preferência**. E perderia de novo na semana seguinte, se o
cenário se repetisse — a alternância, que devia só equilibrar os papéis,
passaria a decidir quem faz e quem não faz.

A segunda leitura é a que o código implementa. A irmã do topo — a
**âncora** — tenta os dois papéis, o da alternância primeiro, antes de a
sugestão passar para a seguinte:

```python
for ancora in livres:
    for papel in self._papeis_por_preferencia(ancora):
        if not pode(ancora, papel):
            continue
        ...
```

E a alternância só ganha voz para escolher a **parceira**, e só entre as que
estão na mesma altura da fila que a primeira candidata:

```python
altura = self._data_na_fila(validas[0])
empatadas = [p for p in validas if self._data_na_fila(p) == altura]
```

Ir buscar lá atrás alguém que alterna, passando por cima de quem fez parte
há mais tempo, seria a mesma inversão por outro caminho. O teste
`test_a_do_topo_troca_de_papel_antes_de_perder_a_vez` monta exatamente o
cenário da Alfa, e o experimento 4 mostra o que o código faria com a outra
leitura.

### As etiquetas são códigos, e o texto é da tela

A sugestão devolve, junto da dupla, uma tupla com o que foi afrouxado:

```python
Etiqueta = Literal[
    "par_repetido",
    "fora_da_ordem",
    "repetiu_principal",
    "repetiu_ajudante",
]
```

São **códigos**, e não frases. "Repetiu o papel de principal" é texto de
interface: pode mudar de redação, de tamanho, ganhar um ícone, precisar
caber no celular. Se a API devolvesse a frase, cada ajuste de texto seria
uma mudança no backend, e um teste que conferisse a etiqueta quebraria por
uma vírgula. O código é a promessa estável entre as duas pontas; é o mesmo
raciocínio dos códigos de problema de nome da Parte 12 e dos códigos de
caso da Parte 14. A ordem na tupla é a da tela, pela especificação visual:
a regra forte primeiro, depois as preferências.

Duas etiquetas pediram decisão.

**`fora_da_ordem` só dispara com data estritamente mais antiga.** A regra é:
alguém livre, que fez parte **há mais tempo** que uma das escolhidas,
ficou de fora. "Há mais tempo" é `<`, e não `<=`, e a diferença é a
primeira semana inteira. Com todas empatadas, qualquer dupla deixa de fora
alguém "da mesma altura". Se ficar de fora de um empate contasse, **toda**
sugestão da primeira semana viria marcada `fora_da_ordem` — e uma etiqueta
que aparece sempre é uma etiqueta que o dono aprende a ignorar. O teste
`test_ficar_de_fora_de_um_empate_nao_e_furar_a_fila` guarda essa linha; no
experimento 5, a mutação que a troca derruba seis testes.

**`repetiu_ajudante` é um acréscimo à especificação.** A especificação
visual listava "Repetiu o papel de principal", e não o inverso. Mas a regra
3 é simétrica — alternar vale nos dois sentidos —, e uma irmã que é
ajudante três semanas seguidas também está sendo afastada da alternância.
Não sinalizar seria esconder um afrouxamento, que é o que o princípio de
interface proíbe. Com uma exceção, escrita no código: **quem é só ajudante
nunca recebe essa etiqueta**. Para ela, repetir o papel não é afrouxar
regra nenhuma; é a única coisa que ela faz. Uma etiqueta que acendesse em
toda dupla com ela seria ruído, e o ruído gasta a atenção de que as
etiquetas verdadeiras precisam.

### O beco sem saída: outra âncora primeiro, o par mais antigo por último

Quando nenhum par inédito é possível, o `CLAUDE.md` define a ordem: tentar
outra principal antes de desistir e, só então, repetir o par mais antigo,
sempre sinalizando. O código segue a ordem em duas passadas.

A primeira passada é a da seção anterior: cada âncora, da primeira da fila
para a última, tenta os dois papéis, procurando um par inédito. Só quando
**nenhuma** âncora encontra, começa a segunda — o beco. Nela, cada par
possível ganha uma chave, e vence o menor:

```python
quando = _AGORA if par in do_rascunho else self._quando.get(par)
chave = (_NUNCA if quando is None else quando, i, j)
```

A chave é a data da última vez que o par aconteceu, e depois as posições
da âncora e da parceira na fila, para desempatar pelo rodízio. Duas
convenções moram nessa linha, e cada uma tem um teste.

O par **importado** não tem data (`None`) e conta como o **mais antigo de
todos** — `_NUNCA`, que é `datetime.date.min`. É o que se sabe dele: se
está no Notion, aconteceu antes de o Mii existir, antes de qualquer data
registrada.

O par do **rascunho** conta como o **mais novo de todos** — `_AGORA`, que é
`datetime.date.max`. O rascunho são as outras duplas da semana que está
sendo montada. Elas ainda não aconteceram, e por isso não têm data; mas
repetir uma delas seria pôr **a mesma dupla duas vezes na mesma noite**. Se
o rascunho fosse tratado como "sem data", ele cairia no `_NUNCA` junto com
os importados — e seria justamente o primeiro par a ser repetido. É uma das
três lacunas que a revisão encontrou, contadas nas armadilhas.

E quando nem o beco tem saída — menos de duas pessoas livres, ou nenhuma que
possa ser principal naquela parte —, a sugestão devolve `None`. A tela vai
mostrar a parte sem dupla, e o dono decide. **O sistema não inventa.**

### A semana inteira: cada dupla ocupa as suas duas

`sugerir_semana` pede uma dupla para cada parte, na ordem, e cada dupla
sugerida faz duas coisas para as seguintes: **ocupa** as duas pessoas
(ninguém faz duas partes na mesma noite) e **entra no rascunho** (a mesma
dupla não sai duas vezes). Uma parte sem dupla possível fica `None`, e a
semana segue — uma parte difícil não impede que as outras sejam sugeridas.

E a lista de ocupadas que quem chamou passou **não é alterada**:

```python
fora = set(ocupadas)
```

A função copia antes de acrescentar. A lista é da tela — são as pessoas
que o dono já pôs noutras partes —, e uma função que a alterasse por baixo
faria a tela achar que o dono escolheu quem ele não escolheu. O teste
confere `ocupadas == [D]` depois da chamada; a mutação 21 do experimento 5
é a função mexendo nessa lista, e dois testes a pegam.

### Os testes da versão anterior voltaram, menos dois

O `CLAUDE.md` pedia desde o reinício que os testes do commit `840809c`
servissem de referência quando a lógica de domínio voltasse. Eram treze, em
JavaScript. Onze voltaram, traduzidos para pytest e para o modelo novo —
a fila, o par direcionado, quem só faz ajudante, a alternância, a mesma
noite, o rascunho, o beco sem saída, a desativada.

Dois ficaram para trás, de propósito, e o cabeçalho do arquivo de testes
diz quais e por quê. O do **ciclo** — "o ciclo conta a volta atual e quem
ainda falta nela" — testava um conceito que o dono tirou do modelo; trazê-lo
de volta seria reintroduzir, pelo teste, a ideia que a correção de 26/09
removeu. E o das **parcerias restantes**, uma função que listava os pares
ainda não feitos de cada irmã, testava algo que nenhuma tela pede. Teste de
função que ninguém usa obriga a manter a função.

Os nomes também mudaram. Os testes antigos usavam "Ana" e "Bia"; os novos
usam o alfabeto da OTAN — Alfa, Bravo, Charlie, Delta, Echo, Foxtrot —, e o
motivo é a primeira armadilha do capítulo.

### `?sem=` tira uma data, e só ela

A resposta ao conceito "o que está gravado numa data não é o passado dela"
é um parâmetro. As duas rotas aceitam `?sem=AAAA-MM-DD`, e `carregar()`
deixa de fora as designações daquela data:

```python
feitas = [Feita(d, int(p), int(a)) for d, p, a in cursor.fetchall() if d != sem]
```

**Só aquela data sai**, e o docstring de `carregar()` diz por quê: "corrigir
a semana de 23/09 não desfaz o que aconteceu em 30/09". A alternativa seria
tirar tudo o que vem **depois** de D também, e responder "como estava a fila
em 23/09". Parece mais rigorosa, e responde a uma pergunta que o dono não
faz: ele está corrigindo um registro, não voltando no tempo, e as semanas
seguintes aconteceram. A pergunta "e a sugestão de uma semana anterior a
outra já gravada?" é outra, e continua em aberto nas bordas do capítulo,
para a Parte 16.

**O importado nunca sai.** O filtro alcança só a tabela `designacao`; os
pares do Notion não têm data, e não há data para comparar. Se a dupla da
semana reaberta também veio do Notion, ela continua valendo como par
feito — e é verdade, ela aconteceu antes do Mii. O teste
`test_a_semana_em_edicao_fica_de_fora_dos_pares_e_da_fila` grava exatamente
esse caso, e a mutação 23 do experimento 11 é a rota esquecendo o
importado.

**`sem` é tipado como data.** `datetime.date | None` na assinatura faz o
FastAPI recusar "2026-02-30" e "ontem" com `422` antes de qualquer
consulta, e o tratador de validação que o Mii já tinha não devolve o valor
enviado no corpo — o teste confere que "ontem" não aparece na resposta.

E **o filtro está em Python, e não no SQL**, por uma observação do
`revisor-backend` que vale guardar. A versão natural em SQL seria:

```sql
SELECT data, principal_id, ajudante_id FROM designacao WHERE data <> %s
```

Com uma data, funciona. Sem data — o pedido sem `sem`, o de toda semana
nova —, o psycopg passa `None` como `NULL`, e a condição vira
`data <> NULL`. Em SQL, qualquer comparação com `NULL` não é verdadeira nem
falsa: é `NULL`, e o `WHERE` descarta a linha. **Todas** as linhas. A
consulta devolveria zero designações, sem erro, e o Mii mostraria uma fila
com todas "nunca fez" e nenhum par repetido — uma resposta perfeitamente
formatada e perfeitamente falsa. O SQL tem o operador certo para isso,
`IS DISTINCT FROM`, que trata `NULL` como valor. Mas o histórico inteiro já
vem para a memória de qualquer jeito, e em Python `date != None` é `True`,
sem lógica de três valores para lembrar. O filtro ficou onde não há
armadilha.

### Os pares vão inteiros para a tela, e a conferência é feita lá

`GET /api/pares` devolve todos os pares que já aconteceram, nas duas
fontes, cada um como `principal_id` e `ajudante_id` — ids, de novo, e não
nomes. A tela os guarda num `Set` de chaves:

```ts
export function chaveDoPar(
  principal: number | string,
  ajudante: number | string,
): string {
  return `${principal}>${ajudante}`;
}
```

A chave tem direção: `3>7` e `7>3` são pares diferentes, como a regra 1
exige. Com o conjunto na mão, conferir um par é uma consulta na memória, a
cada troca de nome, sem ida ao servidor.

O caminho alternativo era uma rota "este par já aconteceu?", chamada a cada
troca. Ela mandaria menos dados, e custaria uma ida à rede por troca de
nome — com a corrida que isso traz: o dono troca a ajudante duas vezes
seguidas, e a resposta da primeira chega depois da segunda. O conjunto
inteiro é pequeno. Com 44 ativas, o teto teórico é 44 × 43 pares
direcionados, menos de dois mil, e o real é uma fração disso; mandar tudo
uma vez é mais barato que perguntar muitas.

E por que uma rota nova, se a página da irmã já trazia a lista de
`ajudantes` de cada uma? Porque ela conta tudo o que está gravado, inclusive
a semana reaberta — é a primeira armadilha da tela, contada adiante.

### Uma lista só: painel no computador, recolhida no celular

A partir de 64rem, a fila é um `<aside>` à direita do formulário, com um
`<h2>` "Fila do rodízio" que lhe dá nome: `<aside>` é um marco
*complementar*, e quem usa leitor de tela pula direto para ele pela lista de
marcos. Abaixo disso, é um `<details>` recolhido, **depois da data e antes
das partes**. Aberta, uma lista de 44 linhas empurraria a Parte 1 para quase
três telas abaixo; recolhida, custa uma linha e fica a um toque. E fica
antes das partes porque é lida antes de escolher.

`useTelaLarga()`, em `largura.ts`, decide qual das duas desenhar — pelo
conceito da seção anterior, uma só. Sem `matchMedia`, a resposta é "não": o
celular é o ponto de partida do desenho, e é também o que o jsdom dos
testes vê. O ponto de 64rem **não** é novo: é o mesmo em que o menu da
`Estrutura` vira lateral, e os dois arquivos dizem, em comentário, que
andam juntos. Se um mudasse sozinho, a fila viraria painel numa coluna
estreita demais para ele.

A coluna de conteúdo do Mii tem 48rem, e o formulário com o painel não
cabe nela. A tela se marca com `data-tela-larga`, e a `Estrutura` alarga a
coluna só quando encontra a marca:

```css
.conteudo:has([data-tela-larga]) {
  max-width: 58rem;
}
```

O `:has()` inverte a dependência: quem pede espaço é a tela, e a
`Estrutura` não precisa saber qual tela é. A alternativa — a `Estrutura`
perguntar ao roteador se o endereço é `/semana` — espalharia o
conhecimento de uma tela pelo arquivo que desenha todas.

Uma decisão veio da revisão, e é das que ninguém nota até faltar: **a árvore
de componentes é a mesma nas duas larguras**. O invólucro e a coluna do
formulário existem sempre; na tela estreita, o invólucro tem
`display: contents` e não ocupa lugar nenhum. Com uma árvore diferente para
cada largura, girar o celular através dos 64rem faria o React desmontar o
formulário e montar outro — e o foco e o `<details>` aberto se perderiam
no meio do preenchimento.

Cada linha da fila mostra a posição, o nome e a última parte — "07/10 ·
principal". A data vem sem o ano no ano corrente e **com** o ano nos
outros, por `dataDaFila`: sem o ano, uma parte de outubro do ano passado
pareceria da semana passada, e mentiria sobre a posição de quem está na
fila. E o que se lê não é o que se ouve: o "·" fica `aria-hidden`, e
"última parte em" e "como" entram só para o leitor de tela, porque "07/10
principal", fora do contexto visual, é um enigma.

### As opções seguem a fila: a recomendação que cedeu ao uso

O painel resolve o computador. No celular, a fila está recolhida lá em cima,
e o dono está na Parte 3 com a seleção aberta. Por isso cada opção das
seleções ganhou a posição e o papel da última vez: "Irmã Alfa · 3º na fila ·
foi principal".

A **ordem** das opções foi a decisão mais interessante da tela, porque o
especialista e o dono discordaram. O agente `ux-ui`, que especificou a tela
em `docs/design-system.md`, recomendou manter a ordem **alfabética**: é a
melhor para achar um nome já decidido, e é igual de um mês para o outro —
o caso de toda semana copiada do Hourglass. O dono escolheu a ordem **da
fila**, pelo mesmo motivo que trouxe a fila para esta tela: ele escolhe
olhando a fila. Com as opções nessa ordem, **o topo do seletor é a
recomendação**, e o seletor do celular, que mostra de cinco a sete nomes por
vez, mostra primeiro exatamente os que ele procura.

O que aconteceu depois é o aprendizado. O `ux-ui` não insistiu na
recomendação, nem a aplicou pela metade: redesenhou o **texto** da opção
para que o custo da escolha do dono caísse onde menos dói. O custo está
declarado na spec — a ordem muda a cada semana salva, e achar um nome
específico passa a depender do atalho de teclado no computador e de
percorrer a lista no celular. E é por causa dele que o nome continua
**na frente** do texto, embora a lista agora seja lida pela fila e "1º ·
Irmã Alfa" parecesse o natural. A spec registra quatro razões:

1. **O atalho de teclado.** Com a seleção focada, digitar as primeiras
   letras pula para a opção que começa com elas. Com a lista fora da ordem
   alfabética, esse atalho virou o único jeito rápido de achar um nome — e
   uma opção que começa por "1º" o mata.
2. **A posição já está dita pela ordem.** O número confirma e permite
   comparar entre os grupos; para isso basta que exista, não que venha
   primeiro.
3. **O campo fechado responde "quem".** No celular, a 360px, cabem uns 30
   caracteres; gastar os primeiros com um número esconderia a escolha.
4. **O leitor de tela já anuncia a posição na lista** ("3 de 46").
   Começar por "3º" faria a pessoa ouvir dois números antes do nome.

> **A recomendação técnica cede ao uso real, e o desenho se reorganiza em
> volta da escolha.** Quem sabe como a tela vai ser usada é quem a usa; o
> trabalho de quem desenha é fazer a escolha dele custar o mínimo — e deixar
> escrito o que ela custa. É a lição de "a fila vai para onde se escolhe"
> uma segunda vez, na mesma parte.

Os fatos da opção seguem uma ordem fixa — nome, o que impede nesta reunião
("já na Parte 2"), o que está fora do cadastro ("só ajudante"), a posição,
a última vez —, e a razão da ordem é o corte do `<select>` nativo, que
mostra texto corrido e corta o **fim**. O que vai para o fim é o que tem
reserva: a posição já está na ordem da lista, a última vez está inteira na
fila. Nenhum dos três primeiros tem essa reserva. O separador, que era
" — ", passou a " · " em todos os fatos, para a linha ser lida como uma
sequência só.

A ordenação mora numa função pura, `ordenarPelaFila`, e tem uma sutileza:

```ts
const alfabetica = ordenarPorNome(pessoas);
if (!fila) return alfabetica;
```

Primeiro a ordem alfabética, e a da fila **por cima**. O `sort` do
JavaScript é estável, então quem está fora da fila — a desativada de uma
semana antiga reaberta — fica no fim, na ordem alfabética que já tinha. E,
enquanto a fila não chega ou se ela falhar, a ordem é a alfabética, **sem**
posição nas opções. Uma ordem que não fosse nenhuma das duas não
significaria nada; a alfabética é a única que se reconhece sem explicação.

### O aviso que não bloqueia, e o silêncio que precisa querer dizer algo

Quando a principal e a ajudante de uma parte já fizeram esse par nesta
direção, aparece, logo abaixo do campo Ajudante, a etiqueta **"Este par já
aconteceu antes"**. "Salvar semana" grava do mesmo jeito, sem pergunta: é o
princípio do `CLAUDE.md`, o sistema propõe e sinaliza, nunca bloqueia.

Ela é vermelha, com o círculo de "!" — o componente `IconeDeAlerta`, novo
nesta parte —, e isso pediu justificativa, porque a spec também diz que
escolha do usuário não é problema e não deve parecer um. A cor diz **qual
regra cedeu**, e não **quem errou**: a etiqueta fala do par, e a regra que
cedeu é a mais forte que o sistema tem. Pelo mesmo motivo, nenhum dos dois
campos ganha `aria-invalid`. O par é dos dois juntos, e não erro de
nenhum.

Para o leitor de tela, a etiqueta mora numa região `role="status"` que
existe **sempre**, vazia quando não há aviso:

```tsx
<div role="status" id={idDoPar}>
  {par === "repetido" && (
```

O motivo é como os leitores de tela tratam regiões vivas: eles anunciam o
que **muda dentro** de uma região que já estava na página. Uma região que
nasce junto com o texto tende a não ser anunciada, e o aviso ficaria mudo
justamente para quem não o vê aparecer. E as duas seleções apontam para ela
por `aria-describedby`, depois do erro do campo, se houver — quem volta a
qualquer uma das duas ouve o aviso de novo.

A segunda decisão do aviso é sobre a **ausência** dele. Se a conferência dos
pares falhar, a tela não pode simplesmente não mostrar etiqueta: para o
dono, sem etiqueta quer dizer "conferi, e o par é inédito". Por isso os
pares têm um estado próprio, separado da fila, e a falha tem texto:

| Situação | O que a tela diz |
| --- | --- |
| Pares conferidos, par inédito | nada |
| Pares conferidos, par repetido | "Este par já aconteceu antes" |
| Pares falharam | "Não foi possível conferir se este par já aconteceu." |

É o silêncio que precisa significar alguma coisa. Um sistema cujo aviso
some quando ele não sabe ensina o usuário a confiar exatamente no momento
errado.

### A fila é apoio, e não condição

A última família de decisões responde a uma pergunta: o que acontece com o
formulário quando a fila falha? **Nada.** A fila é pedida pelo próprio
formulário, que não espera por ela; se ela falha, as opções voltam à ordem
alfabética e o registro funciona igual. O erro diz isso em voz alta — "Não
foi possível carregar a fila. Você pode registrar a semana mesmo assim." —,
porque a primeira frase sozinha faria pensar que a tela inteira quebrou. E
o erro **não rouba o foco**, nem usa `role="alert"`: o dono pode estar no
meio da Parte 2, e interrompê-lo por causa de um apoio seria
desproporcional. No celular, o `<summary>` vira "Ver a fila do rodízio (não
carregou)", para a falha ser visível sem abrir.

Depois de salvar, ou ao trocar de data, a fila é pedida de novo, e a que
está na tela **fica**, marcada com `aria-busy`, sem esqueleto — trocar 44
linhas por esqueleto e de volta, por uma fração de segundo, seria um pisca
que não informa nada. Mas, **se a recarga falha, a lista antiga sai**:

```ts
// Se a recarga falha, a lista antiga sai: uma fila de antes do
// salvamento poria no topo justamente quem acabou de fazer
// parte. Fila errada é pior que fila nenhuma.
```

É falhar fechado, no front: na dúvida, a tela mostra menos, e não o que
pode estar errado. A alternativa — manter a lista antiga com um aviso de
"desatualizada" — daria mais informação e poria no topo a irmã que acabou
de fazer parte, que é o erro que a fila existe para evitar.

Fila e pares são pedidos por **dois gatilhos separados**, um contador para
cada, porque falham sozinhos. "Tentar de novo" pede a fila, e os pares
também se eles tinham falhado; trocar um nome depois de os pares falharem
reconfere **só os pares** — é o gesto que o dono faria de qualquer jeito, e
um gatilho único faria a fila piscar a cada troca. Depois de salvar, quem
pede os dois é a data, que volta a vazia e muda o `sem`. E a resposta de
uma data antiga que chega depois da nova é descartada, pela mesma bandeira
`vale` que a Parte 13 usou na conferência da data.

## Os experimentos

Nenhum experimento desta parte consultou o banco. As rotas foram
exercitadas só sem sessão; os testes que usam o banco criam pessoas
próprias, com datas em 2999, e as apagam no fim. Os experimentos 1 a 7 são
do pull request das regras; do 8 em diante, do pull request da tela.

### 1. As regras, pelo nome dos testes

O jeito mais rápido de ler as regras desta parte é a lista dos testes, que
foi escrita para ser lida como especificação:

```
$ docker compose exec -T api pytest -v -p no:cacheprovider tests/test_rodizio.py
collecting ... collected 31 items

tests/test_rodizio.py::test_fila_poe_quem_nunca_fez_na_frente PASSED     [  3%]
tests/test_rodizio.py::test_fila_vai_de_quem_fez_ha_mais_tempo_para_a_mais_recente PASSED [  6%]
tests/test_rodizio.py::test_empate_se_desfaz_pela_ordem_alfabetica_do_portugues PASSED [  9%]
tests/test_rodizio.py::test_ultima_parte_e_a_mais_recente_com_o_papel PASSED [ 12%]
tests/test_rodizio.py::test_desativada_sai_da_fila_mas_o_par_dela_continua_valendo PASSED [ 16%]
tests/test_rodizio.py::test_o_par_e_direcionado PASSED                   [ 19%]
tests/test_rodizio.py::test_a_sugestao_nunca_repete_um_par_ja_feito_na_mesma_direcao PASSED [ 22%]
tests/test_rodizio.py::test_o_par_importado_do_notion_conta_mas_nao_mexe_na_fila PASSED [ 25%]
tests/test_rodizio.py::test_antes_de_repetir_um_par_a_sugestao_tenta_outra_principal PASSED [ 29%]
tests/test_rodizio.py::test_com_todas_empatadas_a_sugestao_e_o_topo_da_fila PASSED [ 32%]
tests/test_rodizio.py::test_pular_a_fila_por_causa_do_par_e_sinalizado PASSED [ 35%]
tests/test_rodizio.py::test_ficar_de_fora_de_um_empate_nao_e_furar_a_fila PASSED [ 38%]
tests/test_rodizio.py::test_quem_ja_esta_na_reuniao_fica_de_fora PASSED  [ 41%]
tests/test_rodizio.py::test_ninguem_e_sugerida_duas_vezes_na_mesma_semana PASSED [ 45%]
tests/test_rodizio.py::test_parte_sem_dupla_possivel_fica_vazia_e_a_semana_segue PASSED [ 48%]
tests/test_rodizio.py::test_os_pares_do_rascunho_contam_como_feitos PASSED [ 51%]
tests/test_rodizio.py::test_quem_so_faz_ajudante_nunca_e_sugerida_como_principal PASSED [ 54%]
tests/test_rodizio.py::test_so_ajudante_vale_mesmo_com_partes_marcadas PASSED [ 58%]
tests/test_rodizio.py::test_a_principal_precisa_ter_a_parte_no_cadastro PASSED [ 61%]
tests/test_rodizio.py::test_sem_principal_possivel_a_sugestao_nao_inventa PASSED [ 64%]
tests/test_rodizio.py::test_quem_foi_principal_da_ultima_vez_entra_como_ajudante PASSED [ 67%]
tests/test_rodizio.py::test_a_do_topo_troca_de_papel_antes_de_perder_a_vez PASSED [ 70%]
tests/test_rodizio.py::test_a_alternancia_nao_passa_na_frente_da_fila PASSED [ 74%]
tests/test_rodizio.py::test_repetir_o_papel_de_ajudante_tambem_e_sinalizado PASSED [ 77%]
tests/test_rodizio.py::test_quem_so_faz_ajudante_nao_ganha_etiqueta_por_repetir_o_papel PASSED [ 80%]
tests/test_rodizio.py::test_sem_par_inedito_repete_o_mais_antigo_e_sinaliza PASSED [ 83%]
tests/test_rodizio.py::test_no_beco_o_par_importado_conta_como_o_mais_antigo PASSED [ 87%]
tests/test_rodizio.py::test_no_beco_o_par_do_rascunho_conta_como_o_mais_novo PASSED [ 90%]
tests/test_rodizio.py::test_a_fila_exige_sessao PASSED                   [ 93%]
tests/test_rodizio.py::test_quem_so_consulta_tambem_le_a_fila PASSED     [ 96%]
tests/test_rodizio.py::test_a_fila_pela_rota PASSED                      [100%]

============================== 31 passed in 0.69s ==============================
```

Menos de um segundo para 31 testes, e 28 deles são das regras puras. Lida
de cima para baixo, a lista é quase o `CLAUDE.md` reescrito como afirmações
verificáveis — inclusive as sutilezas, como "a alternância não passa na
frente da fila", que em prosa ninguém lembraria de escrever.

### 2. As regras não precisam de banco

A afirmação "função pura" pede prova. O mesmo arquivo, num container novo
que aponta para um servidor de banco que **não existe**:

```
$ docker compose run --rm --no-deps -T -e POSTGRES_HOST=nao-existe api pytest -q -p no:cacheprovider tests/test_rodizio.py
tests/test_rodizio.py .............................EE                    [100%]
ERROR tests/test_rodizio.py::test_quem_so_consulta_tambem_le_a_fila - psycopg...
ERROR tests/test_rodizio.py::test_a_fila_pela_rota - psycopg_pool.PoolTimeout...
======================== 29 passed, 2 errors in 10.22s =========================
```

Vinte e nove passam. Os dois erros são os que **precisam** do banco — para
criar a sessão de teste e as pessoas da rota —, e o erro é o certo: o pool
de conexões desistindo de um nome que não resolve. Repare no 29, e não no
28: `test_a_fila_exige_sessao` também passou. Ele pede a fila sem cookie, e
a rota recusa com `401` **antes** de tocar no banco — a verificação de
sessão não tem o que consultar quando não há sessão. É a ordem certa das
coisas, vista de fora.

### 3. O alfabeto, com e sem acento

A ordenação ingênua e a chave da fila, lado a lado, com um nome em
minúsculas para ver o `casefold` trabalhar:

```
$ docker compose exec -T api python -c '…'
sorted() puro:    ['Irmã Delta', 'Irmã Zeta', 'Irmã Épsilon', 'irmã alfa']
sem acento:       ['irmã alfa', 'Irmã Delta', 'Irmã Épsilon', 'Irmã Zeta']
a chave de Épsilon: 'irma epsilon'
código do É: 201 | do Z: 90 | do a: 97
```

A primeira linha é a armadilha inteira: "Épsilon" depois de "Zeta", e "alfa",
com minúscula, depois de todas — porque o `a` minúsculo, código 97, vem
depois de todo o alfabeto maiúsculo. Nas primeiras semanas, com todas
empatadas, essa ordem **seria a fila**. A irmã que por acaso tivesse um
acento no começo do nome, ou fosse cadastrada em minúsculas, ficaria no fim
da fila até todas as outras fazerem parte — sem erro nenhum, só uma
injustiça pequena e invisível.

### 4. A outra leitura da regra 3, como mutação

O que aconteceria se a âncora só tentasse o papel da alternância? Numa
cópia do código **dentro do container**, a preferência de quem foi
principal perde o recuo — `("ajudante", "principal")` vira `("ajudante",)`:

```
$ docker compose run --rm --no-deps -T api sh -c 'cp -r /app /tmp/m && cd /tmp/m && sed -i "…" app/rodizio.py && grep -n … && pytest -q -p no:cacheprovider -m "not banco" tests/test_rodizio.py'
254:            return ("ajudante",)
E       AssertionError: assert (2, 3, ('fora_da_ordem',)) == (1, 2, ('repe...iu_ajudante'))
E         
E         At index 0 diff: 2 != 1
E         Use -v to get more diff
FAILED tests/test_rodizio.py::test_a_do_topo_troca_de_papel_antes_de_perder_a_vez
================== 1 failed, 27 passed, 3 deselected in 0.09s ==================
```

A saída conta a decisão melhor do que a prosa. Com a mutação, a sugestão é
`(2, 3)` — Bravo principal com Charlie — e vem com `fora_da_ordem`. O
próprio sistema denuncia a leitura errada: a Alfa, que fez parte há mais
tempo, ficou de fora. O esperado é `(1, 2)`, Alfa principal com Bravo,
com as etiquetas `repetiu_principal` e `repetiu_ajudante` — as duas
preferências afrouxadas, e o rodízio intacto.

E vale notar o que **não** quebrou: os outros 27. Essa leitura da regra é
indistinguível da certa em quase todo cenário. Ela só aparece quando a
âncora não tem par inédito no papel da alternância — o tipo de caso que
ninguém testa se não tiver pensado nele antes.

### 5. As vinte e uma mutações

O método das Partes 12 a 14, levado a sério: cada regra do módulo foi
quebrada de propósito, uma de cada vez, numa cópia do código dentro do
container, e a suíte do rodízio rodou contra cada cópia. A rodada final,
feita durante a implementação — o número entre parênteses é quantos testes
a mutação derrubou:

```
1 direcao ignorada: PEGA (2)
2 importados ignorados: PEGA (6)
3 fila sem data: PEGA (4)
4 alfabeto sem tirar acento: PEGA (1)
5 ancora sem alternar: PEGA (2)
6 alternancia fura a fila: PEGA (2)
7 empate vira fora da ordem: PEGA (6)
8 so ajudante ganha etiqueta: PEGA (1)
9 beco repete o mais novo: PEGA (3)
10 importado nao e o mais antigo: PEGA (1)
11 so ajudante vira principal: PEGA (1)
12 tipo nao restringe: PEGA (1)
13 semana sem ocupar: PEGA (2)
14 rascunho ignorado: PEGA (1)
15 desativada na fila: PEGA (6)
16 nao tenta outra principal: PEGA (1)
17 posicao a partir de zero: PEGA (1)
18 historico fora de ordem: PEGA (1)
19 ancora sem recuar de papel: PEGA (1)
20 rascunho velho no beco: PEGA (1)
21 mexe nas ocupadas de fora: PEGA (2)
```

Todas pegas. Mas a lista tem duas histórias que a saída final esconde. A
mutação 11 **escapou** na primeira rodada; e as mutações 19 a 21 não
existiam na primeira rodada — foram acrescentadas depois que uma revisão
achou três lacunas que nenhuma das dezoito anteriores tocava. As duas
histórias estão nas armadilhas. E há um detalhe nos números: várias
mutações derrubam **um** teste só. Isso não é fraqueza; é o sinal de que
cada teste guarda uma regra, e cada regra tem o seu guarda. Uma mutação que
derrubasse vinte testes diria que a regra está espalhada, ou que os testes
se repetem.

### 6. A rota, sem sessão

A única chamada feita à rota de fora dos testes:

```
$ curl -s -i http://localhost:8000/api/fila
HTTP/1.1 401 Unauthorized
date: Wed, 30 Sep 2026 05:18:15 GMT
server: uvicorn
cache-control: no-store
content-length: 28
content-type: application/json

{"detail":"nao_autenticado"}
```

Repare no `cache-control: no-store`, que parece óbvio e não é. O
`no-store` que o roteador declara só vale para as respostas de sucesso: num
`raise`, o FastAPI monta uma resposta nova, e o cabeçalho do roteador fica
para trás. Este vem da própria recusa, `_nao_autenticado()`, que o declara
de novo — o mesmo cuidado que `rotas_pessoas.py` explica num comentário.

Com sessão, a resposta seria a fila **real**, com os ids das irmãs de
verdade — e por isso ela fica de fora deste capítulo. Um id não é um nome,
mas uma lista de ids na ordem do rodízio, ao lado da lista de pessoas, é o
mesmo dado com um passo a mais. O formato com sessão está no teste
`test_a_fila_pela_rota`, com três pessoas criadas pelo próprio teste.

### 7. A suíte inteira

A suíte completa, rodada durante a implementação, terminou em
`182 passed in 25.94s`. O lint e os tipos, rodados de novo para este
capítulo:

```
$ docker compose exec -T api sh -c 'ruff check . && mypy'
All checks passed!
Success: no issues found in 32 source files
```

Eram 151 testes no fim da Parte 14; o rodízio trouxe 31.

### 8. As rotas novas, sem sessão

`/api/pares`, e a fila com um `sem` que não é data:

```
$ curl -s -i http://localhost:8000/api/pares
HTTP/1.1 401 Unauthorized
date: Wed, 30 Sep 2026 06:04:20 GMT
server: uvicorn
cache-control: no-store
content-length: 28
content-type: application/json

{"detail":"nao_autenticado"}

$ curl -s -i "http://localhost:8000/api/fila?sem=ontem"
HTTP/1.1 401 Unauthorized
date: Wed, 30 Sep 2026 06:04:21 GMT
server: uvicorn
cache-control: no-store
content-length: 28
content-type: application/json

{"detail":"nao_autenticado"}
```

A segunda resposta é a que ensina. "ontem" não é uma data, e com sessão a
resposta seria `422` — o teste `test_data_invalida_em_sem_e_recusada`
confere isso. Sem sessão, o `401` vem primeiro: quem não entrou não
descobre nem o formato que a rota espera. E o `no-store` está lá de novo,
na recusa, pelo mesmo cuidado do experimento 6.

### 9. A tela, pelos nomes dos testes

Como no experimento 1, a lista dos testes da tela lê como especificação.
Filtrada para os da fila, do par e das funções puras de `fila.ts`:

```
$ docker compose exec -T front npx vitest run --reporter=verbose src/telas/Semana.test.tsx src/fila.test.ts | grep -E "fila\.test|fila do rodízio"
 ✓ src/fila.test.ts > a ordem das opções > segue a fila quando ela chegou 3ms
 ✓ src/fila.test.ts > a ordem das opções > é alfabética enquanto a fila não chega 0ms
 ✓ src/fila.test.ts > a ordem das opções > põe quem está fora da fila no fim, em ordem alfabética 0ms
 ✓ src/fila.test.ts > o par > é direcionado 0ms
 ✓ src/fila.test.ts > a data na fila > omite o ano corrente e mostra os outros 0ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > fica recolhida antes das partes, na ordem do rodízio, com a última parte 41ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > as opções seguem a fila e dizem a posição e o papel da última vez 34ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > com todas empatadas, explica por que a ordem é a do alfabeto 29ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > avisa quando o par já aconteceu nesta direção, e não bloqueia 321ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > a semana reaberta não acusa a própria dupla de repetida 76ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > enquanto os pares da data nova não chegam, os da anterior não valem 71ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > quando não dá para conferir os pares, diz isso em vez de calar 109ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > depois de os pares falharem, trocar um nome confere de novo 172ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > se tentar de novo falha outra vez, o foco volta ao botão 92ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > sem a fila, o formulário funciona em ordem alfabética, e dá para tentar de novo 185ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > depois de salvar, a fila é pedida de novo e muda 181ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > se a fila não atualiza, a antiga sai: fila errada é pior que nenhuma 67ms
 ✓ src/telas/Semana.test.tsx > a fila do rodízio e o par repetido > na tela larga, é um painel ao lado, e não um <details> 29ms
```

Repare na proporção. Das treze da tela, sete são sobre o que acontece
quando algo **não** está pronto ou deu errado: a semana reaberta, a
resposta que ainda não chegou, a conferência que falhou, o nome trocado
depois dela, a tentativa que falha de novo, a fila que não carregou, a
recarga que falha depois de salvar. Numa tela que depende de três
respostas do servidor, é aí que mora o trabalho.

### 10. `Infinity - Infinity`, perguntado ao próprio JavaScript

A revisão do `revisor-front` pediu a comparação explícita no lugar de
`posicao(a) - posicao(b)`, porque quem está fora da fila tem posição
`Infinity`, e duas fora da fila dariam `Infinity - Infinity`. O que isso dá,
e o que o `sort` faz com isso, perguntado ao Node do container:

```
$ docker compose exec -T front node -e '…'
Infinity - Infinity = NaN
subtração:  [ 2, 1, 5, 4, 3 ]
explícita:  [ 2, 1, 5, 4, 3 ]
```

A primeira linha confirma a revisão: dá `NaN`. As duas seguintes mostram
uma coisa que ela não disse — com a subtração, a ordem saiu **igual**. A
especificação do `sort` trata um `NaN` devolvido pelo comparador como zero,
"empate", e empate era a resposta certa para duas fora da fila. Não havia
defeito vivo.

A comparação explícita ficou mesmo assim, e a razão é a legibilidade de
quem vem depois: um comparador que devolve `NaN` só está certo por causa de
uma regra da especificação que quase ninguém conhece, e que o próximo a
mexer no código não vai lembrar. O experimento serve para outra coisa
também — para não repetir, num capítulo, "a subtração quebrava a ordem"
sem ter visto quebrar. **Pergunte à ferramenta** vale também para a
linguagem.

### 11. As mutações do front, e três do backend

O mesmo método do experimento 5, agora na tela: cada comportamento
quebrado de propósito, numa cópia dentro do container, e a suíte do front
rodada contra cada cópia. A rodada final:

```
1 opcoes sem a ordem da fila: PEGA (3)
2 pares sem o sem: PEGA (2)
3 fila sem o sem: PEGA (1)
4 par sem direcao: PEGA (2)
5 nao conferido calado: PEGA (2)
6 etiqueta sem describedby: PEGA (1)
7 erro de atualizar vira carregar: PEGA (1)
8 recarga que falha mantem a antiga: PEGA (1)
9 sem foco depois de tentar: PEGA (1)
10 empate sem explicacao: PEGA (1)
11 opcao sem a posicao: PEGA (4)
12 opcao sem a ultima vez: PEGA (4)
13 tela larga ignorada: PEGA (1)
14 fila sem so ajudante: PEGA (1)
15 pares velhos ficam: PEGA (1)
16 fila no celular depois das partes: PEGA (1)
17 trocar nome nao reconfere: PEGA (1)
18 foco nao volta ao botao: PEGA (1)
19 tentativa fica pendurada: PEGA (1)
20 reconferir pares pede a fila: PEGA (1)
```

Um cuidado de leitura: aqui o número entre parênteses **não** é o mesmo do
experimento 5. O script do front conta as linhas `FAIL` da saída do
Vitest, e cada uma é um **arquivo** de teste que falhou, não um teste.
"PEGA (4)" na mutação 11 quer dizer que quatro arquivos quebraram, e não
diz quantos testes dentro deles. Para o que a rodada quer provar — a
mutação foi pega ou não —, basta; para comparar a força das mutações
entre si, não serve.

A mutação 20 é a mais delicada: ela não quebra nada que o dono veria. Ela
faz reconferir os pares pedir a fila também — o gatilho único que a seção
"A fila é apoio" recusou. O teste que a pega conta os pedidos a
`/api/fila` antes e depois da troca de nome e exige que não mudem.

No backend, as três mutações novas da parte:

```
22 sem nao exclui a data: PEGA (1)
23 pares sem o importado: PEGA (1)
24 pares ignora sem na rota: PEGA (1)
```

As mutações 1 a 21 da rodada do experimento 5 continuam na mesma suíte.

### 12. As suítes inteiras

O front, rodado para este capítulo:

```
$ docker compose exec -T front npm run teste
…
 Test Files  8 passed (8)
      Tests  99 passed (99)
```

E o lint e os tipos das duas pontas, também rodados agora:

```
$ docker compose exec -T front sh -c 'npm run verificar && npx tsc --noEmit && echo tsc: ok'

> verificar
> biome check src

Checked 47 files in 448ms. No fixes applied.
tsc: ok

$ docker compose exec -T api sh -c 'ruff check . && mypy'
All checks passed!
Success: no issues found in 32 source files
```

A suíte do backend, rodada durante a implementação, terminou em
`187 passed`, com 36 no `test_rodizio.py` — os 31 das regras e cinco novos, de
`pares()`, da rota nova e do `sem`.

## Armadilhas desta parte

O pull request das regras passou por duas revisões — backend e segurança —
e por vinte e uma mutações. Quase tudo o que segue foi achado por uma das
três coisas, e quase nada daria erro.

**O teste que falhou por culpa do teste.** Na primeira versão, os testes
usavam nomes do alfabeto grego — a pessoa C se chamava Gama, e a D, Delta.
O teste da fila montava duas duplas em datas diferentes — A com B numa
semana, C com D na seguinte — e esperava a fila `[A, B, C, D]`. Falhou:

```
>       assert ids(antes.fila()) == [A, B, C, D]
E       assert [1, 2, 4, 3] == [1, 2, 3, 4]
```

A primeira reação é suspeitar do código. O código estava certo. Gama e
Delta fizeram parte **no mesmo dia**, então empatam, e o empate se desfaz em
ordem alfabética — e "Delta" vem antes de "Gama". O teste supunha que a
ordem das letras C e D era a ordem alfabética dos nomes, e no alfabeto
grego não é: gama é a terceira letra, delta a quarta, mas em português o D
vem antes do G.

A correção foi trocar para o alfabeto da OTAN — Alfa, Bravo, Charlie,
Delta, Echo, Foxtrot —, em que a ordem das letras **é** a ordem alfabética.
Não é detalhe estético: numa suíte em que o desempate é alfabético, cada
teste que tem empate depende disso, e um nome mal escolhido faria o teste
seguinte passar ou falhar pelo motivo errado. É a lição da Parte 6 de
volta, noutra forma: **quando um teste falha por causa de uma regra, a
suspeita padrão deve ser o teste** — e aqui a regra era a própria ordem que
ele queria verificar.

**A mutação que escapou: uma checagem escondia a outra.** É a falha
silenciosa da parte, e a mais instrutiva. Na primeira rodada de dezoito
mutações, uma não derrubou teste nenhum:

```
11 so ajudante vira principal: ESCAPOU []
```

A mutação tirava a regra dura "quem é só ajudante nunca é principal". A
função que decide quem pode ser principal é uma linha só:

```python
return not pessoa.so_ajudante and tipo_de_parte_id in pessoa.partes
```

Duas condições, e o teste de "só ajudante" parecia cobrir a primeira. Não
cobria. O auxiliar `irma()` do arquivo de testes cria quem é só ajudante
**sem partes** — é assim que a API a grava, e o auxiliar imitava a API.
Sem partes, a segunda condição já era falsa, e barrava a irmã sozinha. Com
a primeira condição arrancada, o resultado era o mesmo, e o teste passava.

No sistema de hoje, isso não causa defeito: a API sempre grava quem é só
ajudante sem partes, e as duas condições coincidem. Mas o dia em que um
cadastro ficar inconsistente — um script, uma migração, a carga de outra
fonte — deixando "só ajudante" marcado e partes sobrando, a regra dura
seria a única defesa, e a suíte não diria se ela ainda existe. O teste novo,
`test_so_ajudante_vale_mesmo_com_partes_marcadas`, monta exatamente esse
cadastro inconsistente, com a `Pessoa` escrita à mão para não passar pelo
auxiliar.

> **Quando duas checagens barram o mesmo caso, o teste só prova que uma
> delas funciona** — e não diz qual. Para testar cada defesa, monte o
> cenário em que só ela está de pé. É a lição da Parte 14 sobre o `UNION`,
> generalizada: o teste precisa do dado que só aquela regra resolve.

**As três lacunas que nenhuma mutação tocava.** Depois das dezoito
mutações, todas pegas, a revisão do `revisor-backend` leu o código e
apontou três comportamentos **sem teste nenhum**. Uma mutação só prova
alguma coisa sobre o que ela quebra; se ninguém pensou em quebrar um
comportamento, as mutações passam por cima dele em silêncio.

A primeira era o **recuo de papel da âncora** — a decisão da regra 3 sobre
a 2, justamente a mais sutil. Havia teste de "quem foi principal entra como
ajudante", e nenhum do caso em que ela **não consegue** entrar como
ajudante. O experimento 4 é essa lacuna, fechada. A segunda era o **par do
rascunho no beco**: a primeira passada já respeitava o rascunho, mas no beco
um par do rascunho sem data caía no `_NUNCA`, junto com os importados, e
seria o primeiro a ser repetido — a mesma dupla duas vezes na mesma noite.
Ganhou o `_AGORA` e o teste `test_no_beco_o_par_do_rascunho_conta_como_o_mais_novo`.
A terceira era o **`sugerir_semana` com uma parte sem dupla**: nada
conferia que a semana seguia depois de um `None`, nem que a lista de
ocupadas de quem chamou saía intacta. As mutações 19, 20 e 21 são as três,
e cada uma derruba o teste que a revisão pediu.

> **Mutação mede a suíte contra os defeitos que alguém imaginou.** Leitura
> humana acha o comportamento que ninguém imaginou testar. Uma não
> substitui a outra.

**Um gerador lido duas vezes chega vazio.** O parâmetro `rascunho` é
declarado como `Iterable` — qualquer coisa que se possa percorrer: lista,
tupla, conjunto, gerador. A primeira versão o lia duas vezes: uma para
juntar aos pares feitos, outra no beco. Com uma lista, funciona. Com um
gerador, a segunda leitura encontra o gerador já esgotado:

```
$ docker compose exec -T api python -c '…'
primeira leitura: True
segunda leitura:  False
```

Nenhum erro. O `in` responde `False`, com toda a naturalidade, e o beco
passaria a tratar o rascunho como vazio — de novo, a mesma dupla duas vezes
na noite, e só quando quem chama passasse um gerador. A correção lê uma
vez só, para um conjunto:

```python
# Um conjunto, lido uma vez: `rascunho` pode ser um gerador, e um
# gerador lido duas vezes chega vazio na segunda.
do_rascunho = set(rascunho)
```

E o teste `test_os_pares_do_rascunho_contam_como_feitos` passa um
`iter([(A, B)])` **de propósito**, e não uma lista. Um teste que passa lista
para um parâmetro `Iterable` testa o caso mais gentil do contrato que a
função assinou. É o "ambiente mais gentil que o real" da Parte 11, no nível
de um parâmetro.

**O comentário que mentia sobre a data.** Os testes da rota gravam uma
semana em 2999, longe de qualquer reunião real. A data escolhida era
`2999-03-04`, e o comentário ao lado dizia "uma quarta". Não era:

```
2999-03-04 Monday
2999-03-06 Wednesday
```

O teste passaria do mesmo jeito — nada no Mii exige que a data caia numa
quarta, pela decisão da Parte 13. Mas o comentário ensinava errado a quem o
lesse, e um dia alguém copiaria "a quarta de teste" para um teste em que o
dia da semana importa. Ela virou `2999-03-06`, que é uma quarta de verdade.

E a data é **só deste arquivo**, por recomendação do `seguranca-appsec`.
Gravar uma semana **apaga** o que houver naquela data — é o `PUT`
idempotente da Parte 13. Dois arquivos de teste que dividissem a mesma data
apagariam um a semana do outro se um dia rodassem ao mesmo tempo, e o
defeito apareceria como um teste que falha "às vezes". O comentário ao lado
da constante diz isso, para que o próximo arquivo de teste escolha a sua.

O pull request da tela passou pela revisão do `revisor-front` e por vinte
mutações, e deixou as suas armadilhas. A primeira é a que deu origem ao
`sem`.

**A primeira ideia para o aviso acenderia em toda semana reaberta.** O
plano inicial não tinha rota nova: a página da irmã já trazia, desde a
Parte 13, a lista de `ajudantes` de cada uma, em
`/api/pessoas/{id}/historico`. Bastava perguntar se a ajudante escolhida
estava na lista da principal. Funciona numa semana nova. Numa semana
reaberta, a dupla que está na tela **está gravada** — e portanto está no
histórico —, e cada parte reaberta acenderia "Este par já aconteceu antes"
em cima de si mesma. Nenhum erro, e um aviso que mente em toda correção: o
dono aprenderia, na segunda semana corrigida, que a etiqueta vermelha não
quer dizer nada. É o conceito "o que está gravado numa data não é o passado
dela", descoberto do jeito caro — e a razão de os pares terem ganhado rota
própria, com `sem`.

**A API falsa dos testes não conhecia a rota nova.** Os testes de tela do
Mii rodam contra uma API falsa, escrita no próprio arquivo de teste. A
primeira versão da tela pediu `/api/fila`, a API falsa não tinha resposta
para ela, e a fila caiu no erro — com o seu botão "Tentar de novo", ao lado
do "Tentar de novo" da conferência da data. Testes antigos, que nada
tinham a ver com a fila, passaram a encontrar uma tela diferente da que
esperavam, e quatro caíram — entre eles o que procura o botão da data:

```
     × se não der para conferir a data, avisa e não deixa salvar até conferir 205ms
...
      Tests  4 failed | 82 passed (86)
```

A tentação é ensinar a API falsa a devolver uma fila qualquer, fixa, e
seguir. A correção foi outra: a API falsa passou a **calcular** a fila e os
pares a partir das semanas que ela mesma guarda, como o servidor faz, com
`sem` e tudo. Uma resposta fixa faria os testes passarem e não conseguiria
testar nada do que importa — salvar e ver a fila mudar, reabrir e ver o par
sumir. Uma API falsa que não se comporta como a verdadeira é o "ambiente
mais gentil que o real" da Parte 11, na forma de um dublê.

**Uma falha que era o comportamento certo.** Com a API falsa calculando a
fila, um teste antigo de semana reaberta quebrou assim:

```
Expected element to have display value:
  Irmã Alfa
Received:
  Array [
    "Irmã Alfa · 1º na fila · nunca fez",
  ]
```

O teste esperava ver na seleção o nome da principal da semana reaberta, e
viu o nome com a posição na fila. O código estava certo; o teste era de
antes de as opções terem posição. E a saída diz mais do que parece: "nunca
fez", numa semana em que ela **fez** — é o `sem` funcionando, deixando de
fora a própria semana em edição. A correção foi no teste. É a primeira
armadilha do capítulo de novo, noutra ponta: quando um teste falha logo
depois de uma mudança de comportamento deliberada, a suspeita padrão é o
teste.

**Um gatilho redundante que nenhum teste distinguiria.** Depois de salvar,
a fila e os pares precisam ser pedidos de novo. A primeira versão fazia
isso de dois jeitos: incrementava o contador da fila **e** limpava a data —
e limpar a data muda o `sem`, que já dispara os dois pedidos. O incremento
não fazia diferença nenhuma, e por isso nenhum teste conseguiria provar que
ele funcionava: tirado, tudo continuaria igual. Saiu, e o comentário de
`recomecar()` diz por quê. É a lição da mutação 11 do backend de trás para
a frente: lá, duas checagens barravam o mesmo caso e o teste não sabia
qual funcionava; aqui, dois gatilhos disparavam o mesmo pedido, e um deles
era código sem prova possível. **Código que nenhum teste consegue
distinguir de código nenhum é código que ninguém sabe se funciona.**

**A mutação que escapa pode ser defeito da mutação.** Na primeira rodada, de
dezesseis mutações, três escaparam:

```
8 recarga que falha mantem a antiga: ESCAPOU (0)
15 pares velhos ficam: ESCAPOU (0)
16 fila no celular depois das partes: ESCAPOU (0)
```

A reação automática é escrever um teste para cada uma. Olhadas de perto,
duas delas não eram lacunas: eram mutações **que não mudavam nada**. A 8
acrescentava um `as never`, que só engana o verificador de tipos e não
altera o que roda; a 16 tirava um trecho do JSX e o recolocava no mesmo
lugar. Um teste não tem como pegar um código idêntico ao original — e um
teste escrito para "pegar" essas duas estaria conferindo outra coisa. As
duas foram refeitas, e na rodada final foram pegas.

A 15 era lacuna de verdade, e das mais sutis. Ao trocar de data, os pares
da data anterior continuavam valendo até a resposta nova chegar — e, numa
semana reaberta, eles acenderiam a etiqueta sobre a própria dupla por
alguns instantes. O teste existente só olhava o **estado final**, depois de
a resposta chegar, quando tudo já estava certo. O teste novo segura a
resposta dos pares — uma promessa pendente na API falsa — e olha a tela
**nesse instante**:

```ts
segurarPares = new Promise((resolver) => {
  soltar = resolver;
});
...
expect(screen.queryByText(JA_ACONTECEU)).not.toBeInTheDocument();

soltar();
```

> **Uma mutação que escapa diz que algo está errado, e não diz o quê**:
> pode ser o teste, pode ser a mutação. É preciso olhar antes de corrigir.
> E um defeito que existe só **entre** duas respostas pede um teste que
> pare o tempo ali — um teste que só olha o fim é o "teste que supõe" da
> Parte 13.

**A revisão achou o que vinte mutações não tocavam.** De novo, como no
backend. Depois das mutações, a leitura do `revisor-front` apontou dois
defeitos que nenhuma delas alcançava, porque ninguém tinha imaginado
quebrar aqueles comportamentos.

O primeiro: **se só os pares falhassem, não havia como conferir de novo.**
O único "Tentar de novo" era o da fila, e a fila não tinha falhado; a linha
"Não foi possível conferir" ficava até a data mudar. Daí nasceram os dois
gatilhos separados da seção "A fila é apoio", e o de trocar um nome
reconfere só os pares, sem a fila piscar.

O segundo é o mais traiçoeiro da tela. Ao clicar em "Tentar de novo", o
botão some, trocado pelo esqueleto, e o foco — que estava nele — cai no
`body`. Se a nova tentativa **falhasse de novo**, o foco ficava lá, e quem
navega por teclado voltava ao topo da página. E havia pior: a marca "o
usuário pediu uma tentativa" ficava ligada. Mais tarde, quando a fila
chegasse por outro motivo — uma troca de data —, o efeito veria a marca,
acharia que era a resposta da tentativa, e **tomaria o foco** de quem
estava preenchendo a Parte 2. A correção apaga a marca nos dois desfechos
e leva o foco ao botão novo, se falhou, ou à lista, se deu certo:

```ts
if (estado.nome === "pronta") {
  tentou.current = false;
  lista.current?.focus();
} else if (estado.nome === "erro") {
  tentou.current = false;
  botao.current?.focus();
}
```

Os dois ganharam teste, e são as mutações 17 a 20 da rodada final. A
mesma revisão levou à árvore igual nas duas larguras e à comparação
explícita do experimento 10.

## As bordas que ficaram, e por que ficaram

Três pendências ficam registradas para a Parte 16, que vai dar rota e tela
à sugestão. Nenhuma afeta a fila desta parte.

**A sugestão não sabe a data da reunião.** `sugerir` recebe o cadastro e o
histórico inteiro, mas não a data da semana que está sendo montada. Hoje,
com as semanas sendo montadas em ordem, isso não importa. Mas se o dono
montar a semana de 14/10 depois de já ter gravado a de 21/10, o histórico
de 21/10 entra como passado: a irmã que faz parte no dia 21 aparece como
"fez há pouco" para uma reunião que acontece **antes**. A sugestão trataria
o futuro como passado. A correção provável é a sugestão receber a data e
considerar só o histórico anterior a ela; a decisão fica para quando a tela
existir e o caso puder ser visto. O `sem` da tela de registro não resolve
isto, e nem tenta: ele tira só a data em edição, de propósito, e as semanas
posteriores continuam contando — a pergunta dali é "corrigir", e a da
sugestão será "montar antes".

**"Outra sugestão para esta dupla" precisa pôr o par rejeitado no
rascunho.** A tela vai ter um botão para pedir outra dupla só para uma
parte. Se o par recusado não entrar no rascunho, a regra 1 não o vê, e a
sugestão devolve a mesma dupla — o botão pareceria quebrado. O mecanismo
já existe; falta a rota usá-lo.

**A rota da sugestão vai receber entrada de fora, e pede nova auditoria.**
A fila não recebe parâmetro nenhum. A sugestão vai receber listas —
ocupadas, rascunho, tipos de parte — vindas do navegador. E o beco sem
saída percorre todas as âncoras contra todas as parceiras: é quadrático no
número de pessoas. Com 46 irmãs, é instantâneo; com listas de entrada sem
teto, é o tipo de coisa que a auditoria da Parte 5 mediu antes de confiar.
A rota deve nascer com limites nas listas, e com a revisão de segurança
antes do código, e não depois.

E a tela deixou as suas, todas pequenas e todas escritas para não se
perderem.

**A fila é pedida depois, e não junto.** A spec dizia que a fila seria
pedida junto com os tipos de parte e as pessoas. Na implementação, ela é
pedida pelo formulário, que só existe depois que tipos e pessoas chegam:
são duas idas em cascata, e não uma rodada só. Com o servidor no mesmo
computador, a diferença é pequena; com um servidor de verdade, na Fase 4,
é uma ida a mais na abertura da tela. Subir o pedido para junto dos outros
é mudança pequena, e fica para quando houver medida.

**A spec cita um ícone que não existia.** O estado de erro da fila manda
usar "o bloco de erro do login", com ícone de círculo — e o bloco do login
não tem ícone. O ícone passou a existir nesta parte, como o componente
`IconeDeAlerta`, usado na etiqueta do par e no erro da fila. O texto da
spec sobre o login é que ficou impreciso, e a correção é de documento.

**Três coisas que só um aparelho de verdade responde.** O `ux-ui` deixou
**a confirmar** se o TalkBack e o VoiceOver leem o "·" em voz alta — como
"ponto" — e se leem "3º" como "terceiro"; se atrapalhar, a troca do
separador por vírgula vale para todos, porque uma `<option>` só aceita
texto puro. E o que acontece no celular quando a fila chega com a seleção
**aberta** e a ordem das opções muda por baixo: a escolha nunca muda, porque
é identificada pelo valor, mas a lista pode pular. Nenhum dos três se
responde em jsdom.

**Dois detalhes de acabamento.** A área que rola dentro do painel largo não
tem nome acessível próprio, porque o `<aside>` que a contém já tem, e
quem chega a ela pelo teclado já está dentro da "Fila do rodízio". E a
lista nova, quando a fila é atualizada, troca a antiga sem o esmaecimento
que a spec pede — as linhas mudam de lugar de uma vez. Nenhum dos dois
muda o que a tela informa.

## Adendo de 08/10/2026: a dupla invertida

### O problema que o dono viu

Depois de a escala rodar uma semana, o dono notou que, na fila, Alfa e Bravo
tinham feito parte juntas e que, quando a vez delas voltasse, elas fariam de
novo, só que invertido. Duas vezes seguidas a mesma dupla seria complicado.

O código confirmava. A regra 1 só proíbe o par **na mesma direção**: depois de
(Alfa, Bravo), o par (Bravo, Alfa) continua inédito. As duas fizeram parte no
mesmo dia e por isso ficam lado a lado na fila. Quando Alfa chega ao topo, a
alternância a põe de ajudante e procura uma principal entre as empatadas, e a
primeira empatada que alterna é justamente Bravo, que foi ajudante. As três
regras, cada uma certa sozinha, combinavam-se para devolver a dupla de antes.

Ainda não havia nenhum par invertido gravado, porque o histórico começou em
07/10. A confirmação veio de uma simulação. O `Rodizio` real foi carregado do
banco de dev, só para leitura, e montou 59 semanas à frente com 3 partes cada,
gravando em memória cada sugestão como se o dono a tivesse aceitado. As irmãs
aparecem por código, e não pelo nome:

    pares invertidos sugeridos: 43
      2026-12-02: P01 principal com P02; o par ao contrário foi em 2026-10-07 (8 semanas antes)
      2026-12-09: P03 principal com P04; o par ao contrário foi em 2026-10-07 (9 semanas antes)
      2026-12-09: P05 principal com P06; o par ao contrário foi em 2026-10-13 (8 semanas antes)
    ...
    intervalo em semanas: min 7 mediana 7

Foram 43 de 177 sugestões, e sempre na volta seguinte, umas sete semanas
depois.

### A decisão: a invertida espera enquanto houver dupla nova

O dono escolheu a forma mais larga: a sugestão prefere, para a irmã do topo, uma
parceira com quem ela nunca fez **em nenhum sentido**, enquanto houver uma. A
invertida não é proibida, porque a regra 1 diz que as duas direções precisam
acontecer. Ela só espera, e com 44 irmãs isso costuma ser bastante tempo. As
alternativas eram evitá-la só na volta seguinte, ou por um prazo fixo; as duas
exigiriam um parâmetro a mais, e nenhuma resolvia melhor o que o dono pediu.
Quando não há outro jeito, a sugestão propõe a invertida e a tela avisa com uma
etiqueta nova, `dupla_invertida`: "As duas já fizeram juntas, com os papéis
trocados", amarela, de preferência. É o princípio de sempre: o sistema propõe e
sinaliza.

### Onde a preferência entra, e por que ali

O ponto delicado é a posição do laço novo em `sugerir`. Ele fica **dentro** da
âncora e **fora** do papel:

    for ancora in livres:
        for evitar_invertida in (True, False):
            for papel in self._papeis_por_preferencia(ancora):

Se ficasse fora da âncora, a irmã do topo sem parceira nova seria pulada em
favor da seguinte, e a preferência nova passaria na frente do rodízio. Se
ficasse dentro do papel, a sugestão aceitaria a invertida no papel preferido
antes de tentar uma dupla nova no outro papel. O teste
`test_a_invertida_troca_a_parceira_e_nao_a_do_topo` fixa a primeira escolha. E,
como o laço está dentro da passada do mês, a invertida cede **antes** da regra do
mês (`test_a_invertida_cede_antes_da_regra_do_mes`): pôr uma irmã duas vezes no
mês pesa mais que repetir uma companhia.

A etiqueta não aparece junto de `par_repetido`. No beco sem saída o par repetido
já é o aviso mais forte, e dizer também que ele é invertido seria ruído. A
escolha manual do dono também não recebe a etiqueta, porque o pedido foi sobre a
sugestão. Se quiser o aviso nela, é a conferência da tela que precisa aprender.

### O custo, medido

Evitar a invertida tem preço, e a simulação o mostra. A parceira invertida era
justamente a que estava na mesma altura da fila e alternava o papel, então
escolher outra às vezes traz alguém de mais adiante ou repete um papel. As mesmas
59 semanas, com o código da `main` e com o novo:

| | main | nova |
|---|---|---|
| dupla invertida | 43 | 0 |
| `fora_da_ordem` | 26 | 35 |
| `repetiu_principal` | 31 | 39 |
| `repetiu_ajudante` | 1 | 10 |

As duplas invertidas sumiram, e as outras etiquetas subiram um pouco. É uma
troca honesta: são preferências mais fracas, cada uma sinalizada, e nenhuma
repete a mesma companhia.

### A prova por mutação

Cinco mutações em `rodizio.py`, cada uma rodada contra a suíte do rodízio e
desfeita em seguida. Todas foram pegas:

    == sem evitar a invertida
    FAILED test_a_dupla_nao_volta_invertida_na_volta_seguinte
    FAILED test_a_invertida_de_uma_dupla_do_rascunho_tambem_e_evitada
    == sem a etiqueta
    FAILED test_o_par_importado_do_notion_conta_mas_nao_mexe_na_fila
    FAILED test_sem_outra_parceira_a_invertida_sai_e_e_sinalizada
    FAILED test_a_invertida_troca_a_parceira_e_nao_a_do_topo
    FAILED test_a_invertida_cede_antes_da_regra_do_mes - A...
    FAILED test_a_do_topo_troca_de_papel_antes_de_perder_a_vez
    == laço fora da âncora
    FAILED test_a_invertida_troca_a_parceira_e_nao_a_do_topo
    FAILED test_a_do_topo_troca_de_papel_antes_de_perder_a_vez
    == invertida cede depois do mês
    FAILED test_a_invertida_troca_a_parceira_e_nao_a_do_topo
    FAILED test_a_invertida_cede_antes_da_regra_do_mes - A...
    FAILED test_a_do_topo_troca_de_papel_antes_de_perder_a_vez
    == rascunho fora
    FAILED test_a_invertida_de_uma_dupla_do_rascunho_tambem_e_evitada

Dois testes antigos mudaram de expectativa, e é bom que tenham mudado. Neles, a
única dupla possível era a invertida de um par feito, e agora ela vem com a
etiqueta. O comportamento continuou o mesmo; o que mudou foi que o sistema
passou a dizer o que afrouxou.

## Em resumo

- **A fila é derivada**: o cadastro ordenado pela última parte, com quem
  nunca fez na frente. Não é tabela, não é volta, e irmã nova entra no
  topo sozinha.
- **Histórico sem data não ordena fila.** Zerar foi a escolha honesta, e
  esvaziar em vez de apagar deixou a decisão reversível sem código.
- **A informação vai para onde a decisão acontece.** A fila vai para
  Registrar semana, porque é lá que o dono escolhe.
- Regra dura, regra forte e preferência são três coisas: a primeira nunca
  cede, a segunda cede só no beco, as duas últimas cedem e **sinalizam**.
- **O rodízio decide quem; a alternância decide como.** Pôr a preferência
  para escolher quem entra é inverter a ordem das regras sem perceber.
- Etiqueta é código na API e texto na tela. E etiqueta que aparece sempre
  — empate como "fora da ordem", só ajudante "repetindo" papel — é ruído.
- Ordem alfabética em português pede NFD, sem marcas, com `casefold`; o
  `sorted()` puro põe "Épsilon" depois de "Zeta".
- **Núcleo puro, borda fina**: só `carregar()` fala com o banco, e 29 dos
  31 testes das regras passam sem ele.
- **Duas checagens que barram o mesmo caso escondem uma à outra** no teste.
  Monte o cenário em que só uma está de pé.
- Mutação mede a suíte contra os defeitos imaginados; revisão acha os que
  ninguém imaginou.
- Um `Iterable` pode ser um gerador, e um gerador lido duas vezes chega
  vazio — sem erro.
- **O que está gravado na data em edição não é o passado dela.** Salvar
  substitui a semana, então a fila e os pares de uma semana reaberta são
  calculados `sem` aquela data — só ela, e nunca o importado.
- `data <> NULL` em SQL descarta **todas** as linhas, sem erro. O filtro
  ficou em Python, onde `date != None` é só `True`.
- A recomendação técnica (ordem alfabética) cedeu ao uso real (ordem da
  fila), e o texto da opção se reorganizou em volta da escolha: o nome
  primeiro, por causa do atalho de teclado e do corte do celular.
- **Desenhe uma coisa ou outra, não as duas escondendo uma.** A garantia de
  que o leitor de tela ouve uma lista só fica no código, e não numa regra de
  CSS.
- O silêncio precisa significar: sem etiqueta é "conferi e está tudo bem",
  então a conferência que falha diz que falhou. E fila errada é pior que
  fila nenhuma.
- Uma mutação que escapa pode ser defeito do teste **ou da mutação**; e um
  defeito que existe só entre duas respostas pede um teste que segure uma
  delas.

---

Anterior: [Parte 14 — A carga do Notion](14-a-carga-do-notion.md)

Próximo: [Parte 16 — Montar a semana](16-montar-a-semana.md)
