# ADR 0012 — A semana da visita do superintendente

**Estado:** aceita · **Data:** 08/10/2026 · **Usa** o que o
[ADR 0011](0011-varios-territorios-por-saida-e-saida-que-nao-acontece.md) criou (várias
atribuições por lugar) e **dá uso** ao motivo `interrompida`, que o ADR 0010 deixou
sem uso

## Contexto

Na semana da visita do superintendente o campo funciona de outro jeito: o dono põe
**à mão** os territórios que quiser, em **qualquer dia de campo** e em quantos
quiser, ignorando a fila (feito recente ou não), e o dirigente de tudo é o
**superintendente**. É uma "mini campanha" de uma semana.

A campanha existente (ADR 0010) não serve de molde para o comportamento: ela **não
mexe** no que está em mãos. A visita precisa tirar o que havia do caminho e devolver
depois.

## Decisão

**Uma chave que se liga e se desliga**, como a campanha: a tabela `visita` guarda o
superintendente (um irmão do cadastro, com a marca de dirigente), o início e o fim, e
só pode haver **uma ativa** (índice único parcial). Nada acontece sozinho: quem liga e
desliga é o dono.

**Ao ligar**, o território que estava em mãos é **terminado** (a tela registra cada
feito pelo `POST /api/campo/feitos` de sempre, perguntando quem dirigiu) ou **pausado**.

**Pausar não fecha a atribuição.** A coluna nova `atribuicao.pausada` marca o que está
aberto mas deve ser ignorado: `_abertas` filtra `NOT pausada`, e com isso `estado`,
`atribuir`, `registrar_feito`, as propostas e o relatório deixam de enxergá-lo sem
mudar uma linha cada. O `inicio` fica como estava: ao voltar, o "pegou" do relatório
continua o dia em que ele foi pego de verdade (fechar e reabrir o perderia).

**Não há `visita_id` na atribuição.** Ao ligar, tudo o que havia foi terminado ou
pausado; então, ao desligar, **toda aberta que não está pausada é da visita**. Ligar
sem pausar com algo ainda em mãos é recusado (`ainda_ha_em_maos`), para não misturar o
de antes com o da visita.

**Ao desligar**, o que a visita deixou em mãos é decidido na hora, território por
território: **foi feito** (a tela registra o feito, com o superintendente, antes) ou
**volta para a fila**, fechado como `interrompida`: sem feito, a fila não muda. O que
estava pausado volta a valer.

**Na visita**, `atribuir` só devolve o aviso `com_outro`: a fila e os grupos de cada
saída não valem. A tela mostra "quantos territórios" em todos os dias, esconde o
Preencher, registra o superintendente no "Terminou" sem perguntar, e a mensagem de
segunda marca o superintendente em todas as linhas.

Os feitos da visita são feitos normais: contam na fila e aparecem no relatório.

## Consequências

- `GET /api/campo` devolve `visita` e `pausadas`; `POST /api/campo/visita` e
  `/visita/encerrar` ligam e desligam (só quem altera o campo).
- Apagar a pessoa que é o superintendente apaga também a visita dela (o mesmo padrão
  de "leva tudo dela").
- O downgrade despausa tudo antes de apagar a coluna e a tabela.

## Alternativas descartadas

- **Fechar e reabrir** o que estava em mãos: perde o `inicio`, e com ele o "pegou" do
  relatório.
- **Um `visita_id` em cada atribuição**: não é preciso, pela regra "tudo o que havia foi
  terminado ou pausado".
- **Só o nome do superintendente na mensagem**: o relatório ficaria com o nome de quem
  não fez.
- **Uma semana fixa, que acaba sozinha**: o dono já encerra a campanha à mão, e a visita
  pode começar ou acabar fora do dia previsto.
