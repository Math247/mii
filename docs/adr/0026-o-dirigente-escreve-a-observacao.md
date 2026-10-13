# ADR 0026 — O dirigente escreve a observação do território em mãos

**Estado:** aceita · **Data:** 13/10/2026 · **Altera** o
[ADR 0020](0020-a-enquete-do-campo-e-as-quadras.md) num ponto (quem escreve o texto da nota)

## Contexto

Desde a enquete (ADR 0020), "Até onde foi feito" tem duas partes: o estado das quadras e
um texto livre, a observação. O dirigente só lia as duas em Meu campo. As quadras ele
informa pela enquete do dia, que não se edita, e quem errou pede a correção ao
administrador. O texto, porém, ficou preso na mesma regra sem precisar dela: o dono
pediu que o dirigente possa anotar o que as quadras não dizem, como "fizemos um L na
quadra B", e que o administrador veja o que ele escreveu, e vice-versa.

## Decisão

**A observação é uma só, e o dirigente também a escreve.** Em Meu campo, o lápis abre só
o campo "Observação"; as quadras continuam só de leitura ali. O texto gravado é o mesmo
`atribuicao.nota` que quem altera o campo edita pelo cartão da semana: vale o último que
gravou, com o nome e o dia (`nota_por`, `nota_em`), então cada lado lê o que o outro
escreveu. Texto vazio apaga, como já era.

A rota é própria, `PUT /api/meu-campo/atribuicoes/{id}/nota`, e não a do campo
(`PUT /api/campo/atribuicoes/{id}/nota`) aberta ao dirigente. A do campo aceita as quadras
e exige quem altera o campo; abri-la pediria uma segunda regra dentro dela para recusar as
quadras ao dirigente. A nova aceita só o texto, pede sessão e CSRF, e confere, como a
resposta da enquete, que a atribuição é de uma saída que a pessoa dirige nas semanas do
Meu campo, com a marca de dirigente. O que não é dele recebe 404, como o que não existe.
Ela entra na lista fixa do teste estrutural do dirigente.

## Consequências

Um texto só evita duas notas que se contradizem e não pede migração. O custo é que um pode
apagar ou sobrescrever o que o outro escreveu; o nome de quem anotou por último fica à
vista, e isso basta enquanto os dirigentes forem poucos e conhecidos. Se virar problema, o
passo seguinte é guardar as observações como lista, cada uma com autor, em vez de um campo.
