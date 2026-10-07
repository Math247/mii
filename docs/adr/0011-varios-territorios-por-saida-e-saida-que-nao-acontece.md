# ADR 0011 — Mais de um território por saída, e a saída que não acontece

**Estado:** aceita · **Data:** 08/10/2026 · **Muda** uma regra do
[ADR 0010](0010-territorio-fila-por-saida-sem-rodada.md) ("o lugar nunca fica com
dois")

## Contexto

O ADR 0010 fez do **lugar** (um dia e uma posição nele) a unidade do campo: cada
saída tinha **um** território em mãos, e dar outro **substituía** o que havia. O
banco garantia isso com um índice único em `atribuicao`.

O dono descreveu duas situações que esse modelo não cobre:

1. **No fim de semana, uma saída pode levar mais de um território** na mesma
   semana (o sábado com dois, por exemplo).
2. **Em algumas semanas uma saída não acontece** (o domingo do morro). Desligá-la no
   cadastro (`saida_de_campo.ativa`) não serve: é permanente, e a saída volta na
   semana seguinte.

## Decisão

**Várias atribuições por lugar.** O índice `atribuicao_uma_aberta` sai, e fica um
índice comum só para a consulta (`atribuicao_abertas_do_lugar`). Quem decide quando
**substituir** e quando **acrescentar** é o código, e não mais uma restrição do
banco. `POST /api/campo/atribuicoes` tem três jeitos:

| Pedido | Efeito |
| --- | --- |
| nenhum campo extra | substitui **tudo** o que o lugar tinha (a troca de casa do domingo usa isso) |
| `no_lugar_de` = id de uma atribuição aberta **deste lugar** | fecha só ela (`substituida`) e o território novo entra no lugar dela |
| `acrescentar` | não fecha nada: o lugar ganha mais um |

Os dois campos juntos são recusados (422), e `no_lugar_de` de outro lugar, que não
existe ou que já terminou dá `atribuicao_invalida` (422).

**Cada território termina sozinho.** O "Terminou" é por território, e o que não
terminou continua em mãos. Quando o lugar tem dois, `_a_do_dirigente` só usa a
posição da saída se houver **um** território nela; com dois, só o território feito
diz qual era (senão se levantaria uma troca que não existe).

**O servidor propõe por vaga.** `GET /api/campo/propostas` trata cada id em
`saidas` como uma vaga: a mesma saída repetida pede mais de um território, sem
repetir. O servidor deixou de descartar o lugar que já tem território em mãos: quem
sabe quais vagas estão vazias é a tela, que pede só o que falta.

**A saída que não acontece é uma marca por data.** A tabela `lugar_sem_saida` guarda
a **data** e a **posição** (o lugar, e não a saída: as casas do domingo são
variantes do mesmo lugar). O dia da semana sai da data. `PUT` e
`DELETE /api/campo/sem-saida/{data}/{posicao}` marcam e desmarcam; `GET /api/campo`
devolve as marcas da última semana em diante. A marca não tira o que estava em
mãos: o território segue com a saída, esperando a próxima vez. O Preencher não
propõe para ela, e a mensagem de segunda não leva a linha.

## Consequências

- No cartão, cada território é uma **vaga**; a pergunta "quantos territórios" só
  aparece nos dias sem dirigente fixo, e essa regra vem do cadastro dos dias.
- A mensagem de segunda junta os números da saída: `- Sábado (@Dirigente) - 21 e 23`.
- `AtribuicaoFeita` passa a devolver o `id` da atribuição que nasceu, para a tela
  guardar nela os avisos do salvamento.
- Voltar atrás (`downgrade`) fecha, como `substituida`, o que passar de um por
  lugar (fica o de maior id) antes de recriar o índice único; a tabela de marcas
  é apagada.

## Alternativas descartadas

- **Um total para o fim de semana inteiro**, repartido pelo Mii entre as saídas: o
  dono quer dizer quantos cada saída leva.
- **Terminar os territórios juntos**: um deles pode ficar em mãos sem o outro.
- **Usar `ativa` para a saída que não acontece**: é permanente, fácil de esquecer
  ligada ou desligada, e a saída desligada não pode mais ser terminada.
- **Guardar a marca só na tela**: a mensagem copiada em outro dia sairia com a linha
  do morro.
