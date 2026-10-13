# ADR 0023 — A visita vale de quarta a domingo

**Estado:** aceita · **Data:** 12/10/2026 · **Muda** o [ADR 0015](0015-a-visita-vem-dos-eventos.md)
(a visita valia a semana inteira do evento) e o [ADR 0016](0016-fechar-a-semana.md) no
fechamento da semana da visita e no da anterior

## Contexto

O ADR 0015 ligava a visita na segunda da semana do evento, e o modo visita valia para
todos os dias: em todas as saídas o dono escolhia à mão, o superintendente dirigia, e o
que estava em mãos ficava pausado. Mas o superintendente chega na quarta. A saída de
terça acontece como em qualquer semana, com os dirigentes de sempre e o território que
já estava com ela. Na primeira visita de verdade cadastrada (a semana de 12/10/2026), o
Mii pausava o território da terça e punha o superintendente como dirigente dela.

A correção entrou na `main` em 11/10/2026 (commit `eb13e2a`), sem pull request e sem este
registro; este ADR documenta o que ela decidiu e acrescenta o que faltava.

## Decisão

**O modo visita vale só de quarta a domingo da semana do evento.** A terça segue normal:
fila, grupos, dirigentes fixos ou da escala, e o "Continua" no fechamento.

- **Liga** na primeira leitura do campo entre a quarta e o domingo
  (`visita.ligar_a_da_semana`), e não mais na segunda. O início gravado continua sendo a
  segunda da semana.
- **Pausa** só o que estava em mãos nas saídas de quarta a domingo
  (`dia_da_semana BETWEEN 3 AND 7`); a terça fica em mãos.
- **Encerra** interrompendo só o que foi pego de quarta a domingo da semana da visita; o
  pausado volta para as saídas, como antes.
- **Quem dirige** de quarta a domingo é o superintendente, em todo lugar que aplica a
  regra: `meu_campo.quem_dirige` (Meu campo, aviso da véspera e enquete), a Mensagem de
  segunda, o Calendário, a Semana do campo e o Fechar a semana. Na terça, a escala e os
  fixos.
- **Preencher** funciona na semana da visita, mas só propõe para a terça. O fechamento da
  semana anterior propõe a terça e pausa o que continua de quarta a domingo.
- **Sem aviso de fila nem de grupo de quarta a domingo da semana com evento de visita,
  mesmo antes de ela ligar** (`campo.atribuir`). Como a visita agora só liga na quarta, o
  dono que prepara a semana na segunda ou na terça recebia `fora_da_ordem` e
  `fora_do_grupo` por escolhas que, na visita, são à mão por definição. A tela já tratava a
  semana marcada em Eventos como visita desde o evento; o servidor passa a concordar com
  ela. O `com_outro` continua.

## Consequências

- Na segunda e na terça da semana da visita, `GET /api/campo` não devolve visita ligada:
  quem lê o estado sabe da semana pelo evento (`semanas_de_visita` na escala), e não pela
  visita.
- O "hoje" do ligar é o de São Paulo (`meu_campo.hoje`, o mesmo de Meu campo e dos
  avisos), e não o `CURRENT_DATE` do banco. O banco e o container estão em UTC: com o
  `CURRENT_DATE`, a partir das 21h de terça no horário de Brasília o banco já estava na
  quarta, e a visita ligava, pausando a quarta ainda na véspera. Corrigido em 12/10/2026.
- Os testes do ligar sozinho passaram a fixar o "hoje" e a usar datas de 2097. Com a regra
  de quarta a domingo, um teste que usasse a semana de hoje passaria ou falharia conforme o
  dia da semana em que a suíte roda. O cenário isolado também desliga, dentro da transação
  que nunca confirma, a marca de visita dos eventos reais do banco de desenvolvimento.
