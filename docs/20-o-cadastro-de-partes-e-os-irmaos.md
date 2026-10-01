# Parte 20 — O cadastro de partes e os irmãos

> O que esta parte entrega: os **irmãos** entram no Mii, com a aba Irmãos
> ao lado de Irmãs na barra, e a mesma lista, o mesmo formulário e a mesma
> página, escolhidos por um parâmetro `grupo`. Cada pessoa ganha a coluna
> `grupo` (`'irma'` ou `'irmao'`), que nasce no cadastro e nunca muda. Cada
> parte ganha `para_irmas` e `para_irmaos`, com um `CHECK` de que ao menos
> uma vale; `fila_dos_irmaos`, que liga Explicando suas crenças ao
> Discurso; e `primeira`, que marca a Leitura da Bíblia. A página
> **Cadastro de partes**, aberta por uma linha do Início, cria, renomeia,
> desativa e diz para quem é cada parte. Tirar um grupo de uma parte
> **guarda** as marcas de quem a fazia, e elas voltam sozinhas. No
> formulário do irmão, a caixa é **por fila**: "Explicando suas crenças e
> Discurso" se marca de uma vez. Os irmãos ainda ficam fora de Registrar
> semana, da fila, dos pares e da sugestão; isso chega nas Partes 21 e 22.

## O problema que existia

Até a Parte 19, o Mii conhecia um único tipo de pessoa e um único jeito de
fazer parte. Toda pessoa era irmã, toda parte era em dupla, e as quatro
partes que existiam tinham nascido dentro de uma migração, sem tela: para o
sistema, "parte" era uma lista fixa, e "quem pode fazer" era uma pergunta
que só tinha uma resposta.

Aí entram os irmãos, e cada uma dessas certezas cai de uma vez. Eles fazem
três partes: a Leitura da Bíblia, o Discurso e Explicando suas crenças. As
duas primeiras são novas. A terceira **já existia** — é uma das quatro das
irmãs —, e passa a servir aos dois grupos. E a diferença entre os grupos
não é só de lista: a irmã faz a parte **em dupla**, com uma principal e uma
ajudante; o irmão faz **sozinho, sempre**.

O jeito ingênuo de encaixar isso seria criar um segundo sistema ao lado do
primeiro: uma tabela `irmao`, uma lista de partes de irmão, outra tela para
cadastrar. Ele resolve a primeira semana e cobra todas as outras. Explicando
suas crenças viraria duas partes com o mesmo nome, uma em cada lista, e a
primeira vez que o Hourglass mudasse o nome dela o dono teria de mudar em
dois lugares. Cada tela ganharia uma gêmea que diverge devagar.

E havia um problema menos visível, que só aparece ao conversar com o dono:
"quem faz Discurso faz Explicando". Não é costume, é **regra**. Um irmão
cadastrado com o Discurso e sem Explicando é um cadastro errado. Se o
sistema não souber disso, a regra mora na memória de quem cadastra — a
mesma memória que o Mii existe para aliviar.

Por fim, a pergunta "para quem é esta parte" precisava de um lugar para ser
respondida. Até aqui, uma parte nova exigia uma migração. A partir de
agora, é o dono quem diz, numa tela, quais partes existem e quem pode
fazê-las — e cada vez que ele mudar de ideia, o cadastro das pessoas
precisa continuar fazendo sentido.

Esta parte **só cadastra**. Ela não ensina Registrar semana a montar uma
parte de irmão (Parte 21), nem cria o rodízio deles (Parte 22). Mas deixa o
terreno pronto para as duas, e o capítulo mostra que boa parte do cuidado
foi justamente o de **não deixar os irmãos vazarem** para o que ainda não
os conhece.

## Os conceitos

### Tornar o estado errado impossível, em vez de validá-lo

A primeira ideia de modelagem para "para quem é esta parte" é um texto com
três valores: `'irmas'`, `'irmaos'` ou `'ambos'`. Parece mais simples, e é
exatamente o que a tela mostra. O banco do Mii guarda outra coisa:

```sql
ADD COLUMN para_irmas boolean NOT NULL DEFAULT true,
ADD COLUMN para_irmaos boolean NOT NULL DEFAULT false,
ADD CONSTRAINT tipo_de_parte_para_alguem
    CHECK (para_irmas OR para_irmaos),
```

Duas colunas booleanas dão quatro combinações, e uma delas — as duas
falsas — é "uma parte que ninguém pode fazer". O `CHECK` a recusa. O que
sobra são exatamente os três casos do texto, com uma vantagem para quem
lê: as consultas perguntam `t.para_irmaos`, e não `t.para_quem IN
('irmaos', 'ambos')`. Um texto de três valores obrigaria cada consulta a
lembrar que "ambos" também conta, e o esquecimento não daria erro — daria
uma lista com uma parte a menos.

A tela faz a mesma escolha pelo mesmo motivo, só que na outra direção. No
formulário da parte, "Quem pode fazer" são **três rádios**, e não duas
caixas:

| | Duas caixas (Irmãs, Irmãos) | Três rádios |
| --- | --- | --- |
| Estados que o controle permite | quatro | três |
| "Ninguém" | possível, e precisa de validação e mensagem | não existe |
| O que o banco recebe | as duas marcas, como estão | as duas marcas, derivadas da escolha |

O comentário no topo de `FormularioParte.tsx` diz numa frase: "com duas
caixas existiria a parte que ninguém pode fazer, e com três esse estado
nem existe." O banco e a tela guardam formas diferentes, e as duas
recusam o estado errado do jeito que lhes cabe: o banco, porque ele
pode chegar por qualquer caminho; a tela, para que o dono nunca o veja.

A analogia é a tomada de três pinos. Ela não vem com um manual dizendo
"não encaixe ao contrário": o formato não deixa. É melhor que um aviso,
porque aviso se lê ou não se lê, e o formato vale para todos. A ideia
reaparece com mais força no formulário do irmão, mais abaixo.

### O fato é a marca; "pode fazer" é derivado

Desde a Parte 13 o Mii guarda fatos e deriva o resto na leitura: o
histórico é gravado, a fila e os pares são calculados. Esta parte leva o
mesmo raciocínio para o cadastro, e por uma decisão do dono.

A pergunta era: se o dono tirar as irmãs de uma parte que catorze irmãs
fazem, o que acontece com a marca delas? A resposta mais direta seria
apagar. Ela é irreversível: se ele voltar atrás uma semana depois, terá de
abrir catorze formulários e remarcar de memória. O dono decidiu o
contrário: **as marcas ficam guardadas e voltam sozinhas**.

Para isso funcionar, a marca em `pessoa_pode_fazer` deixou de **ser** a
resposta à pergunta "ela pode fazer esta parte?". Ela é um fato — "em
algum momento, o dono marcou esta parte para esta pessoa" — e a resposta
é calculada na hora, cruzando o fato com o estado atual da parte:

| | A marca em `pessoa_pode_fazer` | "Pode fazer", em `Pessoa.partes` |
| --- | --- | --- |
| O que é | o que o dono marcou | o que vale agora |
| Muda quando a parte muda | não | sim |
| Onde mora | no banco | em `_valendo`, em `pessoas.py` |
| Parte desativada ou de outro grupo | a marca continua | a parte não aparece |

A regra está numa função pura:

```python
def _valendo(
    marcas: set[int], grupo: str, tipos: Sequence[cadastro_de_partes.TipoDeParte]
) -> tuple[int, ...]:
    abertas = [t for t in tipos if t.aberta_a(grupo)]
    if grupo == "irma":
        return tuple(t.id for t in abertas if t.id in marcas)
    filas = {t.fila for t in abertas if t.id in marcas}
    return tuple(t.id for t in abertas if t.fila in filas)
```

Para a irmã, a marca vale se a parte está ativa e é de irmãs. Para o
irmão, há uma volta a mais, que é o assunto da próxima seção. Note que a
consulta SQL passou a trazer **todas** as marcas, inclusive as que não
valem agora, e o comentário dela diz por quê: "Em SQL, a regra da fila dos
irmãos viraria uma subconsulta difícil de ler." Puxar o dado bruto e
decidir em Python, com a lista de partes à mão, é a mesma divisão da Parte
15: o banco guarda, o código puro interpreta.

### A fila: um nome para "andam juntas"

"Quem faz Discurso faz Explicando" é uma relação entre duas partes, e
relação precisa morar em algum lugar do esquema. O desenho escolhido foi
dar a cada parte de irmão uma **fila**, e a fila é guardada como o id de
uma parte que a representa:

```sql
ADD COLUMN fila_dos_irmaos bigint
    REFERENCES tipo_de_parte (id) ON DELETE RESTRICT,
```

e lida assim:

```sql
SELECT id, nome, ativo, para_irmas, para_irmaos,
       COALESCE(fila_dos_irmaos, id), primeira
  FROM tipo_de_parte
```

Sem valor, a parte é a própria fila. A migração grava um único valor: em
Explicando suas crenças, `fila_dos_irmaos` aponta para o Discurso. O
Discurso fica nulo — é a fila dele —, a Leitura também, e qualquer parte
nova nasce com fila própria **sem precisar de nada**, porque o `COALESCE`
devolve o id dela.

O nome "fila" não é acaso. A Parte 22 vai ter duas filas de rodízio para os
irmãos: a da Leitura, e a do Discurso com Explicando. Quem faz uma parte de
uma fila desce na fila inteira. O conceito que o cadastro precisa hoje —
"estas partes andam juntas" — é o mesmo que o rodízio vai precisar amanhã,
e por isso ganhou o nome de amanhã.

A alternativa seria uma coluna de texto com um rótulo, `fila =
'discurso'`. Ela troca um id por um **nome mágico**: uma string que o
código precisa conhecer e que nada no banco protege. A chave estrangeira
para a própria tabela tem as duas proteções que a string não teria: não
aponta para parte que não existe, e o `RESTRICT` impede apagar a parte que
representa a fila de outras. Uma tabela `fila` à parte também foi possível,
e seria uma entidade a mais para cadastrar, sem tela que a mostre — o
dono pensa em partes, e não em filas.

## As decisões, uma a uma

### Os irmãos entram na mesma tabela, com um grupo que nunca muda

```sql
ALTER TABLE pessoa
    ADD COLUMN grupo text NOT NULL DEFAULT 'irma'
        CONSTRAINT pessoa_grupo_valido CHECK (grupo IN ('irma', 'irmao')),
    ADD CONSTRAINT pessoa_so_ajudante_e_de_irma
        CHECK (grupo = 'irma' OR NOT so_ajudante)
```

Esta é a decisão que a Parte 12 comprou barato. A tabela se chama `pessoa`,
e não `irma`, porque o dono já tinha dito que queria cadastrar irmãos um
dia. O mesmo capítulo registrou o outro lado da conta: nenhuma coluna de
tipo de pessoa entrou naquela hora, porque "coluna sem regra que a use é
futuro construído antes da hora". Agora a regra chegou — a irmã faz em
dupla, o irmão sozinho — e a coluna chegou com ela. O histórico, as
ausências e a página continuam apontando para `pessoa`, e nada precisou ser
renomeado.

O `DEFAULT 'irma'` é, como na Parte 19, **a verdade sobre o passado**: toda
pessoa cadastrada até aqui era irmã, e a coluna nova diz exatamente isso
sobre as linhas que existem.

O grupo nasce no cadastro, pela aba de onde veio: "Cadastrar irmão", na aba
Irmãos, manda `grupo: "irmao"`. E **nunca muda**. A edição nem aceita o
campo — ele só existe em `NovaPessoa`, e não em `AtualizacaoDaPessoa` —, e
a docstring diz o motivo: "Trocar de grupo arrastaria um histórico de
duplas para quem não faz dupla." Quem cadastrou alguém na aba errada
desativa e cadastra de novo. É um caso raro demais para pagar o desenho de
uma troca que teria de decidir o que fazer com cada par, cada fila e cada
ausência.

**Só ajudante é de irmã, e a regra mora em três lugares.** "Só ajudante"
quer dizer "não conduz, só acompanha" — e só existe onde há dupla. Para
irmão, a combinação não tem sentido, e ela é recusada três vezes: o
validador de `NovaPessoa` a barra com `so_ajudante_e_de_irma`; `criar` e
`atualizar`, em `pessoas.py`, levantam `SoAjudanteDeIrmao` (a edição não
traz o grupo no corpo, e é o banco quem o diz); e o `CHECK` do banco a
recusa por último. No front, a caixa nem aparece para irmão. É a defesa em
profundidade da Parte 4: cada camada cobre o caminho que a outra não vê, e
a do banco cobre até o `INSERT` digitado à mão no `psql`, como o
experimento 2 mostra.

### Leitura e Discurso entram pela migração, e não pela tela

Com uma tela de cadastro de partes pronta, por que a migração cria duas
partes? A resposta está na docstring dela: "o sistema precisa
reconhecê-las — a Leitura por ser a primeira, o Discurso pela fila que
divide com Explicando." Uma parte que o código precisa reconhecer é parte
do esquema, como as quatro do piloto. Se o dono a criasse pela tela, não
haveria como ligar Explicando ao Discurso — a ligação não é exposta na
página, e foi pensada para não ser.

A migração, por isso, faz uma suposição sobre o banco que encontra: que
ele tem as quatro partes do piloto e nenhuma chamada "Leitura da Bíblia" ou
"Discurso". E a decisão mais importante dela é **não confiar nessa
suposição em silêncio**. As duas proteções que ela ganhou estão na segunda
armadilha, porque foram escritas depois de pensar no que aconteceria sem
elas.

### A Leitura é reconhecida pelo registro, e não pelo nome

O dono decidiu que a Leitura da Bíblia é **a primeira parte da semana, a
única com lugar fixo**. A ordem das outras varia de semana para semana e
vem do Hourglass; por isso a ordem não se edita no Mii, e só serve para
listar.

Para a Parte 21 pôr a Leitura sempre em primeiro, o sistema precisa saber
qual parte ela é. Procurá-la pelo nome seria frágil: o dono pode
renomeá-la, como qualquer parte, para acompanhar o Hourglass. Então ela é
marcada:

```sql
ADD COLUMN primeira boolean NOT NULL DEFAULT false,
...
CREATE UNIQUE INDEX tipo_de_parte_uma_primeira
    ON tipo_de_parte (primeira) WHERE primeira
```

O índice é **único e parcial**, e as duas palavras trabalham juntas. Um
índice único comum em `primeira` permitiria só uma linha com `true` e só
uma com `false` — inútil com seis partes. O `WHERE primeira` faz o índice
conter **apenas** as linhas marcadas, e a unicidade vale só entre elas:
duas partes com `primeira = true` são recusadas; quantas `false` se queira,
não. É o jeito do PostgreSQL de dizer "no máximo uma", sem gatilho nem
conferência no código.

A lista ordena por `ORDER BY primeira DESC, ordem, id`, e o comentário em
`partes.py` explica a hierarquia: "é a coluna que diz 'esta é a primeira',
e a ordem só desempata as outras." Parte nova vai para o fim, com
`COALESCE(max(ordem), 0) + 1`.

O que o índice **não** garante, a revisão do backend apontou: ele impede
duas primeiras, mas não impede nenhuma ativa. Pela primeira versão da spec,
a Leitura se editava como qualquer parte, e desativá-la deixaria a semana
sem primeira. A pergunta foi ao dono, e a resposta não deixou dúvida: **"o
sistema sempre tem que ter Leitura da Bíblia."** A regra entrou nas três
camadas de sempre:

- no banco, um `CHECK (NOT primeira OR (ativo AND para_irmaos))`: a linha
  que é a primeira não pode estar desativada nem fechada aos irmãos;
- na API, `partes.atualizar` recusa com 409 `primeira_fixa` antes de
  gravar, para a tela receber um código, e não um erro de banco;
- na tela, a edição da Leitura não mostra o bloco Desativar nem a opção
  "Irmãs", e o grupo diz por quê: "É a primeira parte de toda semana, e é
  sempre de irmãos." A opção some, em vez de aparecer apagada, pela regra de
  sempre do Mii.

**Renomear continua podendo.** É exatamente o motivo de a Leitura ser
reconhecida pela coluna, e não pelo nome: se a apostila mudar o nome, o
dono muda aqui, e a regra continua valendo.

### O nome é único sem olhar maiúsculas, e a resposta sabe dizer "desativada"

A tabela já tinha `UNIQUE (nome)`. Ele distingue "Discurso" de "discurso",
e para quem lê o seletor de Registrar semana são a mesma parte cadastrada
duas vezes. A migração acrescentou um índice de expressão:

```sql
CREATE UNIQUE INDEX tipo_de_parte_nome_sem_caixa
    ON tipo_de_parte (lower(btrim(nome)))
```

Um índice de expressão guarda o **resultado** da expressão, e não a
coluna; a unicidade vale sobre o resultado. "  DISCURSO " vira "discurso",
encontra o que já existe, e é recusado. O experimento 2 mostra.

Se o índice já recusa, por que `partes.py` confere antes, com uma consulta
própria? Porque o erro do índice não sabe uma coisa que a tela precisa
dizer:

```python
def _conferir_nome(cursor: psycopg.Cursor[Any], nome: str, exceto: int | None) -> None:
    """Recusa um nome que outra parte já usa, sem diferença de maiúsculas.

    O índice único do banco recusaria do mesmo jeito, mas com um erro que
    não diz se a outra está desativada -- e é isso que a tela precisa para
    dizer "reative-a" em vez de "escolha outro nome".
    """
```

Quem tenta cadastrar "Discurso" com um Discurso desativado guardado não
quer outro nome: quer o Discurso de volta, com o histórico dele. Por isso
há duas respostas, `409 nome_repetido` e `409 nome_repetido_desativada`, e
a tela diz "Já existe uma parte desativada com este nome. Para usá-la de
novo, reative-a em Mostrar desativadas."

E o índice continua lá, porque a conferência no código tem uma janela:
duas gravações ao mesmo tempo podem passar as duas por ela antes de
qualquer uma gravar. Nesse caso, quem recusa é o banco, e o gerenciador
`_nome_unico` traduz o `UniqueViolation` para o mesmo `NomeRepetido`. **A
conferência no código dá a mensagem; o índice dá a garantia.** Sem a
primeira, a tela teria uma resposta pobre; sem o segundo, uma corrida rara
gravaria duas partes iguais.

Para a tela ler o código do 409, o cliente da API mudou: até aqui,
`falhaDe` olhava só o status, e não precisava esperar nada. Agora ela lê o
corpo da resposta, que chega como promessa, e por isso virou `async` — e o
`pedir` passou a fazer `throw await falhaDe(resposta)`. O `await` é a
parte que não pode faltar. Sem ele, o código lançaria a **promessa** no
lugar do erro, e o `instanceof FalhaNaApi` de cada tela daria falso: toda
falha da API viraria "Algo deu errado", sem que nada quebrasse. O
compilador do TypeScript não avisa, porque `throw` aceita qualquer valor.

### A fila dos irmãos: uma caixa por fila, e a regra garantida pela forma

Aqui está a decisão mais bonita da parte. O dono pediu que "quem faz
Discurso faz Explicando" fosse regra, e regra **que o sistema garante**.
Há três jeitos de garantir uma regra numa tela:

| Jeito | Como seria | O custo |
| --- | --- | --- |
| Validar ao salvar | duas caixas; salvar com uma só dá erro | o dono descobre o erro depois de errar |
| Avisar e marcar a outra | marcar Discurso marca Explicando sozinho, com um aviso | caixas que se mexem sozinhas, e desmarcar uma desmarca a outra |
| A forma do controle | **uma caixa** chamada "Explicando suas crenças e Discurso" | nenhum: o erro não pode ser cometido |

O formulário do irmão usa o terceiro. A função `filasDosIrmaos`, em
`grupos.ts`, agrupa as partes abertas aos irmãos por fila, e cada fila vira
uma caixa, rotulada com os nomes juntos por `juntarNomes`. Marcá-la manda
as duas partes; desmarcá-la tira as duas. Abaixo dela, uma linha de apoio:
"As duas andam juntas: quem faz uma faz a outra." É a tomada de três pinos
da seção dos conceitos: **o formato não deixa** cadastrar um irmão com
Discurso e sem Explicando, e não há aviso nem validação a escrever.

O backend recusa por baixo, para o pedido que não passa pela tela:

```python
if grupo == "irmao":
    filas = {abertas[t] for t in pedidas}
    if {t for t, fila in abertas.items() if fila in filas} != pedidas:
        raise FilaIncompleta("as partes de uma fila andam juntas")
```

A conta é: das filas tocadas pelo pedido, quais partes abertas elas têm?
Se o conjunto não é exatamente o pedido, alguma fila veio pela metade — e
a rota responde `422 fila_incompleta`. A tela nunca vê essa resposta, e é
para isso que ela existe: a regra não depende de a tela estar certa.

E a leitura fecha o círculo, com a volta a mais de `_valendo` para irmão:
uma marca numa parte da fila **traz as outras partes ativas da mesma
fila**. O caso que isso resolve é sutil. Suponha que Explicando esteja
fechada aos irmãos quando o Irmão Sigma é cadastrado: a caixa dele é só
"Discurso", e ele ganha uma marca só. Depois o dono reabre Explicando aos
irmãos. Pela regra, Sigma faz Explicando — e, pela leitura por fila, ele
passa a fazer, sem que ninguém abra o cadastro dele. O experimento 3 mostra
isso acontecendo na função pura.

### Salvar uma pessoa só apaga as marcas que o formulário mostra

A decisão de guardar as marcas cobra um cuidado num lugar que não parece
ter relação com ela. Até a Parte 19, salvar o formulário de uma pessoa
**substituía** as marcas dela: apagava todas e gravava as da tela. Com as
marcas guardadas, isso vira uma armadilha.

O cenário: o dono tira as irmãs de Explicando, contando que as marcas
ficam. Dias depois, abre o cadastro da Irmã Alfa para corrigir um acento
no nome. O formulário mostra só as partes que valem agora — Explicando
não está ali, porque não é de irmãs. Ele salva. O código antigo apagaria
**todas** as marcas da Irmã Alfa e gravaria as que a tela mandou, e a de
Explicando, adormecida, sumiria. Sem erro e sem aviso: a promessa feita na
tela da parte seria quebrada na tela da pessoa, por uma edição de nome.

A correção está numa cláusula do `DELETE`:

```python
visiveis = _conferir_tipos(cursor, partes, grupo)
cursor.execute(
    "DELETE FROM pessoa_pode_fazer"
    " WHERE pessoa_id = %s AND tipo_de_parte_id = ANY(%s)",
    (pessoa_id, visiveis),
)
```

`_conferir_tipos` devolve as partes que o formulário daquela pessoa mostra
— as ativas do grupo dela —, e só essas são substituídas. As outras ficam
como estavam. O teste `test_editar_o_irmao_nao_apaga_a_marca_da_parte_fechada`
grava o cenário, e a mutação P2, "editar apaga as marcas guardadas", é
pega por ele.

**Uma promessa feita numa tela precisa ser conferida em todas as telas que
gravam o mesmo dado.** É parente da lição da Parte 19 — "toda exceção a
uma proteção precisa ser conferida contra quem dependia dela" —, vista do
outro lado: lá, uma exceção desligou uma garantia; aqui, uma garantia nova
precisou ser defendida num código que a antecedia.

### As travas: `FOR SHARE` ao conferir, `FOR UPDATE` ao editar

Há um comentário na Parte 12 que esperou oito partes para ser cumprido. A
docstring antiga de `_conferir_tipos` dizia:

```
Há uma janela teórica: alguém desativar o tipo entre esta conferência
e o INSERT. Hoje não existe rota que desative tipo, então ela não se
abre. Quando existir, `SELECT ... FOR SHARE` aqui a fecha.
```

Agora a rota existe. A conferência passou a ler as partes com `FOR SHARE`,
e a docstring nova diz o que isso fecha: "trava as partes lidas até o fim
da transação, e fecha a janela de alguém desativar ou mudar uma delas entre
esta conferência e a gravação."

As duas travas do PostgreSQL que aparecem aqui se confundem com facilidade:

| | `FOR SHARE` | `FOR UPDATE` |
| --- | --- | --- |
| O que diz | "vou ler isto e contar que não muda" | "vou mudar isto" |
| Outra transação com `FOR SHARE` | entra junto | espera |
| Outra transação com `UPDATE` ou `FOR UPDATE` | espera | espera |
| Onde está no Mii | as partes, ao salvar uma pessoa | a pessoa, ao editá-la; a parte, ao editá-la |

`FOR SHARE` é a trava de quem lê: duas pessoas salvas ao mesmo tempo podem
conferir as mesmas partes juntas, mas ninguém edita uma parte enquanto
alguma delas não terminou. A consulta lê **todas** as partes, e não só as
pedidas, porque a regra da fila precisa ver as que **não** foram pedidas
para saber se uma fila veio pela metade.

`FOR UPDATE` aparece em dois lugares. Na pessoa, ao editá-la: o grupo é
lido para conferir as partes, e a linha fica travada até o fim. Na parte,
ao editá-la: o comentário de `atualizar` diz que "o FOR UPDATE trava a
linha antes da conferência do nome, e ela vem antes, para que um id
inexistente seja o erro respondido". A edição de uma parte espera quem está
no meio de salvar uma pessoa com ela, e vice-versa.

### Uma tela, dois grupos: os textos juntos num arquivo só

Lista, formulário e página da irmã viraram também do irmão, com um
parâmetro `grupo`. É a mesma decisão da Parte 16 — "duas telas parecidas
divergem devagar" —, e ela tem um custo que é fácil de não ver: o
português tem gênero, e uma tela reaproveitada com uma troca de rótulo só
diria "8 ativas" na lista de irmãos, ou "Irmão Sigma cadastrada.".

Por isso os textos que mudam moram juntos, em `front/src/grupos.ts`, num
objeto por grupo:

```ts
ativas: (n) => `${n} ${n === 1 ? "ativo" : "ativos"}`,
...
cadastrada: (nome) => `${nome} cadastrado.`,
```

Cada tela pede `TEXTOS[grupo]` e não escreve frase que dependa de gênero.
Quem acrescentar uma frase nova a uma das telas encontra, no mesmo arquivo,
as duas versões de todas as outras, e o lugar onde a nova precisa entrar. A
concordância deixa de depender de alguém lembrar, em cada tela, que existe
um segundo grupo.

O que **não** muda de texto muda de forma. O formulário do irmão não tem
"Só ajudante", e a legenda perde "como principal". A página dele tem "Partes
que pode fazer", com uma linha por fila, e as ausências — e nada de dupla:
nem ajudantes, nem pares. E quem abre `/irmas/5` sendo o 5 um irmão vai
para `/irmaos/5`: a página já seria a certa, porque o grupo vem da pessoa e
não do endereço, mas o menu acenderia a aba errada.

### A navegação: Irmãos na barra, partes no Início

O dono decidiu duas coisas sobre onde as telas moram. **Irmãs e Irmãos são
dois itens da barra**, lado a lado — e os ícones contam o que os separa no
Mii: duas pessoas para a irmã, que faz em dupla; uma para o irmão, que faz
sozinho. E o **Cadastro de partes mora numa linha do Início**, e não na
barra. A justificativa está no comentário do Início: "é configuração de
duas vezes por ano, e um quinto item não caberia a 320px."

Uma tela sem item na barra cria um problema pequeno para o menu: em
`/partes`, nenhum item casaria com o endereço, e nada ficaria aceso. A
regra da Parte 11 é que a subtela pertence à seção de onde veio; o
Cadastro de partes vem do Início. Como o Início usa `end` para não casar
com tudo, o `Menu` o acende à mão em `/partes`, com o mesmo `aria-current="page"`
de que o CSS e o leitor de tela dependem.

### O "para quem" da parte diz o que vai acontecer, antes de acontecer

Tirar as irmãs de uma parte em uso não pede confirmação — as marcas
ficam, e voltar atrás é um toque. Mas não é um gesto neutro: catorze irmãs
deixam de poder fazer a parte. A spec decidiu que a tela diz isso **antes
de salvar**, e a rota `GET /api/tipos-de-parte/{id}` devolve, com a parte,
quantas pessoas ativas de cada grupo estão marcadas para ela:

```
Hoje, 14 irmãs estão marcadas para esta parte. Sem as irmãs, elas deixam de poder fazê-la. As marcas ficam guardadas e voltam se as irmãs forem incluídas de novo. As semanas já registradas não mudam.
```

A função `efeitoDaTroca` monta essa frase respondendo quatro perguntas,
uma frase cada: quem é afetado e quantos, o que acontece com eles, se dá
para desfazer, e o histórico. Para os irmãos, a contagem é **pela fila**:
tirar os irmãos de Explicando afeta quem faz Discurso, e a frase diz que
eles "continuam fazendo Discurso", e que a caixa do cadastro deles passa a
ser só "Discurso". O caso mais interessante é o contrário — devolver os
irmãos a Explicando —, porque **acrescentar** um grupo normalmente não diz
nada, e aqui marca gente sem que ninguém toque no cadastro dela. É o único
acréscimo que ganha frase.

A frase mora numa região viva (`role="status"`), que existe sempre, vazia
até ser preciso. Quem anda pelos rádios com as setas está com o foco no
grupo e não leria um texto que aparece abaixo dele; a região o anuncia sem
tirar o foco. O "existe sempre" tem uma consequência no CSS que virou a
terceira armadilha.

### Os irmãos não vazam para o que ainda não os conhece

Registrar semana, a fila, os pares e a sugestão são de duplas, e
continuam sendo até as Partes 21 e 22. A spec chamou isto de "essencial, e
fácil de errar", e o comentário em `rodizio.carregar` diz o porquê:

```python
# Só irmãs: a fila, os pares e a sugestão são de duplas. Sem este
# filtro, cada irmão cadastrado entraria na fila das irmãs como quem
# "nunca fez" e iria para a frente dela. O rodízio dos irmãos é a
# Parte 22.
cadastro = [p for p in pessoas.listar() if p.grupo == "irma"]
```

É a falha que não daria erro nenhum: a fila continuaria ordenada, as
sugestões continuariam vindo, e os oito primeiros nomes seriam de irmãos.
O mesmo filtro está em Registrar semana, no front, para as pessoas e para
as partes — sem ele, cada irmão entraria no grupo "Fora do cadastro" de
toda parte, e as partes de irmão sozinho apareceriam com dois campos. E a
rota da sugestão recusa parte que não é de irmãs. Foi justamente esta
última que a mutação P12 mostrou sem teste, na sétima armadilha.

Um vazamento menor ficou do lado das ausências. A lista de irmãs tirava o
"Ausente até" da fila, e a fila é só das irmãs: a lista de irmãos não
teria de onde tirá-lo. Nasceu a rota `GET /api/ausentes?em=`, com a data
vinda da tela pelo mesmo motivo da Parte 18 — o container roda em UTC —, e
a lista de irmãs passou a usar a mesma, para as duas não terem fontes
diferentes para a mesma marca.

E o texto das ausências do irmão **não promete** o que ainda não é
verdade. Para a irmã, a seção diz "Nesses dias, o Mii não a sugere". Para
o irmão, a frase sai, porque não há sugestão para irmãos até a Parte 22. O
comentário em `SecaoDeAusencias` diz o custo de mantê-la: "Prometer um
efeito que não acontece ensinaria a desconfiar das outras frases."

## Os experimentos

Os testes de rota criam as próprias pessoas e partes, com nomes de teste,
e apagam só o que criaram. Os experimentos 2 e 3 olharam o banco de dev e
o código; o 2 só escreveu dentro de transações desfeitas com `ROLLBACK`.

### 1. A regra e as rotas, pelo nome dos testes

A suíte nova do backend, rodada para este capítulo:

```
$ docker compose exec -T api pytest -v -p no:cacheprovider tests/test_partes.py
============================= test session starts ==============================
platform linux -- Python 3.13.15, pytest-9.1.1, pluggy-1.6.0 -- /usr/local/bin/python3.13
rootdir: /app
configfile: pyproject.toml
plugins: cov-7.1.0, anyio-4.15.1
collecting ... collected 18 items

tests/test_partes.py::test_a_leitura_vem_primeiro_e_explicando_anda_com_discurso PASSED [  5%]
tests/test_partes.py::test_parte_nova_vai_para_o_fim_com_fila_propria PASSED [ 11%]
tests/test_partes.py::test_desativada_sai_da_lista_e_aparece_com_todas PASSED [ 16%]
tests/test_partes.py::test_nome_repetido_e_recusado_sem_olhar_maiusculas PASSED [ 22%]
tests/test_partes.py::test_renomear_a_propria_parte_nao_e_repetir PASSED [ 27%]
tests/test_partes.py::test_parte_para_ninguem_e_recusada PASSED          [ 33%]
tests/test_partes.py::test_quem_so_consulta_le_as_partes_mas_nao_grava PASSED [ 38%]
tests/test_partes.py::test_parte_que_nao_existe_e_404 PASSED             [ 44%]
tests/test_partes.py::test_tirar_as_irmas_guarda_a_marca_e_voltar_a_devolve PASSED [ 50%]
tests/test_partes.py::test_as_marcadas_contam_quem_perde_a_parte PASSED  [ 55%]
tests/test_partes.py::test_o_irmao_nasce_irmao_e_so_com_partes_de_irmaos PASSED [ 61%]
tests/test_partes.py::test_o_irmao_nao_e_so_ajudante PASSED              [ 66%]
tests/test_partes.py::test_discurso_sem_explicando_e_recusado PASSED     [ 72%]
tests/test_partes.py::test_a_fila_dos_irmaos_volta_inteira_quando_a_parte_reabre PASSED [ 77%]
tests/test_partes.py::test_editar_o_irmao_nao_apaga_a_marca_da_parte_fechada PASSED [ 83%]
tests/test_partes.py::test_os_irmaos_ficam_fora_da_fila_das_irmas PASSED [ 88%]
tests/test_partes.py::test_ausentes_na_data_inclui_os_irmaos PASSED      [ 94%]
tests/test_partes.py::test_a_sugestao_recusa_parte_de_irmao PASSED       [100%]

============================== 18 passed in 3.28s ==============================
```

Lidos em ordem, os nomes contam o capítulo. `renomear_a_propria_parte_nao_e_repetir`
é o `id IS DISTINCT FROM %s` de `_conferir_nome`: sem ele, salvar uma parte
sem mudar o nome seria recusado por conflitar consigo mesma — é o que a
mutação P7, "a própria parte é repetida", faz, e ela derruba sete testes. `tirar_as_irmas_guarda_a_marca_e_voltar_a_devolve`
e `editar_o_irmao_nao_apaga_a_marca_da_parte_fechada` são as duas metades
da promessa de guardar as marcas: a parte que muda, e a pessoa que é
editada depois. O último é o que a sétima armadilha trouxe.

### 2. O banco recusa o que a tela não deixa fazer

Do `psql`, no banco de dev, os índices e as restrições que a migração
criou:

```
$ docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'EOF'
SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'tipo_de_parte' ORDER BY indexname;
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid IN ('tipo_de_parte'::regclass, 'pessoa'::regclass) AND contype = 'c' ORDER BY conname;
...
EOF
          indexname           |                                                   indexdef                                                   
------------------------------+--------------------------------------------------------------------------------------------------------------
 tipo_de_parte_nome_key       | CREATE UNIQUE INDEX tipo_de_parte_nome_key ON public.tipo_de_parte USING btree (nome)
 tipo_de_parte_nome_sem_caixa | CREATE UNIQUE INDEX tipo_de_parte_nome_sem_caixa ON public.tipo_de_parte USING btree (lower(btrim(nome)))
 tipo_de_parte_pkey           | CREATE UNIQUE INDEX tipo_de_parte_pkey ON public.tipo_de_parte USING btree (id)
 tipo_de_parte_uma_primeira   | CREATE UNIQUE INDEX tipo_de_parte_uma_primeira ON public.tipo_de_parte USING btree (primeira) WHERE primeira
(4 rows)

           conname            |                    pg_get_constraintdef                    
------------------------------+------------------------------------------------------------
 pessoa_grupo_valido          | CHECK ((grupo = ANY (ARRAY['irma'::text, 'irmao'::text])))
 pessoa_nome_curto            | CHECK ((char_length(nome) <= 100))
 pessoa_nome_nao_vazio        | CHECK ((btrim(nome) <> ''::text))
 pessoa_so_ajudante_e_de_irma | CHECK (((grupo = 'irma'::text) OR (NOT so_ajudante)))
 tipo_de_parte_nome_curto     | CHECK ((char_length(nome) <= 100))
 tipo_de_parte_nome_nao_vazio | CHECK ((btrim(nome) <> ''::text))
 tipo_de_parte_para_alguem    | CHECK ((para_irmas OR para_irmaos))
(7 rows)
```

O `IN ('irma', 'irmao')` da migração aparece reescrito como `= ANY
(ARRAY[...])`: é a mesma condição, na forma em que o PostgreSQL a guarda.
E o `WHERE primeira` está lá, no fim da linha do índice parcial.

Depois, as quatro coisas que a tela não deixa fazer, cada uma dentro de
uma transação que termina em `ROLLBACK` — o banco de dev tem a carga real,
e nada aqui podia ficar gravado:

```
$ docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'EOF' 2>&1
BEGIN;
INSERT INTO tipo_de_parte (nome, ordem, para_irmas, para_irmaos) VALUES ('Parte Teste Ninguém', 99, false, false);
ROLLBACK;
BEGIN;
INSERT INTO tipo_de_parte (nome, ordem) VALUES ('  DISCURSO ', 99);
ROLLBACK;
BEGIN;
UPDATE tipo_de_parte SET primeira = true WHERE nome = 'Discurso';
ROLLBACK;
BEGIN;
INSERT INTO pessoa (nome, so_ajudante, grupo) VALUES ('Irmão Teste Delta', true, 'irmao');
ROLLBACK;
EOF
BEGIN
ERROR:  new row for relation "tipo_de_parte" violates check constraint "tipo_de_parte_para_alguem"
DETAIL:  Failing row contains (390, Parte Teste Ninguém, 99, t, f, f, null, f).
ROLLBACK
BEGIN
ERROR:  duplicate key value violates unique constraint "tipo_de_parte_nome_sem_caixa"
DETAIL:  Key (lower(btrim(nome)))=(discurso) already exists.
ROLLBACK
BEGIN
ERROR:  duplicate key value violates unique constraint "tipo_de_parte_uma_primeira"
DETAIL:  Key (primeira)=(t) already exists.
ROLLBACK
BEGIN
ERROR:  new row for relation "pessoa" violates check constraint "pessoa_so_ajudante_e_de_irma"
DETAIL:  Failing row contains (17126, Irmão Teste Delta, t, t, 2026-10-01 10:44:48.862345+00, irmao).
ROLLBACK
```

A parte para ninguém, o nome repetido com outra caixa e espaços, a segunda
primeira, o irmão só ajudante: os quatro recusados pelo banco, sem passar
pela API. O segundo erro mostra o índice de expressão por dentro — a chave
comparada é `(lower(btrim(nome)))=(discurso)`, e não o texto digitado.

Um detalhe da saída ensina sobre sequências: a linha recusada mostra o id
**390**. O `nextval` da coluna `id` rodou antes do `CHECK`, e o `ROLLBACK`
não o devolve — sequências do PostgreSQL não voltam atrás, de propósito,
para que duas transações nunca esperem uma pela outra só para pegar um
número. Ids com buracos são normais, e um sistema que conte com ids
consecutivos está errado.

### 3. A fila traz a parte que reabriu

A função `_valendo` é pura, e pode ser chamada sem banco, com partes
montadas em memória. O cenário da seção da fila dos irmãos: o Irmão Sigma
foi cadastrado só com o Discurso, enquanto Explicando estava fechada aos
irmãos.

```
$ docker compose exec -T api python - <<'EOF'
from app.partes import TipoDeParte
from app.pessoas import _valendo

def parte(id, nome, irmas, irmaos, fila=None, ativo=True):
    return TipoDeParte(id=id, nome=nome, ativo=ativo, para_irmas=irmas,
                       para_irmaos=irmaos, fila=fila or id, primeira=False)

nomes = {1: "Leitura", 4: "Explicando", 6: "Discurso"}
fechada = [parte(1, "Leitura", False, True), parte(4, "Explicando", True, False, fila=6), parte(6, "Discurso", False, True)]
aberta  = [parte(1, "Leitura", False, True), parte(4, "Explicando", True, True, fila=6),  parte(6, "Discurso", False, True)]

marcas = {6}  # o irmão foi cadastrado só com Discurso, com Explicando fechada aos irmãos
print("Explicando fechada aos irmãos:", [nomes[i] for i in _valendo(marcas, "irmao", fechada)])
print("Explicando reaberta          :", [nomes[i] for i in _valendo(marcas, "irmao", aberta)])
print("A mesma marca {4}, para irmã, com Explicando só de irmãos:",
      [nomes[i] for i in _valendo({4}, "irma", [parte(4, "Explicando", False, True, fila=6)])])
print("... e devolvida às irmãs:",
      [nomes[i] for i in _valendo({4}, "irma", [parte(4, "Explicando", True, True, fila=6)])])
EOF
Explicando fechada aos irmãos: ['Discurso']
Explicando reaberta          : ['Explicando', 'Discurso']
A mesma marca {4}, para irmã, com Explicando só de irmãos: []
... e devolvida às irmãs: ['Explicando']
```

As duas primeiras linhas são a fila: a **mesma** marca, `{6}`, vale uma
parte com Explicando fechada e duas com ela aberta, e nada foi gravado
entre uma e outra. As duas últimas são a marca adormecida de uma irmã: com
Explicando só de irmãos, ela não vale; com a parte devolvida às irmãs, ela
volta. Em nenhum dos quatro casos a resposta foi guardada — ela foi
calculada do fato e do estado da parte, como a fila das Partes 13 e 15.

### 4. A migração que se recusa a adivinhar

Rodado durante a implementação, no banco de dev, com um backup feito antes
pelo `scripts/backup.sh` (`mii_2026-10-01_003918.dump`, "Conferido: o
backup restaura, e tem as mesmas linhas que o banco."). A sequência foi:
`downgrade`, `INSERT` de uma parte chamada "Discurso", `upgrade`; depois
`DELETE` dessa parte e `upgrade` de novo:

```
INFO  [alembic.runtime.migration] Running upgrade 669e7ac7f0e0 -> b0efb20d5766, irmaos e cadastro de partes
psycopg.errors.RaiseException: ja existe uma parte chamada Leitura da Biblia ou Discurso; renomeie-a antes de migrar
DELETE 1
INFO  [alembic.runtime.migration] Running upgrade 669e7ac7f0e0 -> b0efb20d5766, irmaos e cadastro de partes
b0efb20d5766 (head)
```

A primeira tentativa para com uma frase que diz **o que fazer**. Como o DDL
do PostgreSQL é transacional, as colunas e os índices criados antes do
`RAISE` foram desfeitos junto, e o banco ficou na revisão anterior — o que
deixou a segunda tentativa rodar limpa. O estado das partes depois do
`upgrade` (nome, `para_irmas`, `para_irmaos`, se tem `fila_dos_irmaos`,
`primeira`):

```
 Leitura da Bíblia       | f          | t           | f        | t
 Iniciando conversas     | t          | f           | f        | f
 Cultivando o interesse  | t          | f           | f        | f
 Explicando suas crenças | t          | t           | t        | f
 Fazendo discípulos      | t          | f           | f        | f
 Discurso                | f          | t           | f        | f
```

A Leitura em primeiro, pela coluna; as quatro do piloto só de irmãs, como
eram; Explicando aberta aos dois e a única com `fila_dos_irmaos`; e o
Discurso no fim, sem fila gravada, porque a fila dele é ele mesmo.

### 5. A tela, pelos nomes dos testes

```
$ docker compose exec -T -e NO_COLOR=1 -e TZ=America/Sao_Paulo front npx vitest run --reporter=verbose src/telas/Partes.test.tsx | grep …
 ✓ src/telas/Partes.test.tsx > a navegação > tem Irmãs e Irmãos lado a lado, e o Cadastro de partes no Início 291ms
 ✓ src/telas/Partes.test.tsx > o Cadastro de partes > lista a Leitura primeiro, diz para quem e com quem anda junto 104ms
 ✓ src/telas/Partes.test.tsx > o Cadastro de partes > quem só consulta vê a lista, sem botão e sem links 48ms
 ✓ src/telas/Partes.test.tsx > o Cadastro de partes > cadastrar recusa sem nome e sem quem pode fazer, levando o foco ao que falta 175ms
 ✓ src/telas/Partes.test.tsx > o Cadastro de partes > cadastrar grava e diz o próximo passo 149ms
 ✓ src/telas/Partes.test.tsx > o Cadastro de partes > nome repetido é erro no campo, e a desativada pede para reativar 200ms
 ✓ src/telas/Partes.test.tsx > o Cadastro de partes > tirar as irmãs de uma parte em uso diz quantas perdem, e salva sem perguntar 74ms
 ✓ src/telas/Partes.test.tsx > o Cadastro de partes > sem outra parte de irmãs, avisa que nenhuma poderá ser principal 42ms
 ✓ src/telas/Partes.test.tsx > o Cadastro de partes > devolver os irmãos a Explicando diz quem passa a fazê-la, pela fila 47ms
 ✓ src/telas/Partes.test.tsx > o Cadastro de partes > acrescentar um grupo, sem fila em comum, não diz nada 44ms
 ✓ src/telas/Partes.test.tsx > os irmãos > a lista mostra só irmãos, com as partes pelo nome e a ausência 66ms
 ✓ src/telas/Partes.test.tsx > os irmãos > sem parte de irmãos, a lista avisa e o botão de cadastrar continua 47ms
 ✓ src/telas/Partes.test.tsx > os irmãos > o formulário tem uma caixa por fila, e marcar a dupla manda as duas partes 124ms
 ✓ src/telas/Partes.test.tsx > os irmãos > sem parte marcada, recusa sem falar em Só ajudante 74ms
 ✓ src/telas/Partes.test.tsx > os irmãos > o formulário da irmã não mostra as partes só de irmãos 42ms
 ✓ src/telas/Partes.test.tsx > os irmãos > a página do irmão tem uma linha por fila e as ausências, e nada de dupla 41ms
 ✓ src/telas/Partes.test.tsx > os irmãos > o irmão aberto pelo endereço de irmã vai para o dele, e o menu acompanha 56ms
 ✓ src/telas/Partes.test.tsx > os irmãos > Registrar semana não mostra irmãos nem as partes só deles 57ms
 Test Files  1 passed (1)
      Tests  18 passed (18)
```

"Acrescentar um grupo, sem fila em comum, não diz nada" é o teste do
silêncio, e vale tanto quanto os do aviso: a região viva só fala quando há
consequência, e um aviso para todo gesto ensinaria a não ler nenhum. E
"marcar a dupla manda as duas partes" é a regra da fila vista do lado da
tela: uma caixa, dois ids no corpo do pedido.

### 6. As mutações do backend

A rodada final, com o controle na primeira linha e o resumo do pytest ao
lado de cada veredito:

```
P0 CONTROLE: sem mutacao: ESCAPOU (0) | ============================= 252 passed in 24.81s =============================
P1 irmao sem a fila: PEGA (1) | ======================== 1 failed, 251 passed in 25.67s ========================
P2 editar apaga as marcas guardadas: PEGA (1) | ======================== 1 failed, 251 passed in 25.07s ========================
P3 aceita fila pela metade: PEGA (1) | ======================== 1 failed, 251 passed in 24.88s ========================
P4 ignora o grupo da parte: PEGA (3) | ======================== 3 failed, 249 passed in 25.84s ========================
P5 conta desativadas: PEGA (1) | ======================== 1 failed, 251 passed in 24.90s ========================
P6 nome com caixa: PEGA (1) | ======================== 1 failed, 251 passed in 24.83s ========================
P7 a propria parte e repetida: PEGA (7) | ======================== 7 failed, 245 passed in 26.94s ========================
P8 irmaos na fila das irmas: PEGA (1) | ======================== 1 failed, 251 passed in 24.72s ========================
P9 todas ignorado: PEGA (1) | ======================== 1 failed, 251 passed in 24.84s ========================
P10 parte nova no comeco: PEGA (3) | ======================== 3 failed, 249 passed in 27.49s ========================
P11 irmao so ajudante passa: PEGA (1) | ======================== 1 failed, 251 passed in 35.70s ========================
P12 sugestao aceita parte de irmao: PEGA (1) | ======================== 1 failed, 251 passed in 30.25s ========================
```

P1 e P3 são as duas metades da fila: a leitura que não traz a parte
irmã, e a conferência que aceita o Discurso sozinho. P2 é o `DELETE` sem o
`AND tipo_de_parte_id = ANY(...)`, a marca adormecida apagada. P8 é o
filtro de `rodizio.carregar`. O caminho até esta rodada teve duas rodadas
antes dela, e as duas estão nas armadilhas: uma em que o próprio controle
falhou, e uma em que P6 e P12 escaparam.

### 7. As mutações do front

```
F0 CONTROLE: sem mutacao: ESCAPOU (0)
F1 inicio apagado em partes: PEGA (1)
F2 lista sem filtro de grupo: PEGA (1)
F3 cartao sem partes some: PEGA (1)
F4 formulario com todas as partes: PEGA (1)
F5 caixa marca so a primeira: PEGA (1)
F6 irmao gravado como irma: PEGA (1)
F7 so ajudante para irmao: PEGA (1)
F8 pagina do irmao como de irma: PEGA (2)
F9 semana com irmaos: PEGA (1)
F10 semana com partes de irmao: PEGA (1)
F11 sem aviso ao tirar irmas: PEGA (2)
F12 sem aviso da ultima de irmas: PEGA (1)
F13 sem aviso ao devolver irmaos: PEGA (1)
F14 repetida desativada vira comum: PEGA (1)
F15 lista sem anda junto: PEGA (1)
F16 ausencias de irmao prometem sugestao: PEGA (2)
F17 conflito sem detalhe: PEGA (1)
F18 proximo passo sempre de irma: PEGA (1)
F19 segunda linha do irmao vira papel: PEGA (1)
```

F5 é a caixa da fila que manda só a primeira parte — o defeito que o
backend recusaria com `fila_incompleta`, e que a tela não pode depender do
backend para pegar. F9 e F10 são os dois vazamentos de Registrar semana.
F16 é a frase que prometia o que não é verdade. F17 é o `falhaDe` que não
lê o `detail`, e com ele a desativada viraria "escolha outro nome".

A trava da Leitura, que entrou depois da resposta do dono, teve a própria
rodada, com controle nos dois lados:

```
P0 CONTROLE: sem mutacao: ESCAPOU (0) | ============================= 254 passed in 25.91s =============================
P13 leitura desativavel na api: PEGA (1) | ======================== 1 failed, 253 passed in 26.13s ========================
F0 CONTROLE: sem mutacao: ESCAPOU (0)
F20 leitura mostra desativar: PEGA (1)
F21 leitura mostra so irmas: PEGA (1)
```

A P13 tira a recusa da API. O teste a pega mesmo com o `CHECK` do banco no
lugar, porque espera o 409 com o código, e o banco sozinho daria um erro
sem código.

### 8. As suítes inteiras

Rodadas durante a implementação, no fim: o backend terminou em `254 passed
in 25.54s`, com o ruff em "All checks passed!" e o mypy em "Success: no
issues found in 39 source files". O front terminou em:

```
 Test Files  11 passed (11)
      Tests  178 passed (178)
```

Eram 235 e 159 no fim da Parte 19.

## Armadilhas desta parte

Esta parte teve revisão de backend, revisão de front e 34 mutações, com
três rodadas de controle no backend. As duas primeiras armadilhas são da
migração, e as duas seriam silenciosas.

**O downgrade reconhecia as partes novas pelo nome.** Achada pela revisão
do backend, como bloqueadora. A primeira versão do `downgrade` apagava a
Leitura e o Discurso procurando-os por nome — afinal, foram criados com
aqueles nomes. Mas, depois do `upgrade`, o dono pode **renomear** a
Leitura pela tela, porque ela é uma parte como qualquer outra. Com o nome
mudado, o `DELETE ... WHERE nome = 'Leitura da Bíblia'` não acharia nada,
a parte ficaria, e o resto do downgrade apagaria as colunas `para_irmas` e
`para_irmaos`. Sem as colunas, toda parte é de irmãs: a Leitura
renomeada apareceria, calada, no seletor das irmãs.

A correção trocou o nome pela propriedade que importa:

```python
op.execute("DELETE FROM tipo_de_parte WHERE NOT para_irmas")
```

Saem **todas** as partes que não são de irmãs — as que a migração criou,
renomeadas ou não, e qualquer parte só de irmãos que o dono tenha criado
depois, que teria o mesmo destino. As que são dos dois ficam e voltam a
ser só de irmãs, que é o que eram. E, se alguma dessas partes já tiver
semana registrada, a chave da designação é `RESTRICT`, e o downgrade
**falha** em vez de apagar histórico — a docstring diz isso, para quem for
rodá-lo em produção.

> **O nome só é identidade no instante em que você o escreve.** Na
> migração, o `INSERT` cria "Leitura da Bíblia", e o `UPDATE` encontra
> "Explicando suas crenças" pelo nome que a migração das pessoas lhe deu:
> são os únicos momentos em que o nome é garantidamente aquele. Depois que
> o dado vai para as mãos do usuário, quem quiser reencontrá-lo precisa de
> algo que o usuário não edita — um id, uma coluna como `primeira`, ou a
> propriedade que de fato define o grupo, como `NOT para_irmas`.

**Um `UPDATE` que não acha nada termina com sucesso.** O passo que liga
Explicando ao Discurso é um `UPDATE ... WHERE nome = 'Explicando suas
crenças'`. Se o nome no banco fosse outro — um acento diferente, uma
renomeação antiga —, ele afetaria zero linhas, e zero linhas não é erro
para o SQL. A migração terminaria "com sucesso", o Alembic marcaria a
revisão como aplicada, e a regra "quem faz Discurso faz Explicando", que
só existe por causa daquela linha, simplesmente não existiria. Ninguém
saberia até um irmão aparecer com Discurso e sem Explicando.

Por isso o `UPDATE` mora num bloco `DO`, e confere o próprio efeito:

```sql
DO $$
BEGIN
    UPDATE tipo_de_parte
       SET para_irmaos = true,
           fila_dos_irmaos = (
               SELECT id FROM tipo_de_parte WHERE nome = 'Discurso'
           )
     WHERE nome = 'Explicando suas crenças';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'a parte Explicando suas crencas nao foi encontrada';
    END IF;
END
$$
```

`FOUND` é a variável do PL/pgSQL que diz se o último comando afetou alguma
linha. A outra proteção, antes dos `INSERT`, é do mesmo tipo e foi a que o
experimento 4 provou: se já existe uma parte "Leitura da Bíblia" ou
"Discurso", o erro natural seria o do índice único, que diz "duplicate key"
e não diz o que fazer; o `RAISE` diz "renomeie-a antes de migrar".

> **Em migração, "não deu erro" não quer dizer "fez o que devia".** Um
> `UPDATE` ou `DELETE` com `WHERE` pode não achar nada e terminar verde.
> Toda linha de migração que **precisa** afetar alguma coisa para a regra
> existir merece conferir que afetou — e, como o DDL do PostgreSQL é
> transacional, parar ali desfaz a migração inteira, sem meio caminho.

**`display: none` numa região viva a faz calar.** Achada pela revisão do
front. A região do aviso de quem perde a parte existe sempre, vazia até a
troca de rádio. Para ela não ocupar espaço vazia, a primeira versão do CSS
tinha `.efeito:empty { display: none }`. Parece inofensivo, e quebra
exatamente o que a região existe para fazer. `display: none` tira o
elemento da **árvore de acessibilidade** — para o leitor de tela, ele não
existe. Quando o texto chega, o `:empty` deixa de valer, o elemento
reaparece, e o que o leitor vê é uma região **nova, já preenchida**. Os
leitores de tela anunciam **mudanças** numa região que já conheciam; uma
região que nasce com texto costuma não ser anunciada. Quem anda pelos
rádios com as setas trocaria "Irmãs" por "Irmãos" e não ouviria que catorze
irmãs deixam de poder fazer a parte.

A correção tirou a regra, e o comentário do CSS ficou para o próximo que
pensar nela: "Vazio, não tem altura -- e **não** leva `display: none`:
isso o tiraria da árvore de acessibilidade, e o texto que chegasse depois
seria uma região nova, já preenchida, que o leitor de tela costuma não
anunciar." Um parágrafo vazio com `margin: 0` já não ocupa espaço; o
`display: none` não comprava nada. **Uma região viva precisa existir antes
do que ela vai anunciar** — e "existir" é na árvore de acessibilidade, que
o CSS também controla.

**A lista de irmãs passou a pedir o que não usava, e um teste antigo
quebrou.** Na primeira versão, a lista pedia as partes sempre, porque a de
irmãos precisa delas para escrever a segunda linha de cada irmão. O teste
de troca de tela do `App.test` quebrou: o servidor falso dele não servia
`/api/tipos-de-parte`, porque a lista de irmãs nunca tinha pedido. O
conserto não foi ensinar o servidor falso a responder, e sim parar de
pedir: a lista de irmãs pede as partes só quando é a de irmãos. O teste
quebrado estava certo — ele mostrou um pedido de rede a mais em toda
abertura da lista de irmãs, que ninguém tinha decidido fazer.

**O controle falhou, e por isso as mutações daquela rodada não valiam.** A
primeira rodada de mutação do backend teve o P0, sem mutação nenhuma,
terminando em "1 failed, 220 passed, 30 errors". Uma execução anterior,
interrompida pelo dono, ainda estava rodando e cruzou com o controle: duas
suítes no mesmo banco, com a mesma conta de teste, uma apagando o que a
outra tinha acabado de criar. Rodado sozinho, o controle passou limpo, e a
rodada foi refeita.

O que vale guardar é o que teria acontecido sem o P0. As mutações daquela
rodada apareceriam quase todas como "PEGA" — com 30 erros espalhados, era
difícil algum teste **não** falhar —, e a conclusão seria "a suíte pega
tudo". **É para isso que o controle existe**: a Parte 16 o introduziu para
conferir que a régua está no zero, e aqui ele mostrou que a régua estava
torta por um motivo de fora do código. Um "PEGA" só significa algo se, sem
a mutação, a suíte passa.

**Duas mutações escaparam na rodada válida, por razões opostas.** Na rodada
com o controle limpo, P1 a P5 e P7 a P11 foram pegas, e duas não:

```
P6 nome com caixa: ESCAPOU (0) | 251 passed
P12 sugestao aceita parte de irmao: ESCAPOU (0) | 251 passed
```

A P6 trocava a comparação de `_conferir_nome` por uma que olha maiúsculas
— "Discurso" deixaria de conflitar com "discurso". Ela escapou porque o
teste existia, e outra camada respondia por ele: o índice
`lower(btrim(nome))` recusava do mesmo jeito, e a rota devolvia o mesmo
`409 nome_repetido`. O único caso em que as duas camadas dão respostas
diferentes é o da parte **desativada** com outra caixa: o código diria
`nome_repetido_desativada`; o índice, via `_nome_unico`, só `nome_repetido`.
O teste foi ajustado para esse caso. É a lição da Parte 15 — "quando duas
checagens barram o mesmo caso, o teste só prova que uma delas funciona" —,
com o banco no papel da segunda checagem.

A P12 fazia a rota da sugestão aceitar uma parte de irmão. Ela escapou pelo
motivo mais simples: **não havia teste**. O filtro estava escrito, comentado
e funcionando, e nada o vigiava. Ganhou `test_a_sugestao_recusa_parte_de_irmao`,
o último do experimento 1. Na rodada final, as duas aparecem pegas.

**As frases que o reaproveitamento quase errou.** A revisão do front pegou
quatro tropeços de português, todos do tipo que `grupos.ts` existe para
evitar, mas em frases que não moravam lá. O aviso de quem perde a parte
dizia "1 irmão… e continuam fazendo", no plural, e passou a concordar com o
número. Uma fila de três partes sairia "A e B e C", e passou a usar
`juntarNomes`, que diz "A, B e C". O aviso de sucesso do cadastro concordava
com a parte, "Discurso cadastrada", e o nome da parte vem do Hourglass, com
qualquer gênero: passou a ser "Parte cadastrada: Discurso.", que concorda
com "parte" sempre. E o endereço do outro grupo — `/irmas/5` sendo o 5 um
irmão — mostrava a página certa com a aba errada acesa, e passou a
redirecionar. Nenhuma era falha de lógica; todas seriam o dono lendo o Mii
e achando que ele foi feito às pressas.

### O `tail` que escondeu um downgrade falhado, e a Leitura desativada de verdade

A trava da Leitura entrou depois de a migração já estar aplicada no banco
de dev. Como a migração ainda não tinha ido para a `main`, o caminho era o
da Parte 18: backup, `downgrade`, `upgrade`. Os comandos foram encadeados
assim, com a saída cortada para caber na tela:

```
docker compose run --rm migracao alembic downgrade -1 2>&1 | tail -1 && \
docker compose run --rm migracao alembic upgrade head 2>&1 | tail -1
```

E a saída pareceu normal:

```
INFO  [alembic.runtime.migration] Will assume transactional DDL.
```

Não era. O `downgrade` da versão nova apaga o `CHECK` novo, e o banco, que
estava com a versão anterior desta mesma migração, não o tinha: o
`downgrade` falhou e foi desfeito inteiro. O `tail -1` mostrou só a última
linha, que era uma linha em branco do erro. E o `&&` não parou nada,
porque o código de saída de um *pipe* é o do último comando -- o do `tail`,
que deu certo. O `upgrade` rodou, achou o banco já no topo e não fez nada.
Os testes passaram, porque a API recusa sozinha.

O erro só apareceu na conferência seguinte, que foi pior do que precisava:
um `UPDATE` direto no banco, para ver o `CHECK` recusar.

```
$ psql ... -c "UPDATE tipo_de_parte SET ativo = false WHERE primeira"
UPDATE 1
```

Sem o `CHECK`, o banco aceitou, e a Leitura do banco de dev ficou
desativada. Foi reativada na hora, e o estado conferido igual ao de antes.
Depois, o `CHECK` foi criado à mão no banco de dev, para ele ficar igual à
versão nova, e o ciclo foi refeito com a saída inteira filtrada pelo que
importa:

```
INFO  [alembic.runtime.migration] Running downgrade b0efb20d5766 -> 669e7ac7f0e0, irmaos e cadastro de partes
INFO  [alembic.runtime.migration] Running upgrade 669e7ac7f0e0 -> b0efb20d5766, irmaos e cadastro de partes
ERROR:  new row for relation "tipo_de_parte" violates check constraint "tipo_de_parte_primeira_sempre_de_irmaos"
```

A última linha é a mesma conferência, agora recusada, como devia.

Duas lições, as duas de DevOps e não de Python. A primeira: **cortar a
saída de um comando que muda estado é apostar que ele deu certo.** O
`tail -1` existe para ler menos, e é justamente quando algo falha que a
linha importante não é a última. Num comando de migração, ou se lê a saída
inteira, ou se filtra pelo que prova o sucesso ("Running downgrade",
"Running upgrade"), ou se liga `set -o pipefail`, que faz o *pipe* devolver
a falha de qualquer comando dele. A segunda: **uma conferência que escreve
no banco de verdade precisa estar dentro de uma transação desfeita**
(`BEGIN; ... ; ROLLBACK;`). Se a regra estiver lá, nada muda; se não
estiver, também nada muda. Foi o que o experimento 2 deste capítulo fez, e
o que esta conferência devia ter feito.

## As bordas que ficaram, e por que ficaram

**Nomes com acento combinante.** A auditoria de segurança da parte deixou
registrado, como risco baixo, que "Leitura da Bíblia" pode ser escrita com o "í" pronto (um
caractere) ou com o "i" seguido do acento combinante (dois). Na tela, as
duas são idênticas; para o `lower(btrim(nome))`, são textos diferentes, e
passariam como duas partes. O mesmo vale para espaços repetidos no meio do
nome. A correção é normalizar para NFC e colapsar os espaços, nos nomes de
pessoa e de parte. O dono aprovou, e ela foi feita logo depois, num ajuste
separado: está no adendo no fim deste capítulo.

**`fila_dos_irmaos` não se protege contra cadeia.** Nada no banco impede
que a parte A aponte para B e B aponte para C; o `COALESCE` leria a fila de
A como B, e não como C. Hoje só a migração grava a coluna, e ela grava um
valor só, que aponta para uma parte sem fila. Se um dia o formulário da
parte ganhar o campo "anda junto com", a regra "a fila aponta para quem não
tem fila" precisa entrar junto.

**A barra com quatro itens a 320px.** Registrar semana é o rótulo mais
longo da barra, e com quatro itens ele ainda não foi conferido num aparelho
de verdade dessa largura.

**Um teste intermitente de Registrar semana.** Ele falhou uma vez em seis
rodadas da suíte inteira, e passou nas outras cinco e em três rodadas
seguidas sozinho. Não toca nada desta parte, e falha sob carga. A Parte 16
deixou escrito que teste intermitente é defeito intermitente; este fica
registrado, para ser investigado com a técnica de lá — segurar a resposta
em vez de esperar a sorte —, e não esquecido.

## Em resumo

- **Torne o estado errado impossível em vez de validá-lo.** Duas colunas
  com `CHECK` no banco, três rádios na tela, uma caixa por fila no
  formulário do irmão: a parte para ninguém e o Discurso sem Explicando
  não podem ser escritos.
- **O fato é a marca; "pode fazer" é derivado.** Guardar o que o dono
  marcou e calcular o que vale agora é o que deixa tirar um grupo de uma
  parte sem perder nada.
- **Uma promessa feita numa tela precisa ser defendida em todas que gravam
  o mesmo dado.** Salvar uma pessoa só apaga as marcas que o formulário
  mostra.
- **A fila é o id de uma parte**, com `COALESCE` para a própria: sem nome
  mágico, com chave estrangeira, e parte nova com fila própria de graça.
- **Reconheça pelo registro, e não pelo nome.** `primeira` com índice
  único parcial; o nome só é identidade no instante do `INSERT`.
- **A conferência no código dá a mensagem; o índice dá a garantia.**
- **`FOR SHARE` para quem lê e conta que não muda; `FOR UPDATE` para quem
  vai mudar.**
- **Em migração, "não deu erro" não é "fez o que devia"**: `IF NOT FOUND`
  e `RAISE EXCEPTION` com a frase que diz o que fazer.
- **Uma região viva precisa existir na árvore de acessibilidade antes do
  que vai anunciar**; `display: none` a cala.
- **Uma tela para dois grupos pede os textos juntos**, e o que ainda não
  conhece o grupo novo precisa de um filtro que diga por quê.

## Adendo: os nomes numa forma só

*(Ajuste `ajuste/normalizar-nomes`, 01/10/2026, logo depois do merge desta
parte.)*

**O problema** é a borda de cima: "igual na tela" e "igual em bytes" são
coisas diferentes. O "í" pode chegar pronto, como um caractere, ou como
"i" seguido do acento combinante, conforme o teclado ou a colagem; um
espaço não separável e dois espaços seguidos se parecem com um. O índice
`lower(btrim(nome))` compara bytes, e o aviso de nome repetido também.

**A regra** mora numa função só, `pessoas.normalizar_nome`:

```python
return " ".join(unicodedata.normalize("NFC", nome).split())
```

A NFC é a forma composta, a mais comum no que se digita, então normalizar
para ela muda o mínimo. O `split()` sem argumento separa em qualquer espaço
do Unicode, e não só no da barra de espaço. A função roda nos validadores
de nome das duas rotas, no lugar do `strip()`, e no importador do Notion.
**A ordem importa**: normalizar primeiro e conferir depois. Ao contrário,
um nome feito só de espaço não separável passaria por "não vazio" e viraria
vazio na gravação.

Uma consequência que ficou decidida, e fixada em teste: o que o Python
chama de espaço vira espaço, também no meio do nome -- tabulação, quebra de
linha e até `\x1f`, que é de controle. Antes, um desses no meio era
recusado; agora vira um nome limpo, sem o caractere. O que é invisível e
**não** é espaço continua recusado: o espaço de largura zero, a inversão
bidirecional, o BOM e o escape de terminal. O teste que fixa as duas metades
é `test_normalizar_nomes.py`, que roda sem banco.

**Os nomes já gravados** passam pela mesma regra numa migração
(`20261001_1200_normalizar_nomes`), que usa uma **cópia congelada** da
função, e não um import dela: uma migração precisa dar o mesmo resultado
para sempre, e a função do app pode mudar. Ela para com mensagem em dois
casos -- partes que colidem depois de normalizar, e nome que vira vazio --,
e grava só o que muda. No banco de dev, nada mudou:

```
INFO  [alembic.runtime.migration] Running upgrade b0efb20d5766 -> a8987cccc9f5, normalizar nomes
partes normalizadas: 0
pessoas normalizadas: 0
```

Para ver a recusa de colisão, uma "Leitura da Bíblia" com o acento
combinante foi gravada à mão no banco de dev, a migração refeita, e a
parte apagada em seguida. A primeira versão da mensagem usava `repr`, e
dizia `'Leitura da Bíblia' / 'Leitura da Bíblia'` -- dois nomes idênticos,
que é justamente o problema que ela descreve. Com `ascii`, a diferença
aparece:

```
RuntimeError: partes com o mesmo nome depois de normalizar; renomeie: 'Leitura da Bi\u0301blia' / 'Leitura da B\xedblia'
```

**Um defeito da Parte 20 apareceu aqui.** O importador dá a cada irmã
"todas as partes ativas", e desde a Parte 20 isso inclui a Leitura e o
Discurso, que são de irmãos. As marcas ficariam adormecidas, mas seriam
dado errado gravado. O teste antigo não pegava porque contava "todas as
ativas" -- confirmava o comportamento errado. Os dois passaram a dizer "as
ativas de irmãs".

**Duas armadilhas de teste.** A primeira: os caracteres invisíveis escritos
nos testes chegaram ao arquivo como os próprios caracteres, e não como
escapes -- e um teste cujo dado não se vê é um teste que ninguém consegue
revisar. Ficaram como `\u00a0`, `\u0303`. A segunda: duas mutações do
importador escaparam (conferir e gravar o nome cru), porque o teste usava um
nome feito só de espaço não separável, e o `strip()` do importador já o
esvaziava antes da regra nova. O que distingue a regra é um espaço **no
meio**: uma tabulação, que normalizada vira espaço e sem normalizar é
recusada. Com esse teste, a rodada final:

```
N0 CONTROLE: sem mutacao: ESCAPOU (0) | ============================= 269 passed in 25.86s =============================
N1 sem NFC: PEGA (3) | ======================== 3 failed, 266 passed in 26.57s ========================
N2 sem juntar espacos: PEGA (6) | ======================== 6 failed, 263 passed in 26.56s ========================
N3 parte so com strip: PEGA (1) | ======================== 1 failed, 268 passed in 25.98s ========================
N6 importador confere o nome cru: PEGA (1) | ======================== 1 failed, 268 passed in 25.97s ========================
N7 importador grava o nome cru: PEGA (1) | ======================== 1 failed, 268 passed in 25.77s ========================
N4 importador da partes de irmaos: PEGA (1) | ======================== 1 failed, 268 passed in 25.97s ========================
```

No front, o aviso de nome repetido (`mesmoNome`) passou a juntar os espaços
do meio; o `Intl.Collator` já tratava o acento combinante como igual. A
mutação que tira isso foi pega. Um segundo teste do front se mostrou
intermitente sob carga ("remove sem pedir confirmação", das ausências):
falhou uma vez e passou nas três rodadas seguintes. Com o de Registrar
semana, são dois, e ficam para um ajuste próprio.

---

Anterior: [Parte 19 — A substituição](19-a-substituicao.md)
