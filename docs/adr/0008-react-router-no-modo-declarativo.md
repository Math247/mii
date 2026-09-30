# ADR 0008 — React Router, no modo declarativo

**Estado:** aceita · **Data:** 29/09/2026

## Contexto

O design system passou a prever três seções — Início, Irmãs e Registrar
semana — e subtelas dentro de Irmãs (cadastro, página, edição). A spec
exige que **cada tela tenha endereço próprio**: sem isso, o botão voltar
do Android sai do Mii inteiro em vez de voltar da página da irmã para a
lista, e recarregar a página joga a pessoa de volta no Início.

Numa SPA, endereço próprio sem recarregar a página exige alguém que
escute o histórico do navegador, traduza o endereço numa tela e mantenha
os dois em sincronia. É isso que um roteador faz. A questão era quem
escreve esse alguém.

Este projeto já tomou uma vez a decisão de escrever à mão o que uma
biblioteca faria — a autenticação, no [ADR 0003](0003-autenticacao-escrita-a-mao.md).
O motivo lá era pedagógico e de segurança: entender hash, sessão e CSRF
é o objetivo, e uma biblioteca esconderia exatamente isso. A pergunta é
se o mesmo raciocínio vale para o roteamento.

## Decisão

**React Router 8, no modo declarativo**: `BrowserRouter` no `main.tsx`,
`Routes`, `Route`, `Outlet` e `NavLink` nos componentes. Nada do modo
*framework* (que traz servidor, carregamento de dados e build próprios)
nem do modo *data* (`createBrowserRouter`, *loaders*, *actions*).

O modo declarativo é o menor pedaço da biblioteca que resolve o
problema: casar endereço com tela, montar telas aninhadas numa moldura
comum e marcar o item ativo do menu — este último com `aria-current`
aplicado sozinho pelo `NavLink`, que é um dos quatro sinais de item ativo
que a spec exige.

O dono escolheu entre três opções, com esta recomendada.

## Consequências

**Aceitas:**

- **Uma dependência a mais**, e a primeira do front além do React. O
  JavaScript entregue ao navegador foi de 69.577 para 83.875 bytes
  comprimidos (gzip), cerca de 14 KB a mais. Para um sistema usado uma
  vez por semana, isso cabe com folga.
- **O que o roteador não faz continua sendo nosso.** Levar o foco ao
  `<h1>` a cada troca de tela, trocar o título da aba e voltar a rolagem
  ao topo são exigências de acessibilidade da spec, e o React Router não
  faz nenhuma delas no modo declarativo. Estão na `Estrutura` e no
  `Cabecalho`, com teste.
- **O servidor de produção precisa devolver o `index.html` para qualquer
  endereço que não seja `/api`.** Em desenvolvimento o Vite já faz isso.
  Em produção quem vai servir o front é o FastAPI (ADR 0007), e ele
  responderia 404 a quem recarregasse em `/irmas`. **Isto é trabalho da
  Fase 4** e não pode ser esquecido nela.
- **Versões maiores mudam a API.** O React Router já mudou de pacote e
  de modelo mais de uma vez; a 8 saiu depois do que muita documentação
  e tutorial ainda descrevem. A versão está fixada no `package.json`, e
  a API usada foi conferida na própria biblioteca instalada, não em
  tutorial.

**Obtidas:**

- Histórico, botão voltar, rota com parâmetro (`/irmas/:id`) e casamento
  por prefixo (a página de uma irmã mantém **Irmãs** aceso no menu) sem
  código nosso para cada caso.
- A biblioteca de roteamento mais usada em React, que é a que aparece em
  vaga e em código alheio — relevante para o objetivo de aprendizado do
  projeto.

## Alternativas descartadas

### Roteador escrito à mão

Umas sessenta linhas sobre a History API: escutar `popstate`, interceptar
o clique nos links, casar o caminho com uma tabela de telas. Ensinaria
como um roteador funciona por dentro.

Descartado porque o raciocínio do ADR 0003 não se transfere. Lá, a
biblioteca esconderia **o que o projeto quer aprender** — e um erro
custaria a segurança do sistema. Aqui, o que se aprende escrevendo o
roteador à mão é pouco perto do que custa acertar os casos de borda:
clique com Ctrl (que deve abrir nova aba, e não trocar de tela), links
com fragmento, parâmetros, rotas aninhadas. Cada um deles é um defeito
silencioso esperando o dia em que for usado.

A parte do roteamento que **é** conteúdo de aprendizado — o foco, o
título da aba, a rolagem — continua escrita por nós, porque a biblioteca
não a faz.

### wouter

Um roteador de cerca de 2 KB com API parecida com a do React Router.
Mais leve, e suficiente para as rotas do piloto.

Descartado por ser bem menos comum. A economia de uns 12 KB comprimidos
não compensa trocar a biblioteca que qualquer pessoa que trabalhe com
React já conhece por uma que quase ninguém usa.

### Modo *data* ou *framework* do React Router

O modo *data* acrescenta *loaders* e *actions*, que carregam e gravam
dados antes de a tela aparecer. O modo *framework* vai além e traz
renderização no servidor e build próprio.

Descartados por agora. O *framework* é outro projeto: trocaria o Vite e
mexeria na arquitetura de origem única do [ADR 0002](0002-front-react-mesma-origem.md).
O *data* pode fazer sentido quando as telas de Irmãs e de semana
buscarem dados; migrar do declarativo para ele é trocar o `BrowserRouter`
por um `RouterProvider`, sem reescrever as telas. Se acontecer, merece
ADR próprio.
