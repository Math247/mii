# ADR 0017 — A conta é de uma pessoa do cadastro

**Estado:** aceita · **Data:** 07/10/2026 · **Muda** a premissa da migração da tabela
`usuario` (parte 4), que separava "quem opera o sistema" de "quem está na escala"

## Contexto

Desde a parte 4, `usuario` (quem entra no Mii) e `pessoa` (quem está na escala) eram duas
tabelas sem ligação nenhuma, e de propósito: as duas migrações dizem "não confundir". Em
setembro isso fazia sentido. A conta era só do dono, e as irmãs nunca entrariam no sistema.

A premissa caiu por dois motivos. O primeiro: os dirigentes vão entrar no Mii para ver o
próprio território e receber um aviso na véspera. Para isso, o sistema precisa saber **quem
é** a pessoa que entrou, e não só **o que** ela pode fazer (o papel). O segundo: o dono já
está nas duas tabelas (tem conta e está cadastrado como irmão), e as duas não se
conheciam. O convite, numa tela à parte, pedia um nome digitado à mão, que nada tinha a ver
com o do cadastro.

## Decisão

**Toda conta é de uma pessoa do cadastro, e uma pessoa tem no máximo uma conta.**

- `usuario.pessoa_id` aponta para `pessoa`, com `UNIQUE` e `ON DELETE RESTRICT`.
- **O convite nasce na página do irmão ou da irmã**, no bloco "Acesso ao Mii", só para o
  administrador. `convite.pessoa_id` diz para quem ele é. A pessoa precisa estar ativa e
  sem conta.
- **Quem aceita não escolhe quem é.** A tela de aceite diz "Convite para Fulano" (só o
  primeiro nome) e pede e-mail e senha. A conta nasce ligada à pessoa.
- **O nome exibido é o do cadastro**: a sessão e a lista de Usuários leem `pessoa.nome`.
  Corrigir um nome no cadastro corrige a conta.
- Um convite deixa de valer quando a pessoa ganha conta por outro convite. Isso é
  conferido na consulta e, numa corrida, pelo `UNIQUE`. A tela vê a mesma frase de um
  convite usado.
- **Pessoa com conta não se apaga** (409 `tem_conta`; o banco também recusa, pelo
  `RESTRICT`). Apagar levaria junto, em silêncio, o acesso de alguém. O caminho é
  desativar o cadastro e a conta.
- **O papel continua sendo da conta, e não da pessoa.** Ser dirigente é uma marca da
  pessoa; o que a conta enxerga e altera é o papel. Os dois eixos são independentes: um
  administrador que dirige no sábado continua vendo tudo.

**A transição.** As contas de antes desta decisão ficam com `pessoa_id` nulo até o dono
ligá-las, uma vez, na tela de Usuários (um seletor "Ligar a quem?" nas contas soltas).
Enquanto isso, o nome de reserva é o antigo `usuario.nome`. Depois que todas estiverem
ligadas, uma migração curta torna a coluna `NOT NULL` e tira o `usuario.nome`.

Os convites pendentes de antes da migração não diziam para quem eram. Por isso, ela os
expira, em vez de deixá-los criar uma conta solta.

## Alternativas descartadas

- **Ligação opcional.** Deixaria existir conta sem pessoa para sempre. Cada tela que
  precisa saber "quem sou eu no campo" teria um caso a mais, e o dono pediu o contrário.
- **Pôr a conta dentro da tabela `pessoa`** (e-mail e senha como colunas dela). Misturaria
  credencial com cadastro. A tabela `pessoa` é lida por quase toda tela, e a senha passaria
  a viajar perto de cada uma dessas consultas. Também se perderia a defesa já escrita na
  tabela `usuario` (o `CHECK` do argon2id, `senha_alterada_em`, `ativo`).
- **Quem aceita escolhe quem é, numa lista.** O link do convite pode ir parar com outra
  pessoa, e a lista mostraria o cadastro inteiro a quem ainda nem entrou.
