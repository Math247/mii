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
superintendente, o início e o fim, e só pode haver **uma ativa** (índice único
parcial). Nada acontece sozinho: quem liga e desliga é o dono.

**O superintendente é uma marca no cadastro do irmão** ("Superintendente de circuito"),
como a de dirigente do campo: ele é um só e só muda de quatro em quatro anos, então não
se escolhe a cada visita. A coluna `pessoa.superintendente` só vale para irmão (CHECK) e
só para um (índice único parcial); marcar outro irmão **tira a marca do atual**, na mesma
transação. Ele **não precisa** ser dirigente do campo nem fazer parte da Escola, e por
isso não aparece nas listas de dirigentes: `registrar_feito` aceita quem é dirigente
**ou** superintendente. A visita guarda o id dele ao ligar, então mudar a marca no meio
da semana não troca o superintendente de uma visita em andamento. Sem ninguém marcado,
ligar é recusado (`sem_superintendente`).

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

**O "Pegou em" da visita é o dia dela.** O que se dá à saída na visita leva por data o
dia da semana da saída **a partir do começo da visita**, e não de hoje: a terça da visita
que começou na segunda 05/10 é 06/10, e não a próxima terça.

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

- `GET /api/campo` devolve `visita` (com o nome do superintendente), `superintendente`
  (o irmão marcado) e `pausadas`; `POST /api/campo/visita` (`inicio`, `pausar`) e
  `/visita/encerrar` ligam e desligam (só quem altera o campo).
- O cadastro de irmãos ganha a caixa "Superintendente de circuito"; `/api/dirigentes`
  diz quem é.
- Apagar a pessoa que é o superintendente apaga também a visita dela (o mesmo padrão
  de "leva tudo dela").
- O downgrade despausa tudo antes de apagar a coluna e a tabela.

## Alternativas descartadas

- **Fechar e reabrir** o que estava em mãos: perde o `inicio`, e com ele o "pegou" do
  relatório.
- **Um `visita_id` em cada atribuição**: não é preciso, pela regra "tudo o que havia foi
  terminado ou pausado".
- **Escolher o superintendente a cada visita**: ele só muda de quatro em quatro anos.
- **Exigir que o superintendente seja dirigente do campo**: ele apareceria em todas as
  listas de quem dirige, sem dirigir fora da visita.
- **Só o nome do superintendente na mensagem**: o relatório ficaria com o nome de quem
  não fez.
- **Uma semana fixa, que acaba sozinha**: o dono já encerra a campanha à mão, e a visita
  pode começar ou acabar fora do dia previsto.
