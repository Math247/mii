# Design system — a fundação visual do Mii

> O que esta parte entrega: a paleta roxa em tema claro e escuro, tipografia,
> espaçamento, raios, sombras, os cinco estados de componente, a tela de login
> e a etiqueta de regra afrouxada — tudo como **tokens e especificação**, com
> cada razão de contraste calculada e declarada. Nenhuma linha de React foi
> escrita ainda, e isso é de propósito.

---

## O problema que existia

O front do Mii ainda não existe. A tentação natural é começar pela tela de
login da Fase 3: abrir um arquivo, escrever um formulário, escolher um roxo
que pareça bonito no momento e seguir em frente.

Pare um instante e veja o que essa sequência implica. O roxo escolhido "no
momento" vira um `#7B2FBE` literal dentro do CSS do botão. Duas semanas
depois, a tela "Montar a semana" precisa de um botão parecido e nasce um
`#7C31C0` — dois caracteres de diferença, invisível a olho nu, impossível de
manter. O tema escuro, quando alguém pedir, exige caçar cada literal pelo
repositório. E a pergunta "esse cinza sobre esse branco dá pra ler?" nunca
chega a ser feita, porque não havia um lugar onde ela fosse respondida.

Esse é o mesmo tipo de problema que o Docker resolveu na Parte 1, só que
aplicado à interface. Lá, a pergunta certa não era "o que instalo nesta
máquina?", e sim "qual é o ambiente que este projeto precisa?". Aqui a
pergunta certa não é "qual cor este botão tem?", e sim:

> "Qual é o vocabulário visual deste sistema? Vou escrevê-lo uma vez e
> referenciá-lo em todo lugar."

Um design system é isso: um vocabulário fechado, escrito num arquivo só, do
qual toda tela se serve. A tela não escolhe cor — ela escolhe um **papel**
(`--cor-primaria`, `--cor-texto-suave`), e o papel sabe qual cor usar em cada
tema.

### A consequência que não pode ser desfeita por acidente

Se alguma mudança futura voltar a colocar um `#` literal dentro do CSS de um
componente, a mudança está errada. É a mesma classe de regra que vale para o
histórico de designações no `CLAUDE.md`: existe uma fonte única de verdade, e
derivar dela é barato — reintroduzir cópias é o que custa caro depois.

---

## As três restrições que mandam em todo o resto

Antes de qualquer cor, é preciso saber para quem a interface é. O Mii tem três
restrições que não são estéticas: são de uso real, e cada decisão adiante sai
delas.

**Primeira: o uso é mensal.** A pessoa monta o mês seguinte durante o mês
corrente. Isso significa que ela abre o sistema, no melhor caso, **doze vezes
por ano**. Entre um uso e outro passam trinta dias em que ela esqueceu tudo:
onde ficava o botão, o que aquele ícone queria dizer, qual era a ordem dos
passos.

A consequência é dura e vale repetir: **a interface não pode ter curva de
aprendizado, porque ninguém aprende algo que usa doze vezes por ano.** Ela
precisa ser óbvia na primeira olhada, todas as vezes, como se fosse sempre a
primeira. Isso condena uma porção de coisas que a indústria adora: ícone sem
rótulo, gesto escondido, menu de três pontinhos, tooltip que só aparece no
hover, atalho que "quem usa direto aprende". Nada disso existe aqui.

Em troca, ganhamos permissão para ser verbosos. Um botão escrito
"Confirmar semana" é melhor que um ícone de check. Um texto de apoio embaixo
do campo é melhor que uma máscara esperta. Redundância que irrita um usuário
diário é exatamente o que salva um usuário mensal.

**Segunda: o uso acontece no celular.** É do celular que ele envia a mensagem
para cada irmã. Isso define o layout base: coluna única, uma mão, polegar,
alvos generosos, ação primária ao alcance do polegar e não no topo da tela.
Desktop é o caso secundário — e por isso desenhamos **mobile primeiro** e
deixamos o layout crescer, não o contrário. Encolher um layout de desktop até
caber no celular produz sempre o mesmo resultado: um celular com layout de
desktop espremido.

**Terceira: o sistema propõe e sinaliza, nunca bloqueia.** Está no
`CLAUDE.md` e é o princípio mais específico do Mii. Ele tem uma consequência
de interface que quase ninguém tira: se o sistema nunca bloqueia, então **o
aviso é conteúdo, não interrupção**. Não existe modal de confirmação, não
existe botão desabilitado por regra de negócio, não existe "você não pode
fazer isso". Existe a etiqueta — que mora dentro do conteúdo, ao lado da
dupla, permanentemente visível, contando qual regra cedeu. Ela é o elemento
mais característico desta interface e tem uma seção inteira adiante.

---

## A paleta

O roxo é ponto de partida fixo: é a cor favorita da pessoa que dá nome ao
sistema. A liberdade de design está em **quais** roxos e em **quantos
passos** — não na família de cor.

### Por que uma escala numerada e não "roxo claro, roxo, roxo escuro"

Nomes descritivos quebram no segundo dia. Quando você precisa de um tom entre
o "roxo claro" e o "roxo", nasce o "roxo meio claro", e a partir daí ninguém
mais sabe qual é qual. Uma escala numerada de 50 a 950 tem ordem intrínseca:
o número **é** a posição na escala, e quanto maior, mais escuro. Você sempre
sabe onde está e sempre sabe qual é o vizinho.

A escala do Mii tem onze passos. Onze é bastante — a maioria dos projetos usa
esses passos pela metade —, mas o custo de um passo a mais é zero, e o custo
de não ter o passo que você precisa é inventar um literal.

| Token        | Hex       | Papel                                          |
| ------------ | --------- | ---------------------------------------------- |
| `--roxo-50`  | `#F5EDFD` | Fundo da aplicação no tema claro               |
| `--roxo-100` | `#EDE5FD` | Preenchimento de etiqueta roxa (tema claro)    |
| `--roxo-200` | `#D1BDFA` | Texto de etiqueta roxa (tema escuro)           |
| `--roxo-300` | `#BDA8F5` | Cor primária e foco no tema escuro             |
| `--roxo-400` | `#A880ED` | Decorativo — **não aceita texto branco**       |
| `--roxo-500` | `#944DE5` | Borda de botão secundário (tema escuro)        |
| `--roxo-600` | `#802DD1` | **Cor primária no tema claro**                 |
| `--roxo-700` | `#6E1FBD` | Primária em hover/ativo e anel de foco (claro) |
| `--roxo-800` | `#4D1A94` | Texto de etiqueta roxa (claro) / fill (escuro) |
| `--roxo-900` | `#2D145E` | Reserva escura                                 |
| `--roxo-950` | `#1F142D` | Texto sobre a primária no tema escuro          |

### Os neutros também são roxos

Repare nos neutros abaixo: nenhum deles é cinza puro. Todos carregam um viés
de azul-violeta, e isso não é enfeite.

Cinza puro (`#808080`, canais iguais) ao lado de uma cor saturada parece
sujo — o olho compara e lê o cinza como "desbotado". Um cinza levemente
puxado para a cor da marca parece **intencional**. É o truque mais barato de
coesão visual que existe: você não precisa espalhar roxo pela tela, basta o
branco não ser exatamente branco e o cinza não ser exatamente cinza.

| Token          | Hex       | Papel                                             |
| -------------- | --------- | ------------------------------------------------- |
| `--neutro-0`   | `#FFFFFF` | Superfície (cartão, campo) no tema claro          |
| `--neutro-50`  | `#FAFAFD` | Reserva clara                                     |
| `--neutro-100` | `#F5F5FA` | **Texto principal no tema escuro**                |
| `--neutro-200` | `#E5E5ED` | Preenchimento de elemento desabilitado (claro)    |
| `--neutro-300` | `#D1D1E5` | Divisória decorativa (claro) / texto suave (escuro) |
| `--neutro-400` | `#A8A8BD` | Texto de apoio fraco no tema escuro               |
| `--neutro-500` | `#8080A8` | Borda de campo — o limite mais claro que passa 3:1 |
| `--neutro-600` | `#6E6E94` | Texto de apoio fraco no tema claro                |
| `--neutro-700` | `#4D4D6E` | Texto suave no tema claro / divisória no escuro   |
| `--neutro-800` | `#3D2D4D` | Superfície elevada no tema escuro                 |
| `--neutro-900` | `#2D1F3D` | **Texto principal (claro)** e superfície (escuro) |
| `--neutro-950` | `#1A141F` | Fundo da aplicação no tema escuro                 |

O `--neutro-900` fazer dois trabalhos opostos — texto no tema claro,
superfície no tema escuro — não é coincidência. É o que faz um tema escuro
parecer irmão do claro em vez de um produto diferente: os dois usam o mesmo
material, trocando o que é fundo e o que é figura.

### As cores semânticas

Semântica quer dizer que a cor carrega significado, não estilo. Elas são
poucas de propósito, porque cada cor nova é uma coisa a mais que o usuário
mensal precisa decodificar.

| Papel              | Claro      | Escuro     |
| ------------------ | ---------- | ---------- |
| Erro / regra forte | `#BD1F26`  | `#FDA8A8`  |
| Fundo de erro      | `#FDE5E5`  | `#4D1F1F`  |
| Atenção / preferência afrouxada | `#6E4D00` | `#F5BD6E` |
| Fundo de atenção   | `#FDF5E5`  | `#4D2D00`  |
| Borda de atenção   | `#A86E00`  | `#F5BD6E`  |
| Sucesso            | `#1A6E4D`  | `#80D1A8`  |

Note que o âmbar do tema claro (`#6E4D00`) não é "amarelo": é um marrom
dourado. Amarelo vivo sobre branco não passa em contraste **nunca** — não
existe amarelo legível sobre branco. Quem usa amarelo em aviso está usando-o
como fundo, com texto escuro por cima, e é exatamente isso que fazemos.

---

## Os tokens

Escritos como **variáveis CSS nativas** (*custom properties*) no `:root`, com
redefinição dentro de `prefers-color-scheme: dark`. Não escolhi esse formato
por gosto: ele é o menor denominador comum. CSS puro, CSS Modules e Tailwind
conseguem todos consumir variáveis CSS sem conversão, e a decisão de qual
deles o front vai usar ainda não foi tomada (veja "Lacunas", no fim).

> **Este bloco é especificação, não implementação.** Ele descreve o arquivo
> que o front deve criar quando a Fase 3 começar. Nada fora de `docs/` foi
> escrito.

```css
:root {
  /* Avisa o navegador que a página suporta os dois temas. Sem isto, os
     controles nativos (barra de rolagem, seleção de texto, autofill do
     gerenciador de senhas) continuam claros dentro do tema escuro. */
  color-scheme: light dark;

  /* ---------- Escala roxa (marca) ---------- */
  --roxo-50:  #F5EDFD;
  --roxo-100: #EDE5FD;
  --roxo-200: #D1BDFA;
  --roxo-300: #BDA8F5;
  --roxo-400: #A880ED;
  --roxo-500: #944DE5;
  --roxo-600: #802DD1;
  --roxo-700: #6E1FBD;
  --roxo-800: #4D1A94;
  --roxo-900: #2D145E;
  --roxo-950: #1F142D;

  /* ---------- Neutros (com viés roxo) ---------- */
  --neutro-0:   #FFFFFF;
  --neutro-50:  #FAFAFD;
  --neutro-100: #F5F5FA;
  --neutro-200: #E5E5ED;
  --neutro-300: #D1D1E5;
  --neutro-400: #A8A8BD;
  --neutro-500: #8080A8;
  --neutro-600: #6E6E94;
  --neutro-700: #4D4D6E;
  --neutro-800: #3D2D4D;
  --neutro-900: #2D1F3D;
  --neutro-950: #1A141F;

  /* ---------- Papéis: superfície e texto ---------- */
  --cor-fundo:            var(--roxo-50);
  --cor-superficie:       var(--neutro-0);
  --cor-superficie-alta:  var(--neutro-0);
  --cor-texto:            var(--neutro-900);
  --cor-texto-suave:      var(--neutro-700);
  --cor-texto-fraco:      var(--neutro-600);

  /* ---------- Papéis: marca e ação ---------- */
  --cor-primaria:            var(--roxo-600);
  --cor-primaria-forte:      var(--roxo-700);
  --cor-primaria-suave:      var(--roxo-100);
  --cor-primaria-contraste:  var(--neutro-0);
  --cor-primaria-texto:      var(--roxo-700);

  /* ---------- Papéis: linhas ---------- */
  --cor-borda:        var(--neutro-300);  /* divisória decorativa */
  --cor-borda-campo:  var(--neutro-500);  /* limite de componente: 3:1 */
  --cor-foco:         var(--roxo-700);

  /* ---------- Papéis: estados semânticos ---------- */
  --cor-erro:          #BD1F26;
  --cor-erro-fundo:    #FDE5E5;
  --cor-atencao:       #6E4D00;
  --cor-atencao-fundo: #FDF5E5;
  --cor-atencao-borda: #A86E00;
  --cor-sucesso:       #1A6E4D;

  /* ---------- Papéis: desabilitado ---------- */
  --cor-desabilitado-fundo: var(--neutro-200);
  --cor-desabilitado-texto: var(--neutro-500);

  /* ---------- Tipografia ---------- */
  --fonte: system-ui, -apple-system, "Segoe UI", Roboto,
           "Helvetica Neue", Arial, sans-serif;
  --fonte-mono: ui-monospace, "Cascadia Mono", "Segoe UI Mono",
                Menlo, Consolas, monospace;

  --fs-100: 0.875rem;  /* 14px — apoio, metadado, texto de etiqueta */
  --fs-200: 1rem;      /* 16px — corpo, rótulo de campo, botão  */
  --fs-300: 1.125rem;  /* 18px — destaque                        */
  --fs-400: 1.375rem;  /* 22px — título de seção                 */
  --fs-500: 1.75rem;   /* 28px — título de tela                  */
  --fs-600: 2.25rem;   /* 36px — título de tela em telas largas  */

  --peso-normal:   400;
  --peso-medio:    500;
  --peso-forte:    600;
  --peso-maximo:   700;

  --lh-apertada: 1.25;  /* títulos                 */
  --lh-padrao:   1.5;   /* corpo                   */
  --lh-solta:    1.7;   /* parágrafos longos       */

  /* ---------- Espaçamento (base 4px) ---------- */
  --esp-1: 0.25rem;  /*  4px */
  --esp-2: 0.5rem;   /*  8px */
  --esp-3: 0.75rem;  /* 12px */
  --esp-4: 1rem;     /* 16px */
  --esp-5: 1.5rem;   /* 24px */
  --esp-6: 2rem;     /* 32px */
  --esp-7: 3rem;     /* 48px */
  --esp-8: 4rem;     /* 64px */

  /* ---------- Raios ---------- */
  --raio-1: 0.375rem;  /*  6px — etiqueta, caixa de seleção     */
  --raio-2: 0.625rem;  /* 10px — botão, campo                   */
  --raio-3: 1rem;      /* 16px — cartão, folha                  */
  --raio-cheio: 9999px;

  /* ---------- Sombras ---------- */
  --sombra-1: 0 1px 2px rgba(31, 20, 45, 0.06),
              0 1px 3px rgba(31, 20, 45, 0.10);
  --sombra-2: 0 4px 12px rgba(31, 20, 45, 0.10);
  --sombra-3: 0 12px 28px rgba(31, 20, 45, 0.16);

  /* ---------- Alvo de toque ---------- */
  --toque-min:      2.75rem;  /* 44px — piso de qualquer alvo   */
  --altura-controle: 3rem;    /* 48px — botão e campo no celular */

  /* ---------- Movimento ---------- */
  --transicao-rapida: 120ms ease-out;
  --transicao-padrao: 200ms ease-out;
}

@media (prefers-color-scheme: dark) {
  :root {
    --cor-fundo:           var(--neutro-950);
    --cor-superficie:      var(--neutro-900);
    --cor-superficie-alta: var(--neutro-800);
    --cor-texto:           var(--neutro-100);
    --cor-texto-suave:     var(--neutro-300);
    --cor-texto-fraco:     var(--neutro-400);

    --cor-primaria:           var(--roxo-300);
    --cor-primaria-forte:     var(--roxo-200);
    --cor-primaria-suave:     var(--roxo-800);
    --cor-primaria-contraste: var(--roxo-950);
    --cor-primaria-texto:     var(--roxo-300);

    --cor-borda:       var(--neutro-700);
    --cor-borda-campo: var(--neutro-500);
    --cor-foco:        var(--roxo-300);

    --cor-erro:          #FDA8A8;
    --cor-erro-fundo:    #4D1F1F;
    --cor-atencao:       #F5BD6E;
    --cor-atencao-fundo: #4D2D00;
    --cor-atencao-borda: #F5BD6E;
    --cor-sucesso:       #80D1A8;

    --cor-desabilitado-fundo: var(--neutro-800);
    --cor-desabilitado-texto: var(--neutro-500);

    /* No escuro a sombra some: não existe "mais escuro que o fundo".
       A elevação passa a ser comunicada por superfície mais clara. */
    --sombra-1: 0 1px 2px rgba(0, 0, 0, 0.45);
    --sombra-2: 0 4px 12px rgba(0, 0, 0, 0.55);
    --sombra-3: 0 12px 28px rgba(0, 0, 0, 0.65);
  }
}
```

### Duas coisas que esse bloco esconde e vale explicitar

**A escala numerada nunca aparece num componente.** Um botão usa
`var(--cor-primaria)`, jamais `var(--roxo-600)`. A escala é a matéria-prima;
os papéis são a interface pública. É essa camada intermediária que faz o tema
escuro custar um bloco `@media` em vez de uma varredura pelo repositório — e
é também o que permite trocar o roxo exato depois sem tocar em nenhum
componente.

**A inversão do tema escuro não é "trocar claro por escuro".** Repare que a
primária pulou de `--roxo-600` para `--roxo-300` e que o texto sobre ela
pulou de branco para `--roxo-950`. Manter `--roxo-600` no escuro daria um
botão que some no fundo; manter texto branco sobre um roxo claro daria 3:1,
reprovado. Cada tema tem a sua própria resposta, e é por isso que as duas
tabelas de contraste adiante são independentes.

---

## Contraste verificado

Esta é a seção que separa "achei bonito" de "verifiquei". Contraste não é
gosto: é um número com limiar objetivo, e presumir é o mesmo erro que copiar
caminho de volume de tutorial na Parte 2 — funciona na aparência e falha em
silêncio, para quem você nunca vai ver reclamando.

### Como o número sai

A fórmula do WCAG tem dois passos. Primeiro, a **luminância relativa** de uma
cor. Cada canal (R, G, B) é normalizado para 0–1 e "deslinearizado" — porque
o valor que você escreve no hex não é proporcional à luz que sai da tela, e
sim já corrigido para a percepção humana:

```
s = canal / 255
c = s / 12.92                       , se s ≤ 0.03928
c = ((s + 0.055) / 1.055) ^ 2.4     , caso contrário

L = 0.2126·R + 0.7152·G + 0.0722·B
```

Os três pesos não são arbitrários: o olho humano é muito mais sensível ao
verde que ao azul. Por isso o verde vale 71% e o azul apenas 7% — e por isso
um azul escuro e um verde escuro de "mesma escuridão" no seletor de cores
têm contrastes completamente diferentes.

Depois, a razão entre as duas luminâncias, sempre com a mais clara em cima:

```
razão = (L_claro + 0.05) / (L_escuro + 0.05)
```

O `+ 0.05` é a luz ambiente refletida pela tela: mesmo preto absoluto reflete
alguma coisa. É ele que limita o máximo a 21:1 (branco sobre preto) em vez de
infinito.

**Os limiares do WCAG AA**, que é a meta deste projeto:

| Caso                                             | Mínimo |
| ------------------------------------------------ | ------ |
| Texto normal (SC 1.4.3)                          | 4.5:1  |
| Texto grande — ≥24px normal ou ≥18.66px negrito  | 3:1    |
| Limite de componente, ícone informativo, anel de foco (SC 1.4.11) | 3:1 |

Todos os números abaixo foram calculados com a fórmula acima. O método foi
conferido contra um valor conhecido de referência: `#767676` sobre branco, que
a literatura cita como o cinza-limite exato, sai em **4.54:1** pelo meu
cálculo — bate.

### Tema claro

Fundo da aplicação `--cor-fundo` = `#F5EDFD` (L = 0.8707).
Superfície `--cor-superficie` = `#FFFFFF` (L = 1.0000).

| Frente | Fundo | Razão | Limiar | Veredito |
| ------ | ----- | -----:| ------ | -------- |
| `--cor-texto` `#2D1F3D` | `#FFFFFF` | **15.27:1** | 4.5 | passa AA |
| `--cor-texto` `#2D1F3D` | `#F5EDFD` | **13.39:1** | 4.5 | passa AA |
| `--cor-texto-suave` `#4D4D6E` | `#FFFFFF` | **8.07:1** | 4.5 | passa AA |
| `--cor-texto-suave` `#4D4D6E` | `#F5EDFD` | **7.08:1** | 4.5 | passa AA |
| `--cor-texto-fraco` `#6E6E94` | `#FFFFFF` | **4.86:1** | 4.5 | passa AA |
| `--cor-texto-fraco` `#6E6E94` | `#F5EDFD` | **4.26:1** | 4.5 | **reprova** — ver nota |
| `--cor-primaria-texto` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 4.5 | passa AA |
| `--cor-primaria-texto` `#6E1FBD` | `#F5EDFD` | **7.10:1** | 4.5 | passa AA |
| `#FFFFFF` | `--cor-primaria` `#802DD1` | **6.53:1** | 4.5 | passa AA |
| `#FFFFFF` | `--cor-primaria-forte` `#6E1FBD` | **8.10:1** | 4.5 | passa AA |
| `#FFFFFF` | `--roxo-500` `#944DE5` | **4.72:1** | 4.5 | passa AA (limite) |
| `#FFFFFF` | `--roxo-400` `#A880ED` | **3.01:1** | 4.5 | **reprova** — ver nota |
| `--cor-erro` `#BD1F26` | `#FFFFFF` | **6.20:1** | 4.5 | passa AA |
| `--cor-erro` `#BD1F26` | `#F5EDFD` | **5.44:1** | 4.5 | passa AA |
| `--cor-sucesso` `#1A6E4D` | `#FFFFFF` | **6.21:1** | 4.5 | passa AA |
| `--cor-borda-campo` `#8080A8` | `#FFFFFF` | **3.77:1** | 3.0 | passa AA |
| `--cor-borda-campo` `#8080A8` | `#F5EDFD` | **3.31:1** | 3.0 | passa AA |
| `--cor-foco` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 3.0 | passa AA |
| `--cor-foco` `#6E1FBD` | `#F5EDFD` | **7.10:1** | 3.0 | passa AA |
| `--cor-primaria` `#802DD1` (corpo do botão) | `#F5EDFD` | **5.73:1** | 3.0 | passa AA |
| `--cor-borda` `#D1D1E5` | `#FFFFFF` | **1.50:1** | — | decorativa, ver nota |
| `#FFFFFF` (cartão) | `#F5EDFD` (fundo) | **1.14:1** | — | decorativa, ver nota |

Etiquetas no tema claro:

| Frente | Fundo | Razão | Limiar | Veredito |
| ------ | ----- | -----:| ------ | -------- |
| `--roxo-800` `#4D1A94` | `--roxo-100` `#EDE5FD` | **9.11:1** | 4.5 | passa AA |
| `--roxo-700` `#6E1FBD` (borda) | `--roxo-100` `#EDE5FD` | **6.64:1** | 3.0 | passa AA |
| `--roxo-700` `#6E1FBD` (borda) | `#FFFFFF` | **8.10:1** | 3.0 | passa AA |
| `--cor-atencao` `#6E4D00` | `--cor-atencao-fundo` `#FDF5E5` | **7.11:1** | 4.5 | passa AA |
| `--cor-atencao-borda` `#A86E00` | `--cor-atencao-fundo` `#FDF5E5` | **3.96:1** | 3.0 | passa AA |
| `--cor-atencao-borda` `#A86E00` | `#FFFFFF` | **4.29:1** | 3.0 | passa AA |
| `--cor-erro` `#BD1F26` | `--cor-erro-fundo` `#FDE5E5` | **5.17:1** | 4.5 | passa AA |
| `--cor-erro` `#BD1F26` (borda) | `#FFFFFF` | **6.20:1** | 3.0 | passa AA |

Desabilitado no tema claro:

| Frente | Fundo | Razão | Veredito |
| ------ | ----- | -----:| -------- |
| `--cor-desabilitado-texto` `#8080A8` | `--cor-desabilitado-fundo` `#E5E5ED` | **3.01:1** | isento (SC 1.4.3 exclui controles inativos) — ver a seção de estados |

### Tema escuro

Fundo da aplicação `--cor-fundo` = `#1A141F` (L = 0.0082).
Superfície `--cor-superficie` = `#2D1F3D` (L = 0.0187).

| Frente | Fundo | Razão | Limiar | Veredito |
| ------ | ----- | -----:| ------ | -------- |
| `--cor-texto` `#F5F5FA` | `#2D1F3D` | **14.05:1** | 4.5 | passa AA |
| `--cor-texto` `#F5F5FA` | `#1A141F` | **16.60:1** | 4.5 | passa AA |
| `--cor-texto-suave` `#D1D1E5` | `#2D1F3D` | **10.16:1** | 4.5 | passa AA |
| `--cor-texto-suave` `#D1D1E5` | `#1A141F` | **12.00:1** | 4.5 | passa AA |
| `--cor-texto-fraco` `#A8A8BD` | `#2D1F3D` | **6.55:1** | 4.5 | passa AA |
| `--cor-primaria-texto` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 4.5 | passa AA |
| `--cor-primaria-contraste` `#1F142D` | `--cor-primaria` `#BDA8F5` | **8.43:1** | 4.5 | passa AA |
| `--cor-primaria` `#BDA8F5` (corpo do botão) | `#1A141F` | **8.66:1** | 3.0 | passa AA |
| `--cor-erro` `#FDA8A8` | `#2D1F3D` | **8.25:1** | 4.5 | passa AA |
| `--cor-atencao` `#F5BD6E` | `#2D1F3D` | **9.01:1** | 4.5 | passa AA |
| `--cor-sucesso` `#80D1A8` | `#2D1F3D` | **8.44:1** | 4.5 | passa AA |
| `--cor-borda-campo` `#8080A8` | `#2D1F3D` | **4.05:1** | 3.0 | passa AA |
| `--roxo-500` `#944DE5` (borda de botão secundário) | `#2D1F3D` | **3.24:1** | 3.0 | passa AA |
| `--cor-foco` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 3.0 | passa AA |
| `--cor-foco` `#BDA8F5` | `#1A141F` | **8.66:1** | 3.0 | passa AA |
| `--cor-borda` `#4D4D6E` | `#2D1F3D` | **1.89:1** | — | decorativa, ver nota |
| `--cor-superficie-alta` `#3D2D4D` | `#2D1F3D` | **1.22:1** | — | decorativa, ver nota |
| `--cor-superficie` `#2D1F3D` | `--cor-fundo` `#1A141F` | **1.18:1** | — | decorativa, ver nota |

Etiquetas no tema escuro:

| Frente | Fundo | Razão | Limiar | Veredito |
| ------ | ----- | -----:| ------ | -------- |
| `--roxo-200` `#D1BDFA` | `--roxo-800` `#4D1A94` | **6.54:1** | 4.5 | passa AA |
| `--roxo-300` `#BDA8F5` (borda) | `--roxo-800` `#4D1A94` | **5.33:1** | 3.0 | passa AA |
| `--roxo-300` `#BDA8F5` (borda) | `#2D1F3D` | **7.33:1** | 3.0 | passa AA |
| `--cor-atencao` `#F5BD6E` | `--cor-atencao-fundo` `#4D2D00` | **7.33:1** | 4.5 | passa AA |
| `--cor-atencao-borda` `#F5BD6E` | `#2D1F3D` | **9.01:1** | 3.0 | passa AA |
| `--cor-erro` `#FDA8A8` | `--cor-erro-fundo` `#4D1F1F` | **7.41:1** | 4.5 | passa AA |
| `--cor-erro` `#FDA8A8` (borda) | `#2D1F3D` | **8.25:1** | 3.0 | passa AA |

Desabilitado no tema escuro:

| Frente | Fundo | Razão | Veredito |
| ------ | ----- | -----:| -------- |
| `--cor-desabilitado-texto` `#8080A8` | `--cor-desabilitado-fundo` `#3D2D4D` | **3.31:1** | isento (SC 1.4.3) |

### As quatro notas que acompanham as tabelas

**1. `--cor-texto-fraco` só pode viver sobre superfície branca.** Ele dá
4.86:1 sobre `#FFFFFF` e apenas **4.26:1** sobre o fundo lilás da aplicação —
reprovado por pouco, mas reprovado. Isso não é um defeito do token: é a razão
de ele existir. `--cor-texto-fraco` é o cinza de *placeholder* e de dica
dentro de um campo, e campo tem fundo branco. **Regra: nunca use
`--cor-texto-fraco` diretamente sobre `--cor-fundo`.** Ali, o mínimo é
`--cor-texto-suave`, que dá 7.08:1.

Esse é o tipo de armadilha que só aparece quando você calcula. Os dois fundos
diferem em 13% de luminância e são visualmente quase idênticos; o número não
é.

**2. `--roxo-400` e mais claros não aceitam texto branco.** Branco sobre
`--roxo-400` dá 3.01:1 — reprovado para texto normal. `--roxo-500` dá 4.72:1,
passa mas fica no limite, e por isso não é a primária. **A primária do tema
claro é `--roxo-600`, com 6.53:1, e a folga existe de propósito:** ela
sobrevive a um monitor mal calibrado, à luz do sol na tela do celular e ao
"modo economia de bateria" que o Android usa para escurecer a tela.

**3. As razões marcadas "decorativa" são intencionais e estão corretas.** Um
cartão branco sobre o fundo lilás dá 1.14:1 — quase invisível. Isso passa no
WCAG porque o limite de um cartão **não é um componente de interface**: ele
não informa nada que o conteúdo já não informe, e ninguém precisa enxergá-lo
para usar o sistema. A separação visual vem da sombra e do espaço em volta,
não do contraste.

Mas existe uma consequência que o front precisa respeitar: **se um cartão
virar clicável** — por exemplo, uma linha de dupla que abre a edição ao
toque —, o limite dele passa a ser um componente e precisa de 3:1. Nesse
caso, troque `--cor-borda` por `--cor-borda-campo`.

**4. Desabilitado é isento, e mesmo assim não confiamos nisso.** O SC 1.4.3
exclui explicitamente componentes inativos do requisito de contraste. Usamos
isso — 3.01:1 e 3.31:1 estão abaixo de 4.5 e são aceitáveis —, mas com uma
compensação obrigatória descrita na seção de estados: **um controle
desabilitado sempre vem acompanhado de texto visível dizendo por quê.** Um
botão apagado sem explicação é, para o usuário mensal, indistinguível de um
sistema quebrado.

---

## Tipografia

### A fonte

```css
--fonte: system-ui, -apple-system, "Segoe UI", Roboto,
         "Helvetica Neue", Arial, sans-serif;
```

Fonte do sistema, não fonte baixada. Três razões, na ordem em que importam
aqui:

**Ela já está lá.** Zero requisição de rede, zero bytes, zero espera. Uma
fonte web custa tipicamente 20–80 KB por peso, e você precisa de pelo menos
dois pesos. No celular, em rede móvel, isso é a diferença entre a tela de
login aparecer de imediato e aparecer depois de um flash de texto invisível.

**Ela é a fonte que a pessoa já lê o dia inteiro.** No Android é a Roboto, no
iPhone é a San Francisco, no Windows é a Segoe UI. Para um sistema usado uma
vez por mês, parecer com o resto do telefone é uma vantagem: reduz a sensação
de "lugar estranho" que a pessoa precisa reaprender.

**Ela nunca falha.** Fonte externa pode não carregar — CDN fora do ar,
bloqueador, rede ruim — e o *fallback* aparece com métricas diferentes,
quebrando o layout justamente no pior momento.

O que perdemos é personalidade tipográfica. Para um sistema interno de doze
usos por ano, é troca boa. Se o dono quiser uma fonte de marca depois, há uma
opção discutida em "A confirmar".

### A escala

| Token     | Tamanho     | Uso                                         |
| --------- | ----------- | ------------------------------------------- |
| `--fs-100` | 0.875rem / 14px | Metadado, texto de etiqueta, contador   |
| `--fs-200` | 1rem / 16px     | **Corpo, rótulo de campo, texto de botão** |
| `--fs-300` | 1.125rem / 18px | Destaque, nome de irmã na lista de duplas |
| `--fs-400` | 1.375rem / 22px | Título de seção                         |
| `--fs-500` | 1.75rem / 28px  | Título de tela (`h1`) no celular        |
| `--fs-600` | 2.25rem / 36px  | Título de tela em telas ≥ 640px          |

**Por que `rem` e não `px`.** O `rem` é relativo ao tamanho de fonte-raiz do
navegador, que é 16px por padrão mas que o usuário pode aumentar nas
configurações do aparelho. Quem tem baixa visão faz exatamente isso. Se a
interface for escrita em `px`, essa configuração não tem efeito nenhum — o
usuário mexe e nada acontece. Em `rem`, a interface inteira cresce junto.

**Por que 16px é o piso absoluto e não 14px.** Duas razões, e a segunda é
técnica de um jeito que surpreende: o Safari no iPhone **dá zoom automático
na página** quando o usuário toca num campo de formulário cuja fonte é menor
que 16px. O resultado é a tela pulando e saindo do lugar no meio do
preenchimento do login. **Campo de entrada nunca usa menos que `--fs-200`.**
O `--fs-100` existe só para texto que não é campo.

**Sobre "texto grande" do WCAG.** O limiar de 3:1 vale para texto a partir de
24px normal ou 18.66px em negrito. Na nossa escala, isso é `--fs-500` e
`--fs-600` — e `--fs-300` quando em negrito. Como todos os nossos pares de
texto passam com folga nos 4.5:1, nunca precisamos invocar essa exceção. Ela
está documentada porque é a primeira coisa que alguém tenta usar para
justificar um cinza claro demais.

### Altura de linha e peso

```css
--lh-apertada: 1.25;  /* títulos: linhas curtas, próximas          */
--lh-padrao:   1.5;   /* corpo: o valor recomendado para leitura   */
--lh-solta:    1.7;   /* parágrafos longos de texto explicativo    */
```

O 1.5 do corpo não é estético: o WCAG 1.4.12 (Text Spacing) exige que a
página continue funcionando quando o usuário força altura de linha 1.5. Já
começar em 1.5 significa que essa configuração não quebra nada.

Pesos: `400` para corpo, `500` para rótulo de campo, `600` para título e
texto de botão, `700` reservado para o `h1`. **Não use peso abaixo de 400** —
fonte fina é a forma mais comum de destruir legibilidade sem mexer em cor
nenhuma, e o contraste calculado não captura isso.

**Números tabulares.** Datas e contagens ("quarta, 08/10" ou "3 duplas")
devem usar `font-variant-numeric: tabular-nums`. Sem isso, os dígitos têm
larguras diferentes e uma coluna de datas fica com aparência trêmula. É
detalhe pequeno com efeito grande numa lista.

---

## Espaçamento, raios e sombras

### A escala de 4px

Todo espaçamento é múltiplo de 4px. A razão não é matemática, é de decisão:
com uma escala, a pergunta "quanto de espaço aqui?" tem cinco respostas
possíveis em vez de infinitas. Escolher entre `--esp-4` e `--esp-5` leva um
segundo; escolher entre 18px e 20px leva cinco minutos e produz um resultado
inconsistente com a tela do lado.

| Token | Valor | Uso típico |
| ----- | ----- | ---------- |
| `--esp-1` | 4px  | Entre ícone e texto dentro de uma etiqueta |
| `--esp-2` | 8px  | Entre rótulo e campo |
| `--esp-3` | 12px | Recuo interno de etiqueta |
| `--esp-4` | 16px | Recuo lateral da tela no celular; entre campos |
| `--esp-5` | 24px | Recuo interno de cartão; entre grupos de campos |
| `--esp-6` | 32px | Entre seções |
| `--esp-7` | 48px | Respiro acima da ação primária |
| `--esp-8` | 64px | Topo do conteúdo em tela grande |

**Uma regra de proximidade que vale mais que a escala.** Coisas relacionadas
ficam perto; coisas não relacionadas ficam longe. O espaço entre o rótulo
"E-mail" e o campo dele (`--esp-2`) precisa ser **claramente menor** que o
espaço entre o campo de e-mail e o rótulo "Senha" (`--esp-4`). Se os dois
forem iguais, o olho não sabe qual rótulo pertence a qual campo e precisa
ler para descobrir — e "precisar ler para descobrir" é exatamente o que o
usuário mensal não vai fazer.

### Raios

| Token | Valor | Uso |
| ----- | ----- | --- |
| `--raio-1` | 6px | Etiqueta, caixa de seleção |
| `--raio-2` | 10px | Botão, campo de entrada |
| `--raio-3` | 16px | Cartão, folha inferior |
| `--raio-cheio` | 9999px | Avatar, pílula, indicador |

A regra é que o raio cresce com o tamanho do elemento. Um raio de 16px num
botão de 48px de altura come um terço da altura e o transforma numa pílula;
o mesmo 16px num cartão de 200px é um canto suave. Raio fixo para tudo
sempre erra em uma das pontas.

O quanto arredondar é gosto, e está em "A confirmar".

### Sombras

Três níveis, e é importante entender o que cada um significa — sombra é
**altura**, não decoração:

- `--sombra-1`: o elemento está apoiado na superfície. Cartão, campo.
- `--sombra-2`: o elemento flutua sobre o conteúdo. Menu, popover.
- `--sombra-3`: o elemento está em outra camada. Folha inferior, diálogo.

Repare que a sombra é roxa (`rgba(31, 20, 45, …)`), não preta. Sombra preta
sobre um fundo colorido parece um borrão cinza; sombra na cor escura da marca
parece a mesma cena com menos luz. É o mesmo princípio dos neutros com viés.

**No tema escuro a sombra quase não funciona**, porque não existe "mais
escuro" que um fundo já escuro. Por isso o bloco escuro troca a estratégia:
elevação passa a ser comunicada por **superfície mais clara**
(`--cor-superficie-alta`), com a sombra apenas reforçando a borda. Quem
copiar as sombras do tema claro para o escuro vai produzir cartões que
simplesmente não se distinguem do fundo.

---

## Os cinco estados

Todo componente interativo do Mii tem cinco estados especificados. Não
especificar um deles não o faz desaparecer — ele só passa a ser inventado na
hora, diferente em cada tela.

### 1. Repouso

O estado padrão. Botão primário: fundo `--cor-primaria`, texto
`--cor-primaria-contraste`, `--raio-2`, altura `--altura-controle` (48px no
celular), `--fs-200` com `--peso-forte`, largura total no celular.

Campo: fundo `--cor-superficie`, borda 1px `--cor-borda-campo`, `--raio-2`,
altura `--altura-controle`, recuo interno `--esp-3`.

### 2. Foco

Este é o estado que mais projeto ignora e o mais importante para quem navega
por teclado — e para quem usa o celular com teclado externo ou controle
adaptado.

```css
:focus-visible {
  outline: 3px solid var(--cor-foco);
  outline-offset: 2px;
  border-radius: inherit;
}
```

Três decisões dentro dessas quatro linhas:

**`:focus-visible` e não `:focus`.** O `:focus` dispara também no clique de
mouse, o que faz um anel aparecer toda vez que você clica num botão — visual
que incomoda e que historicamente levou milhares de projetos a escrever
`outline: none`, destruindo a navegação por teclado de vez. O
`:focus-visible` deixa o navegador decidir: aparece para teclado, não aparece
para clique. **`outline: none` sem substituto é a falha de acessibilidade
mais comum que existe, e ela é sempre autoinfligida.**

**`outline-offset: 2px`.** O anel fica afastado do componente, com o fundo da
página aparecendo no vão. Isso resolve um problema concreto: o anel roxo
encostado num botão roxo teria 1.24:1 contra ele — invisível. Com o
afastamento, o que importa é o contraste do anel contra o fundo da página, e
esse está medido: **8.10:1 no claro, 8.66:1 no escuro.**

**3px e não 1px.** O SC 1.4.11 exige 3:1 de contraste; a espessura vem da
prática — um anel de 1px em tela de celular com densidade alta vira um fio
que se perde. 3px é visível sem ser agressivo.

Não usamos `box-shadow` para o foco. Ele é bonito, mas some quando o usuário
liga o modo de alto contraste do Windows; `outline` sobrevive.

### 3. Erro

Erro nunca é comunicado só por cor. Três sinais sempre juntos:

1. **Cor**: borda do campo em `--cor-erro`, 2px (não 1px — a espessura é o
   segundo canal, independente da cor).
2. **Texto**: mensagem abaixo do campo, em `--cor-erro`, `--fs-100`, ligada
   ao campo por `aria-describedby`.
3. **Programático**: `aria-invalid="true"` no campo, para que o leitor de
   tela anuncie "inválido" junto com o rótulo.

Por que três: cerca de 8% dos homens têm alguma deficiência de percepção de
cor, e vermelho é justamente a cor mais afetada. Um campo que fica "vermelho"
e nada mais é um campo que, para essas pessoas, não mudou. E a mesma
redundância salva quem está no sol, com brilho baixo, ou com a tela em modo
noturno amarelado.

**A mensagem de erro diz o que fazer, não o que houve.** "Informe o e-mail" é
melhor que "Campo obrigatório"; "O e-mail precisa ter um @" é melhor que
"Formato inválido". Para o usuário mensal, "Formato inválido" é um enigma.

### 4. Carregando

```
[ ⟳ Entrando… ]
```

Quatro exigências:

**A largura não muda.** Se o botão diz "Entrar" e passa a dizer "Entrando…",
ele cresce — e, se estiver ao lado de outro, empurra a tela. No celular, com
a ação primária em largura total, isso não acontece; onde não for largura
total, reserve a largura do texto mais longo.

**O controle fica inerte enquanto espera.** Não por regra de negócio — por
proteção contra duplo envio. Essa é a única situação em que desabilitamos
algo no Mii, e ela dura menos de um segundo.

**O estado é anunciado.** `aria-busy="true"` no botão, e o rótulo muda para
"Entrando…". O spinner recebe `aria-hidden="true"`, porque ele é decoração:
quem informa é o texto.

**Duração mínima de ~300ms.** Se a resposta voltar em 60ms, o spinner pisca e
o resultado é uma tela que parece ter falhado e se consertado sozinha.
Segurar o estado por um tempo mínimo faz a interface parecer sólida em vez de
nervosa. Parece contraintuitivo deixar algo mais lento de propósito; a
percepção de qualidade melhora.

**Para conteúdo, não botão: esqueleto, não spinner.** Uma lista carregando
mostra blocos cinza no formato das linhas que vão aparecer. O spinner diz
"espere"; o esqueleto diz "espere, e vai ser assim" — e evita o salto de
layout quando o conteúdo chega. Respeite `prefers-reduced-motion` desligando
a animação de brilho do esqueleto.

### 5. Desabilitado

**No Mii, desabilitar é quase sempre a resposta errada.** O princípio "propõe
e sinaliza, nunca bloqueia" se aplica também aos controles: um botão apagado
não explica nada. O usuário mensal olha, não entende, e conclui que o sistema
quebrou.

**O padrão é o oposto: o botão continua ativo, e quem explica é a validação.**
Clicar em "Entrar" com o e-mail vazio não deve ser impossível — deve mostrar
"Informe o e-mail" abaixo do campo e mover o foco para lá. A pessoa descobre
o que falta *porque tentou*, que é como ela vai tentar de qualquer jeito.

Desabilitar fica reservado a dois casos:

- **Durante o envio**, para evitar duplo clique (caso 4 acima).
- **Quando a ação é literalmente impossível agora** e há texto visível ao
  lado dizendo por quê.

Visual: fundo `--cor-desabilitado-fundo`, texto `--cor-desabilitado-texto`,
`cursor: not-allowed`, e `aria-disabled="true"` em vez do atributo `disabled`
puro sempre que o elemento precisar continuar acessível ao foco — um botão
com `disabled` some da ordem de tabulação, e o leitor de tela nunca conta que
ele existe.

---

## Acessibilidade de projeto

### Alvo de toque: 44px, e por que não 24px

O WCAG 2.2 tem dois critérios de tamanho de alvo, e eles são bem diferentes:

| Critério | Nível | Mínimo |
| -------- | ----- | ------ |
| SC 2.5.8 Target Size (Minimum) | **AA** | 24 × 24 px CSS |
| SC 2.5.5 Target Size (Enhanced) | AAA | 44 × 44 px CSS |

*(ambos verificados na documentação do W3C ao escrever esta spec)*

A meta declarada do Mii é AA, então 24px bastaria. **Adotamos 44px mesmo
assim** — `--toque-min: 2.75rem` — e o motivo não é zelo abstrato: a diretriz
da Apple diz 44pt, a do Material Design diz 48dp, e ambas saem de medições de
área de contato do polegar. 24px é o piso legal; 44px é o tamanho em que a
pessoa acerta o botão na primeira tentativa, em pé, segurando o telefone com
uma mão só.

Para a ação primária, vamos além: `--altura-controle: 3rem` (48px).

**O alvo pode ser maior que o desenho.** Um ícone de 20px pode ter área
clicável de 44px através de recuo interno ou de um pseudo-elemento esticado.
O usuário não vê a diferença; o polegar vê.

**Espaço entre alvos.** Dois botões colados de 44px cada ainda produzem toque
errado, porque o dedo cobre a fronteira. Mínimo de `--esp-2` (8px) entre
alvos adjacentes.

### Ordem de foco

**A ordem do DOM é a ordem visual.** Sempre. Se o CSS mudar a ordem
visual — com `order` do flexbox, com `grid-area`, com `position` —, a ordem
de tabulação continua a do DOM, e a pessoa que navega por teclado pula de um
canto ao outro da tela sem explicação. É um bug invisível para quem usa
mouse, e por isso costuma sobreviver por anos.

**`tabindex` positivo é proibido.** `tabindex="3"` não significa "terceiro":
significa "antes de todos os elementos naturais da página". Um único
`tabindex` positivo desorganiza a ordem da página inteira. Use `0` (entra na
ordem natural) ou `-1` (focável só por código, para mover o foco a um bloco
de erro).

**Depois de uma ação, o foco tem destino.** É a regra mais esquecida.
Submeteu e deu erro: o foco vai para o bloco de erro. Abriu um diálogo: o
foco vai para dentro dele, e volta ao gatilho quando fecha. Removeu uma dupla
da lista: o foco vai para a linha seguinte, não para o começo da página. Foco
perdido significa que o leitor de tela volta ao topo do documento e a pessoa
precisa reencontrar onde estava.

### Nunca só por cor

Está no SC 1.4.1 e é a regra mais fácil de violar sem perceber. No Mii ela
aparece em três lugares:

- **Erro**: cor + borda mais grossa + texto + `aria-invalid` (visto acima).
- **Etiqueta de regra afrouxada**: cor + **forma de ícone distinta** +
  texto completo (próxima seção).
- **Campo obrigatório**: a palavra "obrigatório" ou a marcação inversa
  ("opcional" nos que não são), nunca um asterisco vermelho solitário. O
  asterisco pode ficar, mas acompanhado.

Um teste caseiro que não custa nada: tire um print e converta para escala de
cinza. Se alguma informação sumiu, ela dependia só de cor.

### Texto alternativo

- **O nome "Mii" na tela é texto, não imagem.** Texto escala com a
  configuração de fonte do usuário, é selecionável, é traduzível e não
  precisa de alternativa. Só vire imagem se houver um símbolo gráfico de
  verdade — e aí `alt="Mii"`.
- **Ícone decorativo**: `aria-hidden="true"` e `alt=""`. Ícone ao lado de um
  rótulo já é decorativo, porque o rótulo informa.
- **Ícone que é o único conteúdo de um botão**: precisa de nome acessível
  (`aria-label`) — mas, no Mii, ícone sem rótulo visível já é desencorajado
  pela restrição do uso mensal. Prefira rótulo.
- **Spinner e esqueleto**: `aria-hidden="true"`; quem informa é o texto e o
  `aria-busy`.

### Duas linhas que valem uma auditoria inteira

```html
<html lang="pt-BR">
<meta name="viewport" content="width=device-width, initial-scale=1">
```

O `lang="pt-BR"` diz ao leitor de tela qual voz usar. Sem ele, um leitor
configurado em inglês pronuncia "Montar a semana" com fonética inglesa e o
resultado é incompreensível.

O `viewport` sem `maximum-scale` nem `user-scalable=no` — **nunca bloqueie o
zoom**. Bloquear zoom no celular é retirar do usuário com baixa visão a única
ferramenta que ele tem. É o SC 1.4.4.

### Movimento

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

Animação pode provocar náusea e enxaqueca em pessoas com sensibilidade
vestibular, e o sistema operacional já pergunta isso ao usuário. Respeitar a
resposta custa cinco linhas.

---

## A tela de login

É a primeira tela a ser implementada (item 7 do roteiro, Fase 3). Ela tem
dois campos e um botão — e é justamente por ser simples que serve de teste
para o sistema inteiro.

### Hierarquia: o que aparece, em que ordem

Mobile primeiro, coluna única, recuo lateral `--esp-4`:

```
┌─────────────────────────────┐
│                             │  ← --esp-7 de respiro no topo
│   Mii                       │  --fs-400, --peso-maximo, --cor-primaria-texto
│   Escala de Vida e          │  --fs-100, --cor-texto-suave
│   Ministério                │
│                             │  ← --esp-6
│   Entrar                    │  h1, --fs-500, --peso-maximo
│                             │  ← --esp-5
│  ┌───────────────────────┐  │
│  │ ⚠ E-mail ou senha     │  │  ← bloco de erro, só quando existe
│  │   incorretos.         │  │     role="alert", tabindex="-1"
│  └───────────────────────┘  │
│                             │  ← --esp-4
│   E-mail                    │  --fs-200, --peso-medio
│  ┌───────────────────────┐  │  ← --esp-2 do rótulo
│  │                       │  │  48px de altura
│  └───────────────────────┘  │
│                             │  ← --esp-4
│   Senha                     │
│  ┌───────────────────┬───┐  │
│  │                   │👁 │  │  botão "Mostrar senha", 44×44
│  └───────────────────┴───┘  │
│                             │  ← --esp-6
│  ┌───────────────────────┐  │
│  │        Entrar         │  │  largura total, 48px, --cor-primaria
│  └───────────────────────┘  │
│                             │
└─────────────────────────────┘
```

**Por que o nome "Mii" vem antes do título "Entrar".** Porque a pessoa abre
esse endereço uma vez por mês e precisa de meio segundo para confirmar que
chegou no lugar certo. A marca é a resposta à pergunta "onde eu estou?", que
sempre antecede "o que eu faço aqui?".

**Por que existe um único botão.** Não há "Criar conta" nem "Esqueci minha
senha" porque **essas funcionalidades não existem no escopo** definido no
`CLAUDE.md`. Desenhar o link agora seria inventar produto. Registrei isso em
"Lacunas" — é decisão do dono, não do design.

Isso tem um efeito colateral bom: com um botão só, não existe ambiguidade
sobre qual é a ação primária. Quando a tela tiver duas ações, a hierarquia
será botão preenchido (primária) contra botão de contorno (secundária), nessa
ordem visual, e **nunca dois botões preenchidos**.

**Por que a ação primária fica embaixo.** Alcance do polegar. Numa tela de
celular segurada com uma mão, a região confortável é o terço inferior; o topo
exige reposicionar o aparelho. Como o formulário é curto, o botão cai
naturalmente ali — e essa é mais uma razão para o layout ser em coluna única
e curto.

### Os campos, em detalhe

```html
<label for="email">E-mail</label>
<input id="email" name="email" type="email"
       inputmode="email" autocomplete="username"
       autocapitalize="off" autocorrect="off" spellcheck="false">
```

Cada atributo compra algo concreto no celular:

- `type="email"` + `inputmode="email"` — o teclado do telefone aparece já com
  `@` e `.` visíveis, sem precisar trocar de camada. Poupa dois toques por
  login.
- `autocomplete="username"` — o gerenciador de senhas do aparelho reconhece o
  campo e oferece preenchimento. **Para um sistema usado uma vez por mês,
  isso não é conveniência: é a diferença entre lembrar e não lembrar a
  senha.** Quebrar o autopreenchimento é um dos danos mais caros que um
  formulário de login pode causar.
- `autocapitalize="off"` — sem isso, o iOS capitaliza a primeira letra e o
  e-mail chega errado no servidor. Falha clássica, e o usuário não enxerga a
  maiúscula.
- `spellcheck="false"` — evita o sublinhado vermelho embaixo do endereço.

```html
<label for="senha">Senha</label>
<input id="senha" name="senha" type="password"
       autocomplete="current-password">
<button type="button" aria-pressed="false" aria-controls="senha">
  Mostrar senha
</button>
```

**O botão de mostrar a senha não é enfeite.** Digitar senha em teclado de
celular erra muito, e o retorno visual `•••••` não ajuda a encontrar o erro.
O botão é `type="button"` — sem isso, dentro de um `<form>`, ele submete o
formulário, que é um bug clássico e silencioso. O `aria-pressed` alterna
entre `false` e `true` para que o leitor de tela anuncie o estado, e o alvo
tem 44×44 mesmo que o ícone seja menor.

**Sem `autofocus`.** Parece útil e não é, no celular: o teclado sobe
imediatamente, cobre metade da tela e esconde tudo que está abaixo —
inclusive um eventual bloco de erro da tentativa anterior. A pessoa que volta
depois de um mês precisa de um instante para olhar a tela inteira antes de
digitar.

### Ordem de foco na tela de login

1. E-mail
2. Senha
3. Mostrar senha
4. Entrar

A ordem do DOM já é essa, e a ordem visual bate: o botão "Mostrar senha" fica
visualmente dentro da borda direita do campo de senha, ou seja, depois dele
na leitura da esquerda para a direita. Nenhum `tabindex` é necessário.

Quando o bloco de erro existe, ele entra no DOM **antes** dos campos, como no
desenho. Assim, quem chega por teclado ou leitor de tela encontra o aviso
antes de tentar digitar de novo.

### O erro de credencial e a regra que o formato dele impõe

Aqui a segurança e a experiência dão o mesmo veredito, e é bom entender por
quê.

**A mensagem é sempre a mesma: "E-mail ou senha incorretos."** Nunca "senha
incorreta", nunca "e-mail não cadastrado". Se as duas respostas forem
diferentes, qualquer pessoa pode descobrir **quais e-mails têm conta** no
sistema apenas tentando — e isso, num sistema que guarda designações de
irmãs, vaza informação sobre pessoas reais. O nome disso é *enumeração de
usuários*.

Agora a parte que quase todo projeto erra: **a mensagem discreta não adianta
nada se a interface entregar a informação por outro canal.** Três vazamentos
possíveis, e a decisão de design para cada um:

| Vazamento | Por que vaza | Decisão |
| --------- | ------------ | ------- |
| Marcar só o campo de senha em vermelho | Diz "o e-mail estava certo" | **Nenhum campo é marcado** num erro de credencial. O erro é do formulário, não de um campo. |
| Limpar só a senha quando o e-mail existe | Comportamento diferente = resposta diferente | O comportamento é idêntico sempre: e-mail preservado, senha limpa. |
| Responder mais rápido quando o e-mail não existe | O tempo é um canal | Decisão do backend (item 5 da Fase 3), registrada aqui como dependência. |

A consequência para o front é concreta e contraintuitiva: **num erro de
credencial, `aria-invalid` não vai em campo nenhum.** Um campo de senha
marcado como inválido diz, para o leitor de tela e para o olho, exatamente o
que a mensagem tentou esconder.

**O bloco de erro** fica acima dos campos, com:

- fundo `--cor-erro-fundo`, borda 1px `--cor-erro`, `--raio-2`, recuo
  `--esp-3`;
- um ícone de círculo com exclamação em `--cor-erro`, `aria-hidden="true"`;
- o texto em `--cor-texto` (não em `--cor-erro` — texto longo em vermelho
  cansa, e a cor já está na borda e no ícone);
- `role="alert"`, para ser anunciado assim que aparece;
- `tabindex="-1"`, e o JavaScript **move o foco para ele** quando a resposta
  chega.

Mover o foco resolve um problema muito real: no celular, depois do envio, o
teclado pode ter fechado e a página pode estar rolada. Se o erro aparecer
acima da área visível, a pessoa vê apenas o botão voltando ao normal e conclui
que nada aconteceu. Mover o foco rola a página até o aviso e o anuncia.

### Validação de formato: o outro tipo de erro

Campo vazio ou e-mail sem `@` é um problema **local**, descoberto antes de
falar com o servidor. Ele não revela nada, então aqui a marcação por campo é
não só permitida como desejável.

**Quando validar.** Não enquanto a pessoa digita pela primeira vez — marcar
"e-mail inválido" quando ela digitou três letras é hostil e errado. A regra:

1. Valida ao **enviar**.
2. Depois que um campo já errou uma vez, revalida **enquanto digita**, para
   que o erro suma no instante em que for corrigido.
3. O foco vai para o **primeiro** campo inválido.

Visual: borda 2px `--cor-erro`, mensagem abaixo em `--fs-100` e `--cor-erro`,
`aria-invalid="true"` e `aria-describedby` apontando para a mensagem.

### A espera

Ao enviar: o botão passa a `aria-busy="true"`, fica inerte, mostra spinner e
o rótulo vira "Entrando…". Largura e altura não mudam. Mínimo de ~300ms.

Os campos **não** ficam desabilitados durante o envio. Desabilitar um campo
apaga o valor visualmente em alguns navegadores e, se a resposta demorar, a
tela parece congelada. Eles ficam somente-leitura na prática, porque o botão
não aceita um segundo envio.

**Se o backend aplicar limite de tentativas** (item 9 do roteiro), a resposta
correspondente precisa de mensagem própria — "Muitas tentativas. Tente de novo
em alguns minutos." —, porque repetir "E-mail ou senha incorretos" faria a
pessoa trocar uma senha que estava certa. O formato exato dessa resposta
ainda não foi definido no backend; está em "Lacunas".

### Estado vazio

Login não tem estado vazio. Mas o padrão precisa existir antes da Fase 5,
quando a tela "Montar a semana" começa sem nenhuma dupla. O padrão do Mii tem
três partes, nesta ordem:

1. **Uma frase que diz o que está acontecendo**, em `--fs-300` e
   `--peso-forte`: "Nenhuma dupla ainda."
2. **Uma frase que diz o que fazer**, em `--fs-200` e `--cor-texto-suave`:
   "Informe a data da quarta e quantas duplas você precisa."
3. **O botão da ação primária**, o mesmo que a pessoa usaria de qualquer
   jeito.

**O que o estado vazio não é: uma ilustração bonita com a palavra "Vazio".**
Para o usuário mensal, o estado vazio é a tela de instrução mais importante
do sistema — é literalmente o primeiro contato de cada visita. Ele é uma
oportunidade de ensinar o próximo passo, e desperdiçá-la com arte é o erro
mais comum.

E há uma distinção que vale especificar: **"vazio porque ainda não começou" é
diferente de "vazio porque o filtro não achou nada".** O primeiro oferece a
ação primária; o segundo oferece limpar o filtro. Tratar os dois com a mesma
tela deixa o usuário sem saída no segundo caso.

---

## A etiqueta de regra afrouxada

Este é o elemento mais característico da interface do Mii, e ele existe por
causa de uma frase do `CLAUDE.md`:

> O sistema propõe e sinaliza, nunca bloqueia.

Traduzindo para interface: quando a sugestão automática precisa ceder uma
regra — designar alguém fora da ordem do rodízio, repetir o papel de
principal, ou, no beco sem saída, repetir um par antigo —, o sistema **faz
assim mesmo e conta o que fez**. A decisão final é do usuário.

### A pergunta que define o desenho

Um aviso pode ser interrupção (modal, toast, alerta) ou conteúdo (texto que
mora ao lado do dado). Qual dos dois?

**Conteúdo, sem hesitação, e por um motivo que vale entender.** A interrupção
serve quando o aviso é sobre um momento; aqui o aviso é sobre um **fato
permanente daquela dupla**. Se ele fosse um toast, sumiria em cinco segundos
e a pessoa perderia a informação justamente quando fosse revisar a lista
inteira antes de confirmar. Se fosse um modal, ela teria que fechá-lo para
continuar — e um modal por dupla, com quatro duplas, é quatro cliques para
descobrir o que uma lista mostraria de uma vez.

A etiqueta mora **dentro da linha da dupla**, sempre visível, e continua lá
enquanto aquela designação existir.

### Anatomia

```
┌──────────────────────────────────────────┐
│  Irmã Alfa  →  Irmã Beta                 │  --fs-300
│                                          │  ← --esp-2
│  ⚠ Repetiu o papel de principal          │  etiqueta
│  ✎ Trocado por você                      │  etiqueta
└──────────────────────────────────────────┘
```

Cada etiqueta é uma linha com:

- **ícone**, `--esp-1` de distância do texto, `aria-hidden="true"`;
- **texto completo**, `--fs-100`, `--peso-medio`;
- fundo do preenchimento da severidade, borda 1px na cor da severidade,
  `--raio-1`, recuo `--esp-1` vertical e `--esp-3` horizontal;
- altura mínima de 24px. **Ela não é clicável**, então não precisa dos 44px —
  e não ser clicável é uma decisão, explicada adiante.

### As três severidades

| Severidade | Ícone (forma) | Quando aparece | Claro: texto / fundo / borda | Escuro: texto / fundo / borda |
| ---------- | ------------- | -------------- | ---------------------------- | ----------------------------- |
| **Preferência cedeu** | Triângulo com `!` | Regra 3 (alternância de papel) ou ordem do rodízio pulada | `#6E4D00` / `#FDF5E5` / `#A86E00` | `#F5BD6E` / `#4D2D00` / `#F5BD6E` |
| **Regra forte cedeu** | Círculo com `!` | Beco sem saída: par repetido | `#BD1F26` / `#FDE5E5` / `#BD1F26` | `#FDA8A8` / `#4D1F1F` / `#FDA8A8` |
| **Escolha manual** | Lápis | O usuário trocou o nome à mão | `#4D1A94` / `#EDE5FD` / `#6E1FBD` | `#D1BDFA` / `#4D1A94` / `#BDA8F5` |

Todos os pares dessa tabela estão medidos nas tabelas de contraste acima. O
pior caso de texto é **5.17:1** (erro no tema claro); o pior caso de borda é
**3.96:1** (âmbar no tema claro). Ambos passam AA.

**Por que exatamente três, e nessas cores.** A hierarquia espelha a ordem em
que as regras cedem, que está no `CLAUDE.md`. Âmbar para o que é preferência
e aconteceu dentro do previsto; vermelho para o que era regra forte e só
cedeu no beco sem saída; roxo — a cor da marca, neutra emocionalmente aqui —
para o que foi decisão humana, porque **escolha do usuário não é um problema
e não deve parecer um**. Pintar a escolha manual de vermelho ensinaria a
pessoa a se sentir errada por fazer aquilo que o sistema declara ser direito
dela.

### Por que a forma do ícone muda junto com a cor

O triângulo, o círculo e o lápis não são três desenhos quaisquer. Se as três
severidades usassem o mesmo ícone em cores diferentes, quem não distingue
vermelho de âmbar — e, de novo, isso é cerca de 8% dos homens — veria três
etiquetas idênticas.

Com formas diferentes, a informação sobrevive à escala de cinza, ao print em
preto e branco, ao modo noturno do aparelho que amarela a tela inteira. É o
SC 1.4.1 aplicado.

E há um terceiro canal, o mais forte de todos: **o texto diz tudo sozinho.**
"Repetiu o papel de principal" não precisa de cor nem de ícone para ser
entendido. Cor e forma são aceleradores de leitura; o texto é a informação.

### O texto da etiqueta

Curto, concreto, em português comum, dizendo **o que aconteceu com esta
dupla** — não citando o número da regra.

| Situação | Texto |
| -------- | ----- |
| Alternância de papel não respeitada | "Repetiu o papel de principal" |
| Fila do rodízio pulada | "Fora da ordem do rodízio" |
| Par repetido no beco sem saída | "Este par já aconteceu antes" |
| Troca feita pelo usuário | "Trocado por você" |

"Viola a regra 3" seria incompreensível para quem abre o sistema uma vez por
mês. Ele não decorou a numeração das regras — nem deveria precisar.

### Três decisões que parecem detalhe e não são

**A etiqueta não é clicável e não tem tooltip.** A tentação é encurtar o
texto e colocar a explicação num tooltip. Não fazemos isso, por duas razões.
Tooltip depende de `hover`, e **no celular não existe hover** — o toque vira
clique, e o resultado é um elemento que às vezes abre e às vezes não. E, para
o usuário mensal, informação escondida atrás de uma interação é informação
que ele não vai encontrar. O texto inteiro fica visível.

**A etiqueta quebra linha, nunca trunca.** Se não couber, ela vai para a
linha de baixo. Truncar com "…" esconde exatamente a informação que a
etiqueta existe para dar, e "Repetiu o papel de prin…" é pior que inútil.
No celular, onde a largura é curta, isso acontece o tempo todo.

**Uma dupla pode ter mais que uma etiqueta**, empilhadas, na ordem de
severidade: regra forte, depois preferência, depois escolha manual. Ordem
fixa é o que permite ler a lista batendo o olho em vez de lendo cada linha.

### Leitor de tela

O texto da etiqueta já é completo, então o ícone fica `aria-hidden="true"` e
não é preciso mais nada — desde que a etiqueta esteja **dentro** do mesmo
elemento que contém os nomes da dupla, para que a relação entre as duas
coisas exista na estrutura do documento, não apenas na posição na tela.

Não use `role="alert"` aqui: a etiqueta não é um evento, é um fato do
conteúdo. `role="alert"` interromperia a leitura a cada nova dupla renderizada.

---

## Mobile primeiro, na prática

### Os dois pontos de quebra

```css
/* Atenção: media query NÃO aceita var(). Os valores abaixo precisam ser
   literais, ou vir de uma camada de build. Veja "Lacunas". */
@media (min-width: 40rem)  { /* 640px — tablet em pé, celular deitado */ }
@media (min-width: 64rem)  { /* 1024px — desktop                      */ }
```

Dois, e não seis. Cada ponto de quebra é um layout a mais para desenhar,
implementar, testar e manter. O uso real é celular; desktop é conveniência.

**Por que `rem` no ponto de quebra e não `px`.** Se o usuário aumentou a
fonte do navegador, o `rem` faz o layout trocar para a versão de coluna única
mais cedo — que é exatamente o que ele precisa, porque o texto maior ocupa
mais espaço. Com `px`, o layout largo é mantido e o texto se espreme.

**A armadilha do `var()`.** `@media (min-width: var(--bp-medio))` **não
funciona** — custom properties não são resolvidas na avaliação da media
query. É um erro que não dá aviso nenhum: a regra simplesmente nunca dispara,
e você fica procurando o problema no CSS de dentro. Por isso os tokens acima
não incluem pontos de quebra: eles pertencem à camada de build (Sass,
Tailwind, ou constantes do JS), e essa decisão ainda não existe.

### O que muda em cada largura

**Base (até 640px).** Coluna única. Recuo lateral `--esp-4`. Botão primário
em largura total. Título em `--fs-500`.

**≥ 640px.** O conteúdo ganha largura máxima e centraliza. Para o login,
`26rem` (416px) — um formulário que se estica até 900px de largura fica
ridículo e difícil de ler, porque o olho precisa varrer a tela para ligar o
rótulo ao campo. O botão primário deixa de ser largura total e passa a ter a
largura do conteúdo mais `--esp-5` de cada lado. Título em `--fs-600`.

**≥ 1024px.** Só a partir daqui vale pensar em duas colunas — e, mesmo assim,
apenas para telas de lista. O login continua idêntico ao de 640px: não existe
razão para um formulário de dois campos mudar em tela grande.

**A largura máxima de texto corrido é de 60 a 75 caracteres.** Linha longa
demais faz o olho errar a volta e reler a mesma linha. Em `--fs-200`, isso
dá aproximadamente `38rem`.

---

## Armadilhas desta parte

**Escrever `#` dentro de um componente.** É o equivalente visual de fixar
configuração no código em vez de ler do ambiente. Funciona hoje, e o tema
escuro descobre o problema depois.

**Usar a escala (`--roxo-600`) em vez do papel (`--cor-primaria`).** Parece
inofensivo e quebra o tema escuro em silêncio: a escala não muda entre temas,
os papéis é que mudam.

**`outline: none` sem substituto.** Remove a navegação por teclado da página
inteira. Se o anel de foco incomoda no clique de mouse, a resposta é
`:focus-visible`, não remover.

**Usar `--cor-texto-fraco` sobre `--cor-fundo`.** 4.26:1, reprovado, e
visualmente idêntico ao caso que passa. Só sobre superfície branca.

**Texto branco sobre `--roxo-400` ou mais claro.** 3.01:1. O roxo claro é
bonito e é o primeiro que a mão escolhe.

**Copiar as sombras do tema claro para o escuro.** Não existe "mais escuro"
que um fundo escuro; a elevação some. Use `--cor-superficie-alta`.

**`@media (min-width: var(--bp-medio))`.** Não funciona e não avisa.

**Marcar o campo de senha como inválido num erro de login.** Anula a proteção
contra enumeração de usuários que a mensagem genérica tentou dar.

**Fonte de campo menor que 16px.** O Safari do iPhone dá zoom sozinho e a
tela pula no meio da digitação.

**Quebrar o `autocomplete` do gerenciador de senhas.** Num sistema usado doze
vezes por ano, é quase garantir que a pessoa não vai conseguir entrar.

**`tabindex` positivo.** Um só desorganiza a ordem de foco da página inteira.

---

## A confirmar com o dono

Tudo abaixo é **gosto**, não técnica. Cada opção já foi verificada em
contraste, então qualquer uma passa em AA — a escolha é estética e é dele.

> ### Decidido em 23/09/2026
>
> Os três primeiros itens foram escolhidos, depois de vistos lado a lado no
> protótipo em [`prototipo/paleta.html`](../prototipo/paleta.html). Em todos,
> a recomendação foi confirmada:
>
> | Item | Escolha |
> | ---- | ------- |
> | Roxo primário | **`--roxo-600`** `#802DD1` |
> | Arredondamento | **Médio** — 10px em campo e botão, 16px em cartão |
> | Fundo do tema claro | **Lilás** `#F5EDFD` |
>
> As alternativas permanecem descritas abaixo de propósito: saber o que foi
> avaliado e recusado vale tanto quanto saber o que foi escolhido, e evita
> que a discussão recomece daqui a seis meses.
>
> Seguem em aberto os itens **4** (fonte de marca) e **5** (contador de
> observações) — nenhum dos dois bloqueia a implementação da tela de login.

### 1. O tom exato do roxo primário

A família é fixa; o ponto da escala não.

| Opção | Hex | Contraste com branco | Como parece |
| ----- | --- | -------------------- | ----------- |
| **Recomendada: `--roxo-600`** | `#802DD1` | 6.53:1 | Roxo vivo e saturado. Folga confortável de contraste. |
| Mais vibrante: `--roxo-500` | `#944DE5` | 4.72:1 | Mais alegre e mais lilás, mas quase no limite dos 4.5:1 — sofre com tela desbotada ou sol direto. |
| Mais sóbrio: `--roxo-700` | `#6E1FBD` | 8.10:1 | Roxo profundo, mais institucional. Contraste excelente; perde a leveza do lilás. |

**Recomendo `--roxo-600`.** Ele é claramente lilás — não um azul-arroxeado —
e a folga de 6.53:1 sobrevive a condições ruins de tela. O `--roxo-500` é
tentador, mas 4.72:1 é pouca margem para um botão que vai ser usado no
celular, na rua.

Se ele preferir o `--roxo-500`, a troca é de uma linha (`--cor-primaria`) e
não afeta mais nada — que é justamente a vantagem de ter papéis separados da
escala.

### 2. O quanto arredondar os cantos

| Opção | Botão / campo | Cartão | Como parece |
| ----- | ------------- | ------ | ----------- |
| **Recomendada: média** | 10px | 16px | Moderno e amigável, sem chamar atenção. |
| Mais reta | 6px | 8px | Mais técnico e denso, cara de ferramenta. |
| Mais arredondada | 24px (quase pílula) | 24px | Mais suave e informal; pode ficar infantil e come altura útil no celular. |

**Recomendo a média.** O Mii é uma ferramenta pessoal, não um app de banco
nem um brinquedo. E, no celular, um raio grande demais num botão de 48px de
altura consome espaço vertical que a etiqueta vai querer.

### 3. O fundo do tema claro

| Opção | Hex | Como parece |
| ----- | --- | ----------- |
| **Recomendada: lilás muito claro** | `#F5EDFD` (`--roxo-50`) | A marca aparece na tela inteira sem uma única área colorida. Cartões brancos flutuam por cima. |
| Branco puro | `#FFFFFF` | Mais limpo, mas cartões brancos somem no fundo e passam a precisar de borda em toda parte. |
| Cinza neutro | `#FAFAFD` (`--neutro-50`) | Neutro e seguro; joga fora a oportunidade mais barata de identidade visual. |

**Recomendo o lilás.** É o jeito mais econômico de a homenagem aparecer: a
cor favorita dela está no fundo de tudo, o tempo inteiro, sem precisar pintar
nada de roxo. Lembre da regra que isso impõe: `--cor-texto-fraco` só sobre
branco.

### 4. Uma fonte de marca, no futuro

Hoje usamos fonte do sistema, e a recomendação é manter. Se o dono quiser
personalidade tipográfica depois, a opção de menor risco é trocar **apenas os
títulos** por uma fonte baixada, mantendo o corpo na fonte do sistema: o peso
extra de rede fica pequeno, o corpo continua aparecendo de imediato, e o
ganho de identidade acontece onde ele é mais visível.

### 5. Um contador de observações no topo da lista

Quando a semana tiver várias duplas, um resumo tipo "2 de 4 duplas têm
observações" no topo pouparia rolagem. Não desenhei porque é **elemento de
interface novo**, e ampliar escopo por conta própria contraria o `CLAUDE.md`.
Fica registrado como sugestão para quando a tela "Montar a semana" entrar na
Fase 5.

---

## Lacunas

Coisas que esta spec **depende** e que ainda não foram decididas no projeto.
Estão registradas, não supostas.

**Como o React vai consumir os tokens.** Variáveis CSS puras, CSS Modules e
Tailwind são todas compatíveis com o bloco `:root` acima, e por isso ele foi
escrito assim. Mas a decisão muda um detalhe: se for **Tailwind**, os tokens
devem ser **mapeados** na configuração do tema (`colors: { primaria: 'var(--cor-primaria)' }`)
e nunca redeclarados como hex — redeclarar recria o problema dos literais
espalhados, agora em dois arquivos que podem divergir. Decisão da Fase 3.

**Onde os pontos de quebra vão morar.** Media query não aceita `var()`, então
`40rem` e `64rem` precisam de uma camada de build (Sass, Tailwind ou
constantes do JS). Sai junto da decisão acima.

**Troca manual de tema.** A spec cobre `prefers-color-scheme`, que segue a
configuração do sistema operacional. Um botão para o usuário forçar claro ou
escuro **não existe no escopo** e não foi desenhado. Se for pedido depois, os
papéis precisarão ser duplicados sob um seletor tipo `[data-tema="escuro"]`,
e o bloco `@media` passa a ser o padrão. É mudança pequena, mas não é de
graça.

**Recuperação de senha e criação de conta.** O `CLAUDE.md` descreve login
escrito à mão com hash, sessão e CSRF, mas não menciona nem "esqueci minha
senha" nem cadastro público. A tela de login foi desenhada sem esses links de
propósito. Se forem necessários, a hierarquia da tela muda e precisa ser
respecificada.

**O formato da resposta de erro da API.** A tela precisa distinguir pelo menos
três casos — credencial inválida, limite de tentativas (item 9 do roteiro) e
falha de rede/servidor — para falar diferente em cada um. Como a API vai
sinalizar isso (código HTTP, campo no corpo) é decisão do backend, na Fase 3.

**Ícones.** A spec descreve as **formas** (triângulo, círculo, lápis, olho,
spinner) e o comportamento de acessibilidade de cada uma, mas não escolhe
biblioteca nem tamanho em pixels. Como qualquer dependência nova no projeto,
isso é decisão do dono — e a restrição "só ferramenta gratuita" do
`CLAUDE.md` vale aqui também.

**Nenhum dado real.** Os nomes usados nos exemplos são "Irmã Alfa" e
"Irmã Beta", inventados. Quando o front for implementado, os dados de exemplo
e de teste seguem a mesma regra do `CLAUDE.md`: nomes fictícios, sempre.

---

## Em resumo

- Cor literal dentro de componente é o mesmo erro que configuração dentro do
  código: a escala é a matéria-prima, os papéis são a interface pública, e só
  os papéis aparecem nos componentes.
- O uso mensal proíbe curva de aprendizado. Rótulo visível vence ícone,
  texto visível vence tooltip, redundância vence elegância.
- Contraste é número com limiar, não gosto: **todos os pares de texto e todos
  os anéis de foco deste documento foram calculados e passam em WCAG AA**,
  com dois casos explicitamente marcados como reprovados e proibidos.
- 44px de alvo de toque, mesmo que o AA exija só 24px — porque o piso legal e
  o tamanho que o polegar acerta na primeira tentativa não são a mesma coisa.
- Foco é `:focus-visible` com `outline` e afastamento; `outline: none` sem
  substituto é a falha de acessibilidade mais comum, e ela é autoinfligida.
- Erro nunca é só cor: cor, espessura, texto e `aria-invalid`, sempre juntos.
- No login, "E-mail ou senha incorretos" só protege se **nenhum campo** for
  marcado como inválido — senão a interface entrega pelo visual o que a
  mensagem escondeu.
- A etiqueta de regra afrouxada é conteúdo permanente ao lado da dupla, com
  cor, forma de ícone e texto completo — três canais independentes, porque
  um só não basta.
- Desabilitar é quase sempre a resposta errada num sistema que propõe e
  sinaliza em vez de bloquear.

---

Anterior: [Parte 2 — O banco em container](02-o-banco-em-container.md)
