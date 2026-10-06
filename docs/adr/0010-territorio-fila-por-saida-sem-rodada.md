# ADR 0010 — Território: uma fila contínua, por saída, no lugar de rodadas

**Estado:** aceita · **Data:** 06/10/2026 · **Substitui** a rodada do
[levantamento do território](../requisitos-do-territorio.md) (02/10/2026)

## Contexto

O Mii nasceu, no território, com a **rodada**: um ciclo em que todos os
territórios são feitos antes de qualquer um se repetir, com uma rodada nova
começando quando a anterior termina. Foi construída e usada, e ficou cara de
manter: uma rodada que pausa na campanha, uma que fica "concluindo" enquanto a
seguinte já começa, um território "feito nesta rodada" mas livre na outra, e
defeitos nascidos dessas fronteiras (um dia sem território que o dono não sabia
explicar, o território entregue voltando na hora, um dia que não conseguia
terminar o que a rodada já tinha como feito).

A pessoa que vai usar o sistema no campo descreveu a regra de verdade, e ela
**não é um ciclo**: cada saída do campo tem um **conjunto de territórios
permitidos**, e dentro dele vai **o território feito há mais tempo**.

| Saída | Territórios permitidos |
| --- | --- |
| Terça a sexta | todos, menos 1, 2, 3, 4, 7, 15, 16, 18, 20, 21 e 26, 27, 28 |
| Sábado | qualquer um, menos 26, 27, 28 |
| Domingo, saída 1 | 26, 27 e 28 (esses três são sempre dela) |
| Domingo, saída 2, na casa X | 3, 6, 7, 9 e 14 a 22 |
| Domingo, saída 2, na casa Y | 1 a 14, 23 a 25 e 29 a 31 |

O domingo tem **duas** saídas, e a saída 2 muda de casa: quem escolhe é o dono, a
cada semana. São 31 territórios.

## Decisão

**A rodada sai do modelo.** O que sobra é uma **fila contínua**: para cada saída,
entre os territórios permitidos que ninguém tem em mãos, vai o **feito há mais
tempo** (quem nunca foi feito vai primeiro; o empate é pela ordem em que foram
registrados, e depois pelo menor número). A justiça que a rodada dava, "ninguém
repete antes de os outros", aparece sozinha: quem acabou de ser feito é o último
da fila. É a mesma fila das irmãs, onde o dono já decidira que não há ciclo.

- **Saída** é um lugar da semana: um dia e um número (terça, quarta, quinta,
  sexta, sábado, domingo 1, domingo 2). A atribuição guarda a saída.
- **Grupo de territórios** é um conjunto com nome ("Dias de semana", "Casa X"). Cada
  saída aponta para um grupo, e a saída 2 do domingo tem **duas variantes**, cada
  uma com o seu grupo. Os grupos são **dados**, editáveis, e não números escritos
  no código (a regra já valia no CLAUDE.md: as regras de rodízio podem vir a ser
  configuráveis). A carga inicial é um comando que o dono roda uma vez.
- **O Mii preenche as saídas vazias na ordem da semana**, cada uma levando o mais
  antigo do seu grupo que sobrou. Se o sábado levou o 14, o domingo 2 só usa o 14
  se ele for o mais antigo do grupo **entre os que sobraram**.
- **O dono escolhe qualquer território**: o sistema só sinaliza (fora do grupo,
  em mãos em outro dia, "o Mii proporia o mais antigo"). A saída 1 do domingo
  **pode** receber outros territórios para variar, mas só o 26, 27 e 28 vão
  propostos para ela.
- **A campanha** deixa de pausar uma rodada: durante ela, os territórios **ainda
  não feitos desde o início da campanha** vêm primeiro, e depois os já cobertos, cada
  grupo do mais antigo ao mais novo. Acabou a campanha, volta a fila normal.
- **Não há histórico de partida**: a data da última vez de cada território começa
  vazia, e todos valem "nunca feito" (a ordem inicial é pelo número) quando o dono
  zerar para começar a usar.

## Consequências

**Aceitas:**

- **O progresso "6 de 8" deixa de existir.** Em seu lugar, a fila: os territórios do
  mais antigo ao mais novo, com a data da última vez e quem os tem em mãos. A aba
  de relatório de rodadas, que o dono chegou a pedir, deixa de fazer sentido; uma
  consulta por território (quando foi feito, por quem) a substitui.
- **Há mais dados de configuração** (grupos e saídas) do que havia de preferência
  por dia. É o preço de a regra ser dele, e não nossa.
- **O que a rodada guardou fica como história**: as tabelas e as colunas de rodada
  seguem no banco, só que nada novo as usa, até uma migração de limpeza.

**Obtidas:**

- **Some uma classe inteira de defeitos**: a rodada concluindo, a rodada seguinte
  nascendo ao salvar, o território feito e em mãos na mesma rodada, o dia que
  fica sem território por causa de uma fronteira de rodada.
- **A regra é a que o campo usa**, escrita do jeito que a pessoa a descreve.
- **A campanha fica simples**: é uma ordem diferente por um tempo, e não um ciclo
  paralelo com estado próprio.

## Alternativas descartadas

- **Manter a rodada e consertar as fronteiras.** Era o que vinha sendo feito, e
  cada conserto revelava a fronteira seguinte. A regra real nem pede o ciclo.
- **Uma lista de preferências por dia** (o que existia): é uma *ordem de escolha*, e
  a regra do campo é uma **restrição** (esse território não sai nesse dia), que
  a preferência não expressa.
- **Escrever os grupos no código.** Resolveria hoje e pioraria na primeira vez que
  o campo mudasse de casa ou de território.

## Ajuste de 07/10/2026: como ficou no servidor

Duas coisas saíram diferentes do desenho acima, por decisão do dono e por
consequência da conta.

- **A saída é o cadastro, e a lista mora nela.** Em vez de "grupos" com nome que
  várias saídas apontam, cada saída (`saida_de_campo`) guarda o dia, a posição e a
  sua própria lista de territórios (`saida_territorio`), com um `modo` que diz
  como ler a lista: `todos_menos` ("estes não pode") ou `somente` ("só estes
  pode"). É o que o dono pediu: cadastrar, na tela, o dia e o que a saída não
  pode ou só pode usar, sem número nenhum no código nem comando de carga. Saídas
  no mesmo dia e posição são **variantes** (as casas do domingo 2, "Clarice" e
  "Sadi"): o dono escolhe uma por semana, e escolher a outra troca o território
  da saída 2, e não abre uma terceira.
- **A campanha não tem regra de fila.** "Os ainda não feitos desde o início vêm
  primeiro" já é consequência da fila do feito há mais tempo: quem não foi feito
  desde o início foi feito antes, ou nunca, e é mais antigo que qualquer um
  feito durante a campanha. Escrever isso de novo seria código sem efeito. A
  campanha ficou como marcador (nome, início, fim previsto) para a tela contar
  quantos já foram cobertos desde o início.
- **A fila começa zerada sem apagar nada.** O que a rodada guardou fica no banco,
  e a fila só lê o que nasceu depois (`territorio_feito.rodada_id` vazio).
