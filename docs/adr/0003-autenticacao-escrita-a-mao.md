# ADR 0003 — Autenticação escrita à mão, sem biblioteca

**Estado:** aceita · **Data:** 22/09/2026

## Contexto

O sistema precisa de login. O caminho normal seria usar uma solução
pronta — Auth.js, a autenticação do Supabase, ou uma biblioteca de
autenticação para FastAPI. Em geral é a escolha certa: segurança é área
onde detalhe sutil tem consequência grave, e código de terceiros já
auditado costuma ser melhor que código próprio.

O projeto, porém, tem um objetivo declarado além do produto: o dono está
aprendendo e migrando para DevOps. O pedido foi explícito — aprender
segurança de verdade, não configurar uma dependência que faça isso
escondido.

É também um sistema de **um único usuário**, sem cadastro público, sem
recuperação de senha por e-mail e sem login social. O escopo do que
precisa ser implementado à mão é, portanto, pequeno e bem delimitado.

## Decisão

A autenticação é escrita à mão: hash de senha, verificação, sessão,
cookie, CSRF e limitação de tentativas.

Isso **não** significa inventar criptografia. O hash usa uma biblioteca
consolidada de algoritmo (argon2 ou bcrypt); o que é escrito à mão é a
*mecânica* em volta — quando gerar sessão, como armazená-la, como
expirá-la, que atributos o cookie carrega, como evitar que a resposta
revele se um e-mail existe.

Um agente dedicado (`seguranca-appsec`) audita essa implementação, e ele
é instruído a ajudar a acertá-la em vez de sugerir substituí-la.

## Consequências

**Aceitas:**

- Mais lento de entregar do que usar uma solução pronta.
- A responsabilidade por acertar é do projeto. Um detalhe esquecido é uma
  vulnerabilidade real, não um aviso de linter.
- Funcionalidades que bibliotecas dão de graça — login social,
  recuperação de senha, verificação em duas etapas — não existirão a
  menos que sejam implementadas.

**Obtidas:**

- O objetivo pedagógico é cumprido: cada peça é entendida, não apenas
  configurada.
- Nenhuma dependência de autenticação para manter, atualizar ou migrar.
- Se um dia uma biblioteca for adotada, será uma escolha informada — com
  entendimento do que ela faz por baixo.

## Alternativas descartadas

**Biblioteca pronta de autenticação.** Login funcionando em uma tarde,
com segurança já auditada. Descartada porque contraria o objetivo
declarado do projeto, e porque o escopo necessário aqui é pequeno.

**Autenticação delegada (login com Google).** Elimina o armazenamento de
senha, que é a parte mais delicada. Descartada pelo mesmo motivo — e
porque justamente a parte eliminada é a que se quer aprender.

## Revisão

Esta decisão vale enquanto o sistema tiver um usuário e nenhum cadastro
público. Se o Mii passar a ter vários usuários, recuperação de senha por
e-mail ou login social, a conta muda e esta decisão deve ser reavaliada
num ADR novo.
