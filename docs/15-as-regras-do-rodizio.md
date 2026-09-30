# Parte 15 — As regras do rodízio

> O que esta parte entrega: as três regras do domínio escritas como
> **funções puras**, numa classe `Rodizio` que recebe o cadastro e o
> histórico e responde — a fila, "este par já aconteceu?" e a sugestão de
> uma dupla com as **etiquetas** do que foi afrouxado; uma função só,
> `carregar()`, que busca esses dados no banco; e a rota `GET /api/fila`.
> É a parte em que o Mii passa a ter opinião. Este capítulo cobre o
> backend; a tela que mostra a fila vem no pull request seguinte, ainda
> desta parte, e a rota da sugestão nasce na Parte 16, com "Montar a
> semana".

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
dos 31 testes desta parte, 29 passam com o banco **inalcançável**.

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
antes". Isso é o próximo pull request; o que esta parte fez foi dar à tela
os dados de que ela vai precisar.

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
o front vai mostrar "2º na fila" dentro de uma seleção que ele ordena por
nome, e aí a ordem do array se perde. O número a partir de 1, e não de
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

## Os experimentos

Nenhum experimento desta parte consultou o banco. A rota foi exercitada só
sem sessão; os testes que usam o banco criam pessoas próprias, com datas em
2999, e as apagam no fim.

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

## Armadilhas desta parte

A implementação passou por duas revisões — backend e segurança — e por
vinte e uma mutações. Quase tudo o que segue foi achado por uma das três
coisas, e quase nada daria erro.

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
existir e o caso puder ser visto.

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
  31 testes passam sem ele.
- **Duas checagens que barram o mesmo caso escondem uma à outra** no teste.
  Monte o cenário em que só uma está de pé.
- Mutação mede a suíte contra os defeitos imaginados; revisão acha os que
  ninguém imaginou.
- Um `Iterable` pode ser um gerador, e um gerador lido duas vezes chega
  vazio — sem erro.

---

Anterior: [Parte 14 — A carga do Notion](14-a-carga-do-notion.md)
