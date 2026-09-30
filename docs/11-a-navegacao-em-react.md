# Parte 11 — A navegação em React

> O que esta parte entrega: três seções com endereço próprio — Início,
> Irmãs e Registrar semana —, um menu que é barra inferior no celular e
> coluna lateral na tela larga, e a troca de tela que **se anuncia**: o
> foco vai para o título, a aba muda de nome e a tela nova entra com um
> movimento que tem gramática. Irmãs e Registrar semana ainda estão vazias
> de propósito; esta parte constrói o prédio, não os móveis.

*(As Partes 8 a 10, de produção, foram adiadas pelo
[ADR 0007](adr/0007-hospedagem-render-e-neon.md). Por isso este capítulo
vem logo depois do 7, e vai deixar uma pendência anotada para elas.)*

## O problema que existia

No fim da Parte 7, quem entrava no Mii via um cabeçalho com "Sair" e um
parágrafo. Era suficiente para provar que o login funcionava, e mais nada.

O piloto vai precisar de muito mais: a lista de irmãs, o cadastro, a página
de cada uma, a edição, o registro de uma semana. E a direção natural, com
uma tela só, é empilhar: lista em cima, formulário de cadastro embaixo,
formulário da semana mais embaixo ainda. O dono olhou para essa direção no
protótipo e disse que não gostou — **"tudo concentrado"**, e **sem
fluidez**.

As duas queixas são reais e são diferentes.

A primeira é de organização. Uma tela que faz tudo obriga a pessoa a
**procurar** o que veio fazer, e procurar é justamente o que um usuário
mensal faz mal: ele não lembra onde as coisas estavam da última vez. Uma
tela por tarefa, com um menu que diz em três palavras o que dá para fazer,
responde a pergunta antes que ela seja feita.

A segunda é de percepção. Numa aplicação React, trocar o conteúdo da tela
é instantâneo e silencioso: um bloco some, outro aparece, e nada diz à
pessoa que ela está em outro lugar. Fica com cara de defeito — "pisquei e
mudou" — e, para quem usa leitor de tela, nem isso: não acontece nada que
se ouça.

E havia uma terceira dor, que o dono não chegou a sentir porque a tela
única a escondia. Se o Mii simplesmente escondesse e mostrasse blocos
conforme o toque no menu, **o endereço nunca mudaria**. O botão voltar do
Android — o gesto mais natural que existe no celular — sairia do Mii
inteiro em vez de voltar da página de uma irmã para a lista. Recarregar a
página jogaria a pessoa de volta no Início. Não haveria como guardar nos
favoritos "a página da Irmã Alfa".

A Parte 11 resolve as três. E a maior parte do que ela ensina está no que
a biblioteca escolhida **não** faz.

## Uma página que finge ser várias

Num site tradicional, cada endereço é um documento que o servidor manda.
Clicar num link é pedir outro documento. O navegador descarta a página
velha, desenha a nova, e de brinde faz uma porção de coisas que ninguém
precisou programar: guarda a entrada no histórico, põe o título do
documento novo na aba, volta a rolagem ao topo, e o leitor de tela anuncia
"página carregada" e começa a ler.

Uma SPA — *single-page application*, que é o que o front do Mii é desde a
Parte 7 — tem **um documento só**. O `index.html` chega uma vez, e dali em
diante é o JavaScript que troca o conteúdo. A analogia que ajuda é a de um
teatro: um site tradicional é uma sequência de salas, e o público anda de
uma para a outra; uma SPA é um palco só, e o cenário troca sem ninguém sair
da cadeira. É mais rápido — não há ida ao servidor, não há tela branca entre
uma cena e outra. O preço é que **o navegador não fica sabendo que a cena
mudou**, e tudo o que ele fazia de brinde passa a ser trabalho de alguém.

| Quem cuida de… | Site tradicional | SPA |
| --- | --- | --- |
| Mudar o endereço na barra | o navegador, ao pedir o documento | o JavaScript, pela History API |
| O botão voltar | o navegador | o JavaScript, escutando o histórico |
| Recarregar num endereço profundo | o servidor tem o documento | o servidor precisa devolver o `index.html` para **qualquer** endereço |
| O título da aba | o `<title>` do documento novo | o JavaScript, a cada troca |
| A rolagem ao topo | o navegador | o JavaScript — exceto no voltar |
| Avisar o leitor de tela | "página carregada", sozinho | o JavaScript, levando o foco a algum lugar |

A primeira metade dessa tabela é o trabalho de um **roteador**: casar o
endereço com uma tela, mudar o endereço sem recarregar a página, e escutar
o histórico para que voltar e avançar funcionem. Na analogia do teatro, ele
é o contrarregra que troca o cenário conforme o programa diz — e o programa
é o endereço.

A segunda metade não é trabalho de roteador nenhum, e é o conteúdo mais
importante deste capítulo. Volto a ela depois de entender o histórico.

### PUSH, REPLACE e POP

O histórico de uma aba é uma pilha de entradas, e há três jeitos de mexer
nela. Os nomes vêm da própria biblioteca, e vale conhecê-los porque uma das
decisões desta parte depende inteiramente da diferença entre eles:

| Tipo | O que acontece | Exemplo no Mii |
| --- | --- | --- |
| **PUSH** | uma entrada nova vai para o topo da pilha | tocar em **Irmãs** no menu |
| **REPLACE** | a entrada atual é substituída, sem crescer a pilha | redirecionar depois de salvar (ainda não existe) |
| **POP** | a pilha não cresce: o navegador **anda** nela | o botão voltar, o avançar, o gesto de voltar do Android |

O POP tem uma propriedade que o separa dos outros dois: nele, **o navegador
sabe coisas que o seu código não sabe**. Ele lembra onde a página estava
rolada quando a pessoa saiu dela, e restaura essa posição ao voltar. Se a
pessoa desceu até a vigésima irmã da lista, abriu a página dela e voltou, o
navegador a devolve à vigésima irmã. Qualquer código que "ajude" rolando
para o topo nesse momento está desfazendo o trabalho dele. Guarde isso para
a seção das decisões.

### Rotas aninhadas e o `Outlet`

Toda tela logada do Mii tem a mesma moldura: o atalho para o conteúdo, a
marca, o botão Sair, o menu. Só o miolo muda. O React Router expressa isso
com rotas dentro de rotas, em [`App.tsx`](../front/src/App.tsx):

```tsx
<Routes>
  <Route element={<Estrutura aoSair={encerrar} />}>
    <Route index element={<Inicio nome={estado.usuario.nome} />} />
    <Route path="irmas" element={<EmConstrucao titulo="Irmãs" … />} />
    <Route path="semana" element={<EmConstrucao titulo="Registrar semana" … />} />
    <Route path="*" element={<NaoEncontrada />} />
  </Route>
</Routes>
```

A rota de fora não tem `path`: ela não corresponde a endereço nenhum, só
desenha a moldura. Dentro da [`Estrutura`](../front/src/componentes/Estrutura.tsx),
um `<Outlet />` marca o buraco onde a rota de dentro que casou com o endereço
vai aparecer. A moldura é montada uma vez e **fica**; o que troca é só o que
passa pelo buraco. É por isso que o menu não pisca nem perde o estado quando
se troca de seção.

O `path="*"` casa com qualquer coisa que as outras não casaram, e existe
porque endereço próprio traz um problema novo: agora alguém pode digitar
errado, ou abrir um favorito antigo. Sem essa rota, a moldura apareceria com
o miolo vazio, e a pessoa não saberia se o sistema quebrou.

## O que o roteador não faz: anunciar a troca

Volte à segunda metade da tabela. Título da aba, rolagem, anúncio para o
leitor de tela. O React Router, no modo que escolhemos, **não faz nenhuma
das três** — e esta parte existe em boa medida para fazê-las.

### O foco vai para o título

Imagine a cena do ponto de vista de quem não enxerga a tela. A pessoa está
com o foco no link **Irmãs** do menu, toca nele, e o leitor de tela…
continua exatamente onde estava, no link que acabou de ser tocado. O
conteúdo mudou; o foco, não. Não se ouve nada. A conclusão natural é que o
toque falhou, e a pessoa toca de novo.

A solução é levar o foco, a cada troca de tela, para o `<h1>` da tela nova.
O leitor de tela anuncia o que recebe foco, então a pessoa ouve "Irmãs,
título nível 1" — que é o equivalente, numa SPA, do "página carregada".

Um `<h1>` não é focável por natureza; títulos não recebem Tab. O
[`Cabecalho`](../front/src/componentes/Cabecalho.tsx) resolve isso com um
atributo de uma palavra só:

```tsx
<h1 className={estilo.titulo} tabIndex={-1}>
```

O valor `-1` quer dizer "focável **por código**, mas fora da ordem do Tab".
Com `0`, o título entraria na sequência de tabulação, e quem navega por
teclado passaria por ele, sem motivo, em toda tela. Com `-1`, só o
`focus()` chega nele.

E há um cuidado na direção oposta: **na primeira carga, o foco não é
movido.** Quando a página abre pela primeira vez, o navegador já faz o
anúncio sozinho, porque para ele é um documento novo mesmo. Roubar o foco
para o título nesse momento só atrapalharia quem já estava sendo atendido.

### O título da aba

O `<title>` do documento é o que aparece na lista de abas, no histórico do
navegador e nos favoritos — e é **a primeira coisa que o leitor de tela lê**
ao chegar numa página. Num site tradicional, cada documento tem o seu. Numa
SPA, se ninguém mexer, ele fica igual para sempre, e o histórico do
navegador vira uma lista de dez entradas chamadas "Mii".

O `Cabecalho` troca o título a cada tela: "Irmãs · Mii", "Registrar semana
· Mii". O Início é o caso curioso, porque o `<h1>` fala com a pessoa ("Olá,
Pessoa de Teste.") e a aba precisa dizer o lugar. Uma prop resolve:

```tsx
<Cabecalho titulo={`Olá, ${nome}.`} aba="Início" />
```

A aba identifica o lugar; o título fala com quem chegou. Não precisam ser
iguais, e forçá-los a ser iguais deixaria um dos dois pior.

### O item ativo, e `aria-current`

O menu precisa dizer onde a pessoa está. O reflexo seria pintar o item atual
de roxo — e a spec, na seção "Navegação e estrutura" do
[design system](design-system.md), mostra por que isso não basta: o
indicador lilás sobre a barra branca tem **1.22:1** de contraste. Na escala
de cinza, ou num celular ao sol, ele desaparece.

Por isso o item ativo tem quatro sinais ao mesmo tempo, e cada um cobre a
falha de outro:

| Sinal | Sobrevive a… |
| --- | --- |
| Indicador lilás e cor do rótulo | nada além da visão de cores normal, com boa luz |
| Ícone que passa de contorno a preenchido | escala de cinza — a **forma** muda |
| Rótulo mais pesado | ausência de cor |
| `aria-current="page"` | ausência de tela |

O último é o que interessa em código. É um atributo ARIA que faz o leitor
de tela dizer "página atual" ao passar pelo link. E aqui entra uma decisão
de arquitetura em miniatura: os três sinais visuais **se penduram nele** no
CSS, em [`Menu.module.css`](../front/src/componentes/Menu.module.css):

```css
.item[aria-current="page"] {
  color: var(--cor-primaria-texto);
  font-weight: var(--peso-forte);
}

.item[aria-current="page"] .preenche {
  fill: currentColor;
}
```

Com isso, o estilo não tem como dizer "ativo" sem que o leitor de tela
também diga. Se alguém um dia quebrar o `aria-current`, o item perde o
destaque visual junto — e a regressão, que seria invisível para quem
enxerga, fica visível para todo mundo. É o mesmo raciocínio da Parte 7,
onde os testes procuravam elementos por papel e nome acessível: amarrar a
acessibilidade a algo que se vê é o que impede que ela apodreça em
silêncio.

## Movimento com gramática

A outra metade da queixa era fluidez. E a hora em que alguém pede fluidez é
a mais perigosa para o movimento, porque sem regra cada tela anima do seu
jeito, e o resultado é uma interface que se mexe muito e não diz nada.

A seção "Movimento" do design system parte de uma pergunta:

> "Que informação este movimento dá que a tela parada não daria?"

Movimento bom responde a uma de três perguntas: *o toque pegou?* (o botão
afunda), *o que mudou?* (a tela nova entra, o indicador do menu nasce) e *de
onde veio isto?* (um aviso desce do topo). Se não responde nenhuma, é
enfeite — e enfeite repetido a cada toque vira espera.

### Durações e curvas em token

Na Parte 7, a cor saiu de token e não de valor escrito no componente, para
que o tema escuro fosse um bloco de CSS e não uma varredura pelo projeto. O
movimento ganhou o mesmo tratamento, em [`tokens.css`](../front/src/estilos/tokens.css):

```css
--duracao-micro: 100ms; /* cor, pressão, marcar caixa          */
--duracao-curta: 150ms; /* item de lista, bloco que aparece    */
--duracao-media: 250ms; /* troca de tela, indicador do menu    */
--duracao-longa: 400ms; /* só cor: destaque que se desfaz      */

--curva-padrao: cubic-bezier(0.2, 0, 0.38, 0.9); /* muda de estado */
--curva-entrada: cubic-bezier(0, 0, 0.38, 0.9); /* chega e freia   */
--curva-saida: cubic-bezier(0.2, 0, 1, 0.9); /* acelera e vai    */
```

As curvas são as da família **produtiva** do IBM Carbon, sem ajuste — a
família pensada para ferramenta de trabalho, discreta e rápida, sem
"quique". A razão de ter três curvas nomeadas em vez de um `ease-out` para
tudo é que elas carregam significado. Um elemento que **entra** deve chegar
rápido e frear no lugar, para o olho ver onde ele parou, como alguém que
entra numa sala andando e para. Um elemento que **sai** deve ganhar
velocidade e ir embora, porque ninguém precisa acompanhar o que está
saindo. Inverter as duas dá a sensação de algo que hesita para entrar e se
arrasta para sair.

E nada que **se move** dura mais que 250ms. Movimento lento parece elegante
na primeira vez e parece lentidão na décima — e o Mii é usado sempre como
se fosse a primeira, mas por alguém que veio trabalhar.

### Esmaecer não é movimento

Esta é a ideia mais contraintuitiva da parte, e ela mudou uma regra que já
existia.

Algumas pessoas pedem ao sistema operacional para reduzir o movimento, e o
motivo não é gosto: animação pode provocar náusea e enxaqueca em quem tem
sensibilidade vestibular. O CSS fica sabendo pela media query
`prefers-reduced-motion`. Desde a Parte 7, o `global.css` respondia a ela
do jeito mais seguro possível — zerando a duração de **toda** animação e
transição da página, com `!important`.

Seguro, e grosseiro. O critério de sucesso 2.3.3 do WCAG exclui
explicitamente do conceito de movimento as "changes of color, blurring, or
opacity which do not change the perceived size, shape, or position of the
element". **Esmaecer não é movimento.** E o esmaecimento curto é
justamente o que ajuda a perceber que a tela trocou — tirá-lo de quem pediu
menos movimento é tirar de quem talvez mais precise de uma pista suave de
que algo mudou.

A regra nova não desliga animações. Ela **troca os tokens**:

```css
@media (prefers-reduced-motion: reduce) {
  :root {
    --deslocamento-entrada: 0rem;
    --deslocamento-item: 0rem;
    --escala-pressao: 1;
    --escala-indicador: 1;
    --duracao-media: var(--duracao-curta);
    --duracao-longa: var(--duracao-curta);
    --escalonamento: 0ms;
  }
}
```

A animação de entrada da tela continua a mesma, em
[`Estrutura.module.css`](../front/src/componentes/Estrutura.module.css):

```css
@keyframes entra {
  from {
    opacity: 0;
    transform: translateY(var(--deslocamento-entrada));
  }
}
```

Com movimento normal, ela esmaece e sobe 8px. Com movimento reduzido, o
deslocamento vale zero, e a mesma animação vira um esmaecimento de 150ms —
sem uma linha a mais no componente.

| | Regra antiga | Regra nova |
| --- | --- | --- |
| Como age | zera a duração de tudo, com `!important` | troca deslocamento e escala por 0 e 1 |
| Esmaecimentos | desligados | continuam, curtos |
| Animação escrita com valor literal | protegida mesmo assim | **escapa, em silêncio** |
| O que exige de quem escreve CSS | nada | usar os tokens |

A última linha é o preço, e ele precisa ser dito com todas as letras: a
regra antiga protegia até a animação escrita errado; a nova só protege quem
usa os tokens. Um componente que escrever `translateY(8px)` literal escapa
do modo reduzido sem erro e sem aviso. Por isso o design system passou a
tratar deslocamento e escala literais em animação **como cor literal:
proibidos**, e item de revisão. Voltamos a isso nas armadilhas.

## As decisões, uma a uma

### Uma biblioteca, e não um roteador escrito à mão

Este projeto já decidiu uma vez escrever à mão o que uma biblioteca faria —
a autenticação, no [ADR 0003](adr/0003-autenticacao-escrita-a-mao.md). A
pergunta honesta era se o mesmo raciocínio valia aqui, e a resposta, no
[ADR 0008](adr/0008-react-router-no-modo-declarativo.md), foi não.

Lá, a biblioteca esconderia **exatamente o que o projeto queria aprender**:
hash de senha, sessão, CSRF. E um erro custaria a segurança do sistema.
Aqui, um roteador à mão são umas sessenta linhas sobre a History API —
escutar `popstate`, interceptar o clique nos links, casar o caminho com uma
tabela. O que se aprende com elas é pouco perto do que custa acertar os
casos de borda: o clique com Ctrl, que deve abrir nova aba em vez de trocar
de tela; links com fragmento; parâmetros como `/irmas/12`; rotas aninhadas.
Cada um é um defeito silencioso esperando o dia em que for usado pela
primeira vez.

O critério que separa os dois casos vale guardar: **escreva à mão o que é o
objeto do aprendizado, e use biblioteca para o que é encanamento.** E a
parte do roteamento que é conteúdo de aprendizado — foco, título, rolagem —
continuou escrita por nós, porque nenhuma biblioteca a faz no modo que
escolhemos.

O custo é uma dependência a mais, a primeira do front além do React: cerca
de 14 KB comprimidos, medidos no experimento 3. A alternativa leve, o
`wouter`, economizaria uns 12 KB e trocaria a biblioteca que qualquer
pessoa que trabalhe com React conhece por uma que quase ninguém usa — o que
pesa num projeto cujo objetivo declarado é aprender o que aparece em vaga e
em código alheio.

### O modo declarativo, e o roteador no `main.tsx`

O React Router tem três modos, e usamos o menor. O modo *framework* traz
servidor e build próprios, trocaria o Vite e mexeria na origem única do
[ADR 0002](adr/0002-front-react-mesma-origem.md) — seria outro projeto. O
modo *data* acrescenta *loaders* e *actions*, que buscam dados antes de a
tela aparecer, e pode fazer sentido quando as telas tiverem dados de
verdade; migrar para ele é trocar o `BrowserRouter` por um `RouterProvider`,
sem reescrever as telas. Para casar endereço com tela e marcar o item
ativo, o declarativo basta.

Um detalhe de lugar: o `BrowserRouter` mora no
[`main.tsx`](../front/src/main.tsx), e não dentro do `App`. Parece
indiferente e não é. O `BrowserRouter` lê e escreve na barra de endereço de
verdade. Nos testes, o que se quer é um `MemoryRouter`, que guarda o
histórico em memória e deixa abrir o sistema direto em `/irmas/12` sem
tocar no navegador. Se o roteador estivesse dentro do `App`, o teste não
teria como trocá-lo. É a mesma lógica de injetar uma dependência em vez de
criá-la por dentro: quem monta decide, e o componente não sabe.

### `NavLink`, e o `end` só no Início

O [`Menu`](../front/src/componentes/Menu.tsx) usa `NavLink` em vez de
`Link`. A diferença é que o `NavLink` sabe se o seu destino é o endereço
atual, e aplica o `aria-current="page"` sozinho — o quarto sinal do item
ativo sai de graça.

O casamento é **por prefixo**: `/irmas/12` casa com o link `/irmas`, e é
isso que mantém **Irmãs** aceso na página de uma irmã, que pertence à seção
de onde veio. O efeito colateral é que `/`, como prefixo, casa com tudo. Por
isso o Início, e só ele, leva `end`:

```tsx
<NavLink to={item.para} end={item.para === "/"} className={estilo.item}>
```

Sem o `end`, o Início ficaria aceso em todas as telas junto com a seção
verdadeira. Com `end` em todos, a página de uma irmã apagaria o menu
inteiro. Há um teste para cada lado.

### Um só `<nav>`, e o CSS decide a forma

No celular, o menu é uma barra fixa no pé da tela; a partir de 64rem, é a
coluna da esquerda. A tentação seria ter dois menus no HTML, um escondido
em cada largura. Seriam **dois lugares para esquecer de atualizar o item
ativo**, e um leitor de tela poderia encontrar os dois. Com um só `<nav>`,
o CSS muda a disposição e a marcação é uma só.

A barra inferior, e não a gaveta de três tracinhos, é uma decisão do design
system que vale resumir aqui: quem usa o sistema uma vez por mês não lembra
que ☰ quer dizer "menu", e a barra mostra os três destinos com nome o tempo
inteiro, no terço da tela onde o polegar já está. O que ela custa são uns
64px permanentes no pé da tela — e esse custo decidiu outra coisa: **o
cabeçalho do topo não é fixo**. Ele rola com a página, para a tela nunca
perder espaço em cima e embaixo ao mesmo tempo.

### `key={pathname}`: entrar sem sair

A animação de entrada precisa rodar a cada troca de tela. Em CSS, uma
`@keyframes` roda quando o elemento **aparece** — mas, com o `Outlet`, o
React tenderia a reaproveitar a `<div>` da tela anterior e só trocar o que
está dentro, e a animação não rodaria de novo.

A saída é dizer ao React que cada endereço é um elemento diferente:

```tsx
<div key={local.pathname} className={estilo.tela}>
  <Outlet />
</div>
```

Quando a `key` muda, o React descarta o elemento velho e monta um novo, e a
animação roda sozinha na montagem. Nenhuma biblioteca de animação, nenhuma
API de *View Transitions* — uma propriedade que o React já tem.

Note que a tela antiga **some na hora**, sem animação de saída. É de
propósito: uma saída animada obrigaria a nova a esperar a velha terminar, a
troca passaria a custar o dobro, e a pessoa não poderia tocar na tela nova
enquanto isso. Só entrar já dá a informação que importa — "mudou".

E note também o que a tela nova **não** faz: ela não desliza para o lado.
Deslizar horizontalmente diz "isto é o próximo de uma sequência", como
páginas de um livro, e as três seções não são sequência. Pior: no celular,
o arrastar lateral é o gesto de voltar do sistema. Subir 8px diz só
"chegou", que é o que é verdade.

O custo da `key` é real, e fica anotado para a Parte 12: remontar o
elemento joga fora o estado de tudo que está dentro. Quando a lista de
irmãs existir, voltar para ela vai remontá-la e **reanimá-la**, e o design
system diz que voltar para a lista já carregada não deve animar de novo.
Vai precisar de tratamento quando houver lista para tratar.

### Reagir ao caminho, e não a cada entrada do histórico

A lógica do foco, na `Estrutura`, é curta, e cada linha dela carrega uma
armadilha que já aconteceu:

```tsx
const ultimoCaminho = useRef(local.pathname);

useEffect(() => {
  if (local.pathname === ultimoCaminho.current) {
    return;
  }
  ultimoCaminho.current = local.pathname;
  if (tipoDeNavegacao !== "POP") {
    window.scrollTo(0, 0);
  }
  conteudo.current?.querySelector("h1")?.focus({ preventScroll: true });
}, [local.pathname, tipoDeNavegacao]);
```

A primeira escolha é **o que conta como troca de tela**. O roteador expõe
duas candidatas: `location.key`, que muda a cada entrada nova do histórico,
e `location.pathname`, que é só o caminho. Parecem equivalentes, e não são
por causa do atalho "Pular para o conteúdo". Seguir `#conteudo` cria uma
entrada nova no histórico — a `key` muda —, mas o caminho continua o mesmo.
Reagindo à `key`, o sistema acharia que a tela trocou e arrancaria o foco do
`<main>`, onde o navegador acabou de pô-lo, para devolvê-lo ao `<h1>`. O
atalho funcionaria ao contrário do prometido. Reagindo ao `pathname`, o
fragmento passa em branco, e o foco fica onde o navegador o deixou.

A segunda é **guardar o último caminho num `ref`**, em vez de um marcador
"já rodei uma vez". O motivo é o `StrictMode` do `main.tsx`, que em
desenvolvimento monta, desmonta e remonta cada componente para revelar
efeitos que não sabem se desfazer — e o efeito roda duas vezes na
montagem. Um marcador de "primeira vez" seria consumido pela rodada falsa,
e a segunda rodada, a de verdade, acharia que é uma navegação e roubaria o
foco na primeira carga. Com o caminho guardado, as duas rodadas comparam
`/irmas` com `/irmas` e não fazem nada. A lógica deixa de depender de
quantas vezes o efeito roda, que é exatamente a propriedade que o
`StrictMode` está cobrando.

### Não rolar no voltar, e focar sem rolar

A terceira escolha é a do POP. Em PUSH — tocar num item do menu — a tela
nova deve abrir no topo; sem o `scrollTo`, ir do fim de uma página longa
para outra seção abriria a seção nova já rolada até o meio. Mas, no voltar,
quem sabe onde a pessoa estava é o navegador, e ele restaura a posição
sozinho. Rolar ao topo ali desfaria a restauração, e voltar da página de
uma irmã para a lista longa cairia sempre no começo dela.

E o `focus({ preventScroll: true })` fecha a mesma porta por outro lado.
Por padrão, focar um elemento rola a página até ele. Como o `<h1>` fica no
topo, focar sem essa opção no voltar jogaria a página para cima pela porta
dos fundos — o `if` do POP estaria certo e o efeito seria o mesmo de não
tê-lo. As duas coisas precisam andar juntas.

### O título da aba também muda ao sair

O `Cabecalho` só existe nas telas logadas. Quem toca em Sair volta para a
tela de login, que não usa `Cabecalho` — e a aba continuaria dizendo
"Irmãs · Mii" na frente de um formulário de login. Para quem enxerga, é
um detalhe feio; para quem usa leitor de tela, é a primeira coisa lida, e
está errada. Por isso a [`TelaDeLogin`](../front/src/componentes/TelaDeLogin.tsx)
passou a pôr "Entrar · Mii" ao montar.

A regra geral por trás: **se o título é trabalho do JavaScript, toda tela
precisa assumi-lo**, inclusive as que não passam pela moldura. Não há
"título padrão" que o navegador restaure.

### Telas vazias que não fingem

Irmãs e Registrar semana dependem de tabelas que ainda não existem. A
tentação, num protótipo navegável, seria preenchê-las com uma lista de
exemplo e um formulário que parece salvar. Elas são, em vez disso, uma
tela [`EmConstrucao`](../front/src/telas/EmConstrucao.tsx) que diz a
verdade: a seção já tem o seu lugar no menu, o conteúdo chega depois.

**Um formulário que parece funcionar e não grava nada é pior que tela
nenhuma**, porque alguém vai usá-lo. E a lista de exemplo teria de ser
arrancada depois, com o risco de sobrar um pedaço dela em produção.

### O link com cara de botão

No Início, o cartão "Por onde começar" tem **Registrar semana** e **Ver
irmãs** com aparência de botão. Mas são `<Link>`, não `<button>` — e os
estilos compartilhados, em [`botoes.module.css`](../front/src/estilos/botoes.module.css),
servem aos dois elementos.

A distinção é semântica e tem consequência prática: **link leva a outro
lugar; botão executa uma ação.** Um link o navegador deixa abrir em nova
aba, copiar o endereço, e o leitor de tela anuncia como link. Um `<button>`
com `onClick={() => navigate("/semana")}` teria a mesma aparência e
perderia tudo isso. A aparência é decisão de design; o elemento é decisão
de comportamento, e os dois não precisam coincidir.

### A área segura, e o `viewport-fit`

A barra inferior mora no pé da tela, e o pé da tela de um iPhone sem botão
tem o traço de gesto do sistema. O CSS tem uma forma de saber o tamanho
dessa faixa, `env(safe-area-inset-bottom)`, e o menu a usa como recuo.

Só que o `env()` **vale zero** a menos que a página declare, na meta
`viewport` do [`index.html`](../front/index.html), que quer ocupar a tela
inteira:

```html
content="width=device-width, initial-scale=1.0, viewport-fit=cover"
```

E, ao declarar isso, a página passa a ocupar também as **laterais** — com o
celular deitado, o entalhe da câmera fica de um dos lados, por cima do
conteúdo. Então o `viewport-fit=cover` não é uma linha, é um compromisso:
quem o liga assume cuidar de todas as bordas. O cabeçalho, o menu e o
conteúdo ganharam o recuo lateral com `max()`, que só cresce quando o
entalhe existe:

```css
padding-left: max(var(--esp-4), env(safe-area-inset-left));
```

## Os experimentos

### 1. A API conferida na biblioteca instalada, e não em tutorial

A versão 8 do React Router é mais nova do que boa parte do material que se
encontra sobre ele. Antes de escrever código, a pergunta foi feita à
própria biblioteca, dentro do container:

```
$ docker run --rm mii-front:dev node -e '…Object.keys(require("react-router"))…'
BrowserRouter MemoryRouter NavLink Outlet Route RouterProvider Routes createBrowserRouter useLocation useNavigate useNavigationType
8.4.0
```

A lista foi filtrada para os nomes que interessavam, e todos existem nesta
versão — inclusive o `useNavigationType`, que é de onde sai o "POP" da
`Estrutura`. E o comportamento do `NavLink` que o capítulo afirma está
escrito na declaração de tipos que veio com o pacote:

```
$ docker run --rm mii-front:dev sh -c 'grep -n "aria-current" …/lib/dom/lib.d.ts; grep -n "end?: boolean" …/lib/dom/lib.d.ts'
1118: * - Automatically applies `aria-current="page"` to the link when the link is active.
1119: * See [`aria-current`](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-current)
1095:  end?: boolean;
```

É a mesma prática da Parte 2, quando o caminho do volume do Postgres 18 foi
perguntado à imagem com `docker inspect` em vez de copiado de um tutorial.
Uma biblioteca que mudou de modelo várias vezes é exatamente o caso em que o
material conhecido tem mais chance de estar desatualizado.

### 2. Qualquer endereço devolve o mesmo documento — no Vite

Recarregar em `/irmas/12/editar` pede ao servidor um documento com esse
caminho, que não existe como arquivo. Numa SPA, a resposta certa é o
`index.html` de sempre; o roteador, ao carregar, lê o endereço e desenha a
tela certa. O Vite, em desenvolvimento, já faz isso:

```
$ for p in / /irmas /irmas/12/editar /semana /nao-existe; do …curl localhost:5173$p…; done
/                    200 <div id="raiz"></div>
/irmas               200 <div id="raiz"></div>
/irmas/12/editar     200 <div id="raiz"></div>
/semana              200 <div id="raiz"></div>
/nao-existe          200 <div id="raiz"></div>
```

Os cinco endereços devolvem `200` e o mesmo documento, com o mesmo elemento
vazio onde o React vai montar. Repare no último: até `/nao-existe` recebe
`200`. Quem decide que ele não existe é o roteador, no navegador, com a
rota `*` — o servidor não tem como saber.

Agora o mesmo pedido à API, que é quem vai servir o front em produção
segundo o ADR 0007:

```
$ curl -s -i localhost:8000/irmas | head -1
HTTP/1.1 404 Not Found

$ curl -s localhost:8000/irmas
{"detail":"Not Found"}
```

Esse `404` é o que alguém veria ao dar F5 em `/irmas` no Mii publicado, se
nada mudar. **O FastAPI vai precisar devolver o `index.html` para todo
endereço que não comece com `/api`**, e isso é trabalho da Fase 4 — anotado
no ADR 0008 para não ser esquecido nela.

### 3. Quanto custou a biblioteca

O JavaScript entregue ao navegador, medido em bytes e comprimido com gzip.
O "antes" foi medido num `git worktree` limpo do último commit (a
armadilha sobre o `git stash` conta por que não do jeito óbvio); o
"depois", na primeira medição já com a biblioteca; e a terceira linha é o
build do estado final desta parte, rodado para este capítulo:

```
antes:  dist/assets/index-CS1YQPVZ.js  224093 bytes   (gzip: 69577)
depois: dist/assets/index-C9M8WEBG.js  266007 bytes   (gzip: 83875)
```

```
$ docker run --rm mii-front:build sh -c 'for f in dist/assets/*.js; do echo "$f  $(wc -c < $f) bytes   (gzip: $(gzip -c $f | wc -c))"; done'
dist/assets/index-DXyGncAW.js  266155 bytes   (gzip: 83917)
```

Cerca de 14 KB comprimidos a mais, quase todos do roteador — o código que
mudou entre a primeira medição e o estado final pesou 148 bytes, 42 depois
de comprimidos. O nome do arquivo mudou
nas três medições, e é o *cache busting* da Parte 7 funcionando: conteúdo
diferente, nome diferente, e o navegador nunca serve a versão velha do
cache. Para um sistema usado uma vez por semana, 14 KB cabem com folga, e
é o número que o ADR registra.

### 4. O movimento reduzido, no CSS que vai para o navegador

```
$ docker run --rm mii-front:build sh -c 'grep -o "@media (prefers-reduced-motion:reduce){[^}]*}}" dist/assets/*.css; grep -o "translateY([^)]*)" dist/assets/*.css | sort -u'
@media (prefers-reduced-motion:reduce){:root{--deslocamento-entrada:0rem;--deslocamento-item:0rem;--escala-pressao:1;--escala-indicador:1;--duracao-media:var(--duracao-curta);--duracao-longa:var(--duracao-curta);--escalonamento:0s}}

translateY(var(--deslocamento-entrada)
```

Duas coisas para ler aqui. A regra de movimento reduzido chegou ao arquivo
final exatamente como foi escrita — e, repare, sem nenhum `!important`: ela
não precisa vencer ninguém, só trocar valores que todos consomem.

E o segundo `grep` é uma auditoria de uma linha. Ele procura **todo**
`translateY` do CSS compilado, e só existe um, escrito com token. Nenhum
deslocamento literal escapou da proteção. É o tipo de verificação que a
esteira poderia fazer sozinha no dia em que o CSS crescer.

### 5. Lint, tipos e testes

```
$ docker run --rm mii-front:dev npm run verificar
> verificar
> biome check src

Checked 23 files in 121ms. No fixes applied.

$ docker run --rm mii-front:dev sh -c 'npx tsc --noEmit; echo "codigo de saida: $?"'
codigo de saida: 0

$ docker run --rm mii-front:dev npm run teste
 RUN  v5.0.2 /app

 ✓ src/api/cliente.test.ts (9 tests) 29ms
 ✓ src/App.test.tsx (11 tests) 680ms
 ✓ src/componentes/TelaDeLogin.test.tsx (10 tests) 925ms

 Test Files  3 passed (3)
      Tests  30 passed (30)
   Duration  1.90s
```

Os onze testes novos, em [`App.test.tsx`](../front/src/App.test.tsx), são a
tradução em código das afirmações deste capítulo: o item ativo e só ele
com `aria-current`; **Irmãs** aceso em `/irmas/12`; foco no título, aba
renomeada e rolagem ao topo ao trocar de tela; nada disso na primeira
carga; nada disso quando só o fragmento muda; foco sem rolagem no voltar;
"Início" na aba com "Olá" no título; o atalho como primeiro elemento
focável; a página de endereço inexistente; e a aba dizendo "Entrar" depois
de sair.

E todos rodam dentro de `<StrictMode>`, como o `main.tsx`. A armadilha do
teste sem `StrictMode` conta por que isso não é detalhe.

## Armadilhas desta parte

**A versão 8 é mais nova do que o material que você conhece.** O React
Router já mudou de pacote e de modelo mais de uma vez, e boa parte do que
se acha sobre ele — inclusive o que um assistente "lembra" — descreve uma
versão anterior. Código escrito de memória pode importar de um pacote que
não é mais o certo, ou usar uma opção que mudou de nome, e às vezes
compila. A defesa é a do experimento 1: perguntar à biblioteca instalada,
com a versão fixada no `package.json`.

**`npm install` com a pasta montada falhou com `EACCES`.** Para acrescentar
a dependência, a primeira tentativa foi rodar o `npm install` num container
com a pasta do front montada, e o usuário sem privilégio do container não
conseguiu criar a pasta:

```
EACCES: permission denied, mkdir '/app/node_modules'
```

A tentação seria rodar como root ou abrir a permissão da pasta. A saída foi
outra, e respeita duas decisões da Parte 7 ao mesmo tempo: mandar só o
`package.json` e o `package-lock.json` para dentro de um container, por
`tar`, instalar lá, e trazer **os dois** de volta. Só eles são versionados;
o `node_modules` continua nascendo dentro da imagem, pelo `npm ci`, com os
binários da plataforma certa. Um `node_modules` criado na pasta do host é
justamente o que a Parte 7 evitou ao não montar a pasta inteira.

**O atalho que interceptava o próprio clique.** A primeira versão do
"Pular para o conteúdo" reagia a `location.key` e, para o `#conteudo` não
contar como troca de tela, interceptava o clique: `preventDefault()` e um
`focus()` à mão. O Biome recusou:

```
lint/a11y/useValidAnchor: Use a button element instead of an a element
```

A regra tem razão, e a mensagem sugere a saída errada. Um `<a>` cujo clique
é cancelado não é mais um link — é um botão disfarçado, e trocá-lo por
`<button>` apenas assumiria o disfarce. A saída melhor foi desfazer a causa:
reagir a `pathname`, que o fragmento não muda, e deixar o link comum. O
navegador segue o `#conteudo`, move o foco para o `<main>` sozinho, e não
sobra nada para interceptar. **Quando o linter reclama de um contorno, às
vezes o defeito está no motivo de ter precisado do contorno.**

**Um teste que achou dois "Registrar semana".** Um teste do menu falhou
porque `getByRole("link", { name: "Registrar semana" })` encontrou dois
links: o do menu e o do cartão do Início. O código estava certo — são mesmo
dois links, com destinos iguais e papéis diferentes. O teste é que
perguntava mal: queria o do menu e procurava na página inteira. A correção
foi restringir as buscas com `within(nav)`, que é também o que uma pessoa
faria: procurar **no menu**. É o corolário da Parte 6 de novo: quando um
teste falha, a primeira suspeita é o teste.

**O jsdom não rola.** O ambiente de teste não implementa `window.scrollTo`,
e avisa isso a cada chamada: "Not implemented: Window's scrollTo() method".
O aviso é inofensivo, e a tentação é ignorá-lo. Ele virou um espião
(`vi.stubGlobal("scrollTo", …)`), e o ganho foi além do silêncio: os testes
passaram a **conferir** que a troca de tela rola ao topo e que o voltar
não rola. Uma limitação do ambiente virou uma verificação a mais.

**`git stash` não guarda arquivo novo — e a medição de "antes" teria
mentido.** Para medir o JavaScript de antes da biblioteca, a ideia óbvia
foi `git stash`, build, `git stash pop`. O build quebrou: o `stash`, por
padrão, guarda só as mudanças em arquivos **que o Git já conhecia**. O
`package.json` voltou à versão sem o `react-router`, e os arquivos novos —
`Estrutura.tsx`, `Menu.tsx`, as telas — ficaram na pasta, importando uma
biblioteca que não estava mais instalada, e o `tsc` do build verifica toda
a pasta `src/`.

Desta vez quebrou alto. O perigo é o caso em que não quebrasse: um arquivo
novo que não importasse nada de fora entraria na medição de "antes", e o
número estaria errado em silêncio. A medição certa foi num `git worktree`,
que monta **outra pasta** com o commit limpo, sem tocar na de trabalho. Para
comparar "antes e depois", o "antes" precisa ser o commit, e não a pasta de
trabalho com algumas coisas escondidas.

**O teste sem `StrictMode` que não provava nada.** Na primeira versão, os
testes montavam o `App` sem `StrictMode`, e o teste "não mexe no foco na
primeira carga" passava. Passaria também com o marcador de "primeira vez"
que a seção das decisões descartou — porque, sem `StrictMode`, o efeito
roda uma vez só, e o marcador funciona. No navegador, em desenvolvimento,
ele rodaria duas, e o foco seria roubado na primeira carga. **O teste
estava verde por um motivo diferente do que ele dizia verificar.** A
revisão apontou, e os testes passaram a montar o `App` como o `main.tsx`
monta. Um teste só prova o comportamento do ambiente em que roda; se o
ambiente for mais gentil que o real, ele prova menos do que parece.

**Três falhas silenciosas que a revisão pegou.** O `revisor-front` leu a
implementação antes de ela ser dada como pronta e apontou, além do
`StrictMode`, três defeitos que não davam erro nenhum:

- A aba **continuava com o título da última tela** depois de sair — "Irmãs ·
  Mii" na frente do formulário de login. Só o leitor de tela contaria.
- O `scrollTo` rodava **também no voltar**, desfazendo a restauração de
  rolagem do navegador. Com as telas vazias de hoje, ninguém perceberia; com
  uma lista de trinta irmãs, voltar da página de uma delas cairia sempre no
  topo.
- O `viewport-fit=cover` foi ligado para a área segura de baixo, e as
  **laterais** foram esquecidas: com o celular deitado, o entalhe cobriria a
  borda do conteúdo. É a lição da Parte 7 sobre meia prática, em outra
  roupa — o `viewport-fit` e os recuos laterais são uma coisa só.

As três foram corrigidas, e as duas primeiras ganharam teste. Repare no que
elas têm em comum: nenhuma aparece no uso normal de quem enxerga, num
celular em pé, numa tela sem conteúdo. **Uma revisão feita antes de haver
dados reais encontra o que o uso não encontraria até o dia em que doesse.**

**O fragmento que o jsdom não reproduz.** No navegador, seguir o link
`#conteudo` dispara um `popstate`, e o roteador registra a mudança. O jsdom
não reproduz esse evento ao clicar num link com `#`. O teste do fragmento,
por isso, simula a mesma mudança de endereço pelo próprio roteador, com
`navigate("#conteudo")`. É honesto dizer o limite: o teste prova que a
lógica ignora mudança só de fragmento, não que o navegador produz essa
mudança do jeito esperado. **A prova final do atalho é abri-lo num
navegador de verdade e apertar Tab.**

**Deslocamento literal escapa do movimento reduzido, em silêncio.** Esta é
a armadilha que a parte deixa armada para o futuro, por escolha. Qualquer
animação que escrever `translateY(8px)` em vez de
`translateY(var(--deslocamento-entrada))` vai continuar se movendo para
quem pediu menos movimento, sem erro, sem aviso de lint, sem teste
vermelho. A regra antiga protegia contra isso; a nova troca essa proteção
por esmaecimentos que ajudam. Hoje a proteção é o design system, a revisão
e o `grep` do experimento 4 — o que é combinado, e não garantia. Se o CSS
crescer, o `grep` merece virar passo da esteira.

**F5 em produção vai dar 404.** Não é armadilha desta parte, é a que ela
entrega à Fase 4: o experimento 2 mostra a API respondendo `404` em
`/irmas`. Em desenvolvimento ninguém vai perceber, porque o Vite devolve o
`index.html` para tudo. O dia de perceber seria o primeiro dia em produção,
quando o dono recarregasse a página no celular.

## Em resumo

- Uma SPA é um palco só com o cenário trocando: rápida, e o navegador não
  sabe que a cena mudou. O que ele fazia de brinde — histórico, título,
  rolagem, anúncio — vira trabalho de alguém.
- O roteador cuida do endereço e do histórico. **Foco, título da aba e
  rolagem não são trabalho dele**, e ficaram com a `Estrutura` e o
  `Cabecalho`, com teste.
- Escreva à mão o que é objeto de aprendizado; use biblioteca para o que é
  encanamento com casos de borda.
- PUSH cresce a pilha; POP anda nela. No POP, **o navegador sabe onde a
  pessoa estava** — não role por cima dele, nem pela porta dos fundos do
  `focus()`.
- Reaja ao `pathname`, não a cada entrada do histórico: o fragmento muda a
  entrada e não muda a tela.
- Lógica de efeito que depende de "quantas vezes rodou" quebra no
  `StrictMode`. Guarde o estado que interessa, não um contador.
- `aria-current` é o sinal que sobrevive à ausência de tela; pendure os
  sinais visuais nele, e o estilo não consegue mais mentir.
- `key` muda, elemento novo, animação de entrada de graça. Sem animação de
  saída: sair obriga a próxima a esperar.
- **Esmaecer não é movimento.** O modo reduzido para de mover, não para de
  mostrar — e só protege quem usa os tokens.
- Endereço próprio exige que o servidor devolva o `index.html` para
  qualquer caminho. O Vite faz; o FastAPI de produção ainda não.
- Um teste verde num ambiente mais gentil que o real prova menos do que
  parece.

---

Anterior: [Parte 7 — A tela de login em React](07-a-tela-de-login-em-react.md)

Próximo: [Parte 12 — O cadastro de pessoas](12-o-cadastro-de-pessoas.md)
