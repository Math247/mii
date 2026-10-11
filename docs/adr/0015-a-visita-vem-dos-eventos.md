# ADR 0015 — A visita do superintendente vem dos Eventos

**Estado:** aceita · **Data:** 09/10/2026 · **Muda** o "nada acontece sozinho: o dono
liga e desliga" do [ADR 0012](0012-semana-da-visita-do-superintendente.md): a chave sai
· **Usa** o [ADR 0014](0014-escala-do-campo.md) (o Calendário)

## Contexto

O dono já cadastra a visita em Eventos, com a data. O Território não sabia: ele tinha de
lembrar de ligar a chave "Semana da visita" na segunda, e o Calendário só mostrava o
superintendente depois disso. A mesma informação era dita duas vezes.

## Decisão

**O evento ganha uma marca**, `evento.visita` (caixa "É a visita do superintendente" no
formulário). Uma marca explícita, e não a leitura da descrição, que é texto livre: um erro
de digitação quebraria a integração em silêncio.

**A visita vale de quarta a domingo**, começando na quarta cadastrada no evento. A terça
da mesma semana segue normal: mantém os dirigentes e a fila habituais. A primeira leitura
do campo entre quarta e domingo (`GET /api/campo`) dispara `visita.ligar_a_da_semana()`;
as atribuições anteriores dessas saídas ficam **pausadas**, enquanto as de terça não são
tocadas. Não há agendador no Mii: a primeira leitura dentro desse intervalo a liga. Ela
não faz nada se já há visita em andamento, se nenhum irmão está marcado como
superintendente, ou se a visita daquela semana já foi ligada antes: **encerrar à mão
vale**, e a leitura seguinte não a liga de novo. Duas leituras ao mesmo tempo não ligam
duas: o índice `visita_uma_ativa` recusa a segunda, e a transação da pausa desfaz-se com
ela.

**Não há chave, nem para ligar nem para desligar** (o dono não quer mais o liga e desliga).
A visita liga pelo evento e acaba em "Fechar a semana" ([ADR 0016](0016-fechar-a-semana.md)),
que faz as perguntas da visita (o que foi feito, o que volta para a fila). Isso o Mii não
adivinha, e por isso não encerra sozinha. Depois do domingo, a tela só lembra: "A semana da
visita acabou. Use Fechar a semana". A rota `POST /api/campo/visita` e o formulário de
ligar foram removidos.

**O Calendário mostra o superintendente** de quarta a domingo em toda semana com evento de
visita, meses antes de ligar (`semanas_de_visita` no `GET /api/campo/escala`), e a
**Mensagem de segunda** faz o mesmo, ainda antes de a visita ligar. Na terça, ambos usam a
escala e os fixos normalmente. Sem superintendente marcado no cadastro, o Calendário avisa
e a mensagem segue com a escala e os fixos.

## Consequências

- Uma leitura passa a poder gravar. É deliberado e fica restrito a um caso (a visita da
  semana, uma vez); o custo é uma consulta a mais por leitura.
- Quem abre o Território pela primeira vez na semana (qualquer papel) é quem a liga.
- Quem abre o Território pela primeira vez de quarta a domingo (qualquer papel) é quem a liga.
- Se a semana é marcada como visita **depois** de começar, liga na próxima leitura.
- O fuso é o do banco (`CURRENT_DATE`), o mesmo do resto do campo.

## Alternativas descartadas

- **Ler a descrição** ("visita"): frágil, como dito acima.
- **Só avisar "esta semana tem visita: ligar?"**: o dono pediu que ela já estivesse ligada.
- **Manter a chave** para ligar à mão: o dono não quer mais o liga e desliga.
- **Encerrar sozinha no domingo**: o que ficou em mãos voltaria para a fila sem perguntar, e
  um território feito e não registrado se perderia.
- **Um agendador** (cron no servidor): uma peça a mais para vigiar, para ligar uma chave.
