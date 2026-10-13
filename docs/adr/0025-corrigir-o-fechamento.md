# ADR 0025 — Corrigir o fechamento, na própria semana fechada

**Estado:** aceita · **Data:** 13/10/2026 · **Substitui** o
[ADR 0024](0024-o-relatorio-corrige-o-que-esta-em-maos.md) na parte da tela e **usa** o
[ADR 0016](0016-fechar-a-semana.md) (Fechar a semana) e o
[ADR 0021](0021-semana-fechada-casa-unica-e-o-papel-do-territorio.md) (a semana fechada não
se altera)

## Contexto

O ADR 0024 pôs no Relatório a correção do que o Fechar a semana deixou como "Continua"
por engano: no cartão de cada território aberto, a nota com o lápis, "Terminou" e "Voltar
para a fila". Em uso, o dono achou o Relatório poluído. Um território pode ter duas
atribuições abertas, como uma pausada para a visita e outra em mãos, e o cartão repetia
tudo duas vezes. Recolher as ações atrás de um link "Corrigir" ajudou pouco. O problema
estava no lugar: o Relatório é o registro do que foi feito, e o que se corrige é uma
decisão do fechamento.

## Decisão

**A correção mora na semana fechada, com o formulário do fechamento.** Ao voltar a uma
semana fechada no Território, quem altera o campo vê, no mesmo cartão do aviso "Esta semana
já foi fechada", o botão "Corrigir o fechamento". É um cartão só, e não dois, porque o aviso
dizia que o que estava em mãos "já foi decidido" logo acima de um cartão que corrige essa
decisão. O botão abre a lista do que daquela semana ainda está aberto, em mãos ou
pausado para a visita (pego até o domingo dela). Cada um tem as
mesmas três respostas do fechamento, e todos começam em **Continua**, para que só o que o
dono mudar seja gravado. No Continua aparece o lápis de "Até onde foi feito", para as
quadras. No Terminou, o dono escolhe um dia da semana a partir do dia em que o território
foi pego, e quem dirigiu já vem sugerido pela mesma ordem do fechamento (a visita, a
atribuição, a escala, o fixo do relatório, o fixo único). Aqui a escolha sempre aparece,
porque a correção é feita depois e o dono confere.

É um componente à parte (`CorrigirOFechamento`), e não um modo do `FecharASemana`. O
fechamento pausa, encerra a visita, retoma pausadas e marca a semana. A correção não faz
nada disso, e misturar os dois num componente encheria de condições o que hoje é direto.
Os dois compartilham só os auxiliares puros (`diasParaTerminar`, `rotuloDoDia`).

**As rotas do ADR 0024 ficam**, com outro nome no código (`campo.terminar_na_correcao` e
`campo.devolver_na_correcao`): `POST /api/campo/atribuicoes/{id}/terminar` e `.../devolver`.
Elas aceitam o pausado, não conferem a semana fechada e tiram a pausa ao fechar a
atribuição. O "Volta para a fila" grava o fim no domingo da semana corrigida.

**Todas as quadras feitas é "terminou", em toda parte.** O dono viu, ao testar a
correção, um território com todas as quadras feitas vindo em Continua. O mesmo buraco
existia na enquete do Meu campo (ADR 0020): o dirigente podia responder "Vou continuar" e
marcar todas as quadras como feitas, e o Fechar a semana, que só olhava a resposta
"terminou", abria o território em Continua. Agora a regra vale em três lugares. Na
enquete, a tela avisa e manda "Terminei o território", e o servidor
(`relatos.responder`) grava "continua" com todas as quadras feitas como "terminou", sem
quadras, avançando as quadras do mesmo jeito. E vale nos dois sentidos: o "terminou" da
enquete marca todas as quadras do território como feitas, para "Até onde foi feito" não
dizer que falta alguma (antes, pela ADR 0020, ele não mexia nas quadras). O território
continua em mãos até o fechamento, e se o administrador discordar, corrige as quadras
pelo lápis. "Não houve campo" segue sem mexer nelas. No Fechar a semana e no Corrigir o
fechamento, o território com todas as quadras feitas, ou com a resposta "terminou", já vem
como Terminou, no dia dessa resposta ou, sem ela, no da última da semana. No Corrigir o
fechamento, salvar pelo lápis todas as quadras feitas também passa a escolha para
Terminou. O dono continua podendo mudar tudo antes de confirmar.

**O Relatório voltou ao que era antes do ADR 0024.** Mostra "Em mãos desde" e "Em espera
para a visita desde", e corrige só o feito (Editar, Apagar). A lista de abertas que o
relatório passou a devolver saiu da resposta, porque ninguém mais a lê.

**Reabrir a semana continua de fora.** A semana corrigida segue fechada. Só as duas rotas
da correção, o Relatório, a nota e a enquete escrevem nela.

## Consequências

- Não há migração.
- Um território que continuou por várias semanas fechadas aparece na correção de cada uma
  delas, enquanto estiver aberto. Corrigido numa, some das outras.
- O dia do Terminou fica limitado à semana corrigida. Um território que terminou numa
  semana posterior se corrige na correção daquela semana, se ela estiver fechada, ou no
  fechamento dela.
