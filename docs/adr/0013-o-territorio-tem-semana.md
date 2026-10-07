# ADR 0013 — O território tem semana

**Estado:** aceita · **Data:** 08/10/2026 · **Muda** o "Pegou em" editável do
cartão (parte do que o [ADR 0010](0010-territorio-fila-por-saida-sem-rodada.md)
deixou) e **dá à tela** o que o [ADR 0012](0012-semana-da-visita-do-superintendente.md)
já usava só para a visita

## Contexto

A tela do campo não sabia de que semana falava: tudo saía de "hoje". A data de cada
cartão era a "próxima vez que o dia acontece", o "Terminou" começava na "última vez
do dia", o próximo território saía na "vez seguinte" depois da entrega, o "Pegou em"
era um campo editável, e a Mensagem de segunda tinha uma data própria. Eram umas treze
regras de data espalhadas por seis arquivos do front e três do servidor, e cada uma
nasceu para consertar um canto da anterior. Em Registrar semana, onde existe a noção
de semana, nada disso é preciso.

## Decisão

**A tela do campo tem semana**, a segunda-feira ("Semana do dia 05/10/2026"), com setas para a
anterior e a próxima. A data de cada lugar é a segunda mais o dia dele: uma regra só.
Ela vale para o Salvar semana, para a marca "Sem saída nesta semana" e para a
Mensagem de segunda. Na semana da visita, a semana é a dela e as setas ficam paradas.

**O "Pegou em" sai do cartão.** O dia em que o dirigente sai ao campo é o dia do lugar
na semana. Quem precisar corrigir usa o Editar do relatório.

**O "Terminou" escolhe o dia da semana** entre os da semana mostrada, a partir de
quando o território foi pego. Depois dele, o próximo território do lugar é proposto
**no mesmo dia da semana seguinte**.

**O "Terminou" diz qual atribuição fecha.** O `POST /api/campo/feitos` ganha o campo
opcional `atribuicao_id`. Sem ele, o servidor descobria o lugar pelo dia da semana da
data: entregar na quinta o território da terça, num dia em que o dirigente tinha outro
território, parecia a troca de um pelo outro e o servidor perguntava (`troca_pendente`).
Com o id, o dia da data não decide nada. Ele precisa estar em mãos e ser do território
feito, ou o servidor recusa (`atribuicao_invalida`). O registro avulso ("Registrar
território feito") continua sem ele.

Não há migração.

## Alternativas descartadas

- **Manter o campo "Pegou em", com a semana como padrão.** Continua sendo o lugar onde
  a data pode destoar do relatório sem ninguém ver, e a correção já existe no relatório.
- **Passar para a semana seguinte depois do Terminou.** O dono preferiu ficar na semana
  e ter o rascunho do próximo já com o dia certo.
- **Inferir a atribuição no servidor por outra regra.** Mais uma heurística de data,
  que é exatamente o que se quis tirar.

## Consequências

- O que se perde é o "Pegou em" livre no cartão: pegar um território num dia que não é
  o do lugar passa a ser uma correção feita depois, no relatório.
- Voltar para uma semana passada mostra as datas dela, mas o que está em mãos continua
  sendo o estado de agora: a semana só dá as datas.
- As funções `ultimaOcorrenciaDoDia` e `proximaOcorrenciaDoDia` saem do front.
