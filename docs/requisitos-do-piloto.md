# Requisitos do piloto

Levantados com o dono em 26/09/2026. Este documento descreve **o que o
piloto faz**, e é a referência para implementar a Fase 5. Onde ele
divergir do que está no `CLAUDE.md`, ele está certo — foi escrito depois,
a partir de perguntas diretas.

## O que o piloto é

Uma reprodução do que o dono já usa no Notion, **com a manutenção
resolvida**, mais o registro do que aconteceu em cada semana.

O que ele **não** faz: sugerir duplas. As regras de rodízio existem e
estão descritas no `CLAUDE.md`, mas a sugestão automática fica para
depois. No piloto, quem escolhe as duplas é o dono — o sistema registra.

A razão é boa: a sugestão precisa de histórico com data para funcionar
bem, e hoje esse histórico não existe. O piloto é o que passa a
produzi-lo.

## As entidades

### Irmã

| Campo | Observação |
| --- | --- |
| Nome | editável |
| Partes que pode fazer | uma ou mais das quatro, editável |
| Só ajudante | editável |
| Ativa | desativar tira da escala; **nunca se apaga** |

As quatro partes são: **Iniciando conversas**, **Cultivando o interesse**,
**Explicando suas crenças** e **Fazendo discípulos**.

**"Só ajudante" não tem restrição de parte.** Quem é só ajudante pode
ajudar em qualquer uma — a lista de partes do cadastro só faz sentido
para quem pode ser principal. Isso foi confirmado com o dono.

**A lista de partes restringe de verdade.** Uma irmã sem "Fazendo
discípulos" marcado nunca é sugerida como principal nessa parte, quando a
sugestão existir. É regra dura, como "só ajudante".

### Designação

Uma dupla numa parte, numa data.

| Campo |
| --- |
| Data |
| Tipo da parte |
| Principal |
| Ajudante |

**A chave estrangeira para irmã é `on delete restrict`.** Uma irmã que
aparece no histórico não pode ser apagada. A regra mora no banco de
propósito, para não depender de o código lembrar dela — é como já era na
versão anterior do projeto.

### O par, e a direção

**O par é direcionado**, e o Notion do dono já funciona assim. A página é
da irmã **como principal**, e os checkboxes são as possíveis ajudantes.
Marcar Ana na página da Clara significa "Clara foi principal, Ana foi
ajudante". A página da Ana é outra coisa.

**O par é por par, não por par e tipo de parte.** Se Clara já foi
principal com Ana em Iniciando conversas, essa direção não se repete em
parte nenhuma. Com mais de 30 irmãs, são mais de 870 pares direcionados
possíveis.

## As telas

### Cadastro de irmãs

Criar, editar e desativar. Todos os campos são editáveis depois.

### Página da irmã

Existe **apenas para quem pode ser principal**. Quem é só ajudante aparece
como checkbox nas páginas das outras, e não tem página própria.

> **Mudança de 30/09/2026.** Com as ausências, quem é só ajudante passou a
> ter uma **página mínima**: o cabeçalho, o Editar e as ausências dela. As
> ausências moram na página da irmã, e precisam morar no mesmo lugar para
> todas. O histórico daqui continua sendo o de principal, e não aparece
> para ela. Decisão do dono; o desenho está em `design-system.md`,
> "### Ausências".

Mostra:

- **Contagem de partes por tipo, apenas como principal.** Foi decisão
  explícita do dono: a contagem que interessa é a das partes que ela
  conduziu.
- **Última parte, com data e papel** — como principal ou como ajudante.
  Este campo começa vazio e se preenche conforme as semanas forem
  registradas, porque o Notion não guarda datas.
- **Só ajudante** e as partes que ela pode fazer.
- **A lista de todas as outras irmãs, com checkbox.** Marcado significa
  que essa direção já aconteceu.

**A lista se mantém sozinha.** Irmã nova aparece automaticamente em todas
as páginas e ganha a própria página com todas as outras. É a dor que o
piloto existe para resolver: no Notion, com 30 irmãs, cada nova exige
criar uma página com 30 checkboxes e acrescentar um checkbox em outras 30.

### Registrar a semana

Data, e uma ou mais partes. Para cada parte: o tipo, quem foi principal e
quem foi ajudante — **escolhidos pelo dono**, sem sugestão.

Ao salvar, três coisas acontecem sozinhas: o checkbox daquela direção
acende, a contagem da principal sobe, e "última parte" das duas atualiza.

## A carga inicial

O histórico vem do **export do Notion**, que traz os pares já
direcionados e a contagem por tipo. Um comando lê o arquivo e grava.

**O que o Notion não tem: datas.** Por isso os pares importados entram
sem data, e "última parte" fica vazia até a primeira semana ser
registrada. A fila do rodízio, quando existir, também só funcionará bem
depois de algum histórico com data acumular.

> O formato real do export precisa ser visto antes de escrever o
> importador. Não dá para supor a estrutura do arquivo.

## Regras confirmadas com o dono

- **Ninguém faz duas partes na mesma quarta**, seja como principal ou
  como ajudante. Sem exceção.
- **Quantas partes a semana tem varia.** O dono lê no Hourglass e informa
  — inclusive **qual tipo** cada dupla vai fazer.

## Duas correções ao que estava registrado

O levantamento contradisse duas afirmações do `CLAUDE.md`, que foram
corrigidas lá:

**O Notion já distingue quem foi principal.** O contexto do projeto
afirmava que "um checkbox não distingue A principal com B de B principal
com A" e apontava isso como a segunda dor do Notion. É falso: como a
página é da principal, o Notion do dono sempre foi direcionado. A dor real
era uma só — a manutenção quadrática. **Consequência boa: a carga inicial
nasce com direção e nada se perde.**

**Não existe "ciclo" como volta fechada.** O contexto falava em "o ciclo
atual", e um dos testes da versão anterior se chamava "o ciclo conta a
volta atual e quem ainda falta nela" — o que descreve uma volta que zera
quando todas fazem. O dono esclareceu que não é isso: é **apenas a fila,
ordenada por quem fez há mais tempo**, com quem nunca fez na frente. O
conceito de ciclo sai do modelo, e o que fica é mais simples.

## O que fica para depois do piloto

- A sugestão automática de duplas, com as regras de rodízio e as
  etiquetas de regra afrouxada.
- As mensagens para cada irmã.
- A tela "Montar a semana" com o rascunho que só é salvo ao confirmar.

Tudo isso está descrito no `CLAUDE.md` e continua valendo. O piloto é o
que produz o histórico de que essas partes precisam.
