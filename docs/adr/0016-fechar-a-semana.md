# ADR 0016 — Fechar a semana

**Estado:** aceita · **Data:** 09/10/2026 · **Substitui** o "Terminou" de cada cartão
([ADR 0013](0013-o-territorio-tem-semana.md)) e o "Desligar" da semana da visita
([ADR 0012](0012-semana-da-visita-do-superintendente.md)) · **Usa** o
[ADR 0014](0014-escala-do-campo.md) (quem dirigiu) e o
[ADR 0015](0015-a-visita-vem-dos-eventos.md) (a visita)

## Contexto

Cada território em mãos tinha um botão "Terminou" no seu cartão, com o dia e, às vezes, quem
dirigiu. A visita tinha outro caminho para acabar ("Desligar"), com a sua própria pergunta
por território. O dono trabalha por semana (Registrar semana, o Calendário) e preferiu
**revisar tudo de uma vez**: o que continua, o que terminou e o que volta para a fila, e a
semana seguinte já montada.

## Decisão

**Um passo só, "Fechar a semana"**, no fim da semana do campo. Para cada território em
mãos, uma de três respostas:

- **Continua** (o padrão): nada é gravado. O padrão não é "Terminou" para que um clique sem
  querer não registre um feito falso.
- **Terminou**, com o **dia da semana** (começa no dia da saída, e só a partir de quando o
  território foi pego). Registra o feito com `atribuicao_id`, como o antigo "Terminou".
- **Volta para a fila** (não foi feito: por exemplo, a saída trabalhou outro território, que
  se registra em "Registrar território feito"): o território sai de mãos **sem registro de
  feito**, como se não tivesse sido feito. Não aparece no Relatório e a posição dele na fila
  não muda (`POST /api/campo/atribuicoes/{id}/liberar`, fim `interrompida`). Os feitos que já
  existem não são mexidos.

**Quem dirigiu não se pergunta** quando há resposta: a visita (o superintendente), a
atribuição, a escala do Calendário ou um único dirigente fixo. Só com dois fixos e nenhuma
escala, ou nenhum fixo, o fechamento pergunta, e só entre os fixos quando são dois. Confere-se
tudo **antes** de registrar o primeiro feito.

**O fechamento da visita é o encerrar dela.** Na semana da visita não há "Continua": o que
foi dado como feito vira feito do superintendente, o resto volta para a fila e o pausado
volta para as saídas (`POST /api/campo/visita/encerrar`, no domingo). **Não há chave** da
visita: ela liga pelo evento ([ADR 0015](0015-a-visita-vem-dos-eventos.md)) e acaba aqui.

**A semana seguinte só se mostra depois de fechar a atual.** A seta "Próxima semana" fica
parada, com a explicação, até a semana mostrada ser fechada. Duas exceções: as semanas que
já passaram ou a de hoje andam livremente (as antigas nunca foram fechadas), e **a semana
seguinte ser a da visita** (marcada em Eventos) a libera sempre. Fechar leva sozinho à
seguinte.

**Depois de fechar, a tela vai para a semana seguinte e propõe sozinha**, como o Preencher,
para as saídas que ficaram vazias. O que voltou para a fila é **excluído** da proposta, para
não ser devolvido à mesma saída no mesmo instante. O resumo do fechamento ("Semana de 05/10
fechada: 1 terminou, 1 continua.") sai na mesma mensagem do Preencher.

**A semana fechada é guardada** (`semana_fechada`, a segunda-feira): um território que
continua atravessa semanas, e olhando só as atribuições uma semana esquecida não se distingue
de uma em andamento. `PUT /api/campo/semanas-fechadas/{segunda}` (repetir não faz nada) e
`semanas_fechadas` no `GET /api/campo` (as últimas oito).

**O aviso:** quem abre o campo vê "A semana do dia 28/09/2026 ainda não foi fechada, e há N
territórios em mãos", com um botão que leva a ela, quando a semana anterior já passou (há
menos de quatro semanas), não foi fechada e há algo em mãos. Só para quem altera, e não
durante a visita (que tem o seu lembrete).

## Consequências

- O "Terminou" por cartão **saiu**: não há duas funcionalidades para a mesma coisa.
- Um território terminado no meio da semana só entra na fila e no relatório no fechamento.
  Para registrar um feito avulso, segue o "Registrar território feito".
- O fechamento chama o servidor várias vezes (feitos, liberações, encerrar a visita, marcar
  a semana). Se uma falhar, as anteriores ficam gravadas e a tela mostra o que sobrou, como o
  Salvar semana: fechar de novo conclui.
- Na primeira vez, a semana anterior nunca foi fechada, e o aviso aparece uma vez.

## Alternativas descartadas

- **Deixar ver qualquer semana futura.** A semana seguinte nasceria de um estado que o dono
  ainda não revisou; a ordem fechar, depois ver a próxima, evita propostas sobre território
  que ainda está em mãos.
- **Manter o "Terminou" como atalho.** Duas funcionalidades para o mesmo efeito entrariam em
  conflito (o fechamento veria o que o atalho já fechou); o dono preferiu migrar.
- **"Terminou" como padrão.** Um clique sem querer registraria um feito falso.
- **Abrir sozinho ao passar a semana.** Interromperia quem só quer olhar; o botão mais o
  aviso resolvem.
- **Um endpoint único atômico.** Pediria refatorar as operações do campo, que abrem a sua
  própria transação; o custo não se paga para um fechamento que pode ser repetido.

## Atualização: a semana da visita (09/10/2026)

- **A semana marcada como visita em Eventos já é à mão** antes de a visita ligar (todos os
  dias perguntam "quantos territórios", sem Preencher e sem proposta).
- **Fechar a semana que antecede a visita não propõe território novo.** "Continua" vira
  "Continua (depois da visita)": o território fica pausado durante a visita e volta para a
  saída na semana seguinte a ela. Ao ligar, só é pausado o que começou **antes** da visita:
  o que o dono já preencheu para a semana dela não é tocado.
- **Fechar a semana da visita** não tem "Continua": ou foi feito (registra no fechamento), ou
  volta para a fila. O que estava pausado volta, e a semana seguinte já propõe para o que
  ficou vazio.
- Quem fecha vê só o que começou até o domingo da semana: a visita preenchida com
  antecedência não entra no fechamento da semana anterior.

## Atualização: o que continua espera pela visita (09/10/2026)

- **"Continua (depois da visita)" pausa na hora** (`POST /api/campo/atribuicoes/{id}/pausar`):
  o território sai da semana da visita e volta para a saída na semana depois dela. Antes só
  se pausava quando a visita ligava, na segunda; quem abrisse a semana da visita antes via o
  território dela.
- **A semana da visita só mostra o que começou nela** (os cartões, o fechamento e a mensagem):
  o que veio de antes espera, ligada a visita ou não.
- **Fechar a semana da visita devolve o que esperava** (`POST /api/campo/pausadas/retomar`),
  também quando a visita ainda não ligou; com a visita ligada, é o encerrar que o faz.
- **O Relatório diz que o pausado espera pela visita** ("Em espera para a visita desde
  06/10/2026"), porque pausado não está em mãos e o cartão ficava só com "Não foi feito". Ao
  voltar para a saída, passa a "Em mãos desde" e a mensagem de espera some.
- **Uma semana já fechada traz um aviso** no topo da tela ("Esta semana já foi fechada"), para
  quem volta a ela saber que o que estava em mãos já foi decidido; um feito errado se corrige
  pelo Relatório.

