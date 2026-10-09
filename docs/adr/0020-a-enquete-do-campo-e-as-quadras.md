# ADR 0020 — A enquete do campo e as quadras do território

**Estado:** aceita · **Data:** 09/10/2026 · **Usa** o
[ADR 0016](0016-fechar-a-semana.md) (Fechar a semana), o
[ADR 0018](0018-o-papel-dirigente-e-meu-campo.md) (Meu campo e a trava invertida) e o
[ADR 0019](0019-o-aviso-da-vespera.md) (o Web Push)

## Contexto

Até aqui, o Mii sabia **quem** dirige e **qual** território, mas só o administrador dizia,
no fim da semana, o que aconteceu: se o território terminou, se continua, se voltou para a
fila. O dirigente escrevia "até onde foi feito" num texto livre, que o administrador lia
sem poder contar com ele.

O dono pediu que o próprio dirigente informe, no dia, como foi o campo: terminou, vai
continuar (e o que já foi feito) ou não houve campo. Quem decide continua sendo o
administrador, no Fechar a semana, mas ele passa a **partir** do que o dirigente disse.

## Decisão

**O território tem quadras, e o estado de cada uma anda com a atribuição.**
`territorio.quadras` (1 a 26) diz quantas há: 1 é a A, 2 é a A e a B. Em
`atribuicao.quadras_feitas` e `quadras_em_parte` mora o estado de cada quadra pelo índice
(0 = A); **pendente** é o que não está em nenhuma das duas, e um CHECK impede a mesma
quadra nas duas. Mora na atribuição, e não no território, pelo mesmo motivo da nota: o
estado atravessa as semanas enquanto o território continua e recomeça vazio quando ele é
dado de novo. "Até onde foi feito" passa a mostrar `Quadra A em parte · Quadras B e C pendentes`, junto
com o texto livre.

**A enquete é uma resposta que não se edita.** `relato_do_campo` guarda, por atribuição e
data, `terminou`, `continua` ou `sem_campo`, e, em `continua`, as quadras que o dirigente
marcou naquele dia. A restrição `UNIQUE (atribuicao_id, data)` é a garantia: a segunda
resposta recebe 409, sem depender de cuidado da tela. O dirigente só responde as saídas
dele (as mesmas de `GET /api/meu-campo`), e só o que já aconteceu.

**A quadra só avança.** `campo.avancar` une o que o dirigente marcou ao que já havia: feita
sai de "em parte", e nada volta para pendente. Na semana seguinte, as quadras feitas vêm
travadas na enquete, e a que estava em parte só sobe para feita. Quem desfaz é o
administrador.

**O dirigente deixa de escrever a nota.** `PUT /api/campo/atribuicoes/{id}/nota` passou a
`ExigeEscritaDoTerritorio`, e leva também as quadras. É a decisão do dono: se o dirigente
errou na enquete, avisa o administrador, que corrige pelo lápis ao lado de "Até onde foi
feito". A rota saiu da lista fixada de `qualquer_sessao`, que ganhou
`POST /api/meu-campo/relatos` no lugar.

**O relato não fecha nada.** Terminar, continuar ou voltar para a fila continua sendo do
Fechar a semana. A diferença é que ele abre com a resposta do dirigente escolhida (quem
disse que terminou já vem como "Terminou", no dia dele), e cada linha mostra "Fulano
informou em quarta-feira, 07/10/2026: terminou o território". O cartão da semana não
repete a frase: mostra só o resultado, em "Até onde foi feito". O administrador muda o que quiser. O que o dirigente informou de quadras anda
na hora, porque é o que o próximo dirigente precisa ler.

**A hora é cadastro.** `dia_do_campo.hora_da_enquete` (padrão 12h) diz quando o Mii
pergunta, por dia, em Dias de campo: o dono põe 20h no sábado e no domingo. Nada de hora
mora no código.

**O envio reaproveita o aviso da véspera.** `python -m app.avisos enquete`, chamado de
hora em hora por `scripts/avisar-enquete.sh` (timer `mii-enquete`), calcula quem dirigiu
hoje (`meu_campo.para_a_enquete`, a mesma regra de quem dirige) e manda o Web Push. Só
vai a quem tem território em mãos **sem resposta** na data. `aviso_enviado` ganhou o
`tipo` (`vespera` ou `enquete`) na chave, para uma não consumir a outra, e a notificação
leva `tag` por tipo, para a enquete não apagar o aviso da véspera no aparelho. O comando
sem argumentos manda a enquete cuja hora é a de agora ou das duas horas anteriores:
cobre o notebook que ligou depois da hora, sem acordar ninguém de madrugada.

## Consequências

- Terça com dois fixos e sem escala: os dois recebem, e quem responder primeiro fecha a
  enquete daquela data. O outro, ao tentar, só vê a resposta (409 vira atualização).
- Reduzir `quadras` de um território em mãos deixa índices acima do novo número nas listas
  da atribuição; a tela os ignora e o administrador os corrige pelo lápis. Não se tentou
  "limpar" na hora, porque desfazer a redução recuperaria o estado.
- A enquete de uma saída à tarde recebida às 12h pode ser respondida depois: a tela de
  Meu campo a mantém aberta até o dirigente responder, enquanto a saída estiver na semana
  que ela mostra (esta e a seguinte).
- A migração é uma só (`d9a5e3b7c142`) e tem `downgrade`, testado no banco de
  desenvolvimento.
