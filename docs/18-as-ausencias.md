# Parte 18 — As ausências

> O que esta parte entrega: a tabela `ausencia` — uma pessoa, um primeiro
> dia e um último dia, os dois inclusivos, **sem campo de motivo** —, com as
> rotas para listar, acrescentar e remover. No motor, `Rodizio(ausentes=)`:
> a sugestão não escolhe quem está ausente na data da reunião, a menos que
> o dono a tenha fixado. A fila ganha o parâmetro `em=` e o campo
> `ausente_ate`, e **não muda de ordem**. Na tela, a seção "Ausências" na
> página da irmã — inclusive para quem é só ajudante, que ganhou uma página
> mínima —, a marca "Ausente até…" na lista de Irmãs, no cabeçalho da
> página, na fila e nas opções de Registrar semana, e a etiqueta vermelha
> "Irmã Alfa está ausente nesta data" no cartão da parte. O "hoje" de todas
> essas marcas vem do aparelho de quem usa, e não do servidor.

## O problema que existia

No fim da Parte 16, o Mii sugeria duplas bem. Olhava a fila, respeitava o
par direcionado, alternava os papéis, ouvia a recusa. E não sabia de uma
coisa que qualquer pessoa da congregação sabe: **quem não vai estar lá.**

Uma irmã viaja por três semanas. Outra está de resguardo depois de uma
cirurgia. Outra tem um casamento na família numa quarta-feira. O dono sabe
disso — alguém contou, ele anotou em algum lugar, ou só lembra. O sistema,
não. E a consequência não é só que ele pode sugerir quem está fora: é que
ele vai **insistir** nisso. A irmã que viajou não faz parte enquanto está
fora, então a última parte dela fica cada vez mais antiga, e ela sobe na
fila. Na segunda semana da viagem, já é a primeira. Preencher a põe na
Parte 1; o dono toca em "Outra sugestão", e a sugestão seguinte a põe como
ajudante da Parte 2, porque ela continua no topo.

O conserto até esta parte era a memória do dono: olhar cada sugestão,
lembrar quem está fora, trocar à mão. É exatamente o tipo de trabalho que o
Mii existe para tirar dele — a mesma dor da planilha do Notion, só que
agora no tempo, e não nos pares. E a descoberta tardia é a pior de todas:
se a troca escapar, o dono só descobre quando manda a mensagem para a irmã,
ou na própria quarta-feira, quando a parte não acontece.

A pergunta desta parte parece simples — "ela está ausente nesta data?" —, e
o capítulo vai mostrar que cada palavra dela esconde uma decisão: o que é
"ausente" (e o que **não** se guarda sobre isso), o que é "nesta data"
(de qual reunião, ou de qual hoje, e hoje de quem), e o que o sistema faz
com a resposta (recusar, avisar, ou simplesmente não sugerir).

## Os conceitos

### Um intervalo fechado: os dois dias contam

Uma ausência é um **intervalo de datas**, e intervalos vêm em dois sabores
que as pessoas confundem o tempo todo.

A analogia é a reserva de hotel. Uma reserva "de 05/10 a 12/10" são sete
diárias: você dorme na noite do dia 5 e sai na manhã do dia 12. O dia 12
**não** conta — é o que se chama de intervalo **semiaberto**, fechado no
começo e aberto no fim. A ausência do Mii é o outro sabor: "de 05/10 a
12/10" quer dizer que no dia 12 ela **também** não vem. É um intervalo
**fechado**, com as duas pontas dentro.

| | Semiaberto `[início, fim)` | Fechado `[início, fim]` |
| --- | --- | --- |
| O último dia conta | não | sim |
| Um dia só | `início` e `fim` diferentes (05 a 06) | `início == fim` (05 a 05) |
| Dois intervalos "colados" | um termina no dia em que o outro começa | um termina no dia **anterior** ao que o outro começa |
| Onde aparece | reservas, `range()` do Python, fatias de lista | calendário humano, "de segunda a sexta" |

O Mii usa o fechado porque é assim que as pessoas falam de ausência:
"estou fora de 5 a 12" inclui o dia 12. Um sistema que interpretasse de
outro jeito sugeriria a irmã justamente no dia em que ela disse que não
vinha. E o fechado tem uma consequência para a tela: o rótulo do segundo
campo é **"Último dia"**, e não "Até". A spec do `ux-ui` explica o porquê —
"até 12/10" é ambíguo em português, há quem leia "até o dia 12, exclusive".
"Último dia" não deixa dúvida, e a frase de apoio fecha a questão: "Os dois
dias contam."

A consequência para o banco é o `CHECK (fim >= inicio)`, com o
**maior-ou-igual**: uma ausência de um dia só é `inicio == fim`, e é um caso
legítimo — a ausência de uma reunião.

### O período contínuo: o registro e a vida

O dono pode cadastrar várias ausências para a mesma irmã, e elas podem se
tocar ou se sobrepor. Isso acontece de verdade: ele marca uma viagem de
05/10 a 12/10, e depois fica sabendo que ela emenda com outra, de 13/10 a
20/10. São dois registros. Mas, na vida, é uma ausência só, de duas
semanas.

A marca "Ausente até…" precisa falar da vida, e não do registro. Se ela
dissesse "Ausente até 12/10", o dono contaria com a irmã para 14/10 — e ela
não estaria lá. É verdade no registro e mentira na vida.

A regra que resolve é a do **período contínuo**: duas ausências coladas
(uma termina num dia, a outra começa no seguinte) ou sobrepostas formam um
período só, e o "até" é o fim dele. **Um dia livre entre as duas quebra o
período**, porque nesse dia ela está disponível. O teste
`test_o_ate_e_o_fim_do_periodo_continuo` monta exatamente as duas
situações:

| | Ausências cadastradas | O "até" consultado no dia 05 |
| --- | --- | --- |
| Irmã X | 01 a 10 e 11 a 20 (coladas) | 20 |
| Irmã Y | 01 a 10 e 12 a 20 (o dia 11 livre) | 10 |

Repare que o sistema **não junta** os dois registros no banco. O docstring
da migração diz por quê: juntar seria o sistema reescrever o que o dono
cadastrou, e a pergunta que importa tem a mesma resposta com uma ou com
duas linhas. A junção acontece na **leitura**, como tudo o que é derivado no
Mii — a mesma ideia do histórico no lugar da matriz, da Parte 13.

### "Nesta data": de qual reunião, ou de qual hoje

A pergunta "está ausente?" não tem resposta sem uma data. E o Mii pergunta
em três lugares, com três datas diferentes:

| Onde | A data de referência | Por quê |
| --- | --- | --- |
| Sugestão (Preencher, Outra sugestão) | a da reunião no pedido | é nela que a parte acontece |
| Registrar semana: fila, opções, cartão | a da reunião no campo | idem; e sem data, nenhuma marca |
| Lista de Irmãs, cabeçalho da página, seção | **hoje** | são o diretório, e hoje é a única data que eles têm |

E "hoje" tem uma armadilha que merece nome próprio. O container da API
roda em **UTC**. São Paulo está três horas atrás. Às 21h de uma quarta em
São Paulo, no servidor já é quinta. Se o servidor decidisse o que é "hoje",
o dono que abre a lista à noite veria a marca de quem começa a viagem
**amanhã**, e deixaria de ver a de quem termina **hoje**.

A saída é que o servidor **não decide**. A data vai da tela, no parâmetro
`em=`, calculada no aparelho de quem está usando — que é quem sabe em que
dia está. E, quando a tela não manda data nenhuma, o servidor não inventa:
**sem `em`, ninguém está ausente.** O comentário da rota diz isso em uma
linha: "A tela sabe a data de quem está usando."

### Avisar e aceitar, ou recusar: escolha × dado impossível

O princípio de interface do `CLAUDE.md` é "o sistema propõe e sinaliza,
nunca bloqueia". Esta parte tem dois lugares em que o sistema poderia
recusar, e ele recusa em um e aceita no outro. A diferença é o coração da
parte.

| | Escolher uma irmã ausente | Um período que termina antes de começar |
| --- | --- | --- |
| O que é | uma **escolha** do dono | um **dado que não existe** |
| Pode ter bom motivo | sim: ela voltou antes, ou vai só naquele dia | não: nenhuma ausência cobre "de 12 a 05" |
| O que o sistema faz | avisa, em vermelho, e salva | recusa, com mensagem no campo |
| Viola "nunca bloqueia"? | seria, se recusasse | não: não tira decisão nenhuma do dono |

A spec do `ux-ui` diz isso com precisão: "'Nunca bloqueia' vale para
**escolhas**." Recusar um período invertido não tira nada do dono, porque
não há o que ele pudesse querer com ele. Recusar a irmã ausente tiraria:
ele pode saber de uma coisa que o sistema não sabe — ela antecipou a volta,
ou a ausência foi marcada com um dia a mais. O sistema diz o que custa, e a
decisão é dele.

## As decisões, uma a uma

### Ausência é de tal a tal dia, e o motivo não entra

As duas decisões são do dono, e a segunda é a que mais ensina.

A primeira — um primeiro e um último dia, sem hora, sem recorrência — é o
mínimo que responde a pergunta. Uma ausência "toda terceira quarta" ou
"das 19h às 20h" seria outro produto. As reuniões do Mii são dias, e as
ausências são dias.

A segunda é **não guardar o motivo**, e a razão está no docstring da
migração: "Uma ausência pode ser por saúde, e isso é dado sensível que o
sistema não precisa para decidir nada. **Dado que não se guarda não
vaza.**" Viagem, cirurgia, luto, gravidez de risco — o sistema dá a mesma
resposta para todas: não sugerir naqueles dias. Um campo de motivo não
mudaria nenhuma decisão do Mii, e transformaria a tabela num registro de
saúde de terceiros, com tudo o que isso traz: quem pode ler, por quanto
tempo guardar, o que acontece num backup que sai de casa (a Parte 10 já
mostrou que essa pergunta é difícil).

É a **minimização** da Parte 10 levada ao esquema: lá, as linhas de sessão
ficavam de fora do backup; aqui, a coluna nem nasce. E a tela ensina isso
sem sermão, na terceira frase de apoio do formulário: "Não é preciso dizer
o motivo." Ela responde, antes de ser perguntada, onde se escreveria — e diz
que não se escreve.

O mesmo cuidado chega ao log. A rota registra quem criou e quem apagou,
mas só com ids:

```python
# Só ids: o log não é lugar de dado pessoal, e o período de uma ausência
# já diz algo sobre a vida de alguém.
```

O custo do caminho alternativo é assimétrico. Acrescentar uma coluna de
motivo depois, se um dia for mesmo preciso, é uma migração simples numa
tabela pequena. Tirar a coluna depois de ela ter sido preenchida não
desfaz nada: o motivo continua nos backups antigos, que é justamente a
segunda pendência da auditoria, no fim do capítulo.

### A tabela: duas datas, um `CHECK`, `CASCADE` e um índice só

```sql
CREATE TABLE ausencia (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pessoa_id bigint NOT NULL
        REFERENCES pessoa (id) ON DELETE CASCADE,
    inicio date NOT NULL,
    fim date NOT NULL,
    criado_em timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ausencia_fim_depois_do_inicio CHECK (fim >= inicio)
)
```

Quatro escolhas, cada uma com a sua razão.

**`date`, e não `timestamptz`.** Uma ausência é de dias, e o Capítulo 13 já
mostrou o que acontece quando um dia vira instante: o fuso entra no meio, e
23/09 à meia-noite em São Paulo é 22/09 em algum outro lugar. Com `date`,
não há hora para converter.

**O `CHECK` repete o que a API já valida.** O modelo `NovaAusencia` recusa
`fim < inicio` com o erro `fim_antes_do_inicio`, e a tela recusa antes
ainda. O `CHECK` é a terceira camada, para o script distraído que grava
direto no banco — a defesa em profundidade da Parte 4. Aqui vale a
distinção que o Capítulo 16 fez: três checagens da **mesma** condição no
**mesmo** caminho seriam um guarda escrito três vezes. Estas estão em
caminhos diferentes — a tela, a API, e quem não passa por nenhuma das
duas.

**`CASCADE`, como em `pessoa_pode_fazer`.** A ausência é um atributo da
pessoa, e não faz sentido sobreviver a ela. O comentário da migração
acrescenta a ressalva honesta: pessoa não se apaga no Mii, se desativa; o
`CASCADE` só diz o que aconteceria. A alternativa, `RESTRICT`, impediria de
apagar uma pessoa com ausências cadastradas — protegeria um dado que não
tem valor nenhum sem a pessoa. É o contrário de `designacao`, onde o
`RESTRICT` protege o histórico, que tem.

**Um índice só, `(pessoa_id, inicio, fim)`.** Ele serve às duas leituras
que pedem as ausências de uma pessoa em ordem de início — a página da irmã
e a conta do período contínuo. A terceira pergunta, "quem está ausente
nesta data?", lê as ausências que **ainda não terminaram**, que numa
congregação são poucas; um índice só para ela custaria escrita em toda
inserção sem ganho medível. É o raciocínio de "não construir o que ainda
não é preciso", aplicado a um índice.

**Sobreposição aceita, sem junção.** Uma ausência nova que cobre parte de
outra é gravada como está. A tela avisa ("Já existe uma ausência de 05/10 a
12/10 que cobre parte destes dias. Dá para salvar assim mesmo."), porque
sobrepor quase sempre é sinal de que o dono não viu a que já existia — mas
não recusa, porque ausente é ausente.

### Apagar é permitido, e o endereço não mente sobre o que apaga

No Mii, pessoa não se apaga — se desativa —, e semana só se apaga pelo
único botão com confirmação do sistema. Ausência se apaga, sem
confirmação. O docstring de `rotas_ausencias.py` explica a diferença: a
ausência "não é histórico de nada, é um aviso sobre o futuro, e corrigir um
aviso errado é tirá-lo".

O `DELETE` tem um detalhe que é segurança pura:

```python
cursor.execute(
    "DELETE FROM ausencia WHERE id = %s AND pessoa_id = %s",
    (ausencia_id, pessoa_id),
)
```

A pessoa entra no `WHERE`, e não só o id da ausência. Sem ela, a rota
`DELETE /api/pessoas/7/ausencias/12` apagaria a ausência 12 **mesmo que ela
fosse da pessoa 3**. É o que se chama de **IDOR** (*insecure direct object
reference*): o sistema confia no id que veio na requisição sem conferir se
ele pertence ao contexto que o endereço declara. No Mii de hoje, com um
administrador só, o estrago seria pequeno; mas o `CLAUDE.md` diz que o
sistema vai ter vários usuários, e o dia em que houver papéis por grupo é o
dia em que "apagar pelo id" vira "apagar o que é de outro". O teste
`test_o_endereco_nao_apaga_a_ausencia_de_outra_pessoa` pede para apagar a
ausência de X pelo endereço de Y, e confere o `404` **e** que a ausência de
X continua lá. A mutação C7, "apaga de outra pessoa", é pega por ele.

As exigências das rotas são as do cadastro: ler com qualquer sessão,
gravar só como administrador e com CSRF, e `Cache-Control: no-store` em
tudo. `listar` devolve `None` quando a pessoa não existe, para a rota
distinguir "não há ausências" (`200` com lista vazia) de "não há essa
pessoa" (`404`) — a mutação C11 é essa distinção apagada.

### O período contínuo é contado em Python, e pela diferença

`ausentes_em` é a função que responde "quem está ausente nesta data, e até
quando". Ela pede ao banco só as ausências que ainda não terminaram
(`WHERE fim >= data`), em ordem de pessoa e de início, e faz a conta em
Python:

```python
for pessoa_id, linhas in groupby(cursor.fetchall(), key=lambda linha: linha[0]):
    ate: datetime.date | None = None
    for _, inicio, fim in linhas:
        if ate is None:
            # Em ordem de início: a primeira que ainda não terminou e já
            # começou cobre a data. Se ela começa depois, nenhuma cobre.
            if inicio > data:
                break
            ate = fim
        # A diferença, e não `ate + 1 dia`: somar um dia a 31/12/9999
        # estoura, e uma data digitada errada derrubaria a fila de todas.
        elif (inicio - ate).days <= 1:
            ate = max(ate, fim)
        else:
            break
```

Por que em Python, e não em SQL? O docstring responde: em SQL a regra
viraria uma consulta recursiva (ou uma de "ilhas e lacunas", com funções de
janela) para responder uma pergunta que, sobre meia dúzia de linhas, se lê
em dez linhas de laço. É o mesmo "núcleo puro e borda fina" da Parte 15, com
uma diferença: aqui a conta mora no módulo de acesso ao banco, e não no
motor, porque o motor recebe o resultado pronto — um dicionário de
`pessoa_id` para o último dia. É isso que deixa os testes da regra rodarem
sem banco nenhum: `Rodizio(CADASTRO, [], ausentes={A: FIM})`.

O `max(ate, fim)` é o que trata a sobreposição: uma ausência de 05 a 20 e
outra de 07 a 10 dão "até 20", e não "até 10". E o comentário sobre a
diferença é uma cicatriz, contada na primeira armadilha.

### A sugestão nunca escolhe quem está ausente — a menos que o dono a tenha escolhido

A mudança no motor é uma linha:

```python
# Quem está ausente fica de fora da escolha do sistema -- mas não da
# do dono: se ele a fixou, a escolha dele vale, e a tela avisa.
fora = (set(ocupadas) | self._ausentes.keys()) - fixas
```

As ausentes entram no mesmo conjunto das **ocupadas** — quem já está
noutra parte da noite —, e pela mesma razão: para o sistema, as duas são
"não disponível nesta reunião". E, como as ocupadas, elas saem do conjunto
quando são **fixas**: a tabela "a escolha do dono e a escolha do sistema"
do Capítulo 16 ganha uma linha, e ela diz que a ausência é regra dura para
quem o sistema escolhe e informação para quem o dono escolheu.

Duas decisões do dono estão nessa linha, e elas se completam. **A
sugestão nunca escolhe quem está ausente** — nem no beco sem saída, que na
Parte 15 podia repetir o par mais antigo. Ausência é mais firme que o par
repetido: o par repetido é uma dupla que já aconteceu; a ausente é uma
dupla que **não vai acontecer**. O teste
`test_na_semana_a_ausente_nao_sai_em_nenhuma_parte` mostra o que isso
significa quando falta gente: com quatro irmãs, uma ausente e duas partes, a
primeira parte leva duas, e a segunda fica **sem dupla** — "o sistema não a
inventa com quem está ausente". É o "nunca trava nem inventa" do
`CLAUDE.md`: a tela diz que não houve sugestão, e o dono resolve.

E **a escolha manual avisa e aceita**. Se o dono põe a irmã ausente como
principal, Preencher completa a ajudante em volta dela
(`test_a_ausente_escolhida_pelo_dono_vale`), o cartão mostra a etiqueta
vermelha, e Salvar grava. Nada no backend impede de gravar uma semana com
quem está ausente; o docstring de `ausencias.py` diz isso com todas as
letras: "a ausência é informação para a sugestão e para a tela, e não uma
trava".

Na rota, a data da reunião serve às duas perguntas de uma vez:

```python
# Quem está ausente na data da reunião não é sugerida.
atual = rodizio.carregar(pedido.data, ausentes_em=pedido.data)
```

O primeiro argumento é o `sem` da Parte 15 — a semana em edição sai da
conta. O segundo é novo. O espião do Capítulo 16, que conferia a chamada
porque as irmãs reais escondem o efeito na resposta, passou a conferir as
duas: `assert chamadas == [(reuniao, reuniao)]`. A mutação C10, "sugestão
sem ausências", é pega.

### A fila não muda de ordem

Uma tentação natural seria tirar a ausente da fila, ou mandá-la para o fim.
O dono decidiu que não, e o raciocínio é bonito porque mostra uma regra
**que não precisa ser escrita**.

A fila é ordenada pela última parte, com quem fez há mais tempo na frente.
Uma irmã que viaja por um mês não faz parte nesse mês. Quando ela volta,
a última parte dela está um mês mais antiga que a das outras — e ela está
no topo da fila, **naturalmente**, sem regra nenhuma de "compensar quem
voltou". Tirá-la da fila enquanto está fora não mudaria nada na volta; só
esconderia do dono onde ela está. E mandá-la para o fim seria pior: na
volta, ela estaria atrás de quem fez parte na semana passada, e o rodízio
estaria errado.

Então a fila mostra a ausente no lugar dela, com uma marca:

```python
# O último dia da ausência de quem está ausente na data `em`. A fila
# não muda de ordem por isso: quem volta de uma ausência já está no
# topo, porque não fez parte no período.
ausente_ate: datetime.date | None
```

O teste `test_a_ausencia_nao_mexe_na_fila_e_diz_ate_quando` confere as duas
metades: a ordem é a de sempre, e `ausente_ate` diz até quando. E, como a
sugestão tira a ausente do conjunto das livres, a primeira da fila pode não
ser a sugerida — e a etiqueta "Fora da ordem do rodízio" da Parte 15 diz
isso, sem código novo, porque a regra dela já compara com a fila.

A mesma lógica valeu para as opções de Registrar semana. A spec pesou
movê-la para um grupo "Ausentes nesta data" e recusou: a ordem das seleções
é a da fila, e seletor e fila discordando ensinariam o dono a desconfiar
dos dois. O fato vai **logo depois do nome** — "Irmã Alfa · ausente até
12/10 · 1º na fila · nunca fez" —, e a primeira coisa lida na opção diz que
aquela não serve nesta data.

### O "hoje" vem da tela

`GET /api/fila` ganhou o parâmetro `em`, e a tela o manda em dois sabores:

```ts
// Registrar semana: a data da reunião.
buscarFila(sem, sem)
// Lista de Irmãs: hoje, no aparelho.
buscarFila(null, hoje)
```

E "hoje" é calculado com cuidado:

```ts
/**
 * Hoje, no aparelho de quem está usando. Não `toISOString()`, que dá o dia
 * em UTC: às nove da noite em São Paulo ele já é amanhã.
 */
export function hojeLocal(agora: Date = new Date()): string {
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}
```

O jeito mais curto de escrever "hoje" em JavaScript é
`new Date().toISOString().slice(0, 10)`, e ele está em metade das respostas
de fórum sobre o assunto. Ele dá o dia **em UTC**. `getFullYear`,
`getMonth` e `getDate` dão o dia **no fuso do aparelho**. Durante três horas
por noite, os dois discordam, e o experimento 3 mostra a discordância.

O caminho alternativo — o servidor calcular hoje — teria dois defeitos. O
primeiro é o do fuso, que dava para remendar configurando o fuso do
container. O segundo não tem remendo: o servidor não sabe o fuso **de quem
está usando**. Hoje, o dono está em São Paulo; o `CLAUDE.md` diz que o
sistema vai ter mais usuários. A tela sabe; o servidor adivinharia.

E sem data, nenhuma marca. Em Registrar semana, a data começa vazia em toda
visita, e a fila aparece antes de o dono escolher a data. Sem `em`, ela não
marca ninguém — e, para o silêncio não parecer "ninguém está ausente", ganha
uma frase:

```ts
// A data começa vazia em toda visita. Sem esta frase, quem abre a fila
// antes da data concluiria que ninguém está ausente.
const SEM_DATA = " Com a data escolhida, a fila mostra também quem está ausente nela.";
```

É a lição da Parte 15 sobre o par repetido: **a falta de uma marca precisa
querer dizer "conferi, e está tudo bem"**. Quando a tela não conferiu, ela
diz.

### O cadastro mora na página da irmã, e quem é só ajudante ganha página

O dono decidiu que as ausências ficam **na página da irmã**, sem item novo
no menu. É o lugar certo pelo tipo de dado: a página já é onde moram os
fatos datados dela — a última parte, o histórico. O formulário de edição,
ao contrário, guarda **quem ela é** na escala — o nome, se faz principal,
que partes faz —, que muda raramente. A spec tem a analogia: pôr um fato
datado num formulário de atributos "é como anotar as férias de alguém na
ficha de cadastro dela".

Mas havia um impasse, e ele desfez uma decisão de três dias antes. Em
29/09, o dono tinha confirmado que **quem é só ajudante não tem página**: a
linha dela na lista abria direto a edição, porque a página era o histórico
"como principal", que não se aplica a ela. Uma ajudante também viaja. Onde
ficariam as ausências dela?

O `ux-ui` pesou três caminhos e recomendou o primeiro, que o dono aprovou:
dar a quem é só ajudante uma **página mínima** — o mesmo endereço, o mesmo
cabeçalho, o Editar, e só a seção de Ausências. O argumento decisivo é o
que a spec repete desde a navegação: **a mesma coisa tem de morar no mesmo
lugar.** A alternativa — as ausências na página para umas e na edição para
outras — daria ao mesmo dado dois endereços, conforme um detalhe do
cadastro. E o dado **mudaria de lugar** no dia em que alguém desmarcasse "Só
ajudante". Uma regra de onde as coisas ficam que depende de outra regra é
uma regra que ninguém decora.

Havia ainda dois motivos contra a edição, cada um suficiente. O formulário
de edição só grava em "Salvar alterações", e as ausências se gravam uma a
uma: com as duas coisas na mesma tela, "se eu tocar em Cancelar, a ausência
que acabei de pôr some?" não teria resposta que não surpreendesse alguém. E
a edição é só de quem monta a escala: as ausências da ajudante ficariam
invisíveis para quem só consulta.

O custo foi aceito às claras, e é por isso que a decisão foi ao dono: ela
**desfaz uma decisão confirmada**. O redirecionamento de `/irmas/:id` para
a edição saiu de `PaginaIrma.tsx`, a linha da lista passou a abrir a
página para todas, o "voltar" da edição passou a levar à página, e os
requisitos do piloto ganharam a nota "Mudança de 30/09/2026". A página
completa de ajudante, com o histórico dela como ajudante, foi recusada por
escopo — e a página mínima não a impede: se um dia o dono quiser, as seções
entram no mesmo endereço.

### A seção: gravar na hora, sem editar, e remover sem perguntar

A seção de ausências tem um desenho próprio, e cada escolha dele responde a
um jeito de errar.

**Cada ausência se grava sozinha, na hora.** A página não é formulário; não
há "salvar a página". O componente diz isso no docstring, e é por isso que a
seção não podia morar na edição.

**Não há editar.** Uma ausência são duas datas; trocá-la é remover e
acrescentar de novo. Um formulário de edição custaria mais tela e mais
estado do que economiza de toque.

**O formulário abre no lugar do botão**, e não numa janela. Um modal no
celular cobriria a lista, e a lista é exatamente o que o dono quer conferir
para não marcar duas vezes. E ele fica escondido atrás de "Acrescentar
ausência", porque dois campos de data vazios em cada uma das páginas
pareceriam uma pendência, e a ausência é exceção.

**Remover não pede confirmação.** É a régua de "Desativar": confirmação é
para o que não tem volta. A confirmação de sucesso diz as duas datas —
"Ausência de 05/10 a 12/10 removida." —, e quem removeu por engano tem na
tela tudo o que precisa para acrescentar de novo. O "tem certeza?" fica
guardado para "Apagar a semana", o único ponto realmente irreversível. E o
foco, depois de remover, vai ao **título** da seção, e não ao Remover da
linha seguinte:

```ts
// A linha que tinha o foco sumiu. O foco vai ao título, e não ao
// Remover seguinte: seria convidar o segundo toque a apagar outra.
focar("titulo");
```

É uma decisão de acessibilidade com cara de segurança. Quem navega pelo
teclado ou pelo leitor de tela, e toca duas vezes por hábito, apagaria a
ausência de baixo sem ter visto qual era.

**Um pedido por vez.** Enquanto uma ausência é salva ou removida, os outros
botões da seção ficam inertes. Sem isso, dois toques rápidos em Remover
apagariam duas: a lista sobe, e o segundo toque cai onde estava a linha de
baixo. O botão é o `BotaoOcupavel` da Parte 16, inerte com `aria-disabled`,
e não com `disabled`, pela razão que o Capítulo 16 contou: com `disabled`, o
botão com o foco o perderia, e o foco cairia no topo da página.

Esse botão, aliás, **mudou de casa** nesta parte. Ele morava dentro de
`RegistrarSemana.tsx`, que era o único lugar que o usava. Com o segundo
uso, virou `componentes/BotaoOcupavel.tsx`, com uma propriedade nova,
`className`, para o Remover poder ser um botão de texto. É a regra do
`CLAUDE.md` — "antes de escrever código novo, verifique se já existe função
que resolve" — no seu momento exato: extrair no primeiro uso seria
adivinhar a forma do segundo; copiar no segundo seria ter duas cópias de
uma lição de acessibilidade que custou uma armadilha para aprender.

**As passadas não somem: ficam recolhidas.** Um `<details>` fechado,
"Ausências passadas (N)". Fazê-las sumir seria mais simples, e a spec
recusou por um motivo do Mii: **o dono registra semanas passadas**. Ao
copiar do Hourglass uma semana de três semanas atrás, uma ausência daquele
período ainda produz aviso em Registrar semana, e um aviso cuja causa não
se encontra em lugar nenhum é o pior tipo de aviso. Se as passadas devem
ser **apagadas** depois de um tempo é outra pergunta — de produto, e não de
tela —, e é uma das duas pendências da auditoria.

**As datas ficam entre 2000 e 2100**, no seletor (`min` e `max`) e na API
(`Field(ge=..., le=...)`). Não é regra de negócio; o comentário da rota diz
o que é: "o que recusa um ano digitado errado (9999 no lugar de 2026) na
entrada, com mensagem, em vez de guardá-lo para sempre como uma ausência
sem fim." Esse limite nasceu de uma armadilha, e tem história.

### As marcas: neutra onde é fato, vermelha onde é risco

A ausência aparece em seis lugares, e o desenho de cada um segue uma régua
só: **a marca é neutra onde descreve a irmã, e vermelha onde descreve uma
dupla que talvez não aconteça.**

Na lista de Irmãs, no cabeçalho da página, na fila e nas opções das
seleções, é a **etiqueta neutra** — a mesma de "Desativada" e "Só ajudante".
Ausência não é regra afrouxada; é um fato sobre a irmã. Na lista e no
cabeçalho, a referência é hoje, e quando o último dia é o próprio hoje o
texto é "Ausente hoje", porque "ausente até hoje" soaria como "esteve
ausente até agora". Na lista, a spec decidiu mostrar **só** quem está ausente
hoje, e não as futuras: uma viagem daqui a três semanas importa em
Registrar semana, na data em que cai, e lá ela aparece; na lista, uma
segunda espécie de marca faria o dono comparar datas de cabeça, linha por
linha.

No cartão da parte, é outra coisa: a etiqueta **vermelha**, "Irmã Alfa está
ausente nesta data", **em primeiro**, antes até do par repetido. Vermelha
porque é a restrição que a sugestão nunca cruza, mais firme que o par
repetido — pintá-la de âmbar a igualaria a "fora da ordem do rodízio", que
acontece todo mês. Em primeiro porque é a que tem consequência na própria
quarta-feira. Com o nome, porque o cartão tem duas pessoas, e "está ausente
nesta data", sem sujeito, deixaria o dono conferindo as duas seleções. E em
**qualquer** dupla, sugerida ou não — o comentário de `ausenciaDaParte`
explica que a ausência é conferida pela tela, e a sugestão nunca a produz,
então a etiqueta só aparece numa escolha feita à mão, e aparece sempre.

A spec insiste num detalhe de texto que vale guardar: **a cor diz qual
regra cedeu, e não quem errou.** O texto descreve a irmã e a data, e não a
escolha. Não há "Você escolheu uma irmã ausente".

E, quando a fila falha, o cartão não cala:

```
Não foi possível conferir se as irmãs escolhidas estão ausentes nesta data.
```

Na lista de Irmãs, o equivalente é "Não foi possível conferir quem está
ausente hoje." É o **falhar fechado** da Parte 15 aplicado à marca: sem a
linha, uma fila que falhou e uma fila sem ausentes seriam a mesma tela, e o
dono concluiria a coisa perigosa.

## Os experimentos

Nenhum experimento desta parte consultou o banco. Os testes de rota criam
as próprias pessoas, com nomes como "Irmã Teste Ausência X", e só olham as
ausências delas; a demonstração do estouro e a do fuso rodam sem banco.

### 1. A regra e as rotas, pelo nome dos testes

A suíte das ausências, rodada para este capítulo:

```
$ docker compose exec -T api pytest -v -p no:cacheprovider tests/test_ausencias.py
============================= test session starts ==============================
platform linux -- Python 3.13.15, pytest-9.1.1, pluggy-1.6.0 -- /usr/local/bin/python3.13
rootdir: /app
configfile: pyproject.toml
plugins: cov-7.1.0, anyio-4.15.1
collecting ... collected 15 items

tests/test_ausencias.py::test_a_sugestao_nao_escolhe_quem_esta_ausente PASSED [  6%]
tests/test_ausencias.py::test_a_ausente_escolhida_pelo_dono_vale PASSED  [ 13%]
tests/test_ausencias.py::test_a_ausencia_nao_mexe_na_fila_e_diz_ate_quando PASSED [ 20%]
tests/test_ausencias.py::test_na_semana_a_ausente_nao_sai_em_nenhuma_parte PASSED [ 26%]
tests/test_ausencias.py::test_criar_e_listar_em_ordem PASSED             [ 33%]
tests/test_ausencias.py::test_a_data_final_nao_pode_vir_antes_da_inicial PASSED [ 40%]
tests/test_ausencias.py::test_pessoa_que_nao_existe_e_404 PASSED         [ 46%]
tests/test_ausencias.py::test_apagar_uma_ausencia PASSED                 [ 53%]
tests/test_ausencias.py::test_o_endereco_nao_apaga_a_ausencia_de_outra_pessoa PASSED [ 60%]
tests/test_ausencias.py::test_quem_so_consulta_le_mas_nao_grava PASSED   [ 66%]
tests/test_ausencias.py::test_gravar_sem_csrf_ou_sem_sessao_e_recusado PASSED [ 73%]
tests/test_ausencias.py::test_a_fila_diz_ate_quando_nos_limites_do_periodo PASSED [ 80%]
tests/test_ausencias.py::test_o_ate_e_o_fim_do_periodo_continuo PASSED   [ 86%]
tests/test_ausencias.py::test_um_ano_fora_do_intervalo_e_recusado_na_entrada PASSED [ 93%]
tests/test_ausencias.py::test_uma_ausencia_no_ultimo_dia_possivel_nao_derruba_a_fila PASSED [100%]

============================== 15 passed in 2.17s ==============================
```

Os quatro primeiros não tocam o banco: o `Rodizio` recebe as ausentes como
um dicionário. São as quatro decisões do dono sobre o motor, escritas como
afirmações — não escolhe, mas aceita a escolha, não mexe na fila, e não
inventa dupla com quem está fora. O `test_a_fila_diz_ate_quando_nos_limites_do_periodo`
é o intervalo fechado em cinco linhas: o dia antes não conta, o primeiro e
o último contam, o dia depois não conta — e, sem `em`, ninguém está
ausente, porque "o servidor não adivinha o 'hoje' de quem está usando".

### 2. A soma que estoura

A primeira armadilha da parte, reproduzida sem banco, no Python do
container. `ate` é o último dia possível de uma data em Python; `inicio` é
uma ausência que começa depois dela, na ordem da consulta:

```
$ docker compose exec -T api python - < estouro.py
ate: 9999-12-31
pela diferenca: True
Traceback (most recent call last):
  File "<stdin>", line 6, in <module>
OverflowError: date value out of range
```

A linha 5 é a conta de hoje, `(inicio - ate).days <= 1`: uma subtração de
datas dá um `timedelta`, que tem espaço de sobra para números negativos, e
responde sem problema. A linha 6 é a conta ingênua, `inicio <= ate +
timedelta(days=1)`: somar um dia a 31/12/9999 pede o ano 10000, que não
existe em `datetime.date`, e o Python levanta `OverflowError`. Na rota da
fila, isso é um `500` — para **todas** as irmãs, e não só para a que tem a
data errada.

### 3. Hoje, no servidor e no aparelho

O relógio do container da API, e a mesma noite vista pelo Node, com o fuso
de São Paulo:

```
$ docker compose exec -T api date
Wed Sep 30 21:31:21 UTC 2026

$ docker compose exec -T -e TZ=America/Sao_Paulo front node -e '…'
no aparelho: Wed Oct 07 2026 21:30:00 GMT-0300 (Brasilia Standard Time)
toISOString: 2026-10-08
hojeLocal: 2026-10-07
```

A primeira linha foi capturada às 18h31 em São Paulo, e o container diz
21h31: ele está em UTC, como a imagem oficial vem. As três linhas seguintes
são o caso do teste: 21h30 de uma quarta, 07/10, em São Paulo. O
`toISOString` já diz 08/10. Um dono que abrisse a lista de Irmãs nessa hora,
com o "hoje" em UTC, veria como ausente quem só começa a viagem amanhã.

### 4. O teste do fuso protege a própria premissa

Rodando o teste de `ausencias.ts` direto pelo `vitest`, **sem** o script
`npm run teste`:

```
$ docker compose exec -T -e NO_COLOR=1 front npx vitest run src/ausencias.test.ts
 FAIL  src/ausencias.test.ts > hoje > é o dia do aparelho, e não o de UTC
AssertionError: expected '2026-10-07' to be '2026-10-08' // Object.is equality

Expected: "2026-10-08"
Received: "2026-10-07"

 ❯ src/ausencias.test.ts:21:46
     19|     const noite = new Date(2026, 9, 7, 21, 30);
     20|     expect(hojeLocal(noite)).toBe("2026-10-07");
     21|     expect(noite.toISOString().slice(0, 10)).toBe("2026-10-08");
       |                                              ^
     22|   });
     23| });
```

A falha não é da função; é da **premissa**. O container do front também
roda em UTC, e o fuso de São Paulo vem do script:

```
$ grep '"teste"' front/package.json
    "teste": "TZ=America/Sao_Paulo vitest run"
```

Sem o `TZ`, o aparelho e o UTC são o mesmo lugar, e o teste não tem o que
provar: `hojeLocal` e `toISOString` concordariam, e uma versão errada da
função, com `toISOString`, passaria. A segunda asserção existe para isso.
Ela não testa o código do Mii; ela confere que o cenário do teste é o
cenário que ele diz ser — que, **neste** processo, 21h30 de 07/10 é mesmo
08/10 em UTC. Se o fuso sumir do script um dia, o teste fica vermelho em
vez de ficar verde por coincidência. É a lição do Capítulo 13 sobre o teste
de fuso, que forçava São Paulo depois de o formatador já ter nascido em UTC,
na forma que a impede de voltar: **um teste que depende de uma premissa do
ambiente deve conferi-la.**

### 5. As mutações do backend

O método das partes anteriores, com a rodada de controle na primeira linha.
Esta rodada foi feita durante a implementação, e o número entre parênteses
é o de testes que caíram:

```
C0 CONTROLE sem mutacao: ESCAPOU (0)
C1 sugestao escolhe ausente: PEGA (1)
C2 fila sem ausente_ate: PEGA (2)
C3 fila ignora em: PEGA (2)
C4 colados separados: PEGA (1)
C5 ultimo dia nao conta: PEGA (1)
C6 primeiro dia nao conta: PEGA (1)
C7 apaga de outra pessoa: PEGA (1)
C8 aceita fim antes do inicio: PEGA (1)
C9 consulta grava: PEGA (1)
C10 sugestao sem ausencias: PEGA (1)
C11 listar pessoa inexistente vira lista vazia: PEGA (1)
C12 fixa ausente fica de fora: ESCAPOU (0)
```

E as duas que vieram com a armadilha do ano 9999, depois do teste
completo:

```
C14 aceita ano 9999: PEGA (1)
C13 conta estoura em date.max: PEGA (1)
```

C5 e C6 são o intervalo fechado com prova: se o último ou o primeiro dia
deixa de contar, um teste cai. C4 é o período contínuo desfeito — com as
coladas tratadas como duas ausências, a Irmã X do teste passaria a estar
"ausente até 10". A C12 escapou, e é uma armadilha própria, logo
abaixo; a C13 também escapou antes de pegar, e é outra.

### 6. As mutações do front

A mesma coisa na tela, com a rodada de controle `Q0`:

```
Q0 CONTROLE: sem mutacao: ESCAPOU (0)
Q1 periodos colados separados: PEGA (2)
Q2 hoje em UTC: PEGA (1)
Q3 em andamento vira passada: PEGA (2)
Q4 um dia vira periodo: PEGA (1)
Q5 ausente hoje vira ate: PEGA (2)
Q6 opcao sem a ausencia: PEGA (1)
Q7 cartao sem a etiqueta: PEGA (2)
Q8 falha calada no cartao: PEGA (1)
Q9 sem a frase de sem data: PEGA (2)
Q10 fila sem o em: PEGA (3)
Q11 lista sem o em: PEGA (1)
Q12 lista cala a falha: PEGA (1)
Q13 aceita fim antes do inicio: PEGA (1)
Q14 remover sem foco no titulo: PEGA (1)
Q15 salvar sem foco em acrescentar: PEGA (1)
Q16 so ajudante com pagina inteira: PEGA (1)
Q17 sem aviso de sobreposicao: PEGA (1)
Q18 ausencia da data antiga vale: ESCAPOU (0)
Q19 fila sem a marca: PEGA (2)
Q20 cabecalho sem a marca: PEGA (1)
```

A Q18 escapou, e depois da correção do teste:

```
Q18 ausencia da data antiga vale: PEGA (1)
```

E as três que vieram da revisão do front, uma por correção:

```
Q21 irma repetida vira duas etiquetas: PEGA (1)
Q22 opcao marca sem data: PEGA (1)
Q23 fila marca sem data: PEGA (1)
```

A Q2, "hoje em UTC", calcula o hoje em UTC, e ela só pode ser pega porque
o teste roda com o fuso de São Paulo. Com o `TZ` fora do script, o hoje do
aparelho e o de UTC coincidem, e nenhum teste distinguiria um do outro — é
a segunda asserção do experimento 4 que faz esse cenário ficar vermelho, em
vez de verde por coincidência.

### 7. A tela, pelos nomes dos testes

Os testes de tela das ausências, rodados para este capítulo:

```
$ docker compose exec -T -e NO_COLOR=1 -e TZ=America/Sao_Paulo front npx vitest run --reporter=verbose src/telas/Semana.test.tsx | grep …
 ✓ src/telas/Semana.test.tsx > as ausências > acrescenta uma ausência, que aparece na lista e no cabeçalho 462ms
 ✓ src/telas/Semana.test.tsx > as ausências > recusa um período que termina antes de começar, sem gravar 145ms
 ✓ src/telas/Semana.test.tsx > as ausências > avisa quando a nova cobre parte de uma que já existe, e deixa salvar 443ms
 ✓ src/telas/Semana.test.tsx > as ausências > remove sem pedir confirmação, e o foco vai para o título 368ms
 ✓ src/telas/Semana.test.tsx > as ausências > as passadas ficam recolhidas, ao alcance 36ms
 ✓ src/telas/Semana.test.tsx > as ausências > no Registrar semana, a opção e o cartão avisam, e salvar grava mesmo assim 191ms
 ✓ src/telas/Semana.test.tsx > as ausências > enquanto a fila da data nova não chega, a ausência da anterior não vale 109ms
 ✓ src/telas/Semana.test.tsx > as ausências > a mesma irmã nos dois campos vira uma etiqueta só 133ms
 ✓ src/telas/Semana.test.tsx > as ausências > ao apagar a data, as marcas somem na hora, mesmo com a fila antiga na tela 75ms
 ✓ src/telas/Semana.test.tsx > as ausências > sem data, a fila não marca ninguém e diz por quê 29ms
 ✓ src/telas/Semana.test.tsx > as ausências > se a fila falha, o cartão diz que não conferiu as ausências 90ms
 ✓ src/telas/Semana.test.tsx > a página da irmã > quem é só ajudante tem uma página mínima: só as ausências 26ms
```

E, na lista de Irmãs:

```
 ✓ src/telas/Irmas.test.tsx > a lista > marca quem está ausente hoje, e pergunta a fila pela data do aparelho 112ms
 ✓ src/telas/Irmas.test.tsx > a lista > se não dá para conferir as ausências, diz isso em vez de calar 42ms
```

O sexto teste da lista, "a opção e o cartão avisam, e salvar grava mesmo
assim", é o "avisa e aceita" inteiro num teste só: a opção diz ausente, o
cartão mostra a etiqueta, e o pedido de gravar sai. E, de novo como na
Parte 16, a maioria dos testes é sobre o que acontece **entre** duas coisas:
a fila da data nova que ainda não chegou, a data apagada com a fila antiga
na tela, a fila que falhou. É ali que moram as marcas falsas.

### 8. As suítes inteiras

O front, rodado para este capítulo:

```
$ docker compose exec -T front npm run teste
…
 Test Files  10 passed (10)
      Tests  147 passed (147)
```

O lint e os tipos das duas pontas, também rodados agora:

```
$ docker compose exec -T api sh -c 'ruff check . && mypy'
All checks passed!
Success: no issues found in 35 source files

$ docker compose exec -T front sh -c 'npm run verificar && npx tsc --noEmit && echo tsc: ok'

> verificar
> biome check src

Checked 56 files in 620ms. No fixes applied.
tsc: ok
```

A suíte inteira do backend, rodada durante a implementação, terminou em
`226 passed`. Eram 211 no fim da Parte 16, e 126 testes no front; as
ausências trouxeram 15 e 21, respectivamente.

## Armadilhas desta parte

Esta parte teve revisão de backend, revisão de front, auditoria de
segurança, 37 mutações e duas rodadas de controle. As duas primeiras armadilhas são a mesma história
contada duas vezes — o defeito, e o teste que dizia pegá-lo sem pegar.

**O ano 9999 derrubaria a fila de todas.** É a falha silenciosa da parte,
achada pelo `revisor-backend`. A primeira versão de `ausentes_em` perguntava
se a próxima ausência começava até o dia seguinte ao fim da atual — `inicio
<= ate + um_dia`. É a forma mais natural de escrever "colada", e está
certa para qualquer data que um humano digitaria de propósito. Mas a API
aceitava qualquer data que o Pydantic entendesse, e o banco também. Um dono
que digitasse 9999 no lugar de 2026 gravaria uma ausência até 31/12/9999. E, no dia em
que essa irmã tivesse **outra** ausência depois dela na ordem, a conta
somaria um dia a 31/12/9999, o Python levantaria `OverflowError` (o
experimento 2), e `GET /api/fila` responderia `500`.

Para todas as irmãs. A fila, as opções ordenadas de Registrar semana, a
marca da lista de Irmãs, a sugestão — tudo depende de `ausentes_em`, e um
erro de digitação numa ausência de uma pessoa tiraria do ar a parte do
sistema que existe para decidir. E nada avisaria na hora da gravação: a
ausência errada seria aceita com `201`, e o defeito dormiria até a próxima
ausência daquela irmã.

A correção teve três partes, e cada uma cobre um buraco diferente. A
**conta** passou a ser pela diferença, `(inicio - ate).days <= 1`, que não
estoura, porque subtrair datas dá um `timedelta` com espaço de sobra. A
**entrada** passou a recusar datas fora de 2000–2100, na API e no seletor,
com o teste `test_um_ano_fora_do_intervalo_e_recusado_na_entrada` e a
mutação C14. E um **teste grava direto no banco** uma ausência até
`date.max` — o que a API agora recusa, mas o banco aceita, e um script
distraído poderia gravar — e confere que a fila responde `200`.

As três não são redundantes. O limite de entrada sem a conta segura
deixaria o `500` a um `INSERT` de distância; a conta segura sem o limite
guardaria "ausente até 31/12/9999" para sempre, uma ausência sem fim que
tiraria a irmã da sugestão sem ninguém entender por quê. E o teste que
grava direto é o único que prova a conta, porque pela API a data não
chega mais.

> **Um valor extremo que a entrada aceita é um valor que a conta vai
> receber.** Toda aritmética com datas tem uma borda — o fim do calendário,
> o fim do mês, o ano bissexto —, e a pergunta a fazer, a cada `+`, é
> "qual é o maior valor que pode chegar aqui?". Se a resposta é "o que
> alguém digitar", a conta precisa aguentar o maior valor do tipo, ou a
> entrada precisa impedi-lo — e o mais seguro é as duas coisas.

**O primeiro teste do estouro não estourava.** A mutação C13 devolvia a
soma ingênua ao código. Com o primeiro teste do `date.max`, ela saiu assim:

```
C13 conta estoura em date.max: ESCAPOU (0)
```

O teste tinha só as duas primeiras ausências de hoje — uma de 01/04 a
10/04 e outra de 11/04 até `date.max` —, pedia a fila, e esperava `200`.
Com a soma ingênua, deu `200`.
Por quê? Porque a soma só acontece **ao comparar a próxima ausência** com a
atual. Ao chegar na segunda, `ate` era 10/04, e 10/04 + um dia não estoura;
`ate` virava `date.max`. E não havia terceira. O laço terminava, e a
resposta saía certa. **A data perigosa estava no teste, e a conta perigosa
nunca rodava sobre ela.**

A correção foi uma terceira ausência, que começa depois — em 01/05 —, e o
comentário do teste diz por quê: "é ao chegar nela que a conta precisaria
somar um dia a 31/12/9999 -- e é aí que estouraria." Com ela:

```
C13 conta estoura em date.max: PEGA (1)
```

É a lição do Capítulo 12 — um teste que itera uma lista vazia passa em
silêncio — em outra roupa. O teste não iterava vazio; iterava **uma a
menos** do que o defeito precisava. Sem a mutação, o teste teria ficado,
com o nome "uma ausência no último dia possível não derruba a fila", e a
aparência de prova.

**O intervalo de datas recusou os próprios testes.** Os testes de rota do
Mii usam o ano 2999, uma convenção dos outros arquivos: o banco de dev tem
as irmãs e as semanas de verdade, e datas em 2999 não cruzam com nada real.
Os testes das ausências nasceram com a convenção. Quando o limite de
2000–2100 entrou, nove falharam de uma vez, todos do mesmo jeito:

```
E       assert 422 == 201
E        +  where 422 = <Response [422 Unprocessable Content]>.status_code
```

É a defesa funcionando — a entrada recusou uma data fora do intervalo, que
era exatamente o que ela devia fazer —, e a regra do Capítulo 6 vale: **quando
um teste falha por causa de uma defesa, a suspeita padrão é o teste.** A
correção não foi alargar o limite até 2999; foi perguntar se a convenção era
necessária aqui. E não era. Nos outros arquivos, a fila e a sugestão olham
**todas** as irmãs, e uma data de teste em 2026 poderia cruzar com uma
semana real. Nas ausências, cada teste só olha as ausências das pessoas que
ele mesmo criou, e a data não cruza com nada. As datas foram para abril de
2099, e o docstring do arquivo registra o porquê, para a próxima pessoa não
"corrigir" de volta para 2999. **Uma convenção é uma solução para um
problema; onde o problema não existe, ela é só um hábito.**

**A mutação Q18 escapou por causa do jeito de digitar a data.** A Q18 fazia
a tela usar as ausências da fila antiga enquanto a da data nova não
chegava — o cartão diria "Irmã Alfa está ausente nesta data" sobre 30/09
com base na fila de 23/09. O teste existia, com o nome certo, e ela escapou:

```
Q18 ausencia da data antiga vale: ESCAPOU (0)
```

O teste trocava a data com `usuario.clear()` e depois `usuario.type()`,
como uma pessoa faria num campo de texto. Mas limpar o campo passa pelo
**campo vazio**. Com a data vazia, a tela pede a fila sem data, e ela chega
no meio — sem ausente nenhum. Quando a data nova era digitada, a fila na
tela já não era a de 23/09: era a sem data. O instante que o teste queria
ver — a fila da data **anterior** ainda na tela, com a data **nova** no
campo — nunca acontecia.

E não acontece no navegador de verdade do mesmo jeito: o seletor de data
troca o valor de uma vez, de uma data para outra. A correção foi imitar o
seletor:

```ts
// De uma data para a outra de uma vez, como o seletor do navegador faz.
// Apagar e digitar passaria pelo campo vazio, a fila sem data chegaria
// no meio, e o teste não veria o instante que importa.
fireEvent.change(data, { target: { value: "2026-09-30" } });
```

com a fila da data nova **segurada** até o teste conferir o cartão — a
técnica do teste que para o tempo, da Parte 15. Com isso:

```
Q18 ausencia da data antiga vale: PEGA (1)
```

A lição é sobre a fidelidade do gesto. `userEvent` existe para imitar a
pessoa melhor que `fireEvent`, e quase sempre é a escolha certa. Aqui, a
pessoa usa um controle que não passa pelo vazio, e o gesto "mais humano"
era o menos fiel. **Um teste de interface precisa reproduzir o caminho que
o controle real percorre**, e não o que parece natural num campo de texto
— senão ele testa uma tela que ninguém usa.

**Uma mutação que escapa sem ser lacuna.** A C12 fazia a fixa ausente
ficar de fora do conjunto das livres, e escapou:

```
C12 fixa ausente fica de fora: ESCAPOU (0)
```

Antes de escrever teste, a pergunta do Capítulo 15: o defeito é do teste ou
da mutação? Olhando o `sugerir`: quando o dono fixou uma irmã, a função
`pode()` só aceita **ela** naquele papel, e ela entra nas candidatas mesmo
fora das livres — é o caminho da desativada escolhida numa semana antiga,
do Capítulo 16. A fixa nunca passa pelo filtro de `fora`; tirá-la ou não do
conjunto não muda resultado nenhum. O `- fixas` da linha está lá pela
leitura — diz ao próximo leitor que a regra não vale para a escolha do dono
—, e não por comportamento. O `revisor-backend` concordou. **Uma mutação
que não muda o comportamento não é lacuna de teste**: é uma mutação
equivalente, e escrever um teste para "pegá-la" exigiria testar um detalhe
de implementação que ninguém observa.

**O script de mutações quebrou duas vezes, e foi reescrito.** A cada
rodada nova, o script recortava a lista antiga de mutações para montar a
nova. O recorte procurava o fim da lista pelo `];` — e achou um `];`
**dentro do texto de uma mutação**, que é código, e código tem colchetes.
Depois de quebrar duas vezes, ele foi reescrito do zero, em vez de ganhar
um terceiro remendo.

É a lição do Capítulo 16, e é por ela que a rodada de controle existe: **o
instrumento de medição é código, e tem defeitos de código.** Um script que
recorta texto procurando pontuação erra no primeiro texto que contém a
pontuação. A rodada de controle não pega esse defeito sozinha — ela confere
que a suíte limpa passa, e não que as mutações estão inteiras —, mas é da
mesma disciplina: antes de ler o resultado, conferir que a régua está
inteira e no zero.

**Duas etiquetas para a mesma irmã, e marcas da data que já não estava lá.**
A revisão do `revisor-front` achou dois defeitos que nenhuma das vinte
mutações planejadas tocava.

O primeiro: com a mesma irmã escolhida como principal **e** ajudante — um
erro que a tela só recusa ao salvar —, o cartão mostrava **duas** etiquetas
iguais, "Irmã Alfa está ausente nesta data" duas vezes. E a chave de cada
etiqueta era o **nome**, que o cadastro permite repetir: duas irmãs com o
mesmo nome, ou a mesma duas vezes, dariam duas chaves iguais, e chave
repetida é justamente o que o React não sabe distinguir. A correção faz cada irmã aparecer uma vez,
pelo id, e o comentário registra por quê:

```ts
// Cada irmã uma vez: a mesma nos dois campos é erro que só aparece ao
// salvar, e até lá ela não pode virar duas etiquetas iguais.
const escolhidas = [
  ...new Set([parte.principal, parte.ajudante].filter(Boolean).map(Number)),
];
```

O segundo: ao **apagar** a data, a fila da data anterior continuava na tela
até a fila sem data chegar, e nesse instante as opções e a fila mostravam
as marcas de uma reunião que já não estava no campo. A correção faz as
marcas dependerem da data **no campo**, e não só da fila na tela: sem data,
nenhuma marca, na hora.

As duas correções são as mutações Q21, Q22 e Q23, todas pegas. É o padrão
das Partes 15 e 16, de novo: a revisão lida por gente achou comportamentos
que as mutações não tocavam, porque ninguém tinha imaginado quebrá-los.

**A migração corrigida depois de aplicada, e por que isso só valeu desta
vez.** A migração da tabela `ausencia` foi aplicada no banco de dev, que tem
os dados reais, e depois o índice precisou mudar. Antes de aplicá-la pela
primeira vez, o backup da Parte 10:

```
Backup gravado e conferido: /home/cliente/mii-dados/backups/mii_2026-09-30_174934.dump (24K)
```

E, para corrigir o índice, `downgrade` e `upgrade` da mesma migração — com a
tabela conferidamente vazia antes do `downgrade`, que apaga a tabela:
`SELECT count(*) FROM ausencia` respondeu `0`.

Isso **só é aceitável porque a migração ainda não tinha ido para a
`main`**. Enquanto ela vive só num branch, e só num banco que a gente
controla, ela ainda é rascunho, e corrigir o rascunho é mais barato e mais
limpo que empilhar uma segunda migração para desfazer a primeira. Depois do
merge, não: a migração pode já ter rodado noutro banco — o da esteira, o do
notebook servidor, um dia o de produção —, e o Alembic, que só guarda
**qual** revisão cada banco aplicou, não sabe que o arquivo mudou. Um banco
que aplicou a versão velha ficaria com o índice velho para sempre, com a
`alembic_version` dizendo que está em dia. **Depois do merge, uma migração
não se edita: escreve-se outra.** É a última hora barata do índice do
caderno, com o relógio visível: ela acaba no merge.

## As bordas que ficaram, e por que ficaram

A auditoria do `seguranca-appsec` não achou falha explorável. Deixou duas
decisões para o dono, e as duas são sobre o que se guarda, e não sobre
como se protege.

**Minimização: quem só consulta vê o histórico inteiro de ausências de
todas.** `GET /api/pessoas/{id}/ausencias` responde para qualquer sessão, e
responde tudo, inclusive as passadas. O motivo não está guardado, mas um
**padrão de datas** sugere o motivo mesmo sem ele: três ausências curtas
por mês, ou uma de dois meses, dizem alguma coisa sobre a vida de alguém. A
pergunta para o dono é se quem só consulta precisa das passadas, ou só das
atuais e futuras — que são as que servem para montar a escala. Restringir
depois é uma mudança na rota, e não no esquema.

**Retenção: as passadas se acumulam para sempre, e apagar não apaga dos
backups.** Hoje, uma ausência de 2026 fica na tabela em 2030. E, mesmo
removida, ela continua em todo backup feito antes da remoção — a Parte 10
guarda os arquivos sem prazo. Uma regra de retenção ("apagar as passadas
depois de N meses") precisa decidir N, e precisa andar junto com a
retenção dos backups, que o Capítulo 10 também deixou em aberto. As duas
perguntas são uma só.

E duas pendências do front:

**A frase única do leitor de tela ao trocar a data.** Quando o dono troca a
data e alguma irmã já escolhida passa a estar ausente, cada cartão ganha a
etiqueta, mas ninguém anuncia — de propósito, porque um anúncio por cartão
ao mesmo tempo seria a avalanche que a Parte 16 proibiu, e o `useFala`
ignora a mudança de ausentes que não vem de um gesto na parte. A spec prevê
uma frase só, no nível da tela: "Com esta data, há irmã escolhida ausente:
veja a Parte 2." Ela ainda não foi implementada; hoje, quem usa leitor de
tela só descobre ao voltar a cada cartão.

**A irmã desativada escolhida numa semana reaberta não recebe o aviso.** A
marca do cartão vem da fila, e a fila é das ativas. Uma semana antiga
reaberta pode ter uma irmã que foi desativada depois — e, se ela tiver uma
ausência naquela data, o cartão não a mostra, porque ela não está na fila.
É um caso raro (semana antiga, irmã desativada, ausência cadastrada para
aquela data), e resolvê-lo pede que a tela pergunte as ausências por outro
caminho, além da fila.

Há ainda uma lacuna registrada na spec, que esta parte não resolveu: na
lista de Irmãs, as linhas de quem só consulta **não são links**, e essa
conta só chega à página de uma irmã pelo endereço. A ausência de hoje
aparece na lista para ela; as futuras, só na página.

## Em resumo

- **Ausência é um intervalo fechado**: os dois dias contam, o de um dia só
  é `inicio == fim`, e o rótulo é "Último dia", e não "Até".
- **Dado que não se guarda não vaza.** Não há campo de motivo, e o log só
  leva ids. Acrescentar uma coluna depois é barato; tirá-la dos backups,
  impossível.
- **O período contínuo fala da vida, e não do registro.** Coladas ou
  sobrepostas são uma ausência só, na leitura; o banco guarda o que o dono
  cadastrou.
- **A sugestão nunca escolhe quem está ausente; a escolha manual avisa e
  aceita.** A ausência é regra dura para o sistema e informação para o
  dono — e, quando falta gente, o sistema não inventa.
- **Avisar é para escolhas; recusar é para dados impossíveis.** Um período
  invertido é recusado sem ferir "nunca bloqueia", porque não tira decisão
  nenhuma do dono.
- **A fila não muda de ordem**: quem volta já está no topo, porque não fez
  parte no período. A melhor regra é a que o modelo já produz sozinho.
- **O "hoje" vem da tela.** O servidor roda em UTC e não sabe o fuso de quem
  usa; sem `em`, ninguém está ausente. `toISOString()` não é "hoje".
- **A mesma coisa mora no mesmo lugar**, e por isso quem é só ajudante
  ganhou página — desfazendo uma decisão de três dias antes, às claras.
- **O endereço não mente sobre o que apaga**: a pessoa entra no `WHERE`, e
  o IDOR não passa.
- **Um valor extremo que a entrada aceita é um valor que a conta recebe.**
  Conta pela diferença, limite na entrada e teste que grava direto no
  banco — e o teste precisa chegar até a linha que estoura.
- **Um teste de interface reproduz o caminho do controle real**, e um teste
  que depende de uma premissa do ambiente a confere.
- Mutação equivalente não é lacuna; convenção fora do seu problema é só
  hábito.
- **Depois do merge, uma migração não se edita: escreve-se outra.** Antes,
  com backup e a tabela conferida vazia, ainda é rascunho.

---

Anterior: [Parte 16 — Montar a semana](16-montar-a-semana.md)

Próximo: [Parte 19 — A substituição](19-a-substituicao.md)

Na ordem em que foi escrito, este capítulo vem depois da
[Parte 10 — O backup (a parte local)](10-o-backup.md).
