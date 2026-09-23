# ADR 0006 — A autenticação à mão foi reavaliada e é mantida

**Estado:** aceita · **Data:** 23/09/2026
**Revisa:** [ADR 0003](0003-autenticacao-escrita-a-mao.md), acionado pelo [ADR 0005](0005-login-preparado-para-varios-usuarios.md)

## Contexto

O [ADR 0003](0003-autenticacao-escrita-a-mao.md) fecha com uma cláusula de
revisão explícita:

> Esta decisão vale enquanto o sistema tiver um usuário e nenhum cadastro
> público. Se o Mii passar a ter vários usuários, recuperação de senha por
> e-mail ou login social, a conta muda e esta decisão deve ser reavaliada
> num ADR novo.

Um dia depois, o [ADR 0005](0005-login-preparado-para-varios-usuarios.md)
declarou que o sistema terá vários usuários. Ou seja: **a cláusula foi
acionada.** O ADR 0005 diz que "atualiza o contexto" do 0003, mas não
menciona a cláusula nem a reavaliação que ela exige.

A falha foi apontada numa auditoria prévia à Fase 3, e o ponto é
procedimental antes de ser técnico: uma decisão mantida sem registro é
indistinguível de uma decisão esquecida. Daqui a um ano, ninguém saberia
qual das duas aconteceu.

## Decisão

A cláusula foi acionada, a decisão foi reavaliada, e **o ADR 0003
permanece válido**: a autenticação continua escrita à mão.

A razão é que a conta que o 0003 fez não mudou tanto quanto a cláusula
antecipava. O que preocupava naquele ADR era o custo de implementar à mão
as funcionalidades que uma biblioteca entrega prontas — cadastro público,
convite, recuperação de senha por e-mail, login social. **Nenhuma delas
entrou no escopo.** O ADR 0005 permite apenas acrescentar linhas na tabela
e verificar papel, que é trabalho pequeno e bem delimitado.

O que sai à mão continua sendo a mecânica: quando gerar sessão, como
armazená-la, como expirá-la, que atributos o cookie carrega, como evitar
que a resposta revele se um e-mail existe. O algoritmo de hash segue
vindo de biblioteca consolidada, como o 0003 já dizia — escrever Argon2 à
mão seria inventar criptografia, o oposto do que ele pede.

## Consequências

**Aceitas:**

- A cláusula de revisão do 0003 permanece de pé para o futuro. Se um dia
  entrarem cadastro público, recuperação por e-mail ou login social, ela
  dispara de novo — e aí a reavaliação pode ter outro resultado.

**Obtidas:**

- O histórico de decisões passa a mostrar que a revisão aconteceu de
  propósito, com o motivo escrito.

## Nota de processo

Este ADR existe porque a regra do
[README dos ADRs](README.md) diz que **ADR não se edita depois de
aceito**: se algo muda, escreve-se um novo. Editar o 0003 para acrescentar
"reavaliado, mantido" teria apagado o rastro de que houve um intervalo em
que a cláusula estava acionada e não endereçada — que é justamente a
informação útil para quem quiser entender como o projeto pensa.
