# ADR 0005 — O login nasce preparado para vários usuários com papel

**Estado:** aceita · **Data:** 23/09/2026
**Relacionada:** atualiza o contexto do [ADR 0003](0003-autenticacao-escrita-a-mao.md)

## Contexto

O [ADR 0003](0003-autenticacao-escrita-a-mao.md) decidiu escrever a
autenticação à mão, e apoiou-se numa premissa explícita: o sistema teria
**um único usuário**, sem cadastro público. Aquela premissa reduzia o
escopo do que precisava ser implementado e justificava a decisão.

A premissa mudou. O dono declarou duas direções de crescimento para o
Mii:

1. **Mais pessoas na mesma congregação**, possivelmente com papéis
   distintos — quem monta a escala e quem apenas consulta.
2. **Mais tipos de designação e de reunião**, com regras próprias.

Descartou explicitamente outras duas: servir a várias congregações
isoladas, e virar produto genérico de escalas.

Isso chega no momento exato em que a tabela de usuários vai ser criada, na
Fase 3. É a última hora barata para decidir.

## Decisão

A modelagem do login **assume vários usuários com papel desde já**, ainda
que apenas uma conta exista na prática:

- a tabela de usuários é plural por natureza, sem nada que pressuponha uma
  linha só;
- cada usuário carrega um **papel**, mesmo que hoje só um valor seja
  usado;
- a sessão identifica *qual* usuário está autenticado, e não apenas *se*
  alguém está.

O que **não** é construído agora: cadastro público, convite, recuperação
de senha por e-mail, tela de administração de usuários e verificação de
permissão por papel. Essas peças entram quando forem necessárias.

Não há coluna de organização nem de congregação, porque a direção que
exigiria isso foi descartada.

Para o esquema de designações, a decorrência é análoga: **"quarta-feira" e
"dupla" não são fixados como verdades imutáveis** no banco, e as regras de
rodízio são escritas de modo a poderem vir a ser configuráveis, em vez de
constantes espalhadas pelo código.

## Consequências

**Aceitas:**

- Um pouco mais de trabalho agora: uma coluna de papel que ninguém
  consulta, e uma sessão que carrega o identificador do usuário quando
  bastaria um sim ou não.
- Risco de generalização prematura, se a preparação for além disso. A
  fronteira está escrita acima, de propósito.

**Obtidas:**

- Quando o segundo usuário chegar, a mudança é acrescentar linhas e
  verificar papel — não reescrever a autenticação de um sistema em uso,
  que é a pior hora possível para mexer nela.
- Migração de esquema em banco com dados reais é sempre mais cara e mais
  arriscada do que acertar antes de existirem dados.

## Alternativas descartadas

**Modelar para um usuário só e generalizar depois.** É o caminho YAGNI
ortodoxo e seria defensável se a evolução fosse hipotética. Descartada
porque ela foi **declarada**, e porque autenticação é justamente a área em
que refatorar com o sistema em produção tem o pior custo — envolve sessões
ativas, senhas armazenadas e o risco de abrir brecha durante a transição.

**Construir o sistema de papéis e permissões completo agora.** Garantiria
o futuro, ao preço de escrever hoje uma tela de administração e uma
verificação de permissão que nenhum usuário exercita. Descartada por
generalização prematura: preparar o terreno é barato, construir o prédio
inteiro antes de haver morador, não.

**Prever multi-congregação desde já.** Exigiria que toda tabela soubesse a
quem pertence e que o isolamento fosse garantido desde o início.
Descartada porque essa direção foi explicitamente recusada pelo dono — e
prever o que não vai acontecer custa tão caro quanto não prever o que vai.
