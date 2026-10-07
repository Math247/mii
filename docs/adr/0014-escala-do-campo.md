# ADR 0014 — A escala do campo: quem dirige, por data

**Estado:** aceita · **Data:** 09/10/2026 · **Muda** a decisão 15 do design system
("Quem dirige é só da mensagem") e o `localStorage` que alternava os dois dirigentes
da terça · **Usa** o [ADR 0011](0011-varios-territorios-por-saida-e-saida-que-nao-acontece.md)
(`lugar_sem_saida`) e o [ADR 0013](0013-o-territorio-tem-semana.md) (a data de cada lugar)

## Contexto

Quem dirige cada saída **não ficava gravado em lugar nenhum**. A Mensagem de segunda tinha
um seletor "Quem dirige" por lugar, que era estado do componente e se perdia ao fechar a
tela; a alternância dos dois dirigentes da terça vivia no `localStorage` de um aparelho. O
"Terminou" tinha outro seletor, e na terça gravava sempre o primeiro fixo, mesmo quando
quem dirigiu foi o outro. A casa do domingo e o "Sem saída nesta semana" eram decididos no
cartão da semana.

O dono monta os dirigentes do mês de uma vez, olhando o calendário, e queria dizer isso
uma vez só: a mensagem de segunda sairia sozinha.

## Decisão

**A aba Calendário**, ao lado de Fila e Relatório. Um cartão por data do mês (só dos dias
com campo), com, para cada saída do dia: **quem dirige**, **a casa** (quando a saída tem
variantes) e **"Sem saída"**. Cada mudança grava na hora.

**A escala é guardada por lugar** (data e posição), na tabela `escala_do_campo`, e não na
`atribuicao`: ela existe antes do território (o mês é montado quando ainda não há
atribuição), e uma saída de fim de semana pode levar vários territórios com um dirigente
só. A linha tem `dirigente_id` e `saida_id` (a casa), e nunca os dois vazios: voltar ao
padrão apaga a linha. O "sem saída" continua em `lugar_sem_saida`, e o calendário usa as
mesmas rotas.

**Quem dirige, nesta ordem**, na mensagem e no "Terminou": o superintendente (na visita);
a escala da data; os dirigentes fixos do dia; ninguém. Na terça sem escala, a mensagem traz
**os dois fixos** (`- Terça (@A e @B) - 24`). O sistema propõe e não trava: uma data sem
escala funciona como antes.

**O "Terminou" não adivinha.** Com a escala, ou com um único fixo, registra sem perguntar.
Com **dois fixos e nenhuma escala**, pergunta quem dirigiu, só entre os fixos: gravar o
primeiro era gravar o nome de quem pode não ter dirigido.

**Saem da Fila** o seletor de casa e o botão "Sem saída nesta semana" (o cartão mostra a
casa e a marca e manda para o Calendário), e saem da mensagem os seletores "Quem dirige".

**Rotas:** `GET /api/campo/escala?de=&ate=` (qualquer sessão, até 62 dias; devolve a escala,
as marcas de sem saída e os territórios de cada lugar), `PUT` e `DELETE
/api/campo/escala/{data}/{posicao}` (administrador e papel `territorio`). O servidor recusa
uma data sem saída ativa naquela posição, uma casa de outro dia ou posição, e quem não é
dirigente. Apagar uma pessoa apaga a escala dela.

## Consequências

- O que o dono monta num dia vale para o mês, e a mensagem de segunda deixa de ser um
  trabalho semanal.
- O "quantos territórios" do cartão continua na Fila: ficou fora deste ajuste.
- Um território já salvo numa casa não muda de casa sozinho quando a escala muda: o cartão
  mostra a casa da escala, e salvar de novo grava a nova.
- Tirar a marca de dirigente de quem está numa escala futura não é bloqueado: a escala fica,
  e o seletor deixa de listar o nome.

## Alternativas descartadas

- **Uma coluna na `atribuicao`.** A escala precisa existir antes do território, e uma saída
  com vários territórios teria o dirigente repetido, com risco de divergir.
- **Gravar a escala só na mensagem.** Era o que existia: se perdia ao fechar a tela.
- **Uma grade de sete colunas.** Não cabe no celular; a lista por semana, sim.
