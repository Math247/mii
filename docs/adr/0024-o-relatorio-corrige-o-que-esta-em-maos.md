# ADR 0024 — O Relatório corrige o que está em mãos ou pausado

**Estado:** aceita · **Data:** 12/10/2026 · **Amplia** o
[ADR 0021](0021-semana-fechada-casa-unica-e-o-papel-do-territorio.md) (o Relatório é o
lugar de corrigir a semana fechada) e **usa** o [ADR 0016](0016-fechar-a-semana.md) e o
[ADR 0023](0023-a-visita-vale-de-quarta-a-domingo.md)

## Contexto

O dono fechou a semana de 05/10/2026, a anterior à primeira visita de verdade, sem antes
conversar com os dirigentes sobre até onde cada território tinha ido. Todos ficaram como
"Continua", e o fechamento pausou para a visita os de quarta a domingo. Só que alguns
tinham terminado, e outros tinham avançado quadras.

Nada disso tinha conserto pela tela. A semana fechada recusa toda escrita com data, e o
"reabrir" ficou de fora no ADR 0021. O Relatório, que é o lugar das correções, só
corrigia o que já tinha sido terminado (Editar, Apagar). E o território pausado não
aparece em nenhum cartão da semana, então nem o lápis de "Até onde foi feito" chegava
até ele, embora o servidor já aceitasse a nota de um pausado.

## Decisão

**Corrigir pelo Relatório, e não reabrir a semana.** O dono escolheu entre os dois. Reabrir
só funcionaria com a última semana fechada e antes de a visita ligar, e teria de desfazer
as pausas para o fechamento ser refeito. A correção pelo Relatório vale para qualquer
semana, a qualquer momento, inclusive com a visita em andamento, e mantém a regra do ADR
0021: a semana fechada não se altera, a não ser pelo Relatório.

No cartão de cada território que está aberto agora (em mãos ou pausado), e só na visão do
mês atual, a mesma condição que já mostrava "Em mãos desde", cada atribuição aberta é
uma linha só: a etiqueta ("Em mãos desde", ou "Em espera para a visita desde") e um link
"Corrigir". As correções ficam escondidas atrás dele, porque um território pode ter duas
abertas, e com tudo à mostra o cartão ficava poluído e não se via o que era de qual (o
dono viu isso na primeira versão). "Corrigir" abre três correções.
"Até onde foi feito" é o componente da nota, com o lápis, e não precisou de rota nova.
"Terminou" pede o dia e quem dirigiu, e chama `POST /api/campo/atribuicoes/{id}/terminar`.
"Voltar para a fila" pede confirmação e chama `.../devolver`.

As duas rotas são funções novas (`campo.terminar_pelo_relatorio` e
`campo.devolver_pelo_relatorio`), e não o `registrar_feito` e o `liberar` do fechamento
com uma exceção a mais. As do fechamento conferem a semana aberta e recusam o pausado, e
essas duas travas são o que elas devem continuar fazendo. As novas aceitam a atribuição
aberta, pausada ou não. Não conferem a semana. Recusam o fim antes do dia em que pegou
(`pegou_depois_de_entregar`), e o "Terminou" recusa também quem não é dirigente e o
território já registrado no dia.

**Fechar tira a pausa.** As duas gravam `pausada = false` junto com o `fim`. A escala e o
Meu campo leem `NOT pausada` sem olhar o fim. Sem isso, um território terminado pelo
Relatório ainda marcado como pausado sumiria do Calendário das semanas em que esteve em
mãos.

O Relatório passa a devolver, por território, a lista das atribuições abertas, com o id e
a marca `pausada`, e não só a data. É uma lista, e não uma por território, porque o
`acrescentar` já permitiu duas abertas para o mesmo território. Assim a duplicata aparece
e pode ser fechada.

## Consequências

- Não há migração.
- As duas rotas entram na lista exata do que o papel `territorio` altera
  (`test_toda_rota_que_grava_exige_papel_e_csrf`).
- O "Voltar para a fila" grava o fim no dia de hoje, ou no dia em que pegou, se for
  depois. A data não muda a fila, porque o território não foi feito.
- Reabrir a semana continua de fora. Se um dia for preciso refazer um fechamento inteiro,
  o pedido volta a ser discutido.
