# Requisitos do território

Levantados com o dono em 02/10/2026, **numa conversa só**, e ainda não
conferidos com ele linha a linha. Este documento diz o que o Mii entendeu e
o que ainda não sabe. Nada foi construído. A Fase 6 do roteiro começa quando
as perguntas da última seção tiverem resposta, e a primeira coisa a fazer
depois delas é a spec visual (agente `ux-ui`), como nas partes anteriores.

## O que é

O campo é o trabalho de pregar de casa em casa. Ele acontece **de segunda a
domingo**, e cada dia tem um **dirigente**. O Mii passa a decidir **qual
território cada dirigente recebe**, de modo que todos os territórios sejam
feitos antes de qualquer um se repetir. É o mesmo espírito do rodízio das
designações: o sistema propõe e controla o que já foi feito, e quem decide
é o dono.

O campo tem várias modalidades: cartas, carrinho e testemunho de casa em
casa. **A V1 cobre só a de casa em casa.** As outras ficam de fora, mas o
esquema não deve fixar "casa em casa" como a única possível (a mesma regra
que o CLAUDE.md já impõe para "quarta-feira" e "dupla").

## Como o dono descreve o jeito de trabalhar

**Território.** Um território é formado por duas ou três quadras. Os
territórios são numerados, "de 1 a 30, se não me engano", e cada um tem uma
cor. Existe uma **foto do território inteiro**, com os números e as cores, e
uma **foto de cada território**.

**Dirigente do dia.**
- De segunda a sexta, o dirigente de cada dia é **fixo**.
- No sábado e no domingo, há **rodízio** de dirigentes.

**O território do dirigente.** O dirigente recebe um território e **fica com
ele até acabar**. O exemplo do dono: quem dirige na segunda e recebe o 3
continua com o 3 nas segundas seguintes até terminá-lo. Quando termina, ele
avisa e recebe outro. Um território pode levar mais de uma semana.

**Rodada.** Uma rodada termina quando **todos** os territórios foram
completados, e então começa outra. Dentro da rodada, nenhum território se
repete. É a "fila" do campo, mas por rodada inteira, e não por quem fez há
mais tempo.

**Preferência por dia.** Alguns dias combinam mais com certos territórios:
o sábado costuma ser dos mais longes, o domingo dos mais perto. O dono quer
poder dizer, para cada dia, **quais territórios têm preferência** nele. Se os
preferidos do dia acabam e a rodada ainda não terminou, o dirigente do dia
recebe os que faltam. A preferência é, portanto, uma ordem de escolha, e não
uma restrição.

**Campanha.** Uma campanha dura **um ou dois meses**, e a duração é
informada. Quando ela começa, a rodada em andamento **pausa** e uma
**rodada nova começa do zero**. Quando a campanha acaba (a meta é cobrir o
território no tempo designado), a rodada que estava pausada **volta de onde
parou**. O que foi feito nela antes continua feito.

**Mensagem de segunda.** Toda segunda-feira sai uma mensagem aos dirigentes
com o número dos territórios deles.

## O que isso pede do sistema, em termos de dados

Uma primeira ideia, para ser discutida. Nada disso está decidido.

- **Território:** número, nome ou cor, e as fotos (a geral é uma só).
- **Rodada:** tem um início e um fim, e pode estar ativa, pausada ou
  encerrada. É de um **tipo** (a comum ou a de uma campanha).
- **Campanha:** início, fim previsto, e a rodada própria que ela abre. Ao
  terminar, reativa a rodada que pausou. Duas rodadas ativas ao mesmo tempo
  nunca existem.
- **Território feito numa rodada:** qual território, em qual rodada, quando
  terminou e quem o fez. É daqui que sai "o que falta".
- **Atribuição:** dirigente, dia da semana, território, início e fim. É o
  que o dirigente tem em mãos até avisar que acabou.
- **Preferência do dia:** para cada dia da semana, a lista de territórios
  preferidos, em ordem.
- **Dirigente do dia:** fixo de segunda a sexta, em rodízio no fim de semana.

Como nas designações, **o que falta numa rodada é derivado**: não se guarda
"território 5 pendente", guarda-se o que foi feito, e o resto sai da conta.

## O que o Mii faria com isso

1. **Pedir território novo.** Quando um dirigente avisa que terminou, o Mii
   propõe o próximo: o primeiro território **preferido do dia dele** que
   ainda não foi feito na rodada ativa; se não houver, qualquer um que falte.
2. **Controlar a rodada.** Mostrar o que falta, o que está em andamento e com
   quem, e avisar quando a rodada fecha e outra começa.
3. **Campanha.** Pausar a rodada, abrir a da campanha e, no fim, retomar.
4. **Mensagem de segunda.** Montar o texto com os territórios de cada
   dirigente. O envio fica com o dono, pelo link `wa.me` já previsto no
   radar (a integração direta com o WhatsApp é cara).

O princípio de sempre vale: o sistema propõe e sinaliza, e nunca bloqueia.
O dono pode dar a um dirigente qualquer território, e a tela diz que ele
quebra a ordem da rodada ou a preferência do dia.

## O que fica fora da V1

- Cartas, carrinho e qualquer outra modalidade além de casa em casa.
- Quadras como unidade própria (a V1 trabalha com o território inteiro).
- Registro de resultados do campo (horas, revisitas, publicações).
- Dirigentes entrando no Mii para avisar sozinhos que terminaram. Na V1, o
  dono registra.

## O que o dono respondeu (02/10/2026)

- **Quem avisa que terminou:** na V1, **o dono registra**. O dirigente avisa
  por fora do Mii.
- **Dirigentes:** são **alguns** dos irmãos do cadastro, e não todos. Isso
  pede uma marca na pessoa ("é dirigente"), e não uma lista à parte.
- **Sábado e domingo:** o rodízio de dirigentes **não é feito no Mii**. Quem
  dirige cada sábado e domingo vem de fora; ao registrar, o dono diz quem foi.
- **Território pela metade:** se numa segunda o território não termina, ele
  **continua com o dirigente da segunda até ser terminado**. Enquanto isso,
  conta como pendente na rodada.
- **Fotos:** o dono já as tem. O Mii só precisa de um lugar para guardá-las
  e mostrá-las atrás do login.
- **A mensagem de segunda:** é enviada **num grupo**, onde ele marca os
  dirigentes com "@" e põe o número do território ao lado. Por isso o Mii
  **não precisa guardar telefone nenhum**: ele monta o texto (nome do
  dirigente e número do território, uma linha por dirigente) e o dono copia e
  cola no grupo, fazendo as marcações. O "@" em si é do WhatsApp e não se
  automatiza. Isso pode evoluir depois.
- **Quantos territórios:** são **30**. Podem mudar (juntar, dividir,
  renumerar), mas é raro. Então o cadastro de territórios tem edição, sem
  precisar de uma tela sofisticada.

### Uma regra nova: o dirigente faz outro território

Pode acontecer de o dirigente estar com o território 2 e fazer o 3, por
algum motivo. O Mii precisa aceitar isso, e a forma é separar duas coisas
que pareciam uma só:

- **O que o dirigente tem em mãos** (a atribuição): o território que ele
  deveria fazer.
- **O que foi feito** (o registro): qual território foi coberto, em que dia,
  e por quem.

Quando o dirigente do dia faz um território que não é o dele, o dono
registra **o que foi feito de fato**. O 3 passa a contar como feito na
rodada, e o 2 **continua com o dirigente, pendente**. Nada trava e nada é
reatribuído por conta própria: o Mii só mostra que o dirigente fez algo fora
do que tinha, como as etiquetas das designações. O mesmo vale para o dono
dar a um dirigente um território diferente do proposto.

Uma consequência que o dono ainda precisa confirmar: se o 3 era o que outro
dirigente estava fazendo, ele deixa de estar em andamento com esse outro.

### Mais respostas (02/10/2026)

- **Preferência do dia:** é uma **lista ordenada**; o 1º é o mais preferido.
  Entre os preferidos que ainda faltam na rodada, o Mii propõe o que está
  mais acima na lista do dia.
- **Campanha:** quando ela começa, os territórios que os dirigentes têm em
  mãos são **interrompidos** (voltam a ser pendentes da rodada que pausou).
  Durante a campanha vale a mesma regra de dia e de preferência.
- **Dirigente de segunda a sexta:** o fixo de cada dia **fica registrado no
  Mii**. Só o sábado e o domingo são informados a cada registro.
- **Território trocado:** ao registrar que quem tinha o 2 fez o 3, o Mii
  **avisa** quem estava com o 3 ("o dirigente fulano fazia o 3") e
  **pergunta se vamos trocar**. É aviso e pergunta, e nunca trava.
- **Histórico das rodadas:** o dono perguntou quanto isso pesaria. Pesa
  quase nada: uma rodada tem 30 territórios, e cada território feito é uma
  linha de poucas dezenas de bytes. Mesmo com uma rodada por mês, são
  centenas de linhas por ano, na casa de **dezenas de quilobytes**, e os
  backups mal notam. **Guarda-se tudo, sem limite de tempo.** O que pesaria
  seriam as fotos, e essas não entram na conta: ficam em arquivo.

## Resolvida em 05/10/2026

**O que "trocar" faz:** o dono escolhe **na hora**. Ao registrar que quem
tinha o 2 fez o 3, e o 3 era de outro dirigente, o Mii mostra as duas saídas
e o dono toca na que quiser: (a) o outro dirigente fica com o 2 que sobrou, e
quem fez o 3 recebe o próximo proposto; ou (b) o primeiro continua com o 2, e
o outro recebe o próximo proposto. O 3 conta como feito nos dois casos.

## Resolvida em 06/10/2026

**O território é do dia, em todos os dias, e não do dirigente.** Antes, só
nos dias com dirigente fixo (a terça, por exemplo) o território valia para o
dia; no sábado e no domingo ele ficava **com o dirigente que o recebia**. O
dono corrigiu: mesmo que outra pessoa dirija no sábado e no domingo, ela pega
o território **do dia** até fechá-lo. Consequências, já no código:

- Dar um território pede só o **dia** e o **território**. O dirigente deixou de
  ser perguntado, e só os dias em que há campo (Dias de campo) são oferecidos.
- Dar outro território à saída **substitui** o que ela tinha, inclusive
  atribuições antigas de dirigente (de antes da regra) — salvo no fim de semana,
  que pode levar mais de um (veja "O fim de semana com vários territórios").
- Quem terminou é dito **ao registrar o feito**. Nos dias com dirigente fixo, o
  Mii registra o primeiro deles; nos outros (o fim de semana), o "Terminou"
  pergunta quem dirigiu.
- A troca ("fez o de outro") passa a falar de **dias**: o território de
  quinta, e não o de um dirigente.

## Resolvida em 06/10/2026 (2): a rodada seguinte não espera

O dono pediu que, **quando os territórios livres da rodada acabam, a próxima
rodada já comece**, mesmo que a anterior ainda tenha territórios em mãos: se a
terça e a quarta ainda têm os últimos da rodada 3, os outros dias já entram na
rodada 4. As respostas dele, e o que o servidor passou a fazer:

- **Quando a rodada nova nasce:** no instante em que um dia vazio pede território
  e a rodada ativa não tem livre, **mas só ao salvar**. Propor (o Preencher) não
  grava nada; quem faz a rodada virar é salvar um território que já foi feito na
  atual, quando ela não tem livre.
- **A anterior fica "concluindo":** ninguém mais recebe território dela, o que
  está em mãos continua, e cada "terminou" conta **na rodada de onde o território
  saiu**. Ela fecha sozinha quando o último pendente é feito, ou quando ninguém
  mais tem em mãos o que falta (para não ficar aberta para sempre). Há no máximo
  uma concluindo por vez.
- **O que a rodada nova propõe:** a regra de sempre (preferência do dia primeiro),
  e depois **o feito há mais tempo**, no lugar do menor número. Quem nunca foi
  feito vai antes de todos, e o empate fica com o menor número. A data de cada
  território é a do último feito em **qualquer** rodada. Vale em todas as rodadas,
  não só na nova: sem nenhum histórico, a ordem continua sendo a dos números.
- **Só a rodada comum.** A campanha é um ciclo só e não sobrepõe. Se uma campanha
  começa com uma rodada concluindo, as duas pausam e as duas voltam como estavam.
- **O resumo** mostra a rodada ativa, com a anterior à parte, como "concluindo",
  e quantos territórios faltam para fechar.

## Resolvida em 06/10/2026 (3): sai a rodada

Depois de usar a rodada, o dono conversou com a pessoa que vai usar o sistema no
campo e trouxe a regra de verdade, que **não é um ciclo** (o raciocínio inteiro
está no [ADR 0010](adr/0010-territorio-fila-por-saida-sem-rodada.md)):

- cada **saída** (terça, quarta, quinta, sexta, sábado, domingo 1 e domingo 2) tem
  um **grupo de territórios permitidos**, e dentro dele vai **o feito há mais
  tempo**;
- terça a sexta não usam 1, 2, 3, 4, 7, 15, 16, 18, 20, 21 nem 26, 27, 28; o
  sábado usa qualquer um, menos 26, 27, 28; o domingo 1 usa 26, 27 e 28 (e pode
  receber outros para variar, mas só esses três são propostos); o domingo 2 usa, na
  casa X, 3, 6, 7, 9 e 14 a 22, e na casa Y, 1 a 14, 23 a 25 e 29 a 31;
- **a casa do domingo 2 é escolhida pelo dono a cada semana**;
- são **31** territórios;
- a **campanha** não pausa nada: durante ela, os ainda não feitos desde o início
  vêm primeiro;
- **não há histórico de partida**: quando o dono começar a usar, tudo vale "nunca
  feito".

Isso **substitui** o que o levantamento dizia da rodada (a seção "Rodada", a
campanha pausando a rodada e o "Histórico das rodadas") e as decisões de 06/10
sobre a rodada concluindo. A preferência por dia vira o grupo de territórios da
saída.

## Ajustes do dono em 05/10/2026

- **Cor do território:** deixa de ser texto livre e passa a ser escolhida
  num seletor de cor (guardada como `#rrggbb`).
- **Dias de campo:** uma aba própria dentro de Território. Os sete dias da
  semana se ligam e desligam (hoje não há campo na segunda, mas pode passar a
  haver). A preferência de territórios serve sobretudo ao sábado e ao
  domingo, mas vale para qualquer dia.
- **Dirigente do campo:** a marca fica no **cadastro do irmão**, e não numa
  lista à parte. Um irmão de campo não precisa participar da Escola, então
  quem é dirigente pode ficar sem nenhuma parte.
- **A mensagem de segunda** (parte futura) segue este modelo, que o dono
  manda no grupo. O dirigente é marcado com "@" em todos os dias (ajuste de
  06/10/2026: antes o fim de semana ia sem "@"). Na saída com casa, a casa vem
  antes do dirigente, como em `Domingo (Casa, @Dirigente) - 22`:

      Os territórios da semana 28/09:

      - Terça (@Dirigente) - 24
      - Quarta (@Dirigente) - 25
      - Quinta (@Dirigente) - 11
      - Sexta (@Dirigente) - 13
      - Sábado (@Dirigente) - 21
      - Domingo (@Dirigente) - 22

  A data do cabeçalho é a segunda-feira da semana. Só entram os dias que
  têm campo (aqui, de terça a domingo).
- **Mais de um dirigente no mesmo dia:** na terça há dois dirigentes que se
  alternam semana a semana. O cadastro do dia aceita vários dirigentes; quem
  dirige em cada semana é decidido na rodada (parte seguinte), alternando entre
  os cadastrados.
- **Preferência de território:** é opcional em todos os dias.

## Como a rodada funciona (parte 23.2, 06/10/2026)

- **Guarda-se o que foi feito e o que cada dirigente tem em mãos.** O que
  falta sai da conta, como nas designações.
- **Proposta:** o primeiro território preferido do dia que falta e que
  ninguém tem em mãos; se não houver, o de menor número entre os livres.
- **"Terminou":** o território conta como feito na rodada e sai das mãos do
  dirigente, que passa a precisar de um novo (o Mii propõe, o dono aceita ou
  escolhe outro).
- **"Fez outro":** se o dirigente fez um território que estava com outro, o
  Mii pergunta o que fazer: ou o outro fica com o que sobrou, ou o dirigente
  continua com o seu. Em ambos o território feito conta, e quem ficou sem
  território recebe uma proposta.
- **A rodada fecha sozinha** quando o último território é feito, e a próxima
  começa no registro seguinte. Para lançar o que já foi feito antes do Mii,
  basta registrar cada território com a data certa.
- **Sinais, não recusas:** dar um território já feito, ou que está com outro,
  ou que não é o proposto, é aceito e vem com um aviso.
- **A tela:** Território passa a abrir na aba Rodada. As abas são Rodada,
  Territórios e Dias de campo.

## Território do dia, campanha e mensagem de segunda (06/10/2026)

- **Território do dia:** na terça, os dois dirigentes que se alternam usam o
  **mesmo** território; ele é do dia, e não de cada um. Nos dias sem dirigente
  fixo (o fim de semana), quem dirigiu é informado e o território fica com o
  dirigente que o recebeu.
- **Campanha:** ao começar, a rodada em andamento fica em pausa, os
  territórios em mãos são interrompidos (voltam a pendentes) e uma rodada
  nova, de campanha, começa do zero. Ao acabar, a rodada da campanha se
  encerra e a pausada volta de onde parou. O dono encerra; passada a data
  prevista, a tela avisa. Duração de um ou dois meses.
- **Mensagem de segunda:** aba própria no Território. Monta o texto no modelo
  do dono a partir do território de cada dia. Nos dias com dois dirigentes,
  sugere o que não dirigiu na última mensagem copiada (lembrado no aparelho).

## As abas do Território (atualizado em 07/10/2026)

A tela **Território** tem duas abas. **Fila** é o trabalho do dia a dia, numa
tela só: a fila, a semana do campo (Preencher, Terminou), a mensagem de
segunda e o registro de um território feito. **Relatório** é o registro, só
para ler. O que se mexe de vez em quando fica no Cadastro do campo, em
outras três abas: Territórios (com as fotos), Dias de campo (com as saídas) e
Campanha.

## O relatório (07/10/2026)

O território é também **registro**: o dono precisa saber quando foi pego,
quando foi entregue e por quem, e (todo mês e a cada 6 meses) se cada
território foi feito e quantas vezes. A aba Relatório mostra um cartão por
território ativo, com uma linha por vez: quem fez, quando pegou e quando
entregou. Ela alterna entre **Mês** e **6 meses** (a janela termina no mês escolhido
e abre no mês corrente, por exemplo maio a outubro). As setas andam sempre um
mês, e a janela desliza; não há futuro, então **Próximo** fica
desativado no mês corrente, e o atalho "Voltar ao mês atual" (sob o título) some.

De onde vem cada dado:

- **Entregou e quem fez:** `territorio_feito.data` e `.dirigente_id`.
- **Pegou:** o `inicio` da atribuição que o feito fechou, ligada pela coluna
  `territorio_feito.atribuicao_id` (migração `e6c1a8d4f927`). É o dia em que o
  dirigente **sai ao campo** com o território (decisão do dono, 07/10/2026), e
  não o dia em que a semana foi salva. Desde 08/10/2026 (ADR 0013) a tela do campo
  tem **semana**: "Semana do dia 05/10/2026" é a segunda-feira, e a terça é 06/10, a quarta 07/10.
  O Salvar semana grava, para cada lugar, o dia dele naquela semana; não há campo
  "Pegou em" no cartão (para corrigir, o Editar do relatório). Depois de um
  "Terminou", o próximo território proposto sai **no mesmo dia da semana seguinte**.
  O "Terminou" pergunta **em que dia da semana** foi entregue e só oferece os dias
  a partir de quando o território foi pego, então a ligação não se perde pelo
  cartão; o relatório só diz "Pegou: não registrado" para o que foi lançado à
  mão sem o dia.
- **Em mãos agora:** a atribuição aberta, com o seu início.

A migração ligou os feitos que já existiam pela regra que o relatório usava
antes (mesmo território, fim na data do feito, início mais recente; cada
atribuição serve a um feito só). O que não casou fica sem ligação.

**Registrar e corrigir.** "Registrar território feito" pede o **dia em que
entregou** e, opcionalmente, o **dia em que pegou**; com ele, o registro nasce
completo (uma atribuição já terminada, ligada ao feito). No Relatório, quem
altera o campo vê **Editar** (quem fez, dia em que pegou, dia em que entregou;
pegou vazio diz "não sei" e apaga a atribuição ligada) e **Apagar** (com
confirmação; leva junto a atribuição que o feito fechou, e o território volta na
fila como se não tivesse sido feito). Rotas: `PUT` e `DELETE
/api/campo/feitos/{id}`. O que a rodada antiga guardou fica como história e não
se corrige. Erros: `pegou_depois_de_entregar` (422), `ja_feito` (409, outra vez do
mesmo território no dia) e `feito_inexistente` (404).

Decisões do dono: os territórios não feitos também têm cartão; o registro tem
de permitir corrigir. **Fora do escopo, a
propor:** exportar ou imprimir; pedir o nome do dirigente já ao atribuir (daria
"quem pegou" também ao que está em mãos); e uma chave estrangeira entre o feito
e a atribuição, mais robusta que a inferência por data, ao custo de uma
migração.

## O fim de semana com vários territórios, e a saída que não acontece (08/10/2026)

Decisões do dono, com o porquê no [ADR 0011](adr/0011-varios-territorios-por-saida-e-saida-que-nao-acontece.md):

- **Mais de um território por saída.** Nos dias em que "quem dirigir pega o
  território" (hoje, sábado e domingo; a regra vem do cadastro dos dias), o cartão da
  saída pergunta **quantos territórios** a semana leva, e mostra uma **vaga** para
  cada um. O Preencher propõe um território diferente para cada vaga vazia. Cada
  território termina sozinho, com o seu "Terminou", e o que não terminou segue em
  mãos. Salvar troca só o território da vaga que mudou (`no_lugar_de`) ou acrescenta
  o das vagas novas (`acrescentar`).
- **Saída que não acontece na semana.** Cada cartão tem o botão **Sem saída nesta
  semana** (e **Vai ter saída**, para desfazer), para a data do dia na semana
  mostrada. A marca fica no banco (`lugar_sem_saida`, por data e posição). O Preencher
  não propõe para a saída marcada, a mensagem de segunda não traz a linha dela, e o
  que estava em mãos continua em mãos, podendo ser terminado.
- **Mensagem de segunda:** a saída com mais de um território junta os números:
  `- Sábado (@Dirigente) - 21 e 23` (três: `21, 23 e 30`).

## A semana da visita do superintendente (08/10/2026)

Decisões do dono, com o porquê no [ADR 0012](adr/0012-semana-da-visita-do-superintendente.md):

- **Uma chave no topo da semana do campo**, "Semana da visita". Ligada, o dono põe à
  mão os territórios que quiser em **cada dia de campo** (todos perguntam "quantos
  territórios"), sem a fila: não há Preencher, e a escolha não leva aviso de fila nem
  de grupo (só o de um território que já está em mãos).
- **O superintendente** é **um** irmão, que só muda de quatro em quatro anos: uma caixa
  "Superintendente de circuito" no cadastro de irmãos (marcar outro tira a marca do
  atual). Ele não precisa ser dirigente do campo nem fazer parte da Escola. Na visita ele
  é o dirigente de tudo, sem escolher: o "Terminou" o registra sem perguntar, e a mensagem
  de segunda o marca em todas as linhas. Sem ninguém marcado, a chave avisa e não liga.
- **O "Pegou em" da visita** vem do dia dela: a terça da visita que começa na segunda 05/10
  é 06/10, e não a próxima terça.
- **Ao ligar, o que estava em mãos:** "Pausar e retomar depois da visita" (o padrão; o
  território volta para a mesma saída, com o mesmo "pegou") ou "Terminar todos agora"
  (a tela pergunta quem dirigiu cada um e a data, e registra cada feito).
- **Ao desligar,** para cada território que ficou em mãos na visita: "Foi feito" (com a
  data; vira feito do superintendente) ou "Volta para a fila" (sem contar como feito). O
  que estava pausado volta para as suas saídas.
- Os feitos da visita contam na fila e aparecem no relatório como qualquer outro.
- Não há prazo automático: o dono liga e desliga.

## O calendário e a escala do campo (09/10/2026)

Pedido do dono: o Mii já deveria receber os dirigentes de fim de semana do mês, que ele
decide olhando o calendário, e a mensagem de segunda deveria sair sozinha, sem escolher quem
dirige a terça. A solução é uma aba **Calendário** em Território ([ADR 0014](adr/0014-escala-do-campo.md)).

Respostas do dono:

- **Terça.** Sem escala para a data, a mensagem traz **os dois dirigentes fixos**
  (`- Terça (@A e @B) - 24`). Com escala, vale a escala.
- **"1 ou 2 saídas no fim de semana"** é **quantas saídas o dia tem**: o calendário passa a
  ser o lugar do "Sem saída nesta semana". O "quantos territórios" do cartão não mudou.
- **A casa do domingo** também se escolhe no calendário.
- **Data sem escala** volta ao jeito de antes (os fixos do dia; sem fixos, o "Terminou"
  pergunta e a mensagem sai sem o "@").

## A visita vem dos Eventos (09/10/2026)

Pedido do dono: em Eventos ele já cadastra a visita do superintendente e a data, e o
Território deveria aproveitar isso ([ADR 0015](adr/0015-a-visita-vem-dos-eventos.md)).

- **A marca** é uma caixa no evento, e não a descrição.
- **Ao virar a semana**, a visita liga sozinha e **pausa** o que estava em mãos.
- **Desligar** continua à mão (pergunta o que foi feito); depois do domingo a tela lembra.
- **No Calendário**, o superintendente já aparece como dirigente na semana da visita, mesmo
  antes de ligar, e a **mensagem de segunda** o usa.

## Fechar a semana (09/10/2026)

Ideia do dono: em vez do "Terminou" de cada cartão, ao passar a semana o Mii faz um resumo de
tudo: o território continua, vai para a próxima ou terminou (e se foi no dia da saída), e a
semana seguinte já vem com a nova sugestão ([ADR 0016](adr/0016-fechar-a-semana.md)).

Decisões do dono:

- **O padrão de cada território é "Continua"**, para um clique sem querer não registrar um
  feito falso.
- **Na semana da visita**, o fechamento é o encerrar que já existia: a visita acaba com a
  semana.
- **O "Terminou" por cartão sai** (migração completa, sem atalho), para não haver duas
  funcionalidades em conflito.
- **Um botão mais um aviso** ("a semana anterior ainda está em aberto"), e não a abertura
  automática.

## Sem chave da visita, e a semana seguinte só depois de fechar (09/10/2026)

Duas decisões do dono, na sequência do fechamento ([ADR 0016](adr/0016-fechar-a-semana.md)):

- **Não há mais liga e desliga da visita.** Cadastrada a visita em Eventos, o Território já
  muda para o molde da visita; o fechamento faz as perguntas dela, como o encerrar fazia.
- **A semana seguinte só se mostra se a anterior foi fechada.** A regra não vale quando a
  semana seguinte é a da visita. Semanas que já passaram andam livremente.
- **No Calendário**, a data aparece uma vez, no topo do cartão.

