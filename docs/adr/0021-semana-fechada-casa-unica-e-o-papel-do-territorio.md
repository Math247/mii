# ADR 0021 — A semana fechada, a casa única, o fixo do relatório e o papel do território

**Estado:** aceita · **Data:** 09/10/2026 · **Usa** o
[ADR 0014](0014-escala-do-campo.md) (a escala), o
[ADR 0016](0016-fechar-a-semana.md) (Fechar a semana) e o
[ADR 0018](0018-o-papel-dirigente-e-meu-campo.md) (a trava invertida)

## Contexto

Quatro pedidos do dono, feitos olhando o campo em uso, que tocam a mesma área e por isso
andam juntos:

1. Num dia com dois dirigentes fixos, o Fechar a semana perguntava "quem dirigiu" a cada
   território, e a resposta era sempre a mesma.
2. No domingo, uma das casas leva consigo o Domingo 1 e a outra é a única saída do dia, e
   o dono marcava "Sem saída" à mão no Domingo 1 toda vez que escolhia a segunda.
3. A semana fechada se alterava: nenhuma rota conferia `semana_fechada`, que só servia
   para dois avisos e para liberar a seta da semana seguinte.
4. O papel `territorio` "alterava o campo e via o resto", e o dono quer que ele veja e
   altere **só o campo**.

## Decisão

**O fixo que vai ao relatório é cadastro do dia.** `dirigente_do_dia.vai_ao_relatorio`,
com um índice único parcial que garante um só por dia, e escolhido em Dias de campo quando
há dois ou mais fixos. A marca fica no dia, e não na saída, porque os fixos são do dia (o
Domingo 1 e o Domingo 2 têm os mesmos). Só o relatório muda: o Calendário e a mensagem de
segunda continuam com os dois, e o aviso da véspera e a enquete também. No Fechar a semana
a ordem é visita, atribuição, escala, **o do relatório**, fixo único, e só então a
pergunta. A escala de um dirigente ainda vale mais que a marca: se o dono escalou um, foi
ele quem dirigiu.

**A casa única é uma marca na saída, derivada na leitura.** `saida_de_campo.unica_do_dia`.
Quando a escala escolhe uma saída com a marca, as outras posições com saída ativa naquele
dia da semana ficam sem saída (`campo.sem_saida_pela_casa`). O resultado **não é gravado**
em `lugar_sem_saida`, de propósito: trocar a casa no Calendário desfaz o efeito sozinho, e
o "sem saída" marcado à mão nunca é apagado por engano. As duas leituras que alimentam
tudo (`campo.estado` e `escala.listar`) já devolvem a lista junta, então o Preencher, a
mensagem de segunda, o Meu campo e o aviso a respeitam sem mudar nada. A resposta diz qual
casa derrubou o lugar (`pela_casa`), e o Calendário mostra a caixa marcada e travada.

**A semana fechada não se altera.** `campo.conferir_semana_aberta` roda dentro da transação
de cada escrita com data (atribuir, registrar feito, liberar, sem saída, escala, encerrar a
visita) e levanta `SemanaFechada`, que um tratador único em `main.py` responde como 422
`semana_fechada`. Um tratador só, e não um `try` em cada rota, pelo mesmo motivo do
`PoolTimeout`: a rota que esquecesse ficaria aberta. Ficam livres, de propósito, o
**Relatório** (corrigir e apagar um feito, como o aviso da tela já orientava), a **nota**
do território (é da atribuição, que atravessa semanas) e a enquete. Não há "reabrir": foi
decisão do dono. A tela trava os mesmos controles, mas o servidor é quem manda.

**O papel `territorio` perde a reunião.** Mais uma trava invertida, como a do dirigente:
`usuario_atual` passa a recusar também o `territorio`, e as rotas de leitura do campo usam
a nova `leitura_do_campo` (que recusa só o dirigente). A escrita do território passa a
depender dela. Uma rota de leitura nova nasce fechada para os dois, e um teste estrutural
(`test_a_lista_exata_do_que_o_territorio_le`) lista exatamente o que o `territorio` lê. No
front, o menu, o Início e as rotas dele não levam à reunião, e qualquer endereço da reunião
cai no campo.

## Consequências

- Fechar a semana por engano trava a semana. Quem fechou sem querer só a destrava mexendo
  no banco. Se isso incomodar, "reabrir" é uma rota e um botão, e fica para um pedido.
- `semana_fechada` só chega ao front para as últimas oito semanas; nas mais antigas a tela
  não trava, mas o servidor recusa, e a mensagem explica.
- O `territorio` não vê mais a página das pessoas. O superintendente e os dirigentes ainda
  chegam ao campo por `/api/dirigentes`, que é do campo.
- Duas migrações, ambas com `downgrade`: `e1b6f4c8a253` (o fixo do relatório) e
  `f2c7a5d9b364` (a casa única).
