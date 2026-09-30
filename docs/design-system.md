# Design system — a fundação visual do Mii

> O que esta parte entrega: a paleta roxa em tema claro e escuro, tipografia,
> espaçamento, raios, sombras, os cinco estados de componente, a tela de login
> e a etiqueta de regra afrouxada — tudo como **tokens e especificação**, com
> cada razão de contraste calculada e declarada. Nenhuma linha de React foi
> escrita ainda, e isso é de propósito.
>
> **Acrescentado em 29/09/2026:** a navegação entre seções, as telas do
> piloto (Início, Irmãs, Registrar semana) e a linguagem de movimento. O
> protótipo navegável está em
> [`prototipo/navegacao.html`](../prototipo/navegacao.html).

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

  /* ---------- Movimento ----------
     Explicados na seção "Movimento". Os valores de origem vêm do IBM
     Carbon e do Material Design 3, citados lá. */
  --duracao-micro: 100ms;   /* cor de botão, pressão, marcar caixa      */
  --duracao-curta: 150ms;   /* fade pequeno, item de lista, bloco novo  */
  --duracao-media: 250ms;   /* troca de tela, indicador do menu, aviso  */
  --duracao-longa: 400ms;   /* destaque de "salvo" se desfazendo        */
  --escalonamento: 20ms;    /* atraso entre um item de lista e o outro  */

  --curva-padrao:  cubic-bezier(0.2, 0, 0.38, 0.9);  /* muda de estado  */
  --curva-entrada: cubic-bezier(0, 0, 0.38, 0.9);    /* aparece         */
  --curva-saida:   cubic-bezier(0.2, 0, 1, 0.9);     /* some            */

  --deslocamento-entrada: 0.5rem;   /* 8px — tela e aviso que entram   */
  --deslocamento-item:    0.25rem;  /* 4px — item de lista que entra   */
  --escala-pressao:       0.98;     /* botão sob o dedo                */
  --escala-indicador:     0.6;      /* indicador do menu, ao nascer    */

  /* Os dois tokens antigos continuam existindo, agora derivados. */
  --transicao-rapida: var(--duracao-micro) var(--curva-padrao);
  --transicao-padrao: var(--duracao-media) var(--curva-padrao);
}

/* Movimento reduzido: o que se move deixa de se mover; o que esmaece
   continua, curto. Substitui a regra de 0.01ms — ver "Movimento". */
@media (prefers-reduced-motion: reduce) {
  :root {
    --deslocamento-entrada: 0rem;
    --deslocamento-item:    0rem;
    --escala-pressao:       1;
    --escala-indicador:     1;
    --duracao-media:        var(--duracao-curta);
    --duracao-longa:        var(--duracao-curta);
    --escalonamento:        0ms;
  }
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

> **Atualizado em 29/09/2026.** Esta regra foi a primeira versão, escrita
> quando o Mii não tinha animação nenhuma. Ela desliga *tudo*, inclusive os
> esmaecimentos curtos que ajudam a pessoa a perceber que a tela mudou — e
> esmaecer não é movimento, segundo o próprio WCAG. A seção
> [Movimento](#movimento) substitui essa regra por uma versão baseada em
> tokens, e explica a troca.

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

## Navegação e estrutura

### O problema: uma tela que faz tudo

A primeira versão logada do Mii é um cabeçalho com "Sair" e um parágrafo.
Quando o piloto chegar, a tentação é empilhar tudo ali: a lista de irmãs,
o formulário de cadastro, o formulário da semana, um embaixo do outro. O
dono olhou para essa direção e disse que não gostou — "tudo concentrado".

Ele tem razão, e o motivo não é estética. Uma tela que faz tudo obriga a
pessoa a **procurar** o que veio fazer, e procurar é justamente o que o
usuário mensal faz mal: ele não lembra onde as coisas estavam. Uma tela por
tarefa inverte a situação. Ele chega, lê três palavras no menu, e o menu
responde "o que dá para fazer aqui?" antes que a pergunta seja feita.

### A decisão: três seções

| Seção | O que é | Endereço |
| ----- | ------- | -------- |
| **Início** | O painel. Conteúdo a definir; no piloto, um ponto de partida. | `/` |
| **Irmãs** | A lista, o cadastro, a página de cada uma. | `/irmas` |
| **Registrar semana** | Data e as partes daquela reunião. | `/semana` |

Três é um bom número por uma razão prática: três destinos cabem numa barra
de celular com rótulo por extenso, e cada um fica com um terço da largura
da tela para o polegar acertar. Com cinco já fica apertado; com sete é
impossível sem esconder rótulo — e esconder rótulo é proibido aqui.

### No celular: barra inferior, e não gaveta

Havia duas opções para o celular. A **gaveta** é o menu que mora escondido
atrás de um botão de três tracinhos (☰) no topo e desliza da lateral quando
tocado. A **barra inferior** é uma faixa fixa no pé da tela com os destinos
sempre visíveis.

**Escolhi a barra inferior**, e a decisão sai direto das três restrições do
começo deste documento:

- **Uso mensal.** A gaveta esconde a navegação atrás de um ícone. Quem abre
  o sistema uma vez por mês precisa lembrar que ☰ significa "menu" e que o
  que ele procura está lá dentro. A barra mostra os três destinos, com
  nome, o tempo inteiro. Isso é o mesmo princípio que já proibiu tooltip e
  menu de três pontinhos: informação escondida atrás de uma interação é
  informação que o usuário mensal não encontra.
- **Polegar.** A gaveta abre por um botão no canto superior — a região da
  tela que exige reposicionar o celular na mão. A barra fica no terço
  inferior, que é onde o polegar já está.
- **Poucos destinos.** A gaveta existe para quando há muitos destinos e eles
  não cabem numa barra. Com três, ela resolve um problema que o Mii não tem,
  e cobra o custo (esconder) sem entregar o benefício (caber mais).

O que a barra custa: uns 64px de altura permanente no pé da tela. É um preço
real num celular pequeno, e é o motivo de o **cabeçalho do topo não ser
fixo** — ele rola junto com o conteúdo, e só a barra inferior fica. Assim a
tela nunca perde espaço em cima *e* embaixo ao mesmo tempo.

**Consequência de ter escolhido a gaveta:** o dono abriria o Mii, veria uma
tela com um título e um ícone ☰, e teria que tocar nele para descobrir que
existe uma seção "Registrar semana". Toda visita começaria com essa
redescoberta.

### Em tela larga: menu lateral, a partir de 64rem

O ponto de quebra é **`64rem` (1024px)**, o mesmo que já existia na seção de
mobile primeiro. Não criei um terceiro: cada ponto de quebra é um layout a
mais para testar.

Entre 640px e 1024px (tablet em pé, celular deitado) a barra inferior
continua. Ela funciona bem nessas larguras, e trocar para menu lateral em
640px deixaria um celular deitado com um quarto da largura ocupado por um
menu de três itens. A partir de 1024px, a tela sobra para os lados, a barra
inferior pareceria um enfeite perdido no rodapé de um monitor, e o menu vai
para a esquerda.

**É o mesmo menu, não dois.** No HTML existe um único `<nav>`; o CSS decide
se ele é barra ou coluna. Isso importa porque dois menus (um escondido em
cada largura) são dois lugares para esquecer de atualizar o item ativo.

### Anatomia

No celular (abaixo de 1024px):

```
┌─────────────────────────────┐
│ Mii                  [Sair] │  cabeçalho — rola com a página, não é fixo
│                             │
│ Irmãs                       │  h1
│ ...conteúdo...              │
│                             │
├─────────────────────────────┤  borda --cor-borda + --sombra-2
│   ╭───╮                     │
│   │ ⌂ │     👥       🗓+     │  ícone 24px; indicador 64×32 atrás do ativo
│   ╰───╯                     │
│  Início    Irmãs  Registrar │  rótulo --fs-100, pode quebrar em 2 linhas
│                    semana   │
└─────────────────────────────┘  + env(safe-area-inset-bottom)
```

- Três colunas iguais. Cada item ocupa a coluna inteira e tem no mínimo 64px
  de altura — bem acima dos 44px de `--toque-min`.
- Fundo `--cor-superficie`, borda superior `--cor-borda`, `--sombra-2`.
- **O rótulo nunca é truncado.** "Registrar semana" pode quebrar em duas
  linhas numa tela de 320px; a barra cresce. É a mesma regra da etiqueta.
  O piso de fonte continua `--fs-100` (14px) — não desci para 12px, como
  muitos apps fazem, porque o rótulo é o que torna o ícone compreensível.
- Rodapé com `padding-bottom: env(safe-area-inset-bottom)`, para o iPhone
  sem botão não colocar a barra embaixo do traço de gesto. Isso só funciona
  com `viewport-fit=cover` na meta `viewport` — sem ele, o `env()` vale
  zero e ninguém avisa.
- O conteúdo principal ganha espaço embaixo igual à altura da barra, senão o
  último item da lista fica escondido atrás dela.

Em tela larga (1024px ou mais):

```
┌──────────────┬──────────────────────────────┐
│ Mii   [Sair] │                              │
│              │  Irmãs                       │
│ ┃⌂ Início    │  ...conteúdo, máx. 48rem...  │
│ ┃👥 Irmãs  ◀ │                              │
│  🗓 Registrar │                              │
│     semana   │                              │
└──────────────┴──────────────────────────────┘
  15rem, fixo
```

- Coluna de `15rem`, fundo `--cor-superficie`, fixa enquanto o conteúdo rola.
- Itens em linha (ícone à esquerda do rótulo), altura `--altura-controle`,
  rótulo em `--fs-200`.

### O item ativo, e por que não basta pintar

O item da seção atual tem **quatro sinais ao mesmo tempo**:

1. o **ícone troca de contorno para preenchido** — a forma muda;
2. o rótulo passa de `--peso-medio` para `--peso-forte`;
3. a cor passa de `--cor-texto-suave` para `--cor-primaria-texto`, com um
   indicador em `--cor-primaria-suave` atrás do ícone (no menu lateral, atrás
   do item inteiro, com uma barra de 3px em `--cor-primaria` na borda
   esquerda);
4. `aria-current="page"` no link, para o leitor de tela dizer "página atual".

Por que quatro. O indicador lilás sobre a barra branca tem **1.22:1** — no
teste da escala de cinza, ele desaparece. Se ele fosse o único sinal, quem não
distingue bem a cor, ou está no sol, não saberia onde está. O ícone
preenchido sobrevive à escala de cinza, o peso sobrevive à ausência de cor, e
o `aria-current` sobrevive à ausência de tela. É o SC 1.4.1 de novo.

As subtelas pertencem à seção de onde vieram: a página de uma irmã, o
cadastro e a edição mantêm **Irmãs** ativo no menu.

### Cada tela tem um endereço

| Tela | Endereço |
| ---- | -------- |
| Início | `/` |
| Lista de irmãs | `/irmas` |
| Cadastrar irmã | `/irmas/nova` |
| Página da irmã | `/irmas/<id>` |
| Editar irmã | `/irmas/<id>/editar` |
| Registrar semana | `/semana` |

Parece detalhe de implementação, e é de interface. Sem endereço próprio, o
botão **voltar** do Android — que é o gesto mais natural que existe no
celular — sai do Mii inteiro em vez de voltar da página da irmã para a
lista. E recarregar a página jogaria a pessoa de volta no Início. Qual
biblioteca (ou código à mão) vai cuidar disso ainda não foi decidido; está
em "Lacunas".

### Ordem de foco e o atalho para o conteúdo

A regra deste documento é "a ordem do DOM é a ordem visual". A barra
inferior é a exceção consciente, e vale explicar em vez de esconder.

No HTML, a ordem é: cabeçalho, `<nav>`, `<main>`. No celular, o `<nav>`
aparece visualmente no pé da tela, depois do conteúdo. Por que não inverter o
DOM? Porque o mesmo HTML serve ao menu lateral, onde a navegação vem antes
visualmente — e porque "navegação antes do conteúdo" é a convenção que quem
usa leitor de tela espera encontrar. A barra fixa funciona como uma barra de
ferramentas: ela está fora do fluxo de leitura, sempre no mesmo lugar.

A compensação é o **atalho "Pular para o conteúdo"**: o primeiro elemento
focável da página, invisível até receber foco pelo teclado, que leva direto
ao `<main>`. Quem navega por teclado não precisa passar pelos três itens do
menu a cada tela.

### O foco ao trocar de tela

Numa aplicação React, trocar de tela não recarrega a página. O navegador
não sabe que algo mudou, e o leitor de tela fica parado no link que acabou de
ser tocado — a pessoa não ouve nada e acha que o toque falhou.

Por isso, a cada troca de tela:

- o foco vai para o **`<h1>` da tela nova** (com `tabindex="-1"`, para ser
  focável por código sem entrar na ordem de tabulação);
- o **título da aba** muda: "Irmãs · Mii", "Registrar semana · Mii". É o
  que aparece na lista de abas e no histórico, e é o que o leitor de tela lê
  primeiro.

Na primeira carga da página, o foco não é movido — o navegador já anuncia a
página inteira.

### Para onde a navegação cresce

O dono declarou que vai querer cadastrar **irmãos**, para outros tipos de
designação. Hoje o item continua "Irmãs", porque é o que existe. A estrutura
não impede o amanhã porque as seções são nomeadas por **coisa** (as pessoas)
e por **ação** (registrar), e não por "dupla de quarta": quando os irmãos
chegarem, a seção vira **"Pessoas"** (ou "Irmãos e irmãs"), a lista ganha um
agrupamento pelo tipo de designação que cada pessoa pode fazer, e "Registrar
semana" ganha um primeiro campo dizendo qual reunião ou qual tipo de
designação está sendo registrado. A página da pessoa já é feita de seções
empilhadas, então um tipo novo de designação é uma seção a mais, não uma
página nova. A barra inferior comporta até cinco destinos com rótulo em 360px,
então sobram dois lugares antes de qualquer redesenho; e, quando existir o
papel "apenas consulta" previsto no `CLAUDE.md`, o menu simplesmente não
mostra "Registrar semana" para quem não pode registrar. Renomear
`/irmas` para `/pessoas` no futuro custa um redirecionamento — barato
agora e depois, e por isso não vale antecipar.

---

## As telas do piloto

As telas seguem os requisitos em
[`requisitos-do-piloto.md`](requisitos-do-piloto.md). Onde precisei decidir
algo que os requisitos não dizem, a decisão está repetida em "A confirmar
com o dono", item 6 — confirmada pelo dono em 29/09/2026. Os nomes são todos inventados — "Irmã Alfa", "Irmã
Beta" — pela regra de dados pessoais do `CLAUDE.md`.

### Início

O conteúdo do painel ainda não foi decidido, e não inventei métricas para
enchê-lo. O que ele precisa ter no piloto é um **estado vazio digno**, e o
padrão do Mii para estado vazio já existe neste documento: o que está
acontecendo, o que fazer, e o botão.

```
┌─────────────────────────────┐
│ Olá, <nome da conta>.       │  h1, --fs-500
│                             │
│ ┌─────────────────────────┐ │  cartão
│ │ Por onde começar        │ │  --fs-300, --peso-forte
│ │ Registre as partes de   │ │  --cor-texto-suave
│ │ uma reunião, ou veja as │ │
│ │ irmãs cadastradas.      │ │
│ │ [  Registrar semana   ] │ │  primário
│ │ [      Ver irmãs      ] │ │  secundário
│ └─────────────────────────┘ │
└─────────────────────────────┘
```

**Variação sem nenhuma irmã cadastrada:** "Comece cadastrando as irmãs." /
"Depois disso, você já pode registrar a primeira semana." / botão primário
**Cadastrar irmã**, sem botão secundário. Oferecer "Registrar semana" para
quem não tem ninguém para escolher seria mandar a pessoa para uma tela que
não serve.

**Por que repetir no painel os destinos que já estão no menu.** Porque o
estado vazio é a tela de instrução mais importante do sistema, e ele fala em
frases, coisa que um menu não faz. O menu diz "existe Registrar semana"; o
painel diz "é por aqui que se começa". Quando o conteúdo real do painel for
definido, este cartão sai.

### Irmãs: a lista

```
┌─────────────────────────────┐
│ Irmãs                       │  h1
│ 12 ativas                   │  --fs-100, --cor-texto-suave
│ [    Cadastrar irmã       ] │  primário, largura total
│                             │
│ ┌─────────────────────────┐ │
│ │ Irmã Alfa             › │ │  --fs-300, --peso-forte
│ │ Principal e ajudante    │ │  --fs-100, --cor-texto-suave
│ ├─────────────────────────┤ │
│ │ Irmã Beta             › │ │
│ │ Só ajudante             │ │
│ ├─────────────────────────┤ │
│ │ ...                     │ │
│ └─────────────────────────┘ │
│                             │
│ ▸ Mostrar desativadas (1)   │  <details>, fechado
└─────────────────────────────┘
```

**O botão de cadastro fica no topo**, por preferência explícita do dono — e
aqui vale registrar a tensão com a regra do polegar, em vez de fingir que ela
não existe. A regra diz "ação primária embaixo". Mas ela foi escrita para
formulários, onde a ação vem *depois* do preenchimento. Numa lista, a ação de
acrescentar vem *antes* de percorrer, e colocá-la no fim de uma lista de 30
nomes a esconderia atrás de uma rolagem longa. A alternativa comum — um botão
redondo flutuante com "+" no canto inferior — foi recusada por dois motivos:
é um ícone sem rótulo (proibido pelo uso mensal) e ficaria colado na barra
inferior, disputando o polegar com a navegação.

**A ordem é alfabética**, comparando como o português compara
(`Intl.Collator('pt-BR')`), para que "Érica" fique junto de "Elisa" e não
depois do "Z". Ordem por data de cadastro não significa nada para quem
procura um nome.

**Cada linha inteira é o alvo**, com no mínimo 64px de altura. A seta `›`
em `--cor-texto-suave` diz "isto abre algo". A lista é um único cartão com
divisórias decorativas — trinta cartões com borda seriam trinta molduras
competindo com os nomes. A nota 3 da seção de contraste exige 3:1 no limite
de um cartão clicável; aqui o limite de cada linha não é o que a identifica
como clicável (o texto e a seta são), e a linha pressionada ganha fundo
`--cor-primaria-suave`, que deixa claro o que foi tocado.

#### A irmã "só ajudante" na lista

Os requisitos dizem que quem é só ajudante **não tem página própria**. Mas
os requisitos também dizem que todos os campos são editáveis, e o dono pediu
que editar parta da página. Então, para essas irmãs, **tocar na linha abre
direto a tela de edição**, que faz o papel de página. A segunda linha
avisa antes do toque — "Só ajudante" em vez de "Principal e ajudante" — e o
nome acessível do link também: "Irmã Beta, só ajudante, editar cadastro"
contra "Irmã Alfa, abrir página".

A alternativa seria uma linha que não abre nada, e ela é pior: a pessoa toca,
nada acontece, e não há como corrigir o cadastro dela. **Decisão minha, a
confirmar.**

#### As desativadas

Desativar tira da escala e nunca apaga. As desativadas ficam fora da lista
principal — ela é a lista de quem está na escala — mas continuam acessíveis
em **"Mostrar desativadas (N)"**, um `<details>` nativo no fim da lista, com
o rótulo dizendo quantas são. Cada linha ali leva a etiqueta neutra
**Desativada** (texto `--cor-texto-suave`, borda `--cor-borda-campo`,
`--raio-1`), e abre a página ou a edição, como as outras. É de lá que se
reativa.

`<details>` e não um botão feito à mão porque ele já vem com teclado,
estado aberto/fechado anunciado pelo leitor de tela, e zero JavaScript.

#### Estados

- **Carregando:** seis linhas-esqueleto no formato das linhas reais.
- **Vazio:** "Nenhuma irmã cadastrada ainda." / "Cadastre a primeira para
  começar a registrar semanas." / o botão **Cadastrar irmã**, que já está no
  topo — o estado vazio não duplica o botão, aponta para ele pela frase.
- **Erro ao carregar:** o bloco de erro do login (fundo `--cor-erro-fundo`,
  borda, ícone de círculo) com "Não foi possível carregar as irmãs. Verifique
  a internet." e um botão secundário **Tentar de novo**. O foco vai para o
  bloco.

### Cadastrar irmã

```
┌─────────────────────────────┐
│ ‹ Irmãs                     │  link de volta, 44px de alvo
│ Cadastrar irmã              │  h1
│                             │
│ Nome                        │
│ [                         ] │
│                             │
│ [ ] Só ajudante             │  linha de 48px, caixa de 24px
│     Pode ajudar em qualquer │  apoio, --cor-texto-suave
│     parte e não tem página  │
│     própria.                │
│                             │
│ Partes que pode fazer       │  <fieldset> + <legend>
│ como principal              │
│ [ ] Iniciando conversas     │
│ [ ] Cultivando o interesse  │
│ [ ] Explicando suas crenças │
│ [ ] Fazendo discípulos      │
│                             │
│ [      Salvar irmã        ] │  primário
│ [        Cancelar         ] │  secundário
└─────────────────────────────┘
```

**"Só ajudante" vem antes das partes**, porque é ele que decide se as partes
fazem sentido. Quando marcado, o grupo de partes **sai da tela** e no lugar
fica a frase de apoio explicando por quê. Por que sair e não ficar
desabilitado: controle desabilitado sem motivo aparente é o que este
documento mais combate, e um grupo de quatro caixas apagadas parece defeito.
Esconder com a explicação ao lado é mais honesto — as partes não se aplicam,
e o texto diz isso. As marcações anteriores são preservadas em memória: se a
pessoa desmarcar "Só ajudante", as caixas voltam como estavam.

**Validação ao enviar**, como no login: "Informe o nome." e, se não for só
ajudante e nenhuma parte estiver marcada, "Marque pelo menos uma parte, ou
marque Só ajudante." — a mensagem oferece as duas saídas. O erro do grupo vai
no `<fieldset>`, com `aria-describedby` apontando para a mensagem. Nenhuma
caixa vem marcada de início; o cadastro é deliberado.

**Depois de salvar:** volta para a lista, com o aviso de sucesso no topo
("Irmã Gama cadastrada.") e a linha nova destacada por um instante (ver
Movimento). Voltar para a lista, e não para a página da irmã nova, porque o
caso mais comum de cadastrar é cadastrar várias em sequência. **A
confirmar.**

### Página da irmã

Só para quem pode ser principal.

```
┌─────────────────────────────┐
│ ‹ Irmãs                     │
│ Irmã Alfa                   │  h1
│ Principal e ajudante        │  --cor-texto-suave
│ [         Editar          ] │  secundário
│                             │
│ Última parte                │  h2, --fs-400
│ quarta-feira, 23/09/2026 —  │
│ como principal              │
│                             │
│ Partes como principal       │  h2
│ Iniciando conversas       3 │  número à direita, tabular-nums
│ Cultivando o interesse    2 │
│ Explicando suas crenças   1 │
│ Fazendo discípulos        0 │
│   Não faz esta parte        │  etiqueta neutra
│                             │
│ Ajudantes                   │  h2
│ Ainda não foi ajudante      │  h3, com a contagem
│ dela (8)                    │
│   Irmã Delta    — Ainda não │
│   ...                       │
│ Já foi ajudante dela (3)    │  h3
│   Irmã Beta     ✓ Já fez    │
│   ...                       │
└─────────────────────────────┘
```

**Três decisões sobre o que os requisitos pedem:**

**As partes e a contagem viraram uma lista só.** Os requisitos pedem "as
partes que ela pode fazer" e "a contagem por tipo como principal". Mostradas
separadas, o nome "Fazendo discípulos" apareceria duas vezes. Juntas, cada
parte aparece uma vez, com o número de vezes e, se ela não faz aquela parte,
a etiqueta neutra "Não faz esta parte". O zero aparece sempre: uma parte
omitida faria a pessoa se perguntar se o sistema esqueceu.

**"Última parte" vazia é esperada, e a tela diz isso.** Os pares importados
do Notion não têm data. Até a primeira semana registrada, o campo mostra:
"Nenhuma parte com data ainda. Ela aparece aqui quando você registrar uma
semana." Um traço solitário (—) pareceria erro de carregamento.

**A lista de ajudantes está dividida em dois grupos**, "Ainda não" primeiro,
cada grupo em ordem alfabética com a contagem no título. No Notion é uma
lista única com caixinhas; aqui, a pergunta que a lista responde é "com quem
ela ainda pode fazer?", e com 30 nomes a resposta ficaria espalhada entre
caixas marcadas. Cada linha também diz em palavras "✓ Já fez" (ícone em
`--cor-sucesso`) ou "Ainda não" (em `--cor-texto-suave`), para não depender
do grupo nem da cor. **Confirmado pelo dono** — a alternativa recusada era
a lista única, idêntica ao Notion.

**As marcas são somente leitura**, e desenhadas para parecer isso: são texto
com ícone, não caixas de seleção. Os requisitos dizem que a marca acende
sozinha ao registrar a semana, mas não dizem se o dono pode marcar ou
desmarcar à mão. Uma caixa de seleção convidaria ao toque; um "✓ Já fez"
não. Registrei em "Lacunas".

Irmãs desativadas aparecem no grupo "Já foi ajudante" (o histórico é um
fato) com a etiqueta **Desativada**, e não aparecem em "Ainda não" (ela não
está na escala). Irmãs só ajudante aparecem normalmente — elas são
ajudantes.

### Editar e desativar

A mesma tela do cadastro, preenchida, com título "Editar Irmã Alfa" e botão
**Salvar alterações**. Depois de salvar, volta para a página (ou para a
lista, se for só ajudante), com o aviso "Alterações salvas."

No fim da tela, separado por `--esp-7` e uma divisória, fica o bloco de
desativar:

```
│ Desativar                   │  h2
│ Ela sai da escala. O        │  --cor-texto-suave
│ histórico continua guardado │
│ e dá para reativar depois.  │
│ [   Desativar Irmã Alfa   ] │  secundário
```

**Sem diálogo de confirmação**, e a razão é específica: desativar é
**reversível**. Confirmação serve para o que não tem volta; pedir "tem
certeza?" para uma ação que se desfaz com um toque ensina a pessoa a clicar
em "sim" sem ler — e aí, no dia em que existir algo irreversível, a
confirmação não protege mais nada. Depois de desativar, a tela volta para a
lista com o aviso "Irmã Alfa desativada. Ela saiu da escala; o histórico
continua guardado." Numa irmã desativada, o bloco vira **Reativar**, botão
primário.

O botão diz o nome ("Desativar Irmã Alfa") e não só "Desativar": no fim de
uma tela longa, o título já saiu do alto, e o botão precisa dizer sozinho
sobre quem ele age.

### Registrar semana

```
┌─────────────────────────────┐
│ Registrar semana            │  h1
│ Copie do Hourglass as       │  apoio
│ partes desta reunião.       │
│                             │
│ Data da reunião             │
│ [ dd/mm/aaaa            ]   │  type="date"
│                             │
│ ┌─────────────────────────┐ │  cartão por parte
│ │ Parte 1                 │ │  h2, --fs-300
│ │ Qual parte              │ │
│ │ [ Escolha a parte    ▾] │ │  <select>
│ │ Principal               │ │
│ │ [ Escolha a principal▾] │ │
│ │ Ajudante                │ │
│ │ [ Escolha a ajudante ▾] │ │
│ │ Remover esta parte      │ │  botão de texto, só se houver 2+
│ └─────────────────────────┘ │
│                             │
│ [   + Acrescentar parte   ] │  secundário
│                             │
│ [     Salvar semana       ] │  primário, depois de --esp-7
└─────────────────────────────┘
```

**Seleção nativa (`<select>`), e não uma caixa de busca feita à mão.** No
celular, o `<select>` abre o seletor do próprio sistema — a roda do iPhone,
a lista do Android —, que a pessoa já sabe usar, é acessível de fábrica e
não custa dependência. Com 30 nomes em ordem alfabética, ele é suficiente.
Se a lista crescer muito com os irmãos, reavaliar.

**A ordem dos campos é tipo, principal, ajudante**, porque o tipo restringe a
principal: os requisitos dizem que a lista de partes da irmã "restringe de
verdade" e que "só ajudante" é regra dura. Mas essas regras valem para a
**sugestão automática** — os requisitos dizem que a irmã "nunca é
*sugerida*" —, e no piloto quem escolhe é o dono. Por isso a seleção de
principal **mostra todas as ativas, em dois grupos** (`<optgroup>`):

- **Pelo cadastro:** quem pode ser principal naquela parte.
- **Fora do cadastro:** quem é só ajudante ou não tem a parte marcada, com o
  motivo no próprio nome da opção — "Irmã Beta — só ajudante", "Irmã Teta —
  não faz esta parte".

Sem parte escolhida, o segundo grupo tem só as "só ajudante". A de ajudante
mostra todas as ativas, sem grupos. Escolher alguém fora do cadastro é
aceito e salvo sem pergunta; o nome escolhido continua mostrando o motivo no
campo fechado, e isso basta como sinal.

**Por que não filtrar.** A primeira versão desta spec escondia quem estava
fora do cadastro, e o dono preferiu ver todas (29/09/2026). A razão é o
princípio do `CLAUDE.md`: **o sistema propõe e sinaliza, nunca bloqueia**.
Esconder uma opção é bloquear sem dizer que bloqueou — no dia em que o
cadastro estiver desatualizado, ou houver uma exceção de verdade, a pessoa
não conseguiria registrar o que aconteceu e acharia que o sistema está
quebrado. O grupo separado mantém a lista principal limpa e deixa a exceção
a um toque.

**As desativadas continuam fora das duas seleções.** Desativar é o gesto do
próprio dono para dizer "fora da escala", e mostrá-las seria desfazer o que
ele pediu. Se for preciso registrar uma desativada, reativá-la é o caminho.

**"Ninguém faz duas partes na mesma reunião" não some com nomes da lista** —
o nome continua lá, com o sufixo "— já na Parte 1". Sumir com opções faz a
pessoa achar que o cadastro está errado; o sufixo explica. Se ela escolher
mesmo assim, o erro aparece ao salvar, no campo repetido: "Irmã Beta já está
na Parte 1. Ninguém faz duas partes na mesma reunião." Aqui não há o que
afrouxar: os requisitos dizem "sem exceção".

**O que o piloto não avisa: par repetido.** Escolher uma dupla cuja direção
já aconteceu seria o caso da etiqueta "Este par já aconteceu antes". Os
requisitos põem as etiquetas para depois do piloto, e respeitei isso. Fica
como observação: o aviso seria barato de mostrar aqui, porque o dado existe.

**Validação ao salvar**, com o foco indo para o primeiro campo com problema:
"Informe a data da reunião.", "Escolha qual é a parte.", "Escolha quem foi a
principal.", "Escolha quem foi a ajudante.", "A ajudante precisa ser outra
pessoa." e o da duplicidade acima.

**Acrescentar e remover:** a parte nova entra no fim, e o foco vai para o
campo "Qual parte" dela. Remover leva o foco para a parte seguinte (ou para
"Acrescentar parte", se era a última). Não há confirmação para remover: nada
foi salvo ainda.

**A data começa vazia.** Preenchê-la com "a próxima quarta" pouparia um
toque, mas o `CLAUDE.md` diz para não fixar "quarta" como verdade, e o dono
também registra semanas passadas. **Confirmado pelo dono.**

**Depois de salvar:** a tela fica onde está, o formulário volta ao estado
inicial (data vazia, uma parte em branco), e o aviso de sucesso aparece no
topo, com o foco: "Semana de 23/09/2026 registrada, com 3 partes. As páginas
das irmãs já foram atualizadas." A segunda frase existe porque o salvamento
tem três efeitos invisíveis (marca, contagem, última parte), e dizer que eles
aconteceram poupa a pessoa de ir conferir.

**Estado vazio:** com menos de duas irmãs ativas, o formulário não aparece.
No lugar: "Para registrar uma semana, cadastre as irmãs primeiro." e o botão
**Cadastrar irmã**.

### O aviso de sucesso

Um padrão para as quatro telas acima:

- cartão `--cor-superficie`, borda `--cor-borda`, **borda esquerda de 4px em
  `--cor-sucesso`**, ícone de visto em `--cor-sucesso` com
  `aria-hidden="true"`, texto em `--cor-texto`;
- `role="status"` (educado: anuncia sem interromper) e `tabindex="-1"`, com
  o foco movido para ele;
- **fica** até a pessoa sair da tela. Não some sozinho em cinco segundos.

Por que não um *toast* que some. Pelo mesmo motivo que a etiqueta não é
toast: o usuário mensal pode ter desviado o olho para o Hourglass exatamente
nos cinco segundos em que o aviso existiu. Um aviso que espera é um aviso que
é lido.

---

## Movimento

### O problema: animação sem gramática

Hoje o Mii tem dois tokens de movimento — `--transicao-rapida` e
`--transicao-padrao` — e nenhuma regra sobre quando usá-los. O dono pediu
fluidez, e essa é a hora mais perigosa para o movimento: sem gramática, cada
tela anima do seu jeito, com duração e curva escolhidas no gosto do dia, e o
resultado é uma interface que se mexe muito e não diz nada.

A pergunta certa não é "o que anima bonito?", e sim:

> "Que informação este movimento dá que a tela parada não daria?"

Movimento bom responde uma de três perguntas: **"o toque pegou?"** (o botão
afunda), **"o que mudou?"** (a tela nova entra, o item novo acende) e **"de
onde veio isto?"** (o aviso desce do topo). Se ele não responde nenhuma, é
enfeite — e enfeite repetido a cada toque vira espera.

### As referências, e de onde vem cada número

O dono perguntou se valia consultar referências. Vale, e a escolha foi
**guias de sistema de design**, não sites de produto: um site mostra o
resultado, um guia explica o porquê do número. Consultados em 29/09/2026:

| Fonte | O que forneceu | Como foi obtido |
| ----- | -------------- | --------------- |
| **IBM Carbon — Motion** | As curvas (produtiva), as durações por tipo de elemento, o escalonamento de 20ms e o teto de 500ms | O texto da página, lido do repositório público do site (`carbon-website`, `overview.mdx` e `choreography.mdx`) — a página renderizada não carregou pela ferramenta |
| **Material Design 3 — Easing and duration** | Os tokens de duração e curva, para conferir as do Carbon | Os valores, lidos do arquivo de tokens do `material-web` (`_md-sys-motion.scss`). **A página do guia não carregou** (é montada por JavaScript), então o texto explicativo do M3 não foi lido e não é citado aqui |
| **Apple HIG — Motion** | Os princípios: brevidade, motivo, movimento opcional | O conteúdo da página, pelo endereço de dados da documentação — a página renderizada não carregou |
| **W3C — Understanding SC 2.3.3** | O que conta como "movimento" para acessibilidade | Página do W3C, lida diretamente |

O que cada uma diz, nas palavras delas:

- Carbon separa movimento **produtivo** — que "creates a sense of efficiency
  and responsiveness, while remaining subtle and out of the way" — do
  **expressivo**, reservado a "significant moments". E: "the larger the
  change in distance or size of the element, the longer the animation
  takes." Para celular: "Consider simplified or reduced motion designs for
  mobile and tablet."
- Carbon, sobre listas: "Staggering the entrance of table content by 20 ms
  significantly reduces the cognitive load", com a sequência inteira
  "within 500 ms".
- Apple: "Don't add motion for the sake of adding motion", "Aim for brevity
  and precision in feedback animations" e "Make motion optional […] avoid
  using it as the only way to communicate important information."
- W3C: o SC 2.3.3 (nível AAA) exclui do conceito de movimento as
  "changes of color, blurring, or opacity which do not change the perceived
  size, shape, or position of the element". Esmaecer não é movimento.

### A decisão de fundo: o Mii é produtivo

O Carbon oferece duas famílias de curva. A **expressiva** tem mais
personalidade e é pensada para momentos raros e marcantes. A **produtiva** é
discreta e rápida, pensada para ferramentas de trabalho.

O Mii é ferramenta: a pessoa entra, registra a semana, sai. Todo movimento
dele é produtivo. Não há curva com "quique" (*overshoot*), não há mola, não
há nada que passe do ponto e volte. O argumento é o do uso mensal ao
contrário: um efeito expressivo encanta na primeira vez, e o Mii é usado
sempre como se fosse a primeira — mas por alguém que veio **trabalhar**, não
passear.

### As curvas

```css
--curva-padrao:  cubic-bezier(0.2, 0, 0.38, 0.9);  /* Carbon: standard, productive */
--curva-entrada: cubic-bezier(0, 0, 0.38, 0.9);    /* Carbon: entrance, productive */
--curva-saida:   cubic-bezier(0.2, 0, 1, 0.9);     /* Carbon: exit, productive     */
```

Os três valores são do Carbon, sem ajuste. Conferi a forma contra o
Material 3 (`standard` = `cubic-bezier(0.2, 0, 0, 1)`, `standard-decelerate`
= `cubic-bezier(0, 0, 0, 1)`, `standard-accelerate` =
`cubic-bezier(0.3, 0, 1, 1)`): as duas famílias concordam no desenho — a
entrada começa sem aceleração nenhuma (primeiro par `0, 0`), a saída termina
em velocidade (terceiro valor `1`). O M3 é um pouco mais abrupto nas pontas;
escolhi o Carbon por ele declarar explicitamente a família produtiva, que é o
caso do Mii.

**Por que entrada desacelera e saída acelera.** Pense em alguém entrando numa
sala: chega andando e para. Um elemento que entra deve chegar rápido e
**frear** no lugar, para o olho ver onde ele parou — é a curva de entrada. Um
elemento que sai deve **ganhar velocidade** e ir embora, porque ninguém
precisa acompanhar o que está saindo — é a curva de saída. O Carbon diz o
mesmo da saída: o elemento "speeds up as it exits". Inverter as duas dá a
sensação de algo que hesita para entrar e se arrasta para sair.

**Por que não `ease-out` do CSS.** Funciona, e era o que os tokens antigos
usavam. Mas é uma curva genérica, a mesma de toda página da internet, e ela
não separa entrar de mudar de estado. Com três curvas nomeadas, quem
implementa escolhe pelo **papel** (entra, sai, muda), como escolhe cor.

### As durações

| Token | Valor | Uso no Mii | De onde |
| ----- | ----- | ---------- | ------- |
| `--duracao-micro` | 100ms | Cor do botão, pressão, marcar caixa | Carbon: botão 70ms, fade 110ms; M3 `short2` = 100ms |
| `--duracao-curta` | 150ms | Item de lista entrando, bloco que aparece | Carbon `moderate-01` = 150ms; M3 `short3` = 150ms |
| `--duracao-media` | 250ms | Troca de tela, indicador do menu, aviso de sucesso | Carbon: "expansion, system communication, toast" = 240ms; M3 `medium1` = 250ms |
| `--duracao-longa` | 400ms | Destaque da linha salva se desfazendo | Carbon: "important system notifications" = 400ms |
| `--escalonamento` | 20ms | Atraso entre itens de lista | Carbon, citado acima |

**Adaptei, não copiei.** O Carbon usa 70ms para botão; subi para 100ms,
porque no celular o dedo cobre o botão enquanto pressiona, e 70ms termina
antes de o dedo sair — a pessoa nunca vê. Arredondei 240 para 250 para
coincidir com o M3 e com a escala de 50ms que o resto da tabela segue.

**O teto é 400ms, e só para cor.** Nada que **se move** no Mii dura mais que
250ms. A tela nova, o item, o aviso: todos chegam em até um quarto de
segundo. Movimento lento parece elegante na primeira vez e parece lentidão na
décima; e a pessoa não pode interagir direito com uma tela que ainda está
chegando.

**Os tokens antigos continuam.** `--transicao-rapida` passa de `120ms
ease-out` para `100ms` com a curva padrão, e `--transicao-padrao` de `200ms`
para `250ms`. A tela de login usa `--transicao-rapida` no botão; a diferença
de 20ms não é perceptível, e ganha-se um vocabulário só.

### O catálogo: o que anima, e como

| Momento | O que acontece | Duração e curva | Com movimento reduzido |
| ------- | -------------- | --------------- | ---------------------- |
| **Botão: passar o mouse** | fundo vai para `--cor-primaria-forte` (primário) ou `--cor-primaria-suave` (secundário) | `--duracao-micro`, padrão | igual (é cor) |
| **Botão: pressionar** | fundo escurece e o botão encolhe para 98% | `--duracao-micro`, padrão | só a cor; não encolhe |
| **Botão: foco** | anel aparece | **instantâneo** | igual |
| **Botão: carregando** | spinner gira | 800ms, linear, contínuo | spinner para; o texto "Salvando…" informa |
| **Caixa de seleção** | preenchimento e visto esmaecem para dentro — o "fade quando seleciona" que o dono citou | `--duracao-micro`, padrão | igual |
| **Linha da lista: toque** | fundo `--cor-primaria-suave` | `--duracao-micro`, padrão | igual |
| **Menu: troca de item ativo** | o indicador nasce esmaecendo e se abrindo de 60% para 100% da largura; ícone e peso trocam na hora | `--duracao-media`, entrada | só esmaece, em 150ms |
| **Troca de tela** | a tela nova esmaece e sobe 8px até o lugar; a antiga some na hora | `--duracao-media`, entrada | só esmaece, em 150ms |
| **Lista carregada** | cada linha esmaece e sobe 4px, uma 20ms depois da outra; só as 10 primeiras escalonam | `--duracao-curta`, entrada, `--escalonamento` | todas juntas, só esmaecendo |
| **Esqueleto** | pulsa de opacidade enquanto espera | 1s, alternado | parado |
| **Parte acrescentada** (Registrar semana) | o cartão novo esmaece e sobe 8px | `--duracao-media`, entrada | só esmaece |
| **"Só ajudante" marcado/desmarcado** | o texto que aparece esmaece; o que sai some na hora | `--duracao-curta`, entrada | igual (é opacidade) |
| **Aviso de sucesso** | esmaece e desce 8px do topo até o lugar | `--duracao-media`, entrada | só esmaece |
| **Linha recém-salva** | fundo `--cor-primaria-suave` que fica 1s e se desfaz | espera 1s, depois `--duracao-longa`, padrão | igual (é cor), em 150ms |

Três detalhes dessa tabela que valem a explicação:

**A tela antiga não anima a saída.** Uma animação de saída obriga a nova a
esperar a velha terminar, e a troca passa a custar o dobro. Só entrar já dá
a informação ("mudou"), e a pessoa pode tocar na tela nova imediatamente.

**A troca de tela não desliza para o lado.** Deslizar horizontalmente diz
"isto é o próximo de uma sequência", como páginas de um livro — e as três
seções não são sequência, são vizinhas. Além disso, no celular o deslize
lateral compete com o gesto de voltar do sistema, que é justamente um
arrastar da borda. Subir 8px diz só "chegou", que é o que é verdade. Usei o
mesmo movimento para ir da lista à página da irmã, em vez de um segundo tipo
de transição: um vocabulário menor é mais fácil de aprender que um preciso.

**O escalonamento tem teto.** Com 30 irmãs e 20ms de atraso, a última linha
começaria a entrar 600ms depois da primeira — acima dos 500ms do Carbon e
lento para ler. Só as dez primeiras escalonam (a última começa em 180ms e
termina em 330ms); o resto entra junto com a décima, e de todo modo está fora
da tela. A lista também **só anima quando os dados chegam**, substituindo o
esqueleto; voltar para a lista já carregada não anima de novo — a Apple
recomenda evitar movimento em interações frequentes, e voltar para a lista é
a mais frequente de todas.

### O que não anima

Tão importante quanto a tabela acima, e a lista que o `revisor-front` deve
conferir:

- **O anel de foco.** Aparece instantaneamente. Quem navega por teclado
  precisa saber onde está *agora*; um anel que surge em 150ms fica sempre um
  passo atrás de quem aperta Tab rápido. Por isso nenhuma regra de
  `transition` usa `all` — ela pegaria o `outline` junto.
- **O erro.** Mensagem de erro e bloco de erro aparecem na hora, sem fade e,
  principalmente, **sem sacudir**. O "tremido" de campo errado é movimento
  (reprova no 2.3.3) e tem tom de bronca; o Mii nunca repreende.
- **A etiqueta de regra afrouxada**, quando existir. Ela é um fato
  permanente, não um evento. Animá-la ao aparecer a transformaria em alerta.
- **Texto.** Nada de número "contando" até o valor, nada de letra surgindo.
  A contagem de partes aparece pronta.
- **Tamanho e posição de layout** (`height`, `width`, `top`, `margin`).
  Animar essas propriedades obriga o navegador a recalcular a página inteira
  a cada quadro, e no celular isso engasga. **Só `opacity`, `transform` e
  cores.** É também por isso que o grupo de partes, ao sair, some na hora em
  vez de encolher.
- **A rolagem.** Nada anima conforme a página rola; nada tem paralaxe.
- **O menu lateral** no desktop. Ele é fixo, não abre nem fecha. (Não há
  gaveta no celular, então não há abertura de gaveta para especificar.)
- **Nada impede o toque.** Durante qualquer animação, a tela aceita toque e
  teclado. Animação que bloqueia interação é espera disfarçada.

### Movimento reduzido: de "desligar tudo" para "parar de mover"

A regra atual, no `global.css`, zera a duração de toda animação e transição
quando o sistema pede movimento reduzido. Ela é segura e é grosseira: desliga
também os esmaecimentos, que o próprio WCAG diz que não são movimento, e que
são justamente o que ajuda a pessoa a perceber que a tela trocou.

A proposta é trocar essa regra pelos tokens:

```css
@media (prefers-reduced-motion: reduce) {
  :root {
    --deslocamento-entrada: 0rem;
    --deslocamento-item:    0rem;
    --escala-pressao:       1;
    --escala-indicador:     1;
    --duracao-media:        var(--duracao-curta);
    --duracao-longa:        var(--duracao-curta);
    --escalonamento:        0ms;
  }
}
```

Toda animação do Mii escreve o deslocamento e a escala **pelos tokens**
(`translateY(var(--deslocamento-entrada))`, `scale(var(--escala-pressao))`).
No modo reduzido, os tokens valem zero e um, e a mesma animação vira um
esmaecimento curto, sem uma linha a mais em cada componente. O que é
contínuo e de rotação — spinner e esqueleto — declara `animation: none`
explicitamente dentro do mesmo `@media`, porque não há token que o desligue.

**O preço dessa troca**, dito com clareza: a regra antiga protegia até a
animação escrita errado. A nova só protege quem usa os tokens. Um componente
que escrever `translateY(8px)` literal escapa do modo reduzido em silêncio.
Por isso a regra deste documento vale também para movimento: **deslocamento
e escala literais em animação são proibidos, como cor literal** — e é item
de revisão.

### Como o front implementa, sem biblioteca

Nada disto precisa de biblioteca de animação. A troca de tela é uma
`@keyframes` aplicada ao contêiner da tela quando ele monta — no React, a
tela nova é um elemento novo, e a animação de entrada roda sozinha. O
indicador do menu é uma `@keyframes` que dispara quando o atributo
`aria-current` passa a existir. O escalonamento é uma variável `--i` por
linha, usada em `animation-delay: calc(var(--i) * var(--escalonamento))`.
Existe uma API do navegador para transições entre telas (*View Transitions*);
ela não é necessária para nada do que está aqui e, por isso, não entra.

---

## Contraste dos elementos novos

Calculados pela mesma fórmula da seção de contraste. Onde o par já estava
medido lá, o número foi repetido para a tabela ficar completa.

### Tema claro

| Elemento | Frente | Fundo | Razão | Limiar | Veredito |
| -------- | ------ | ----- | -----:| ------ | -------- |
| Item de menu inativo | `--cor-texto-suave` `#4D4D6E` | `#FFFFFF` | **8.07:1** | 4.5 | passa AA |
| Item de menu ativo (rótulo) | `--cor-primaria-texto` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 4.5 | passa AA |
| Ícone/rótulo ativo sobre o indicador | `#6E1FBD` | `--cor-primaria-suave` `#EDE5FD` | **6.64:1** | 4.5 | passa AA |
| Barra do item ativo (menu lateral) | `--cor-primaria` `#802DD1` | `#EDE5FD` | **5.36:1** | 3.0 | passa AA |
| Indicador contra a barra | `#EDE5FD` | `#FFFFFF` | **1.22:1** | — | decorativo — não é o único sinal |
| Item de menu em hover (lateral) | `#4D4D6E` | `--cor-fundo` `#F5EDFD` | **7.08:1** | 4.5 | passa AA |
| Linha pressionada: nome | `--cor-texto` `#2D1F3D` | `#EDE5FD` | **12.53:1** | 4.5 | passa AA |
| Linha pressionada: apoio | `#4D4D6E` | `#EDE5FD` | **6.62:1** | 4.5 | passa AA |
| Anel de foco interno da linha | `--cor-foco` `#6E1FBD` | `#FFFFFF` / `#EDE5FD` | **8.10:1** / **6.64:1** | 3.0 | passa AA |
| Botão primário em hover/pressão | `#FFFFFF` | `--cor-primaria-forte` `#6E1FBD` | **8.10:1** | 4.5 | passa AA |
| Botão secundário em hover | `#6E1FBD` | `#EDE5FD` | **6.64:1** | 4.5 | passa AA |
| Marca "Mii" e link "‹ Irmãs" | `#6E1FBD` | `#F5EDFD` | **7.10:1** | 4.5 | passa AA |
| Borda do botão Sair (sobre o fundo) | `--cor-borda-campo` `#8080A8` | `#F5EDFD` | **3.31:1** | 3.0 | passa AA |
| Aviso de sucesso: borda e ícone | `--cor-sucesso` `#1A6E4D` | `#FFFFFF` | **6.21:1** | 3.0 | passa AA |
| Borda de sucesso contra o fundo | `#1A6E4D` | `#F5EDFD` | **5.45:1** | 3.0 | passa AA |
| "✓ Já fez" | `#1A6E4D` | `#FFFFFF` | **6.21:1** | 4.5 | passa AA |
| Caixa de seleção desmarcada | `#8080A8` (borda) | `#FFFFFF` | **3.77:1** | 3.0 | passa AA |
| Caixa marcada: contra a superfície | `#802DD1` | `#FFFFFF` | **6.53:1** | 3.0 | passa AA |
| Caixa marcada: o visto | `#FFFFFF` | `#802DD1` | **6.53:1** | 3.0 | passa AA |
| Etiqueta neutra (Desativada, Não faz esta parte) | `#4D4D6E` | `#FFFFFF` | **8.07:1** | 4.5 | passa AA |

### Tema escuro

| Elemento | Frente | Fundo | Razão | Limiar | Veredito |
| -------- | ------ | ----- | -----:| ------ | -------- |
| Item de menu inativo | `#D1D1E5` | `#2D1F3D` | **10.16:1** | 4.5 | passa AA |
| Item de menu ativo (rótulo) | `#BDA8F5` | `#2D1F3D` | **7.33:1** | 4.5 | passa AA |
| Ícone/rótulo ativo sobre o indicador | `#BDA8F5` | `--cor-primaria-suave` `#4D1A94` | **5.33:1** | 4.5 | passa AA |
| Barra do item ativo (menu lateral) | `#BDA8F5` | `#4D1A94` | **5.33:1** | 3.0 | passa AA |
| Indicador contra a barra | `#4D1A94` | `#2D1F3D` | **1.38:1** | — | decorativo — não é o único sinal |
| Item de menu em hover (lateral) | `#D1D1E5` | `#1A141F` | **12.00:1** | 4.5 | passa AA |
| Linha pressionada: nome | `#F5F5FA` | `#4D1A94` | **10.22:1** | 4.5 | passa AA |
| Linha pressionada: apoio | `#D1D1E5` | `#4D1A94` | **7.38:1** | 4.5 | passa AA |
| Anel de foco interno da linha | `#BDA8F5` | `#2D1F3D` / `#4D1A94` | **7.33:1** / **5.33:1** | 3.0 | passa AA |
| Botão primário em hover/pressão | `#1F142D` | `--cor-primaria-forte` `#D1BDFA` | **10.34:1** | 4.5 | passa AA |
| Botão secundário em hover | `#BDA8F5` | `#4D1A94` | **5.33:1** | 4.5 | passa AA |
| Marca "Mii" e link "‹ Irmãs" | `#BDA8F5` | `#1A141F` | **8.66:1** | 4.5 | passa AA |
| Borda do botão Sair (sobre o fundo) | `#8080A8` | `#1A141F` | **4.79:1** | 3.0 | passa AA |
| Aviso de sucesso: borda e ícone | `#80D1A8` | `#2D1F3D` | **8.44:1** | 3.0 | passa AA |
| Borda de sucesso contra o fundo | `#80D1A8` | `#1A141F` | **9.97:1** | 3.0 | passa AA |
| "✓ Já fez" | `#80D1A8` | `#2D1F3D` | **8.44:1** | 4.5 | passa AA |
| Caixa de seleção desmarcada | `#8080A8` (borda) | `#2D1F3D` | **4.05:1** | 3.0 | passa AA |
| Caixa marcada: contra a superfície | `#BDA8F5` | `#2D1F3D` | **7.33:1** | 3.0 | passa AA |
| Caixa marcada: o visto | `#1F142D` | `#BDA8F5` | **8.43:1** | 3.0 | passa AA |
| Etiqueta neutra | `#D1D1E5` | `#2D1F3D` | **10.16:1** | 4.5 | passa AA |

Luminâncias novas usadas nesta tabela, para quem quiser refazer a conta:
`#EDE5FD` = 0.8113, `#4D1A94` = 0.0446, `#D1BDFA` = 0.5685,
`#1A6E4D` = 0.1191, `#80D1A8` = 0.5302.

**Um par novo que pede cuidado: o anel de foco dentro da lista.** A lista é
um cartão com `overflow: hidden` (para os cantos arredondados cortarem as
linhas). O anel padrão, com `outline-offset: 2px`, fica **fora** da linha — e
é cortado pelo cartão, sumindo justamente nas bordas. Nas linhas da lista, o
anel usa `outline-offset: -3px`, desenhado para dentro. Por isso o contraste
medido acima é contra o fundo da própria linha, e não contra o fundo da
página. É o tipo de falha que só aparece navegando por teclado, e por isso
vive anos sem ninguém notar.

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

**`transition: all`.** Anima o anel de foco junto, e qualquer propriedade de
layout que mudar. Liste as propriedades: `background-color`, `transform`,
`opacity`.

**`:hover` sem `@media (hover: hover)`.** No celular, o toque aciona o
`:hover` e ele **fica preso** até tocar em outro lugar — o botão parece
pressionado para sempre. Estilo de hover mora dentro de
`@media (hover: hover)`; o de pressão (`:active`) vale em todo lugar.

**Deslocamento literal em animação.** `translateY(8px)` escapa do modo de
movimento reduzido. Use `var(--deslocamento-entrada)`.

**Esquecer `viewport-fit=cover`.** Sem ele, `env(safe-area-inset-bottom)`
vale zero e a barra inferior fica embaixo do traço de gesto do iPhone.

**Trocar de tela sem mover o foco.** O leitor de tela fica parado no link do
menu e a pessoa não sabe que a tela mudou.

**`outline-offset` positivo dentro de `overflow: hidden`.** O anel de foco é
cortado nas bordas do cartão.

**`animation-fill-mode: both` numa animação de cor.** O estado final da
animação vence qualquer regra comum — inclusive `:hover` e `:active`. O
destaque da linha salva, com `both`, deixaria o fundo transparente preso na
linha e ela nunca mais reagiria ao toque. Para o destaque, use `backwards`.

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

### 6. Navegação e telas do piloto (29/09/2026)

> ### Decidido em 29/09/2026
>
> O dono viu o protótipo e aprovou. Seis recomendações foram confirmadas
> como estavam; a da seleção de principal foi **trocada pela alternativa**
> — mostrar todas e sinalizar —, pelo motivo descrito em "Registrar semana".

Todas são reversíveis sem redesenho. A coluna "Alternativa" fica pelo mesmo
motivo dos itens 1 a 3: registrar o que foi avaliado e recusado.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| Menu no celular | **Barra inferior** com os três destinos visíveis | Gaveta atrás de ☰ — recusada pelo uso mensal |
| Linha de irmã só ajudante | **Abre direto a edição** | Linha que não abre nada |
| Ajudantes na página da irmã | **Dois grupos**, "Ainda não" primeiro | Lista única alfabética, como no Notion |
| Seleção de principal | **Mostra todas as ativas**, com "Fora do cadastro" num grupo à parte e o motivo no nome | Filtrar pelas regras duras — recusada: esconder é bloquear |
| Data em Registrar semana | **Começa vazia** | Próxima quarta-feira, preenchida |
| Depois de cadastrar | **Volta para a lista** | Vai para a página da irmã nova |
| Curvas de movimento | **Carbon produtivo** | Material 3 `standard`, um pouco mais abrupto nas pontas |

O protótipo em [`prototipo/navegacao.html`](../prototipo/navegacao.html)
mostra as recomendações funcionando, nos dois temas (segue o sistema
operacional) e com um controle para simular movimento reduzido.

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

**O roteador.** Cada tela precisa de endereço próprio (ver "Cada tela tem um
endereço"). Se isso será feito com uma biblioteca de rotas ou à mão ainda não
foi decidido — e, em produção, o servidor precisa devolver o `index.html`
para qualquer endereço que não seja `/api`, senão abrir `/irmas/alfa`
diretamente dá 404. Isso é da Fase 4.

**Corrigir uma semana, e a mesma data duas vezes.** *Resolvido em
30/09/2026, na Parte 13, com o dono.* Escolher em Registrar semana uma data
que já tem registro **reabre a semana**: as partes gravadas voltam para a
tela, com o aviso "Esta semana já está registrada", e salvar **substitui** a
semana inteira. A mesma resposta cobre as duas lacunas: não há como
registrar a mesma data duas vezes, porque registrar de novo é corrigir. Para
a semana gravada na data errada, há "Apagar a semana", o único ponto do
sistema com confirmação, por ser irreversível.

Uma regra que apareceu na revisão e não estava aqui: **as partes carregadas
de uma semana pertencem àquela semana.** Trocar a data as tira da tela --
senão, abrir 23/09 e trocar para 30/09 deixaria as partes de 23/09 prontas
para serem gravadas em 30/09, sem aviso. O que foi preenchido do zero,
numa data sem registro, fica.

**Marcar par à mão na página da irmã.** *Resolvido: não.* As marcas são só
leitura e calculadas do histórico. Para um par acender, registra-se a
semana. O histórico do Notion, que não tem data, entra por tabelas próprias
na Parte 14, e não por marcação à mão.

**Rascunho de Registrar semana ao trocar de seção.** Se a pessoa preencher
três partes, tocar em "Irmãs" para conferir um nome e voltar, o formulário
deveria estar como ela deixou. Recomendo que sim, guardado em memória
enquanto a aba estiver aberta, sem confirmação ao sair — mas isso é uma
decisão de comportamento que o front precisa implementar de propósito, e o
dono deve concordar.

**A regra de movimento reduzido no `global.css`.** A spec propõe substituir a
regra atual de 0.01ms pelos tokens de movimento (ver "Movimento reduzido").
Isso é mudança no front, fora de `docs/`, e depende de aceitar o preço
descrito lá.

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
- Navegação visível vence navegação escondida: no celular, barra inferior
  com três destinos rotulados; a partir de 64rem, o mesmo `<nav>` vira menu
  lateral. O item ativo tem quatro sinais, porque o indicador lilás sozinho
  some na escala de cinza.
- Cada tela tem endereço, e trocar de tela move o foco para o `<h1>` — senão
  o botão voltar e o leitor de tela se perdem.
- Movimento responde "o toque pegou?", "o que mudou?" ou "de onde veio?";
  se não responde nada, não existe. O Mii é produtivo: curvas do Carbon, nada
  que se mova passa de 250ms, só `opacity`, `transform` e cor.
- Movimento reduzido para de **mover**, não de **mudar**: os tokens de
  deslocamento e escala viram zero e um, e o esmaecimento curto continua.

---

Anterior: [Parte 2 — O banco em container](02-o-banco-em-container.md)
