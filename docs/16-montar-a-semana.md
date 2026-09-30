# Parte 16 — Montar a semana

> O que esta parte entrega: a sugestão de duplas, **dentro** de Registrar
> semana. No backend, `Rodizio.sugerir` passa a aceitar o que o dono já
> escolheu (`principal` e `ajudante` fixos) e o que ele recusou (`evitar`);
> `sugerir_semana` recebe as partes como estão na tela; e a rota
> `POST /api/sugestao` responde as duplas sem gravar nada, com limites
> medidos contra o teto de corpo da API. Na tela, o botão **Preencher**, que
> completa só o que está em branco, e, em cada parte, **Outra sugestão**,
> que troca a dupla inteira. As etiquetas do que foi afrouxado aparecem no
> cartão, "Trocado por você" aparece quando o dono muda a dupla sugerida, e
> uma resposta que chega depois de uma mudança na semana é descartada.
> Não existe tela "Montar a semana": o nome ficou para a parte do roteiro, e
> a tarefa mora onde já morava.

## O problema que existia

No fim da Parte 15, o Mii tinha opinião e não a dava. A fila estava ao lado
do formulário, as opções das seleções vinham na ordem dela, e o aviso "Este
par já aconteceu antes" acendia quando o dono escolhia um par repetido. Mas
quem escolhia ainda era ele, nome por nome. Para cada uma das quatro duplas
da semana, o trabalho era o mesmo: olhar o topo da fila, lembrar quem já
estava noutra parte, conferir se o par era inédito, conferir se a irmã tinha
sido principal da última vez. A fila tinha tirado a consulta de página em
página; não tinha tirado a conta.

E a conta já estava escrita. `Rodizio.sugerir` existia desde a Parte 15, com
as três regras, o beco sem saída e as etiquetas, e vinte e uma mutações
provavam que os testes a vigiavam. Faltava o caminho até ela: uma rota, e um
lugar na tela onde o dono pudesse pedir e recusar.

Esse caminho tinha três pedras, que a Parte 15 deixou anotadas em "As bordas
que ficaram". **A sugestão não sabia a data da reunião**, e montar 14/10
depois de gravar 21/10 faria o histórico de 21/10 entrar na conta de um
jeito que ninguém tinha decidido. **"Outra sugestão" precisava ouvir a
recusa**, ou devolveria a mesma dupla e pareceria quebrada. E **a rota ia
receber listas vindas do navegador**, com um beco sem saída quadrático no
número de pessoas: precisava nascer com teto, e com o teto medido.

Havia ainda uma pergunta anterior às três. O `CLAUDE.md` descrevia uma tela
chamada "Montar a semana", com a data, quantas duplas, *Preencher* e
*Confirmar semana*. Registrar semana já tinha a data, as partes e um botão
que grava. Construir a tela descrita seria construir a segunda cópia de
uma que já existia — e é por essa pergunta que o capítulo começa as
decisões.

## Os conceitos

### Sugerir é escrever a lápis

A analogia é o rascunho a lápis numa folha de prova. O lápis pode escrever
o que quiser, e a borracha apaga tudo; o que vale é o que passa a caneta.
Registrar semana sempre foi a folha: nada é gravado até "Salvar semana", e
salvar é que substitui a semana no banco. A sugestão é um lápis a mais — o
sistema escreve nomes na folha, e o dono apaga, troca ou passa a caneta.

A consequência é que as duas rotas fazem coisas de natureza diferente, e
vale pô-las lado a lado:

| | `POST /api/sugestao` | `PUT /api/semanas/{data}` |
| --- | --- | --- |
| O que faz | calcula duplas e as devolve | apaga a semana e grava a da tela |
| Muda o banco | não | sim |
| Pode ser repetida à vontade | sim: o pior é outra sugestão | sim, é idempotente — mas cada vez substitui |
| Quem pode | administrador, com CSRF | administrador, com CSRF |
| Se falhar | o formulário continua, à mão | nada foi gravado, e a tela diz |

A penúltima linha parece estranha — por que exigir papel e CSRF de uma rota
que não grava? O docstring de `rotas_rodizio.py` responde: sugerir é
trabalho de quem monta a escala. Quem só consulta lê a fila e os pares, que
descrevem o que aconteceu; pedir sugestão é o primeiro passo de mudar a
escala, e fica com quem pode mudá-la. E ela é `POST` porque o pedido leva as
partes da tela — tipos, escolhas, recusas —, que não cabem com conforto
numa URL.

### A escolha do dono e a escolha do sistema

O princípio de interface do `CLAUDE.md` é "o sistema propõe e sinaliza,
nunca bloqueia". A Parte 15 o aplicou à sugestão inteira. Esta parte
precisou aplicá-lo **dentro** de uma dupla, porque agora uma dupla pode ser
metade do dono e metade do sistema: ele escolheu a principal, e Preencher
completa a ajudante.

As duas metades não obedecem às mesmas regras, e essa é a distinção que o
código inteiro desta parte carrega:

| | Quem o dono escolheu (fixa) | Quem o sistema escolheu (sugerida) |
| --- | --- | --- |
| Passa pelas regras duras | não: se ele pôs como principal quem é só ajudante, é decisão dele | sim, sempre |
| Pode estar desativada | sim: numa semana antiga reaberta, a escolha vale | não: a fila é das ativas |
| Ganha `fora_da_ordem` ou `repetiu_*` | não: a posição e o papel dela foram escolha dele | sim, quando cedeu |
| Conta para `par_repetido` | sim: o par é dos dois juntos | sim |
| Fica ocupada para as outras partes | sim, em qualquer parte da semana | sim, nas partes seguintes |

A linha do meio é a que mais ensina. Se o dono fixa a Irmã Charlie como
principal, e ela foi principal na semana passada, a etiqueta "Repetiu o
papel de principal" estaria acusando a sugestão de uma coisa que a sugestão
não fez. Pior: estaria reclamando, em âmbar, de uma escolha que o próprio
sistema declara ser direito do dono. O docstring de `_montar` diz
exatamente isso, e a mutação 30 do experimento 5 é a etiqueta voltando a
acusar a escolha.

### O rascunho pesa, a recusa exclui

A Parte 15 já tinha o `rascunho`: os pares das outras duplas da semana, que
ainda não aconteceram mas contam como feitos para a regra 1. Esta parte
acrescenta o `evitar`: as duplas que o dono recusou naquela parte, com
"Outra sugestão". As duas são listas de pares, e é fácil pensar que são a
mesma coisa. Não são.

| | `rascunho` | `evitar` |
| --- | --- | --- |
| De onde vem | as outras duplas desta semana | as duplas recusadas nesta parte |
| O que diz | "este par já está na noite" | "o dono não quer este par aqui" |
| Na primeira passada | conta como feito: não é sugerido | fica de fora |
| No beco sem saída | pode voltar, como o **mais novo** de todos (`_AGORA`) | **nunca** volta |
| Quando some | quando a dupla sai da semana | quando o tipo ou a data da parte muda |

A diferença está no beco. Um par do rascunho é indesejável — a mesma dupla
duas vezes na noite —, mas o beco pode repeti-lo se não houver saída, com a
etiqueta. Uma recusa é outra coisa: o dono já viu aquela dupla e disse não.
Devolvê-la no beco seria o sistema não ouvir, e "Outra sugestão" pareceria
um botão que não funciona. Por isso a recusa é uma **regra dura escolhida
pelo dono**, e não uma preferência: se todas as duplas possíveis foram
recusadas, a resposta é `None`, e a tela diz que não há outra.

### Uma resposta pertence ao momento em que foi pedida

A tela pede a sugestão e continua viva enquanto espera. Nesse meio segundo,
o dono pode trocar a ajudante da Parte 3, remover a Parte 2 ou mudar a data.
A resposta que chega foi calculada para uma semana que não existe mais.

A analogia é o garçom que volta com o prato de um pedido que o cliente já
trocou. Servir o prato mesmo assim é pior que não servir: o cliente agora
tem na mesa uma coisa que não pediu. Na tela, aplicar a resposta velha
poderia pôr na Parte 2 a irmã que o dono acabou de pôr na Parte 3 — duas
partes na mesma noite, trazidas pelo próprio sistema.

Duas ferramentas resolvem isso, e elas respondem a perguntas diferentes:

| | O contador de edições | A chave da parte |
| --- | --- | --- |
| A pergunta | "a semana mudou desde o pedido?" | "qual parte é esta resposta?" |
| Como | `edicoes.current` sobe a cada mudança; a resposta traz o valor do pedido | cada parte nasce com uma `chave` que nunca muda |
| Se falha | aplica sugestão sobre escolha nova | aplica a sugestão na parte vizinha |

A segunda coluna existe porque o **número** da parte não é identidade.
"Parte 3" vira "Parte 2" quando a de cima é removida. Uma resposta de Outra
sugestão endereçada pelo número cairia na parte errada; endereçada pela
chave, ou encontra a sua, ou não encontra nenhuma — e não faz nada. É a
mesma razão de o React pedir `key` estável numa lista: posição não é nome.

## As decisões, uma a uma

### Não há tela nova: Registrar semana ganha a sugestão

A decisão foi do dono, e o raciocínio dela é um princípio geral disfarçado
de economia. As duas telas fariam a mesma coisa: uma data, partes,
principal e ajudante, e um botão que grava. Só mudaria **de onde vêm os
nomes**. Com duas telas, o dono — que usa o sistema algumas vezes por mês —
teria de lembrar qual das duas abrir. E tudo o que Registrar semana já sabe
fazer teria de existir em dobro: reabrir uma semana gravada pela data,
avisar o par repetido, impedir a mesma irmã em duas partes, recusar salvar
enquanto a data não foi conferida. **Duas telas para a mesma tarefa são
regras mantidas em dobro**, e regra em dobro é regra que um dia diverge.

E havia uma razão positiva: Registrar semana **já é um rascunho**. Nada é
gravado até salvar. É o lugar exato onde uma sugestão entra sem risco,
porque tudo o que o sistema puser ali o dono pode trocar — é o conceito "a
lápis" com endereço.

O custo foi aceito às claras: a tela ficou maior. `RegistrarSemana.tsx`
cresceu em mais de oitocentas linhas nesta parte, e a spec em
`docs/design-system.md` ganhou uma seção inteira, "A sugestão de duplas". A
alternativa não seria menor; seria o mesmo tamanho em dois arquivos, mais o
que eles repetem.

### Preencher completa o que está em branco, e o resto fica

O dono decidiu que Preencher **não sobrescreve**. Em cada parte:

| A parte tem | Preencher faz |
| --- | --- |
| principal e ajudante | nada |
| só a principal | sugere a ajudante |
| só a ajudante | sugere a principal |
| nenhuma das duas | sugere a dupla |

A razão é o jeito como ele trabalha. Muitas semanas, o dono já tem duas
duplas em mente — alguém pediu, alguém precisa fazer aquela parte — e quer
que o sistema resolva o resto. Com um Preencher que apagasse tudo, ele teria
de preencher primeiro e depois refazer as duas escolhas por cima,
torcendo para as sugestões das outras partes não terem usado as irmãs que
ele queria. Com o Preencher que mantém, ele escolhe as duas, toca, e o
sistema completa **em volta** delas.

Para isso funcionar, a escolha dele precisa pesar antes de tudo. O
docstring de `sugerir_semana` diz como:

```python
fora = set(ocupadas)
for parte in partes:
    fora.update(i for i in (parte.principal, parte.ajudante) if i is not None)
```

As fixas de **qualquer** parte ficam ocupadas antes de a primeira sugestão
ser calculada. Sem esse laço, a Parte 1, vazia e primeira na ordem, poderia
levar a irmã que o dono já tinha posto na Parte 3 — e a tela mostraria a
mesma pessoa duas vezes na noite, trazida pelo sistema. O teste
`test_na_semana_quem_o_dono_escolheu_noutra_parte_esta_ocupada` monta
exatamente isso, e a mutação 31 é esse laço desligado.

Na tela, o botão tem uma frase de apoio ligada a ele por
`aria-describedby`: "Sugere duplas para o que estiver em branco. O que você
já escolheu fica." A spec explica por que ela existe, e a razão vale
guardar: num sistema usado doze vezes por ano, a primeira reação a um botão
chamado Preencher é o medo de ele apagar o que já foi feito. Sem a frase, o
dono esvaziaria as partes antes de tocar, ou não tocaria.

E o destaque passageiro — o fundo que acende e se desfaz — aparece **só
nos campos que a sugestão preencheu**:

```ts
destaque: {
  principal: p.principal ? p.destaque.principal : numero,
  ajudante: p.ajudante ? p.destaque.ajudante : numero,
},
```

É o que prova, a olho, a promessa da frase: o campo que ele escolheu não
piscou, porque não mudou.

Quando falta a data ou o tipo de uma parte a preencher, **nada é
preenchido**, e a tela responde como Salvar responde — mensagem no campo e
foco no primeiro problema. A spec pesou a alternativa de preencher o que
desse e recusou por uma razão que só aparece pensando nas regras: as partes
preenchidas primeiro ocupariam irmãs de que a parte esquecida talvez
precisasse mais, porque o tipo dela restringe a principal.

### A sugestão conta o histórico inteiro, e só a data em edição sai

Esta é a decisão que fechou a primeira pendência da Parte 15, e ela fechou
**sem mudar a regra**. A correção que o capítulo 15 achava provável era a
sugestão considerar só o histórico anterior à data. O dono decidiu o
contrário: o histórico inteiro conta, inclusive as semanas **depois** da
data; só a data em edição sai, pelo mesmo `sem` da fila e dos pares.

O exemplo que decide é concreto. A Irmã Alfa já está gravada em 21/10. O
dono está montando 14/10. Se a sugestão olhasse só o que veio antes de
14/10, Alfa poderia estar no topo da fila — digamos que a última parte dela
antes disso tenha sido em agosto — e seria sugerida para 14/10. Resultado:
Alfa faria parte em 14/10 e em 21/10, **duas semanas seguidas**, que é
justamente o que o rodízio existe para evitar.

A virada de raciocínio é esta: o rodízio não é sobre "antes" e "depois", é
sobre **distância**. Uma parte daqui a uma semana está tão perto quanto uma
parte de uma semana atrás. Com o histórico inteiro, a última parte de Alfa
é 21/10, a mais recente de todas, e ela vai para o fim da fila — longe de
14/10, como deve. O mesmo vale para a regra 1: um par que vai acontecer em
21/10 não deveria ser sugerido para 14/10, porque aí aconteceria duas vezes.

A consequência para a tela é boa, e a spec a registrou: **fila, pares e
sugestão olham o mesmo histórico**. O topo da fila à vista e a dupla
sugerida concordam; e, quando a sugestão pula a primeira da fila, a etiqueta
"Fora da ordem do rodízio" diz que pulou. Três fontes que discordassem entre
si ensinariam o dono a desconfiar das três.

No código, a data do pedido só serve para isso:

```python
class PedidoDeSugestao(BaseModel):
    # A data não muda a conta das regras -- o histórico inteiro vale, e o
    # dono decidiu assim --, mas é ela que sai da conta como `sem`: a
    # semana em edição vai ser substituída ao salvar.
    data: datetime.date
```

E `rodizio.carregar(pedido.data)` é a mesma chamada que a fila e os pares
fazem com `?sem=`. Uma regra, três rotas.

### O botão continua "Salvar semana"

O `CLAUDE.md` falava em *Confirmar semana*. O `ux-ui` recomendou manter
"Salvar semana", e o dono concordou. A razão é que a tela faz três coisas,
e só uma delas é confirmar uma proposta: **registrar uma semana passada**,
copiada do Hourglass, sem sugestão nenhuma; **corrigir uma semana gravada**,
depois de reabri-la; e **aceitar as duplas sugeridas**, o caso novo.
"Confirmar" caberia só no terceiro. No primeiro, não há o que confirmar —
ele está anotando o que aconteceu —; no segundo, soaria como aceitar algo
que o sistema propôs, quando ele está consertando.

**Um rótulo precisa ser verdadeiro em todos os usos**, e "Salvar" é, porque
nomeia o **efeito** (grava), e não a **intenção** (aceitar). Nomear pelo
efeito é o mais seguro para quem usa a tela uma vez por mês: diz o que vai
acontecer ao tocar, e não pede que a pessoa se reconheça numa intenção. E
havia o custo de troca: o botão, o "Salvando…" e o aviso "Semana …
registrada" já tinham sido aprendidos. Trocar o nome do botão de uma tarefa
que não mudou é desaprender por nada.

### Outra sugestão troca a dupla inteira, e a da tela conta como recusada

A segunda pendência da Parte 15 era esta: sem o par recusado na conta, a
sugestão devolveria a mesma dupla. A resposta é o `evitar`, e a tela o
monta com um detalhe que decide se o botão parece funcionar:

```ts
// A dupla na tela conta como recusada, venha da sugestão ou da mão do
// dono: tocar de novo nunca devolve a dupla que ele acabou de ver.
```

A dupla na tela é recusada **mesmo que tenha sido o dono quem a escolheu**.
Quem toca em "Outra sugestão" está dizendo "não esta", e não importa de
onde "esta" veio.

O dono decidiu que o botão troca a **dupla inteira**, e não só uma das
duas. A alternativa — trocar só a ajudante, por exemplo — pediria dois
botões por parte, ou um botão que adivinhasse qual das duas o incomoda. E a
regra 3 amarra as duas: a alternância escolhe a parceira pelo papel da
âncora, então trocar só uma metade daria uma dupla que o sistema nunca
teria montado. Quem quer manter uma das duas tem o caminho que já existe:
apagar a outra e tocar em Preencher, que completa em volta da escolha.

O botão só aparece com a dupla **completa** — "outra" pressupõe uma na tela;
pela metade, quem completa é Preencher. E as recusas são esquecidas quando
muda o tipo da parte ou a data: eram recusas para **aquela** parte, naquela
semana. Com outro tipo, a principal pode ser outra; com outra data, a conta
inteira é outra.

Quando não há outra dupla — todas as possíveis recusadas, ou o beco sem
saída sem nada fora das recusas —, a parte **fica como está**:

```ts
// A parte fica como está: tirar a dupla da tela para mostrar que
// não há outra seria destruir a única resposta que existe.
```

e ganha a linha neutra "Não há outra dupla possível para esta parte. Esta
continua; você pode trocar os nomes à mão." A mutação P14, "sem outra apaga
a dupla", é o caminho recusado, e dois testes o pegam.

### A escolha do dono não passa pelas regras duras

Com as fixas, a função `pode()` de `sugerir` mudou de forma:

```python
def pode(pessoa: pessoas.Pessoa, papel: Papel) -> bool:
    if papel == "principal":
        if principal is not None:
            return pessoa.id == principal
        if pessoa.id == ajudante:
            return False
        return not pessoa.so_ajudante and tipo_de_parte_id in pessoa.partes
    if ajudante is not None:
        return pessoa.id == ajudante
    return pessoa.id != principal
```

Quando o dono fixou a principal, a única principal possível é ela — e a
checagem de "só ajudante" e do tipo **não roda** para ela. As regras duras
continuam valendo inteiras para quem o sistema escolhe.

Parece uma brecha, e é o contrário. As regras duras existem para o sistema
não **propor** o impossível. Mas "impossível" é uma afirmação sobre o
cadastro, e o cadastro pode estar desatualizado: a irmã marcada como só
ajudante pode ter passado a conduzir partes na semana passada, e o dono
sabe antes do sistema. Se a regra dura valesse para a escolha dele,
Preencher simplesmente não completaria aquela parte, sem explicar por quê —
o sistema bloqueando, que o princípio proíbe. O teste
`test_a_escolha_do_dono_nao_passa_pelas_regras_duras` monta a principal só
ajudante **e** desativada, e confere que a sugestão completa em volta dela.

A desativada pede um cuidado a mais. A fila é das ativas, e a sugestão
procurava candidatas na fila. A fixa desativada — numa semana antiga
reaberta, digamos — não estaria lá, e a sugestão diria "sem dupla". Por isso
`Rodizio` passou a guardar o cadastro inteiro, e não só a fila:

```python
# Todas, ativas ou não: quem o dono escolheu à mão numa semana
# antiga pode ter sido desativada depois, e a escolha dele vale.
self._por_id = {p.id: p for p in cadastro}
```

A fixa que não está na fila entra no fim das candidatas. A posição dela não
decide nada, porque ela já está escolhida. A mutação 26, "desativada
escolhida fica de fora", derruba três testes.

### Sem tipo, é erro de quem chamou, e não "sem dupla"

`PedidoDeParte.tipo` levanta `ValueError` quando a parte a completar não tem
tipo. A tentação era devolver `None` — "sem dupla possível" — e seguir. O
docstring diz por que não:

```python
# Sem tipo não há como saber quem pode ser principal, e isso é um
# erro de quem chamou -- a rota o recusa com 422. Responder "sem
# dupla" aqui mascararia o erro como resultado, e a tela diria ao
# dono que não há dupla possível por causa de um defeito.
```

É a diferença entre **erro** e **resultado**, e ela é das que custam caro
quando se perde. "Não há dupla possível" é uma resposta verdadeira sobre as
irmãs; a tela a mostra, e o dono age em cima dela — escolhe à mão,
talvez desconfie do cadastro. Se a mesma resposta pudesse significar "a
tela mandou um pedido malformado", o dono agiria em cima de um defeito sem
saber, e ninguém o consertaria, porque ele não aparece como defeito.
Falhar alto é o que faz o defeito chegar a quem o conserta. A mutação 39,
"sem tipo vira sem dupla", é esse caminho, e um teste a pega.

A parte **completa**, ao contrário, não precisa de tipo: ela volta como
está, antes de o tipo ser olhado. O dono pode não ter escolhido o tipo dela
ainda — Salvar é que vai pedir. O modelo da rota espelha as duas regras:

```python
completa = self.principal_id is not None and self.ajudante_id is not None
if not completa and self.tipo_de_parte_id is None:
    raise PydanticCustomError(
        "tipo_obrigatorio", "a parte a completar precisa do tipo"
    )
```

### A rota: o que é barato primeiro, e um teto que foi medido

`POST /api/sugestao` é a primeira rota do Mii que recebe **listas** vindas
do navegador para alimentar uma conta quadrática. A terceira pendência da
Parte 15 pedia que ela nascesse com limites e com a revisão de segurança
antes do código. Os limites são três, e cada um tem a sua razão.

**As partes**, até `MAXIMO_DE_PARTES`, que é 20 — o mesmo teto de gravar uma
semana, importado de `rotas_designacoes.py` para os dois não divergirem.
**As ocupadas**, até o dobro disso, 40: duas pessoas por parte é o máximo
que uma semana tem a ocupar. **As recusas**, até `MAXIMO_DE_RECUSAS`, 30,
somadas todas as partes.

O terceiro número é o que ensina. Ele não foi escolhido por sensação; foi
calculado contra o teto de corpo que a API já tinha desde a Parte 5 —
`TAMANHO_MAXIMO_DO_CORPO = 4096`, no `main.py` —, e há um teste que monta o
maior pedido possível e mede:

```python
# 20 partes cheias, 30 recusas e 40 ocupadas, com ids de seis dígitos,
# no formato exato que a tela manda (`sugerirSemana`): as quatro chaves
# em toda parte, inclusive `"evitar":[]`, e compacto, como o
# `JSON.stringify` do navegador. Medir um formato mais leve que o real
# daria uma folga que não existe.
```

O detalhe do formato é a parte sutil. O front manda as quatro chaves em
**toda** parte, inclusive `"evitar":[]` vazio. Um teste que montasse o
pedido "mínimo" — sem as chaves vazias — mediria um corpo menor que o real,
e o teto pareceria ter uma folga que o navegador já gastou. O experimento 3
mostra os números.

E por que um teto próprio, se o corpo já é limitado a 4 KB? Porque o
limite de corpo protege o **servidor**, e não o **dono**. Sem teto de
recusas, cada toque em "Outra sugestão" acrescentaria 45 bytes ao pedido;
algumas dezenas de toques depois, o pedido passaria dos 4 KB, a API
responderia `413`, e o botão pararia de funcionar sem explicação. Com um
número fixo, compartilhado pelas duas pontas (`MAXIMO_DE_RECUSAS` existe
no Python e no TypeScript), a tela sabe quantas pode mandar e nunca chega
ao teto. `recusasNoTeto`, em `sugestao.ts`, corta as mais **antigas** de
cada parte quando elas passam de trinta: se
alguma tiver de voltar, que seja a que o dono viu há mais tempo — depois de
trinta toques em "Outra sugestão", ela reaparecer é aceitável.

A ordem das checagens dentro da rota segue a regra de sempre, o barato
primeiro:

```python
# O que é barato vem primeiro: um tipo desconhecido é recusado antes
# de o histórico inteiro ser lido.
tipos = {t.id for t in pessoas.listar_tipos()}
```

Depois, o histórico é carregado, e toda pessoa citada — fixas e ocupadas —
precisa existir no cadastro, ativa ou não (`atual.conhece`). Um id
inventado é `422 pessoa_nao_encontrada`, e não uma sugestão calculada em
volta de alguém que não existe. As mutações 32 e 33 são as duas checagens
desligadas.

A recusa com `Cache-Control: no-store` era uma função `_recusa`, privada de
`rotas_designacoes.py`. A rota nova precisava da mesma, e a primeira
tentação seria copiá-la. Ela virou `respostas.recusa`, ao lado de
`sobrecarregado()`, e as duas rotas a importam — é o "antes de escrever
código novo, verifique se já existe" do `CLAUDE.md`, com a consequência de
que o `no-store` das recusas mora num lugar só.

Por fim, **o custo da conta** — a outra metade da pendência de auditoria.
O beco sem saída percorre todas as âncoras contra todas as parceiras, e o
pior caso é o beco em todas as partes da semana. Medido com pessoas
sintéticas, sem banco, está no experimento 4: com o cadastro de hoje, é
instantâneo; com o dobro, ainda cabe folgado. O limite prático fica
registrado nas bordas do capítulo.

### As etiquetas em lista, pela severidade, e o par repetido uma vez só

Na Parte 15, o cartão tinha uma etiqueta possível: "Este par já aconteceu
antes". Agora uma dupla sugerida pode ter quatro, mais "Trocado por você".
Elas aparecem em lista, na ordem de severidade — a regra forte, depois as
preferências, depois a escolha manual —, cada uma com a forma de ícone da
sua severidade: círculo, triângulo, lápis. A forma muda junto com a cor
para a informação sobreviver a quem não distingue vermelho de âmbar e ao
print em preto e branco.

O roxo da escolha manual ganhou tokens próprios, `--cor-manual`,
`--cor-manual-fundo` e `--cor-manual-borda`, apontando para a escala roxa
da marca. A spec já tinha decidido a cor na tabela das três severidades, e
a razão é a mais bonita da tabela: **escolha do usuário não é problema e não
deve parecer um**. Pintar "Trocado por você" de vermelho ensinaria o dono a
se sentir errado por fazer o que o sistema declara ser direito dele.

Uma parte sugerida tinha agora **duas fontes** para o par repetido: a
etiqueta da sugestão, que vem do servidor, e a conferência de pares da
Parte 15, que roda na tela. As duas diriam a mesma coisa, e a tela mostraria
"Este par já aconteceu antes" duas vezes — e o dono perguntaria se o par
aconteceu duas vezes. `etiquetasDaParte` escolhe uma fonte só:

```ts
// Numa parte sugerida e intacta, valem as etiquetas da sugestão -- ela
// foi calculada sobre o mesmo histórico, então ela **é** a conferência,
// e o par repetido vem dela. Trocada à mão, ou escolhida à mão desde o
// início, vale a conferência de pares. Nunca as duas.
```

"Sobre o mesmo histórico" é a decisão do histórico inteiro rendendo de
novo: se a sugestão e os pares olhassem históricos diferentes, não haveria
como escolher uma fonte só sem mentir num dos casos.

E um código de etiqueta que a tela não conhece — o backend acrescentou um
e o front ainda não sabe — **não vira texto**. `etiquetasConhecidas` o
descarta e deixa um aviso no console. "fora_da_ordem" cru na tela seria
pior que nada para quem abre o sistema uma vez por mês. A mutação P21 é a
etiqueta desconhecida aparecendo, e dois testes a pegam.

### "Trocado por você": as etiquetas valem para a dupla exata

As etiquetas da sugestão descrevem **aquela** dupla, naquele tipo. Se o
dono troca a ajudante, "Repetiu o papel de ajudante" pode não valer mais — a
ajudante nova talvez nem tenha sido ajudante da última vez. Mostrar a
etiqueta velha seria afirmar sobre a dupla nova algo que ninguém conferiu.

Por isso a tela guarda o que a sugestão propôs — tipo, principal, ajudante e
etiquetas — e compara com o que está nos campos. Combinação idêntica: valem
as etiquetas da sugestão. Qualquer diferença: as etiquetas saem, entra
"Trocado por você", e o par repetido, se houver, vem da conferência de
pares. E, se o dono **voltar** à dupla sugerida, as etiquetas voltam, porque
a combinação voltou a ser a que foi conferida. Não há estado "foi trocado"
guardado; há uma comparação feita a cada desenho — o dado derivado da Parte
13, na escala de um cartão.

A parte escolhida à mão desde o início **nunca** tem "Trocado por você":
não havia sugestão para trocar.

### A data mudou: "Sugerida para outra data"

Se o dono sugere para 14/10 e depois muda a data para 21/10, as duplas
continuam na tela — elas são dele agora, e apagá-las seria destruir
trabalho. Mas as etiquetas foram calculadas para 14/10. Em 21/10 a conta
seria outra, e a ausência de etiqueta precisa querer dizer "conferi" — a
lição do silêncio da Parte 15. Então as etiquetas saem, as recusas são
esquecidas, e o cartão ganha a linha neutra: "Sugerida para outra data.
Peça Outra sugestão para conferir."

É uma linha **neutra**, e não uma etiqueta, porque não é regra afrouxada: é
um fato sobre a sugestão. A mutação P16, "data nova mantem a sugestao", é
a tela ignorando a troca de data.

### Um pedido por vez, com o botão inerte, e não desabilitado

Enquanto uma sugestão está no ar, Preencher e todos os "Outra sugestão"
ficam inertes. É a proteção contra o duplo toque — duas respostas chegando
em ordem trocada — e dura menos de um segundo.

Inerte com `aria-disabled`, e **não** com `disabled`. O comentário de
`BotaoOcupavel` diz a razão, que é das que só quem navega por teclado
percebe: com `disabled`, o botão que tem o foco o perde no instante do
toque, e o foco cai no topo da página. Quem usa leitor de tela tocaria em
Preencher e se veria de volta ao começo, sem saber o que aconteceu. Com
`aria-disabled`, o botão continua focável, anuncia que está indisponível, e
o `onClick` simplesmente não faz nada:

```tsx
onClick={() => {
  if (!inerte) aoTocar();
}}
```

O rótulo muda para "Preenchendo…" ou "Sugerindo…", e o botão fica na
largura do maior dos dois rótulos, para não crescer ao mudar. E há uma
espera mínima de 300 ms, `ESPERA_MINIMA`: com o servidor no mesmo
computador, a resposta chega em poucos milissegundos, e o "Preenchendo…"
piscaria por um instante. Um pisca não informa nada; 300 ms é tempo de o
olho registrar que algo aconteceu.

Quando a resposta chega, duas perguntas decidem o que fazer com ela, pelo
conceito do garçom. Se houve um **recomeço** — salvar ou apagar a semana —,
ela é descartada em silêncio: dizer "a semana mudou" logo abaixo de "Semana
registrada" confundiria. Se houve uma **edição**, ela é descartada com uma
frase: "A semana mudou enquanto o Mii sugeria. Toque de novo para sugerir."
As mutações P7 ("resposta velha aplicada") e F4 ("salvar mostra semana
mudou") são as duas perguntas desligadas.

### Um anúncio por gesto: o leitor de tela na sugestão

Na Parte 15, a etiqueta de par repetido morava numa região viva
(`role="status"`), para ser anunciada quando aparecesse. Com a sugestão,
isso vira um problema: um Preencher de quatro partes faria **quatro**
regiões anunciarem ao mesmo tempo, e o leitor de tela as atropelaria — a
pessoa ouviria pedaços de quatro frases, ou só a última.

A solução separa os dois tipos de gesto. **Preencher tem um anúncio só**: o
resumo, numa região ao lado do botão, montado por `resumoDoPreencher` — "Sugestões
para as partes 1, 2 e 4. A Parte 2 tem observações. A Parte 3 ficou sem
sugestão; escolha as irmãs à mão." As etiquetas nos cartões viraram
conteúdo comum, e não região viva. Quem quer os detalhes vai ao cartão, e o
foco ajuda: depois de Preencher, ele vai para o **título da primeira parte
sugerida**, porque Preencher fica embaixo das partes e o resultado está em
cima.

**Os gestos num cartão têm a região do cartão**: Outra sugestão, a primeira
troca à mão numa parte sugerida, o par que passa a se repetir numa troca. O
anúncio de Outra sugestão diz a dupla e as observações, e, quando não há
nenhuma, diz "sem observações" — para quem não vê saber que a ausência de
etiqueta é resultado, e não silêncio. Depois de Outra sugestão, o foco
**fica no botão**: o que mudou está logo acima dele, e o dono provavelmente
vai querer tocar de novo.

Como essa região se comporta foi o que a revisão do front mais corrigiu, e
está nas armadilhas.

## Os experimentos

Nenhum experimento desta parte consultou o banco. Os testes de rota criam
as próprias pessoas e nunca imprimem os ids escolhidos; as medições de
custo e de tamanho usam pessoas sintéticas.

### 1. As regras novas, pelo nome dos testes

A suíte do rodízio, rodada para este capítulo, com os testes que esta parte
acrescentou:

```
$ docker compose exec -T api pytest -v -p no:cacheprovider tests/test_rodizio.py
collecting ... collected 60 items
…
tests/test_rodizio.py::test_com_a_principal_escolhida_a_sugestao_completa_so_a_ajudante PASSED [ 45%]
tests/test_rodizio.py::test_com_a_ajudante_escolhida_a_sugestao_completa_so_a_principal PASSED [ 46%]
tests/test_rodizio.py::test_a_escolha_do_dono_nao_passa_pelas_regras_duras PASSED [ 48%]
tests/test_rodizio.py::test_as_etiquetas_falam_so_de_quem_o_sistema_escolheu PASSED [ 50%]
tests/test_rodizio.py::test_outra_sugestao_evita_as_duplas_recusadas PASSED [ 51%]
tests/test_rodizio.py::test_recusadas_ficam_de_fora_ate_no_beco_sem_saida PASSED [ 53%]
tests/test_rodizio.py::test_na_semana_quem_o_dono_escolheu_noutra_parte_esta_ocupada PASSED [ 55%]
tests/test_rodizio.py::test_com_as_duas_escolhidas_a_dupla_volta_como_esta PASSED [ 56%]
tests/test_rodizio.py::test_com_a_principal_escolhida_a_recusa_pode_nao_deixar_dupla PASSED [ 58%]
tests/test_rodizio.py::test_com_a_principal_escolhida_o_beco_repete_e_so_acusa_o_par PASSED [ 60%]
tests/test_rodizio.py::test_desativada_escolhida_como_ajudante_tambem_vale PASSED [ 61%]
tests/test_rodizio.py::test_quem_o_dono_escolheu_vale_mesmo_se_tambem_vier_como_ocupada PASSED [ 63%]
tests/test_rodizio.py::test_na_semana_a_desativada_escolhida_fica_ocupada_para_as_outras PASSED [ 65%]
tests/test_rodizio.py::test_parte_a_completar_sem_tipo_e_erro_de_quem_chamou PASSED [ 66%]
tests/test_rodizio.py::test_na_semana_a_parte_recusada_leva_o_evitar PASSED [ 68%]
…
tests/test_rodizio.py::test_a_sugestao_completa_as_partes_e_mantem_as_escolhidas PASSED [ 86%]
tests/test_rodizio.py::test_a_sugestao_ouve_a_recusa PASSED              [ 88%]
tests/test_rodizio.py::test_sugerir_e_so_para_quem_monta_a_escala PASSED [ 90%]
tests/test_rodizio.py::test_sugerir_sem_csrf_ou_sem_sessao_e_recusado PASSED [ 91%]
tests/test_rodizio.py::test_pedido_de_sugestao_invalido_e_recusado PASSED [ 93%]
tests/test_rodizio.py::test_o_maior_pedido_de_sugestao_cabe_no_teto_de_corpo PASSED [ 95%]
tests/test_rodizio.py::test_a_sugestao_deixa_de_fora_a_semana_em_edicao PASSED [ 96%]
tests/test_rodizio.py::test_a_parte_completa_nao_precisa_de_tipo_e_as_ocupadas_ficam_de_fora PASSED [ 98%]
tests/test_rodizio.py::test_a_rota_repassa_as_ocupadas_ao_motor PASSED   [100%]

============================== 60 passed in 2.60s ==============================
```

Eram 36 testes no arquivo no fim da Parte 15; são 60. Lidos de cima para
baixo, os quinze do meio são a tabela "a escolha do dono e a escolha do
sistema" reescrita como afirmações — inclusive a linha que ninguém
escreveria em prosa, "quem o dono escolheu vale mesmo se também vier como
ocupada": a tela pode mandar a mesma irmã como fixa de uma parte e como
ocupada, e a fixa ganha.

### 2. A rota, sem sessão

```
$ curl -s -i -X POST http://localhost:8000/api/sugestao -H 'Content-Type: application/json' -d '{"data":"2999-03-20","partes":[{"tipo_de_parte_id":1}]}'
HTTP/1.1 401 Unauthorized
date: Wed, 30 Sep 2026 13:56:33 GMT
server: uvicorn
cache-control: no-store
content-length: 28
content-type: application/json

{"detail":"nao_autenticado"}
```

É `401`, e não `403` de CSRF, embora o pedido também não leve o cabeçalho
de CSRF. Quem não entrou não descobre nem que a rota exige administrador,
nem que exige CSRF — a mesma ordem que o experimento 8 da Parte 15 mostrou
com o `sem`. Com sessão de quem só consulta, a resposta seria `403`, e o
teste `test_sugerir_e_so_para_quem_monta_a_escala` confere o **motivo** no
corpo, e não só o status: sem CSRF também daria `403`, e só o `detail` diz
qual defesa agiu.

### 3. O maior pedido, medido

O teste do teto garante que o pedido cabe. Quanto sobra, e quanto custa
cada recusa, perguntado ao próprio Python do container, no formato do
teste:

```
$ docker compose exec -T api python - < medir.py
teto do corpo: 4096 bytes
 0 recusas: 1985 bytes
30 recusas: 3334 bytes
31 recusas: 3379 bytes
40 recusas: 3784 bytes
cada recusa: 45 bytes
```

Duas leituras. A primeira: metade do teto já vai embora sem recusa
nenhuma, só com as vinte partes e as quarenta ocupadas no formato real —
por isso o teste insiste no `"evitar":[]` de cada parte. A segunda: trinta
não é o máximo que caberia; ficam 762 bytes de folga. O número é redondo e
tem margem, e quem diz se a margem ainda existe é o teste, que monta esse
pedido a cada rodada. Se um dia o teto baixar, ou o pedido ganhar um campo,
é ele que falha — e não um dono que tocou trinta vezes em "Outra sugestão"
e recebeu um `413`.

### 4. O custo do pior caso

A pendência de auditoria da Parte 15 dizia que o beco era quadrático e
pedia medida antes de confiar. A medição foi feita com pessoas sintéticas,
sem banco, com todos os pares direcionados já feitos — o beco em todas as
vinte partes:

```
46 pessoas, 2070 pares, 20 partes no beco: 23 ms
100 pessoas, 9900 pares, 20 partes no beco: 159 ms
```

2070 é 46 × 45, e 9900 é 100 × 99: todos os pares possíveis. O cadastro
pouco mais que dobra, os pares quase quintuplicam, e o tempo sobe umas sete
vezes — a curva de uma conta quadrática, como a Parte 15 previa. Com o
tamanho da congregação de hoje, o pior caso inteiro custa menos de um
décimo da espera mínima de 300 ms do botão. Com cem pessoas, ainda cabe
dentro dela. É o que fecha
a pendência: o custo agora é um número, e não uma suspeita.

### 5. As mutações do backend

O método das partes anteriores, com as regras novas. A rodada final, com o
número de testes que cada mutação derrubou — e, na primeira linha, uma
coisa nova, explicada nas armadilhas:

```
B0 CONTROLE sem mutacao: ESCAPOU (0)
25 escolha do dono passa por regra dura: PEGA (1)
26 desativada escolhida fica de fora: PEGA (3)
27 recusa ignorada no inedito: PEGA (5)
28 recusa ignorada no beco: PEGA (2)
29 fora da ordem acusa a escolha: PEGA (1)
30 repetiu acusa a escolha: PEGA (2)
31 escolhidas noutra parte livres: PEGA (1)
32 rota aceita pessoa inexistente: PEGA (1)
33 rota aceita tipo inexistente: PEGA (1)
34 recusas sem teto: PEGA (1)
35 rota sem o sem: PEGA (1)
37 rota exige so sessao: PEGA (2)
38 dois fixos quebram: PEGA (4)
39 sem tipo vira sem dupla: PEGA (1)
40 completa ocupa de novo e entra no rascunho: PEGA (4)
41 ocupadas do pedido ignoradas: ESCAPOU (0)
```

A 41 escapou, e depois do teste com espião contado nas armadilhas:

```
41 ocupadas do pedido ignoradas: PEGA
```

A linha `B0` é a **rodada de controle**: a suíte rodada contra uma cópia
sem mutação nenhuma. Ela **tem** de dar `ESCAPOU (0)` — se desse outra
coisa, a suíte estaria falhando sozinha, e todo "PEGA" da lista seria
suspeito. Ela entrou nesta parte depois de o próprio script de mutações
mentir duas vezes, e as duas histórias são armadilhas do capítulo.

A 38, "dois fixos quebram", é a correção de um defeito que chegou a
existir, e também tem história própria.

A 40 merece desconfiança, e foi ela que revelou o último guarda duplicado
desta parte. Ela trocava `if sugestao is not None and not parte.completa:`
por `... and False:`. O nome promete testar "a parte completa não ocupa de
novo", mas a mutação desligava a ocupação de **todas** as partes
sugeridas, e por isso quatro testes caíram. O `and not parte.completa`, que
era o alvo, nunca foi testado, e não tinha como ser. Numa parte completa, as
duas irmãs já estão ocupadas desde o começo do `sugerir_semana`, então
ocupá-las de novo e pôr a dupla no rascunho não muda resultado nenhum. A
condição saiu, e o código agora diz isso num comentário. A lição é a mesma
da armadilha dos guardas duplicados, vista do outro lado: **uma mutação que
pega não prova a regra do nome dela; prova só a linha que ela mudou.** Vale
ler o que a mutação faz, e não só o rótulo.

### 6. As mutações do front

A mesma coisa na tela, com a rodada de controle de novo na primeira linha.
Desta vez, o número entre parênteses é o de **testes** que falharam,
contados pelas linhas `×` da saída do Vitest — e não o de arquivos, como o
experimento 11 da Parte 15 avisava:

```
P0 CONTROLE: sem mutacao: ESCAPOU (0)
P1 preencher sobrescreve o escolhido: PEGA (1)
P2 falta de tipo nao bloqueia: PEGA (1)
P3 falta de data nao bloqueia: PEGA (1)
P4 nada a preencher calado: PEGA (1)
P5 foco nao vai a parte sugerida: PEGA (1)
P6 sem resumo: PEGA (1)
P7 resposta velha aplicada: PEGA (1)
P8 botao nao fica inerte: PEGA (1)
P9 sem aria-disabled: PEGA (1)
P10 sem Trocado por voce: PEGA (1)
P11 troca da ajudante ignorada: PEGA (1)
P12 par repetido em dobro: PEGA (1)
P13 outra nao recusa a atual: PEGA (6)
P14 sem outra apaga a dupla: PEGA (2)
P15 outra calada para o leitor: PEGA (2)
P16 data nova mantem a sugestao: PEGA (1)
P17 outra sem ocupadas: PEGA (1)
P18 tipo novo mantem recusas: PEGA (1)
P19 destaque no campo escolhido: PEGA (1)
P20 erro da sugestao calado: PEGA (1)
P21 etiqueta desconhecida vira texto: PEGA (2)
F1 recarga dos pares anuncia de novo: PEGA (1)
F2 anuncio velho fica: PEGA (1)
F3 recusa empilhada: PEGA (1)
F4 salvar mostra semana mudou: PEGA (1)
F5 destaque recria o campo: PEGA (1)
F6 erro velho apaga a lista de irmas: PEGA (1)
```

As `P` são as mutações pensadas junto com a spec; as `F` vieram depois,
uma para cada correção que a revisão do `revisor-front` pediu. A P13, "outra
nao recusa a atual", derruba seis testes, e faz sentido: quase todo teste de
Outra sugestão depende de o botão não devolver a mesma dupla. A P9, "sem
aria-disabled", é a decisão do botão inerte com prova: um teste confere o
`aria-disabled` no botão enquanto o pedido está no ar.

### 7. A tela, pelos nomes dos testes

Os testes da sugestão, na tela e nas funções puras de `sugestao.ts`:

```
$ docker compose exec -T -e NO_COLOR=1 front npx vitest run --reporter=verbose src/telas/Semana.test.tsx src/sugestao.test.ts src/telas/Irmas.test.tsx | grep …
 ✓ src/sugestao.test.ts > as etiquetas > saem na ordem de severidade, sem repetir, com Trocado por você por último 3ms
 ✓ src/sugestao.test.ts > as etiquetas > um código desconhecido não vira etiqueta, e fica registrado 2ms
 ✓ src/sugestao.test.ts > o resumo do Preencher > com uma parte 1ms
 ✓ src/sugestao.test.ts > o resumo do Preencher > com várias, dizendo quais têm observações e quais ficaram sem sugestão 0ms
 ✓ src/sugestao.test.ts > o resumo do Preencher > no plural, também para as observações e para quem ficou sem 0ms
 ✓ src/sugestao.test.ts > o anúncio de Outra sugestão > diz a dupla e as observações 0ms
 ✓ src/sugestao.test.ts > o anúncio de Outra sugestão > diz quando não há observação, para o silêncio não parecer falta de resposta 0ms
 ✓ src/sugestao.test.ts > as recusas no teto > cabendo, vão todas 1ms
 ✓ src/sugestao.test.ts > as recusas no teto > não cabendo, ficam as mais recentes de cada parte, até o teto 0ms
 ✓ src/telas/Irmas.test.tsx > a lista > um erro atrasado de um pedido antigo não apaga a lista que já chegou 92ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > completa o que está em branco, mantém o que foi escolhido e leva o foco à primeira sugerida 541ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > sem data ou sem tipo, não sugere nada e leva o foco ao que falta 120ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > com tudo escolhido, diz que não há o que preencher 177ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > as etiquetas valem para a dupla sugerida; trocar vira Trocado por você, e voltar as devolve 514ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > o par repetido da sugestão aparece uma vez só 479ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > Outra sugestão troca a dupla, evita a recusada e deixa o foco no botão 780ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > Outra sugestão respeita quem está nas outras partes, mesmo pela metade 840ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > trocar o tipo esquece as duplas recusadas: eram para outra parte 826ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > recarregar os pares ao trocar a data não faz os cartões anunciarem de novo 215ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > o anúncio de uma parte sai na próxima mudança dela 793ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > tocar de novo depois de não haver outra dupla não repete a recusa 779ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > salvar com uma sugestão no ar descarta a resposta em silêncio 439ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > o destaque da sugestão não tira o foco de quem está no campo 776ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > quando não há outra dupla, a que estava fica e a parte diz por quê 762ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > se a sugestão falha, diz isso e o formulário segue à mão 207ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > um pedido por vez, e a resposta que chega depois de uma mudança é descartada 430ms
 ✓ src/telas/Semana.test.tsx > a sugestão de duplas > trocar a data depois de sugerir tira as etiquetas e diz que a sugestão era de outra data 482ms
```

A proporção da Parte 15 se repete, mais forte. Dos dezessete testes da
tela, poucos descrevem o caminho feliz; a maioria é sobre o que
acontece **entre** duas coisas — a resposta que chega depois da mudança, o
salvar com a sugestão no ar, a data trocada depois de sugerir, o anúncio que
precisa sair, o foco que não pode ser roubado. Numa tela que conversa com o
servidor enquanto o dono continua mexendo nela, é aí que mora o trabalho. E
repare no `-e NO_COLOR=1` do comando: a razão dele é a terceira armadilha
do capítulo.

### 8. As suítes inteiras

O front, rodado para este capítulo:

```
$ docker compose exec -T front npm run teste
…
 Test Files  9 passed (9)
      Tests  126 passed (126)
```

O lint e os tipos das duas pontas, também rodados agora:

```
$ docker compose exec -T api sh -c 'ruff check . && mypy'
All checks passed!
Success: no issues found in 32 source files

$ docker compose exec -T front sh -c 'npm run verificar && npx tsc --noEmit && echo tsc: ok'

> verificar
> biome check src

Checked 50 files in 543ms. No fixes applied.
tsc: ok
```

A suíte inteira do backend, rodada durante a implementação, terminou em
`211 passed`. Eram 187 no fim da Parte 15, e 99 testes no front; a
sugestão trouxe 24 e 27, respectivamente.

## Armadilhas desta parte

Esta parte teve duas revisões de código — backend e front —, 43 mutações e
duas rodadas de controle. Quase tudo o que segue foi achado por uma delas,
e três das armadilhas não são do Mii: são do instrumento que media o Mii.

**Os dois fixos derrubavam a sugestão.** Achado pelo `revisor-backend`. Com
a principal **e** a ajudante escolhidas, não havia o que sugerir — mas a
primeira versão seguia o caminho de sempre: a função `pode()` só aceitava as
duas fixas, a primeira passada as encontrava, e `_montar` ia calcular as
etiquetas. "As etiquetas falam só de quem o sistema escolheu" filtrava as
duas para fora, e o `max()` recebia uma sequência vazia. Reproduzido numa
cópia sem a correção:

```
  File "/tmp/m/app/rodizio.py", line 403, in _montar
    altura = max(self._data_na_fila(p) for p in sugeridas)
ValueError: max() iterable argument is empty
```

Não é um caso raro. `sugerir_semana` passa **toda** parte por `sugerir`,
inclusive as completas, e Preencher manda a semana inteira. Uma semana com
uma dupla escolhida e uma parte em branco — o uso que a decisão "Preencher
mantém o escolhido" existe para servir — era um `500`. Para este capítulo,
uma cópia do código de hoje, sem o retorno antecipado, recebeu exatamente
essa semana — quatro irmãs e duas partes, a primeira completa — e deu o
mesmo `ValueError`. Com a correção:

```
$ docker compose exec -T api python - < crash.py
[Sugestao(principal_id=1, ajudante_id=2, etiquetas=()), Sugestao(principal_id=3, ajudante_id=4, etiquetas=())]
```

A correção é um retorno antecipado, no começo de `sugerir`: com as duas
fixas, a dupla volta como está, sem etiqueta. O que ensina é **como** o
defeito nasceu. As duas regras — "as fixas passam direto" e "as etiquetas
só falam das sugeridas" — estavam certas, cada uma com o seu teste. O
defeito morava no encontro delas, no único caso em que a segunda filtra
**tudo**. Uma função que agrega (`max`, `min`, a média) precisa de resposta
para a lista vazia, e a pergunta a fazer, a cada filtro antes dela, é "este
filtro pode deixar nada?". A mutação 38 é o retorno tirado, e quatro testes
a pegam.

**A mutação que "escapou" porque o código nem rodava.** É a falha
silenciosa da parte, e ela é da medição. Na rodada do backend, a mutação 31
apagava uma linha inteira de dentro de um `for` — o `fora.update` que ocupa
as fixas. O `for` ficou sem corpo, e o arquivo ficou com erro de
indentação. O pytest não conseguiu nem importar o módulo: acusou **erro de
coleta**, e não rodou teste nenhum. O script, que contava as linhas
`FAILED`, não achou nenhuma, e reportou:

```
31 escolhidas noutra parte livres: ESCAPOU (0)
```

Um "ESCAPOU" mentiroso. A mutação estava sendo pega da forma mais
barulhenta possível — nada funcionava — e o contador lia o barulho como
silêncio, porque só sabia reconhecer um tipo de falha. A correção foi
dupla: apagar uma linha passou a significar trocá-la por `pass`, que mantém
o `for` válido; e, antes de rodar a suíte, o script passou a verificar que o
código mutado **importa**. É o "falhar fechado" aplicado ao instrumento: um
contador que não achou falha precisa provar que a suíte rodou, antes de
dizer que ela passou.

**O contador do front que marcava tudo como escapado.** Na primeira rodada
do front, as 21 mutações deram `ESCAPOU (0)`. Todas. A tentação é
concluir que a suíte da tela não prestava; a conclusão certa é a outra —
**um resultado 100% "escapou" é sinal de defeito na medição**, e não na
suíte. O script contava os testes que falharam com a expressão `^\s*×`, e o
Vitest escreve códigos de cor ANSI **antes** do `×`. A linha começava com um
caractere de controle, e a expressão nunca casava.

O defeito é fácil de ver de novo, com as linhas `✓` de uma rodada que
passa, rodada para este capítulo:

```
$ docker compose exec -T front npm run teste > vitest.txt
$ grep -cE '^\s*✓' vitest.txt
0
$ sed 's/\x1b\[[0-9;]*m//g' vitest.txt | grep -cE '^\s*✓'
32
$ grep -m1 'trocar a data depois' vitest.txt | cat -v
     ^[[33m^[[2mM-bM-^\M-^S^[[22m^[[39m trocar a data depois de sugerir tira as etiquetas e diz que a sugestão era de outra data^[[33m 480^[[2mms^[[22m^[[39m
```

Zero contra 32 (o relator padrão lista só parte dos testes; o que importa é
o zero). O `cat -v` mostra o que o olho não vê no terminal: `^[[33m^[[2m`,
os códigos de amarelo e de esmaecido, antes do `✓` — que o `cat -v`
escreve como os três bytes do UTF-8, `M-bM-^\M-^S`. O terminal os
interpreta e mostra só a cor; o `grep` os vê como texto, e a linha não
começa com espaço.

A correção foi tirar os códigos antes de contar — o `sed` acima — e
acrescentar a **rodada de controle**, a `P0` do experimento 6, que roda a
suíte sem mutação e **tem** de dar zero. Com o contador quebrado, o
controle teria dado zero também, e não teria acusado nada; o que ele pega
é o defeito inverso, a suíte que falha sozinha. O que pegou o contador
quebrado foi olhar para o 100% e desconfiar. As duas provas se completam:
o controle mostra que a suíte limpa passa, e cada "PEGA" mostra que o
contador enxerga uma falha — um contador que nunca diz "PEGA" não provou
que sabe dizer.

Antes disso, houve um tropeço menor no mesmo instrumento. O script
verificava a sintaxe do código mutado — a lição do backend — com o
`esbuild` ou o `typescript`, carregados por `require`. Nenhum dos dois
carregou por `require` no container: o Vite 8 usa o **rolldown**. A
checagem acabou feita com
`rolldown/parseAst`, o analisador que o próprio Vite usa. Perguntar à
ferramenta o que ela tem, e não supor, vale também para o script que mede
os testes.

> **O instrumento de medição é código, e tem defeitos de código.** Um
> contador que só reconhece um formato de falha lê erro como sucesso. Um
> resultado uniforme demais — tudo pego, tudo escapado — pede que se olhe o
> instrumento antes do objeto. E uma rodada de controle, que tem resposta
> conhecida, é o jeito barato de saber se a régua está no zero.

**Guardas duplicados, de novo.** A lição "duas checagens para o mesmo caso,
e o teste só prova uma" apareceu na Parte 15 e voltou duas vezes nesta. No
backend, a primeira versão de `sugerir_semana` punha a dupla completa no
rascunho, como fazia com as sugeridas. Mas as duas irmãs dela já estavam
ocupadas desde o começo, pelo laço das fixas — uma dupla com as duas
ocupadas não tem como ser sugerida de novo, e o rascunho nunca fazia
diferença. No front, "um pedido por vez" existia no botão, que fica inerte,
**e** no começo de `preencher()` e de `outraSugestao()`, que conferiam se
havia pedido no ar. O botão inerte não deixa a função ser chamada; a
conferência dentro dela nunca disparava.

Os dois saíram, e os comentários dizem por quê:

```ts
// "Um pedido por vez" mora no botão, que fica inerte enquanto um pedido
// está no ar. Checar de novo aqui seria um segundo guarda que nenhum
// teste distinguiria do primeiro.
```

Parece o contrário de "defesa em profundidade", e não é. Defesa em
profundidade são camadas que param ataques **diferentes** — o `CHECK` do
banco pega o script que não passa pela API. Duas checagens da mesma
condição no mesmo caminho não são duas camadas; são uma, escrita duas
vezes, e a que sobra não tem prova de que funciona. Se o teste passa com
as duas, passa com qualquer uma, e ninguém sabe qual está segurando.

**O nome acessível "Outra sugestãopara a Parte 1".** O botão Outra sugestão
aparece em cada parte, e o leitor de tela precisa distinguir um do outro.
O rótulo visível é "Outra sugestão"; o complemento "para a Parte 1" vai
num trecho só para leitor de tela. A primeira versão pôs o espaço **dentro**
do trecho: `<span> para a Parte 1</span>`. E o nome calculado saía "Outra sugestãopara a Parte 1".

O cálculo do nome acessível junta o texto de cada elemento e **apara** as
pontas de cada um. O espaço no começo do trecho sumia na aparação, e as
duas palavras colavam. A correção pôs o espaço fora, entre os dois:

```tsx
{rotulo}
{paraLeitor && (
  <>
    {" "}
    <span className={estilo.soLeitor}>{paraLeitor}</span>
  </>
)}
```

Visualmente, nada mudava — o trecho é invisível. Só o leitor de tela
ouviria uma palavra inventada, e só quem procura o botão pelo nome — o
leitor de tela, e os testes da tela, que buscam pelo papel e pelo nome —
encontra a diferença.

**O teste intermitente de Irmãs era um defeito real.** Durante a parte, um
teste da tela Irmãs — que esta parte nem tocava — falhou duas vezes em
cerca de doze rodadas da suíte inteira, e **nunca** rodando sozinho. O caso
foi registrado como pendência, com uma decisão explícita: não chutar
correção sem ver a mensagem de erro. Uma falha intermitente convida a um
`waitFor` com prazo maior, e um prazo maior esconderia o defeito sem
explicá-lo.

Quem achou a causa não foi uma rodada a mais; foi a **leitura** do código,
na revisão do front. Em modo estrito, o React monta a tela duas vezes na
abertura, e a lista de irmãs era pedida duas vezes. Se o primeiro pedido
falhasse **atrasado** — depois de o dono tocar em "Tentar de novo" e de a
lista do pedido novo já ter chegado —, o erro velho trocava a lista por
"não foi possível carregar". Por que só na suíte inteira não ficou
medido; o que ficou provado é a ordem de eventos que faz falhar.

A correção numera os pedidos, e só a resposta do último vale:

```ts
const este = ++ultimoPedido.current;
...
if (este !== ultimoPedido.current) return;
```

E o teste novo não espera a sorte: ele **segura** a primeira resposta, deixa
a segunda chegar, e só então solta a primeira, com erro. Sem a correção,
ele falha sempre, e não duas vezes em doze:

```
1 failed | 24 passed
```

Com ela, passa. É a mutação F6 do experimento 6.

> **Um teste intermitente é, até prova em contrário, um defeito
> intermitente.** Quase sempre é uma corrida, e a corrida existe também em
> produção, só que mais rara. Não chutar a correção foi certo; o que achou
> a causa foi ler o código perguntando "que ordem de eventos faria isto
> falhar?". E o teste que prova a correção é o que **força** essa ordem — o
> teste que para o tempo, da Parte 15.

**Três achados do `revisor-front`, todos sobre o leitor de tela e o foco.**
Nenhum deles aparecia para quem olha a tela.

O primeiro era uma **avalanche de anúncios**. Ao trocar a data, os pares
são pedidos de novo. Enquanto não chegam, a conferência fica pendente, e a
etiqueta de par repetido de toda parte escolhida à mão sai; quando chegam,
volta. A primeira versão da região de cada cartão anunciava quando as
etiquetas mudavam — e cada cartão com par repetido anunciava ao mesmo
tempo, a avalanche que a spec proíbe, sem o dono ter tocado em nada. A
correção compara **a dupla** (tipo, principal e ajudante), e não as
etiquetas: só se anuncia o que veio de um gesto do dono naquela parte. Uma
recarga de dados não é gesto.

O segundo era o **destaque que roubava o foco**. O destaque passageiro
recomeçava a animação trocando a `key` do `<select>` — o jeito mais curto,
em React, de recomeçar uma animação CSS. Mas uma `key` nova **recria** o
elemento, e quem estivesse com o foco no campo o perdia no instante em que
a sugestão chegava. A correção tira e repõe a classe no mesmo elemento, com
um truque que também pede explicação:

```ts
elemento.classList.remove(classe);
// Ler a largura obriga o navegador a notar que a classe saiu; sem
// isso, tirar e repor no mesmo instante não recomeçaria a animação.
elemento.getBoundingClientRect();
elemento.classList.add(classe);
```

O terceiro era o **anúncio que nunca saía**. A região de um cartão
guardava o último texto — "Parte 2: Irmã Bravo com Irmã Delta, sem
observações." — até o próximo anúncio. Quem navega pelo modo de leitura,
linha a linha, e não só ouve os anúncios, encontraria esse texto lá depois
de o dono trocar a ajudante — e falso. A correção apaga o anúncio na
próxima mudança da dupla, se ela não trouxer outro.

As três são as mutações F1, F5 e F2. O padrão comum é o da Parte 15: a
revisão lida por gente achou comportamentos que nenhuma das 21 mutações
planejadas tocava, porque ninguém tinha imaginado quebrá-los.

**Testes que não viam o efeito por causa dos dados reais.** Os testes de
rota rodam contra o banco de desenvolvimento, e o banco de desenvolvimento
tem as irmãs de verdade. Com o histórico zerado na Parte 15, elas estão
**todas no topo da fila**, empatadas. Um teste que cria uma pessoa de teste,
a marca como ocupada, e confere que ela não foi sugerida, passa com
ocupadas ou sem ocupadas: a pessoa de teste, cadastrada com um nome
qualquer, quase nunca seria a escolhida de qualquer jeito, entre dezenas de
irmãs reais na frente dela. O efeito era invisível na resposta.

A mutação 41, que fazia a rota ignorar as `ocupadas` do pedido, escapou por
isso — e o `sem`, que deixa a data em edição de fora, tinha o mesmo
problema. A correção não foi tentar prever quem a sugestão escolheria entre
as irmãs reais, o que exigiria olhar para elas; foi conferir **a chamada**,
e não a resposta. Pelo `monkeypatch`, um espião se põe no lugar da função
que a rota chama, registra os argumentos e chama a original. Para o `sem`,
o espião é `rodizio.carregar`, que precisa receber a data do pedido; para
as ocupadas, é `Rodizio.sugerir_semana`:

```python
def espiao(self: Rodizio, partes: Any, ocupadas: Any = ()) -> list[Any]:
    recebidas.append(list(ocupadas))
    return original(self, partes, ocupadas)
```

e o teste termina em `assert recebidas == [[z]]`: a pessoa ocupada no
pedido chegou à regra. Com o espião, a mutação 41 foi pega. E há um bônus de privacidade que o
arquivo registra no cabeçalho da seção: os testes conferem as garantias — o
que o dono escolheu fica, ninguém se repete, a recusa é ouvida — e **nunca
imprimem os ids escolhidos**. Um id escolhido entre as irmãs reais é o
começo de um dado pessoal.

> **Quando o ambiente do teste esconde o efeito, teste a causa.** Conferir
> a resposta prova o comportamento de ponta a ponta, mas só se o cenário
> deixar o efeito aparecer. Quando os dados não são seus, conferir que a
> rota passou o parâmetro certo para a regra — que tem os próprios testes,
> puros — é a prova que sobra, e é suficiente.

### i) O teste que passava por causa das irmãs de verdade

A armadilha anterior tinha um avesso, e ele só apareceu na esteira. Com
tudo verde aqui (`211 passed`), o pull request abriu, e o job do backend
falhou:

```
tests/test_rodizio.py::test_a_sugestao_completa_as_partes_e_mantem_as_escolhidas FAILED [ 80%]
tests/test_rodizio.py::test_a_parte_completa_nao_precisa_de_tipo_e_as_ocupadas_ficam_de_fora FAILED [ 83%]
>       assert com_principal["principal_id"] == z
E       TypeError: 'NoneType' object is not subscriptable
======================== 2 failed, 209 passed in 16.77s ========================
```

A sugestão devolveu `None`, e estava certa. Os dois testes criavam três
pessoas, punham duas numa parte completa, fixavam a terceira noutra e
pediam uma terceira parte vazia. Faltava gente para fechar as duplas. No
banco de dev, as 44 irmãs de verdade completavam o que faltava, e os testes
passavam sem que ninguém percebesse. Na esteira, o banco nasce vazio e só
tem o que os testes criam, então o sistema fez o que devia: não inventou
dupla.

É o mesmo fato da armadilha anterior, visto do outro lado. Lá, os dados
reais **escondiam** um efeito que o teste queria ver. Aqui, eles
**supriam** algo que o teste precisava e não criava. Nos dois casos, o
teste dependia de dados que não eram dele. A correção foi uma fixture com
seis pessoas, o bastante para as duplas fecharem sozinhas, e o teste
passou a valer igual nos dois bancos.

> **Um teste que passa só no seu banco não é um teste; é uma coincidência
> que o seu banco sustenta.** É por isso que a esteira roda num banco
> vazio: ela é o único lugar em que "o teste cria o que usa" é verificado
> de verdade.

## As bordas que ficaram, e por que ficaram

**A ordem entre o foco e o resumo depois de Preencher, num aparelho de
verdade.** Preencher move o foco para o título da primeira parte sugerida
**e** escreve o resumo na região ao lado do botão. Os leitores de tela
decidem sozinhos o que ler primeiro quando as duas coisas acontecem juntas,
e um pode cortar o outro. Em jsdom, não há leitor de tela; a confirmação
fica para o TalkBack e o VoiceOver.

**O rascunho se perde se a sessão expirar.** O rascunho vive só na memória
da tela. Se a sessão expira no meio do trabalho, Preencher mostra "A sessão
expirou, e o Mii não conseguiu sugerir. Entre de novo para continuar." — e
entrar de novo recarrega a tela, sem as duplas. Guardar o rascunho no
navegador resolveria, e traria as perguntas de quanto tempo guardar e de
dados pessoais no `localStorage`. Fica para quando doer.

**Um rascunho feito do zero pode ser substituído sem aviso.** Se o dono
monta uma semana numa data em branco e depois muda a data para uma que já
tem registro, a semana gravada **reabre** e substitui as partes da tela.
Isso já acontecia desde a Parte 13; o que muda é o tamanho do que se perde,
porque agora pode ser um Preencher inteiro, com recusas. Um aviso antes de
substituir resolveria, e é uma decisão de interface a tomar com o dono.

**O custo, se o cadastro crescer muito.** O experimento 4 mostra 159 ms com
cem pessoas no pior caso. A conta é quadrática, então vale medir de novo se
o cadastro passar de umas 150 pessoas — o que, numa congregação só, e com
os irmãos entrando um dia, não é impossível.

**A mensagem de Outra sugestão depois de uma retentativa que falha.** Se a
fila ou os pares falham e o dono tenta de novo, os textos de erro
distinguem "atualizar" de "carregar". A mensagem de Outra sugestão, quando
aparece depois de uma dessas retentativas falhar, ainda não foi revista à
luz dessa distinção. É acabamento de texto, e ficou anotado para não se
perder.

## Em resumo

- **Duas telas para a mesma tarefa são regras mantidas em dobro.** A
  sugestão entrou em Registrar semana, que já era um rascunho que só grava
  ao salvar.
- **Sugerir é escrever a lápis.** A rota não grava nada; só "Salvar
  semana" passa a caneta — e o rótulo nomeia o efeito, e não a intenção.
- **A escolha do dono não passa pelas regras duras, e as etiquetas só
  falam de quem o sistema escolheu.** O sistema não bloqueia nem acusa o
  que declara ser direito do dono.
- **O rascunho pesa; a recusa exclui**, até no beco sem saída. Pedir outra
  e receber a mesma seria o sistema não ouvir.
- **O rodízio é sobre distância, e não sobre antes e depois.** Contar as
  semanas posteriores à data evita partes em semanas seguidas, e deixa fila,
  pares e sugestão concordando.
- **Erro de quem chama não é resultado.** Sem tipo, `ValueError` e `422` —
  e não "sem dupla", que o dono levaria a sério.
- **Teto de entrada se mede no formato real**, com um teste que monta o
  maior pedido; e custo quadrático se mede antes de confiar.
- **Uma resposta pertence ao momento em que foi pedida.** Contador de
  edições para saber se ela envelheceu; chave estável para saber de quem
  ela é.
- **Um anúncio por gesto.** O lote tem um resumo; o cartão fala do que o
  dono fez nele; uma recarga de dados não é gesto.
- Inerte com `aria-disabled`, e não `disabled`, para o foco não cair no
  topo; destaque tirando e repondo a classe, e não trocando a `key`.
- **O instrumento de medição é código.** Um contador que só reconhece um
  formato de falha lê erro como sucesso; 100% de qualquer coisa pede que se
  olhe a régua; a rodada de controle diz se ela está no zero.
- **Teste intermitente é defeito intermitente.** Não chute a correção; leia
  o código procurando a ordem de eventos, e escreva o teste que a força.
- Quando os dados do ambiente escondem o efeito, **teste a chamada**.
- Agregação sobre um filtro precisa de resposta para a lista vazia.

---

Anterior: [Parte 15 — As regras do rodízio](15-as-regras-do-rodizio.md)

Próximo, na ordem em que foi escrito: [Parte 10 — O backup (a parte local)](10-o-backup.md)

Próximo no roteiro: [Parte 18 — As ausências](18-as-ausencias.md)
