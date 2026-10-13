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
principal ou de ajudante, ou, no beco sem saída, repetir um par antigo —, o
sistema **faz assim mesmo e conta o que fez**. A decisão final é do usuário.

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
| **Preferência cedeu** | Triângulo com `!` | Regra 3 (alternância de papel) ou ordem do rodízio pulada. Pessoa que já tem parte no mês da reunião *(01/10/2026, Parte 22)* | `#6E4D00` / `#FDF5E5` / `#A86E00` | `#F5BD6E` / `#4D2D00` / `#F5BD6E` |
| **Regra forte cedeu** | Círculo com `!` | Par repetido: no beco sem saída da sugestão, ou escolhido à mão em Registrar semana. Irmã ausente na data, escolhida à mão *(30/09/2026)* | `#BD1F26` / `#FDE5E5` / `#BD1F26` | `#FDA8A8` / `#4D1F1F` / `#FDA8A8` |
| **Escolha manual** | Lápis | O usuário trocou o nome à mão | `#4D1A94` / `#EDE5FD` / `#6E1FBD` | `#D1BDFA` / `#4D1A94` / `#BDA8F5` |

> **Tokens da escolha manual** *(acrescentado em 30/09/2026, com a parte
> 16)*. A linha "Escolha manual" existe em `tokens.css` como
> `--cor-manual` (texto), `--cor-manual-fundo` e `--cor-manual-borda`,
> apontando para a escala roxa (`--roxo-800` / `--roxo-100` /
> `--roxo-700` no claro; `--roxo-200` / `--roxo-800` / `--roxo-300` no
> escuro). Os valores são os da tabela; os tokens só lhes dão nome.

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

| Situação | Texto | Severidade |
| -------- | ----- | ---------- |
| Alternância de papel não respeitada: principal duas vezes seguidas | "Repetiu o papel de principal" | Preferência cedeu |
| Alternância de papel não respeitada: ajudante duas vezes seguidas | "Repetiu o papel de ajudante" | Preferência cedeu |
| Fila do rodízio pulada | "Fora da ordem do rodízio" | Preferência cedeu |
| Par repetido na mesma direção | "Este par já aconteceu antes" | Regra forte cedeu |
| Troca feita pelo usuário | "Trocado por você" | Escolha manual |
| Escolhida à mão uma irmã ausente na data da reunião *(30/09/2026)* | "Irmã Alfa está ausente nesta data" | Regra forte cedeu |
| Escolhida (à mão ou no beco sem saída da sugestão) uma pessoa que já tem outra parte no mesmo mês do calendário *(01/10/2026, Parte 22)* | "Irmão Alfa já tem parte em outubro, no dia 21" | Preferência cedeu |

"Viola a regra 3" seria incompreensível para quem abre o sistema uma vez por
mês. Ele não decorou a numeração das regras — nem deveria precisar.

**"Repetiu o papel de ajudante" só existe para quem pode ser principal.**
*(Acrescentado em 30/09/2026.)* O backend passou a sinalizar esse caso
(`repetiu_ajudante`), e a condição dele importa para o desenho: para uma
irmã que é só ajudante, ser ajudante de novo não é afrouxar regra nenhuma —
é a única coisa que ela faz. Uma etiqueta ali seria ruído permanente, e
ruído permanente ensina a pessoa a não ler etiqueta nenhuma. Por isso ela
aparece só para quem poderia ter feito o outro papel e não fez. O texto é
espelho do de principal, de propósito: duas situações simétricas com frases
simétricas se reconhecem uma pela outra. Ela nasce para a tela "Montar a
semana", na parte 16; **Registrar semana não a usa**. Ela é o sinal de uma
sugestão que precisou ceder, e em Registrar semana não há sugestão: quem
escolhe é o dono.

> **Atualizado em 30/09/2026, com a parte 16.** Não há tela "Montar a
> semana": a sugestão entrou **dentro** de Registrar semana, e esta etiqueta
> passa a aparecer lá, nas partes sugeridas. A condição continua a mesma. Ver
> "A sugestão de duplas".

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

> **Atualizado em 01/10/2026, com a Parte 20.** O dono escolheu outro
> caminho para os irmãos: em vez de uma seção "Pessoas", **"Irmãs" e
> "Irmãos" lado a lado**, e a barra passa a ter quatro itens. `/irmas`
> continua onde está, e os irmãos ganham `/irmaos`. O Cadastro de partes
> fica no Início, sem item próprio. Ver "Cadastro de partes e irmãos".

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

> **Proposta de 30/09/2026, a confirmar com o dono.** Se a página mínima
> de "Ausências" for aprovada, esta regra cai: a linha de quem é só
> ajudante abre a página, como as outras, com o nome acessível "Irmã Beta,
> só ajudante, abrir página", e a frase de apoio de "Só ajudante" no
> cadastro perde o "e não tem página própria". Na lista, quem está ausente
> hoje ganha a etiqueta neutra "Ausente até 12/10" (ver "A marca na lista
> de irmãs").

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

> **Proposta de 30/09/2026, a confirmar com o dono.** Com as ausências, quem
> é só ajudante passa a ter uma página mínima, só com o cabeçalho, Editar e
> a seção Ausências. Na página de quem é principal, a seção entra entre
> "Última parte" e "Partes como principal", e a etiqueta "Ausente até…"
> aparece no cabeçalho. Ver "Ausências".

> **Atualizado em 30/09/2026, com a substituição.** A "Última parte" ignora
> a parte em que ela foi substituta, como a fila. Quando há uma substituição
> mais recente, a seção ganha a linha "Depois, cobriu uma parte em…", e o
> texto de vazio passa a "Nenhuma parte que conte para a fila ainda." quando
> a única parte com data foi uma substituição. Ver "A substituição", em
> "Registrar semana".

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

### Ausências

*(Acrescentado em 30/09/2026.)*

**O problema.** Uma irmã viaja, fica doente, tem um compromisso de família.
Hoje o Mii não sabe disso, e a sugestão pode propor justamente quem não vai
estar lá — e o dono só descobre quando manda a mensagem, ou pior, na
quarta-feira. O que o dono decidiu, e que esta seção não reabre:

- uma ausência é **uma irmã, de uma data a outra, as duas inclusive**; pode
  haver várias por irmã;
- **não há campo de motivo, de propósito**: o motivo pode ser de saúde, que
  é dado sensível, e o sistema não precisa dele para nada;
- o cadastro das ausências fica **na página da irmã**, sem item novo no menu;
- **a sugestão nunca escolhe quem está ausente** na data da reunião, nem em
  Preencher nem em Outra sugestão;
- **na escolha manual, avisa e aceita**: a opção diz "Irmã Alfa · ausente
  até 12/10", e, se o dono escolher, a tela avisa e salva mesmo assim;
- **a fila mostra "ausente até…"**, e ninguém sai do lugar. Quando ela
  voltar, estará no topo naturalmente, porque não fez parte no período.

O resto são decisões de **como**, e são minhas. A mais sensível vem
primeiro.

#### Quem é só ajudante passa a ter página

**O impasse.** As ausências moram na página da irmã. Mas quem é só ajudante
**não tem página** (é o que os requisitos dizem, e o dono confirmou em
29/09/2026): a linha dela na lista abre direto a edição do cadastro, e a
página foi desenhada como o histórico "como principal". Uma ajudante também
viaja. Onde ficam as ausências dela?

Pesei três caminhos.

**A. Dar a quem é só ajudante uma página mínima.** Mesmo endereço das outras
(`/irmas/:id`), mesmo cabeçalho, o mesmo botão **Editar**, e uma seção só:
**Ausências**. Sem "Última parte", sem "Partes como principal", sem
"Ajudantes", porque nada disso se aplica a ela.

**B. Pôr as ausências também no formulário de edição.** Para quem pode ser
principal, na página; para quem é só ajudante, na edição, que já "faz o
papel de página" para ela.

**C. Uma página completa para quem é só ajudante,** com o histórico dela
como ajudante (com quem já fez, quantas vezes, a última parte).

**Recomendo A.** E a razão principal é uma que este documento repete desde a
navegação: **a mesma coisa tem de morar no mesmo lugar.** Com B, as
ausências teriam dois endereços, conforme um detalhe do cadastro da irmã, e
o usuário mensal teria de lembrar, a cada vez, se aquela irmã é do tipo que
tem página ou do tipo que tem formulário. Pior: o mesmo dado **mudaria de
lugar** no dia em que alguém desmarcasse "Só ajudante" — as ausências dela
sairiam da edição e iriam para uma página que ela passou a ter. Uma regra de
onde as coisas ficam que depende de outra regra é uma regra que ninguém
decora.

Há mais três motivos contra B, cada um suficiente sozinho:

- **Dois jeitos de salvar na mesma tela.** O formulário de edição tem um
  botão no fim, **Salvar alterações**, e nada é gravado antes dele. As
  ausências, pelo desenho abaixo, se gravam uma a uma, na hora. Juntas na
  mesma tela, a pessoa não saberia responder à pergunta mais básica: "se eu
  tocar em Cancelar, a ausência que acabei de pôr some?". Qualquer resposta
  surpreende alguém. Dá para fazer as ausências esperarem o "Salvar
  alterações", mas aí elas passam a se comportar diferente na página e na
  edição — de novo, duas regras para a mesma coisa.
- **Ausência não é cadastro.** O cadastro diz **quem ela é** na escala: o
  nome, se faz principal, que partes faz. Isso muda raramente. A ausência diz
  **quando ela não pode**, é um fato datado, como a última parte e o
  histórico, e esses moram na página. Pôr um fato datado num formulário de
  atributos é como anotar as férias de alguém na ficha de cadastro dela.
- **Quem só consulta nunca veria.** A edição é só de quem monta a escala. Se
  as ausências da ajudante morassem lá, uma conta de consulta não teria como
  saber que ela está fora — e é justamente o tipo de informação que quem
  consulta precisa.

**Contra C, o escopo.** O histórico como ajudante seria útil e é derivável
do que o sistema já guarda, mas é uma tela nova com contas novas no
backend, e ninguém pediu. A página mínima de A **não impede** C: se um dia
o dono quiser o histórico dela, as seções entram na mesma página, sem mudar
endereço nem caminho. É o equilíbrio do `CLAUDE.md`: não construir o que
ainda não é preciso, sem fechar a porta.

**O custo de A, dito com clareza, e é por isso que ele vai ao dono:** A
**desfaz uma decisão confirmada**. "Quem é só ajudante não tem página" está
nos requisitos do piloto e no item 6 de "A confirmar com o dono" ("Linha de
irmã só ajudante: abre direto a edição"). Se o dono aprovar, mudam juntos:

- na lista, a linha de quem é só ajudante passa a abrir a página, como as
  outras, e o nome acessível passa a "Irmã Beta, só ajudante, abrir página";
- o redirecionamento de `/irmas/:id` para a edição deixa de existir;
- "‹ Voltar", "Cancelar" e o destino depois de salvar a edição passam a
  levar à página para todas, e não mais à lista para quem é só ajudante;
- a frase de apoio de "Só ajudante" no cadastro, que no desenho desta spec
  diz "...e não tem página própria", perde a segunda metade;
- os requisitos do piloto precisam registrar a mudança (arquivo que não é
  meu de editar; ficou em "Lacunas").

A página mínima, no celular:

```
┌─────────────────────────────┐
│ ‹ Irmãs                     │
│ Irmã Beta                   │  h1
│ Só ajudante                 │  --cor-texto-suave
│ [Ausente até 12/10]         │  etiqueta neutra, só se ausente hoje
│ [         Editar          ] │  secundário
│                             │
│ ┌─────────────────────────┐ │
│ │ Ausências               │ │  h2, --fs-400
│ │ ...                     │ │  a seção descrita abaixo
│ └─────────────────────────┘ │
└─────────────────────────────┘
```

Nenhuma frase explicando "por que não há histórico aqui". O apoio "Só
ajudante" no cabeçalho já responde, e a página de quem é principal não
explica por que tem o que tem.

#### A seção de ausências na página

**Onde: logo depois de "Última parte", antes de "Partes como principal".**
As duas seções curtas, que falam de tempo ("quando fez por último", "quando
não pode"), ficam em cima; as duas listas longas, embaixo. Se as ausências
fossem para o fim, ficariam atrás de uma lista de 40 ajudantes, e o dono
que abriu a página justamente para marcar uma viagem teria de rolar até lá
toda vez. Na página mínima, ela é a única seção.

```
┌─────────────────────────────┐
│ Ausências                   │  h2, --fs-400
│ ✓ Ausência de 20/10 a 25/10 │  confirmação, só depois de um gesto
│   acrescentada.             │
│                             │
│ 05/10 a 12/10               │  --fs-300, --peso-medio, tabular-nums
│ [Em andamento]     Remover  │  etiqueta neutra; botão de texto
│─────────────────────────────│  divisória --cor-borda
│ 20/10 a 25/10      Remover  │
│                             │
│ ▸ Ausências passadas (2)    │  <details>, fechado
│                             │
│ [  Acrescentar ausência   ] │  secundário
└─────────────────────────────┘
```

**O que a lista mostra: as atuais e as futuras, em ordem de início**, a mais
próxima primeiro — a que está em andamento, se houver, abre a lista. Cada
linha diz o período, "05/10 a 12/10", e a de um dia só diz apenas o dia,
"07/10". As datas seguem a regra da fila: sem o ano quando é do ano
corrente, com o ano quando não é ("28/12/2026 a 04/01/2027"). A que está em
andamento ganha a **etiqueta neutra "Em andamento"** (a mesma de
"Desativada"), porque é a única que já está valendo, e o texto diz isso sem
depender de cor nem de posição.

**As passadas não somem: ficam recolhidas.** Um `<details>` fechado,
"Ausências passadas (N)", no fim da lista, pelo mesmo desenho e pelos mesmos
motivos de "Mostrar desativadas". Pesei o caminho mais simples, fazê-las
sumir, e recusei por um motivo específico do Mii: **o dono registra semanas
passadas**. Ao copiar do Hourglass uma semana de três semanas atrás, uma
ausência daquele período ainda produz aviso em Registrar semana, e um aviso
cuja causa não se encontra em lugar nenhum da tela é o pior tipo de aviso:
a pessoa não tem como conferir nem corrigir. Recolhidas, elas não pesam na
leitura do dia a dia e continuam ao alcance, inclusive para remover a que
foi marcada errado. Se as passadas devem ser **apagadas** depois de um
tempo — é dado pessoal, e guardar menos é proteger mais — é decisão de
produto, não de tela, e ficou em "Lacunas".

**A referência de "atual", "futura" e "passada" é hoje**, a data do
aparelho. Uma ausência está em andamento se começa hoje ou antes e termina
hoje ou depois; é passada se terminou antes de hoje.

**Não há editar.** Para mudar um período, remove-se e acrescenta-se de
novo. Uma ausência são duas datas: um formulário de edição custaria mais
tela do que economiza de toque, e seria mais um estado a desenhar e manter.

**Acrescentar.** O botão **Acrescentar ausência** (secundário) abre, no
lugar dele, um pequeno formulário dentro da própria seção:

```
│ Primeiro dia                │
│ [ dd/mm/aaaa            ]   │  type="date"
│ Último dia                  │
│ [ dd/mm/aaaa            ]   │  type="date"
│ Os dois dias contam. Nesse  │  apoio, --fs-100, --cor-texto-suave
│ período, o Mii não a sugere.│
│ Não é preciso dizer o       │
│ motivo.                     │
│ [    Salvar ausência      ] │  primário
│ [        Cancelar         ] │  secundário
```

Cinco decisões nesse pedaço:

- **Formulário no lugar, e não em janela.** Um modal no celular cobre a
  página, e a pessoa perde de vista as ausências que já existem, que são
  exatamente o que ela quer conferir para não marcar duas vezes. No lugar,
  a lista continua logo acima. Ao abrir, o foco vai para "Primeiro dia".
- **Escondido atrás de um botão, e não sempre aberto.** Dois campos de data
  vazios em cada uma das 44 páginas pareceriam uma pendência — algo a
  preencher —, e a ausência é exceção. A alternativa sempre aberta pouparia
  um toque numa tarefa rara; recusei.
- **"Primeiro dia" e "Último dia", e não "De" e "Até".** "Até 12/10" é
  ambíguo em português: há quem leia "até o dia 12, exclusive". "Último dia"
  não deixa dúvida de que 12/10 é dia de ausência. A primeira frase do apoio,
  "Os dois dias contam", fecha a questão; a segunda diz o **efeito**, que é o
  que dá sentido ao cadastro; a terceira responde, antes de ser perguntada,
  onde se escreve o motivo. Ela também ensina, sem sermão, que o sistema não
  quer esse dado.
- **Os campos começam vazios**, como a data de Registrar semana, e pelo
  mesmo motivo: nenhuma data "provável" é provável o bastante. Com o
  primeiro dia preenchido, o campo "Último dia" recebe `min` igual a ele,
  para o seletor do sistema abrir no mês certo, e não em hoje.
- **Salvar grava na hora**, cada ausência por si. Não há um "salvar a
  página": a página não é formulário.

**A validação é ao salvar**, como em todo o Mii, com a mensagem no campo,
`aria-invalid` e o foco no primeiro campo com problema:

- "Informe o primeiro dia.";
- "Informe o último dia. Se for um dia só, repita o primeiro." — a segunda
  frase ensina o caso de um dia só sem precisar de um terceiro controle;
- "O último dia não pode vir antes do primeiro." — no campo "Último dia",
  porque é ele que se corrige na maioria das vezes.

Este é um erro, e não um aviso, e a diferença importa para o princípio do
Mii. "Nunca bloqueia" vale para **escolhas**: o dono pode escolher quem
quiser, e o sistema só conta o que custou. Um período que termina antes de
começar não é uma escolha; é um dado que não existe. Recusá-lo não tira
nenhuma decisão do dono.

**Uma ausência que se sobrepõe a outra é aceita, com aviso**, no padrão do
nome repetido do cadastro: abaixo de "Último dia", em `--fs-100`,
`--cor-texto-suave`, "Já existe uma ausência de 05/10 a 12/10 que cobre
parte destes dias. Dá para salvar assim mesmo." Sobrepor não faz mal
nenhum (ausente é ausente), mas quase sempre é sinal de que a pessoa não
viu a que já estava lá. Uma ausência inteira no passado também é aceita,
sem aviso: pode ser o registro de uma semana antiga. Se o backend vai
aceitar a sobreposição é **a confirmar** (ver "Lacunas").

**Depois de salvar**, o formulário fecha, a linha nova entra no lugar dela
na ordem, com o destaque da "Linha recém-salva" do catálogo de movimento, e
a confirmação aparece no alto da seção: "✓ Ausência de 20/10 a 25/10
acrescentada." (ícone em `--cor-sucesso`, `aria-hidden="true"`; texto em
`--cor-texto`). O foco volta para **Acrescentar ausência**, que reaparece
onde o formulário estava: marcar duas viagens seguidas custa um toque. Se a
ausência nova está valendo hoje, a etiqueta do cabeçalho aparece ou muda
junto.

**Cancelar** fecha o formulário, descarta o que foi digitado, sem pergunta
(nada foi salvo), e devolve o foco a Acrescentar ausência.

**Remover: sem confirmação.** É a mesma régua de "Desativar": confirmação é
para o que não tem volta. Remover uma ausência apaga um registro, é verdade,
mas o registro são duas datas, e a confirmação de sucesso **diz as duas**:
"✓ Ausência de 05/10 a 12/10 removida." Quem removeu por engano tem, na tela,
tudo o que precisa para acrescentar de novo, em dez segundos. Pedir "tem
certeza?" aqui gastaria a confirmação que o Mii guarda para "Apagar a
semana", o único ponto realmente irreversível.

O botão é **de texto**, "Remover", alinhado à direita da linha, com o alvo
de 44px e nome acessível completo: "Remover a ausência de 05/10 a 12/10"
(o período como texto só para leitor de tela). Na lista de botões do leitor,
três "Remover" iguais seriam indistinguíveis. Depois de remover, a linha
sai na hora (o que sai não anima) e o foco vai para o título "Ausências"
(`tabindex="-1"`): a linha que tinha o foco deixou de existir, e mandar o
foco para o Remover da linha seguinte é convidar o segundo toque a apagar
outra ausência.

**Um pedido por vez.** Enquanto uma ausência é salva ou removida, o botão
tocado mostra "Salvando…" ou "Removendo…" (largura reservada, duração
mínima de ~300ms), e os outros botões da seção ficam inertes com
`aria-disabled="true"`, como Preencher. Sem isso, dois toques rápidos em
Remover apagariam duas ausências: a lista sobe, e o segundo Remover chega
exatamente onde estava o primeiro.

**A ordem de foco na seção:** o título (só por programa), os Remover na
ordem da lista, o `<summary>` das passadas, e Acrescentar ausência. Com o
formulário aberto: Primeiro dia, Último dia, Salvar ausência, Cancelar.

**Estado vazio**, sem ausência nenhuma: "Nenhuma ausência marcada." e, para
quem monta a escala, o apoio "Marque aqui os dias em que ela não pode fazer
parte. Nesses dias, o Mii não a sugere." acima do botão. Se só há passadas,
a frase é a mesma, e o `<details>` continua lá.

**Quem só consulta** vê a lista inteira, com as passadas recolhidas, e nada
de Remover nem de Acrescentar, como já acontece com Editar. O estado vazio
fica só com "Nenhuma ausência marcada." Há um porém de hoje, que registro
sem redesenhar: na lista de irmãs, as linhas de quem só consulta **não são
links**, e essa conta nunca chega à página. Para ela, a ausência de hoje
aparece na lista (abaixo), e a página só se abre pelo endereço. Ver
"Lacunas".

**Irmã desativada:** a seção é a mesma. Nada a bloquear, e, se ela for
reativada, as ausências dela continuam valendo.

#### A marca na lista de irmãs

**Sim, e só para quem está ausente hoje.** A linha ganha, na segunda linha,
depois de "Principal e ajudante" ou "Só ajudante", a **etiqueta neutra
"Ausente até 12/10"** — a mesma de "Desativada". Quando o último dia é o
próprio hoje, o texto é **"Ausente hoje"**: "ausente até hoje" soaria, em
português, como "esteve ausente até agora".

- **A referência é hoje**, a data do aparelho. A lista de irmãs é o
  diretório da congregação, e não está falando de nenhuma reunião; hoje é a
  única data que ela tem.
- **Por que não mostrar também as futuras.** O dono monta o mês seguinte
  durante o corrente, e uma viagem daqui a três semanas importa. Mas importa
  **em Registrar semana, na data em que cai**, e lá ela vai aparecer. Na
  lista, uma segunda espécie de marca ("ausente de 20/10 a 25/10") faria
  a pessoa comparar datas de cabeça, linha por linha, para descobrir quem
  está fora quando. A marca de hoje responde uma pergunta só, "quem está
  fora agora?", e responde sem conta.
- **Neutra, e não uma severidade.** Ausência não é regra afrouxada; é um
  fato, como "Só ajudante" e "Desativada".
- **O "até" é o fim do período contínuo.** Se há uma ausência de 05/10 a
  12/10 e outra de 13/10 a 20/10 (ou que se sobrepõem), o texto é "Ausente
  até 20/10". "Até 12/10" seria verdade no registro e mentira na vida.
- **O nome acessível ganha o fato:** "Irmã Alfa, principal e ajudante,
  ausente até 12/10, abrir página". A mesma marca aparece no cabeçalho da
  página, abaixo do apoio, com o mesmo texto.

#### Na seleção de Registrar semana

**O fato entra em terceiro, depois do impedimento e antes do cadastro.** A
tabela de "A posição nas seleções" passa a ter seis fatos:

| Ordem | O quê | Textos |
| ----: | ----- | ------ |
| 1 | Nome | "Irmã Alfa" |
| 2 | Impedimento nesta reunião | "já na Parte 2", "principal desta parte" |
| 3 | **Ausente nesta data** | "ausente até 12/10" |
| 4 | Fora do cadastro | "só ajudante", "não faz esta parte", "desativada" |
| 5 | Posição | "3º na fila" |
| 6 | Última vez | "foi principal", "foi ajudante", "nunca fez" |

Exemplos: "Irmã Alfa · ausente até 12/10 · 1º na fila · nunca fez"; "Irmã
Bravo · já na Parte 1 · ausente até 07/10 · 4º na fila · foi ajudante".

**Não é um impedimento**, e é por isso que não divide a posição 2 com eles.
Impedimento, nesta spec, é o que vira **erro ao salvar**, sem exceção
("ninguém faz duas partes na mesma reunião"). A ausência o dono decidiu que
**avisa e aceita**. Juntar as duas coisas na mesma posição ensinaria a
pessoa a ler "ausente" como "não pode", e o Mii diz o contrário: pode, e
custa.

**E vem antes do cadastro pela mesma lógica do corte.** O celular corta o
fim do texto, e o que vai para o fim é o que tem reserva em outro lugar. O
cadastro tem: o grupo "Fora do cadastro" já o anuncia no título do
`<optgroup>`. A ausência não tem reserva na seleção, e no celular a fila,
onde ela também aparece, está recolhida lá em cima. Nessa ordem, "Irmã Alfa
· ausente até 12/10" tem 29 caracteres e cabe inteiro no campo fechado a
360px.

**Ela não muda de lugar na lista.** A ausente continua na posição dela na
fila, no seu grupo, com o número dela. Pesei movê-la para o fim do grupo,
ou para um grupo "Ausentes nesta data", já que o topo do seletor virou a
recomendação e uma ausente no topo contradiz isso. Recusei, por duas
razões: a ordem da fila nas seleções é decisão do dono, e a fila mantém a
ausente no lugar (também decisão dele) — seletor e fila discordando
ensinariam a desconfiar dos dois; e o número mentiria, "1º na fila" no pé
da lista. O fato logo depois do nome é o que resolve: o topo continua sendo
a fila, e a primeira coisa lida na opção diz que aquela não serve nesta data.

**A referência é a data da reunião no campo.** Está ausente quem tem uma
ausência que cobre aquela data, e o "até" é o fim do período contínuo, como
na lista. **Sem data, o fato não aparece** em nenhuma opção. Ver "Sem data,
sem ausência", abaixo.

#### O aviso no cartão da parte

**Quando:** a principal ou a ajudante escolhida está ausente na data da
reunião. Como a sugestão nunca escolhe quem está ausente, isso só acontece
numa escolha feita à mão — desde o início, numa troca sobre uma sugestão, ou
numa semana reaberta cuja ausência foi marcada depois.

**O quê: uma etiqueta, na severidade "Regra forte cedeu"** (vermelho, ícone
de círculo com "!"), com o texto **"Irmã Alfa está ausente nesta data"**.

**Por que uma etiqueta, e não uma linha neutra.** As linhas neutras do
cartão ("Não foi possível conferir…", "Não há outra dupla…") falam **da
conferência** ou **das possibilidades**. Este aviso fala **da dupla**, e do
risco mais prático que ela pode ter: a parte não acontecer, porque uma das
duas não vai estar lá. Isso é exatamente o que a etiqueta existe para dizer,
um fato permanente daquela dupla, visível até o fim.

**Por que vermelho, e não âmbar.** Âmbar é preferência: "fora da ordem do
rodízio" acontece todo mês e está dentro do previsto. A ausência é uma
restrição que a sugestão **nunca** cruza, nem no beco sem saída — mais firme
até que o par repetido. Pintá-la de âmbar a igualaria a uma coisa de rotina.
Vale de novo o que foi dito do par repetido: **a cor diz qual regra cedeu,
não quem errou**. E o texto ajuda: ele descreve a irmã e a data, não a
escolha do dono. Não há "Você escolheu uma irmã ausente".

**Por que o nome no texto.** O cartão tem duas pessoas. "Está ausente nesta
data", sem sujeito, deixaria a pessoa conferindo as duas seleções. Se as
duas estiverem ausentes, são **duas etiquetas**, a da principal primeiro:
uma frase por fato é o que deixa a lista de etiquetas ser lida batendo o
olho. O período não entra na etiqueta ("até 12/10"): ele está na opção, e o
que decide aqui é só o dia da reunião.

**Onde, e em que ordem.** Na lista de etiquetas do cartão, a mesma de "As
etiquetas no cartão da parte", **em primeiro lugar**: ausência da principal,
ausência da ajudante, "Este par já aconteceu antes", as de preferência, e
"Trocado por você" por último. Dentro da severidade vermelha, a ausência
vem antes do par repetido porque é a que tem consequência na própria
quarta-feira; o par repetido é sobre o histórico.

**Com "Trocado por você".** A ausência não vem da sugestão (a sugestão
nunca a produz), então ela é conferida **pela tela**, em qualquer dupla,
como o par repetido. Na troca de um nome sugerido por uma ausente: as
etiquetas da sugestão saem, entram "Irmã X está ausente nesta data", no
topo, e "Trocado por você", no fim. Voltar à dupla sugerida tira as duas.

**"Salvar semana" grava sem pergunta.** Nenhum diálogo, nenhum segundo
toque. O aviso já estava na opção antes da escolha e no cartão depois dela;
uma terceira vez, num modal, só ensinaria a fechá-lo sem ler.

**Quando muda.** A etiqueta é recalculada a cada troca de nome na parte e,
em todas as partes, quando a data muda e as ausências da data nova chegam.
Aparece esmaecendo em `--duracao-curta`, some na hora, como as outras.

#### Na fila

**Onde: na linha de cima, depois do nome, como etiqueta neutra**, antes de
"Só ajudante" se houver as duas — a mesma ordem da seleção, ausência antes
do cadastro:

```
│  1º  Irmã Alfa              │
│      [Ausente até 12/10]    │  etiqueta neutra, quebra para baixo
│      nunca fez              │
│─────────────────────────────│
│  2º  Irmã Bravo             │
│      [Ausente até 07/10]    │
│      [Só ajudante]          │
│      23/09 · ajudante       │
```

A posição continua a mesma, o número continua em roxo, e a linha **não
esmaece**. Esmaecer uma linha é baixar o contraste do texto e fazê-la
parecer desabilitada, e ela não está: o dono pode escolhê-la. A etiqueta diz
tudo.

O leitor de tela ouve: "1º, Irmã Alfa, ausente até 12/10, nunca fez".

#### Sem data, sem ausência

**A referência, na tela inteira de Registrar semana, é a data da reunião no
campo. Sem data, nenhuma marca de ausência**, nem na fila, nem nas opções,
nem nos cartões. E a frase de apoio da fila ganha, enquanto a data estiver
vazia, uma frase a mais: **"Com a data escolhida, a fila mostra também quem
está ausente nela."** *(Com a Parte 22, a frase ganha "e quem já tem parte
no mesmo mês", e a regra "sem data, nenhuma marca" vale também para a marca
do mês. Ver "A regra do mês, na tela".)*

A alternativa era usar hoje, como a lista de irmãs, e recusei. O dono monta
o mês seguinte durante o corrente, então **a data da reunião quase nunca é
hoje**. Uma marca calculada para hoje estaria errada justamente no uso
principal da tela: mostraria como ausente quem já terá voltado na quarta que
ele vai montar, e esconderia quem só viaja semana que vem. E ela trocaria
sozinha no instante em que a data fosse digitada, que é o tipo de mudança
sem gesto que este documento evita. Sem data, a tela não tem a pergunta, e
a resposta honesta é não responder, dizendo por quê. A frase existe porque
a data **começa vazia** em toda visita: sem ela, quem abre a fila antes da
data concluiria que ninguém está ausente.

A lista de irmãs pode usar hoje, e a fila não, porque as duas perguntam
coisas diferentes: a lista, "quem está fora agora?"; Registrar semana, "quem
está fora **nesta reunião**?".

#### Quando a data muda

As ausências são pedidas para a data do campo, **nos mesmos momentos da fila
e dos pares** (ao mudar a data, quando ela estiver completa; depois de
salvar ou apagar; em "Tentar de novo"), e a resposta de uma data anterior é
descartada, pela mesma razão. Se elas vêm num pedido próprio ou dentro da
resposta da fila é contrato de API, e ficou em "Lacunas"; o comportamento
abaixo vale para os dois casos.

- **Na fila e nas opções**, enquanto a data nova não chega, fica o que
  estava, como a fila já faz na recarga; quando chega, as marcas trocam de
  uma vez.
- **Nos cartões**, enquanto as ausências da data nova carregam, **nenhuma
  etiqueta de ausência**, como os pares: a de antes era de outra data, e
  seria um fato falso sobre esta.
- **Quem estava escolhido fica**, ausente ou não. A data mudar não tira
  ninguém da tela; só muda o que se diz dela.
- **O anúncio, para quem usa leitor de tela.** Mudar a data não é um gesto
  numa parte, e as regiões dos cartões não anunciam nada (é a regra de
  "Leitor de tela na sugestão"). Mas uma escolhida pode **passar** a estar
  ausente só porque a data mudou, e quem não vê não teria como saber. Por
  isso, quando isso acontece, a região que já informa a situação da data
  acrescenta **uma** frase: "Com esta data, há irmã escolhida ausente: veja
  a Parte 2." (ou "as partes 2 e 3"). Uma frase só, e não uma por parte,
  para não virar avalanche. **A confirmar** com o `revisor-front`, porque
  depende de como essa região foi implementada.

#### Os estados

**Na página da irmã.**

- **Carregando:** as ausências são pedidas junto com o resto da página, mas
  a página não espera por elas. A seção mostra duas linhas-esqueleto, com
  `aria-busy="true"` e "Carregando as ausências…" só para leitor de tela.
  A etiqueta do cabeçalho aparece quando elas chegam.
- **Erro ao carregar:** no lugar da lista, o bloco de erro do design system
  (fundo `--cor-erro-fundo`, borda, ícone de círculo) com "Não foi possível
  carregar as ausências." e **Tentar de novo**, secundário. Acrescentar
  ausência **não aparece** enquanto isso: sem a lista, a pessoa acrescentaria
  sem ver o que já existe. O foco **não** vai para o erro — a tela é a página
  inteira, e o resto dela funciona —, e o bloco não usa `role="alert"`, como
  o erro da fila. Tentando de novo e dando certo, o foco vai para o título
  "Ausências".
- **Erro ao salvar:** o formulário continua aberto, **com as datas
  digitadas**, e o bloco de erro aparece dentro dele, acima dos botões, com
  o foco, como no cadastro. Os textos seguem os do resto do Mii:

| Causa | Texto |
| ----- | ----- |
| Sem rede | "Sem conexão, e a ausência não foi salva. Verifique a internet e tente de novo." |
| Sessão expirada | "A sessão expirou, e a ausência não foi salva. Entre de novo para continuar." |
| Sem permissão (sessão ou CSRF recusados) | "Não foi possível salvar com esta sessão. Recarregue a página e tente de novo." |
| Irmã não existe mais | "Esta irmã não existe mais." |
| Sistema ocupado | "O sistema está ocupado. Tente de novo em instantes." |
| Pedido recusado | "O servidor recusou as datas. Confira os dois dias e tente de novo." |
| Qualquer outra | "Algo deu errado, e a ausência não foi salva. Tente de novo." |

- **Erro ao remover:** a linha **fica**, e o bloco de erro aparece logo
  abaixo dela, com o Remover apontando para ele por `aria-describedby`. O
  foco fica no Remover, que continua existindo. Texto: "Não foi possível
  remover a ausência de 05/10 a 12/10." seguido da mesma segunda frase da
  tabela acima, conforme a causa. Um caso à parte: se a resposta for "não
  encontrada" (outra sessão já a removeu), **isso é sucesso** do ponto de
  vista de quem tocou; a linha sai, e a confirmação diz "Esta ausência já
  tinha sido removida."

**Na lista de irmãs.** Se as irmãs chegam e as ausências não, a lista
aparece normalmente, sem marcas, e abaixo do "12 ativas" entra a linha
neutra "Não foi possível conferir quem está ausente hoje." É o princípio do
par não conferido: **a falta de marca precisa querer dizer "conferi"**.

**Em Registrar semana.** Se as ausências da data não carregam: nas opções,
nenhum fato de ausência; na fila, o que ela já faz ao falhar, se as
ausências vierem com ela, ou, se vierem à parte, a lista sem marcas e a
linha neutra "Não foi possível conferir quem está ausente nesta data." no
alto da fila; e, em cada cartão com um nome escolhido, a linha neutra "Não
foi possível conferir se as irmãs escolhidas estão ausentes nesta data.",
no mesmo lugar e com o mesmo desenho da de pares. Numa parte sugerida e não
trocada, essa linha **não aparece**: a sugestão foi calculada no backend,
que conferiu a ausência, pelo mesmo raciocínio que dispensa ali a linha de
pares. O formulário e "Salvar semana" continuam funcionando: as ausências
são apoio, não condição.

#### Leitor de tela, em resumo

- A etiqueta do cartão entra na lista comum de etiquetas, ligada às duas
  seleções por `aria-describedby`, e é anunciada pela região só para leitor
  do cartão quando nasce de uma troca de nome: "Irmã Alfa está ausente
  nesta data."
- Na opção, o fato é texto, e entra sozinho no nome acessível, como a
  posição.
- Na fila e na lista, a etiqueta neutra é texto da linha; nada mais é
  preciso.
- Na página, os Remover têm o período no nome acessível, e as confirmações
  de acrescentar e remover moram numa região `role="status"` que existe
  sempre no alto da seção, vazia até o primeiro gesto.

### Cadastro de partes e irmãos

*(Acrescentado em 01/10/2026, para a Parte 20.)*

**O problema.** Até aqui o Mii só conhece irmãs, e as quatro partes que
elas fazem nasceram dentro de uma migração, sem tela. Agora entram os
**irmãos**, com três partes: Leitura da Bíblia, Discurso e Explicando suas
crenças. A terceira é **a mesma parte** das irmãs, que passa a servir aos
dois. E a diferença entre os dois grupos não é só de lista: a irmã faz a
parte **em dupla**, principal e ajudante; o irmão faz **sozinho, sempre**.
O que o dono decidiu, e que esta seção não reabre:

- uma página **"Cadastro de partes"**, onde se indica, em cada parte, **quem
  pode fazer: irmã, irmão ou os dois**, e por onde nasce uma parte nova;
- **"Irmãs" e "Irmãos" lado a lado na navegação**, como dois itens da barra;
- a página do irmão é **igual à da irmã** — ativo ou não, as partes que pode
  fazer, ausências —, **sem "só ajudante" e sem nada de dupla** (ajudantes,
  par repetido);
- os irmãos de hoje são de três tipos: só Leitura; só Discurso e
  Explicando; ou os três.

> **Decidido pelo dono em 01/10/2026**, depois da primeira versão desta
> seção. Cinco respostas, e duas delas mudaram o desenho:
>
> - o Cadastro de partes fica numa **linha do Início**, e Irmãs e Irmãos
>   são **dois itens da barra** — as duas recomendações, confirmadas;
> - **a ordem não se edita.** "Leitura da Bíblia é sempre a primeira parte
>   da semana; é a única fixa." A ordem das outras varia de semana para
>   semana e vem do Hourglass, então a ordem cadastrada **só serve para
>   listar**. O campo "Vem depois de" saiu;
> - ao tirar um grupo de uma parte, **as marcas ficam guardadas** e voltam
>   sozinhas — a recomendação, confirmada;
> - **"quem faz Discurso faz Explicando" é regra, e o sistema tem de
>   garantir.** Para irmão, as duas andam sempre juntas, e é exatamente a
>   segunda fila da Parte 22. O modelo, proposto pelo coordenador e adotado
>   aqui: **cada parte aberta a irmãos pertence a uma fila dos irmãos**.
>   Leitura tem a sua; Discurso e Explicando compartilham uma; uma parte
>   nova de irmãos ganha fila própria. No formulário do irmão, **a caixa é
>   por fila, e não por parte**. Garantido por construção, sem aviso.
>
> Por isso **Leitura da Bíblia e Discurso entram pela migração**, como as
> quatro atuais, e não pela página: o sistema precisa reconhecê-las — a
> Leitura por ser a primeira fixa, o Discurso pelo vínculo com Explicando.

O escopo é **só o cadastro**. Registrar semana com parte de irmão é a Parte
21; o rodízio dos irmãos é a Parte 22. Nenhuma das duas está desenhada aqui,
mas a última subseção diz o que esta parte precisa deixar pronto para elas.

**Duas premissas que a spec assume**, porque depende delas:

- **Cada pessoa pertence a um grupo, irmã ou irmão, definido por onde ela
  foi cadastrada.** "Cadastrar irmão", na aba Irmãos, cria um irmão. O
  grupo **não é editável** no formulário: quem cadastrou alguém na aba
  errada desativa e cadastra de novo. Trocar de grupo arrastaria um
  histórico de duplas para quem não faz dupla, e é um caso raro demais para
  pagar esse desenho. Como o banco guarda isso é do backend (ver "Lacunas").
- **A migração deixa as seis partes prontas.** Leitura da Bíblia, de
  irmãos, com a ordem **antes de todas**; as quatro de hoje, de irmãs, na
  ordem que já têm; Discurso, de irmãos, depois delas; e Explicando suas
  crenças aberta aos **dois**, na mesma fila dos irmãos que o Discurso. Na
  primeira versão, eu deixava o dono abrir Explicando aos irmãos pela tela,
  para ela ensinar o gesto. Com a fila, isso deixa de ser possível: a fila
  compartilhada é uma ligação entre duas partes que a página não expõe, e
  Explicando precisa já nascer nela. É a consequência direta da regra ser
  garantida pelo sistema, e não lembrada pelo dono.

#### A navegação: quatro itens, e as partes no Início

**"Irmãos" entra como o terceiro item da barra, logo depois de "Irmãs".**
A barra passa a ter quatro destinos: Início, Irmãs, Irmãos, Registrar
semana.

```
├─────────────────────────────┤
│  (C)    (PP)    (P)    (Cal) │  ícone 24px; indicador atrás do ativo
│ Início  Irmãs  Irmãos Regis- │  rótulo --fs-100; quatro colunas iguais
│                       trar   │  (ver a nota de largura abaixo)
│                       semana │
└─────────────────────────────┘
  C = casa · PP = duas pessoas · P = uma pessoa · Cal = calendário
```

O "Regis-/trar" do desenho é só limite do ASCII: na tela, a palavra
**não** é hifenizada (`hyphens: manual`, o padrão), e é exatamente por isso
que a largura dela precisa ser conferida.

- **Irmãs antes de Irmãos**, porque Irmãs já mora na segunda posição e o
  polegar do dono já sabe onde ela fica. O custo, declarado: **Registrar
  semana sai da terceira posição para a quarta**, e nas primeiras visitas o
  polegar vai tocar em Irmãos procurando por ela. É um tropeço de uma ou
  duas vezes, e a alternativa — Irmãos no fim — separaria dois destinos que
  o dono pediu lado a lado.
- **Os ícones contam o domínio**: Irmãs com **duas pessoas**, Irmãos com
  **uma pessoa**. As palavras "Irmãs" e "Irmãos" diferem em duas letras, e
  dois ícones iguais lado a lado deixariam o rótulo sozinho para
  distingui-las. Duas pessoas e uma pessoa é o fato que mais separa os dois
  grupos no Mii — dupla e sozinho — e evita o caminho fácil e ruim dos
  ícones de gênero (saia, gravata), que estereotipam e não dizem nada sobre
  a escala. O rótulo continua sendo o sinal principal; o ícone é reforço.
- **A largura, e um número que não verifiquei.** Com quatro itens, cada
  coluna tem 80px numa tela de 320px. A palavra mais longa que não pode
  quebrar é "Registrar", e ela precisa caber inteira em 80px menos o
  respiro lateral, em `--fs-100` (14px) na fonte do sistema. Pela largura
  média da fonte, cabe com pouca folga; mas a largura real depende da fonte
  de cada aparelho, e por isso fica **a confirmar** no protótipo, em 320px,
  no Android e no iPhone. Com cinco itens (64px por coluna) eu já não
  esperaria que coubesse — e esse é um dos motivos da decisão seguinte.

**O Cadastro de partes não ganha item na barra. Ele mora no Início.**
*Decidido pelo dono em 01/10/2026.* Pesei três caminhos.

**A. Um quinto item, "Partes".** Sempre visível, o que é o argumento mais
forte deste documento a favor de qualquer coisa. Recusei por três razões. A
primeira é de frequência: o cadastro de partes é **configuração**. Com
Leitura e Discurso chegando pela migração, o dono talvez nem precise dele
no começo; vai usá-lo quando a apostila trouxer uma parte nova ou mudar o
nome de uma. Um lugar
permanente no pé de toda tela, para uma tarefa de duas vezes por ano, tira
espaço das tarefas de todo mês. A segunda é de largura: cinco colunas de
64px a 320px não comportam "Registrar" inteiro, e o rótulo não pode ser
truncado. A terceira é de vocabulário: "Partes" na barra, ao lado de
"Registrar semana", se lê como "as partes da semana", que é outra coisa — e
o rótulo longo, "Cadastro de partes", não cabe.

**B. Um link de dentro dos formulários de irmã e de irmão,** junto da lista
"Partes que pode fazer", que é onde a falta de uma parte é sentida. É o
lugar certo para **dizer** onde as partes se cadastram, e por isso o
formulário diz (ver abaixo). Mas um **link** ali tira a pessoa de um
formulário que ainda não foi salvo, e o que ela digitou se perde. Recusei
como entrada principal.

**C. Uma linha no Início, "Cadastro de partes".** O Início já é o ponto de
partida e a única seção que não é sobre uma coisa só. A página fica em
`/partes`, e no menu o item ativo é **Início**, pela regra de que a subtela
pertence à seção de onde veio; o link de volta é "‹ Início". **Foi a
escolhida.** O custo: quem procura "partes" olhando só a barra não acha, e
precisa abrir o Início. Para compensar, os formulários e a lista de irmãos
dizem em palavras onde ela fica, sem link que perca dado.

No Início, abaixo do cartão "Por onde começar", em todas as variações do
painel:

```
│ Cadastros                   │  h2, --fs-400
│ ┌─────────────────────────┐ │
│ │ Cadastro de partes    › │ │  --fs-300, --peso-forte; linha inteira é o alvo
│ │ As partes da reunião e  │ │  --fs-100, --cor-texto-suave
│ │ quem pode fazer cada uma│ │
│ └─────────────────────────┘ │
```

O título "Cadastros" e a linha no desenho das linhas da lista de irmãs
(64px no mínimo, seta `›`, fundo `--cor-primaria-suave` ao pressionar) não
são elemento novo: são a lista do Mii com um item só. Quando o conteúdo real
do painel for decidido e o cartão "Por onde começar" sair, esta linha fica.

**Quem só consulta também vê**, em modo de leitura. A regra que o front já
segue é "quem só consulta vê as telas, mas não as ações de alterar", e a
página de partes responde uma pergunta que interessa a essa conta: por que
tal irmão nunca aparece em tal parte. Não vejo motivo para uma exceção.

Os endereços novos, que entram na tabela de "Cada tela tem um endereço":

| Tela | Endereço | Item ativo |
| ---- | -------- | ---------- |
| Lista de irmãos | `/irmaos` | Irmãos |
| Cadastrar irmão | `/irmaos/novo` | Irmãos |
| Página do irmão | `/irmaos/<id>` | Irmãos |
| Editar irmão | `/irmaos/<id>/editar` | Irmãos |
| Cadastro de partes | `/partes` | Início |
| Cadastrar parte | `/partes/nova` | Início |
| Editar parte | `/partes/<id>/editar` | Início |

O título da aba segue o padrão: "Irmãos · Mii", "Cadastro de partes · Mii".

#### O Cadastro de partes: a lista

```
┌─────────────────────────────┐
│ ‹ Início                    │  link de volta, 44px de alvo
│ Cadastro de partes          │  h1
│ As partes que a reunião pode│  apoio, --cor-texto-suave
│ ter, e quem pode fazer cada │
│ uma.                        │
│ [    Cadastrar parte      ] │  primário, largura total
│                             │
│ ┌─────────────────────────┐ │
│ │ Leitura da Bíblia     › │ │  --fs-300, --peso-forte
│ │ Irmãos, sozinho         │ │  --fs-100, --cor-texto-suave
│ ├─────────────────────────┤ │
│ │ Iniciando conversas   › │ │
│ │ Irmãs, em dupla         │ │
│ ├─────────────────────────┤ │
│ │ Cultivando o interesse› │ │
│ │ Irmãs, em dupla         │ │
│ ├─────────────────────────┤ │
│ │ Explicando suas       › │ │
│ │ crenças                 │ │
│ │ Irmãs, em dupla, e      │ │
│ │ irmãos, sozinho         │ │
│ │ Para irmãos, anda junto │ │  terceira linha, --fs-100, --cor-texto-suave
│ │ com Discurso.           │ │
│ ├─────────────────────────┤ │
│ │ Fazendo discípulos    › │ │
│ │ Irmãs, em dupla         │ │
│ ├─────────────────────────┤ │
│ │ Discurso              › │ │
│ │ Irmãos, sozinho         │ │
│ │ Para irmãos, anda junto │ │
│ │ com Explicando suas     │ │
│ │ crenças.                │ │
│ └─────────────────────────┘ │
│                             │
│ ▸ Mostrar desativadas (1)   │  <details>, fechado
└─────────────────────────────┘
```

**A ordem só serve para listar, e é fixa.** Leitura da Bíblia vem sempre
primeiro, porque é a única parte com lugar fixo na semana (decisão do
dono); as outras vêm na ordem em que foram cadastradas — as quatro de hoje,
depois Discurso, depois as que o dono criar, sempre no fim. Não é a ordem da
reunião, porque a reunião não tem uma: ela muda de semana para semana e vem
do Hourglass, a cada vez, em Registrar semana. Uma ordem editável aqui
prometeria um controle que não serve para nada além desta lista, e por isso
não existe. E não é alfabética, como a das pessoas, por um motivo prático:
com seis a oito partes, ninguém procura uma pelo nome, e uma ordem que não
muda de uma visita para outra é a mais fácil de reconhecer.

**A terceira linha conta o que anda junto.** Quando uma parte divide a fila
dos irmãos com outra parte ativa, a linha diz com quem: "Para irmãos, anda
junto com Discurso." Pesei não mostrar — a fila é interna, e a página não a
deixa mudar — e recusei, por uma razão concreta: é aqui que a pergunta "por
que não consigo marcar só Discurso para o Irmão Alfa?" vai ser feita. Uma
regra que o sistema garante sem dizer em lugar nenhum é uma regra que
parece defeito. Ela aparece nas **duas** partes, com o mesmo texto, porque
quem abre qualquer uma delas precisa saber da outra. Leitura da Bíblia, que
está sozinha na fila dela, não ganha linha: "anda sozinha" não diz nada que
"Irmãos, sozinho" já não diga.

**A segunda linha diz para quem e como, numa frase só**: "Irmãs, em dupla",
"Irmãos, sozinho", "Irmãs, em dupla, e irmãos, sozinho". Pesei dizer só
"Irmãs", "Irmãos" ou "Os dois", que é mais curto, e recusei: o efeito que
mais muda o resto do sistema não é **quem**, é **como** — uma parte de irmão
tem um campo, uma de irmã tem dois. Escrito na lista, o dono aprende a
consequência da escolha antes de precisar dela na Parte 21. Na de três
grupos a linha quebra em duas no celular, e isso é permitido; truncar não é.

**Não mostro aqui quantas pessoas fazem cada parte.** Seria útil ("Podem
fazer: ninguém ainda" diria, numa parte recém-criada, que falta marcar os
irmãos), mas é uma conta nova no backend para uma página que se abre duas
vezes por ano, e o caso que ela resolveria já está coberto pelo aviso de
sucesso de "Cadastrar parte" e pela lista de irmãos (ver adiante). O número
aparece só onde ele muda uma decisão: no aviso de quando se tira um grupo de
uma parte.

**Cada linha inteira é o alvo** e abre a edição da parte — não há página da
parte, porque ela não tem o que mostrar além do próprio cadastro. O nome
acessível é "Discurso, irmãos, sozinho, para irmãos anda junto com
Explicando suas crenças, editar parte". O botão
**Cadastrar parte** fica no topo pelo mesmo motivo da lista de irmãs.

**As desativadas** ficam num `<details>` "Mostrar desativadas (N)" no fim,
com a etiqueta neutra **Desativada**, como as irmãs desativadas. É de lá que
se reativa.

**Quem só consulta** vê a lista inteira, sem o botão Cadastrar parte, e as
linhas **não são links** nem têm a seta: são texto. O apoio do cabeçalho é o
mesmo.

#### Cadastrar e editar uma parte

```
┌─────────────────────────────┐
│ ‹ Cadastro de partes        │
│ Cadastrar parte             │  h1
│                             │
│ Nome                        │
│ [                         ] │
│ Escreva como está no        │  apoio, --fs-100, --cor-texto-suave
│ Hourglass.                  │
│                             │
│ Quem pode fazer             │  <fieldset> + <legend>
│ ( ) Irmãs                   │  radio de 24px na linha de 48px
│     Em dupla: principal e   │  apoio da opção
│     ajudante.               │
│ ( ) Irmãos                  │
│     Sozinho.                │
│ ( ) Irmãs e irmãos          │
│     Em dupla quando for de  │
│     irmãs; sozinho quando   │
│     for de irmão.           │
│                             │
│ [      Salvar parte       ] │  primário
│ [        Cancelar         ] │  secundário
└─────────────────────────────┘
```

**O que a página permite, e o que não.** O princípio do `CLAUDE.md` é não
construir o que não é preciso, sem fechar o amanhã. Passei cada operação por
essa régua:

| Operação | Entra? | Por quê |
| -------- | ------ | ------- |
| Criar | **Sim** | Pedido do dono: a parte que a apostila trouxer nasce aqui. Leitura e Discurso não: vêm da migração. |
| "Quem pode fazer" | **Sim** | Pedido do dono; é a razão da página. |
| Renomear | **Sim** | Sem ele, um erro de digitação na criação só se corrige desativando e criando outra — e as marcações ficariam na errada. Criar sem poder corrigir é uma armadilha. Vale também para as partes da migração: o sistema reconhece a Leitura e o Discurso pelo registro, e não pelo nome. |
| Desativar e reativar | **Sim** | A coluna `ativo` já existe, e uma parte criada por engano ficaria para sempre em todos os formulários. É a mesma régua das irmãs: desativar tira de cena e nunca apaga. |
| Apagar | **Não** | O banco recusa apagar tipo em uso (`ON DELETE RESTRICT`), e uma regra "apaga se nunca foi usada, senão desativa" seria duas regras para decorar. Desativar resolve os dois casos. |
| Ordem | **Não** — decidido pelo dono | Só a Leitura tem lugar fixo, e ela já nasce primeiro; a ordem das outras vem do Hourglass a cada semana. Parte nova vai para o fim. |
| Fila dos irmãos | **Não, na Parte 20** | Vem da migração, e a página não a expõe. Parte nova aberta a irmãos ganha fila própria. Se um dia o dono quiser juntar partes numa fila nova, é um campo a mais neste formulário (ver "Lacunas"). |

**Uma regra só para todas as partes, inclusive as da migração.** A Leitura
e o Discurso podem ser renomeados, desativados e ter "quem pode fazer"
mudado, como qualquer outra. Travar os controles nessas duas seria uma
exceção a decorar e um controle que existe numa parte e some noutra; e
nenhuma dessas mudanças é irreversível. O que o sistema garante delas — a
Leitura primeiro, o Discurso junto de Explicando — não depende do nome nem
de controle nenhum desta tela.

**"Escreva como está no Hourglass."** O apoio do nome não é enfeite. O dono
copia do Hourglass as partes de cada semana, e um nome igual nos dois
sistemas é um nome que se acha no seletor sem pensar. A frase ensina isso
na única hora em que o nome é escolhido.

**"Quem pode fazer" é um grupo de três rádios, e não duas caixas de
seleção.** Duas caixas, "Irmãs" e "Irmãos", parecem mais naturais para "um,
outro ou os dois", e têm um quarto estado: nenhuma marcada, que é uma parte
que ninguém pode fazer. Com três rádios, esse estado **não existe** — não é
preciso validar nem explicar o que ele significa. E cada opção ganha espaço
para o seu apoio, que diz **como** a parte é feita: "Em dupla: principal e
ajudante.", "Sozinho.", "Em dupla quando for de irmãs; sozinho quando for de
irmão.". É o mesmo raciocínio da lista: o efeito vem escrito junto da
escolha. Ao criar, **nenhuma opção vem marcada**: o cadastro é deliberado,
como o das irmãs, e a validação diz "Escolha quem pode fazer esta parte.".

**Não há um campo "em dupla ou sozinho".** O formato sai do grupo: irmã faz
em dupla, irmão faz sozinho, sempre — é regra do dono, não preferência de
cada parte. Um campo separado convidaria a combinações que não existem
("irmãos, em dupla") e precisaria de uma tela inteira de explicação. O
`CLAUDE.md` pede para não fixar "dupla" como verdade imutável no **esquema**,
e isto não fixa: se um dia houver parte em dupla de irmãos, o campo entra
neste formulário, que é feito de campos empilhados. Hoje, seria futuro
construído antes da hora.

**Não há campo de ordem.** A primeira versão tinha um "Vem depois de", e o
dono o cortou: a ordem cadastrada só serve para listar. A parte nova vai
para o fim da lista, e a tela não diz isso, porque não há o que decidir.

**Editar** é a mesma tela, preenchida, com título "Editar Discurso" e botão
**Salvar alterações**. Três diferenças:

- abaixo do nome, o apoio ganha uma frase: "Escreva como está no Hourglass.
  **Mudar o nome muda também nas semanas já registradas.**" — porque é
  verdade (as semanas apontam para a parte, não para o nome) e porque é a
  pergunta que a pessoa faria antes de renomear;
- numa parte que divide a fila dos irmãos, o apoio do grupo "Quem pode
  fazer" diz, abaixo das opções: "Para irmãos, esta parte anda junto com
  Explicando suas crenças: quem faz uma faz a outra." É a terceira linha da
  lista, dita onde ela pesa — logo acima dos rádios que mexem nela;
- no fim, separado por `--esp-7` e uma divisória, o bloco **Desativar**,
  igual ao das irmãs: "Ela sai dos formulários e de Registrar semana. O
  histórico continua guardado e dá para reativar depois." e o botão
  secundário **Desativar Discurso**, sem diálogo de confirmação, porque é
  reversível. Numa parte desativada, o bloco vira **Reativar**, primário.

**Depois de salvar**, volta para a lista, com o aviso de sucesso no topo e a
linha destacada. Ao criar, o aviso diz o **próximo passo**, que é o que a
tela não mostra: "<Nome da parte> cadastrada. Para alguém poder fazê-la,
marque-a no cadastro de cada irmão." — "de cada irmã", "de cada irmã e de
cada irmão", conforme a escolha. Sem essa frase, o dono criaria a parte e
não entenderia por que ninguém pode fazê-la.

**Erros de validação, ao salvar**, no padrão do Mii (mensagem no campo,
`aria-invalid`, foco no primeiro com problema):

- "Informe o nome.";
- "Escolha quem pode fazer esta parte." — no `<fieldset>`, com
  `aria-describedby`;
- "Já existe uma parte com este nome." — ou, se a outra estiver desativada,
  "Já existe uma parte desativada com este nome. Para usá-la de novo,
  reative-a em Mostrar desativadas.".

O nome repetido é **erro**, e não aviso como no cadastro de pessoas, e a
diferença é a mesma das datas de ausência. Duas irmãs com o mesmo nome são
duas pessoas reais; duas partes com o mesmo nome são uma parte só
cadastrada duas vezes, e o seletor de Registrar semana mostraria dois itens
iguais sem como distinguir. Não é uma escolha do dono que o sistema
recusa; é um dado que não pode existir — e o banco já o recusa (`UNIQUE`).

**Erros ao salvar ou carregar** seguem a tabela das ausências, trocando o
objeto: "Sem conexão, e a parte não foi salva…", "Esta parte não existe
mais.", e assim por diante. O formulário continua preenchido, e o bloco de
erro aparece acima dos botões, com o foco.

#### Mudar "quem pode fazer" de uma parte em uso

**O caso.** O dono abre Iniciando conversas, que tem catorze irmãs marcadas
e dezenas de semanas registradas, e troca "Irmãs" por "Irmãos" — por
engano, ou porque a parte mudou de verdade. O que acontece?

**Acrescentar um grupo não custa nada**, e a tela não diz nada além do
apoio da opção. Irmãs para "Irmãs e irmãos" é exatamente o que o dono vai
fazer com Explicando suas crenças: as irmãs continuam marcadas, e os irmãos
passam a poder ser marcados.

**Tirar um grupo é o caso que pede cuidado**, e a decisão de fundo é sobre
o que acontece com as marcas de quem saiu. Pesei dois caminhos.

**Apagar as marcas** ("14 irmãs deixam de fazer esta parte") e pedir
confirmação, porque refazer catorze marcações à mão é o tipo de coisa que
não se desfaz com um toque.

**Guardar as marcas, adormecidas.** A marca de que a Irmã Alfa faz
Iniciando conversas continua no banco; ela só **deixa de valer** enquanto a
parte não for de irmãs. Se o dono voltar atrás, as catorze marcas voltam
sozinhas. É o mesmo comportamento que o formulário da irmã já tem com "Só
ajudante": desmarcar devolve as caixas como estavam.

**Recomendo guardar.** Com as marcas guardadas, a troca é **reversível**, e
a régua do Mii para o reversível é sinalizar sem perguntar: confirmação fica
para o irreversível, e o único ponto do sistema com diálogo continua sendo
"Apagar a semana". "Pode fazer" passa a ser derivado em tempo de leitura —
a marca **e** a parte ser do grupo da pessoa —, que é a mesma filosofia do
histórico: guardar o fato, derivar o resto.

**O que a tela faz.** Assim que um rádio que **tira** um grupo é marcado, e
só se houver gente desse grupo marcada para a parte, aparece abaixo do
grupo, em `--fs-200` e `--cor-texto`:

```
│ Quem pode fazer             │
│ ( ) Irmãs                   │
│ (•) Irmãos                  │
│ ( ) Irmãs e irmãos          │
│                             │
│ Hoje, 14 irmãs estão        │  --fs-200, --cor-texto; region role="status"
│ marcadas para esta parte.   │
│ Sem as irmãs, elas deixam de│
│ poder fazê-la. As marcas    │
│ ficam guardadas e voltam se │
│ as irmãs forem incluídas de │
│ novo. As semanas já         │
│ registradas não mudam.      │
```

Quatro frases, cada uma respondendo a uma pergunta que a pessoa faria: quem
é afetado e quantas (o número muda a decisão: catorze não é um), o que
acontece com elas, se dá para desfazer, e o que acontece com o histórico.
Texto comum, sem cor de severidade: não é regra afrouxada, é consequência
dita antes de ela acontecer. "Salvar alterações" grava sem pergunta. O
aviso de sucesso repete o essencial: "Alterações salvas. Iniciando conversas
agora é só de irmãos; as marcas das irmãs ficaram guardadas."

**As semanas já registradas não mudam, e as páginas mostram o histórico.**
Uma irmã que fez Iniciando conversas três vezes continua tendo feito, mesmo
que a parte agora seja só de irmãos. Por isso a regra das páginas é: **a
página mostra as partes do grupo da pessoa, e mais qualquer parte em que
ela tenha histórico**, esta com uma etiqueta neutra — "Agora só de irmãos",
"Agora só de irmãs" ou "Desativada". É o mesmo princípio da irmã desativada
que continua no grupo "Já foi ajudante": o histórico é um fato, e o
cadastro é o presente. Nos formulários, só as partes do grupo aparecem.

**Um cuidado que o backend precisa ter, e a tela depende dele:** salvar o
formulário de uma irmã ou de um irmão **só mexe nas partes que o formulário
mostra**. Se salvar regravasse a lista inteira de "pode fazer", a primeira
edição do nome de uma irmã apagaria, calada, a marca adormecida que o aviso
acabou de prometer guardar. Está em "Lacunas".

**O caso extremo**, tirar das irmãs a última parte que elas fazem, ou
desativá-la: o aviso ganha uma frase, "Nenhuma outra parte ativa é de
irmãs: sem esta, nenhuma irmã poderá ser principal.", e salva mesmo assim.
É improvável, e é exatamente o tipo de coisa que precisa ser dita.

**Numa parte que divide a fila dos irmãos**, mexer nos irmãos de uma mexe
na caixa que o formulário do irmão mostra para as duas. A régua é a mesma
— as marcas ficam guardadas, a tela diz antes, salva sem perguntar —, e o
aviso ganha a frase que conta o efeito na outra parte:

- **Tirar os irmãos de Explicando suas crenças:** "Hoje, 6 irmãos estão
  marcados para esta parte. Sem os irmãos, eles deixam de poder fazê-la, e
  continuam fazendo Discurso. No cadastro do irmão, a caixa passa a ser só
  'Discurso'. As marcas ficam guardadas e voltam se os irmãos forem
  incluídos de novo. As semanas já registradas não mudam."
- **Devolver os irmãos a Explicando**, com irmãos marcados para Discurso:
  "Para irmãos, esta parte anda junto com Discurso. Os 6 irmãos que fazem
  Discurso passam a poder fazer esta também." Aqui há aviso mesmo sendo um
  acréscimo, ao contrário do caso comum, porque o acréscimo **não é só o de
  abrir a porta**: ele marca gente sem que ninguém toque no cadastro dela,
  inclusive irmãos cadastrados enquanto Explicando estava fechada. É a
  regra do dono — quem faz Discurso faz Explicando — aplicada no único
  momento em que ela poderia ficar quebrada. Como o backend garante isso é
  dele (ver "Lacunas"); a tela só precisa dizer.

**Desativar** uma das duas tem o mesmo efeito de tirar os irmãos dela, e o
bloco Desativar ganha a mesma frase sobre a outra parte.

#### A lista de irmãos

```
┌─────────────────────────────┐
│ Irmãos                      │  h1
│ 8 ativos                    │  --fs-100, --cor-texto-suave
│ [    Cadastrar irmão      ] │  primário, largura total
│                             │
│ ┌─────────────────────────┐ │
│ │ Irmão Alfa            › │ │  --fs-300, --peso-forte
│ │ Leitura da Bíblia       │ │  --fs-100, --cor-texto-suave
│ ├─────────────────────────┤ │
│ │ Irmão Bravo           › │ │
│ │ Explicando suas crenças │ │
│ │ e Discurso              │ │
│ │ [Ausente até 12/10]     │ │  etiqueta neutra, só se ausente hoje
│ ├─────────────────────────┤ │
│ │ Irmão Charlie         › │ │
│ │ Leitura da Bíblia,      │ │
│ │ Explicando suas crenças │ │
│ │ e Discurso              │ │
│ └─────────────────────────┘ │
│                             │
│ ▸ Mostrar desativados (1)   │  <details>, fechado
└─────────────────────────────┘
```

**A segunda linha diz as partes que ele faz, pelo nome**, na ordem do
cadastro, unidas por vírgula e "e". Na lista de irmãs, a segunda linha é
"Principal e ajudante" ou "Só ajudante", porque é o que separa uma irmã da
outra. Entre irmãos, o que separa é **quais partes** — é assim que o próprio
dono os descreveu: "só Leitura", "só Discurso e Explicando", "os três".
A lista responde, sem abrir página, a pergunta que ele vai fazer ao montar
a semana.

**As filas não mudam esta linha.** Ela diz as partes, e não as filas, na
ordem do cadastro: "Leitura da Bíblia", "Explicando suas crenças e
Discurso", "Leitura da Bíblia, Explicando suas crenças e Discurso". Pesei
separar por fila com um ponto ("Leitura da Bíblia · Explicando suas crenças
e Discurso") e recusei: o texto é o mesmo nos dois jeitos, e um separador
diferente da vírgula pediria uma explicação que a lista não tem onde dar. Como
o sistema garante que Discurso e Explicando venham juntos, a linha nunca
mostra uma das duas sem a outra.

Pesei duas abreviações e recusei as duas. **"As três partes"** é curto, mas
deixa de ser verdade em silêncio no dia em que o dono criar uma quarta parte
para irmãos. **Contar** ("3 partes") obriga a abrir a página para saber
quais. Os nomes são sempre verdadeiros, e a linha que quebra em duas ou três
no celular é o preço; truncar continua proibido.

Ordem alfabética (`Intl.Collator('pt-BR')`), linha inteira como alvo, 64px
no mínimo, a etiqueta "Ausente até…" pela mesma regra da lista de irmãs, e
o nome acessível "Irmão Bravo, Explicando suas crenças e Discurso, ausente
até 12/10, abrir página". Os desativados ficam em "Mostrar desativados (N)",
com a etiqueta neutra **Desativado**. Para quem só consulta, as linhas
seguem a regra que vale hoje para as irmãs (ver "Lacunas").

**O plural e o gênero acompanham o grupo** em todos os textos: "8 ativos",
"Desativado", "Irmão Alfa cadastrado.", "Ele sai da escala". Parece óbvio, e
é o tipo de coisa que escapa quando o componente da lista de irmãs é
reaproveitado com uma troca de rótulo só.

**Um estado raro, mas possível: nenhuma parte é de irmãos.** Com Leitura,
Discurso e Explicando chegando pela migração, ele não acontece no primeiro
uso, como a primeira versão desta seção supunha. Mas acontece se o dono
desativar as três, ou tirar delas os irmãos, e então um formulário de irmão
abriria com a lista de partes vazia. Por isso, enquanto nenhuma parte ativa
for de irmãos, a lista ganha, para quem monta a escala, um cartão neutro
acima do botão:

```
│ ┌─────────────────────────┐ │  cartão --cor-superficie, borda --cor-borda
│ │ Ainda não há partes para│ │  --cor-texto
│ │ irmãos.                 │ │
│ │ Antes de cadastrar,     │ │  --cor-texto-suave
│ │ indique no Cadastro de  │ │
│ │ partes quais partes eles│ │
│ │ fazem.                  │ │
│ │ [Abrir o Cadastro de    │ │  secundário
│ │  partes]                │ │
│ └─────────────────────────┘ │
│ [    Cadastrar irmão      ] │  continua lá, operável
```

O botão **Cadastrar irmão não fica desabilitado** — controle apagado sem
motivo é o que este documento mais combate —, e o cartão vem antes dele
para ser lido antes. Este é o único lugar, além do Início, com um **link**
para o Cadastro de partes, e aqui o link é seguro: ninguém digitou nada
ainda.

**Estados**, como os da lista de irmãs: seis linhas-esqueleto ao carregar;
vazio com "Nenhum irmão cadastrado ainda." / "Cadastre o primeiro para que
ele possa receber partes."; erro com "Não foi possível carregar os irmãos.
Verifique a internet." e **Tentar de novo**.

#### O formulário do irmão

```
┌─────────────────────────────┐
│ ‹ Irmãos                    │
│ Cadastrar irmão             │  h1
│                             │
│ Nome                        │
│ [                         ] │
│                             │
│ Partes que pode fazer       │  <fieldset> + <legend>
│ [ ] Leitura da Bíblia       │  linha de 48px, caixa de 24px
│ [ ] Explicando suas crenças │  uma caixa só, rótulo em duas linhas
│     e Discurso              │
│     As duas andam juntas:   │  apoio da caixa, --fs-100, --cor-texto-suave
│     quem faz uma faz a      │
│     outra.                  │
│ Ele faz cada parte sozinho. │  apoio do grupo
│ Falta uma parte? Ela se     │
│ cadastra no Cadastro de     │
│ partes, no Início.          │
│                             │
│ [      Salvar irmão       ] │  primário
│ [        Cancelar         ] │  secundário
└─────────────────────────────┘
```

**É o formulário da irmã com duas coisas a menos e uma frase a mais.** Sai
"Só ajudante", que não tem sentido para quem faz tudo sozinho. Sai o "como
principal" da legenda: "Partes que pode fazer", porque não existe principal
sem ajudante. E entra o apoio, que diz o formato ("Ele faz cada parte
sozinho.") e **onde se resolve a falta de uma parte**, em texto e não em
link, pelo motivo da navegação: um link aqui perderia o nome digitado.

**Uma caixa por fila dos irmãos, e não por parte.** É a decisão do dono, e
ela é a forma mais barata de garantir uma regra: em vez de deixar marcar
Discurso sem Explicando e depois reclamar, a tela **não tem como** marcar
um sem o outro. Nada a validar, nada a avisar, nenhuma mensagem de erro
para escrever. Pesei as alternativas, para registrar por que esta é melhor:

- **Duas caixas, com uma marcando a outra sozinha.** Tocar em Discurso
  acenderia Explicando. É controle que mexe em outro controle sem o gesto
  da pessoa, e desmarcar Explicando com Discurso marcado precisaria de uma
  terceira regra (desmarca os dois? recusa?). Recusada.
- **Duas caixas, com aviso** quando só uma está marcada. É o "sinaliza,
  nunca bloqueia" do Mii — mas ele vale para **escolhas** do dono, e aqui o
  dono decidiu que não há escolha: é regra. Avisar seria deixar gravar
  um dado que o rodízio da Parte 22 não saberia tratar. Recusada.

**O rótulo é o nome das partes da fila**, unidos por "e", na ordem do
cadastro: "Explicando suas crenças e Discurso". O rótulo **não é digitado
em lugar nenhum**: sai das partes, e muda sozinho se uma for renomeada ou
deixar de ser de irmãos (aí a caixa vira "Discurso"). Uma fila com uma parte
só, como a da Leitura, é uma caixa com o nome dela, e não tem apoio.

**A caixa de duas partes tem apoio próprio:** "As duas andam juntas: quem
faz uma faz a outra." Não é aviso, é explicação — sem ela, a pessoa que
procura "Discurso" vê uma caixa de nome composto e pode achar que foi erro
de digitação. O apoio fica ligado à caixa por `aria-describedby`: o leitor
diz "Explicando suas crenças e Discurso, caixa de seleção, não marcada. As
duas andam juntas: quem faz uma faz a outra."

**As caixas são as filas com alguma parte ativa aberta a irmãos**, na ordem
da primeira parte de cada uma: Leitura da Bíblia, depois Explicando suas
crenças e Discurso. Nenhuma vem marcada.

**A validação** tem uma saída só, porque não há "Só ajudante" para
oferecer: "Informe o nome." e "Marque pelo menos uma parte.". Um irmão sem
parte nenhuma não teria o que fazer na escala; quem não está fazendo partes
por um tempo se desativa.

**O formulário não confere mais nada.** A regra do Discurso com Explicando
está garantida pela forma da caixa, e o backend recusa, por baixo, marcar
uma sem a outra (defesa em profundidade, como os `CHECK` do banco). Se o
backend recusar mesmo assim — só aconteceria com um pedido feito fora da
tela —, o erro é o genérico: "O servidor recusou as partes marcadas.
Recarregue a página e tente de novo."

**Sem nenhuma parte de irmãos**, o grupo mostra, no lugar das caixas,
"Nenhuma parte está cadastrada para irmãos ainda." e o botão secundário
**Abrir o Cadastro de partes**. Aqui o link aparece, ao preço do nome
digitado, porque sem partes o formulário não pode ser salvo de qualquer
jeito. Na prática, o cartão da lista já terá avisado antes.

**Editar e desativar** seguem a irmã: "Editar Irmão Alfa", **Salvar
alterações**, o bloco "Desativar" com "Ele sai da escala. O histórico
continua guardado e dá para reativar depois." e **Desativar Irmão Alfa**,
sem diálogo. A verificação de nome repetido entre pessoas, que é aviso e não
erro, vale como no cadastro das irmãs.

**Depois de salvar**, volta para a lista, com "Irmão Delta cadastrado." —
pela mesma razão da irmã: cadastrar costuma vir em sequência, e agora vai
vir de verdade, com todos os irmãos de uma vez.

**O formulário da irmã muda numa coisa só**: as caixas passam a ser as
partes ativas que são de irmãs, em vez de todas as partes. Leitura da
Bíblia e Discurso não aparecem para ela.

#### A página do irmão

```
┌─────────────────────────────┐
│ ‹ Irmãos                    │
│ Irmão Bravo                 │  h1
│ [Ausente até 12/10]         │  etiqueta neutra, só se ausente hoje
│ [         Editar          ] │  secundário
│                             │
│ Partes que pode fazer       │  h2, --fs-400
│ Leitura da Bíblia           │
│   Não faz esta parte        │  etiqueta neutra
│ Explicando suas crenças e   │  uma linha por fila, como no formulário
│ Discurso                    │
│                             │
│ ┌─────────────────────────┐ │
│ │ Ausências               │ │  a seção das ausências, igual
│ │ ...                     │ │
│ └─────────────────────────┘ │
└─────────────────────────────┘
```

**A página da Parte 20 tem só o que pode ter dado.** A página da irmã tem
"Última parte", "Partes como principal" com contagem, "Ausências" e
"Ajudantes". Para o irmão, "Ajudantes" não existe, por decisão do dono. E
"Última parte" e as contagens só terão dado quando a Parte 21 permitir
registrar parte de irmão — até lá, seriam seções eternamente vazias, com
frases explicando por que estão vazias. Por isso esta parte entrega o
cabeçalho, **"Partes que pode fazer"** e **"Ausências"**. A página é feita
de seções empilhadas, e a regra da navegação vale aqui: quando o dado
chegar, é uma seção a mais, e não uma página nova. O lugar delas já está
decidido para não ser inventado depois: "Última parte" no alto, como na
irmã, dizendo a parte em vez do papel ("quarta-feira, 21/10/2026 —
Discurso"); e a contagem à direita de cada linha de "Partes que pode fazer",
como na irmã.

**"Partes que pode fazer" tem uma linha por fila, como o formulário**, com
a etiqueta neutra "Não faz esta parte" nas que ele não faz, e não só as
marcadas. É a decisão da página da irmã, e pela mesma razão: uma parte
omitida faz perguntar se o sistema esqueceu. Uma linha por fila, e não por
parte, porque é a regra de "a mesma coisa mora no mesmo lugar" aplicada à
forma: o que se marca numa caixa se lê numa linha. Duas linhas,
"Explicando suas crenças" e "Discurso", cada uma podendo ter ou não a
etiqueta, sugeririam que elas se marcam separadas.

Partes em que ele tenha histórico e que deixaram de ser de irmãos aparecem
à parte, uma por linha, com "Agora só de irmãs", pela regra de "Mudar quem
pode fazer".

**A porta para a Parte 21.** Quando as contagens chegarem, elas são **por
parte** (quantos Discursos, quantas Explicando), e a linha da fila ganha,
abaixo do nome, uma sublinha por parte com o número à direita. A linha de
cima continua dizendo o que ele faz; as de baixo, quantas vezes. Não
desenhei mais do que isso, porque é a Parte 21 que vai saber o que a
contagem precisa dizer.

> **Completado em 01/10/2026, com a Parte 21.** "Última parte" entra no
> alto, antes de "Partes que pode fazer", e as contagens entram como
> previsto aqui, com um detalhe: na fila de uma parte só (a Leitura), o
> número fica na própria linha, sem sublinha. O texto da substituição e o
> apoio das ausências mudam. Ver "A página do irmão: última parte e
> contagens", em "Parte de irmão", dentro de "Registrar semana".

**Não há linha de apoio abaixo do nome.** Na irmã, ela diz "Principal e
ajudante" ou "Só ajudante"; no irmão, o equivalente seria a lista de
partes, que está logo abaixo, inteira.

**As ausências são a mesma seção**, com o mesmo comportamento, os mesmos
estados e o gênero ajustado ("Este irmão não existe mais."). **Uma frase
muda, e por honestidade:** o apoio do formulário e o estado vazio das
irmãs dizem "Nesse período, o Mii não a sugere.". Para o irmão, isso só
será verdade na Parte 22, quando existir sugestão para ele. Até lá, o
apoio é "Os dois dias contam. Não é preciso dizer o motivo." e o vazio é
"Nenhuma ausência marcada." / "Marque aqui os dias em que ele não pode
fazer parte.". A Parte 22 devolve a frase do efeito. Prometer um efeito
que não acontece ensinaria a desconfiar das outras frases.

> **Atualizado em 01/10/2026, com a Parte 21.** A ausência do irmão passa a
> ter um efeito, o aviso em Registrar semana, e a frase volta com ele:
> "Nesse período, o Mii avisa se ele for escolhido." Ver "Substituição e
> ausência no cartão do irmão".

#### O que a Parte 20 deixa pronto para as Partes 21 e 22

Nada disto é desenho das próximas partes; é o que esta precisa garantir para
elas não terem de desfazer nada.

- **Registrar semana não muda, e não vê os irmãos.** Na Parte 20, o seletor
  "Qual parte" mostra só as partes ativas que são de irmãs (inclusive
  Explicando, se for dos dois, tratada como dupla de irmãs); as seleções de
  principal e ajudante, a fila e a sugestão mostram **só irmãs**. Isto é
  essencial, e fácil de errar: a regra atual da seleção é "mostra todas as
  ativas, com Fora do cadastro à parte", e, sem esse cuidado, os irmãos
  recém-cadastrados entrariam no grupo "Fora do cadastro" de toda parte de
  irmã, com "não faz esta parte" — e a fila das irmãs ganharia oito irmãos
  que "nunca fizeram".

  > **Na Parte 21 (01/10/2026)**, "Qual parte" passa a mostrar todas as
  > partes ativas, e o cartão muda de forma pela parte escolhida. O cuidado
  > continua valendo nas duas direções: irmãos não entram nas seleções das
  > irmãs, irmãs não entram no campo do irmão, e a fila continua só das
  > irmãs. Ver "Parte de irmão", em "Registrar semana".
- **"Quem pode fazer" diz também o formato**, e é dele que a Parte 21 vai
  tirar se o cartão da parte tem um campo ou dois. Numa parte "Irmãs e
  irmãos", a escolha de qual dos dois, semana a semana, é da Parte 21.
- **As filas da Parte 22 já existem.** A fila dos irmãos de cada parte
  nasce na Parte 20 (pela migração, e fila própria para cada parte nova de
  irmãos), porque é dela que sai a caixa do formulário. A Parte 22 só
  precisa ordenar quem está em cada fila. Se um dia o dono quiser juntar
  partes numa fila nova, o lugar é um campo a mais no formulário da parte —
  não desenhado, e registrado em "Lacunas".
- **A Leitura da Bíblia é reconhecida pelo sistema**, e não pelo nome, para
  a Parte 21 poder pô-la sempre em primeiro na semana.
- **As ausências dos irmãos já ficam gravadas**, e a Parte 22 só precisa
  lê-las.

#### Ordem de foco e leitor de tela

- **Cadastro de partes:** "‹ Início", Cadastrar parte, as linhas na ordem do
  cadastro, o `<summary>` das desativadas.
- **Formulário da parte:** Nome, o grupo de rádios (o Tab entra na opção
  marcada, ou na primeira, e as setas trocam entre elas — comportamento
  nativo, que não se refaz à mão), Salvar, Cancelar e, na edição,
  Desativar.
- O `<fieldset>` "Quem pode fazer" tem `<legend>`, e o apoio de cada opção
  fica ligado ao rádio dela por `aria-describedby`: o leitor diz "Irmãos,
  botão de opção, 2 de 3, Sozinho.".
- **O aviso de quem perde a parte mora numa região `role="status"`** que
  existe sempre abaixo do grupo, vazia até ser preciso. Quem navega com as
  setas pelos rádios está com o foco no grupo, e não leria um texto que
  aparece abaixo dele; a região anuncia sem tirar o foco do lugar. Ela
  também fica ligada ao `<fieldset>` por `aria-describedby`.
- **Formulário do irmão:** Nome, as caixas (uma por fila), Salvar,
  Cancelar. O apoio do grupo, ligado ao `<fieldset>`; o apoio da caixa de
  duas partes, ligado à caixa.
- **Na lista do Cadastro de partes**, a terceira linha ("Para irmãos, anda
  junto com…") é texto da linha e entra no nome acessível; não precisa de
  mais nada.
- **Na barra**, os ícones têm `aria-hidden="true"`; o nome do item é o
  rótulo. Duas pessoas e uma pessoa são reforço para quem vê, e não
  informação a mais para quem ouve.

#### Contraste

Só um controle é novo, o **botão de opção**, e ele usa as cores da caixa de
seleção, já medidas: borda `--cor-borda-campo` em repouso, anel e ponto em
`--cor-primaria` quando marcado. O resto reusa papéis medidos. As linhas
estão em "Contraste dos elementos novos".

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
│ ┌─────────────────────────┐ │  cartão com <details>, fechado
│ │ ▸ Ver a fila do rodízio │ │  <summary>, alvo de 44px
│ └─────────────────────────┘ │  (abaixo de 64rem; acima, painel ao lado)
│                             │
│ ┌─────────────────────────┐ │  cartão por parte
│ │ Parte 1                 │ │  h2, --fs-300
│ │ Qual parte              │ │
│ │ [ Escolha a parte    ▾] │ │  <select>
│ │ Principal               │ │
│ │ [ Irmã Alfa · 1º na f▾] │ │  o campo fechado corta o fim do texto
│ │ Ajudante                │ │
│ │ [ Irmã Bravo · 2º na ▾] │ │
│ │ (!) Este par já         │ │  etiqueta, só quando o par
│ │     aconteceu antes     │ │  se repete nesta direção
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
não custa dependência. Com as cerca de 44 ativas de hoje, na ordem da fila
(ver "A posição nas seleções"), ele é suficiente. Se a lista crescer muito com os irmãos,
reavaliar.

**A ordem dos campos é tipo, principal, ajudante**, porque o tipo restringe a
principal: os requisitos dizem que a lista de partes da irmã "restringe de
verdade" e que "só ajudante" é regra dura. Mas essas regras valem para a
**sugestão automática** — os requisitos dizem que a irmã "nunca é
*sugerida*" —, e no piloto quem escolhe é o dono. Por isso a seleção de
principal **mostra todas as ativas, em dois grupos** (`<optgroup>`):

- **Pelo cadastro:** quem pode ser principal naquela parte.
- **Fora do cadastro:** quem é só ajudante ou não tem a parte marcada, com o
  motivo no próprio nome da opção — "Irmã Beta · só ajudante", "Irmã Teta ·
  não faz esta parte". *(O separador era " — "; passou a " · " em
  30/09/2026, junto com a posição na fila. Ver "A posição nas seleções".)*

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
o nome continua lá, com o sufixo "· já na Parte 1". Sumir com opções faz a
pessoa achar que o cadastro está errado; o sufixo explica. Se ela escolher
mesmo assim, o erro aparece ao salvar, no campo repetido: "Irmã Beta já está
na Parte 1. Ninguém faz duas partes na mesma reunião." Aqui não há o que
afrouxar: os requisitos dizem "sem exceção".

**Par repetido: agora avisa.** A primeira versão desta spec deixava o aviso
de fora, porque os requisitos põem as etiquetas para depois do piloto, e
registrava como observação que ele seria barato de mostrar. O dono decidiu
mostrá-lo (30/09/2026). O desenho está em "O aviso de par repetido", abaixo.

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
aconteceram poupa a pessoa de ir conferir. Salvar também muda a fila do
rodízio, e ela é recarregada — ver "A fila depois de salvar".

> **Atualizado em 01/10/2026, com a Parte 21.** O estado inicial passa a
> ser a Parte 1 com "Leitura da Bíblia" escolhida e a Parte 2 em branco, e
> o aviso diz "das irmãs", "dos irmãos" ou os dois, conforme o que foi
> gravado. Ver "A Leitura da Bíblia vem primeiro" e "O aviso de sucesso e o
> Apagar", em "Parte de irmão".
>
> **Atualizado em 02/10/2026.** Entre o cartão das filas e a Parte 1 entra
> o bloco recolhível "Contar as partes da semana": um contador por parte
> ativa e o botão "Montar os cartões", que só acrescenta. Ver "Contar as
> partes da semana", mais abaixo.

**Estado vazio:** com menos de duas irmãs ativas, o formulário não aparece.
No lugar: "Para registrar uma semana, cadastre as irmãs primeiro." e o botão
**Cadastrar irmã**.

#### A fila do rodízio

*(Acrescentado em 30/09/2026, com a parte 15.)*

> **Atualizado em 01/10/2026, com a Parte 21.** Com partes de irmão na
> mesma tela, o painel passa a se chamar **"Fila das irmãs"**, e o
> `<summary>`, "Ver a fila das irmãs". O conteúdo não muda: a fila sempre
> foi só das irmãs. Ver "Preencher, Outra sugestão e a fila, enquanto o Mii
> não sugere irmãos".
>
> **Atualizado em 01/10/2026, com a Parte 22.** O painel ganha as filas dos
> irmãos: duas seções recolhíveis, "Fila das irmãs" e "Filas dos irmãos",
> abertas uma de cada vez, nas duas larguras; o `<h2>` do painel largo
> volta a ser "Filas do rodízio". A linha ganha a marca "Já tem parte
> em…". Ver "O painel: duas seções, uma aberta por vez", em "O rodízio dos
> irmãos e a regra do mês".

**O problema.** O backend já sabe calcular a fila — `GET /api/fila` devolve
as ativas na ordem do rodízio, cada uma com a posição e a última parte. A
pergunta de desenho é onde ela mora. A primeira ideia foi o Início, e o dono
a recusou com um argumento que vale guardar, porque ele é um princípio geral
disfarçado de preferência: *"quando eu for registrar a semana, não vou
conseguir enxergar quem eu devo colocar"*. **A informação tem de estar onde a
decisão é tomada.** Uma fila no Início obrigaria a pessoa a ler, decorar três
ou quatro nomes, trocar de tela e torcer para lembrar — e o uso mensal é
justamente o que não deixa lembrar. Por isso a fila fica **dentro** de
Registrar semana.

**A forma muda com a largura, e o conteúdo não.**

A partir de **64rem** — o mesmo ponto em que a navegação vira menu lateral;
nenhum ponto de quebra novo —, a fila é um **painel ao lado do formulário**:

```
┌───────────┬──────────────────────────────────────────────────┐
│ menu      │ Registrar semana                                 │  h1 e apoio,
│ lateral   │ Copie do Hourglass as partes desta reunião.      │  largura toda
│           │                                                  │
│           │ ┌─ formulário ────────────┐  ┌─ Fila do rodízio ─┐│  <aside>, h2
│           │ │ Data da reunião         │  │ Quem nunca fez    ││  apoio
│           │ │ [ dd/mm/aaaa ]          │  │ vem primeiro; ... ││
│           │ │                         │  │───────────────────││
│           │ │ ┌ Parte 1 ────────────┐ │  │  1º Irmã Alfa     ││
│           │ │ │ ...                 │ │  │     nunca fez     ││
│           │ │ └─────────────────────┘ │  │───────────────────││
│           │ │ [ + Acrescentar parte ] │  │  2º Irmã Bravo    ││
│           │ │ [   Salvar semana     ] │  │     [Só ajudante] ││
│           │ └─────────────────────────┘  │     07/10 · ajud. ││  (o texto real
│           │                              │  ...        rola  ││  não abrevia)
│           │                              └───────────────────┘│
└───────────┴──────────────────────────────────────────────────┘
               até 38rem             --esp-6      18rem, fixo ao rolar
```

- Duas colunas: o formulário com até `38rem` (a largura de leitura
  confortável definida em "Mobile primeiro") e o painel com `18rem`,
  separados por `--esp-6`. É a única tela cujo conteúdo passa dos `48rem`
  das outras: vai até `58rem`. O painel tem largura fixa e o formulário é
  que cede — em exatamente 1024px, descontados o menu lateral e o recuo, ele
  fica com uns `27rem` (432px), o suficiente para um `<select>` de largura
  total. O título e o apoio da tela ficam acima das duas colunas, em largura
  total; o aviso de sucesso, o erro geral e "Apagar o registro" ficam na
  coluna do formulário, porque falam dele.
- O painel é um cartão (`--cor-superficie`, `--raio-3`, `--sombra-1`) que
  **fica parado enquanto a página rola** (`position: sticky`, a `--esp-4` do
  topo). Sem isso, na Parte 3 a pessoa já teria rolado o painel para fora da
  vista — e a fila existe para ser consultada no momento de escolher, não
  antes.
- A lista rola **dentro** do painel, que tem no máximo a altura da janela
  menos `--esp-4` em cima e embaixo. O título e a frase de apoio ficam fixos
  no alto do painel; só as linhas rolam.

Abaixo de 64rem, a fila fica **recolhida num `<details>`**, num cartão logo
depois do campo de data e **antes da Parte 1**, fechado de início:

```
┌─────────────────────────────┐
│ ▾ Ver a fila do rodízio     │  <summary>: --fs-200, --peso-medio,
│                             │  --cor-primaria-texto, 44px de alvo
│ Quem nunca fez vem primeiro;│  apoio: --fs-100, --cor-texto-suave
│ depois, quem fez há mais    │
│ tempo. No empate, ordem     │
│ alfabética.                 │
│─────────────────────────────│  divisória --cor-borda (decorativa)
│  1º  Irmã Alfa              │  posição + nome
│      nunca fez              │  última parte
│─────────────────────────────│
│  2º  Irmã Bravo             │
│      [Só ajudante]          │  etiqueta neutra
│      07/10 · ajudante       │
│─────────────────────────────│
│  3º  Irmã Charlie           │
│      23/09 · principal      │
│ ...                         │  todas as ativas, sem rolagem interna
└─────────────────────────────┘
```

**Por que recolhida no celular, e por que antes das partes.** Aberta, uma
lista de 44 linhas empurraria a Parte 1 para quase três telas abaixo — a
pessoa abriria Registrar semana e não veria o formulário. Recolhida, ela
custa uma linha e fica a um toque. E fica **antes** das partes porque é
lida antes de escolher: a sequência natural é abrir, olhar quem está no topo,
fechar e descer para as partes. `<details>` pelo mesmo motivo de "Mostrar
desativadas": teclado, estado anunciado e zero JavaScript, de fábrica. O
estado aberto ou fechado não é reiniciado ao salvar — ele não faz parte do
formulário.

**Por que sem rolagem interna no celular, ao contrário do painel.** Uma área
que rola dentro de uma página que rola é a armadilha clássica do toque: o
polegar começa a arrastar dentro da lista, ela chega ao fim, e ou a página
não se mexe (e parece travada) ou se mexe de repente. No painel largo isso
não acontece, porque o mouse e a roda sabem onde estão. No celular, a lista
cresce inteira, e a divisão de trabalho é outra: **o `<details>` serve para
ver o topo da fila; na hora de escolher, quem leva a fila é a própria
seleção** — as opções vêm na ordem da fila, e cada uma diz a posição da irmã
(ver "A posição nas seleções").

**Uma lista só na árvore de acessibilidade.** Painel e `<details>` não são
dois componentes desenhados ao mesmo tempo e escondidos alternadamente por
CSS; é a mesma lista, que a largura decide se vai dentro de um `<aside>` ou
de um `<details>`. Recomendo que o front decida por `matchMedia('(min-width:
64rem)')` e desenhe só um dos dois. Se preferir desenhar os dois e esconder
um por CSS, o escondido precisa estar em `display: none` — não em
`visibility`, nem fora da tela —, senão o leitor de tela lê a fila duas
vezes. É o mesmo raciocínio do "É o mesmo menu, não dois", da navegação.

**A linha da fila.** Cada linha tem duas partes:

- **Linha de cima:** a posição ("1º", "12º") em `--fs-200`, `--peso-forte`,
  `--cor-primaria-texto`, numa coluna de largura fixa (`3ch`) alinhada à
  direita, com `font-variant-numeric: tabular-nums` para os números não
  dançarem; depois, o nome em `--fs-200`, `--peso-medio`, `--cor-texto`; e,
  quando for o caso, a **etiqueta neutra "Só ajudante"** (a mesma de
  "Desativada": texto `--cor-texto-suave`, borda `--cor-borda-campo`,
  `--raio-1`), que quebra para baixo do nome se não couber.
- **Linha de baixo:** a última parte, em `--fs-100`, `--cor-texto-suave`,
  alinhada ao nome: "07/10 · principal", "23/09 · ajudante" ou "nunca fez".
  A data vai sem o ano quando é do ano corrente e **com** o ano quando não é
  ("07/10/2025 · principal") — uma data sem ano que é do ano passado parece
  recente e mente sobre a posição. *(30/09/2026: a parte em que ela foi
  substituta não conta aqui, e a linha não a menciona. Ver "A
  substituição".)*

Por que a posição em roxo e o nome em preto: a posição é o que a pessoa
procura primeiro ("quem é a 1ª?"), e a cor da marca a destaca sem precisar
de tamanho maior; o nome é o que ela lê em seguida. A etiqueta "Só ajudante"
é **neutra**, e não uma das três severidades, porque não é regra afrouxada:
é um fato do cadastro. E ela importa aqui porque a fila é uma só para os
dois papéis — a 1ª da fila pode ser alguém que só pode ser ajudante, e a
pessoa precisa ver isso antes de tentar colocá-la como principal.

**As linhas não são clicáveis.** Tocar em "Irmã Alfa" na fila não a coloca
na seleção. Seria prático, mas é funcionalidade nova — e, com 44 linhas,
seriam 44 paradas a mais de tabulação entre a data e a Parte 1. Fica
registrado como observação em "A confirmar com o dono". Como não são
clicáveis, as linhas não precisam dos 44px de alvo; o recuo vertical é
`--esp-2`, e as divisórias entre elas são `--cor-borda`, decorativas.

**A barra de volta não volta.** A versão antiga mostrava uma barra de
progresso da "volta" do rodízio. O conceito de ciclo saiu do modelo (ver o
`CLAUDE.md`), e desenhar a barra seria desenhar uma coisa que o sistema não
calcula mais. A frase de apoio no alto da fila explica a ordem em uma linha,
e é tudo o que a pessoa precisa saber para ler a lista: **"Quem nunca fez vem
primeiro; depois, quem fez há mais tempo. No empate, ordem alfabética."**

#### A fila em cada estado

**Todas empatadas.** É o estado de hoje: o histórico foi zerado, e as 44
estão como "nunca fez", em ordem alfabética. A lista aparece mesmo assim —
esconder seria bloquear sem dizer —, mas, quando **nenhuma** tiver última
parte, a frase de apoio ganha uma segunda frase: "Ainda não há semana
registrada, então todas estão empatadas. A fila se ordena conforme as
semanas forem salvas." Sem ela, a pessoa veria 44 linhas "nunca fez" e
concluiria que a fila está quebrada, ou que "1º" quer dizer alguma coisa
além de "primeira no alfabeto". É o padrão de estado vazio do Mii: dizer o
que está acontecendo e o que muda isso.

**Carregando.** A fila é pedida **junto** com as partes e as irmãs, mas **o
formulário não espera por ela**: assim que partes e irmãs chegam, o
formulário aparece e já funciona. Enquanto a fila não chega, o painel (ou o
conteúdo do `<details>`, se a pessoa abri-lo) mostra seis linhas-esqueleto no
formato das reais, como na lista de irmãs, com `aria-busy="true"` no
contêiner da lista e o texto "Carregando a fila…" visível só para leitor de
tela. As seleções aparecem em ordem alfabética e sem a posição, e passam à
ordem da fila quando ela chega (ver "A posição nas seleções"). Um formulário que esperasse a fila seria um formulário que para de
funcionar quando a parte opcional da tela falha — e a fila é apoio, não
condição.

**Erro ao carregar.** No lugar das linhas, o bloco de erro do login (fundo
`--cor-erro-fundo`, borda 1px `--cor-erro`, ícone de círculo, texto em
`--cor-texto`) com "Não foi possível carregar a fila. Você pode registrar a
semana mesmo assim." e um botão secundário **Tentar de novo**. No celular, o
rótulo do `<summary>` passa a "Ver a fila do rodízio (não carregou)", para
que a falha seja visível sem abrir. Três decisões aqui:

- **A segunda frase existe para tirar o medo.** "Não foi possível carregar"
  sozinha faz a pessoa pensar que a tela inteira falhou; dizer que o
  registro continua funcionando é a informação que ela precisa para seguir.
- **O foco não vai para o erro**, ao contrário da lista de irmãs. Lá, a
  lista é a tela; aqui, a pessoa pode estar no meio da Parte 2 quando a fila
  falhar, e arrancar o foco dela seria interromper a tarefa por causa de um
  apoio. Pelo mesmo motivo, nada de `role="alert"`.
- **Ao tentar de novo**, o esqueleto volta. Se der certo, o foco vai para o
  contêiner da lista (`tabindex="-1"`), porque o botão que tinha o foco
  deixou de existir e foco perdido volta ao topo do documento. Se falhar de
  novo, o bloco continua e o foco fica no botão.

**A fila de uma data.** *(Atualizado em 30/09/2026.)* A fila é pedida como
`GET /api/fila?sem=<data>`, que calcula a ordem **sem** o que estiver
gravado naquela data. O motivo é o de "Corrigir uma semana": salvar
substitui a semana inteira, então o que está gravado nela vai deixar de
existir, e uma fila que contasse com isso poria no fim justamente as irmãs
que a pessoa está reescolhendo. Ao reabrir a semana de 23/09, a fila mostra
a ordem como se 23/09 ainda estivesse por fazer — que é a pergunta que a
pessoa está respondendo. Numa data sem registro, `sem` não tira nada, e a
fila é a mesma de sempre. Sem data escolhida, o pedido vai sem `sem`.

**Quando a fila é pedida de novo.** Em três momentos, e sempre com a data
que estiver no campo naquele instante:

- **ao mudar a data**, assim que ela estiver completa (a mesma condição que
  dispara a conferência "esta data já tem registro?");
- **depois de "Salvar semana"** — as irmãs que acabaram de fazer parte vão
  para o fim — e **depois de "Apagar a semana"**. Nos dois casos o
  formulário volta ao início, com a data vazia, então o pedido vai sem `sem`;
- **em "Tentar de novo"**, depois de uma falha.

Se a data mudar de novo antes de a resposta chegar, **a resposta da data
anterior é descartada**; senão, a fila de 23/09 poderia chegar depois da de
30/09 e ficar na tela como se fosse a dela.

Enquanto a nova não chega, a lista antiga continua na tela com
`aria-busy="true"`, sem esqueleto: trocar 44 linhas por esqueleto e de volta
por uma fração de segundo seria um pisca sem informação. Mas, **se a recarga
falhar, a lista antiga sai** e entra o bloco de erro, com o texto "Não foi
possível atualizar a fila. Você pode registrar a semana mesmo assim." A razão
é que **uma fila errada é pior que fila nenhuma**: a pessoa confia nela para
escolher, e uma fila de antes do salvamento poria no topo justamente quem
acabou de fazer parte. As linhas trocam de lugar sem animação de
reordenação; a lista nova só esmaece para dentro, como "Lista carregada" no
catálogo de movimento. As seleções seguem a fila nova, na ordem e no texto
(ver "A posição nas seleções").

**Leitor de tela.**

- O painel é um `<aside aria-labelledby>` apontando para o seu `<h2>` "Fila
  do rodízio". `<aside>` é um marco (*landmark*) "complementar": quem usa
  leitor de tela pode pular direto para ele pela lista de marcos, sem
  atravessar o formulário. No DOM, o `<aside>` vem **depois** do formulário,
  que é a ordem visual (esquerda, depois direita).
- A área que rola dentro do painel leva `tabindex="0"`, para poder ser rolada
  pelo teclado — sem isso, no Safari, quem não usa mouse não alcança a 20ª
  linha. Ela recebe o anel de foco **interno** (`outline-offset: -3px`), pela
  mesma razão da lista de irmãs: o anel externo seria cortado pelo
  `overflow`.
- No celular, o `<summary>` é o que se anuncia: "Ver a fila do rodízio,
  recolhido" — o leitor diz o estado sozinho. Por isso **o texto do
  `<summary>` não muda ao abrir** ("Esconder a fila…"): o estado já é
  anunciado, e trocar o texto faria o leitor anunciar as duas coisas.
- A lista é um `<ol>` (a ordem é o conteúdo) com `role="list"` explícito,
  porque o Safari retira a semântica de lista de quem tem
  `list-style: none`. A posição visível ("1º") é o número; não se usa a
  numeração automática do `<ol>`, senão o leitor leria "1, 1º".
- O que cada linha deve **soar**: "1º, Irmã Alfa, nunca fez" e "2º, Irmã
  Bravo, só ajudante, última parte em 07/10, como ajudante". Para isso, o
  "·" visível fica `aria-hidden="true"` e as palavras "última parte em" e
  "como" entram como texto só para leitor de tela. Sem elas, "07/10
  ajudante" ouvido fora do contexto visual é um enigma.

#### A posição nas seleções

**O problema.** No celular, a fila está recolhida lá em cima, e a pessoa
está na Parte 3 com a seleção aberta. Ela precisa saber, ali, quem está na
frente. Por isso as duas seleções passam a seguir **a ordem da fila**, e
cada `<option>` ganha a posição e o papel da última vez — "Irmã Alfa · 3º
na fila · foi principal". O difícil não é acrescentar o texto: é que ele se
soma aos sufixos que já
existem, e o `<select>` nativo do celular mostra **texto corrido numa linha
só e corta o fim** — no campo fechado, a 360px de largura, cabem uns 30
caracteres; na lista aberta, um pouco mais.

**A regra: o nome primeiro, e depois os fatos em ordem de importância para a
decisão**, todos separados por " · ", cada um só quando se aplica:

| Ordem | O quê | Textos | Onde aparece |
| ----: | ----- | ------ | ------------ |
| 1 | Nome | "Irmã Alfa" | as duas seleções |
| 2 | Impedimento nesta reunião | "já na Parte 2", "principal desta parte" | "já na Parte N" nas duas; "principal desta parte" só na de ajudante |
| 3 | Fora do cadastro | "só ajudante", "não faz esta parte" (principal); "desativada" (ajudante) | como hoje |
| 4 | Posição | "3º na fila" | as duas, para as ativas, quando a fila carregou |
| 5 | Última vez | "foi principal", "foi ajudante", "nunca fez" | idem |

> **Atualizado em 30/09/2026, com as ausências.** Um fato novo entra em
> terceiro, "ausente até 12/10", entre o impedimento e o cadastro, e a
> tabela passa a ter seis posições. Ver "Na seleção de Registrar semana",
> em "Ausências".
>
> **Com a substituição (30/09/2026),** "foi principal" e "foi ajudante"
> seguem a fila: a parte em que a irmã foi substituta não conta, e nenhum
> fato novo entra na opção. Ver "A substituição".
>
> **Com a Parte 21 (01/10/2026),** o campo do irmão usa a mesma ordem de
> fatos, só com os que se aplicam (nome · impedimento · ausência ·
> cadastro), em ordem alfabética, porque os irmãos ainda não têm fila. Ver
> "As opções do campo do irmão", em "Parte de irmão".
>
> **Com a Parte 22 (01/10/2026),** entra um fato em quarto, "já tem parte
> em 21/10", depois da ausência e antes do cadastro, nas seleções das irmãs
> e no campo do irmão — a tabela passa a sete posições. O campo do irmão
> passa à ordem da fila da parte escolhida, com posição e "fez em 07/10".
> Ver "O fato na opção" e "As opções do campo do irmão seguem a fila", em
> "O rodízio dos irmãos e a regra do mês".

Exemplos, do mais curto ao mais longo:

- "Irmã Alfa · 3º na fila · foi ajudante"
- "Irmã Bravo · só ajudante · 1º na fila · nunca fez" *(principal, grupo
  Fora do cadastro)*
- "Irmã Charlie · já na Parte 1 · 5º na fila · foi principal"
- "Irmã Delta · principal desta parte · 2º na fila · foi principal"
  *(ajudante)*
- "Irmã Eco · desativada" *(uma desativada numa semana antiga reaberta: fora
  da fila, então sem posição)*

**Por que essa ordem.** Porque o corte é no fim, e o que vai para o fim é o
que pode ser perdido. O **impedimento** vem logo depois do nome porque vira
erro ao salvar — "ninguém faz duas partes na mesma reunião" é sem exceção —,
e é o único fato da lista que custa um retrabalho se passar despercebido. O
**cadastro** vem em seguida: é regra dura para a sugestão, mas aqui é
aceito, e o grupo "Fora do cadastro" já o antecipa. **Posição e última vez**
vão por último não por serem menos importantes para o dono — são a razão
desta mudança —, mas porque são as que têm **reserva**: a posição já está
dita pela própria ordem da lista, e a última vez está inteira na fila. Se o
celular cortar "· foi principal", nada se perde de verdade. Nenhum dos três
primeiros fatos tem essa reserva.

**E por que o nome continua na frente, agora que a lista é lida pela
fila.** Com as opções em ordem de fila, seria natural começar pela posição,
como no painel: "1º · Irmã Alfa · …". Pesei a alternativa e mantive o nome
primeiro, por quatro razões:

1. **O atalho do teclado.** No computador, digitar as primeiras letras com a
   seleção focada pula para a opção que **começa** com elas. Com a ordem da
   fila, a lista deixou de ser alfabética, e esse atalho passou a ser o
   único jeito rápido de achar um nome específico sem percorrer 44 — o caso
   de toda semana copiada do Hourglass. Uma opção que começa por "1º" mata
   o atalho: digitar "I" não acha ninguém.
2. **A posição já está dita pela ordem.** Na lista aberta, quem está no topo
   é a 1ª; o número repete o que a posição na tela já mostra. Ele vale como
   confirmação e para comparar entre os grupos — "Fora do cadastro" tem a
   sua própria sequência, e é o número que diz que a 2ª da fila está lá
   —, e para as duas coisas basta que ele exista, não que venha primeiro.
3. **O campo fechado responde "quem".** Depois de escolher, o campo fechado
   mostra o começo do texto. "Irmã Alfa · 3º na…" diz quem foi escolhida;
   "3º · Irmã Alfa · …" gasta os primeiros caracteres, que são os únicos
   garantidos no celular, com um número.
4. **O leitor de tela já anuncia a posição na lista** ("3 de 46", contando o
   "Escolha a principal" e os títulos dos grupos). Começar a opção por "3º"
   faria a pessoa ouvir dois números diferentes antes do nome. Com o nome
   primeiro, ela ouve quem é, e depois onde está na fila.

A alternativa tem uma vantagem real, que fica registrada: no seletor
aberto, uma coluna de números à esquerda seria mais fácil de varrer. Mas o
`<select>` nativo não alinha colunas — é texto corrido —, e os números de
larguras diferentes ("2º" e "12º") nem se alinhariam.

**Por que "foi principal" sem a data.** A data custaria mais sete caracteres
que o celular cortaria de qualquer jeito, e o papel é o que decide a
alternância. A data completa está na fila.

**Por que um separador só.** A versão anterior usava " — " antes do primeiro
sufixo e ", " entre os seguintes. Com cinco fatos possíveis, isso viraria
três gramáticas numa linha. Com " · " entre tudo, o rótulo é uma fila de
fatos em ordem fixa, e a pessoa aprende a ler o segundo item como "o que
impede" e o penúltimo como "a posição" sem pensar.

**A ordem das opções é a da fila.** *(Decidido pelo dono em 30/09/2026.)*
Vale para as duas seleções e **dentro de cada `<optgroup>`** ("Pelo
cadastro", "Fora do cadastro", "Desativada"), que continuam como estão: os
grupos separam pelo cadastro, e dentro de cada um a ordem é a da fila. Na
seleção de principal, por exemplo, "Pelo cadastro" pode começar pela 1ª e
seguir com a 3ª e a 4ª, enquanto a 2ª, que é só ajudante, abre "Fora do
cadastro". Quem não está na fila — a desativada de uma semana antiga
reaberta — vai no fim do seu grupo.

O motivo é o que o dono deu para trazer a fila para esta tela: ele escolhe
olhando a fila. Com as opções nessa ordem, **o topo do seletor é a
recomendação**, e no celular — onde a fila está recolhida lá em cima e o
seletor mostra de cinco a sete nomes por vez — os nomes que aparecem
primeiro são exatamente os que ele procura. A alternativa recusada, a ordem
alfabética, era melhor para achar um nome já decidido e estável de um mês
para o outro. O custo da escolha fica declarado: a ordem muda a cada semana
salva, e achar um nome específico passa a depender do atalho de teclado no
computador e de percorrer a lista no celular. É por isso que o nome
continua na frente do texto.

**Sem fila, ordem alfabética.** Enquanto a fila carrega, ou se ela falhou,
as opções ficam em ordem alfabética (`Intl.Collator('pt-BR')`, como a lista
de irmãs), **sem posição e sem última vez** — só os fatos 1 a 3 —, e a
seleção funciona igual. Uma ordem que não fosse nenhuma das duas não
significaria nada; a alfabética é a única que a pessoa reconhece sem
explicação. Nenhum texto de "carregando" dentro da opção: a ausência de "na
fila" em todas elas é evidente, e o motivo está no painel ou no `<summary>`.

**A troca de ordem quando a fila chega.** A lista pode mudar de ordem por
baixo da pessoa: a fila chega depois das irmãs, ou é pedida de novo porque
a data mudou. O que fica garantido é que **a escolha nunca muda**: a opção
marcada é identificada pelo valor, não pela posição, e continua marcada em
qualquer ordem. O que pode incomodar é a lista **aberta** no instante da
troca. No computador, a lista suspensa se redesenha e o item destacado pode
pular de lugar; no celular, os seletores nativos costumam mostrar a lista
como estava ao abrir e só refletir a nova ordem na próxima vez — isso fica
**a confirmar** no Android e no iPhone. Na prática, a janela é curta: a fila
é pedida junto com as irmãs e chega quase ao mesmo tempo, e ao mudar a data
a pessoa está no campo de data, não numa seleção. Por isso a spec **aceita**
a troca, sem mecanismo para adiá-la. Se no uso ela incomodar, o remédio
conhecido é não reordenar uma seleção enquanto ela estiver com o foco, e
aplicar a ordem nova quando o foco sair.

**Leitor de tela: a posição entra no nome acessível, e deve entrar.** O
nome acessível de uma `<option>` é o próprio texto dela, então a posição
entra sozinha — e é o que se quer: quem ouve precisa da mesma informação que
quem vê. Não se usa `aria-label` na opção com um texto diferente do visível;
além de duplicar trabalho, quebraria o controle por voz, que procura
exatamente o texto que está na tela. Dois pontos de pronúncia ficam **a
confirmar** com teste no TalkBack e no VoiceOver: se o "·" é lido em voz
alta (como "ponto" ou "ponto médio") e se "3º" é lido "terceiro". Uma
`<option>` só tem texto puro — não aceita um trecho escondido só para o
leitor, como a linha da fila aceita —, então, se o "·" atrapalhar, a troca
por vírgula vale para todos, e não só para quem ouve.

#### O aviso de par repetido

**O problema.** A regra 1 é a mais forte do rodízio: nunca repetir o par na
mesma direção. Em Registrar semana, quem escolhe é o dono, e o princípio do
`CLAUDE.md` diz que a escolha dele é aceita — mas também diz que o sistema
**sinaliza**. Quando a principal e a ajudante escolhidas numa parte já
fizeram esse par **nesta direção** antes (Irmã Alfa principal com Irmã
Bravo ajudante; Irmã Bravo principal com Irmã Alfa não conta), aparece a
etiqueta **"Este par já aconteceu antes"**. Ela nunca bloqueia: "Salvar
semana" grava do mesmo jeito, sem pergunta.

**A severidade é "Regra forte cedeu"**: vermelho, ícone de círculo com "!",
como na tabela das severidades. Vale explicar por que isso não contradiz a
regra de que "escolha do usuário não é um problema e não deve parecer um".
A cor diz **qual regra cedeu**, não **quem errou**: a etiqueta fala do par,
não da pessoa que escolheu. E a regra que cedeu é a mais forte que o sistema
tem. Pintar isso de roxo ("escolha manual") esconderia justamente a
diferença entre uma troca qualquer e uma repetição de par. Pela mesma
razão, "Trocado por você" **não aparece** nesta tela: aqui toda escolha é
manual, e uma etiqueta presente em todas as partes não informa nada.

> **Atualizado em 30/09/2026, com a parte 16.** Com a sugestão, nem toda
> escolha é manual, e "Trocado por você" passa a existir aqui, mas **só**
> numa parte que recebeu sugestão e foi trocada pelo dono. O raciocínio de
> cima continua valendo: numa parte escolhida à mão desde o início ela não
> aparece. Ver "Trocado por você", em "A sugestão de duplas".

**Onde fica: logo abaixo do campo Ajudante**, a `--esp-2` dele, e antes de
"Remover a Parte N". Três motivos. O par só existe quando os dois nomes
estão escolhidos, e a ordem do cartão é principal, depois ajudante — então a
etiqueta nasce exatamente onde o olho e o polegar estão no momento em que o
par se completa. Ela fica **dentro** da `<section>` da parte, que é o que
liga a etiqueta à dupla na estrutura, como pede a spec da etiqueta. E fica
fora de qualquer um dos dois campos em particular, porque não é erro de
nenhum deles: é um fato dos dois juntos. Por isso também **nenhum campo
ganha `aria-invalid`** nem borda de erro — a etiqueta é informação, e erro é
outra coisa.

**Quando muda.** A etiqueta é recalculada a cada troca de principal ou de
ajudante daquela parte, e em todas as partes quando os pares chegam para
uma data nova; trocar o tipo da parte não a afeta, porque o par não depende
do tipo.

- **O par deixou de se repetir** (qualquer um dos dois nomes trocado, ou
  apagado): a etiqueta **some na hora**, sem animação — pela regra do
  catálogo de movimento, o que sai não anima.
- **O par passou a se repetir:** ela esmaece para dentro em
  `--duracao-curta`, com a curva de entrada, como o texto do "Só ajudante"
  no cadastro. Esmaecer não é movimento, então continua com movimento
  reduzido.
- **Principal e ajudante iguais:** não há etiqueta. Aquilo não é um par, é o
  erro "A ajudante precisa ser outra pessoa", que aparece ao salvar.
- **Enquanto os pares carregam** (ver abaixo de onde vem o dado): nada
  aparece. Nenhum spinner para uma espera que dura uma fração de segundo.
- **Se o pedido dos pares falhar:** em cada parte com os dois nomes
  escolhidos, no lugar da etiqueta, uma linha neutra em `--fs-100`,
  `--cor-texto-suave`, sem ícone: "Não foi possível conferir se este par já
  aconteceu." A razão é que **a ausência de aviso precisa querer dizer
  "conferi e está tudo bem"**, e não "não consegui conferir". Uma
  conferência que falha em silêncio transforma a falta de etiqueta numa
  mentira. A próxima troca de nome ou de data pede os pares de novo.
- **Depois de salvar**, o formulário volta ao início e a etiqueta sai com
  ele. Os pares são pedidos de novo, porque a semana salva acabou de criar
  pares novos.

**De onde vem o dado.** *(Atualizado em 30/09/2026.)*
`GET /api/pares?sem=<data>` devolve os pares já feitos, cada um com
`principal_id` e `ajudante_id` — a direção certa, somando o histórico
registrado no Mii com o importado do Notion —, **sem os da data em
edição**. A etiqueta acende quando o par da parte, nessa direção, está na
lista. Os pares são pedidos nos mesmos momentos que a fila e com a mesma
data (ver "Quando a fila é pedida de novo"): ao mudar a data, depois de
salvar ou apagar, e sem `sem` quando não há data. A resposta de uma data
anterior é descartada, como na fila.

O `sem` resolve o caso que parecia sem saída: **a semana reaberta.** Ao
reabrir 23/09, as partes gravadas voltam para a tela, e o par de cada uma
está, claro, no histórico — de 23/09. Sem excluir a data, a etiqueta
acenderia em toda parte reaberta, dizendo que o par "já aconteceu antes"
quando ele só aconteceu **nesta** semana, e uma etiqueta que aparece em tudo
é uma etiqueta que a pessoa aprende a ignorar. Com `sem=2026-09-23`, o que
está gravado nessa data não conta — salvar vai substituí-lo —, e a etiqueta
só acende se o par aconteceu em **outra** semana ou no Notion.

**Leitor de tela.** Aqui a etiqueta aparece **em resposta a uma escolha**
da pessoa, e ela precisa saber que a escolha teve consequência — senão quem
não vê a tela escolhe, segue, e nunca descobre. Por isso:

- a etiqueta fica dentro de um contêiner com `role="status"` que **existe
  sempre** no cartão, vazio quando não há aviso, e o texto entra nele. É o
  mesmo padrão já usado na situação da data: uma região que nasce com o
  conteúdo costuma não ser lida;
- quando a etiqueta existe, as duas seleções da parte apontam para ela por
  `aria-describedby` (depois da mensagem de erro, se houver), para que ela
  seja ouvida de novo ao voltar a qualquer um dos dois campos;
- o ícone é `aria-hidden="true"`; o texto diz tudo.

Isso parece contradizer a spec da etiqueta, que proíbe `role="alert"`, e não
contradiz. Lá, as etiquetas nascem em lote quando a sugestão preenche a
semana inteira, e um anúncio por dupla atropelaria a leitura. Aqui nasce uma
por vez, depois de um gesto da própria pessoa, e o anúncio é **educado**
(`status`), não urgente (`alert`): ele espera o leitor terminar o que está
dizendo.

> **Atualizado em 30/09/2026, com a parte 16.** Com a sugestão, as etiquetas
> passam a poder nascer em lote dentro desta tela, e o texto visível da
> etiqueta sai da região `role="status"`: ela vira uma lista comum, e o
> anúncio passa para uma região própria, só para leitor de tela. O efeito
> para quem troca um nome à mão é o mesmo de antes. O desenho está em
> "Leitor de tela na sugestão", abaixo.

#### A sugestão de duplas

*(Acrescentado em 30/09/2026, com a parte 16.)*

**O problema.** Até aqui, Registrar semana punha a fila à vista e deixava a
escolha inteira com o dono. A parte 16 traz o que o `CLAUDE.md` chama de
"Montar a semana": o sistema **propõe** as duplas. O dono decidiu que isso
**não vira uma tela nova**. Registrar semana ganha um botão **Preencher** e,
em cada parte, **Outra sugestão**.

Vale guardar por que essa é a decisão certa, porque ela é um princípio geral
disfarçado de economia. As duas telas fariam a mesma coisa: uma data,
partes, principal e ajudante, e um botão que grava. Só mudaria de onde vêm
os nomes. Com duas telas para a mesma tarefa, o usuário mensal teria de
lembrar qual das duas abrir, e as regras que já existem aqui (reabrir a
semana, o par repetido, ninguém em duas partes) teriam de ser mantidas em
dobro, com o risco de uma divergir da outra. E Registrar semana **já é um
rascunho**: nada é gravado até o botão final. É o lugar exato onde uma
sugestão entra sem risco. Sugerir não grava, e tudo o que o sistema puser
ali o dono pode trocar.

Como fica o fim do formulário no celular, depois de um Preencher:

```
┌─────────────────────────────┐
│ ┌─────────────────────────┐ │
│ │ Parte 2                 │ │  h2
│ │ Qual parte              │ │
│ │ [ Tipo escolhido     ▾] │ │
│ │ Principal               │ │
│ │ [ Irmã Charlie · 3º n▾] │ │  fundo --cor-primaria-suave por 1s,
│ │ Ajudante                │ │  depois volta (ver "Parte sugerida
│ │ [ Irmã Delta · 5º na ▾] │ │  ou escolhida à mão")
│ │                         │ │  ← --esp-2
│ │ (!) Este par já         │ │  etiquetas, em lista,
│ │     aconteceu antes     │ │  na ordem de severidade
│ │ /!\ Fora da ordem do    │ │
│ │     rodízio             │ │
│ │                         │ │  ← --esp-4
│ │ [   Outra sugestão    ] │ │  secundário, só com a dupla completa
│ │ Remover a Parte 2       │ │  botão de texto, só se houver 2+
│ └─────────────────────────┘ │
│                             │
│ [   + Acrescentar parte   ] │  secundário
│ [        Preencher        ] │  secundário, --esp-3 abaixo do anterior
│ Sugere duplas para o que    │  apoio, --fs-100, --cor-texto-suave
│ estiver em branco. O que    │
│ você já escolheu fica.      │
│ Sugestões para as partes    │  região role="status", vazia até
│ 2 e 3. A Parte 2 tem        │  Preencher responder
│ observações.                │
│                             │  ← --esp-7
│ [     Salvar semana       ] │  primário
└─────────────────────────────┘
```

#### O botão final continua "Salvar semana"

O `CLAUDE.md` descreve o fluxo com o botão *Confirmar semana*. Pesei a troca
e **recomendo manter "Salvar semana"**, por um motivo concreto: esta tela faz
três coisas, e só uma delas é confirmar uma proposta.

- **Registrar uma semana passada**, copiada do Hourglass, sem sugestão
  nenhuma. Não há o que "confirmar": o dono está anotando o que aconteceu.
- **Corrigir uma semana gravada**, depois de reabri-la pela data. "Confirmar"
  soaria como aceitar algo que o sistema propôs, quando é o contrário: o dono
  está consertando.
- **Aceitar as duplas sugeridas**, o caso novo. Aqui "Confirmar" caberia.

Um rótulo tem de ser verdadeiro nos três casos, e "Salvar" é, porque nomeia
o **efeito** (grava), não a **intenção** (aceitar). Nomear pelo efeito é a
regra mais segura para quem usa a tela uma vez por mês: ela diz o que vai
acontecer ao tocar, e não pede que a pessoa se reconheça numa intenção. Há
também um custo de troca: o botão, o "Salvando…" e o aviso "Semana …
registrada" já existem e já foram aprendidos, e trocar o nome do botão de uma
tarefa que não mudou é desaprender por nada.

O `CLAUDE.md` precisa ser atualizado nesse ponto e no nome "Montar a semana".
Não é arquivo que eu edite; ficou em "Lacunas".

#### Preencher

**O que preenche.** Só o que está em branco, e **o que o dono escolheu
fica** (decisão dele). Em cada parte:

| A parte tem | Preencher faz |
| ----------- | ------------- |
| principal e ajudante | nada; a parte fica como está |
| só a principal | sugere a ajudante |
| só a ajudante | sugere a principal |
| nenhuma das duas | sugere a dupla |

As irmãs e os pares já escolhidos à mão **contam**: quem está na Parte 1 não é
sugerida na Parte 3, e o par que já está na tela não é sugerido de novo. Para
o dono, isso significa que Preencher pode ser usado **no meio** do trabalho,
não só no começo: escolher de propósito as duas partes que ele já tem em
mente e deixar o sistema completar o resto é um uso previsto.

**A frase de apoio embaixo do botão** existe por causa dessa regra:
"Sugere duplas para o que estiver em branco. O que você já escolheu fica." O
rótulo continua **Preencher**, que é o nome que o dono deu, e a frase ensina o
que ele não diz. Sem ela, a primeira reação ao botão, num sistema usado doze
vezes por ano, seria o medo de apagar as escolhas feitas, e a pessoa
esvaziaria as partes antes de tocar, ou não tocaria. A frase fica ligada ao
botão por `aria-describedby`, para quem usa leitor de tela ouvir a mesma
garantia.

**O que Preencher precisa: a data e o tipo de cada parte a preencher.** A
data, porque a sugestão tira do histórico o que estiver gravado nela (como a
fila e os pares). O tipo, porque ele restringe a principal: a sugestão nunca
propõe como principal quem é só ajudante ou quem não faz aquela parte. Uma
parte **completa** não precisa de tipo para Preencher, porque ele não mexe
nela (Salvar vai pedir, como hoje).

Quando falta um deles, **nada é preenchido**, e a tela responde como Salvar
responde: a mensagem no campo, `aria-invalid`, e o foco no primeiro campo com
problema, na ordem da tela.

- Data: "Informe a data da reunião. A sugestão depende dela."
- Tipo: "Escolha qual é a parte. A sugestão depende dela."

A segunda frase é o que distingue estas mensagens das de Salvar, e ela existe
para responder à pergunta que a pessoa vai fazer: *por que preciso escolher a
parte, se quero que o sistema escolha?*

Pesei a alternativa de **preencher o que dá** (as partes que têm tipo) e
marcar só as que não têm. Ela poupa um toque, e a regra "mantém o que já
está" até a torna coerente: escolhido o tipo que faltava, um segundo
Preencher completaria só aquela. Recomendo **tudo ou nada** mesmo assim,
por três razões. É o mesmo comportamento de Salvar, e a pessoa aprende uma
regra só: falta algo, o foco vai até lá. O resultado parcial obrigaria a
tela a fazer duas coisas numa resposta (preencher umas partes e acusar
erro nas outras), e o foco não teria destino claro. E há um efeito que o
parcial esconde: as partes preenchidas primeiro ocupam irmãs de que a parte
esquecida talvez precisasse mais, porque o tipo dela restringe a principal.
Fica em "A confirmar com o dono".

**Enquanto a data é conferida, e se a conferência falhou.** Uma data que já
tem registro **reabre a semana**, e as partes gravadas substituem as da tela.
Se Preencher respondesse antes dessa conferência terminar, as sugestões
podiam chegar e ser atropeladas um instante depois pela semana gravada. Por
isso Preencher segue as mesmas duas regras de Salvar, com a mensagem na
região ao lado do botão (ver "A região ao lado de Preencher"):

- conferindo: "Ainda conferindo se esta data já tem registro. Tente de novo
  em instantes.";
- a conferência falhou: 'Não foi possível conferir se esta data já tem
  registro. Use "Tentar de novo" ao lado da data antes de preencher.'

**Quando não há o que preencher**, como numa semana reaberta, em que todas
as partes vêm completas, a região diz: "Nada a preencher: todas as partes já
têm principal e ajudante. Para trocar uma dupla, use Outra sugestão nela." O
botão **não some nem se apaga** nesse caso. É a regra do estado
desabilitado: um botão apagado não explica nada, e o toque que responde com
uma frase ensina onde está o que a pessoa procura.

**Quando uma parte fica sem sugestão.** O backend não trava nem inventa:
no beco sem saída ele cede regras e sinaliza. Mas pode haver parte **sem
nenhuma** candidata (nenhuma ativa faz aquele tipo, por exemplo). Nesse caso
a parte fica como estava, com os campos em branco, e o cartão ganha a linha
neutra "O Mii não encontrou dupla para esta parte. Escolha as irmãs à mão."
Se o backend pode ou não devolver "sem sugestão" também no Preencher é
**a confirmar** com o contrato da API (ver "Lacunas"); a spec cobre o caso
para ele não ser inventado na hora.

**A sugestão olha o histórico inteiro, inclusive o que vem depois da data;
só a data em edição fica de fora** (decisão do dono). Para a interface, a
consequência é boa: fila, pares e sugestão olham **o mesmo histórico**. O topo
da fila à vista e a dupla sugerida concordam, e, quando a sugestão pula a
primeira da fila, a etiqueta "Fora da ordem do rodízio" diz que pulou. Três
fontes que discordassem entre si ensinariam a pessoa a desconfiar das três.

#### Outra sugestão

**Quando aparece: só quando a parte tem principal e ajudante.** "Outra"
pressupõe uma dupla na tela para ser trocada. Numa parte vazia ou pela
metade, quem resolve é Preencher, que completa o que falta sem mexer no
resto. Esconder o botão aqui não é bloquear: nenhuma escolha fica
impossível, e é o mesmo padrão de "Remover a Parte N", que só existe quando
há duas partes ou mais. A alternativa, mostrar sempre e fazer o botão agir
como um Preencher da parte, daria dois nomes para a mesma ação.

Numa parte completa mas **sem tipo** (escolhida à mão), Outra sugestão
responde como Preencher: "Escolha qual é a parte. A sugestão depende dela."
no campo, e o foco nele. E segue as mesmas regras da conferência da data.

**O que refaz: a dupla inteira; o tipo fica.** Outra sugestão troca principal
e ajudante juntas, e evita as duplas já recusadas **naquela parte**. A dupla
que está na tela no momento do toque conta como recusada, venha ela da
sugestão ou da mão do dono.

Pesei a alternativa de trocar só o nome que veio da sugestão, preservando o
que o dono escolheu à mão, e recomendo não fazer, porque ela exigiria que a
tela lembrasse (e mostrasse) a origem de **cada campo**, e não só de cada
parte. Uma regra que depende de uma informação invisível é uma regra que a
pessoa não consegue prever. E o caso de uso existe por outro caminho, que
fica documentado: **para manter uma irmã e trocar a outra, esvazie o campo
da outra e toque em Preencher.** "O que você já escolheu fica" faz o resto.
Vai para "A confirmar com o dono".

**As recusadas de uma parte são esquecidas** quando o tipo dela muda (as
recusas eram para outra parte), quando a parte é removida, quando a data
muda e depois de salvar ou apagar. A lista não aparece na tela. Para o dono,
o efeito visível é só este: tocar de novo nunca devolve uma dupla que ele
acabou de ver ali.

**Quando não há outra dupla possível**, o backend devolve "sem sugestão", e:

- **a parte fica como está**, com a dupla, as etiquetas e o "Trocado por
  você" que tivesse. Tirar a dupla da tela para mostrar que não há outra
  seria destruir a única resposta que existe;
- abaixo das etiquetas, uma linha neutra (`--fs-100`, `--cor-texto-suave`,
  sem ícone, o mesmo desenho de "Não foi possível conferir se este par já
  aconteceu."): **"Não há outra dupla possível para esta parte. Esta
  continua; você pode trocar os nomes à mão."**;
- o botão **continua lá**, com o foco. Tocar de novo refaz o pedido, e a
  resposta será a mesma até alguma coisa mudar na semana;
- a linha sai com a próxima mudança naquela parte ou no próximo Outra
  sugestão.

Por que neutra, e não uma etiqueta âmbar ou vermelha: nenhuma regra cedeu.
É um fato sobre as possibilidades, não sobre a dupla. E por que a frase
termina dizendo o que fazer: "não há outra" sozinha soa como beco sem saída,
e o princípio do Mii é que ele nunca trava. A saída (escolher à mão) sempre
existe, e dizê-la custa meia linha.

#### Parte sugerida ou escolhida à mão

A pergunta era se uma parte recém-preenchida deve se distinguir de uma
escolhida à mão. **Recomendo: por um instante, sim; para sempre, não.**

**No instante: os campos que a sugestão preencheu ganham um destaque
passageiro.** O fundo da seleção vai para `--cor-primaria-suave`, fica 1s e
volta a `--cor-superficie` em `--duracao-longa` com a curva padrão. É o
mesmo gesto da "Linha recém-salva" do catálogo de movimento, e pelo mesmo
motivo: mostrar **onde** a tela mudou. O destaque é por **campo**, não pelo
cartão, porque numa parte pela metade só um campo mudou, e é justamente isso
que prova, a olho, que "o que você já escolheu fica" é verdade. Com movimento
reduzido, a volta dura `--duracao-curta`: é cor, não movimento. A borda do
campo não muda, e ele não ganha `aria-invalid` nem nada que pareça erro. O
contraste durante o destaque está medido em "Contraste dos elementos novos".

**Para sempre: nenhuma marca de "sugerida".** Pensei numa etiqueta neutra
permanente, "Sugestão do Mii". Ela seria ruído: depois de um Preencher, as
quatro partes a teriam, e uma etiqueta presente em tudo não informa nada. É
o mesmo raciocínio que deixava "Trocado por você" fora desta tela quando toda
escolha era manual. O que importa de forma permanente não é **quem** escolheu
a dupla, e sim **o que ela custou**, e isso as etiquetas dizem. A origem só
vira informação quando muda, quando o dono troca o que o sistema propôs, e aí
entra "Trocado por você".

Uma consequência que fica declarada: numa parte escolhida à mão desde o
início, a falta de "Fora da ordem do rodízio" ou de "Repetiu o papel…"
**não quer dizer que a dupla foi conferida**. Essas regras só são avaliadas
pela sugestão. Só o par repetido é conferido em qualquer dupla, como antes.
Isso já valia antes da parte 16. Avaliar as preferências numa dupla manual
seria funcionalidade nova, e ficou como observação em "A confirmar com o
dono".

#### As etiquetas no cartão da parte

**Onde:** no mesmo lugar da etiqueta de par repetido, logo abaixo do campo
Ajudante, a `--esp-2` dele, antes das linhas neutras e dos botões do cartão.
Uma lista (`<ul role="list">`), uma etiqueta por item, empilhadas com
`--esp-1` entre elas, **na ordem de severidade** da spec da etiqueta: regra
forte, depois preferência, depois escolha manual. A ordem dos códigos do
backend (`par_repetido`, `fora_da_ordem`, `repetiu_principal`,
`repetiu_ajudante`) já é essa, e "Trocado por você" vem por último.

| Código | Texto | Severidade |
| ------ | ----- | ---------- |
| `par_repetido` | "Este par já aconteceu antes" | Regra forte cedeu |
| `dupla_invertida` | "As duas já fizeram juntas, com os papéis trocados" | Preferência cedeu |
| `fora_da_ordem` | "Fora da ordem do rodízio" | Preferência cedeu |
| `repetiu_principal` | "Repetiu o papel de principal" | Preferência cedeu |
| `repetiu_ajudante` | "Repetiu o papel de ajudante" | Preferência cedeu |
| (da tela) | "Trocado por você" | Escolha manual |

> **Atualizado em 30/09/2026, com as ausências.** Antes de todas entra,
> conferida pela tela e nunca vinda da sugestão, **"Irmã Alfa está ausente
> nesta data"**, na severidade "Regra forte cedeu": uma por irmã ausente, a
> da principal primeiro, e só então "Este par já aconteceu antes". Ver "O
> aviso no cartão da parte", em "Ausências".
>
> **Atualizado em 01/10/2026, com a Parte 22.** Depois do par repetido e
> antes de "Fora da ordem do rodízio" entra, na severidade "Preferência
> cedeu", **"Irmã Alfa já tem parte em outubro, no dia 21"**, uma por
> pessoa, a da principal primeiro; vem do código da sugestão numa parte
> sugerida e da conferência da tela nas outras, e nunca aparece duas vezes.
> No cartão do irmão valem a ausência, o mês, "Fora da ordem do rodízio" e
> "Trocado por você". Ver "A etiqueta: de onde vem, e quando muda", em "O
> rodízio dos irmãos e a regra do mês".

> **Atualizado em 08/10/2026, com a dupla invertida.** Logo depois do par
> repetido entra `dupla_invertida`, "As duas já fizeram juntas, com os
> papéis trocados", na severidade "Preferência cedeu". Ela só vem da
> sugestão, quando a irmã do topo não tinha parceira nova e a sugestão
> propôs a dupla de antes com os papéis trocados. Nunca aparece junto do
> par repetido, que já é o aviso mais forte. A escolha manual não a recebe.

Código desconhecido (o backend acrescentou um e a tela ainda não o conhece):
não aparece etiqueta para ele, e o front registra o fato para quem mantém o
sistema. Uma etiqueta com o código cru ("fora_da_ordem") seria pior que
nenhuma para o usuário mensal.

**"Este par já aconteceu antes" aparece uma vez só**, venha de onde vier. Ele
tem duas fontes: o código `par_repetido` da sugestão e a conferência de pares
que já existe. A regra é:

- **parte sugerida, sem troca:** a etiqueta aparece se o código veio. A
  sugestão foi calculada pelo backend sobre o mesmo histórico da conferência,
  então ela **é** a conferência daquela dupla. Por isso, nessa parte, a
  linha "Não foi possível conferir se este par já aconteceu." **não
  aparece**, mesmo que o pedido dos pares tenha falhado: a sugestão
  conferiu;
- **parte trocada à mão, ou escolhida à mão desde o início:** vale a
  conferência de pares, exatamente como hoje, inclusive a linha de "não foi
  possível conferir".

Nunca são duas etiquetas iguais empilhadas. Duas fariam a pessoa perguntar
se o par aconteceu duas vezes.

**"Repetiu o papel de ajudante" entra nesta tela.** A spec da etiqueta dizia
que Registrar semana não a usaria, porque aqui não havia sugestão. Agora há,
e ela aparece nas mesmas condições do backend: só para quem poderia ter sido
principal.

**As etiquetas de uma parte descrevem aquela parte no momento da sugestão.**
Trocar um nome na Parte 1 não recalcula as etiquetas da Parte 3, mesmo que,
com a troca, a sugestão da Parte 3 pudesse ter sido outra. Recalcular
faria etiquetas mudarem em partes em que o dono não tocou, e uma tela que muda
onde a pessoa não mexeu é uma tela em que ela deixa de confiar. Quem quiser a
conta refeita pede Outra sugestão naquela parte.

**Aparecem com os nomes**, esmaecendo em `--duracao-curta` com a curva de
entrada, como a etiqueta de par repetido no catálogo de movimento. Não se
movem, não piscam, e sair é na hora.

#### "Trocado por você"

**O problema.** As etiquetas que a sugestão deu descrevem **a dupla
sugerida**. Se o dono troca a ajudante, "Fora da ordem do rodízio" pode ter
deixado de ser verdade, ou pode ter passado a ser verdade de outro jeito, e
a tela não tem como saber: essas regras só são avaliadas pela sugestão.
Deixar as etiquetas antigas seria mostrar um fato de outra dupla como se
fosse desta.

**A regra: as etiquetas valem para a combinação exata de tipo, principal e
ajudante que a sugestão propôs.**

- **O dono troca um dos nomes, ou o tipo, por outro valor:** as etiquetas da
  sugestão **saem na hora**, e entra **"Trocado por você"** (lápis, roxo). O
  par repetido passa a vir da conferência de pares, que confere qualquer
  dupla, então ele continua aparecendo se a dupla nova repete par. O que
  "Trocado por você" comunica, além do fato, é **por que as outras etiquetas
  sumiram**: sem ela, a pessoa veria "Fora da ordem" desaparecer ao trocar o
  nome e concluiria que a dupla nova está conferida e limpa, e ela não foi
  conferida quanto ao rodízio.
- **Trocar o tipo também conta.** "Fora da ordem" é calculado entre quem pode
  fazer aquela parte, e com outro tipo a conta seria outra. O texto
  "Trocado por você" continua honesto: a combinação na tela foi trocada pelo
  dono.
- **O dono volta exatamente à dupla sugerida** (mesmo tipo, mesmos nomes): as
  etiquetas da sugestão **voltam**, e "Trocado por você" sai. A etiqueta
  descreve a dupla, e a dupla voltou a ser a mesma. Sem isso, experimentar um
  nome e desistir deixaria a parte marcada para sempre por uma troca que não
  existe mais.
- **O dono esvazia um dos campos:** não há dupla, então não há etiqueta
  nenhuma, nem "Trocado por você". Ao completar à mão, entra "Trocado por
  você". Ao completar por Preencher, a parte recebe uma sugestão nova e as
  etiquetas dela.

**"Trocado por você" some quando:** o dono volta à dupla sugerida; pede Outra
sugestão (a parte passa a ter uma sugestão nova); esvazia um campo; a data
muda (ver abaixo); ou a semana é salva ou apagada e o formulário recomeça.
Uma parte escolhida à mão desde o início, ou que veio de uma semana reaberta,
**nunca** tem "Trocado por você": não havia sugestão para trocar.

**A cor continua sendo o roxo da escolha manual**, não âmbar nem vermelho.
Trocar a sugestão é exatamente o direito que o princípio do Mii garante ao
dono, e o que a spec da etiqueta já diz vale aqui ao pé da letra: escolha do
usuário não é problema e não deve parecer um.

#### Quando a data muda depois de sugerir

As partes feitas do zero ficam na tela quando a data muda, como hoje. Mas a
sugestão foi calculada sem a data **anterior**, e com a data nova as contas
seriam outras. A regra é a mesma do "Trocado por você" levada à data: as
etiquetas da sugestão **saem**, "Trocado por você" também (não há mais
sugestão para contrastar), e cada parte que estava como sugerida ganha a
linha neutra **"Sugerida para outra data. Peça Outra sugestão para
conferir."** A linha sai na próxima mudança naquela parte.

Por que uma linha, e não o silêncio: é o princípio do par não conferido.
**A falta de etiqueta precisa querer dizer "conferi"**, e uma sugestão de
outra data não conferiu nada nesta. O par repetido segue a conferência de
pares da data nova, que é pedida de novo como sempre.

#### A espera: "sugerindo"

A sugestão vem do servidor, e a espera segue o estado "Carregando" do design
system: o botão tocado fica ocupado, com o texto trocado, `aria-busy="true"`,
largura reservada e duração mínima de ~300ms.

- **Preencher** passa a "Preenchendo…". **Outra sugestão** passa a
  "Sugerindo…". No celular os dois têm largura total, e a largura não muda;
  a partir de 40rem, a largura do botão é a do texto mais longo, para ele
  não crescer ao mudar.
- **Um pedido de sugestão por vez.** Enquanto um está no ar, Preencher e
  todos os Outra sugestão ficam inertes. É o único caso de "desabilitado" que
  o design system aceita, a proteção contra duplo envio, e dura menos de um
  segundo. **Inerte com `aria-disabled="true"`, não com `disabled`**: com
  `disabled`, o botão que tem o foco o perde no instante do toque, o foco cai
  no topo do documento e quem usa teclado ou leitor de tela fica perdido.
- **O resto do formulário continua funcionando**, pela regra de que nada
  impede o toque. Mas, se **qualquer** coisa da semana mudar enquanto o
  pedido está no ar (a data, um tipo, um nome, uma parte acrescentada ou
  removida), **a resposta é descartada**, e a região do botão tocado diz: "A
  semana mudou enquanto o Mii sugeria. Toque de novo para sugerir." Aplicar a
  resposta por cima poderia pôr na Parte 2 a irmã que o dono acabou de pôr na
  Parte 3. É o mesmo raciocínio da fila de uma data antiga: resposta velha
  não é aplicada.
- **Nenhum esqueleto nos campos.** A espera é curta, e o botão ocupado já diz
  que algo está acontecendo. Trocar os campos por blocos cinza tiraria da
  vista, por meio segundo, justamente o que o dono tinha escolhido e que vai
  ficar.

**O foco depois de Preencher vai para o título da primeira parte que
recebeu sugestão** (o `<h2>` "Parte N", com `tabindex="-1"`). Preencher fica
**embaixo** das partes, e o resultado está **em cima**. Deixar o foco no botão
obrigaria quem vê a rolar para cima para começar a conferir, e quem usa leitor
de tela a voltar parte por parte. Com o foco na primeira parte sugerida, a
revisão começa onde deve, e segue para baixo até Salvar. Se nenhuma parte
recebeu sugestão (nada a preencher, todas sem sugestão, falha, resposta
descartada), **o foco fica no botão**, e a região ao lado dele explica. Se
faltou data ou tipo, o foco vai para o campo, como em Salvar.

**O foco depois de Outra sugestão fica no próprio botão.** O que mudou está
logo acima dele, no mesmo cartão e na mesma vista, e o gesto natural é tocar
de novo se a dupla nova também não servir. Mover o foco obrigaria a pessoa a
voltar ao botão a cada tentativa.

#### O erro ao sugerir

**A regra que manda aqui: sugerir é ajuda, e o formulário não depende dela.**
Se a sugestão falha, as seleções, a fila, a conferência de pares e Salvar
continuam funcionando, e a mensagem diz isso. É a mesma decisão da fila que
não carregou.

**Onde:** no bloco de erro do design system (fundo `--cor-erro-fundo`, borda
1px `--cor-erro`, ícone de círculo, texto `--cor-texto`), **junto do botão
tocado**: na região ao lado de Preencher, ou no cartão da parte, logo acima
de Outra sugestão. O botão aponta para o bloco com `aria-describedby`. **O
foco não se move**: a pessoa acabou de tocar no botão, ele continua ali, e o
bloco é anunciado pela região (ver "Leitor de tela na sugestão"). Nenhuma
parte é mexida, nem mesmo as que já estavam sugeridas.

| Causa | Texto |
| ----- | ----- |
| Sem rede | "Sem conexão, e o Mii não conseguiu sugerir. Verifique a internet e tente de novo, ou escolha as irmãs à mão." |
| Sessão expirada | "A sessão expirou, e o Mii não conseguiu sugerir. Entre de novo para continuar." |
| Sem permissão (sessão ou CSRF recusados) | "Não foi possível sugerir com esta sessão. Recarregue a página e tente de novo." |
| Sistema ocupado | "O sistema está ocupado. Tente de novo em instantes, ou escolha as irmãs à mão." |
| Pedido recusado | "O servidor recusou o pedido de sugestão. Confira a data e as partes e tente de novo." |
| Qualquer outra | "Algo deu errado ao sugerir. Tente de novo, ou escolha as irmãs à mão." |

Os textos seguem os de Salvar e acrescentam o que muda aqui: "e o Mii não
conseguiu sugerir", para a pessoa não achar que perdeu a semana, e "ou
escolha as irmãs à mão", que é a saída que sempre existe. A sessão expirada
não ganha essa segunda saída de propósito: sem sessão, Salvar também vai
falhar, e sugerir escolher à mão seria mandar a pessoa trabalhar numa semana
que ela não vai conseguir gravar. O que acontece com o rascunho ao entrar de
novo, ou ao recarregar a página, é lacuna do projeto (ver "Lacunas").

O bloco sai no próximo toque no mesmo botão (dá lugar ao "Preenchendo…") e
quando o formulário recomeça.

#### A região ao lado de Preencher

Logo abaixo da frase de apoio existe **sempre** uma região `role="status"`,
vazia até Preencher responder. Ela recebe, conforme o caso:

- o resumo do resultado, em `--fs-100`, `--cor-texto-suave`: "Sugestões para
  as partes 2 e 3." Se alguma recebeu etiqueta, acrescenta quais: "A Parte 2
  tem observações." Se alguma ficou sem sugestão: "A Parte 4 ficou sem
  sugestão; escolha as irmãs à mão." Com uma parte só: "Sugestão para a
  Parte 2.";
- "Nada a preencher…", as mensagens da conferência da data e a de semana que
  mudou no meio, no mesmo estilo;
- o bloco de erro.

**O resumo sai com a próxima mudança no formulário.** Ele descreve o
resultado **daquele toque**. Se ficasse, "A Parte 2 tem observações" logo
passaria a ser falso, bastando o dono trocar um nome. Um texto na tela que
envelhece mal ensina a não ler os outros.

**Por que visível, e não só para leitor de tela.** Quem vê é levado ao topo
pelo foco, mas, ao descer até Salvar, reencontra o resumo e confere se leu
todas as partes que mudaram. É barato e responde à pergunta "o que ele
mexeu?".

#### Onde ficam os botões

**Preencher: embaixo das partes, logo depois de "Acrescentar parte", e antes
de Salvar.** A ordem segue o trabalho: a data, as partes copiadas do
Hourglass (acrescentando quantas o mês pede e escolhendo o tipo de cada
uma), então Preencher, a revisão, e Salvar. Preencher precisa dos tipos, e os
tipos se escolhem nas partes. Um botão acima delas seria tocado cedo demais, e
responderia pedindo o que ainda não foi feito.

- **Celular (abaixo de 40rem):** "Acrescentar parte" e Preencher empilhados,
  cada um em largura total, com `--esp-3` entre eles. A frase de apoio
  (a `--esp-2` do botão) e a região ficam abaixo de Preencher. Salvar
  continua a `--esp-7` do bloco, que é a distância que separa "trabalhar na
  semana" de "gravar a semana".
- **A partir de 40rem, e na tela larga com a fila ao lado:** os dois botões
  na mesma linha, "Acrescentar parte" primeiro, Preencher depois, `--esp-3`
  entre eles, cada um na largura do próprio texto (reservando a de
  "Preenchendo…"); a frase de apoio e a região abaixo da linha. Na tela
  larga nada muda de lugar: a árvore é a mesma nas duas larguras (é a regra
  da coluna do formulário), só o arranjo muda. Preencher fica na coluna do
  formulário, não no painel da fila: ele age sobre as partes, e o painel é
  consulta.

**Preencher é secundário, não primário.** A ação primária da tela continua a
ser Salvar, a que grava. Dois botões primários na mesma tela são nenhum: o
olho não sabe qual é o destino. Preencher é a ação **mais nova**, não a mais
importante; a frase de apoio é que chama a atenção para ele.

**Outra sugestão: no pé do cartão, antes de "Remover a Parte N".**

- Botão **secundário**, com `--altura-controle` e o alvo de 44px, a
  `--esp-4` da última etiqueta ou linha neutra (ou do campo Ajudante, se não
  houver nenhuma).
- **Abaixo de 40rem**, Outra sugestão em largura total e "Remover a Parte N"
  embaixo, a `--esp-3` dele. **A partir de 40rem**, na mesma linha: Outra
  sugestão à esquerda, na largura do texto (reservando "Sugerindo…"), e
  Remover alinhado à direita.
- **Por que Outra sugestão vem primeiro e com mais peso.** É a ação que vai
  ser usada, e é construtiva. Remover é de texto, discreto, e não tem
  confirmação, porque nada foi salvo. Justamente por isso ele não pode ficar
  onde o polegar vai tocar para pedir outra dupla. No celular, empilhados, a
  distância entre os dois alvos é a de uma linha inteira, e o botão grande
  está onde o polegar chega primeiro. Na mesma linha, a 360px, os dois
  ficariam colados, e um toque na fronteira removeria uma dupla que o dono
  queria só trocar.
- **O nome acessível leva o número da parte:** "Outra sugestão para a Parte
  2", com " para a Parte 2" como texto só para leitor de tela. Na lista de
  botões do leitor, quatro "Outra sugestão" iguais seriam indistinguíveis;
  "Remover a Parte N" já resolvia isso no texto visível. O nome acessível
  **começa** pelo texto visível, para o controle por voz ("toque em Outra
  sugestão") continuar achando o botão.

**Ordem de foco no cartão:** Qual parte, Principal, Ajudante, Outra
sugestão, Remover. As etiquetas e as linhas neutras não recebem foco (não são
clicáveis); chegam ao leitor de tela pelos campos, por `aria-describedby`, e
na leitura corrida do cartão.

#### A chegada: a semana em branco

Uma semana nova começa com a data vazia e uma parte em branco. **Preencher
já está lá desde a chegada**, no lugar de sempre, e **não há tratamento
especial** de estado vazio. Três razões:

- é o mesmo lugar em todos os estados, e um botão que aparece e some conforme
  o formulário é um botão que o usuário mensal não sabe onde procurar;
- tocar nele cedo demais **ensina**: "Informe a data da reunião. A sugestão
  depende dela." e o foco na data. É o padrão do design system: a pessoa
  descobre o que falta porque tentou;
- um convite em destaque ("Comece por Preencher") no topo contradiria a
  ordem do trabalho, porque sem tipos não há o que sugerir.

O que ajuda na chegada é **uma frase**, e recomendo trocar o apoio do
cabeçalho, hoje "Copie do Hourglass as partes desta reunião.", por **"Copie
do Hourglass as partes desta reunião. Preencher sugere as duplas."** Ela
conta o fluxo inteiro em duas frases, e é a única coisa que alguém que não
abre a tela há um mês precisa relembrar.

> **Atualizado em 01/10/2026, com a Parte 21.** A semana nova não é mais
> "uma parte em branco": é a Leitura da Bíblia na Parte 1 e uma parte em
> branco na Parte 2. Preencher continua no mesmo lugar e sem tratamento
> especial. Ver "A Leitura da Bíblia vem primeiro".
>
> **Atualizado em 01/10/2026, com a Parte 22.** O apoio do cabeçalho passa
> a "Copie do Hourglass as partes desta reunião. Preencher sugere os
> nomes.", porque a Leitura, que está em toda semana, não é dupla.

#### Leitor de tela na sugestão

**O problema.** Hoje a etiqueta de par repetido mora dentro de uma região
`role="status"`, para ser anunciada quando o dono troca um nome. Com
Preencher, quatro partes podem ganhar etiquetas **ao mesmo tempo**, e quatro
regiões anunciando juntas são o que a spec da etiqueta proíbe: uma avalanche
que atropela a leitura (e é por isso que ela veta `role="alert"` para
etiquetas em lote). A saída é **separar o que se vê do que se anuncia**.

Em cada cartão de parte:

- **a lista de etiquetas e as linhas neutras são conteúdo comum**, sem região
  viva, dentro da `<section>` da parte. As duas seleções apontam para elas
  por `aria-describedby` (depois do erro, se houver), para que sejam ouvidas
  ao voltar a qualquer um dos campos, como hoje;
- **uma região `role="status"` só para leitor de tela**, que existe sempre e
  fica vazia. Ela recebe o anúncio **dos gestos feitos naquela parte**:
  - trocar um nome e o par passar a se repetir: "Este par já aconteceu
    antes." (o mesmo de hoje);
  - a primeira troca numa parte sugerida: "Trocado por você. As observações
    da sugestão saíram.", seguido do par repetido, se for o caso;
  - Outra sugestão: "Parte 2: Irmã Charlie com Irmã Delta. Fora da ordem do
    rodízio." Sem etiquetas: "Parte 2: Irmã Charlie com Irmã Delta, sem
    observações." O "sem observações" existe para quem não vê saber que a
    ausência é resultado, e não silêncio;
  - não há outra dupla, a semana mudou no meio, ou o erro: o mesmo texto que
    aparece na tela.

**Para Preencher, um anúncio só**, na região ao lado do botão, que é o
resumo descrito acima. As regiões dos cartões **não** anunciam nada num
Preencher. Quem quiser os detalhes chega pelo foco ao título da primeira
parte sugerida e lê cartão por cartão; as etiquetas estão lá, ligadas aos
campos.

Dois cuidados de implementação que mudam o que se ouve:

- **Anunciar o mesmo texto duas vezes seguidas** (tocar Outra sugestão e
  ouvir de novo "Não há outra dupla…") exige esvaziar a região e preencher
  em seguida; uma região cujo texto não mudou não é lida de novo.
- **A ordem entre o foco e o resumo** depois de Preencher: o foco no título
  da parte é anunciado na hora, e o resumo, educado, deveria vir em seguida.
  Leitores diferentes tratam a fila de anúncios de formas diferentes; isso
  fica **a confirmar** no TalkBack e no VoiceOver. Se o resumo se perder, a
  alternativa é deixar o foco no botão e contar só com o resumo.

#### A substituição

*(Acrescentado em 30/09/2026.)*

**O problema.** Numa semana, uma irmã designada não pôde fazer a parte, e
outra fez no lugar dela. O dono quer registrar quem **de fato** fez, e quer
duas coisas com isso. A irmã que não pôde precisa voltar para a fila no
lugar real, e isso já acontece sozinho: ela sai do registro, e a fila é
calculada do histórico. E a que cobriu **não pode perder o lugar**, nas
palavras dele, "já que foi substituição, não é justo retirá-la". O que ele
decidiu, e que esta seção não reabre:

- cada papel da designação ganha uma marca **substituta**, uma para a
  principal e uma para a ajudante;
- **a fila ignora** a parte de quem foi substituta: a última parte dela,
  para o rodízio, continua sendo a anterior;
- **o par conta como feito** (regra 1) e aparece na página da irmã, e a
  contagem de partes também conta;
- a **"Última parte"** da página da irmã ignora a substituição, para
  concordar com a fila.

O resto são decisões de **como**, e são minhas. A pergunta que guia todas é
a mesma: substituição é **exceção rara** num formulário que já é denso no
celular. O desenho precisa estar à mão no dia em que ela acontece e não
pesar nos outros onze meses.

##### Onde e como marcar

**Um botão de texto por cartão, "Marcar substituição", que abre no lugar
um pequeno grupo com uma caixa de seleção por papel.** O botão fica logo
abaixo das etiquetas e das linhas neutras do cartão, e antes de Outra
sugestão:

```
┌─────────────────────────────┐
│ ┌─────────────────────────┐ │
│ │ Parte 1                 │ │  h2
│ │ Qual parte              │ │
│ │ [ Tipo escolhido     ▾] │ │
│ │ Principal               │ │
│ │ [ Irmã Alfa · 1º na f▾] │ │
│ │ Ajudante                │ │
│ │ [ Irmã Delta · 4º na ▾] │ │
│ │                         │ │  ← --esp-2
│ │ (!) Este par já         │ │  etiquetas, se houver
│ │     aconteceu antes     │ │
│ │                         │ │  ← --esp-3
│ │ Marcar substituição     │ │  botão de texto, 44px de alvo
│ │                         │ │  ← --esp-4
│ │ [   Outra sugestão    ] │ │  secundário
│ │ Remover a Parte 1       │ │  botão de texto
│ └─────────────────────────┘ │
└─────────────────────────────┘
```

Tocado, o botão sai e, no lugar dele, entra o grupo:

```
│ │ Quem fez a parte no     │ │  <legend>, --fs-200, --peso-medio
│ │ lugar de outra irmã?    │ │
│ │ [ ] Irmã Alfa, como     │ │  linha de 48px, caixa de 24px
│ │     principal           │ │
│ │ [x] Irmã Delta, como    │ │
│ │     ajudante            │ │
│ │ Quem for marcada        │ │  apoio, --fs-100, --cor-texto-suave
│ │ continua no mesmo lugar │ │
│ │ da fila. O par e a      │ │
│ │ contagem de partes      │ │
│ │ contam normalmente.     │ │
```

Seis decisões nesse pedaço.

**Escondido atrás de um botão, e não sempre aberto.** É a mesma régua de
"Acrescentar ausência": duas caixas de seleção em cada cartão, em todas as
semanas, custariam uns 100px por parte — numa semana de quatro partes, quase
uma tela inteira de celular — para uma coisa que acontece de vez em quando.
E uma caixa sempre à vista **convida ao toque**: o polegar que desce a tela
para chegar a Salvar passa por cima delas quatro vezes. Fechado, o controle
custa uma linha de texto por cartão. A alternativa, a caixa logo abaixo de
cada seleção, teria uma vantagem real, que fica registrada: o vínculo entre
a caixa e o papel seria espacial, e não precisaria do nome no rótulo. Recusei
pelo peso.

**Um grupo por cartão, com os nomes nos rótulos, e não uma caixa solta
embaixo de cada campo.** Com as duas caixas juntas, o rótulo precisa dizer a
quem cada uma se refere, e por isso ele traz **o nome escolhido e o papel**:
"Irmã Delta, como ajudante". Isso é melhor do que "Principal" e "Ajudante"
sozinhos por um motivo que só aparece no uso: a pessoa não está pensando em
"o papel de ajudante", está pensando na Irmã Delta, que cobriu. O rótulo
responde com a palavra que ela tem na cabeça.

**A pergunta da legenda, e não a palavra "Substituta".** "Substituta" é o
nome que o dono deu ao conceito, e ele fica no botão ("Marcar
substituição"), que é curto e é o que a pessoa procura. Mas, aberta a caixa,
a legenda **descreve o fato** em vez de nomeá-lo: "Quem fez a parte no lugar
de outra irmã?". Quem usa a tela uma vez por mês pode não lembrar o que o
sistema chama de "substituta"; não há como não entender a pergunta. A
alternativa "Cobriu a parte de outra irmã" como rótulo de cada caixa foi
pesada e recusada: repetida duas vezes, com o nome antes, a linha passaria de
40 caracteres e quebraria em três no celular.

**O apoio diz o efeito, e não a regra.** Ninguém precisa saber que "a fila
ignora a participação"; precisa saber o que acontece com a irmã: **"Quem for
marcada continua no mesmo lugar da fila. O par e a contagem de partes contam
normalmente."** A primeira frase é a razão de marcar, a mesma que o dono deu.
A segunda responde a pergunta seguinte, "então é como se ela não tivesse
feito?", antes de ela ser feita: não, fez, e o histórico registra. O apoio
fica ligado ao `<fieldset>` por `aria-describedby`.

**Aparece só com a dupla completa**, como Outra sugestão, e pelo mesmo
motivo: a marca é sobre uma pessoa escolhida, e sem os dois nomes o grupo não
tem o que rotular. Salvar exige os dois nomes de qualquer jeito, então
ninguém fica impedido de marcar: completa a dupla, o botão aparece. Esconder
aqui não é bloquear.

**Aparece em qualquer semana, e não só na reaberta.** Esta é a escolha que
mais pesa, e por isso ela vai ao dono. Pesei três regras:

- **Só na semana reaberta.** Parece a mais natural, porque "substituir"
  pressupõe uma designação anterior. Mas o dono também registra **semanas
  passadas do zero**, copiando do Hourglass, e ali a substituição pode estar
  anotada. Com essa regra, ele teria de salvar a semana errada, reabri-la e
  corrigir — ou não conseguiria registrar o que aconteceu. Recusada.
- **Na reaberta ou numa data de hoje para trás.** Tiraria o botão do uso
  mais frequente da tela, que é montar o mês seguinte com Preencher, onde
  substituição não faz sentido. É um ganho real de limpeza. Mas a regra é
  **invisível**: o botão sumiria e voltaria conforme a data digitada, e o
  usuário mensal não teria como adivinhar por quê. E ela bloqueia um caso
  legítimo: a irmã avisa na segunda-feira que não pode, outra cobre na
  quarta, e o dono, que ainda não tinha registrado aquela semana no Mii, a
  registra já com a substituição — numa data futura.
- **Em qualquer semana, com a dupla completa.** O botão está sempre no
  mesmo lugar, e é uma linha de texto discreta. **É a que recomendo.** O
  custo, declarado: no planejamento do mês, cada cartão tem uma linha a mais
  que não vai ser usada, e é possível marcar uma substituta numa semana que
  ainda nem aconteceu. Não vejo o que o sistema ganharia impedindo isso: ele
  não sabe se houve uma designação antes, e o princípio do Mii é que a
  escolha do dono é aceita.

##### O que a marca mostra depois

A pergunta foi onde mais a marca deve aparecer, além da caixa marcada.
**Recomendo: no cartão, a própria caixa; no aviso de sucesso, uma frase; na
página da irmã, uma linha; e na fila, nada.**

**No cartão, a caixa marcada basta, e não há etiqueta.** Enquanto houver uma
marca na parte, o grupo fica **aberto** — ao reabrir uma semana que tem
substituta, ele já chega aberto, com a caixa marcada. Uma etiqueta
"Substituta" na lista de etiquetas seria o mesmo fato dito duas vezes, a um
palmo de distância. E ela estaria no lugar errado: a lista de etiquetas é a
de **regra afrouxada**, e substituição não afrouxa regra nenhuma. É um fato
sobre quem fez, como "Só ajudante" é um fato do cadastro. Misturá-la com as
severidades ensinaria a ler a lista como "coisas registradas" e não como "o
que esta dupla custou".

**No aviso de sucesso, uma frase a mais**, só quando a semana salva tem
marca: "Semana de 23/09/2026 registrada, com 3 partes. As páginas das irmãs
já foram atualizadas. **A substituta continua no mesmo lugar da fila.**"
(com duas ou mais, "As substitutas continuam…"). O aviso já existe para
dizer os efeitos invisíveis do salvamento, e este é o mais invisível de
todos: a pessoa salvou uma semana em que a Irmã Delta fez parte, e ela não
foi para o fim da fila. Dizer isso na hora evita que, na próxima visita, ela
ache que a fila está errada.

**Na página da irmã, uma linha abaixo de "Última parte".** A "Última parte"
ignora a substituição, como a fila (decisão do dono). O risco é o dono abrir
a página da Irmã Delta, lembrar que ela fez parte semana passada e ver uma
data de um mês atrás: vai achar que o sistema perdeu o registro. Por isso,
quando existe uma substituição **mais recente** que a última parte que
conta, a seção ganha, em `--fs-100`, `--cor-texto-suave`:

```
│ Última parte                │  h2
│ quarta-feira, 23/09/2026 —  │
│ como principal              │
│ Depois, cobriu uma parte em │  --fs-100, --cor-texto-suave
│ 30/09/2026, como ajudante.  │
│ Substituição não mexe no    │
│ lugar dela na fila.         │
```

Com mais de uma: "Depois, cobriu 2 partes, a mais recente em 30/09/2026,
como ajudante. Substituição não mexe no lugar dela na fila." A segunda frase
é a mesma ideia do apoio do cartão, dita da perspectiva da irmã. E há um
caso que **obriga** a mudar um texto que já existe: se a única parte com
data dela foi uma substituição, "Nenhuma parte com data ainda" seria falso.
Nesse caso, o texto passa a ser **"Nenhuma parte que conte para a fila
ainda."**, seguido da mesma linha ("Cobriu uma parte em 30/09/2026, como
ajudante. Substituição não mexe no lugar dela na fila.").

A contagem de "Partes como principal" e a lista de ajudantes **não ganham
marca**: o par e a contagem contam normalmente, por decisão do dono, e um
"(substituta)" ao lado de um número ou de um "✓ Já fez" pediria que a pessoa
fizesse uma conta que o sistema já fez por ela. Quem foi substituída não
aparece em lugar nenhum: ela saiu do registro, e o registro é o que
aconteceu.

**Na fila, nada.** A linha da Irmã Delta continua dizendo "23/09 ·
principal", a parte que conta, e na seleção a opção continua dizendo "foi
principal". Pesei acrescentar à linha de baixo "· cobriu em 30/09" e
recusei: a fila responde "quem vem agora, e por quê", e o "por quê" é a
última parte **que conta**. Uma segunda data na mesma linha faria a pessoa
comparar as duas para entender a posição, e a linha de baixo, que hoje cabe
numa linha do celular, passaria a quebrar. A página existe para o histórico;
a fila, para a ordem. Vai ao dono, porque o argumento contrário é bom: é na
fila que a pergunta "por que ela está tão alto?" aparece.

##### A marca e a sugestão

**A marca não entra na sugestão desta semana, e não precisa.** Fila, pares e
sugestão já são calculados **sem** a data em edição (`sem=<data>`), então o
que se marca aqui só pesa nas semanas **seguintes**. Na prática:

- **Preencher** só preenche campo vazio, e um papel marcado nunca está
  vazio (ver abaixo). Nada a fazer.
- **Outra sugestão** troca a dupla inteira, e a marca sai junto com os
  nomes, pela regra da próxima subseção. Não há caso especial.
- **Marcar ou desmarcar não conta como mudança da semana** para o pedido de
  sugestão no ar: a resposta não depende da marca, e descartá-la por causa de
  uma caixa seria fazer a pessoa tocar de novo à toa.
- **Marcar não é trocar.** "Trocado por você" fala da **combinação** de
  tipo, principal e ajudante, e a marca não muda nenhum dos três. As
  etiquetas da sugestão ficam, e "Trocado por você" não aparece.

**Numa semana futura faz sentido?** Na semana montada com Preencher, quase
nunca: ninguém substituiu ninguém ainda. Mas a regra recomendada acima deixa
o botão lá mesmo assim, pelo caso da irmã que avisa antes da reunião, e
porque o sistema não tem como saber se houve designação anterior. O botão
discreto e o apoio que diz o efeito são a proteção; não vejo necessidade de
aviso.

**Com as etiquetas.** A marca não mexe em nenhuma. O par com a substituta
**conta** (regra 1), então, se a dupla repete um par, "Este par já aconteceu
antes" aparece como em qualquer outra; se a substituta está ausente na data,
a etiqueta de ausência aparece. Nenhuma das duas é suprimida por causa da
marca: elas falam da dupla, e a dupla é a que fez.

##### Quando o nome muda, e ao salvar

**Trocar o nome de um papel tira a marca daquele papel.** A marca é uma
afirmação sobre **uma pessoa** ("a Irmã Delta fez no lugar de outra"), não
sobre uma cadeira. Se o nome da ajudante muda, a afirmação era sobre alguém
que não está mais ali. Mantê-la seria aplicá-la, calado, a outra pessoa — e
o caso mais comum de trocar um nome numa semana reaberta nem é substituição,
é corrigir um nome copiado errado. A outra marca, do outro papel, fica.

A alternativa, a marca ficar com o papel, seria mais cômoda num caso: o dono
marca a Irmã Delta, percebe que quem cobriu foi a Irmã Eco e troca o nome.
Com a marca saindo, ele toca mais uma vez na caixa. Um toque a mais num caso
raro, contra uma marca que se transfere sem ninguém ver: recomendo que saia.
Vai ao dono.

O que a tela faz para a saída não passar despercebida:

- a caixa daquele papel **desmarca e troca o nome no rótulo** ("Irmã Eco,
  como ajudante"), à vista;
- no grupo, abaixo do apoio, entra a linha neutra "**A marca da ajudante
  saiu, porque o nome mudou.**" (ou "da principal"; com Outra sugestão, que
  troca as duas, "**As marcas saíram, porque a dupla mudou.**"). Ela sai na
  próxima mudança naquela parte, como as outras linhas neutras;
- a região só para leitor de tela do cartão anuncia a mesma frase,
  precedida de "Parte N:" — a região viva tira a pessoa do cartão, e a
  frase precisa dizer de qual parte fala, como o anúncio de Outra sugestão.
  *(Ajuste da revisão do front, 30/09/2026.)*

**Esvaziar um papel** tira a marca dele e a caixa dele do grupo. Se a dupla
ficar incompleta, o grupo continua aberto com a caixa que restou; completada
de novo, a caixa volta, desmarcada. **O grupo não se fecha sozinho** depois
de aberto, nem quando nada está marcado: fechar debaixo do dedo tiraria da
vista o que a pessoa acabou de abrir. Ele recomeça fechado quando o
formulário recomeça.

**Ao salvar**, as marcas vão junto com a semana, e, como salvar **substitui a
semana inteira**, desmarcar e salvar tira a marca do registro. Não há
validação nova: uma marca sem nome não existe, pela regra acima, e as duas
marcadas na mesma parte é possível (as duas designadas não puderam), aceito
sem aviso. Depois de salvar, o formulário volta ao início, e as marcas com
ele; o aviso de sucesso ganha a frase descrita acima. **Apagar a semana**
leva as marcas junto.

**Ao mudar a data**, a regra de sempre: as partes de uma semana reaberta
saem, e as marcas com elas; as partes feitas do zero ficam, e as marcas
delas também, porque fazem parte do rascunho como os nomes.

##### Estados

- **Repouso:** o botão de texto em `--cor-primaria-texto`, `--peso-medio`,
  alinhado à esquerda, com 44px de alvo. As caixas, no desenho das do
  cadastro: 24px, borda `--cor-borda-campo`, `--raio-1`, na linha de 48px
  em que o rótulo inteiro também é alvo do toque.
- **Foco:** o anel padrão (`--cor-foco`, 2px, afastado 2px) no botão e em
  cada caixa. Ao tocar "Marcar substituição", o botão deixa de existir, e o
  foco vai para a **primeira caixa** — a mesma decisão do formulário de
  ausências: o foco perdido cairia no topo do documento.
- **Erro:** não há erro próprio. Nada no grupo pode estar inválido. Se Salvar
  falhar, as marcas continuam como estavam, com o resto do formulário.
- **Carregando:** enquanto a semana é salva, as caixas seguem o que o resto
  do formulário faz; durante um pedido de sugestão, continuam operáveis (ver
  acima).
- **Desabilitado:** nunca. O botão **não existe** sem a dupla completa, pela
  mesma regra de Outra sugestão, em vez de aparecer apagado.

O grupo entra esmaecendo em `--duracao-curta` com a curva de entrada, como o
formulário de ausências; a caixa marcada não anima além do que o controle
nativo já faz.

**Ordem de foco no cartão:** Qual parte, Principal, Ajudante, Marcar
substituição (ou, aberto, a caixa da principal e a da ajudante), Outra
sugestão, Remover. O grupo vem depois dos campos porque fala dos nomes
escolhidos nele, e antes de Outra sugestão porque Outra sugestão é ação sobre
a dupla, e a marca, um fato sobre ela.

##### Leitor de tela

- O botão tem nome acessível "Marcar substituição na Parte 2", com " na
  Parte 2" como texto só para leitor de tela; começa pelo texto visível, para
  o controle por voz achá-lo.
- O grupo é um `<fieldset>` com `<legend>` "Quem fez a parte no lugar de
  outra irmã?", e o apoio ligado a ele por `aria-describedby`. Cada caixa é
  um `<input type="checkbox">` nativo com `<label>`: o leitor diz "Irmã
  Delta, como ajudante, caixa de seleção, marcada", de fábrica.
- Marcar ou desmarcar **não** gera anúncio próprio: o estado da caixa já é
  anunciado pelo próprio controle, e repeti-lo na região do cartão seria
  dizer duas vezes.
- A saída da marca por troca de nome **gera**: foi uma consequência de outro
  gesto, num controle que a pessoa talvez nem esteja olhando. A região do
  cartão anuncia "A marca da ajudante saiu, porque o nome mudou.", depois do
  que ela já anunciaria pela troca (par repetido, "Trocado por você").
- Na página da irmã, a linha "Depois, cobriu…" é texto comum da seção.

##### Contraste

Nada aqui usa cor nova: botão de texto, caixa de seleção, apoio, linha
neutra e anel de foco reusam papéis já medidos. As linhas estão em "Contraste
dos elementos novos", com os números repetidos para a tabela ficar completa.

#### Parte de irmão

*(Acrescentado em 01/10/2026, para a Parte 21.)*

**O problema.** Até a Parte 20, Registrar semana só conhece irmãs: toda
parte é uma dupla, e a tela esconde, de propósito, as partes e as pessoas
dos irmãos. Mas toda reunião tem a Leitura da Bíblia, e muitas têm Discurso
ou Explicando suas crenças, feitos por um irmão, sozinho. Enquanto a tela
não os aceita, o dono registra cada semana pela metade. O que o dono
decidiu, e que esta seção não reabre:

- quando a parte é de irmão, o cartão tem **um campo só**, sem ajudante, e
  a designação passa a aceitar ajudante vazio;
- Explicando suas crenças é dos dois grupos, e o dono escolhe, **parte por
  parte**, se aquela é de irmãs, em dupla, ou de irmão, sozinho;
- a Leitura da Bíblia vem **sempre primeiro** na semana;
- a página do irmão ganha "Última parte", dizendo a parte, e as contagens
  por parte;
- substituição e ausências valem para irmão também;
- ninguém faz duas partes na mesma reunião, irmã ou irmão.

E uma fronteira: **o rodízio dos irmãos é a Parte 22.** Nesta, o Mii
**registra** partes de irmão, mas não as **sugere**. Boa parte do desenho
abaixo é decidir o que a tela faz nesse meio-tempo, de um jeito que a Parte
22 só precise acrescentar, e não refazer.

A ideia que organiza tudo: **o cartão da parte deixa de ter uma forma fixa.
Ele pede o que a parte pede.**

##### O cartão pede o que a parte pede

Quem decide a forma do cartão é a parte escolhida em "Qual parte", pelo
"Quem pode fazer" do Cadastro de partes:

| A parte escolhida é | O cartão mostra |
| ------------------- | --------------- |
| de irmãs | Principal e Ajudante, como hoje |
| de irmãos | um campo só, **Irmão** |
| dos dois | o grupo **"Quem faz esta parte"** e, depois de escolhido, os campos daquele grupo |
| nenhuma ainda | nenhum campo de pessoa, e uma frase dizendo por quê |

O cartão de uma parte de irmão, no celular:

```
┌─────────────────────────────┐
│ Parte 1                     │  h2
│ Qual parte                  │
│ [ Leitura da Bíblia      ▾] │
│ Irmão                       │
│ [ Irmão Alfa             ▾] │  ordem alfabética, sem posição na fila
│                             │  ← --esp-2
│ (!) Irmão Alfa está         │  etiquetas: na Parte 21, só a de
│     ausente nesta data      │  ausência pode aparecer aqui
│                             │  ← --esp-3
│ Marcar substituição         │  botão de texto, com o irmão escolhido
│ Remover a Parte 1           │  botão de texto, só se houver 2+
└─────────────────────────────┘
```

**Sem parte escolhida, nenhum campo de pessoa.** Hoje o cartão em branco já
mostra Principal e Ajudante, e pesei manter: quatro das seis partes são de
irmãs, e na maior parte das vezes os dois campos estariam certos. Recusei
por dois motivos. O primeiro é que, nas outras vezes, eles mentem: a pessoa
escolhe duas irmãs, depois escolhe "Leitura da Bíblia", e os campos trocam
de forma debaixo dela. O segundo é que o cartão **já** funciona assim por
dentro — "Qual parte" vem em cima porque restringe o que vem embaixo —, e a
forma nova só torna isso visível. No lugar dos campos, em `--fs-100` e
`--cor-texto-suave`:

**"Escolha a parte primeiro: ela diz se é uma dupla de irmãs ou um irmão
sozinho."**

A frase ensina, na primeira visita, a regra que muda a tela; um cartão sem
campos e sem ela pareceria quebrado. Escolhida a parte, a frase sai e os
campos entram esmaecendo em `--duracao-curta`, como o formulário de
ausências. O foco fica em "Qual parte", e o próximo Tab já chega ao campo
novo. Salvar com uma parte sem tipo dá o erro de sempre, "Escolha qual é a
parte.", e só ele: não há campo de pessoa a acusar.

**O campo do irmão se chama "Irmão"**, com a opção vazia "Escolha o irmão",
e é a mesma seleção nativa das irmãs. Não é "Principal", pelo motivo que já
tirou o "como principal" do formulário do irmão: não existe principal sem
ajudante. A validação ao salvar tem duas mensagens, as mesmas das irmãs com
o sujeito trocado: **"Escolha o irmão."** e **"Irmão Alfa já está na Parte
1. Ninguém faz duas partes na mesma reunião."**, marcada, como hoje, na
parte que vem depois. Como irmãs e irmãos nunca aparecem no campo um do
outro, a colisão só pode acontecer dentro de cada grupo — o caso real é o
mesmo irmão na Leitura e no Discurso.

##### As opções do campo do irmão

**Só irmãos ativos.** É a regra da Parte 20 lida ao contrário: irmãos não
entram nas seleções das irmãs, e irmãs não entram no campo do irmão. Isso
precisa se justificar contra o princípio do Mii, porque a seleção das irmãs
mostra todas, com "Fora do cadastro" à parte, justamente para não esconder
opção. A diferença é o que cada coisa é. O grupo "Fora do cadastro" existe
porque **o cadastro pode estar desatualizado**, e o dono precisa conseguir
registrar a exceção. O grupo de uma pessoa não é cadastro que envelhece: é
um fato fixado quando ela foi cadastrada, como "desativada" é um gesto do
dono — e as desativadas já ficam fora das seleções. E, na única parte em
que os dois grupos podem fazer, a escolha existe e está à vista: é o grupo
"Quem faz esta parte". Pôr as irmãs no campo do irmão, por fim, afogaria
oito irmãos debaixo de quarenta nomes que nunca serão escolhidos ali.

**Dois grupos, como a principal:**

- **Pelo cadastro:** quem tem a parte marcada (pela caixa da fila, no
  formulário do irmão);
- **Fora do cadastro:** quem não tem, com "não faz esta parte" no nome.

Um irmão desativado depois daquela reunião, numa semana antiga reaberta,
continua escolhido e aparece num grupo **"Desativado"**, como a irmã.

**Ordem alfabética** (`Intl.Collator('pt-BR')`), dentro de cada grupo. É a
regra que este documento já tem para quando não há fila — "uma ordem que
não fosse nenhuma das duas não significaria nada" —, e na Parte 21 os
irmãos não têm fila. Pesei duas outras: a ordem do cadastro, que não quer
dizer nada para quem procura um nome; e "quem fez há mais tempo", calculada
na tela, que seria **inventar a fila da Parte 22 sem as regras dela**. Esta
última é a mais perigosa justamente por parecer útil: nas seleções das
irmãs, o topo da lista **é** a recomendação, e o dono aprendeu a ler assim.
Uma ordem que se parecesse com fila sem ser a fila seria lida como
recomendação. A alfabética diz, sem frase nenhuma, que aqui não há
recomendação ainda.

**Os fatos da opção** seguem a tabela de "A posição nas seleções", com os
que se aplicam: nome · impedimento · ausência · cadastro. **Posição e
última vez não entram**, porque não há fila.

- "Irmão Alfa"
- "Irmão Bravo · já na Parte 1"
- "Irmão Charlie · ausente até 12/10"
- "Irmão Delta · não faz esta parte" *(grupo Fora do cadastro)*

**Sem nenhum irmão ativo**, o campo tem só "Escolha o irmão", e abaixo dele
entra a linha neutra "Nenhum irmão ativo. Os irmãos se cadastram em
Irmãos." Texto, e não link, pelo motivo de sempre: o link perderia a semana
que está sendo montada. Salvar dá o erro do campo, e o dono decide entre
remover a parte e cadastrar os irmãos.

##### Explicando suas crenças: de irmãs ou de irmão

```
│ │ Qual parte              │ │
│ │ [ Explicando suas cre ▾]│ │
│ │                         │ │
│ │ Quem faz esta parte     │ │  <fieldset> + <legend>, --fs-200, --peso-medio
│ │ ( ) Irmãs, em dupla     │ │  rádio de 24px na linha de 48px
│ │ ( ) Irmão, sozinho      │ │
│ │ Escolha como está no    │ │  apoio, --fs-100, --cor-texto-suave
│ │ Hourglass.              │ │
│ │                         │ │  (os campos de pessoa só depois da escolha)
```

**O controle: dois botões de opção**, os mesmos do Cadastro de partes, logo
abaixo de "Qual parte", e só quando a parte escolhida é dos dois grupos. Ele
fica entre a parte e as pessoas porque é ele que decide quais campos de
pessoa existem. Por que rádios: com duas opções, as duas ficam à vista e a
marcada se lê sem tocar em nada. Uma seleção esconderia a alternativa atrás
de um toque, e um interruptor diz "ligado" ou "desligado", quando aqui são
dois estados com nome, e nenhum deles é "desligado". Abaixo de `40rem`, as
duas opções empilhadas, cada uma na sua linha de 48px; a partir de `40rem`,
lado a lado. O rótulo inteiro de cada opção é alvo do toque.

**Os rótulos repetem as palavras do Cadastro de partes**, "Irmãs, em dupla"
e "Irmão, sozinho". O dono aprendeu esse vocabulário lá, e ele diz a
consequência da escolha (dois campos ou um) na própria opção. O apoio,
"Escolha como está no Hourglass.", é o mesmo gesto do apoio do nome da
parte: a resposta não está no Mii, está na fonte que o dono já copia.

**Valor inicial: nenhuma opção marcada.** Pesei duas alternativas. "Irmãs"
marcada, que é como a Parte 20 tratava Explicando e como estão todas as
semanas já gravadas. E "a mesma da última vez que a parte foi registrada".
Recomendo nenhuma, e o motivo é Preencher. Com uma opção marcada de início,
o dia em que o dono esquecer de trocá-la é o dia em que Preencher sugere
duas irmãs para uma parte que era de irmão, sem sinal nenhum: um palpite
errado com cara de resposta. É o mesmo raciocínio da data, que começa vazia
porque "nenhuma data provável é provável o bastante". "A mesma da última
vez" tem um defeito a mais: é uma regra invisível, que a pessoa não tem
como prever. O custo de não marcar nada, declarado: um toque a mais, só nas
semanas que têm Explicando.

Enquanto nada está marcado, o cartão não mostra campo de pessoa, pela regra
de cima — e não precisa de frase própria, porque a legenda e o apoio do
grupo já dizem o que falta.

**A validação.** Ao salvar, sem opção marcada: **"Escolha se esta parte é
de irmãs ou de irmão."**, no `<fieldset>`, como o erro de "Quem pode fazer"
no cadastro (mensagem abaixo da legenda, ícone, `--cor-erro`, ligada ao
grupo por `aria-describedby`), e o foco no primeiro rádio. Em Preencher e
Outra sugestão, com a segunda frase de sempre: "Escolha se esta parte é de
irmãs ou de irmão. A sugestão depende disso." A ordem dos campos para o
foco passa a ser: data e, em cada parte, Qual parte, Quem faz esta parte,
e os campos de pessoa.

**Na semana reaberta**, o grupo chega marcado pelo que foi gravado: uma
parte de Explicando feita por um irmão, sem ajudante, chega em "Irmão,
sozinho". Como o backend diz isso é contrato (ver "Lacunas").

##### Trocar de grupo guarda os nomes

**O caso.** Explicando está com Irmã Alfa e Irmã Beta, e o dono toca em
"Irmão, sozinho". As duas não podem continuar no cartão, porque o campo do
irmão não tem irmãs. Ou elas somem, ou ficam guardadas.

**Recomendo guardar: o cartão lembra a última escolha de cada grupo
enquanto a parte estiver na tela, e voltar ao grupo devolve.** Três motivos,
e o primeiro, sozinho, já decidiria:

- **O teclado troca de opção ao navegar.** Num grupo de rádios, as setas
  não só movem o foco: elas **marcam** a opção para onde vão. É o
  comportamento nativo, e não se refaz à mão. Quem usa teclado ou leitor de
  tela e passa de uma opção à outra para ouvir as duas troca de grupo duas
  vezes. Se trocar esvaziasse, ouvir as opções apagaria a dupla.
- **É a regra que o Mii já tem para o reversível.** Tirar um grupo de uma
  parte, na Parte 20, guarda as marcas, e elas voltam sozinhas; voltar à
  dupla sugerida devolve as etiquetas dela. Experimentar e desistir não
  custa nada, e a pessoa aprende uma regra só.
- **O que fica guardado não fica escondido.** Uma regra que depende de uma
  informação invisível é o que este documento mais recusa. Por isso a
  troca diz, na hora, o que saiu e como trazer de volta (abaixo).

**A mesma regra vale quando é "Qual parte" que muda de grupo** — Iniciando
conversas trocada por Leitura da Bíblia, por exemplo. Dentro do mesmo grupo
nada muda: trocar Iniciando conversas por Cultivando o interesse mantém a
dupla, como hoje.

**O que a tela diz.** Logo abaixo do controle que mudou o grupo (o grupo de
rádios, quando existe; senão, "Qual parte"), a linha neutra, em `--fs-100`
e `--cor-texto-suave`:

- **"Irmã Alfa e Irmã Beta saíram desta parte. Se ela voltar a ser de
  irmãs, as duas voltam."**
- com um nome só: "Irmã Alfa saiu desta parte. Se ela voltar a ser de
  irmãs, ela volta.";
- no outro sentido: "Irmão Alfa saiu desta parte. Se ela voltar a ser de
  irmão, ele volta."

A linha fica ligada ao controle por `aria-describedby` e sai na próxima
mudança naquela parte. Quando os nomes voltam, não há linha: eles estão à
vista, que é a confirmação. Sem nome escolhido, trocar de grupo não guarda
nada e não diz nada.

**O que vai junto, e o que o guardado não faz.** As marcas de substituta
ficam guardadas com os nomes, porque são afirmações sobre aquelas pessoas.
As etiquetas da sugestão seguem a regra que já existe: valem para a
combinação exata de parte, principal e ajudante, e voltam se a combinação
voltar. O que está guardado **não conta em lugar nenhum**: não ocupa
ninguém ("· já na Parte 2" olha só o que está à vista), não vai para
Preencher, e não é gravado — Salvar grava só o grupo à vista. É esquecido
quando a parte é removida, quando a semana é salva ou apagada, e quando a
data muda e as partes de uma semana reaberta saem. Se voltar traz alguém
que, nesse meio-tempo, foi posto em outra parte, vale a regra de sempre: a
opção diz "· já na Parte 3", e Salvar acusa. A tela nunca tira ninguém de
uma parte por conta própria.

##### A Leitura da Bíblia vem primeiro

"Sempre primeiro" pede três respostas: como a semana começa, o que acontece
quando a ordem sai do lugar, e se dá para não tê-la.

**A semana nova já começa com ela.** O estado inicial do formulário passa a
ser **a Parte 1 com "Leitura da Bíblia" escolhida e o campo Irmão vazio, e
a Parte 2 em branco.** É a única parte que existe em toda reunião, no mesmo
lugar — a proposta mais segura que o Mii pode fazer, e propor é o papel
dele. A Parte 2 em branco continua lá porque o passo seguinte do trabalho
(copiar a próxima parte do Hourglass) precisa de um cartão onde acontecer,
como hoje. O cartão da Leitura é um cartão comum: a parte pode ser trocada,
e ele pode ser removido. Ele não ganha destaque nem etiqueta: é o ponto de
partida, e não a resposta a um gesto.

O estado inicial aparece na chegada, depois de salvar, depois de apagar, e
quando a data de uma semana reaberta é trocada por uma data sem registro
(as partes da semana reaberta saem, e o formulário recomeça). Se a Leitura
estiver desativada, ou não for mais de irmãos, a semana começa como hoje,
com uma parte em branco.

**A tela não move cartões; o registro põe a Leitura primeiro.** A Leitura
pode acabar fora do lugar: removida e acrescentada de novo no fim, ou
escolhida na Parte 3 depois de a Parte 1 mudar de tipo. Pesei três
respostas. **Mover o cartão para o topo na hora:** o cartão pularia debaixo
do dedo, a rolagem mudaria, e os números das partes mudariam no meio do
trabalho — "Parte 3" viraria "Parte 1" entre um toque e outro. Recusada.
**Recusar, com erro:** a ordem não é escolha do dono que o sistema estaria
corrigindo, é um fato que o próprio dono declarou ("é a única fixa"); não
há o que ele precise decidir. Recusada. **Reordenar ao salvar, e dizer
antes.** É a que recomendo. No cartão em que a Leitura está e que não é o
primeiro, logo abaixo de "Qual parte", a linha neutra:

**"A Leitura da Bíblia é sempre a primeira parte da semana. Ao salvar, ela
vai para o começo."**

A linha fica ligada a "Qual parte" por `aria-describedby`. Ao salvar, a
Leitura vai para o começo e as outras seguem na ordem da tela. A validação
acontece **antes** e fala dos números que estão na tela ("já está na Parte
3"), porque são os que a pessoa vê. Ao reabrir uma semana, a Leitura vem
primeiro e as outras na ordem em que foram gravadas. Com duas Leituras na
mesma semana (não deveria acontecer, mas não há o que bloquear), as duas
vão para o começo, na ordem da tela.

**Dá para tirar a Leitura.** "Remover a Parte 1" funciona como em qualquer
cartão, quando há dois ou mais. **Uma semana sem Leitura não recebe
aviso.** Pesei uma linha neutra ("Esta semana não tem Leitura da Bíblia") e
recusei por dois motivos. Remover é um gesto deliberado, feito no próprio
cartão da Leitura, e nada foi gravado ainda. E todas as semanas gravadas
antes da Parte 21 não têm Leitura: o aviso apareceria em cada uma delas ao
reabrir, e um aviso que aparece em tudo é um aviso que a pessoa aprende a
ignorar.

**Pelo mesmo motivo, a semana reaberta não ganha cartão de Leitura.** O
registro é o que aconteceu. Acrescentar um cartão de Leitura vazio a uma
semana antiga obrigaria o dono a preenchê-lo ou removê-lo só para corrigir
um nome.

##### Preencher, Outra sugestão e a fila, enquanto o Mii não sugere irmãos

> **Substituído pela Parte 22 (01/10/2026).** Este é o desenho do
> meio-tempo, e fica registrado pelo raciocínio. Com o rodízio dos irmãos,
> Preencher sugere as partes de irmão, a linha "O Mii ainda não sugere
> irmãos" deixa de existir, Outra sugestão entra no cartão do irmão, e o
> painel ganha as filas dos irmãos. O apoio de Preencher **não** volta a
> "Sugere duplas…", como previsto abaixo, e sim a "Sugere nomes…". Ver
> "Preencher e Outra sugestão, com irmãos", em "O rodízio dos irmãos e a
> regra do mês".

**Preencher sugere só as partes de irmãs.** Uma parte de irmão em branco
fica em branco, e o cartão dela ganha a linha neutra **"O Mii ainda não
sugere irmãos. Escolha o irmão à mão."** — só depois de um Preencher, e não
para sempre: o cartão da Leitura existe em toda semana nova, e uma linha
fixa nele seria ruído em todas. Ela sai na próxima mudança naquela parte.
O resumo da região ao lado do botão conta as duas coisas: "Sugestões para
as partes 2 e 3. A Parte 1 é de irmão: o Mii ainda não sugere irmãos."

Pesei usar a linha que já existe, "O Mii não encontrou dupla para esta
parte.", e recusei: ela diz que o Mii tentou e não conseguiu, e ele nem
tentou. O "ainda" é honesto — o rodízio dos irmãos está no roteiro — e
explica por que o campo ficou vazio sem prometer data.

- **Tudo ou nada continua valendo**, com uma consequência: uma parte de
  irmão vazia **não impede** Preencher, porque Preencher não precisa de
  nada dela. Explicando sem "Quem faz esta parte" impede, porque sem a
  escolha não se sabe se há dupla a sugerir.
- **Quando só há partes de irmão por preencher:** "Nada a preencher: as
  partes de irmãs já estão completas, e o Mii ainda não sugere irmãos." O
  foco fica no botão.
- **A frase de apoio** passa a "Sugere duplas **de irmãs** para o que
  estiver em branco. O que você já escolheu fica." Três palavras a mais,
  que a Parte 22 tira.
- **O foco depois de Preencher** continua indo para a primeira parte que
  recebeu sugestão; uma parte de irmão nunca é ela.

**Outra sugestão não aparece no cartão de irmão.** A regra de hoje já
resolve — o botão só existe com uma dupla completa —, mas fica escrito para
não parecer esquecimento: não há o que sugerir. Na Parte 22 ele entra no
mesmo lugar, no pé do cartão e antes de Remover, assim que houver irmão
escolhido.

**As etiquetas do cartão de irmão.** Sem ajudante não há par, então não há
"Este par já aconteceu antes" nem a linha "Não foi possível conferir se
este par já aconteceu". Sem sugestão, não há etiquetas de preferência nem
"Trocado por você". Fica a de ausência (abaixo). A lista é a mesma, no
mesmo lugar — logo abaixo do último campo de pessoa, a `--esp-2` dele —, e
é nela que as etiquetas da Parte 22 vão entrar.

**A fila continua sendo só das irmãs, e passa a dizer isso.** O backend
calcula a fila só com irmãs, e é isso que o painel mostra. Com partes de
irmão na mesma tela, o título "Fila do rodízio" promete todo mundo, e o
dono procuraria o Irmão Alfa nela. Por isso o título muda: o `<h2>` do
painel e o nome do `<aside>` passam a **"Fila das irmãs"**, e o `<summary>`
do celular a **"Ver a fila das irmãs"** ("(não carregou)" continua, quando
for o caso). A frase de apoio não muda, e a de empate ("todas estão
empatadas") já estava no feminino certo. A Parte 22 acrescenta as filas dos
irmãos ao lado desta, sem precisar renomeá-la.

##### Substituição e ausência no cartão do irmão

**A substituição usa o mesmo controle, com uma caixa só.** "Marcar
substituição" aparece quando há irmão escolhido, que é o equivalente da
dupla completa, e abre o mesmo grupo:

```
│ │ Quem fez a parte no     │ │  <legend>
│ │ lugar de outro irmão?   │ │
│ │ [ ] Irmão Alfa          │ │  linha de 48px, caixa de 24px
│ │ Marcado, ele não fica   │ │  apoio, --fs-100, --cor-texto-suave
│ │ com esta como a última  │ │
│ │ parte. A contagem conta │ │
│ │ normalmente.            │ │
```

Uma caixa só ainda dentro de um `<fieldset>` com legenda, e não uma caixa
solta: é a mesma estrutura, no mesmo lugar, e a pergunta da legenda é o que
faz o rótulo "Irmão Alfa" ser entendido. O rótulo é só o nome, porque não
há papel a distinguir. **O apoio é diferente do das irmãs, por
honestidade**: "continua no mesmo lugar da fila" não seria verdade, porque
os irmãos ainda não têm fila. O efeito que existe hoje é na página dele, e
é esse que o apoio diz. A Parte 22 devolve a frase da fila. Trocar o
irmão tira a marca, como nas irmãs, com a linha "A marca saiu, porque o
nome mudou." e o anúncio "Parte 1: A marca saiu, porque o nome mudou."

**A ausência funciona como nas irmãs:** o fato "ausente até 12/10" na
opção, a etiqueta "Irmão Alfa está ausente nesta data" na severidade "Regra
forte cedeu", a mesma referência (a data da reunião; sem data, nenhuma
marca) e os mesmos estados. Se as ausências da data não carregarem, o
cartão com irmão escolhido ganha a linha "Não foi possível conferir se o
irmão escolhido está ausente nesta data." Há um ponto de contrato que muda
a implementação e não a tela: hoje as ausências chegam **dentro da fila**,
e a fila é só das irmãs. Os irmãos precisam de outra fonte na Parte 21 (ver
"Lacunas").

**Na página do irmão, a frase do efeito volta, com o efeito que existe.** A
Parte 20 tirou "Nesse período, o Mii não o sugere." porque não havia efeito
nenhum. Agora há um: o aviso em Registrar semana. O apoio do formulário de
ausência passa a "Os dois dias contam. Nesse período, o Mii avisa se ele
for escolhido. Não é preciso dizer o motivo.", e o estado vazio a "Marque
aqui os dias em que ele não pode fazer parte. Nesses dias, o Mii avisa se
ele for escolhido." A Parte 22 troca "avisa se ele for escolhido" por "não
o sugere".

##### O aviso de sucesso e o Apagar

O aviso de sucesso diz quem teve a página atualizada, pelo que foi gravado:
"As páginas **das irmãs** já foram atualizadas.", "...**dos irmãos**..." ou
"...**das irmãs e dos irmãos**...". A frase de substituta continua contando
só as irmãs ("A substituta continua no mesmo lugar da fila."), pelo mesmo
motivo do apoio: a fila dos irmãos ainda não existe. O apoio de "Apagar o
registro" passa a "As páginas de quem fez parte nela voltam a ficar como
antes dela." — um texto fixo, verdadeiro para os dois grupos, porque ele
aparece antes de a pessoa decidir.

##### A página do irmão: última parte e contagens

A Parte 20 deixou o lugar decidido: "Última parte" no alto, dizendo a parte
em vez do papel, e a contagem à direita de cada linha de "Partes que pode
fazer", com uma sublinha por parte na fila de duas partes. Esta parte
completa o desenho sem mexer nisso.

```
┌─────────────────────────────┐
│ ‹ Irmãos                    │
│ Irmão Bravo                 │  h1
│ [Ausente até 12/10]         │  etiqueta neutra, só se ausente hoje
│ [         Editar          ] │  secundário
│                             │
│ Última parte                │  h2, --fs-400
│ quarta-feira, 21/10/2026 —  │
│ Discurso                    │
│                             │
│ Partes que pode fazer       │  h2
│ Leitura da Bíblia         0 │  fila de uma parte: o número na linha
│   Não faz esta parte        │  etiqueta neutra
│ Explicando suas crenças e   │  fila de duas partes: o nome da fila,
│ Discurso                    │  sem número
│   Explicando suas crenças 2 │  uma sublinha por parte, --fs-200,
│   Discurso                5 │  número à direita, tabular-nums
│                             │
│ ┌─────────────────────────┐ │
│ │ Ausências               │ │
│ │ ...                     │ │
│ └─────────────────────────┘ │
└─────────────────────────────┘
```

**A ordem das seções é a da Parte 20, com "Última parte" acrescentada no
alto.** Na irmã, as ausências ficam antes das partes porque a lista dela é
longa e a de ajudantes tem quarenta nomes; a do irmão tem duas ou três
linhas, e as ausências continuam à vista sem rolar.

**"Última parte"** diz a data, com o dia da semana tirado dela, e a parte:
"quarta-feira, 21/10/2026 — Discurso". O nome é o atual da parte (as
semanas apontam para a parte, e não para o nome), mesmo que ela tenha sido
desativada depois. O vazio é o mesmo da irmã: "Nenhuma parte com data
ainda. Ela aparece aqui quando você registrar uma semana." A substituição
segue a regra da irmã — a última parte ignora a parte em que ele só cobriu
—, com o texto ajustado para dizer a parte e para não falar da fila que
ainda não existe:

- "Depois, cobriu a parte Leitura da Bíblia em 28/10/2026. Substituição não conta
  como última parte.";
- com mais de uma: "Depois, cobriu 2 partes, a mais recente foi a parte
  Leitura da Bíblia, em 28/10/2026. Substituição não conta como última parte.";
- se a única parte com data dele foi uma substituição: "Nenhuma parte que
  conte como última ainda.", seguido de "Cobriu a parte Leitura da
  Bíblia em 28/10/2026. Substituição não conta como última parte."

A Parte 22 troca a segunda frase por "Substituição não mexe no lugar dele
na fila."

**As contagens são por parte, e sempre aparecem**, inclusive o zero, pelo
motivo da página da irmã: uma parte omitida faz perguntar se o sistema
esqueceu. Contam todas as partes dele com data, **inclusive as de
substituto**, como na irmã. A forma depende da fila:

- **Fila de uma parte** (a Leitura): o número fica na própria linha, à
  direita. Uma sublinha "Leitura da Bíblia 0" abaixo de "Leitura da Bíblia"
  repetiria o nome por nada.
- **Fila de duas partes ou mais** (Explicando e Discurso): a linha de cima
  continua dizendo o que ele faz, sem número, e cada parte ganha uma
  sublinha recuada com o número. Não mostro a soma das duas: ela não
  responde a nenhuma pergunta que o dono faça hoje.

A etiqueta "Não faz esta parte" fica na linha da fila, abaixo do nome, e os
números continuam: ele pode ter feito antes de a marca ser tirada. As partes
em que ele tem histórico e que deixaram de ser de irmãos seguem a regra da
Parte 20 — à parte, uma por linha, com "Agora só de irmãs" —, com o número
à direita. Explicando feita por irmã conta na página da irmã; feita por
irmão, aqui. Nunca nas duas.

**O número é texto, e o leitor de tela ouve a unidade.** Visualmente, o
número sozinho à direita, como na irmã; para o leitor, " vezes" (ou " vez",
ou "nenhuma vez" no lugar do zero) como texto só para leitor de tela:
"Discurso, 5 vezes". As sublinhas são uma lista dentro da linha da fila,
para o leitor dizer que são duas.

**Os estados** são os da página da irmã, e "Última parte" e as contagens
chegam com o resto da página.

##### Ordem de foco e leitor de tela

- **Ordem de foco no cartão:** Qual parte; Quem faz esta parte (o Tab entra
  na opção marcada, ou na primeira; as setas trocam); os campos de pessoa
  (Principal e Ajudante, ou Irmão); Marcar substituição, ou as caixas;
  Outra sugestão, quando houver; Remover. A linha "Escolha a parte
  primeiro" e as linhas neutras não recebem foco.
- **O grupo de rádios** é um `<fieldset>` com `<legend>` "Quem faz esta
  parte", o apoio ligado por `aria-describedby`: o leitor diz "Quem faz
  esta parte, grupo. Irmão, sozinho, botão de opção, 2 de 2."
- **Trocar de grupo com nomes escolhidos gera anúncio**, na região só para
  leitor de tela do cartão, porque é uma consequência que acontece fora do
  controle que a pessoa está ouvindo: "Parte 2: Irmã Alfa e Irmã Beta
  saíram desta parte. Se ela voltar a ser de irmãs, as duas voltam." Ao
  voltar: "Parte 2: Irmã Alfa e Irmã Beta voltaram." A região é educada
  (`status`), então o leitor diz primeiro a opção marcada e depois o
  anúncio. Se, no TalkBack e no VoiceOver, um atropelar o outro ao navegar
  pelas setas, fica **a confirmar** com o `revisor-front`.
- **Os campos que aparecem ao escolher a parte não geram anúncio.** O
  próximo Tab os encontra; anunciar cada escolha de parte seria ruído.
- **A linha da Leitura fora do lugar** fica ligada a "Qual parte" e é
  ouvida ao voltar a ele.
- **Na leitura corrida**, o cartão soa na ordem do DOM: "Parte 1, título
  nível 2. Qual parte, Leitura da Bíblia. Irmão, Irmão Alfa. Lista, 1 item:
  Irmão Alfa está ausente nesta data. Marcar substituição na Parte 1." Numa
  semana reaberta, a opção de "Quem faz esta parte" chega marcada, e é
  assim que quem não vê sabe de que grupo é a parte.
- **Quem só consulta** continua sem o formulário de Registrar semana, como
  hoje; nada muda para essa conta.

##### Estados

- **Repouso, foco e desabilitado** do grupo de rádios seguem o botão de
  opção do Cadastro de partes: borda `--cor-borda-campo`, anel e ponto em
  `--cor-primaria` quando marcado, o anel de foco padrão. Desabilitado,
  nunca.
- **Erro:** a mensagem no `<fieldset>`, como descrito acima.
- **Carregando:** enquanto a semana é salva, o grupo segue o resto do
  formulário. As partes e as pessoas continuam chegando num pedido só, e
  agora trazem os irmãos; o estado de carregamento da tela não muda. O
  estado vazio da tela também não ("cadastre as irmãs primeiro", com menos
  de duas irmãs ativas): os irmãos não contam para ele.
- **Nenhuma parte ativa de irmãos:** "Qual parte" mostra só as de irmãs, e
  a semana nova começa com uma parte em branco, como na Parte 20.
- **Semana reaberta com uma parte desativada:** "Qual parte" mostra o nome
  dela, com o fato no texto e num grupo próprio — `<optgroup label=
  "Desativadas">` com "Discurso · desativada" —, em vez de "Tipo
  desativado". É a lacuna que a Parte 20 deixou para cá.

##### O que a Parte 21 deixa pronto para a Parte 22

Nada disto é desenho da Parte 22; é o que ela vai encontrar no lugar.

> **Desenhado em 01/10/2026,** em "O rodízio dos irmãos e a regra do mês",
> logo abaixo. Todos os itens foram cumpridos como previstos, com uma
> correção: o apoio de Preencher não volta a "Sugere duplas…", porque a
> Leitura não é dupla.

- **As opções do campo do irmão** ganham os fatos 5 e 6 (posição e última
  vez), e a ordem passa de alfabética à da fila, pela mesma regra das
  irmãs — inclusive "sem fila, alfabética".
- **Preencher** perde o "de irmãs" do apoio e passa a sugerir as partes de
  irmão; a linha "O Mii ainda não sugere irmãos" deixa de existir.
- **Outra sugestão** entra no cartão do irmão, no lugar onde ela já fica
  nos cartões de irmãs.
- **A lista de etiquetas do cartão do irmão** já existe e recebe os códigos
  novos; o aviso da regra do mês, para irmãs e irmãos, entra nela.
- **O painel "Fila das irmãs"** ganha as filas dos irmãos ao lado.
- **Os textos honestos voltam ao efeito completo:** "não o sugere" nas
  ausências do irmão, "continua no mesmo lugar da fila" no apoio da
  substituição dele, "não mexe no lugar dele na fila" na página.

##### Contraste

Nada aqui usa cor nova. O grupo "Quem faz esta parte" usa o botão de opção
do Cadastro de partes; as linhas novas usam o papel das linhas neutras; a
etiqueta de ausência do irmão é a das irmãs; a página do irmão reusa texto
comum e texto suave. As linhas estão em "Contraste dos elementos novos",
com os números repetidos para a tabela ficar completa.

#### O rodízio dos irmãos e a regra do mês

*(Acrescentado em 01/10/2026, para a Parte 22.)*

**O problema.** A Parte 21 deixou o Mii registrando partes de irmão sem
sugeri-las. A tela foi desenhada para esse meio-tempo: alfabética no campo
do irmão, "O Mii ainda não sugere irmãos" depois de um Preencher, e um
painel que só conhece a fila das irmãs. A Parte 22 fecha o buraco. O que o
dono decidiu, e que esta seção não reabre:

- os irmãos têm **duas filas independentes**, cada uma por quem fez há mais
  tempo, com quem nunca fez na frente: a da **Leitura da Bíblia** e a de
  **Discurso com Explicando** (as partes com a mesma fila no cadastro). Quem
  fez a Leitura não vai para o fim da fila do Discurso;
- **ninguém repete no mês do calendário** (28/10 e 4/11 são meses
  diferentes), e o Discurso tem prioridade sobre a Leitura. A regra vale
  **também para as irmãs**, e não trava: a sugestão a respeita, e a escolha
  manual que a quebra leva um aviso;
- Preencher e Outra sugestão passam a valer para irmão; as opções do campo
  do irmão seguem a fila; o painel ganha as filas dos irmãos;
- a fila ignora a parte de quem só cobriu, como nas irmãs; ausente não é
  sugerido, e a escolha manual avisa e aceita.

A ideia que organiza tudo: **o irmão passa a ser tratado como a irmã já é,
e a única coisa realmente nova é a regra do mês — que vale para os dois.**
Quase tudo abaixo é a Parte 21 sendo completada no lugar que ela já tinha
reservado. O que é desenho novo é a regra do mês e o painel com mais de uma
fila.

##### A regra do mês, na tela

**O que conta.** Uma pessoa "já tem parte no mês" quando há outra
designação dela, em **outra data do mesmo mês do calendário** da reunião
que está na tela. Mês do calendário é mês e ano: a reunião de 28/10 e a de
4/11 não se tocam, e o texto nunca vai dizer o contrário. Contam as datas
de antes e as de depois, porque a sugestão já olha o histórico inteiro
menos a data em edição (decisão da Parte 16): se o Irmão Alfa já está
gravado no Discurso de 21/10, sugeri-lo para a Leitura de 7/10 quebraria a
regra do mesmo jeito. A data em edição não conta, pelo motivo de sempre:
salvar vai substituí-la. Se a parte de **substituto** conta para o mês é
regra de domínio, e está no item 13 de "A confirmar com o dono", com a
minha recomendação (que conte).

**Sem data, sem mês.** É a regra das ausências levada adiante: a
referência é a data da reunião no campo, e, sem ela, não há mês a
perguntar. Nenhuma marca aparece, e a frase da fila que já avisa isso ganha
o fato novo (ver "Na fila", abaixo).

**Onde aparece: nos três lugares em que a ausência já aparece, e pelo
mesmo motivo.** Na opção, antes de escolher; no cartão, depois de
escolher; e na fila, para consulta. A ausência ensinou o padrão, e
repeti-lo é o que deixa o dono ler a regra nova sem aprender nada:

- **antes da escolha**, o fato na opção é o aviso no momento mais barato,
  quando trocar de nome custa zero;
- **depois da escolha**, a etiqueta no cartão é o fato permanente daquela
  parte, que continua lá na revisão antes de salvar;
- **na fila**, a marca explica o que de outro jeito pareceria defeito: a
  sugestão pulou o 1º da fila, e nenhuma etiqueta disse por quê (ver
  "Pular pelo mês não é sair da ordem", abaixo).

###### A etiqueta: o texto

**"Irmão Alfa já tem parte em outubro, no dia 21"**, ou, com duas ou mais,
"Irmã Beta já tem parte em outubro, nos dias 7 e 21". O mesmo texto para
irmãs e irmãos, com o nome à frente.

Quatro decisões nessa frase:

- **"já tem", e não "já fez".** A outra parte pode ser **depois** da data
  na tela: quem monta 7/10 com 21/10 já gravado leria "já fez" como
  mentira. "Já tem parte" é verdade para o passado e para o planejado, que
  são os dois casos reais.
- **O nome do mês, e não "neste mês".** O nome torna a regra visível: a
  pessoa lê "outubro" e entende por que a parte de 4/11 não acendeu nada.
  "Neste mês" pediria que ela fizesse a conta do calendário de cabeça. O
  nome sai da data da reunião, em minúsculas, como se escreve em português.
- **O dia, e não a data completa.** O mês já está dito; repetir "21/10"
  depois de "outubro" seria dizer duas vezes. O dia responde a pergunta
  seguinte, "em qual semana?", e com ela o dono sabe qual semana reabrir se
  quiser trocar a outra parte em vez desta. A parte em si (Discurso,
  Leitura) não entra: alongaria a etiqueta e não muda a decisão.
- **O nome da pessoa no texto**, pela razão da ausência: o cartão das irmãs
  tem duas pessoas, e "já tem parte em outubro" sem sujeito deixaria o dono
  conferindo as duas seleções. Se as duas já têm parte no mês, são **duas
  etiquetas**, a da principal primeiro. No cartão do irmão, que tem uma
  pessoa só, o nome fica mesmo assim: a frase é a mesma nos dois grupos, e
  uma frase única é uma frase aprendida uma vez.

###### A etiqueta: a severidade

**Recomendo "Preferência cedeu"** — âmbar, triângulo com "!" —, como
"Fora da ordem do rodízio". A pergunta merece cuidado, porque o argumento
contrário é bom, e por isso ela vai ao dono no item 13.

O argumento pelo vermelho: a tabela das severidades diz que vermelho é
"o que era regra forte e só cedeu no beco sem saída", e a sugestão só
quebra a regra do mês exatamente no beco sem saída. Pela letra, ela caberia
lá.

Recomendo o âmbar mesmo assim, por três razões:

- **O que a regra protege.** As duas etiquetas vermelhas que existem falam
  do que pode dar errado de verdade: a ausente pode não estar no Salão, e o
  par repetido é a regra que justifica o Mii existir. A regra do mês protege
  a **distribuição**: ninguém sobrecarregado, todo mundo fazendo. É a mesma
  família do rodízio, e o rodízio é âmbar. Quando a regra do mês cede, a
  parte acontece, e acontece bem; o custo é de justiça entre as pessoas.
- **O caso típico da escolha manual é legítimo.** O exemplo que o próprio
  dono deu é a substituição: alguém que já fez parte em outubro cobre outra
  na última hora. Isso vai acontecer todo semestre, e é uma decisão boa. Um
  vermelho nesse caso ensinaria o dono a ver vermelho como rotina, e o
  vermelho que importa — a ausente, o par repetido — perderia a força. Uma
  severidade que aparece em decisão certa é uma severidade que se aprende a
  ignorar.
- **A ordem entre as regras fica legível.** O rodízio cede para a regra do
  mês (quem tem parte no mês é pulado), e o `CLAUDE.md` diz que repetir o
  par é o último recurso do beco sem saída. A ordem em que a sugestão cede
  fica, então, a alternância, depois o rodízio, depois a regra do mês, e só
  então o par — e a regra do mês no topo do âmbar faz a lista de etiquetas
  de um cartão, lida de cima para baixo, continuar sendo a ordem do que
  custou mais. O lugar da regra do mês **abaixo** do par é leitura minha do
  `CLAUDE.md`, e não decisão escrita do dono; por ser regra de domínio, vai
  para o item 13.

O custo da recomendação, declarado: a palavra "preferência" é um pouco
fraca para uma regra que a sugestão só quebra quando não há saída. O nome
da severidade não aparece na tela — o dono lê a cor, a forma e o texto —,
então o custo fica no vocabulário deste documento, e não na experiência
dele.

**A ordem na lista de etiquetas**, completa, passa a ser:

1. ausência da principal (ou do irmão), ausência da ajudante — vermelho;
2. "Este par já aconteceu antes" — vermelho;
3. **mês da principal (ou do irmão), mês da ajudante — âmbar**;
4. "Fora da ordem do rodízio" — âmbar;
5. "Repetiu o papel de principal", "Repetiu o papel de ajudante" — âmbar;
6. "Trocado por você" — roxo.

A regra do mês vem primeiro dentro do âmbar porque o rodízio cede para ela:
quem tem parte no mês é pulado na fila, e não o contrário.

###### A etiqueta: de onde vem, e quando muda

**Duas fontes, uma etiqueta**, exatamente como o par repetido. A sugestão
devolve um código novo quando, para fechar a parte, precisou escolher quem
já tem parte no mês (o nome é do backend; aqui, `mes_repetido`). E a tela
confere o mês de **qualquer** pessoa escolhida, como confere a ausência,
porque o caso mais comum — a substituição — é escolha à mão. A regra de
"aparece uma vez só" vale igual:

- **parte sugerida, sem troca:** vale o código da sugestão, que já foi
  calculada sobre o mesmo histórico;
- **parte trocada à mão, ou escolhida à mão desde o início:** vale a
  conferência da tela. Na troca, as etiquetas da sugestão saem, entram "Irmã
  Beta já tem parte em outubro…" (se for o caso) no lugar dela na lista, e
  "Trocado por você" no fim. Voltar à dupla sugerida devolve as da sugestão.

**Quando muda:** a cada troca de nome na parte, e em todas as partes quando
a data muda e os dados da data nova chegam. Ela entra esmaecendo em
`--duracao-curta` e sai na hora, como as outras etiquetas. **Com a data
nova, a etiqueta pode aparecer ou sumir sem que a parte tenha sido
tocada**: trocar 28/10 por 4/11 muda o mês. É o mesmo caso da ausência, com
o mesmo anúncio (ver "Leitor de tela", abaixo).

**Se não deu para conferir.** O princípio é o do par não conferido: a falta
de etiqueta tem de querer dizer "conferi". Se os dados do mês não chegarem,
cada cartão com nome escolhido ganha uma linha neutra no lugar da etiqueta.
Recomendo que o mês venha no **mesmo pedido** que já traz as ausências da
data (ver "Lacunas"); nesse caso as duas falhas são uma só, e as duas
linhas viram uma:

- irmãs: "Não foi possível conferir se as irmãs escolhidas estão ausentes
  ou já têm parte em outubro.";
- irmão: "Não foi possível conferir se o irmão escolhido está ausente ou já
  tem parte em outubro."

Se vierem em pedidos separados, a linha da ausência fica como está, e a do
mês é "Não foi possível conferir se as irmãs escolhidas já têm parte em
outubro." (ou "o irmão escolhido já tem"). Numa parte sugerida e não
trocada, a linha **não aparece**: a sugestão conferiu, pelo raciocínio que
já dispensa ali as linhas de pares e de ausência.

**"Salvar semana" grava sem pergunta.** Nada de diálogo, pela razão que a
ausência já deu: o aviso estava na opção antes da escolha e está no cartão
depois dela.

###### O fato na opção

**O fato entra em quarto, logo depois da ausência**, e a tabela de "A
posição nas seleções" passa a sete posições, nas seleções das irmãs e no
campo do irmão:

| Ordem | O quê | Textos |
| ----: | ----- | ------ |
| 1 | Nome | "Irmã Alfa" |
| 2 | Impedimento nesta reunião | "já na Parte 2", "principal desta parte" |
| 3 | Ausente nesta data | "ausente até 12/10" |
| 4 | **Já tem parte no mês** | "já tem parte em 21/10"; com duas ou mais, "já tem 2 partes em outubro" |
| 5 | Fora do cadastro | "só ajudante", "não faz esta parte", "desativada" |
| 6 | Posição | "3º na fila" |
| 7 | Última vez | irmãs: "foi principal", "foi ajudante", "nunca fez"; irmão: "fez em 07/10", "nunca fez" |

Exemplos: "Irmã Alfa · já tem parte em 21/10 · 6º na fila · foi
ajudante"; "Irmão Bravo · ausente até 12/10 · 1º na fila · nunca fez";
"Irmão Charlie · já tem 2 partes em outubro · 4º na fila · fez em 07/10".

**Por que depois da ausência.** As duas são avisos que a escolha aceita, e
nenhuma das duas tem reserva na seleção, mas a ausência pesa mais: com ela,
a parte pode não acontecer. **Por que antes do cadastro:** o cadastro tem
reserva no título do `<optgroup>`; o mês não tem. **E por que a frase
começa por "já tem parte"**, com a data no fim: no celular o campo fechado
corta o fim, e o que precisa sobreviver é a ideia, não o dia. "Irmão Alfa ·
já tem parte em 2…" ainda diz tudo o que decide; o dia está no cartão,
depois da escolha.

Como a ausência, **a pessoa não muda de lugar na lista**: continua na
posição dela na fila, no grupo dela, com o número dela. Pela regra do
dono, a fila não muda por causa do mês — quem fez a Leitura não vai para o
fim da fila do Discurso, só não faz outra parte no mês —, e o seletor
discordando da fila ensinaria a desconfiar dos dois.

###### Na fila

**Uma etiqueta neutra na linha de cima, depois da ausência e antes de "Só
ajudante"** — a mesma ordem da opção —, com o texto da opção começando em
maiúscula: **"Já tem parte em 21/10"**, ou "Já tem 2 partes em outubro".

```
│  1º  Irmão Alfa             │
│      [Já tem parte em 21/10]│  etiqueta neutra, quebra para baixo
│      nunca fez              │
│─────────────────────────────│
│  2º  Irmão Bravo            │
│      23/09                  │
```

**Neutra, e não âmbar, pela razão da ausência na fila:** ali ainda não há
regra afrouxada, há um fato. Âmbar é para o que **cedeu**, e na fila nada
cedeu: ninguém escolheu ninguém. A posição continua, o número continua em
roxo, e a linha não esmaece, porque a pessoa pode ser escolhida.

**Por que a marca existe também na fila das irmãs**, onde ela parece
redundante. Nas irmãs, quase sempre quem já tem parte no mês está no fim
da fila, porque a última parte dela é justamente essa. O "quase" é a
substituta: a fila ignora a parte em que ela só cobriu, e ela continua lá
no alto — com uma parte no mês. É nesse caso que a marca responde "por que
o Mii pulou a 2ª?". E a mesma coisa no mesmo lugar, nos dois grupos, é a
regra que deixa a tela ser lida sem pensar.

**A frase de apoio sem data muda junto:** "Com a data escolhida, a fila
mostra também quem está ausente nela **e quem já tem parte no mesmo
mês**." Sem ela, quem abre a fila antes da data concluiria que ninguém tem
parte no mês.

O leitor de tela ouve: "1º, Irmão Alfa, já tem parte em 21/10, nunca fez".

###### Pular pelo mês não é sair da ordem

Quando a sugestão pula o 1º da fila porque ele já tem parte no mês, a
parte sugerida **não** ganha "Fora da ordem do rodízio". O rodízio é "quem
fez há mais tempo, **entre quem pode fazer agora**", e quem já tem parte no
mês não pode, do mesmo jeito que a ausente e quem já está em outra parte
desta reunião. Nenhuma regra cedeu; a regra do mês foi **respeitada**, e
uma etiqueta âmbar ali diria o contrário. "Fora da ordem" continua
reservada para quando alguém que podia fazer, e fez há mais tempo, ficou
de fora.

O que explica o pulo, para quem olha a fila e a sugestão lado a lado, é a
marca "Já tem parte em 21/10" na linha do 1º. Isso é contrato da sugestão,
e não só da tela, e está em "Lacunas".

##### As filas dos irmãos

**Quantas, e com que nome.** Uma por fila dos irmãos do cadastro, e não
duas fixas: a Parte 20 decidiu que cada parte nova aberta a irmãos nasce
com fila própria, e o painel tem de acompanhar sem redesenho. Cada uma se
chama **pelos nomes das partes dela, na ordem do cadastro** — o mesmo
rótulo derivado da caixa do formulário do irmão e da linha da página dele:
**"Leitura da Bíblia"** e **"Explicando suas crenças e Discurso"**.

Pesei dar nomes próprios ("Fila da Leitura", "Fila do Discurso") e recusei
por dois motivos. "Fila do Discurso" esconde que Explicando anda junto, que
é a regra que o dono decidiu garantir e que a Parte 20 se esforçou para
mostrar. E o rótulo derivado já é o que o dono lê no formulário e na
página: o que se marca numa caixa se lê numa linha, e agora também numa
fila. As filas aparecem na ordem do cadastro, o que põe a Leitura primeiro,
como na semana.

**Quem está em cada fila: os irmãos ativos que fazem aquela fila.** É a
diferença para as irmãs, que têm uma fila só para todas. Na fila das irmãs,
quem "não faz esta parte" ainda tem lugar, porque faz outras; um irmão que
não faz a Leitura não tem nada a fazer na fila da Leitura, e a sugestão
nunca vai propô-lo ali. Pôr na fila quem nunca será chamado por ela faria o
número mentir.

**A linha** é a da fila das irmãs, com a última vez ajustada:

- linha de cima: posição, nome e as etiquetas neutras ("Ausente até…", "Já
  tem parte em…"), como hoje;
- linha de baixo: a última parte **desta fila**. Numa fila de uma parte só,
  só a data: "07/10" — "07/10 · Leitura da Bíblia" debaixo do título
  "Leitura da Bíblia" repetiria o nome por nada. Numa fila de duas partes ou
  mais, a data e a parte, porque é a única coisa que distingue as duas:
  "21/10 · Discurso", "07/10 · Explicando suas crenças". Sem ano quando é do
  ano corrente; com ano quando não é. "nunca fez" quando não há.

**"Desta fila" é o ponto que mais vai surpreender**, e por isso a frase de
apoio o diz antes de qualquer coisa. O Irmão Alfa pode ter feito o Discurso
semana passada e aparecer como "1º, nunca fez" na fila da Leitura. Pela
regra do dono, é exatamente isso: as filas não se misturam. A frase de
apoio do grupo dos irmãos, logo abaixo do `<summary>`:

**"Cada fila anda sozinha: uma parte numa não muda o lugar na outra. Quem
nunca fez vem primeiro; depois, quem fez há mais tempo. No empate, ordem
alfabética. Ninguém faz duas partes no mesmo mês, e o Discurso vem antes:
quem está no topo das duas fica com ele."**

A primeira frase é a nova regra, dita pelo efeito; a do meio é a de sempre;
a última junta a regra do mês e a prioridade numa frase só, porque é ela
que explica o caso mais estranho de ver: o 1º da Leitura sugerido para o
Discurso, e a Leitura com o 2º. "Discurso" é o nome atual da parte que o
sistema reconhece como Discurso, e não um texto fixo: se ela for renomeada,
a frase acompanha. Se o dono não confirmar a leitura de "prioridade" do
item 13, a última frase muda; a estrutura, não.

**O leitor de tela ouve** cada linha como a das irmãs, com a palavra da
última vez ajustada: "1º, Irmão Alfa, já tem parte em 21/10, nunca fez" e
"1º, Irmão Charlie, última parte nesta fila em 16/09, Discurso". O "nesta
fila" entra como texto só para leitor de tela, pela mesma razão do "como"
das irmãs: ouvido fora do contexto visual, "última parte em 21/10" seria
lido como a última parte dele em geral.

##### O painel: duas seções, uma aberta por vez

**O problema.** O painel de tela larga tem 18rem e fica parado enquanto a
página rola, com as linhas rolando dentro dele. Ele foi desenhado para uma
lista. Agora são três — a das irmãs, com umas quarenta linhas, e as dos
irmãos, com oito ou dez cada —, e no celular a fila já mora num `<details>`
fechado antes da Parte 1.

Pesei quatro respostas para a tela larga:

- **Lado a lado.** A aritmética recusa: em 1024px, com o menu lateral e o
  recuo, o formulário já fica com uns 27rem ao lado de um painel de 18rem.
  Um segundo painel deixaria o formulário com 9rem, menos do que uma
  seleção precisa. Só caberia a partir de uns 1400px, e desenhar a tela
  para a largura que o dono não usa é desenhar para ninguém.
- **Abas.** Três abas em 18rem pedem rótulos curtos, e os nomes das filas
  são longos de propósito ("Explicando suas crenças e Discurso"). Encurtar
  seria abreviar, que este documento evita, ou inventar um nome que não
  existe em nenhum outro lugar do Mii. E abas são um componente feito à mão
  (`role="tablist"`, setas, foco itinerante), um padrão a mais para o front
  manter e para o dono aprender, numa tela usada doze vezes por ano.
- **A fila acompanha a parte com foco**: no cartão da Leitura, o painel
  mostra a fila da Leitura. Parece esperto e é o que este documento mais
  recusa: a tela mudando onde a pessoa não mexeu. Quem desce a página com o
  Tab veria o painel trocar de conteúdo a cada cartão, e quem usa leitor de
  tela nem saberia que trocou.
- **Empilhadas e todas abertas**, numa rolagem só. Com a das irmãs
  primeiro, as dos irmãos ficam quarenta linhas abaixo; com as dos irmãos
  primeiro, a das irmãs — a que se usa em quatro de seis partes — sai da
  vista. Qualquer ordem esconde uma.

**A recomendação: duas seções recolhíveis, "Fila das irmãs" e "Filas dos
irmãos", que abrem uma de cada vez — o mesmo componente nas duas
larguras.** Cada uma é um `<details>`, e as duas levam o mesmo atributo
`name`, que faz do par um acordeão exclusivo nativo: abrir uma fecha a
outra, sem JavaScript. A divisão segue a da navegação, "Irmãs" e "Irmãos",
que o dono já tem na barra: dois grupos, dois nomes que ele já conhece. As
duas filas dos irmãos ficam juntas numa seção porque são curtas, e porque
quem monta as partes de irmão de uma semana quer ver as duas.

**Na tela larga:**

```
┌─ Filas do rodízio ────┐   <aside>, h2, --fs-300
│ ▾ Fila das irmãs      │   <summary>, aberto de início
│ Quem nunca fez vem    │   apoio, fixo no alto da seção
│ primeiro; ...         │
│───────────────────────│
│  1º Irmã Alfa         │   só as linhas rolam
│     nunca fez         │
│  ...           rola   │
│───────────────────────│
│ ▸ Filas dos irmãos    │   <summary>, sempre à vista, no pé
└───────────────────────┘

┌─ Filas do rodízio ────┐   aberta a dos irmãos
│ ▸ Fila das irmãs      │
│ ▾ Filas dos irmãos    │
│ Cada fila anda        │   apoio do grupo
│ sozinha: ...          │
│ Leitura da Bíblia     │   h3, --fs-200, --peso-forte
│  1º Irmão Alfa        │
│     [Já tem parte em  │
│      21/10]           │
│     nunca fez         │
│  2º Irmão Bravo       │
│     23/09             │
│                       │   ← --esp-4
│ Explicando suas       │   h3
│ crenças e Discurso    │
│  1º Irmão Charlie     │
│     16/09 · Discurso  │
│  ...           rola   │
└───────────────────────┘
```

- O painel continua com 18rem, `--cor-superficie`, `--raio-3`,
  `--sombra-1`, parado ao rolar. O `<h2>` volta a ser **"Filas do
  rodízio"**: a Parte 21 o trocou por "Fila das irmãs" porque "do rodízio"
  prometia todo mundo numa fila que era só delas; agora ele tem todo mundo,
  e o plural diz que são várias. "Fila das irmãs" continua existindo, sem
  ser renomeada — como a Parte 21 previu —, no `<summary>` dela.
- **Os dois `<summary>` ficam sempre à vista**, um no alto e outro no pé
  do conteúdo aberto; só as linhas da seção aberta rolam, dentro dela, com o
  apoio fixo no topo da seção. É a regra do painel de hoje ("o título e a
  frase de apoio ficam fixos; só as linhas rolam") aplicada a cada seção.
  Sem isso, o `<summary>` dos irmãos rolaria para fora junto com a lista
  das irmãs, e a fila deles ficaria escondida atrás de quarenta linhas.
- **Começa com a das irmãs aberta**, que é o painel da Parte 21 tal como o
  dono o conhece, e a fila mais usada. Abrir a outra é um toque, no rótulo
  que está à vista. O estado não reinicia ao salvar: ele não é parte do
  formulário.
- Dentro de "Filas dos irmãos", cada fila tem o nome num `<h3>` (`--fs-200`,
  `--peso-forte`, `--cor-texto`), a `--esp-4` da fila anterior e a
  `--esp-2` da primeira linha.

**No celular**, um cartão só, logo depois da data e antes da Parte 1, como
hoje, com os dois `<details>` separados por uma divisória `--cor-borda`:

```
┌─────────────────────────────┐
│ ▸ Ver a fila das irmãs      │  <summary>, 44px de alvo
│─────────────────────────────│  divisória decorativa
│ ▸ Ver as filas dos irmãos   │  <summary>, 44px de alvo
└─────────────────────────────┘
```

- Os dois **começam fechados**, como hoje. O custo para o formulário é uma
  linha de 44px a mais antes da Parte 1, e é o menor custo possível para
  uma informação que antes nem existia.
- **Um cartão, e não dois**: as duas são "as filas", e dois cartões
  seguidos pareceriam duas coisas diferentes no meio do formulário.
- Aberto, cada um cresce inteiro, **sem rolagem interna** — a decisão da
  Parte 15, pelo mesmo motivo do polegar. Abrir um fecha o outro, e isso
  aqui ajuda ainda mais: a página nunca carrega as duas listas de uma vez.
- Os textos seguem o padrão do celular: "Ver a fila das irmãs" e **"Ver as
  filas dos irmãos"**, com "(não carregou)" no fim quando for o caso.

**A divisão de trabalho continua a da Parte 15**: o painel e o `<details>`
servem para ver o topo da fila; na hora de escolher, quem leva a fila é a
própria seleção, que agora também segue a fila no campo do irmão.

**Um ponto a confirmar: o `name` do `<details>`.** O acordeão exclusivo é
recurso recente dos navegadores, e não consegui confirmar em fonte
verificável a partir de qual versão ele funciona no Safari do iPhone e no
Chrome do Android. Fica **a confirmar** com o `revisor-front`, no aparelho
do dono. O risco é pequeno, porque a degradação é boa: num navegador que
não o conheça, os dois `<details>` funcionam soltos, e o pior caso é as
duas seções abertas ao mesmo tempo, com o `<summary>` dos irmãos depois da
lista das irmãs. Nada some e nada quebra. **Não** recomendo refazer a
exclusividade à mão em JavaScript para cobrir esse caso: seria trocar um
comportamento nativo, que o leitor de tela já entende, por um imitado.

**Uma lista só na árvore**, como antes: o front decide a largura e desenha
o `<aside>` ou o cartão do celular, nunca os dois. Com dois desenhados e um
escondido, o leitor de tela leria seis filas.

**Sem nenhuma parte ativa de irmãos**, a seção dos irmãos não existe, e o
painel volta a ser exatamente o da Parte 21 — o `<h2>` "Fila das irmãs" no
largo, "Ver a fila das irmãs" no celular. Uma seção "Filas dos irmãos"
vazia, numa congregação sem parte de irmão, seria uma promessa sem
conteúdo.

##### As filas dos irmãos em cada estado

As regras são as da fila das irmãs, aplicadas a cada seção:

- **Carregando:** três linhas-esqueleto por fila, `aria-busy="true"` no
  contêiner da seção, e "Carregando as filas dos irmãos…" só para leitor de
  tela. O formulário não espera, e o campo do irmão fica em ordem
  alfabética até elas chegarem.
- **Erro ao carregar:** o bloco de erro da fila, com **"Não foi possível
  carregar as filas dos irmãos. Você pode registrar a semana mesmo
  assim."** e **Tentar de novo**, e o `<summary>` ganha "(não carregou)".
  O foco não vai para o erro, e nada de `role="alert"`, pela razão de
  sempre: a fila é apoio. Se as filas dos irmãos vierem no mesmo pedido que
  a das irmãs, as duas falham juntas, cada uma com o seu bloco e o seu
  "(não carregou)", e qualquer um dos dois "Tentar de novo" pede tudo de
  novo. Isso é contrato (ver "Lacunas"); a tela cobre os dois casos.
- **Recarga:** nos mesmos três momentos (data mudou, depois de salvar ou
  apagar, Tentar de novo), com a resposta da data anterior descartada; a
  lista antiga fica com `aria-busy` enquanto a nova não chega, e **sai** se
  a recarga falhar. Uma fila velha dos irmãos poria no topo quem acabou de
  fazer a Leitura.
- **Todos empatados numa fila:** quando ninguém daquela fila tem última
  parte, abaixo do nome dela: "Ainda não há parte registrada nesta fila,
  então todos estão empatados. A fila se ordena conforme as semanas forem
  salvas." É a frase das irmãs, no masculino e por fila — porque uma fila
  pode estar empatada e a outra não.
- **Uma fila sem ninguém** (a parte existe, mas nenhum irmão ativo a faz):
  abaixo do nome, "Nenhum irmão faz esta parte ainda. As partes de cada
  irmão se marcam em Irmãos." Texto, e não link, para não perder a semana
  montada.
- **Nenhum irmão ativo:** a seção mostra só "Nenhum irmão ativo. Os irmãos
  se cadastram em Irmãos.", a mesma frase do campo do irmão, em vez de
  filas vazias uma por uma.

##### As opções do campo do irmão seguem a fila

Como a Parte 21 deixou pronto, **a ordem passa de alfabética à da fila**,
pela regra que o dono decidiu para as irmãs: o topo do seletor é a
recomendação.

- **Que fila:** a da parte escolhida em "Qual parte". Leitura, a da
  Leitura; Discurso, a de Explicando e Discurso; Explicando com "Irmão,
  sozinho", também. Trocar "Qual parte" por uma parte de outra fila
  reordena as opções e troca os números; **o irmão escolhido continua
  escolhido**, pela regra de que a escolha é identificada pelo valor.
- **Os grupos ficam:** em "Pelo cadastro", a ordem da fila; em "Fora do
  cadastro", **ordem alfabética, sem posição nem última vez**, porque quem
  não faz a parte não está na fila dela (ver "As filas dos irmãos"); em
  "Desativado", no fim. A diferença para as irmãs, cujo "Fora do cadastro"
  segue a fila, vem do que cada fila é: a das irmãs tem todas, as dos
  irmãos têm só quem as faz.
- **Os fatos** são os sete da tabela acima, os que se aplicam: nome ·
  impedimento · ausência · mês · cadastro · posição · última vez.
- **A última vez do irmão é a data**, "fez em 07/10", e não o papel, que
  ele não tem. Nas irmãs a data foi deixada de fora porque o papel decide a
  alternância e o celular cortaria o resto; no irmão não há alternância, e
  a data é a única coisa que a última vez tem a dizer. É a última parte
  **desta fila**, como no painel. Ela vai no fim, onde o corte do celular
  pode levá-la: tem reserva no painel.

Exemplos, no cartão da Leitura:

- "Irmão Alfa · 1º na fila · nunca fez"
- "Irmão Bravo · já tem parte em 21/10 · 2º na fila · fez em 23/09"
- "Irmão Charlie · já na Parte 3 · 3º na fila · fez em 09/09"
- "Irmão Delta · não faz esta parte" *(Fora do cadastro)*

**Sem fila, alfabética**, como sempre: enquanto carrega, ou se falhou, as
opções ficam em ordem alfabética e sem os fatos 6 e 7.

##### Preencher e Outra sugestão, com irmãos

**Preencher passa a sugerir as partes de irmão em branco.** A tabela de
"Preencher" ganha duas linhas:

| A parte tem | Preencher faz |
| ----------- | ------------- |
| o irmão | nada; a parte fica como está |
| o campo Irmão vazio | sugere o irmão |

Tudo o que a Parte 21 escreveu para o meio-tempo sai: a linha **"O Mii
ainda não sugere irmãos. Escolha o irmão à mão."** deixa de existir, e o
resumo deixa de dizer "A Parte 1 é de irmão: o Mii ainda não sugere
irmãos." O tudo ou nada continua igual: uma parte sem tipo, ou uma
Explicando sem "Quem faz esta parte", impede Preencher, agora com mais
razão, porque a parte de irmão também vai ser sugerida. O foco depois de
Preencher continua indo para a primeira parte que recebeu sugestão, que
agora pode ser a Leitura na Parte 1.

**Os textos que diziam "duplas".** A Parte 21 previu tirar três palavras do
apoio, "de irmãs", e voltar a "Sugere duplas para o que estiver em branco".
Ao escrever, ficou claro que a frase original também não serve mais: a
Leitura, que está em toda semana, não é dupla. Tirar "de irmãs" trocaria
uma meia-verdade por outra. Por isso:

- o apoio de Preencher passa a **"Sugere nomes para o que estiver em
  branco. O que você já escolheu fica."** — "nomes" cobre o irmão, a dupla
  e a dupla pela metade, e a segunda frase, a que tira o medo, não muda;
- o apoio do cabeçalho passa a **"Copie do Hourglass as partes desta
  reunião. Preencher sugere os nomes."**;
- "Nada a preencher" passa a **"Nada a preencher: todas as partes já estão
  completas. Para trocar alguém, use Outra sugestão na parte."**; a versão
  da Parte 21 para "só partes de irmão por preencher" deixa de existir;
- a segunda saída da tabela de erros ao sugerir, "ou escolha as irmãs à
  mão", passa a **"ou escolha os nomes à mão"**, nas quatro linhas em que
  aparece.

**O que a sugestão faz no irmão**, do ponto de vista de quem olha a tela:
propõe o primeiro da fila daquela parte entre quem pode fazer agora — ativo,
não ausente, sem outra parte nesta reunião e **sem parte no mês**. Quando a
semana tem Discurso e Leitura, o Discurso é resolvido primeiro, qualquer que
seja a ordem dos cartões: o irmão que está no topo das duas filas vai para
o Discurso, e a Leitura recebe o seguinte, sem etiqueta nenhuma, porque
nada cedeu (a opção do 1º diz "· já na Parte 3"). O alcance exato de
"prioridade" está no item 13.

**Quando o único irmão livre já tem parte no mês** — o caso que a regra
"nunca trava" existe para cobrir —, a sugestão o propõe mesmo assim, e o
cartão mostra a etiqueta âmbar:

```
┌─────────────────────────────┐
│ Parte 1                     │  h2
│ Qual parte                  │
│ [ Leitura da Bíblia      ▾] │
│ Irmão                       │
│ [ Irmão Alfa · já tem pa▾] │  destaque passageiro, como nas irmãs
│                             │  ← --esp-2
│ /!\ Irmão Alfa já tem parte │  etiqueta "Preferência cedeu"
│     em outubro, no dia 21   │
│                             │  ← --esp-3
│ Marcar substituição         │  botão de texto
│                             │  ← --esp-4
│ [     Outra sugestão      ] │  secundário, com irmão escolhido
│ Remover a Parte 1           │  botão de texto, só se houver 2+
└─────────────────────────────┘
```

Pesei deixar o campo vazio, com uma linha "Todos os irmãos livres já têm
parte em outubro", e recusei: é exatamente o "trava" que o dono proibiu,
com outro nome. O Mii propõe a melhor resposta que existe e diz o que ela
custou; o dono decide se aceita, se pede Outra sugestão (que, nesse caso,
vai propor o próximo que também já tem parte no mês, com a mesma
etiqueta), ou se troca à mão. Entre os que já têm parte no mês, vale a
ordem da fila — a sugestão não vai buscar "o que tem menos partes no mês",
que seria uma regra nova. O mesmo vale para as irmãs, num beco que lá vai
ser bem mais raro, porque a fila delas é cinco vezes maior.

**Quando não há irmão nenhum** — ninguém ativo faz a parte, ou todos estão
ausentes ou já em outra parte desta reunião —, aí sim a parte fica em
branco, com a linha neutra do caso das irmãs ajustada: **"O Mii não
encontrou irmão para esta parte. Escolha o irmão à mão."** E o resumo:
"A Parte 1 ficou sem sugestão; escolha o irmão à mão."

**O resumo ao lado de Preencher não ganha frase própria para o mês.** Ele
continua no formato da Parte 16: "Sugestões para as partes 1, 2 e 3. A
Parte 1 tem observações." Pesei uma frase específica ("A Parte 1 tem
alguém que já tem parte em outubro") e recusei: o resumo diz **onde
olhar**, e o cartão diz **o quê**. Se o resumo começasse a contar um tipo
de etiqueta, o próximo tipo pediria o mesmo, e em pouco tempo ele seria a
lista de etiquetas da semana inteira, num anúncio só — a avalanche que a
Parte 16 desenhou essa região para evitar. O foco vai para o título da
primeira parte sugerida, e a etiqueta está ligada ao campo.

**Outra sugestão entra no cartão do irmão**, no lugar onde a Parte 21 a
reservou: no pé do cartão, depois de "Marcar substituição" e antes de
Remover, assim que houver irmão escolhido. O comportamento é o das irmãs,
com uma pessoa só:

- troca o irmão, mantém a parte, e evita os já recusados **naquela parte**
  (o que está na tela no momento do toque conta como recusado);
- o nome acessível é "Outra sugestão para a Parte 1";
- o foco fica no botão; o campo ganha o destaque passageiro;
- sem outro possível: a parte fica como está, e a linha neutra é **"Não há
  outro irmão possível para esta parte. Este continua; você pode trocar o
  nome à mão."**;
- "Trocado por você" funciona igual: trocar à mão o irmão sugerido tira as
  etiquetas da sugestão e põe a do roxo; voltar ao sugerido as devolve. A
  marca de substituto sai ao trocar o nome, com a linha que a Parte 21 já
  tem.

**A ordem de foco no cartão do irmão** fica: Qual parte; Quem faz esta
parte, quando houver; Irmão; Marcar substituição (ou a caixa); Outra
sugestão; Remover.

##### Os textos que voltam ao efeito completo

A Parte 21 escreveu três frases pela metade, por honestidade, e marcou cada
uma para voltar. Elas voltam, e com elas uma quarta, do aviso de sucesso:

| Onde | Na Parte 21 | Na Parte 22 |
| ---- | ----------- | ----------- |
| Apoio do formulário de ausência do irmão | "Os dois dias contam. Nesse período, o Mii avisa se ele for escolhido. Não é preciso dizer o motivo." | **"Os dois dias contam. Nesse período, o Mii não o sugere. Não é preciso dizer o motivo."** |
| Vazio das ausências do irmão | "…Nesses dias, o Mii avisa se ele for escolhido." | **"Marque aqui os dias em que ele não pode fazer parte. Nesses dias, o Mii não o sugere."** |
| Apoio da substituição do irmão | "Marcado, ele não fica com esta como a última parte. A contagem conta normalmente." | **"Marcado, ele continua no mesmo lugar da fila. A contagem de partes conta normalmente."** |
| Página do irmão, depois de "Cobriu a parte…" | "Substituição não conta como última parte." | **"Substituição não mexe no lugar dele na fila."** |
| Página do irmão, vazio quando só houve substituição | "Nenhuma parte que conte como última ainda." | **"Nenhuma parte que conte para a fila ainda."**, o texto da irmã |
| Aviso de sucesso, com substituto | só irmãs: "A substituta continua no mesmo lugar da fila." | conforme o que foi gravado: "A substituta continua…"; "O substituto continua no mesmo lugar da fila." (ou "Os substitutos continuam…"); com os dois grupos, **"Quem só cobriu continua no mesmo lugar da fila."** |

**Por que "não o sugere" e não "não o sugere e avisa se ele for
escolhido".** O aviso continua existindo, como nas irmãs, e a frase das
irmãs também não o menciona. A frase diz o efeito que dá sentido a cadastrar
a ausência; o aviso, a pessoa descobre no dia em que escolher à mão — e ele
se explica sozinho. Duas frases diferentes para o mesmo comportamento, uma
na página da irmã e outra na do irmão, fariam perguntar se o sistema trata
os dois de jeitos diferentes.

**"No lugar dele na fila", no singular**, mesmo que ele tenha duas. A frase
vem logo depois de "cobriu a parte Leitura da Bíblia", e a fila de que ela
fala é a daquela parte. A independência das filas garante que é só ela.

##### Leitor de tela

- **A etiqueta do mês** entra na lista comum de etiquetas, ligada aos
  campos por `aria-describedby`, e é anunciada pela região só para leitor
  do cartão quando nasce de uma troca de nome: "Irmã Beta já tem parte em
  outubro, no dia 21." Num Preencher, nada se anuncia por cartão; o resumo
  é o anúncio, como antes.
- **Outra sugestão no cartão do irmão** anuncia "Parte 1: Irmão Bravo, sem
  observações." ou "Parte 1: Irmão Alfa. Irmão Alfa já tem parte em
  outubro, no dia 21."
- **Quando a data muda e alguém passa a ter parte no mês**, a região que já
  informa a situação da data acrescenta uma frase, no padrão da ausência:
  "Com esta data, há quem já tenha parte em outubro: veja a Parte 3." Se a
  frase da ausência também couber, as duas entram, a da ausência primeiro,
  e nunca mais que essas duas: uma por parte viraria avalanche. Fica **a
  confirmar** com o `revisor-front`, como a da ausência.
- **O painel:** "Ver as filas dos irmãos, recolhido" no celular; no largo,
  o marco complementar "Filas do rodízio", com os dois `<summary>` dentro.
  Abrindo os irmãos, cada fila soa como uma lista com nome: "Leitura da
  Bíblia, título nível 3. Lista, 8 itens." No celular, onde não há `<h2>`
  acima, **os nomes das filas não são títulos**: um `<h3>` sem `<h2>`
  pularia um nível, e um `<h2>` "Leitura da Bíblia" entraria na lista de
  títulos ao lado de "Parte 1", como se fosse um cartão. Ali o nome é texto
  comum, com o mesmo desenho, e a `<ol>` aponta para ele com
  `aria-labelledby`, para soar "Leitura da Bíblia, lista, 8 itens".
- **A área que rola** da seção aberta, no largo, leva `tabindex="0"` e o
  anel interno, como hoje. Com o acordeão, só existe uma por vez.

##### Estados

- **Repouso, foco, erro, carregando e desabilitado** da etiqueta do mês
  são os de qualquer etiqueta: ela não é clicável, não recebe foco, não tem
  erro próprio, não aparece enquanto o dado do mês carrega (e tem a linha
  de "não foi possível conferir" se ele falhar), e nunca está desabilitada.
- **Os `<summary>`** seguem o da fila de hoje: `--fs-200`, `--peso-medio`,
  `--cor-primaria-texto`, 44px de alvo, o anel de foco padrão. Nenhum dos
  dois fica desabilitado, nem quando a seção está vazia: aberta, ela diz
  por que está vazia.
- **Outra sugestão no irmão** tem a espera, o erro e o inerte de todas
  ("Sugerindo…", `aria-disabled`, um pedido por vez).

##### O que fica de fora, de propósito

- **Planejar o mês inteiro de uma vez.** "O Discurso tem prioridade" só
  pode ser cumprida dentro do que a sugestão vê: a semana na tela, com as
  outras semanas já gravadas como fato. Reservar o 1º da fila para o
  Discurso de uma semana que ainda não foi montada pediria um Preencher do
  mês, que é tela nova. Fica como observação no item 13.
- **Mexer na fila por causa do mês.** Pela decisão do dono, a fila não
  muda: quem tem parte no mês continua no lugar, com a marca.

##### Contraste

Nada aqui usa cor nova. A etiqueta do mês é a severidade âmbar já medida;
a marca na fila é a etiqueta neutra; os `<summary>` são os da fila; o `<h2>`
e os nomes das filas são texto comum sobre a superfície. Conferi de novo o
par que decide a etiqueta: `#6E4D00` tem luminância **0.0863** (canais 110,
77 e 0: 0.1559, 0.0743 e 0), `#FDF5E5` tem **0.9184** (canais 253, 245 e
229: 0.9821, 0.9130 e 0.7834), e (0.9184 + 0.05) / (0.0863 + 0.05) =
**7.11:1**. A borda, `#A86E00` (0.1947) contra o branco do cartão, dá
(1.0 + 0.05) / (0.1947 + 0.05) = **4.29:1**. As linhas estão em "Contraste
dos elementos novos".

#### Contar as partes da semana

*(Acrescentado em 02/10/2026, a pedido do dono. Spec antes do código.)*

**O problema.** O trabalho que mais custa em Registrar semana não é escolher
os nomes — isso Preencher já faz. É o vaivém de antes: abrir o Hourglass, ver
as partes da semana, voltar ao Mii e, para cada uma, tocar em "Acrescentar
parte", abrir "Qual parte", achar o nome na lista e, se for Explicando,
marcar "Quem faz esta parte". São três ou quatro toques por cartão, e o dono
os faz de memória, alternando entre dois aplicativos no celular. O que ele
pediu foi dizer **quais partes a semana tem e quantas de cada** — "1
Leitura; nesta semana, 2 Iniciando conversas e 1 Explicando de irmã" — e o
Mii montar os cartões, já com a parte e o grupo escolhidos. Depois, só falta
Preencher.

A ideia que organiza tudo: **contar é mais fácil do que montar.** Olhando o
Hourglass, o dono já sabe responder "quantas de cada?" de uma vez; o Mii
transforma a resposta em cartões. É uma ajuda para criar cartões, e só isso:
não guarda a estrutura de nenhuma semana, não lê nada do Hourglass, não muda
o que os cartões são depois de criados, e não fala com o servidor. Tudo
acontece no rascunho, que continua só sendo gravado em "Salvar semana".

##### O controle: um contador por parte ativa

```
┌─────────────────────────────┐
│ ▾ Contar as partes da semana│  <summary>, 44px de alvo
│                             │
│ Conte no Hourglass quantas  │  apoio, --fs-100, --cor-texto-suave
│ partes de cada a semana     │
│ tem. O Mii cria os cartões  │
│ que faltam; o que você já   │
│ escolheu fica.              │
│                             │
│ Quantas de cada parte       │  <legend>, --fs-200, --peso-medio
│                             │
│ Leitura da Bíblia [−] 1 [+] │  linha de 48px
│ Iniciando         [−] 2 [+] │  o nome quebra; o contador não
│ conversas                   │
│ Cultivando o      [−] 0 [+] │
│ interesse                   │
│ Fazendo           [−] 0 [+] │
│ discípulos                  │
│ Explicando suas crenças     │  nome da parte, texto comum
│   Irmãs, em dupla [−] 1 [+] │  sublinha recuada
│   Irmão, sozinho  [−] 0 [+] │
│ Discurso          [−] 0 [+] │
│                             │
│ [   Montar os cartões     ] │  secundário, largura total
│ Partes 2 e 3 montadas: ...  │  região role="status", visível
└─────────────────────────────┘
```

**Uma linha por parte ativa, com menos, o número e mais.** Pesei três
controles:

- **`<input type="number">`.** É nativo e já é um `spinbutton` para o
  leitor de tela, mas no celular é o pior dos três: as setinhas somem ou
  ficam com uns 10px, e tocar no campo abre o teclado numérico, que cobre
  metade da tela, para digitar um "2". Sete campos assim são sete teclados.
- **Um `role="spinbutton"` feito à mão**, com `aria-valuenow`, as setas do
  teclado e Home e End. É o componente certo pela letra do ARIA, e é o tipo
  de coisa que este documento recusou nas abas do painel: um padrão
  imitado, que o front precisa manter e testar no TalkBack e no VoiceOver,
  para um controle que os dois botões resolvem sem imitação.
- **Dois botões nativos e o número como texto.** É a recomendação. Cada
  botão é um alvo de 48px, que o polegar acerta com uma mão; o número fica
  entre eles, à vista, e é o que o dono confere contra o Hourglass. Não há
  teclado para abrir nem gesto para aprender.

**Os botões** são quadrados de `--altura-controle` (48px), com o desenho do
botão secundário, o "−" e o "+" em SVG com `aria-hidden="true"`, e
`--esp-2` entre cada botão e o número. **O número** fica em `--fs-300`,
`--peso-forte`, `--cor-texto`, com `font-variant-numeric: tabular-nums` e a
largura de dois algarismos reservada, para o "+" não andar quando o 9 vira
10. O contador inteiro fica alinhado à direita; o nome da parte ocupa o
resto da linha e **quebra**, em vez de ser cortado — a 320px, "Iniciando
conversas" vai para duas linhas, e o nome inteiro vale mais do que uma
coluna reta. Entre as linhas, `--esp-2`.

**Sem teto.** Pesei um máximo (9, por exemplo) contra toques demais, e
recusei: cada toque é um passo, o número está à vista antes de montar, e um
teto pediria uma explicação para um limite que não existe no domínio.

**O menos no zero.** É o único caso deste controle em que a ação é
literalmente impossível, e o próprio "0" ao lado diz por quê — é a segunda
exceção da regra do estado desabilitado. O "−" ganha o visual de
desabilitado e `aria-disabled="true"`, e **continua na ordem de foco**: quem
navega pelo teclado ouve que ele está indisponível, em vez de não saber que
ele existe. Tocar nele não faz nada.

##### Explicando: dois contadores, e não um

**A parte dos dois grupos ganha duas sublinhas**, "Irmãs, em dupla" e
"Irmão, sozinho", debaixo do nome da parte, com um contador em cada uma. É a
mesma forma da página do irmão (a fila de duas partes, com uma sublinha por
parte) e o mesmo vocabulário dos botões de opção do cartão e do Cadastro de
partes: o dono já leu essas palavras em dois lugares. Vale para qualquer
parte aberta aos dois grupos, e não só para Explicando; hoje, só ela é.

Pesei **um contador só**, "Explicando suas crenças", com o grupo escolhido
depois, no cartão. Recusei, e o motivo é a promessa do pedido: "depois, só
falta o Preencher". Um cartão de Explicando sem grupo **impede** Preencher —
é a regra do tudo ou nada, que a Parte 21 decidiu justamente para Preencher
não adivinhar se há dupla. Com um contador só, o dono montaria os cartões,
tocaria em Preencher e receberia "Escolha se esta parte é de irmãs ou de
irmão. A sugestão depende disso." Ele economizaria quatro toques e
tropeçaria no quinto.

**Isso não contradiz "nenhuma opção marcada de início".** Aquela decisão
existe para o **Mii** não adivinhar o grupo: com "Irmãs" marcada por
padrão, esquecer de trocar faria Preencher sugerir duas irmãs para uma
parte de irmão. Aqui quem diz o grupo é o **dono**, lendo o Hourglass, no
mesmo gesto em que conta. O cartão nasce com o grupo que ele declarou, e
não com um palpite. Os contadores das duas sublinhas começam em zero, pelo
mesmo motivo daquela decisão.

##### Quanto cada contador começa

**A Leitura da Bíblia começa em 1; todas as outras, em 0.** A Leitura é a
única parte que existe em toda reunião, no mesmo lugar, e o estado inicial
do formulário já a propõe na Parte 1; o contador diz a mesma coisa que o
cartão. Se a Leitura estiver desativada, ou não for mais de irmãos, ela é
uma linha como as outras e começa em 0 — a mesma condição em que a semana
nova deixa de começar com ela. A Leitura pode ser zerada, como qualquer
outra.

**O que o número quer dizer: quantas a semana tem, no total — e não quantas
acrescentar.** O dono lê no Hourglass "2 Iniciando conversas", e é isso que
ele marca, sem fazer a conta do que já está na tela. A consequência mais
importante é que **montar duas vezes não duplica nada**: com os mesmos
números, o segundo toque não acha o que acrescentar. Um botão que pode ser
tocado sem medo é um botão que o usuário mensal usa.

**Os contadores são o que o dono marcou, e não um espelho dos cartões.**
Eles não mudam quando ele troca a parte de um cartão ou remove um. Pesei
fazê-los acompanhar os cartões o tempo todo, e recusei: seria a tela
mudando onde a pessoa não mexeu, e um contador que se mexe sozinho deixa de
ser uma pergunta a que ela responde. Eles se comportam como o campo da
data: guardam o que ela pôs, até o formulário recomeçar.

**Voltam ao início quando o formulário recomeça:** na chegada, depois de
salvar, depois de apagar, e quando a data de uma semana reaberta é trocada
por uma data sem registro — os mesmos momentos em que o estado inicial
aparece (ver "A Leitura da Bíblia vem primeiro").

##### Não lembrar a semana anterior

O dono perguntou se a estrutura da última semana salva podia ser o ponto
de partida. **Recomendo não lembrar nada**, nem no navegador. Três motivos:

- **A estrutura muda de semana para semana.** O próprio exemplo do dono
  diz "nesta semana". Um ponto de partida tirado da semana anterior é um
  palpite com cara de resposta, e é o mesmo raciocínio que deixou a data
  vazia e "Quem faz esta parte" sem nada marcado: no dia em que ele
  esquecer de ajustar um número, o Mii monta um Discurso que a semana não
  tem, sem sinal nenhum de que o número veio de outra semana.
- **Lembrar no navegador é uma regra invisível que muda de aparelho para
  aparelho.** Com `localStorage`, o celular e o notebook começariam de
  números diferentes, e quem um dia só consultar não teria de onde eles
  vêm. O Mii, até aqui, não guarda nada no navegador, de propósito: o
  `App.tsx` registra a recusa de uma segunda cópia de estado no cliente, e
  o capítulo 16 deixou até o rascunho de fora pelo mesmo motivo. Nada aqui é
  dado pessoal — seriam números e identificadores de partes —, mas a
  objeção não é de privacidade, é de previsibilidade.
- **Lembrar pelo servidor**, lendo a última semana gravada, é contrato
  novo para poupar três ou quatro toques por mês.

O custo, declarado: a cada semana, o dono toca nos "+" de que precisa. Numa
semana típica, são três ou quatro toques, contra os doze ou quinze de hoje.

##### Onde fica: antes dos cartões, recolhível

**Depois da data e do cartão das filas, e antes da Parte 1.** A ordem segue
o trabalho, como a de Preencher: a data, o que a semana tem, os cartões,
Preencher, a revisão e Salvar. Preencher fica embaixo das partes porque
precisa dos tipos; este bloco fica em cima pelo motivo inverso, porque é
ele que os produz. Ele vem **depois** do cartão das filas, e não antes, para
não mudar o lugar que o dono já aprendeu para elas ("logo depois da data e
antes da Parte 1"). Na tela larga, com as filas no painel ao lado, ele fica
logo depois da data, na coluna do formulário; a árvore é a mesma nas duas
larguras.

**Um `<details>` num cartão próprio**, com `--cor-superficie`, `--raio-3` e
`--sombra-1`, como o cartão das filas no celular, e o `<summary>`
**"Contar as partes da semana"**, um verbo, no padrão de "Ver a fila das
irmãs". Recolhível porque, aberto, ele tem sete linhas: no celular, uns
450px antes da Parte 1, e isso pesa numa semana reaberta, em que as partes
já vieram gravadas.

**Aberto quando o formulário recomeça; fechado quando uma semana gravada
reabre; e, entre uma coisa e outra, quem manda é o dono.**

- Na chegada, depois de salvar e depois de apagar, ele está **aberto**. É o
  primeiro passo de uma semana nova, e um bloco fechado na chegada seria
  esquecido por quem só abre a tela uma vez por mês.
- Quando a data reabre uma semana gravada, ele **fecha**. Os cartões já
  vieram com as partes, e o bloco aberto empurraria para baixo justamente o
  que o dono veio corrigir. Isso acontece no mesmo instante em que o
  formulário inteiro é trocado pela semana gravada, e não debaixo do dedo
  dele.
- Fora desses momentos, ele fica como o dono deixou. Montar os cartões
  **não** o fecha: o foco vai para os cartões (abaixo), e um bloco que
  desaparece ao ser usado esconderia os números de quem quiser conferir.

Pesei **mostrá-lo só quando a semana está vazia** e recusei: é o botão que
aparece e some, que "A chegada: a semana em branco" já recusou para
Preencher. O dono que montou parte da semana à mão, ou que lembrou de uma
parte depois, procuraria o bloco e não o acharia.

**O botão "Montar os cartões"** fica no pé do bloco, em largura total
abaixo de `40rem` e na largura do texto a partir dela, a `--esp-4` do
último contador. Ele é **secundário**: a ação primária da tela continua a
ser Salvar. O rótulo nomeia o efeito, como "Salvar semana".

##### O que Montar faz: só acrescenta

**O Mii nunca apaga, nunca troca e nunca move o que está na tela.** Montar
compara os contadores com os cartões e **acrescenta** os que faltam; não
remove nenhum. Para cada linha, a conta é: quantos cartões já existem com
aquela parte (e, nas sublinhas, aquele grupo), e quantos faltam para chegar
ao número. Contam os cartões com a parte escolhida, tenham nomes ou não.

**Primeiro ele usa os cartões em branco que já existem**, na ordem da tela,
e só depois acrescenta no fim. "Em branco" é o cartão em que nada foi
escolhido: sem parte, e sem nomes guardados de uma troca de grupo. Sem esta
regra, a semana nova teria um defeito logo no primeiro uso: o estado
inicial já traz a Parte 2 em branco, e montar "2 Iniciando conversas"
deixaria a Parte 2 vazia e criaria as partes 3 e 4. O dono teria de remover
um cartão que o Mii mesmo propôs. Preencher um cartão em branco não
contraria "o que você já escolheu fica", porque ali não há escolha nenhuma.
O que não é usado continua como está: dois cartões em branco e um só a
montar deixam um em branco.

**O cartão montado** nasce com a parte escolhida em "Qual parte" e, nas
partes de um grupo só, os campos daquele grupo; nas sublinhas de
Explicando, com a opção de "Quem faz esta parte" marcada. Os campos de
pessoa vêm vazios. Tirando isso, é um cartão comum: a parte se troca, o
grupo se troca, ele se remove. Não ganha etiqueta nem destaque permanente.
O cartão acrescentado entra com a animação de "Parte acrescentada" do
catálogo de Movimento (só esmaece, com movimento reduzido); o cartão em
branco reaproveitado não anima, porque não chegou — só ganhou campos, que
entram esmaecendo como quando a parte é escolhida à mão.

**A ordem do que é montado**: a Leitura da Bíblia primeiro, depois as
partes na ordem do Cadastro de partes; nas sublinhas, "Irmãs, em dupla"
antes de "Irmão, sozinho", que é a ordem em que aparecem. A ordem do
cadastro é a única que o Mii conhece, e não se edita (decisão do dono, item
11). O Mii **não** reordena os cartões que já existiam: se a Leitura foi
montada no fim, vale a linha que já existe, "Ao salvar, ela vai para o
começo".

**E quando a tela tem mais do que os números?** Com "Leitura da Bíblia 0" e
o cartão da Leitura na Parte 1, ou "Iniciando conversas 1" e dois cartões
dela, Montar não tira nada, e **diz** que sobrou (abaixo). Pesei deixá-lo
tirar os cartões que o próprio Mii propôs e ninguém tocou, como a Leitura
do estado inicial, e recusei: a regra deixaria de caber numa frase. "Montar
só acrescenta" se aprende de uma vez; "Montar acrescenta, e às vezes tira o
que você não mexeu" obriga a pessoa a lembrar o que mexeu. Remover continua
sendo um toque, no próprio cartão.

**Um cartão de Explicando sem grupo marcado não conta para nenhuma das
duas sublinhas**, e o Mii não o toca: marcar o grupo por ele seria escolher
no lugar do dono, e qual das duas, se as duas faltassem? O resumo diz que
ele ficou de fora. Preencher, de qualquer jeito, vai pedir o grupo.

**O que Montar precisa, e o que não precisa.** Não precisa da data: ele não
consulta nada, e o dono pode contar antes de escolhê-la. Mas segue as duas
regras de Preencher sobre a conferência da data, e pelo mesmo motivo: uma
data que já tem registro reabre a semana e substitui os cartões da tela, e
os cartões montados seriam atropelados um instante depois. Enquanto a data
é conferida, a região diz "Ainda conferindo se esta data já tem registro.
Tente de novo em instantes."; se a conferência falhou, 'Não foi possível
conferir se esta data já tem registro. Use "Tentar de novo" ao lado da data
antes de montar os cartões.' O foco fica no botão.

**Não há espera nem erro de servidor**: Montar é local e responde na hora,
sem "Montando…". O caso de a data mudar **depois** de montar, para uma data
gravada, é o que o capítulo 16 já registrou ("Um rascunho feito do zero
pode ser substituído sem aviso"), e não muda aqui.

##### O que a tela diz depois

Logo abaixo do botão, uma região `role="status"`, **visível**, em
`--fs-100` e `--cor-texto-suave`, no padrão da região ao lado de Preencher:
existe sempre, fica vazia até o primeiro toque, e o resumo sai com a
próxima mudança no formulário **ou nos contadores**, porque descreve aquele
toque, e envelhece no seguinte.

- **Montou:** "Partes 2, 3 e 4 montadas: 2 Iniciando conversas e 1
  Explicando suas crenças, de irmãs. Agora, Preencher sugere os nomes." Com
  uma: "Parte 3 montada: Discurso. Agora, Preencher sugere os nomes." Os
  números são os que aparecem nos títulos dos cartões, inclusive o do
  cartão em branco reaproveitado: para o dono, ele também foi montado. A
  última frase aponta o próximo passo, que é a razão de o bloco existir.
- **Nada a montar:** "Nada a montar: a semana já tem todas essas partes."
  Com todos os contadores em zero: "Nada a montar: todas as contagens estão
  em zero."
- **Sobrou na tela** (junta-se a qualquer um dos dois acima): "A semana tem
  2 Iniciando conversas, e você contou 1. O Mii não tira partes: se sobrou,
  use Remover no cartão." Com mais de uma parte nessa situação, uma frase
  só: "Há mais partes na tela do que você contou em Iniciando conversas e
  Leitura da Bíblia. O Mii não tira partes: se sobrou, use Remover no
  cartão." Sem esta frase, a pessoa que zerou a Leitura e a viu continuar lá
  concluiria que o botão não funcionou.
- **Explicando sem grupo:** "A Parte 3, Explicando suas crenças, ainda não
  diz se é de irmãs ou de irmão, e ficou fora da conta."

**Por que visível, e não só para leitor de tela**: pelo motivo da região de
Preencher. Quem vê é levado pelo foco até os cartões, mas ao voltar ao
bloco reencontra o resumo, e confere o que o toque fez.

##### Foco e leitor de tela

**Depois de montar, o foco vai para o título da primeira parte montada**
(o `<h2>` "Parte N", com `tabindex="-1"`), como depois de Preencher, e a
página rola até ele. No celular, é o que leva os cartões novos à vista,
logo abaixo de um bloco de 450px. Sem nada montado, o foco **fica no
botão**, e o resumo é a resposta. A ordem entre o foco e o resumo tem a
mesma incerteza da de Preencher, e fica **a confirmar** com o
`revisor-front` no TalkBack e no VoiceOver; a alternativa, se o resumo se
perder, é a mesma: deixar o foco no botão.

**A estrutura para o leitor de tela:**

- o `<summary>` soa "Contar as partes da semana, expandido" (ou
  "recolhido");
- dentro, um `<fieldset>` com o `<legend>` **"Quantas de cada parte"**; o
  apoio fica ligado ao `<fieldset>` por `aria-describedby`. O `<summary>`
  diz para que o bloco serve; a legenda diz a pergunta que os contadores
  respondem — dois textos diferentes, e não o mesmo dito duas vezes;
- cada linha é um `role="group"` com o nome da parte por
  `aria-labelledby`. Nas sublinhas, o nome do grupo junta a parte e o
  grupo: "Explicando suas crenças, irmãs, em dupla". O nome da parte acima
  das sublinhas é texto comum, e não título, pelo motivo dos nomes das
  filas no celular: não entra na lista de títulos ao lado de "Parte 1";
- **os botões se chamam "Menos" e "Mais", seguidos do nome da linha**:
  "Mais Iniciando conversas", "Menos Explicando suas crenças, irmão,
  sozinho". O nome acessível começa pela palavra do símbolo, para o
  controle por voz achar o botão ("toque em mais"), e a parte, como texto
  só para leitor de tela, distingue os catorze botões na lista do leitor;
- **cada botão aponta para o número da linha por `aria-describedby`**, para
  quem chega nele ouvir o valor: "Mais Iniciando conversas, botão, 2";
- **a mudança do número é anunciada** numa região `role="status"` só para
  leitor de tela, uma para o bloco inteiro: "Iniciando conversas: 3." Pelo
  `aria-describedby` sozinho não basta, porque leitores diferentes não
  releem a descrição de um botão que continua com o foco. O texto muda a
  cada toque, então não há o problema do anúncio repetido. Se, no
  aparelho, o valor for lido duas vezes (pela descrição e pela região),
  fica **a confirmar** com o `revisor-front`, e a região é a que fica;
- **o resumo de Montar** é anunciado pela região visível, e a região dos
  contadores não anuncia nada nesse toque.

**Ordem de foco no bloco:** o `<summary>`; em cada linha, de cima para
baixo, "Menos" e "Mais"; e Montar os cartões. Os números, o apoio e o nome
das partes não recebem foco. Na tela inteira: a data, o cartão das filas,
este bloco, os cartões, Acrescentar parte, Preencher, Salvar.

##### Estados

- **Repouso e foco**: os do botão secundário e do `<summary>` das filas,
  com o anel de foco padrão em cada botão de contador.
- **Desabilitado**: só o "−" no zero, como descrito acima. "Mais" e Montar
  nunca.
- **Erro**: Montar não tem erro de validação. As duas respostas da
  conferência da data vão para a região, no estilo da de Preencher.
- **Carregando**: as partes chegam no pedido que já monta o formulário, e o
  bloco segue o carregamento da tela; não há espera própria.
- **Partes desativadas** não têm linha. Numa semana reaberta com uma parte
  desativada, o cartão dela conta para nada, e não aparece no resumo.
- **Nenhuma parte ativa**: o bloco mostra só a frase "Nenhuma parte ativa.
  As partes se cadastram em Cadastro de partes, no Início." Texto, e não
  link, para não perder a semana montada; sem contadores e sem botão.
- **Quem só consulta** não tem o formulário, e não tem o bloco.
- **Estado vazio da tela** (menos de duas irmãs ativas): o formulário não
  aparece, e o bloco também não.

##### O que fica de fora, de propósito

- **Ler a estrutura do Hourglass.** O dono foi claro: não depende de
  exportar nada. Contar é o que ele faz com os olhos.
- **Montar e Preencher num toque só.** Pouparia um toque, e esconderia a
  revisão que acontece entre os dois: é olhando os cartões montados que o
  dono confere se contou certo.
- **Guardar a estrutura de uma semana.** Os contadores não são gravados em
  lugar nenhum; o que se grava são as partes, em Salvar.

##### Contraste

Nada aqui usa cor nova. Os botões de contador são o botão secundário; o
número, os nomes e a legenda são `--cor-texto` sobre `--cor-superficie`; o
apoio e o resumo são `--cor-texto-suave` sobre `--cor-superficie`; o "−" no
zero usa os tokens de desabilitado, que o SC 1.4.3 isenta e que já estão em
"Contraste verificado". Todos esses pares já estão medidos nas tabelas
acima, nos dois temas; não há par novo a calcular.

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

### Território: a semana do campo (06/10/2026)

**O que o dono pediu.** Uma tela da semana do campo, no mesmo espírito de
Registrar semana: o Mii **propõe** o território de cada dia a partir das
preferências, o dono muda o que quiser na mão, e só ao **salvar** a rodada é
atualizada. Quando um território acaba, o dono o registra. Hoje o dono dá um
território de cada vez, num formulário (Dia, Território), e a proposta só
aparece depois de um "Terminou". Duas decisões dele fecham o desenho: **o
território é do dia, em todos os dias** (quem dirigir no sábado pega o do dia
até fechar), e o **Preencher só mexe nos dias vazios**.

**O que muda para ele.** A aba Rodada deixa de ser só uma leitura e vira o
lugar de trabalho do campo. "Em andamento" e "Dar um território" desaparecem,
absorvidos pela semana; a mensagem de segunda passa a morar na mesma tela, já
que é a mesma tabela escrita em texto; e as abas deixam de ser seis.

#### A tela, de cima para baixo

1. **Cabeçalho** "Território", **sem abas**. Se há campanha, o aviso que já
   existe, com o link para ela.
2. **Resumo da rodada**, como está: os três contadores, o mapa e a legenda.
3. **Semana do campo**, o cartão principal (abaixo).
4. **Mensagem de segunda**, um cartão com o texto pronto e **Copiar**.
5. **Registrar território feito**, num `<details>` **fechado**: é o caminho
   manual, para lançar o passado ou o "fez outro", e não o do dia a dia.
6. As listas **Faltam** e **Feitos**, como estão.

#### O cartão "Semana do campo"

Um cartão por **dia com campo** (os que estão ligados em Dias de campo), na
ordem da semana. Num celular, uma coluna; a partir de ~40rem, uma grade de
cartões (`repeat(auto-fill, minmax(17rem, 1fr))`), que é o "calendário" que o
dono descreveu. Não é um calendário de datas: o território **fica com o dia
até acabar**, então a tela mostra o estado de hoje, e não uma semana datada.

**O cartão de um dia**, de cima para baixo:

- **Título:** o dia (`Terça`). **Apoio:** `Dirigentes: A e B` nos dias com
  dirigente fixo; `Quem dirigir pega o território do dia` nos outros.
- **Território:** um `<select>` nativo, rótulo visível, com `Sem território` e
  todos os territórios ativos. **Qualquer um pode ser escolhido**: o que o
  sistema sabe vai como sinal ao lado do número na lista (`Território 7, já
  feito nesta rodada`, `Território 9, em mãos na quinta`), e nunca como
  bloqueio. É o princípio de sempre: o sistema propõe e sinaliza.
- **Etiqueta de situação**, com texto (a cor sozinha não diz nada), no mesmo
  componente das etiquetas de Registrar semana:
  - `Em mãos`: salvo, e é o que o dia tem hoje;
  - `Proposto pelo Mii`, com o motivo (`preferido do dia`, `o de menor
    número`): rascunho, ainda não salvo;
  - `Escolhido por você`: rascunho que o dono mudou;
  - os avisos que o servidor já devolve ao salvar: `Já foi feito nesta
    rodada`, `Está em mãos em outro dia`, `Não é o proposto pela rodada`.
- **Terminou**, só no dia que tem território **salvo** em mãos: o campo da
  data (hoje, por padrão) e o botão. Nos dias **sem dirigente fixo** (o sábado
  e o domingo), aparece antes o `<select>` **Quem dirigiu**, e sem ele nada é
  registrado. Nos dias com dirigente fixo, vale o primeiro deles, como hoje.

**Os botões do cartão**, no fim, juntos e em ordem de uso:

- **Preencher.** Propõe território **só para os dias vazios**: sem território
  em mãos e sem rascunho. O que o dono já escolheu **fica**, e o que o dia já
  tinha em mãos não é tocado, porque o território fica até terminar. Anuncia
  num `role="status"` o que fez (`Propus território para 3 dias. Os outros
  já tinham.`) e leva o foco ao título do primeiro dia preenchido, como o
  Preencher de Registrar semana.
- **Salvar semana.** Grava só os rascunhos, um dia por vez, e recarrega a
  rodada. Mostra os avisos de cada dia, e nenhum impede a gravação. Sem
  rascunho, fica `aria-disabled`, com o porquê escrito ao lado (`Nada para
  salvar`), e continua na ordem de foco: o mesmo padrão do "−" no zero dos
  contadores.

**Depois de um Terminou.** O território sai das mãos do dia, entra como
feito, e o dia ganha **a proposta do próximo como rascunho no próprio
cartão** (hoje ela abre um cartão à parte, "Proposto", com um botão "Dar este
território"). O dono revisa e salva junto com o resto.

#### A mensagem de segunda

Fica abaixo da semana, com o texto que o dono cola no grupo e o botão
**Copiar**. Duas regras:

- **Usa o que foi salvo**, e não os rascunhos. A frase de apoio diz isso
  (`A mensagem usa o que foi salvo.`), porque uma mensagem com território que
  ninguém gravou seria um erro silencioso.
- **`Quem dirige` é um campo só da mensagem**, opcional, por dia. Nos dias com
  dirigente fixo vem preenchido (e, onde há dois que se alternam, sugere o que
  vem depois de quem foi na última mensagem, lembrado no aparelho, como hoje);
  no sábado e no domingo fica em branco, e a linha sai sem nome
  (`Sábado - 21`) se o dono não escolher. **Esse campo não é gravado na
  rodada**: o território é do dia, e quem dirige só importa para o texto.

#### As abas

**Território** deixa de ter abas: é uma tela só. Campanha, Dias de campo e o
cadastro de Territórios saem dela e vão para **um** item da coluna lateral,
**Cadastro do campo**, ao lado de Cadastro de partes, com as três como abas
dentro dele. A lateral cresce em um item, e não em três. A campanha em
andamento continua aparecendo como aviso na tela Território.

#### O que o servidor passa a oferecer

`GET /api/rodada/propostas?dias=6&dias=7&reservados=3&reservados=9` (o
parâmetro se repete): propõe um território para **cada** um dos dias pedidos,
sem repetir.

- `dias`: os dias a preencher. O servidor **descarta** os que já têm território
  em mãos (a regra "o território fica até terminar" vive nele, e não só na tela).
- `reservados`: territórios que o dono já escolheu nos rascunhos e que não
  podem ser propostos de novo.
- Os livres são os territórios ativos, que não foram feitos nesta rodada, que
  ninguém tem em mãos e que não estão reservados.
- **Duas passadas**: primeiro, cada dia pedido, na ordem da semana, recebe o
  primeiro **preferido do dia** que ainda esteja livre; depois, os dias que
  sobraram recebem o livre de **menor número**. Sem livre, o motivo é
  `todos_em_maos` ou `rodada_completa`, como na proposta de um dia só.
- Resposta: `{"propostas": [...]}`, cada uma com `dia_da_semana`,
  `territorio_id` (ou nulo) e `motivo`, na ordem da semana e só para os dias que
  ele aceitou. Pedido sem `dias`, com dia fora de 1 a 7 ou com mais de sete dias
  é `422`. Quem só consulta também pode ler: a rota não grava nada.

A decisão de lógica nova é essa, e vai com testes: sem repetir território entre
os dias, preferência antes de menor número, dia que já tem território
descartado, `reservados` respeitados, campanha (usa a rodada ativa, como a
proposta de hoje) e rodada sem nada feito.

#### Acessibilidade

- Cada cartão é uma `<section>` com o título do dia (`aria-labelledby`); o
  rótulo do território e o de "Quem dirigiu" são visíveis, e não só `aria-label`.
- Uma **única** região `role="status"` anuncia o que Preencher, Salvar e
  Terminou fizeram, em vez de uma por cartão.
- As etiquetas dizem a situação com palavras; o contraste é o das etiquetas de
  Registrar semana, que já está medido nos dois temas, então não há par novo.
- Alvos de 48px nos botões e nos `<select>`; seletores nativos no celular.

#### O que não está nesta tela

Um calendário com datas e histórico por semana; "refazer tudo" (o dono quer
Preencher só nos dias vazios); "Outra sugestão" por dia (não foi pedido); desfazer
o Salvar; arrastar para reordenar. Tudo isso é funcionalidade nova, e fica fora
até alguém pedir.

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
| **Etiqueta "Este par já aconteceu antes"** (Registrar semana) | aparece esmaecendo; some na hora quando o par muda | `--duracao-curta`, entrada | igual (é opacidade) |
| **Etiquetas da sugestão e "Trocado por você"** (Registrar semana) | aparecem esmaecendo, junto com os nomes; saem na hora | `--duracao-curta`, entrada | igual (é opacidade) |
| **Campo preenchido pela sugestão** (Registrar semana) | fundo `--cor-primaria-suave` que fica 1s e se desfaz, só nos campos que a sugestão tocou | espera 1s, depois `--duracao-longa`, padrão | igual (é cor), em 150ms |
| **Fila recarregada depois de salvar** | as linhas trocam de lugar sem deslizar; a lista nova esmaece para dentro | `--duracao-curta`, entrada | igual (é opacidade) |
| **Ausências** (página da irmã) | o formulário que abre e a confirmação esmaecem para dentro; a linha nova ganha o destaque da "Linha recém-salva"; a linha removida e o formulário fechado saem na hora; a etiqueta "está ausente nesta data" segue as da sugestão | `--duracao-curta`, entrada | igual (é opacidade) |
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
| Fila: posição ("1º") | `--cor-primaria-texto` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 4.5 | passa AA |
| Fila: nome | `--cor-texto` `#2D1F3D` | `#FFFFFF` | **15.27:1** | 4.5 | passa AA |
| Fila: última parte, frase de apoio, "não foi possível conferir" | `--cor-texto-suave` `#4D4D6E` | `#FFFFFF` | **8.07:1** | 4.5 | passa AA |
| Fila: `<summary>` "Ver a fila do rodízio" | `#6E1FBD` | `#FFFFFF` | **8.10:1** | 4.5 | passa AA |
| Fila: anel de foco da área que rola | `--cor-foco` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 3.0 | passa AA |
| Fila: texto do bloco de erro | `--cor-texto` `#2D1F3D` | `--cor-erro-fundo` `#FDE5E5` | **12.74:1** | 4.5 | passa AA |
| Fila: ícone do bloco de erro | `--cor-erro` `#BD1F26` | `#FDE5E5` | **5.17:1** | 3.0 | passa AA |
| Fila: borda do bloco de erro contra o painel | `#BD1F26` | `#FFFFFF` | **6.20:1** | 3.0 | passa AA |
| Etiqueta "Este par já aconteceu antes": texto e ícone | `--cor-erro` `#BD1F26` | `#FDE5E5` | **5.17:1** | 4.5 | passa AA |
| Etiqueta de par repetido: borda contra o cartão da parte | `#BD1F26` | `#FFFFFF` | **6.20:1** | 3.0 | passa AA |
| Sugestão: etiqueta de preferência, texto e ícone | `--cor-atencao` `#6E4D00` | `--cor-atencao-fundo` `#FDF5E5` | **7.11:1** | 4.5 | passa AA |
| Sugestão: borda âmbar contra o cartão | `--cor-atencao-borda` `#A86E00` | `#FFFFFF` | **4.29:1** | 3.0 | passa AA |
| "Trocado por você": texto e ícone | `--roxo-800` `#4D1A94` | `--roxo-100` `#EDE5FD` | **9.11:1** | 4.5 | passa AA |
| "Trocado por você": borda contra o cartão | `--roxo-700` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 3.0 | passa AA |
| Campo em destaque: o nome escolhido | `--cor-texto` `#2D1F3D` | `--cor-primaria-suave` `#EDE5FD` | **12.53:1** | 4.5 | passa AA |
| Campo em destaque: borda contra o cartão (o limite que identifica o campo) | `--cor-borda-campo` `#8080A8` | `#FFFFFF` | **3.77:1** | 3.0 | passa AA |
| Campo em destaque: borda contra o próprio fundo | `#8080A8` | `#EDE5FD` | **3.09:1** | 3.0 | passa AA (por pouco; ver nota) |
| Linhas neutras do cartão ("Não há outra dupla…", "Sugerida para outra data…") | `--cor-texto-suave` `#4D4D6E` | `#FFFFFF` | **8.07:1** | 4.5 | passa AA |
| Frase de apoio e resumo de Preencher, sobre o fundo | `#4D4D6E` | `--cor-fundo` `#F5EDFD` | **7.08:1** | 4.5 | passa AA |
| Bloco de erro de Preencher: borda contra o fundo | `--cor-erro` `#BD1F26` | `#F5EDFD` | **5.44:1** | 3.0 | passa AA |
| Anel de foco no título da parte | `--cor-foco` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 3.0 | passa AA |
| Ausências: etiqueta neutra "Ausente até…" e "Em andamento", no cartão e na linha da lista | `--cor-texto-suave` `#4D4D6E` | `#FFFFFF` | **8.07:1** | 4.5 | passa AA |
| Ausências: a mesma etiqueta na linha da lista pressionada | `#4D4D6E` | `--cor-primaria-suave` `#EDE5FD` | **6.62:1** | 4.5 | passa AA |
| Ausências: etiqueta no cabeçalho da página, sobre o fundo | `#4D4D6E` | `--cor-fundo` `#F5EDFD` | **7.08:1** | 4.5 | passa AA |
| Ausências: período da linha e confirmação | `--cor-texto` `#2D1F3D` | `#FFFFFF` | **15.27:1** | 4.5 | passa AA |
| Ausências: ícone ✓ da confirmação | `--cor-sucesso` `#1A6E4D` | `#FFFFFF` | **6.21:1** | 3.0 | passa AA |
| Ausências: botão de texto "Remover" e seu anel de foco | `--cor-primaria-texto` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 4.5 / 3.0 | passa AA |
| Ausências: borda dos campos de data contra o cartão | `--cor-borda-campo` `#8080A8` | `#FFFFFF` | **3.77:1** | 3.0 | passa AA |
| "Irmã Alfa está ausente nesta data": texto e ícone | `--cor-erro` `#BD1F26` | `--cor-erro-fundo` `#FDE5E5` | **5.17:1** | 4.5 | passa AA |
| "Irmã Alfa está ausente nesta data": borda contra o cartão | `#BD1F26` | `#FFFFFF` | **6.20:1** | 3.0 | passa AA |
| "Não foi possível conferir quem está ausente hoje", sobre o fundo | `#4D4D6E` | `#F5EDFD` | **7.08:1** | 4.5 | passa AA |
| Substituição: botão de texto "Marcar substituição" e seu anel de foco | `--cor-primaria-texto` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 4.5 / 3.0 | passa AA |
| Substituição: legenda e rótulo das caixas | `--cor-texto` `#2D1F3D` | `#FFFFFF` | **15.27:1** | 4.5 | passa AA |
| Substituição: caixa desmarcada / marcada / o visto | `#8080A8` / `#802DD1` / `#FFFFFF` | `#FFFFFF` / `#FFFFFF` / `#802DD1` | **3.77:1** / **6.53:1** / **6.53:1** | 3.0 | passa AA |
| Substituição: anel de foco da caixa | `--cor-foco` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 3.0 | passa AA |
| Substituição: apoio e linha neutra "A marca… saiu" | `--cor-texto-suave` `#4D4D6E` | `#FFFFFF` | **8.07:1** | 4.5 | passa AA |
| Página da irmã: "Depois, cobriu uma parte em…", no cartão / sobre o fundo | `#4D4D6E` | `#FFFFFF` / `#F5EDFD` | **8.07:1** / **7.08:1** | 4.5 | passa AA |
| Partes: botão de opção desmarcado (borda) | `--cor-borda-campo` `#8080A8` | `#FFFFFF` | **3.77:1** | 3.0 | passa AA |
| Partes: botão de opção marcado (anel e ponto) | `--cor-primaria` `#802DD1` | `#FFFFFF` | **6.53:1** | 3.0 | passa AA |
| Partes: anel de foco do botão de opção | `--cor-foco` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 3.0 | passa AA |
| Partes: rótulo da opção / apoio da opção | `#2D1F3D` / `#4D4D6E` | `#FFFFFF` | **15.27:1** / **8.07:1** | 4.5 | passa AA |
| Partes: aviso "Hoje, 14 irmãs estão marcadas…" | `--cor-texto` `#2D1F3D` | `#FFFFFF` | **15.27:1** | 4.5 | passa AA |
| Partes e irmãos: segunda e terceira linha da lista ("Irmãos, sozinho", "Para irmãos, anda junto com…", as partes do irmão) e apoio da caixa de duas partes | `#4D4D6E` | `#FFFFFF` / `#EDE5FD` (pressionada) | **8.07:1** / **6.62:1** | 4.5 | passa AA |
| Etiqueta neutra "Agora só de irmãos", "Desativado" | `#4D4D6E` | `#FFFFFF` | **8.07:1** | 4.5 | passa AA |
| Início: linha "Cadastro de partes", nome / apoio | `#2D1F3D` / `#4D4D6E` | `#FFFFFF` | **15.27:1** / **8.07:1** | 4.5 | passa AA |
| Início: título "Cadastros", sobre o fundo | `#2D1F3D` | `--cor-fundo` `#F5EDFD` | **13.40:1** | 4.5 | passa AA |
| Irmãos: cartão "Ainda não há partes para irmãos", título / apoio | `#2D1F3D` / `#4D4D6E` | `#FFFFFF` | **15.27:1** / **8.07:1** | 4.5 | passa AA |
| Parte 21: "Quem faz esta parte", rádio desmarcado / marcado / anel de foco | `#8080A8` / `#802DD1` / `#6E1FBD` | `#FFFFFF` | **3.77:1** / **6.53:1** / **8.10:1** | 3.0 | passa AA |
| Parte 21: legenda e rótulos das opções; rótulo "Irmão" | `--cor-texto` `#2D1F3D` | `#FFFFFF` | **15.27:1** | 4.5 | passa AA |
| Parte 21: "Escolha a parte primeiro…", apoio do grupo e linhas neutras ("…saíram desta parte", "Ao salvar, ela vai para o começo", "O Mii ainda não sugere irmãos") | `--cor-texto-suave` `#4D4D6E` | `#FFFFFF` | **8.07:1** | 4.5 | passa AA |
| Parte 21: "Irmão Alfa está ausente nesta data", texto e ícone / borda contra o cartão | `#BD1F26` | `#FDE5E5` / `#FFFFFF` | **5.17:1** / **6.20:1** | 4.5 / 3.0 | passa AA |
| Página do irmão: "Última parte", nomes das partes e números, no cartão / sobre o fundo | `#2D1F3D` | `#FFFFFF` / `#F5EDFD` | **15.27:1** / **13.40:1** | 4.5 | passa AA |
| Parte 22: etiqueta "…já tem parte em outubro…", texto e ícone | `--cor-atencao` `#6E4D00` | `--cor-atencao-fundo` `#FDF5E5` | **7.11:1** | 4.5 | passa AA |
| Parte 22: a mesma etiqueta, borda contra o cartão | `--cor-atencao-borda` `#A86E00` | `#FFFFFF` | **4.29:1** | 3.0 | passa AA |
| Parte 22: marca neutra "Já tem parte em…" na fila | `--cor-texto-suave` `#4D4D6E` | `#FFFFFF` | **8.07:1** | 4.5 | passa AA |
| Parte 22: `<h2>` "Filas do rodízio" e nomes das filas dos irmãos | `--cor-texto` `#2D1F3D` | `#FFFFFF` | **15.27:1** | 4.5 | passa AA |
| Parte 22: `<summary>` "Fila das irmãs", "Filas dos irmãos" e anel de foco | `--cor-primaria-texto` `#6E1FBD` | `#FFFFFF` | **8.10:1** | 4.5 / 3.0 | passa AA |
| Parte 22: apoio das filas dos irmãos, "fez em 07/10", linhas neutras novas | `--cor-texto-suave` `#4D4D6E` | `#FFFFFF` | **8.07:1** | 4.5 | passa AA |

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
| Fila: posição ("1º") | `--cor-primaria-texto` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 4.5 | passa AA |
| Fila: nome | `--cor-texto` `#F5F5FA` | `#2D1F3D` | **14.05:1** | 4.5 | passa AA |
| Fila: última parte, frase de apoio, "não foi possível conferir" | `--cor-texto-suave` `#D1D1E5` | `#2D1F3D` | **10.16:1** | 4.5 | passa AA |
| Fila: `<summary>` "Ver a fila do rodízio" | `#BDA8F5` | `#2D1F3D` | **7.33:1** | 4.5 | passa AA |
| Fila: anel de foco da área que rola | `--cor-foco` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 3.0 | passa AA |
| Fila: texto do bloco de erro | `--cor-texto` `#F5F5FA` | `--cor-erro-fundo` `#4D1F1F` | **12.62:1** | 4.5 | passa AA |
| Fila: ícone do bloco de erro | `--cor-erro` `#FDA8A8` | `#4D1F1F` | **7.41:1** | 3.0 | passa AA |
| Fila: borda do bloco de erro contra o painel | `#FDA8A8` | `#2D1F3D` | **8.25:1** | 3.0 | passa AA |
| Etiqueta "Este par já aconteceu antes": texto e ícone | `--cor-erro` `#FDA8A8` | `#4D1F1F` | **7.41:1** | 4.5 | passa AA |
| Etiqueta de par repetido: borda contra o cartão da parte | `#FDA8A8` | `#2D1F3D` | **8.25:1** | 3.0 | passa AA |
| Sugestão: etiqueta de preferência, texto e ícone | `--cor-atencao` `#F5BD6E` | `--cor-atencao-fundo` `#4D2D00` | **7.33:1** | 4.5 | passa AA |
| Sugestão: borda âmbar contra o cartão | `--cor-atencao-borda` `#F5BD6E` | `#2D1F3D` | **9.01:1** | 3.0 | passa AA |
| "Trocado por você": texto e ícone | `--roxo-200` `#D1BDFA` | `--roxo-800` `#4D1A94` | **6.54:1** | 4.5 | passa AA |
| "Trocado por você": borda contra o cartão | `--roxo-300` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 3.0 | passa AA |
| Campo em destaque: o nome escolhido | `--cor-texto` `#F5F5FA` | `--cor-primaria-suave` `#4D1A94` | **10.22:1** | 4.5 | passa AA |
| Campo em destaque: borda contra o cartão (o limite que identifica o campo) | `--cor-borda-campo` `#8080A8` | `#2D1F3D` | **4.05:1** | 3.0 | passa AA |
| Campo em destaque: borda contra o próprio fundo | `#8080A8` | `#4D1A94` | **2.94:1** | — | não é o limite do campo; ver nota |
| Linhas neutras do cartão | `--cor-texto-suave` `#D1D1E5` | `#2D1F3D` | **10.16:1** | 4.5 | passa AA |
| Frase de apoio e resumo de Preencher, sobre o fundo | `#D1D1E5` | `--cor-fundo` `#1A141F` | **12.00:1** | 4.5 | passa AA |
| Bloco de erro de Preencher: borda contra o fundo | `--cor-erro` `#FDA8A8` | `#1A141F` | **9.75:1** | 3.0 | passa AA |
| Anel de foco no título da parte | `--cor-foco` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 3.0 | passa AA |
| Ausências: etiqueta neutra "Ausente até…" e "Em andamento", no cartão e na linha da lista | `--cor-texto-suave` `#D1D1E5` | `#2D1F3D` | **10.16:1** | 4.5 | passa AA |
| Ausências: a mesma etiqueta na linha da lista pressionada | `#D1D1E5` | `--cor-primaria-suave` `#4D1A94` | **7.38:1** | 4.5 | passa AA |
| Ausências: etiqueta no cabeçalho da página, sobre o fundo | `#D1D1E5` | `--cor-fundo` `#1A141F` | **12.00:1** | 4.5 | passa AA |
| Ausências: período da linha e confirmação | `--cor-texto` `#F5F5FA` | `#2D1F3D` | **14.05:1** | 4.5 | passa AA |
| Ausências: ícone ✓ da confirmação | `--cor-sucesso` `#80D1A8` | `#2D1F3D` | **8.44:1** | 3.0 | passa AA |
| Ausências: botão de texto "Remover" e seu anel de foco | `--cor-primaria-texto` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 4.5 / 3.0 | passa AA |
| Ausências: borda dos campos de data contra o cartão | `--cor-borda-campo` `#8080A8` | `#2D1F3D` | **4.05:1** | 3.0 | passa AA |
| "Irmã Alfa está ausente nesta data": texto e ícone | `--cor-erro` `#FDA8A8` | `--cor-erro-fundo` `#4D1F1F` | **7.41:1** | 4.5 | passa AA |
| "Irmã Alfa está ausente nesta data": borda contra o cartão | `#FDA8A8` | `#2D1F3D` | **8.25:1** | 3.0 | passa AA |
| "Não foi possível conferir quem está ausente hoje", sobre o fundo | `#D1D1E5` | `#1A141F` | **12.00:1** | 4.5 | passa AA |
| Substituição: botão de texto "Marcar substituição" e seu anel de foco | `--cor-primaria-texto` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 4.5 / 3.0 | passa AA |
| Substituição: legenda e rótulo das caixas | `--cor-texto` `#F5F5FA` | `#2D1F3D` | **14.05:1** | 4.5 | passa AA |
| Substituição: caixa desmarcada / marcada / o visto | `#8080A8` / `#BDA8F5` / `#1F142D` | `#2D1F3D` / `#2D1F3D` / `#BDA8F5` | **4.05:1** / **7.33:1** / **8.43:1** | 3.0 | passa AA |
| Substituição: anel de foco da caixa | `--cor-foco` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 3.0 | passa AA |
| Substituição: apoio e linha neutra "A marca… saiu" | `--cor-texto-suave` `#D1D1E5` | `#2D1F3D` | **10.16:1** | 4.5 | passa AA |
| Página da irmã: "Depois, cobriu uma parte em…", no cartão / sobre o fundo | `#D1D1E5` | `#2D1F3D` / `#1A141F` | **10.16:1** / **12.00:1** | 4.5 | passa AA |
| Partes: botão de opção desmarcado (borda) | `--cor-borda-campo` `#8080A8` | `#2D1F3D` | **4.05:1** | 3.0 | passa AA |
| Partes: botão de opção marcado (anel e ponto) | `--cor-primaria` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 3.0 | passa AA |
| Partes: anel de foco do botão de opção | `--cor-foco` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 3.0 | passa AA |
| Partes: rótulo da opção / apoio da opção | `#F5F5FA` / `#D1D1E5` | `#2D1F3D` | **14.05:1** / **10.16:1** | 4.5 | passa AA |
| Partes: aviso "Hoje, 14 irmãs estão marcadas…" | `--cor-texto` `#F5F5FA` | `#2D1F3D` | **14.05:1** | 4.5 | passa AA |
| Partes e irmãos: segunda e terceira linha da lista e apoio da caixa de duas partes | `#D1D1E5` | `#2D1F3D` / `#4D1A94` (pressionada) | **10.16:1** / **7.38:1** | 4.5 | passa AA |
| Etiqueta neutra "Agora só de irmãos", "Desativado" | `#D1D1E5` | `#2D1F3D` | **10.16:1** | 4.5 | passa AA |
| Início: linha "Cadastro de partes", nome / apoio | `#F5F5FA` / `#D1D1E5` | `#2D1F3D` | **14.05:1** / **10.16:1** | 4.5 | passa AA |
| Início: título "Cadastros", sobre o fundo | `#F5F5FA` | `--cor-fundo` `#1A141F` | **16.6:1** | 4.5 | passa AA |
| Irmãos: cartão "Ainda não há partes para irmãos", título / apoio | `#F5F5FA` / `#D1D1E5` | `#2D1F3D` | **14.05:1** / **10.16:1** | 4.5 | passa AA |
| Parte 21: "Quem faz esta parte", rádio desmarcado / marcado / anel de foco | `#8080A8` / `#BDA8F5` / `#BDA8F5` | `#2D1F3D` | **4.05:1** / **7.33:1** / **7.33:1** | 3.0 | passa AA |
| Parte 21: legenda e rótulos das opções; rótulo "Irmão" | `--cor-texto` `#F5F5FA` | `#2D1F3D` | **14.05:1** | 4.5 | passa AA |
| Parte 21: "Escolha a parte primeiro…", apoio do grupo e linhas neutras | `--cor-texto-suave` `#D1D1E5` | `#2D1F3D` | **10.16:1** | 4.5 | passa AA |
| Parte 21: "Irmão Alfa está ausente nesta data", texto e ícone / borda contra o cartão | `#FDA8A8` | `#4D1F1F` / `#2D1F3D` | **7.41:1** / **8.25:1** | 4.5 / 3.0 | passa AA |
| Página do irmão: "Última parte", nomes das partes e números, no cartão / sobre o fundo | `#F5F5FA` | `#2D1F3D` / `#1A141F` | **14.05:1** / **16.60:1** | 4.5 | passa AA |
| Parte 22: etiqueta "…já tem parte em outubro…", texto e ícone | `--cor-atencao` `#F5BD6E` | `--cor-atencao-fundo` `#4D2D00` | **7.33:1** | 4.5 | passa AA |
| Parte 22: a mesma etiqueta, borda contra o cartão | `--cor-atencao-borda` `#F5BD6E` | `#2D1F3D` | **9.01:1** | 3.0 | passa AA |
| Parte 22: marca neutra "Já tem parte em…" na fila | `--cor-texto-suave` `#D1D1E5` | `#2D1F3D` | **10.16:1** | 4.5 | passa AA |
| Parte 22: `<h2>` "Filas do rodízio" e nomes das filas dos irmãos | `--cor-texto` `#F5F5FA` | `#2D1F3D` | **14.05:1** | 4.5 | passa AA |
| Parte 22: `<summary>` "Fila das irmãs", "Filas dos irmãos" e anel de foco | `--cor-primaria-texto` `#BDA8F5` | `#2D1F3D` | **7.33:1** | 4.5 / 3.0 | passa AA |
| Parte 22: apoio das filas dos irmãos, "fez em 07/10", linhas neutras novas | `--cor-texto-suave` `#D1D1E5` | `#2D1F3D` | **10.16:1** | 4.5 | passa AA |

**Os pares da Parte 22 (01/10/2026) não trazem cor nova.** A etiqueta do
mês usa a severidade âmbar, medida desde a primeira versão deste documento;
a conta do tema claro está refeita em "Contraste", no fim de "O rodízio dos
irmãos e a regra do mês". No escuro, a mesma etiqueta dá 7.33:1, o número
já declarado para "Fora da ordem do rodízio". Nenhum par reprovado, nenhum
"a confirmar" de cor. Fica **a confirmar** um ponto que não é de cor: a
partir de qual versão o Safari do iPhone e o Chrome do Android respeitam o
`name` do `<details>` (ver "O painel: duas seções, uma aberta por vez").

**Os pares da Parte 21 (01/10/2026) não trazem cor nova.** Todos reusam
papéis já medidos: o botão de opção do Cadastro de partes, as linhas
neutras, a etiqueta vermelha de ausência e o texto comum da página. Os
números foram repetidos para a tabela ficar completa; nenhum par reprovado,
nenhum "a confirmar" de cor. Fica **a confirmar** um ponto que não é de
cor: se o anúncio da troca de grupo atropela o da opção marcada no
TalkBack e no VoiceOver (ver "Ordem de foco e leitor de tela", em "Parte de
irmão").

**Os pares do cadastro de partes e irmãos (01/10/2026) não trazem cor
nova.** O botão de opção usa exatamente as cores da caixa de seleção. Dois
números não estavam declarados em lugar nenhum, embora o par já existisse
na tela (o `<h1>` sobre o fundo): o texto comum sobre o fundo da
aplicação. No claro, `#F5EDFD` tem luminância **0.8707** (canais 245, 237 e
253: 0.9130, 0.8469 e 0.9821), e (0.8707 + 0.05) / (0.0187 + 0.05) =
**13.40:1**. No escuro, `#1A141F` tem **0.0082** (canais 26, 20 e 31:
0.0103, 0.0070 e 0.0137), e (0.9162 + 0.05) / (0.0082 + 0.05) = **16.60:1**.
Nenhum par reprovado. Fica **a confirmar** um número que não é de cor: se
"Registrar" cabe inteiro numa coluna de 80px a 320px (ver a navegação da
Parte 20).

**Os pares da substituição (30/09/2026) não trazem cor nova.** Todos reusam
papéis já medidos. Conferi de novo o que decide o botão de texto:
`#6E1FBD` tem luminância **0.0797** (canais 110, 31 e 189: 0.1559, 0.0137 e
0.5090), e contra o branco dá (1.0 + 0.05) / (0.0797 + 0.05) = **8.10:1**.
Nenhum par reprovado; nenhum "a confirmar".

**Os pares das ausências (30/09/2026) não trazem cor nova.** Todos reusam
papéis já medidos — a etiqueta neutra, a severidade vermelha, o sucesso, o
botão de texto, a borda de campo —, e os números foram repetidos nas
tabelas para ficarem completas. Conferi o que mais pesa, a etiqueta neutra
na linha pressionada: `#4D4D6E` tem luminância **0.0802** (canais 77, 77 e
110: 0.0743, 0.0743 e 0.1559), e contra `#EDE5FD` dá (0.8113 + 0.05) /
(0.0802 + 0.05) = **6.62:1**. A borda dessa etiqueta, `--cor-borda-campo`,
dá 3.09:1 sobre a linha pressionada e não precisa de 3:1: a etiqueta não é
clicável e o texto é que informa.

**Os pares da sugestão (parte 16).** Quase todos já estavam medidos, porque
as três severidades da etiqueta foram calculadas antes de existir tela que as
usasse. Dois números saíram agora. A luminância de `#8080A8` é **0.2285**
(canais 128, 128 e 168: 0.2159, 0.2159 e 0.3912 depois de deslinearizar), e
a borda do campo contra o destaque dá (0.8113 + 0.05) / (0.2285 + 0.05) =
**3.09:1** no claro e (0.2285 + 0.05) / (0.0446 + 0.05) = **2.94:1** no
escuro. O vermelho de erro do escuro sobre o fundo da aplicação, que não
estava medido porque até aqui o bloco de erro vivia dentro de cartões, dá
(0.5172 + 0.05) / (0.0082 + 0.05) = **9.75:1**.

**Por que os 2.94:1 do destaque no escuro não reprovam.** O SC 1.4.11 pede
3:1 para a informação visual **necessária para identificar o componente**, e
o que identifica um campo é o limite dele contra o que está em volta: a borda
contra o cartão, que continua em 4.05:1 durante o destaque. A borda contra o
próprio preenchimento é um contorno interno, e o preenchimento dura pouco
mais de um segundo. O número fica declarado para ninguém ter de refazer a
conta, e para não se usar `--cor-primaria-suave` como fundo **permanente** de
campo no escuro sem rever a borda.

Luminâncias novas usadas nesta tabela, para quem quiser refazer a conta:
`#EDE5FD` = 0.8113, `#4D1A94` = 0.0446, `#D1BDFA` = 0.5685,
`#1A6E4D` = 0.1191, `#80D1A8` = 0.5302. Acrescentadas em 30/09/2026, para
a fila e o par repetido: `#FDE5E5` = 0.8258, `#BD1F26` = 0.1194,
`#4D1F1F` = 0.0266, `#FDA8A8` = 0.5172, `#2D1F3D` = 0.0187,
`#F5F5FA` = 0.9162. Os dois pares que não estavam medidos em lugar nenhum
eram o texto comum sobre o fundo de erro — o bloco de erro do login usava
esse par sem que ele tivesse número declarado —, e saem em 12.74:1 (claro)
e 12.62:1 (escuro).

**Um par que não precisa de 3:1: a borda da etiqueta neutra "Só ajudante"
na fila.** Ela é `--cor-borda-campo`, que já dá 3.77:1 no claro e 4.05:1 no
escuro, mas nem precisaria: a etiqueta não é clicável e o texto é que
informa. O número está aqui para ninguém ter de refazer a conta.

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

### 7. A fila e o par repetido em Registrar semana (30/09/2026)

O dono decidiu o quê: a fila dentro de Registrar semana (painel a partir de
64rem, `<details>` no celular), a posição em cada opção e a etiqueta de par
repetido. As escolhas abaixo são de **como**, e foram minhas, com uma
exceção já decidida por ele. Todas são reversíveis sem redesenho.

> ### Decidido em 30/09/2026
>
> **A ordem das opções é a da fila**, nas duas seleções e dentro de cada
> `<optgroup>`, com ordem alfabética enquanto a fila carrega ou se ela
> falhar. A recomendação era a alfabética — mais fácil para achar um nome
> já decidido e igual de um mês para o outro —, e o dono preferiu a fila,
> porque é por ela que ele escolhe: o topo do seletor passa a ser a
> recomendação. A alternativa fica na tabela pelo mesmo motivo dos outros
> itens.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| Ordem das opções nas seleções | **Pela fila** — decidido pelo dono | Alfabética — recomendação original, recusada |
| Ordem dos fatos na opção | **Nome · impedimento · cadastro · posição · última vez**, com " · " entre todos | Posição antes do nome ("1º · Irmã Alfa"), como no painel — recusada: quebra o atalho de digitar letras, gasta com um número o começo do campo fechado e soma um segundo número ao que o leitor de tela já anuncia |
| Fila no celular | **Lista inteira, sem rolagem interna** | Altura limitada com rolagem própria — deixaria as partes mais perto, ao preço de uma rolagem dentro da outra |
| Recarga da fila que falha depois de salvar | **Tira a lista antiga** e mostra o erro | Manter a lista antiga com um aviso de "desatualizada" — mais informação na tela, mas uma fila errada no topo |
| Severidade da etiqueta de par repetido | **Regra forte cedeu** (vermelho, círculo), como a tabela das severidades já previa | Escolha manual (roxo, lápis) — mais gentil, mas iguala uma repetição de par a uma troca qualquer |

**Três observações que não desenhei**, por serem funcionalidade nova:

- **Tocar numa linha da fila para escolher a irmã.** Pouparia abrir a
  seleção, mas precisa decidir em qual parte e em qual papel ela entra.
- **Marcar na fila quem já está no rascunho desta semana** ("na Parte 1").
  O dado existe no próprio formulário, e ajudaria a não escolher duas vezes
  a mesma pessoa; hoje isso aparece só dentro das seleções.
- **Avisar o par repetido antes de escolher**, com um fato a mais na opção
  de ajudante ("· já fez com ela"). Seria o aviso no momento mais barato,
  mas é um sexto fato numa linha que o celular já corta.

### 8. A sugestão dentro de Registrar semana (30/09/2026)

O dono decidiu o quê: não há tela nova, Registrar semana ganha Preencher e
Outra sugestão, Preencher mantém o que foi escolhido, a sugestão conta o
histórico inteiro menos a data em edição, e Outra sugestão evita as duplas
recusadas. As escolhas abaixo são de **como**, e foram minhas. As cinco
primeiras mudam o que o dono vai sentir ao usar, e valem a conversa. Todas
são reversíveis sem redesenho.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| Nome do botão final | **"Salvar semana"**, como hoje: verdadeiro para registrar o passado, corrigir e aceitar sugestões | "Confirmar semana", do `CLAUDE.md`, que só é verdadeiro no terceiro caso |
| Falta tipo numa parte a preencher | **Tudo ou nada**: nada é preenchido, erro no campo, foco nele, como em Salvar | Preencher o que tem tipo e marcar o resto; poupa um toque, mas deixa o resultado pela metade e o foco sem destino claro |
| O que Outra sugestão refaz | **A dupla inteira**; para manter uma irmã, esvaziar o outro campo e usar Preencher | Trocar só o nome que veio da sugestão; exigiria lembrar e mostrar a origem de cada campo |
| Distinguir parte sugerida | **Destaque passageiro** nos campos que a sugestão tocou, e nenhuma marca permanente | Etiqueta permanente "Sugestão do Mii", que estaria em todas as partes depois de um Preencher |
| Foco depois de Preencher | **Título da primeira parte sugerida** | Ficar no botão; mais previsível para o leitor de tela, mas obriga a rolar para cima para conferir |
| Onde fica Preencher | **Embaixo das partes**, depois de "Acrescentar parte" | Logo depois da data, no alto; mais visível na chegada, mas tocado antes de haver tipos |
| Quando Outra sugestão aparece | **Só com a dupla completa** | Sempre, agindo como Preencher numa parte vazia; dois nomes para a mesma ação |
| Trocar o tipo de uma parte sugerida | **Conta como troca**: saem as etiquetas, entra "Trocado por você" | Manter as etiquetas; mas "Fora da ordem" foi calculado para o tipo antigo |
| Voltar à dupla sugerida | **As etiquetas voltam** e "Trocado por você" sai | Ficar marcada como trocada para sempre |
| Mudança durante o pedido | **Resposta descartada**, com aviso para tocar de novo | Aplicar só nos campos ainda vazios; arrisca pôr a mesma irmã em duas partes |
| Apoio do cabeçalho | **"Copie do Hourglass as partes desta reunião. Preencher sugere as duplas."** | Manter a frase atual, que não conta que a tela agora sugere |

**Duas observações que não desenhei**, por serem funcionalidade nova:

- **Conferir as preferências numa dupla escolhida à mão.** Hoje só o par
  repetido é conferido em qualquer dupla; "Fora da ordem" e "Repetiu o
  papel…" só existem na sugestão. Um pedido ao backend que avaliasse uma
  dupla qualquer permitiria trocar "Trocado por você" pelas etiquetas reais
  da dupla nova.
- **Recomeçar as recusadas.** Quando Outra sugestão chega a "não há outra
  dupla", o dono não tem como rever as que recusou, exceto escolhendo à mão.
  Um "recomeçar" resolveria, ao preço de mais um botão no cartão.

### 9. As ausências (30/09/2026)

O dono decidiu o quê: a ausência é um período de datas inclusivas, sem
motivo, cadastrado na página da irmã; a sugestão nunca escolhe quem está
ausente; a escolha manual avisa e aceita; a fila mostra "ausente até…" sem
tirar ninguém do lugar. As escolhas abaixo são de **como**, e foram minhas.
**A primeira desfaz uma decisão confirmada em 29/09/2026 e precisa do
dono**; as outras são reversíveis sem redesenho.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Onde ficam as ausências de quem é só ajudante** | **Uma página mínima para ela** (cabeçalho, Editar, Ausências), no mesmo endereço das outras; a linha da lista passa a abrir a página | No formulário de edição — recusada: dois lugares para a mesma coisa, que ainda muda de lugar ao desmarcar "Só ajudante"; dois jeitos de salvar na mesma tela; e quem só consulta não veria. Página completa com o histórico como ajudante — recusada por escopo, e continua possível depois |
| Lugar da seção na página | **Entre "Última parte" e "Partes como principal"** | No fim, atrás da lista de ajudantes |
| Ausências passadas | **Recolhidas num `<details>`** | Somem — recusada: o dono registra semanas passadas, e um aviso sem causa visível não se confere |
| Acrescentar | **Botão que abre o formulário no lugar** | Formulário sempre aberto; modal |
| Rótulos | **"Primeiro dia" e "Último dia"**, com "Os dois dias contam." | "De" e "Até" — "até" é ambíguo |
| Remover | **Sem confirmação**, com as datas na mensagem de sucesso | "Tem certeza?" — gastaria a confirmação guardada para o irreversível |
| Sobreposição | **Aceita, com aviso**, como o nome repetido | Recusar como erro |
| Marca na lista de irmãs | **"Ausente até 12/10" só para quem está ausente hoje** | Mostrar também as futuras |
| Posição do fato na opção | **Em 3º**: nome · impedimento · ausência · cadastro · posição · última vez | Junto do impedimento — recusada: impedimento é erro ao salvar, ausência é aviso |
| Lugar da ausente na seleção | **Fica na posição dela na fila** | Ir para o fim do grupo, ou para um grupo "Ausentes" — recusada: contradiz a fila e faria o número mentir |
| Aviso no cartão | **Etiqueta "Regra forte cedeu"**, "Irmã Alfa está ausente nesta data", antes de todas | Âmbar, igual a "fora da ordem"; linha neutra, que fala da conferência e não da dupla |
| Referência de data em Registrar semana | **A data da reunião; sem data, nenhuma marca**, e uma frase dizendo por quê | Hoje — recusada: a reunião montada quase nunca é hoje |

**Duas observações que não desenhei**, por serem funcionalidade nova:

- **O histórico como ajudante** na página de quem é só ajudante (com quem
  fez, quantas vezes, a última parte). A página mínima já é o lugar dele.
- **Uma visão das ausências de todas**, por período ("quem está fora em
  outubro?"). Pouparia abrir página por página ao montar o mês, mas é uma
  tela nova, e o dono pediu as ausências sem item novo no menu.

### 10. A substituição (30/09/2026)

O dono decidiu o quê: uma marca "substituta" por papel; a fila e a "Última
parte" ignoram a parte de quem foi substituta; o par e a contagem contam. As
escolhas abaixo são de **como**, e foram minhas. **As quatro primeiras mudam
o que ele vai sentir ao usar, e valem a conversa**; todas são reversíveis
sem redesenho.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Em que semanas o controle aparece** | **Em qualquer semana**, com a dupla completa | Só na reaberta — recusada: o dono registra semanas passadas do zero. Na reaberta ou em data de hoje para trás — limpa o planejamento do mês, mas a regra é invisível e bloqueia a substituição avisada antes da reunião |
| **Trocar o nome de um papel marcado** | **A marca daquele papel sai**, com linha neutra e anúncio dizendo por quê | A marca fica com o papel — um toque a menos ao corrigir quem cobriu, mas transfere a marca, calada, a outra pessoa |
| **Página da irmã** | **Uma linha abaixo de "Última parte"**, "Depois, cobriu uma parte em…", e um texto de vazio novo | Nada — a página mostraria uma última parte antiga, e o dono acharia que o registro se perdeu |
| **Fila** | **Nada muda na linha** | "· cobriu em 30/09" na linha de baixo — responde ali "por que ela está tão alto?", ao preço de duas datas a comparar e de uma linha que quebra |
| Forma do controle | **Botão de texto "Marcar substituição"** que abre um grupo com uma caixa por papel | Caixa sempre à vista abaixo de cada seleção — vínculo espacial com o papel, mas uns 100px por cartão e um convite ao toque acidental |
| Texto | **Legenda "Quem fez a parte no lugar de outra irmã?"**, rótulos "Irmã Delta, como ajudante", apoio que diz o efeito | "Substituta" sozinho, ou "Cobriu a parte de outra irmã" em cada caixa, longo demais no celular |
| Etiqueta no cartão | **Nenhuma**: a caixa marcada, com o grupo aberto, é a marca | Etiqueta "Substituta" — o mesmo fato duas vezes, e na lista de regra afrouxada, que não é o caso |
| Aviso de sucesso | **Uma frase a mais**: "A substituta continua no mesmo lugar da fila." | Nada — o efeito mais invisível do salvamento ficaria sem ser dito |

### 11. O cadastro de partes e irmãos (01/10/2026)

O dono decidiu o quê: a página "Cadastro de partes" com "quem pode fazer"
por parte, "Irmãs" e "Irmãos" lado a lado na navegação, e a página do irmão
igual à da irmã sem nada de dupla.

> ### Decidido em 01/10/2026
>
> O dono respondeu às cinco perguntas da primeira versão. Três
> recomendações foram confirmadas (o Início, os dois itens da barra, as
> marcas guardadas); a ordem editável **foi cortada**; e "quem faz Discurso
> faz Explicando" **virou regra garantida**, pela fila dos irmãos, com uma
> caixa por fila no formulário. Leitura e Discurso passam a vir da
> migração.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Onde mora o Cadastro de partes** | **Uma linha no Início**, em "Cadastros"; Início fica ativo no menu — decidido pelo dono | Quinto item "Partes" na barra — sempre visível, mas ocupa lugar permanente com uma tarefa rara, não cabe a 320px e se confunde com as partes da semana. Link dentro dos formulários — perde o que foi digitado |
| **"Aba" Irmãs e Irmãos** | **Dois itens da barra**, Irmãs antes de Irmãos; a barra passa a quatro — decidido pelo dono | Um item "Pessoas" com duas abas internas |
| **Ordem das partes** | **Não se edita**: Leitura sempre primeiro, as outras na ordem de cadastro, parte nova no fim — decidido pelo dono | Campo "Vem depois de" — recomendação original, recusada: a ordem da semana vem do Hourglass, e a cadastrada só serve para listar |
| **Tirar um grupo de uma parte em uso** | **As marcas ficam guardadas**, adormecidas; aviso com o número de afetados, sem diálogo — decidido pelo dono | Apagar as marcas e pedir confirmação |
| **Discurso e Explicando, para irmãos** | **Regra garantida**: as duas na mesma fila dos irmãos, **uma caixa por fila** no formulário, recusa no backend — decidido pelo dono | Formulário livre, sem conferir — a primeira versão, quando ainda não se sabia se era regra. Duas caixas que se marcam uma à outra; ou duas caixas com aviso |
| Leitura e Discurso | **Vêm da migração**, com Explicando já aberta aos dois | Criados pela página — o sistema não teria como reconhecê-las |
| Mostrar a fila compartilhada | **Terceira linha na lista** ("Para irmãos, anda junto com…") e apoio no formulário da parte | Não mostrar — a regra pareceria defeito |
| Rótulo da caixa de duas partes | **Os nomes na ordem do cadastro**, "Explicando suas crenças e Discurso", derivado e nunca digitado | "Discurso e Explicando suas crenças", como o dono escreveu — exigiria uma regra de ordem só para o rótulo |
| Página do irmão | **Uma linha por fila**, como a caixa | Uma linha por parte |
| O que a página permite | **Criar, renomear, quem pode fazer, ordem, desativar e reativar**; não apagar | Só criar e "quem pode fazer" — um erro de digitação na criação não teria correção |
| Controle de "quem pode fazer" | **Três rádios**, com o formato no apoio de cada um | Duas caixas "Irmãs" e "Irmãos" — permitem "nenhuma", que não existe |
| Formato da parte | **Sai do grupo** (irmã em dupla, irmão sozinho); sem campo próprio | Campo "em dupla ou sozinho" — combinações que não existem |
| Nome de parte repetido | **Erro**, como o banco já impõe | Aviso, como no nome de pessoa — duas partes iguais no seletor seriam indistinguíveis |
| Segunda linha da lista de irmãos | **Os nomes das partes**, por extenso | "As três partes", que mente ao surgir uma quarta; ou a contagem |
| Ícones da barra | **Duas pessoas (Irmãs) e uma pessoa (Irmãos)** | O mesmo ícone nos dois; ou ícones de gênero |
| Página do irmão na Parte 20 | **Partes que pode fazer e Ausências**; "Última parte" e contagens entram na Parte 21 | Todas as seções da irmã, vazias até a Parte 21 |
| Grupo da pessoa | **Definido pela aba do cadastro**, não editável | Campo editável — arrastaria um histórico de duplas para quem não faz dupla |

**Duas observações que não desenhei**, por serem funcionalidade nova:

- **Marcar quem pode fazer a partir da parte**, com a lista de irmãos e uma
  caixa por irmão na edição da parte. Pouparia abrir irmão por irmão depois
  de criar uma parte nova; mas, como os irmãos ainda vão ser cadastrados, o
  mais provável é que ele marque as partes no próprio cadastro de cada um.
- **Quantos podem fazer cada parte**, na lista do Cadastro de partes.
  Diria de cara que uma parte recém-criada ainda não tem ninguém.

### 12. Parte de irmão em Registrar semana (01/10/2026)

O dono decidiu o quê: um campo só na parte de irmão, a designação sem
ajudante, Explicando escolhida parte por parte, a Leitura sempre primeiro,
"Última parte" e contagens na página do irmão, e substituição e ausências
valendo para ele. As escolhas abaixo são de **como**, e foram minhas. **As
seis primeiras mudam o que ele vai sentir ao usar, e valem a conversa**;
todas são reversíveis sem redesenho.

**Confirmado com o dono em 01/10/2026:** as quatro que mais pesam
(nenhuma opção marcada de início, guardar os nomes ao trocar de grupo, a
semana nova com a Leitura e uma parte em branco, e semana sem Leitura sem
aviso) foram aceitas como estão. As outras seguem a escolha da tabela.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Valor inicial de "Quem faz esta parte"** | **Nenhuma opção marcada**: um toque a mais nas semanas com Explicando | "Irmãs" marcada, como a Parte 20 tratava — recusada: esquecer de trocar faz Preencher sugerir duas irmãs para uma parte de irmão, sem sinal. "A mesma da última vez" — uma regra invisível |
| **Trocar de grupo com nomes escolhidos** | **Guarda os nomes** enquanto a parte estiver na tela, diz o que saiu, e voltar devolve | Esvaziar os campos — mais simples, mas navegar pelas opções com as setas do teclado apagaria a dupla |
| **Cartão sem parte escolhida** | **Nenhum campo de pessoa**, com "Escolha a parte primeiro: ela diz se é uma dupla de irmãs ou um irmão sozinho." | Principal e Ajudante, como hoje — certo quatro vezes em seis, mas os campos trocam de forma debaixo da pessoa nas outras |
| **Como a semana nova começa** | **Leitura da Bíblia na Parte 1 e uma parte em branco na Parte 2** | Só a Leitura; ou uma parte em branco, como hoje |
| **A Leitura fora do primeiro lugar** | **Linha neutra no cartão, e vai para o começo ao salvar**; a tela não move cartões | Mover o cartão para o topo na hora — pula debaixo do dedo e renumera as partes; recusar com erro — não há escolha do dono a recusar |
| **Semana sem Leitura** | **Sem aviso**, e a semana reaberta não ganha cartão de Leitura | Linha neutra "Esta semana não tem Leitura" — apareceria em todas as semanas gravadas antes da Parte 21 |
| Irmãs no campo do irmão | **Não aparecem**, como irmãos não aparecem nos campos das irmãs | Num grupo "Fora do cadastro" — quarenta nomes que nunca serão escolhidos ali, por cima de oito |
| Ordem das opções do irmão | **Alfabética**, sem posição nem última vez | "Quem fez há mais tempo", calculado na tela — seria uma fila sem as regras da Parte 22, lida como recomendação |
| Controle do grupo | **Dois botões de opção**, "Irmãs, em dupla" e "Irmão, sozinho" | Uma seleção, que esconde a alternativa; um interruptor, que diz ligado e desligado |
| Preencher com parte de irmão | **Pula a parte e diz por quê**: "O Mii ainda não sugere irmãos. Escolha o irmão à mão." | A linha "O Mii não encontrou dupla…" — diria que ele tentou |
| Nome do painel da fila | **"Fila das irmãs"** | Manter "Fila do rodízio", que promete todo mundo numa tela que agora tem irmãos |
| Substituição do irmão | **O mesmo controle, com uma caixa**, legenda "Quem fez a parte no lugar de outro irmão?" e apoio sem falar de fila | Uma caixa solta, sem legenda |
| Contagem na página do irmão | **Número na linha** na fila de uma parte; **sublinhas** na de duas | Sublinhas sempre, repetindo "Leitura da Bíblia" |
| Frase das ausências do irmão | **"o Mii avisa se ele for escolhido"**, o efeito que existe na Parte 21 | Nenhuma frase de efeito, como na Parte 20 |

**Duas observações que não desenhei**, por serem funcionalidade nova:

- **Um botão "Levar para o começo"** na linha da Leitura fora do lugar.
  Pouparia a dúvida sobre a ordem antes de salvar, mas é um controle novo
  para um caso raro que o salvamento já resolve.
- **A última parte do irmão nas opções**, antes da Parte 22 ("fez Discurso
  em 07/10"). Ajudaria a escolher sem fila, mas é exatamente o que a fila
  da Parte 22 vai fazer, com as regras dela.

### 13. O rodízio dos irmãos e a regra do mês (01/10/2026)

O dono decidiu o quê: duas filas independentes para os irmãos, a regra do
mês do calendário para irmãs e irmãos, que a sugestão respeita e a escolha
manual quebra com aviso, o Discurso com prioridade sobre a Leitura, e
Preencher e Outra sugestão valendo para irmão. O desenho está em "O rodízio
dos irmãos e a regra do mês", em "Registrar semana".

**Três perguntas são de regra de domínio, e não de tela** — a tela muda
pouco com a resposta, mas a sugestão muda. Vão primeiro, com a minha
recomendação:

1. **A parte de quem só cobriu conta para a regra do mês?** A Irmã Delta
   cobriu uma parte em 7/10; em 21/10, a sugestão pode escolhê-la?
   **Recomendo que conte**: ela fez parte em outubro, e a regra existe para
   ninguém fazer duas no mês. A fila continua ignorando a substituição (ela
   não perde o lugar, que era a preocupação do dono); o que muda é só que,
   pelo resto daquele mês, a sugestão a pula, e a escolha manual avisa. Se
   o dono preferir que não conte, a etiqueta e a marca simplesmente não
   aparecem para ela, sem redesenho.
2. **Até onde vai "o Discurso tem prioridade sobre a Leitura"?**
   **Recomendo: dentro da semana que está sendo sugerida.** Quando a mesma
   semana tem Discurso e Leitura, a sugestão resolve o Discurso primeiro, e
   o irmão do topo das duas filas fica com ele. Entre semanas diferentes,
   vale o que já está gravado: se o Irmão Alfa já tem a Leitura de 7/10, o
   Discurso de 21/10 vai para o seguinte. Cumprir a prioridade entre
   semanas exigiria planejar o mês inteiro de uma vez (ver a observação
   abaixo). E uma pergunta de carona: numa semana com **Explicando de
   irmão e Discurso**, as duas da mesma fila, recomendo resolver as partes
   da fila do Discurso antes da Leitura, e, entre as duas, o Discurso
   primeiro.
3. **No beco sem saída, a regra do mês cede antes do par repetido?** Se,
   para uma parte de irmãs, as únicas saídas forem repetir um par com quem
   não tem parte no mês ou fazer um par novo com quem já tem,
   **recomendo o par novo**, com a etiqueta do mês: o `CLAUDE.md` diz que
   repetir o par é o último recurso. É a leitura que deixa as etiquetas em
   ordem de custo.

As escolhas abaixo são de **como**, e foram minhas. **As quatro primeiras
mudam o que ele vai sentir ao usar, e valem a conversa**; todas são
reversíveis sem redesenho.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Severidade da etiqueta do mês** | **Preferência cedeu** (âmbar, triângulo), no topo do âmbar: a regra protege a distribuição, como o rodízio, e o caso típico da escolha manual (a substituição) é legítimo | Regra forte cedeu (vermelho, círculo), porque a sugestão só a quebra no beco sem saída — recusada: vermelho em decisão certa ensina a ignorar o vermelho que importa |
| **Texto da etiqueta** | **"Irmão Alfa já tem parte em outubro, no dia 21"**: "já tem" vale para o passado e para o planejado; o mês por extenso mostra a regra; o dia diz qual semana reabrir | "Já fez parte neste mês" — falso quando a outra parte é depois da data, e "neste mês" pede a conta do calendário |
| **O painel com três filas** | **Duas seções recolhíveis, "Fila das irmãs" e "Filas dos irmãos", abertas uma de cada vez** (`<details name>`), nas duas larguras; a das irmãs aberta de início no largo | Lado a lado — não cabe em 1024px; abas — componente feito à mão e nomes longos demais para 18rem; seguir a parte com foco — a tela mudaria onde ninguém mexeu |
| **O mês antes da escolha** | **Um fato na opção** ("já tem parte em 21/10") **e uma marca neutra na fila**, como a ausência | Só a etiqueta no cartão, depois de escolher — menos texto na opção, mas o aviso chegaria só depois do gesto, e a fila não explicaria por que a sugestão pulou o 1º |
| O único irmão livre já tem parte no mês | **Sugere mesmo assim**, com a etiqueta | Deixar em branco com uma linha — é travar com outro nome |
| Resumo de Preencher | **Formato de sempre**, "A Parte 1 tem observações." | Uma frase própria para o mês — o resumo viraria a lista de etiquetas |
| Pular pelo mês | **Não é "Fora da ordem do rodízio"**: a regra foi respeitada; a marca na fila explica | Marcar "Fora da ordem" — diria que algo cedeu quando nada cedeu |
| Nome de cada fila dos irmãos | **Os nomes das partes**, como na caixa do formulário: "Leitura da Bíblia", "Explicando suas crenças e Discurso" | "Fila do Discurso" — esconde Explicando |
| Quem está numa fila dos irmãos | **Só quem faz aquela fila**; no seletor, "Fora do cadastro" em ordem alfabética, sem posição | Todos os irmãos, como na fila das irmãs — o número de quem nunca será sugerido ali mentiria |
| A última vez do irmão | **A data** ("fez em 07/10"), **desta fila** | Nada, por falta de papel; ou a última parte em qualquer fila — contradiria a independência |
| Apoio de Preencher | **"Sugere nomes para o que estiver em branco."** | "Sugere duplas…", como a Parte 21 previu — a Leitura não é dupla |
| Ausências do irmão | **"o Mii não o sugere"**, a frase da irmã | "não o sugere e avisa se ele for escolhido" — duas frases para o mesmo comportamento nas duas páginas |
| Sucesso com substitutos dos dois grupos | **"Quem só cobriu continua no mesmo lugar da fila."** | Uma frase por grupo, em sequência |

**Duas observações que não desenhei**, por serem funcionalidade nova:

- **Preencher o mês inteiro.** Montar as quatro ou cinco semanas de uma
  vez deixaria a sugestão cumprir a prioridade do Discurso entre semanas e
  distribuir a regra do mês com folga. Mas é outra tela, ou outro modo
  desta, e o dono decidiu que a sugestão mora em Registrar semana, semana a
  semana.
- **Ver o mês de uma pessoa** ("quem já tem parte em outubro?") numa lista
  só. A marca na fila responde por pessoa, mas uma visão do mês pouparia
  abrir a fila semana por semana ao planejar. É a mesma observação da
  visão de ausências por período, no item 9.

### 14. Contar as partes da semana (02/10/2026)

O dono pediu o quê: dizer, em Registrar semana, quais partes a semana tem e
quantas de cada, e o Mii criar os cartões com a parte e o grupo escolhidos,
sem depender do Hourglass exportar nada. O desenho está em "Contar as
partes da semana", em "Registrar semana". As escolhas abaixo são de
**como**, e foram minhas. **As cinco primeiras mudam o que ele vai sentir
ao usar, e valem a conversa**; todas são reversíveis sem redesenho, e
nenhuma pede mudança no backend.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Explicando, dos dois grupos** | **Dois contadores**, "Irmãs, em dupla" e "Irmão, sozinho", e o cartão nasce com o grupo marcado: quem declara é o dono, lendo o Hourglass | Um contador só, e o grupo escolhido no cartão — recusada: o cartão sem grupo impede Preencher, e a promessa "depois, só falta o Preencher" quebraria no primeiro uso |
| **Montar só acrescenta** | **Nunca remove, troca ou move**; conta o que já existe de cada parte e grupo, e o resumo diz quando sobrou ("O Mii não tira partes: se sobrou, use Remover no cartão.") | Tirar também os cartões que o Mii propôs e ninguém tocou, como a Leitura inicial — a regra deixaria de caber numa frase |
| **Os cartões em branco** | **São usados antes de acrescentar**, na ordem da tela; sem isso, a Parte 2 em branco do estado inicial sobraria no primeiro uso | Acrescentar sempre no fim — o dono removeria à mão um cartão que o próprio Mii propôs |
| **Lembrar a semana anterior** | **Não lembrar**: a Leitura começa em 1, as outras em 0, toda vez. A estrutura muda de semana para semana, e um ponto de partida herdado é um palpite com cara de resposta; custa três ou quatro toques por mês | Lembrar no navegador (`localStorage`) — regra invisível, diferente em cada aparelho, e uma segunda cópia de estado que o Mii recusa desde o login. Lembrar pelo servidor — contrato novo para poupar poucos toques |
| **Onde fica, e aberto ou fechado** | **Antes da Parte 1, depois do cartão das filas, num `<details>`**: aberto quando o formulário recomeça (chegada, salvar, apagar), fechado quando a data reabre uma semana gravada | Sempre aberto — 450px antes da Parte 1 numa semana que só se quer corrigir. Sempre fechado — esquecido por quem usa uma vez por mês. Só com a semana vazia — o botão que aparece e some |
| O que o número quer dizer | **O total da semana**, e não quantas acrescentar: montar duas vezes não duplica | "Quantas acrescentar", zerando depois — o dono teria de fazer a conta do que já está na tela |
| Os contadores e os cartões | **Independentes**: guardam o que o dono marcou, como a data, até o formulário recomeçar | Espelhar os cartões o tempo todo — a tela mudando onde ninguém mexeu |
| O controle | **Dois botões nativos de 48px e o número como texto**, com a mudança anunciada numa região só para leitor de tela | `<input type="number">` — setas minúsculas e o teclado cobrindo a tela; `role="spinbutton"` à mão — componente imitado |
| O menos no zero | **`aria-disabled`, visual de desabilitado, na ordem de foco**: o "0" ao lado é o porquê | Ativo e sem efeito — um toque que não responde |
| Teto do contador | **Nenhum** | Um máximo de 9 — um limite que não existe no domínio, e que pediria explicação |
| A ordem do que é montado | **Leitura primeiro, depois a ordem do Cadastro de partes**; irmãs antes de irmão; os cartões que já existiam não se movem | A ordem do Hourglass — o Mii não a conhece, e a do cadastro não se edita (item 11) |
| Foco depois de montar | **O título da primeira parte montada**, como Preencher; sem nada montado, fica no botão | Ficar sempre no botão — no celular, os cartões novos ficariam fora da vista |
| Explicando sem grupo na tela | **Não conta e não é tocado**; o resumo diz que ficou de fora | Marcar o grupo por ele — escolher no lugar do dono |
| A data na hora de montar | **Não é exigida**, mas a conferência em andamento ou falha responde como em Preencher | Montar mesmo conferindo — os cartões seriam atropelados pela semana gravada |

**Uma pergunta de carona, que não é de tela:** a ordem dos cartões de uma
semana importa para alguma coisa além de ler? Hoje, salvar grava a ordem
da tela (com a Leitura primeiro), e não há como reordenar um cartão. Se a
semana no Hourglass tiver, por exemplo, Explicando antes de Iniciando
conversas, os cartões montados seguem a ordem do cadastro, e não a dele.
**Recomendo aceitar**: a ordem não muda nenhuma regra do rodízio, e o
Hourglass continua sendo onde a designação fica registrada e impressa.

**Duas observações que não desenhei**, por serem funcionalidade nova:

- **Montar e Preencher num toque só.** Pouparia um toque, e tiraria a
  revisão entre os dois, que é onde o dono confere se contou certo.
- **Reordenar os cartões.** Resolveria a pergunta de carona, mas é um
  controle novo (arrastar, ou "subir" e "descer") para um caso que hoje não
  muda nada.

### 15. A semana do campo (06/10/2026)

> **Parcialmente substituída em 06/10/2026** pela entrada 16: a rodada saiu.

Desenho em "Território: a semana do campo". As escolhas abaixo são de
**como**, e foram minhas; **as cinco primeiras mudam o que o dono vai sentir**.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Uma tela, sem abas** | **Território é uma tela só**: resumo, semana, mensagem e "Registrar feito" recolhido. Campanha, Dias de campo e o cadastro de Territórios vão para o item lateral **Cadastro do campo** | Manter as seis abas e só acrescentar a semana — a tela mais usada do campo ficaria atrás de mais um toque, e a barra de abas já não cabe no celular |
| **A semana é o estado de hoje, não um calendário datado** | **Um cartão por dia com campo**; o território fica com o dia até acabar | Uma semana datada, com 7 datas — o território cruzaria semanas, e a tela mostraria o mesmo número em duas datas |
| **Rascunho até Salvar** | **Nada grava até Salvar semana**, como Registrar semana; Preencher e a escolha na mão só mexem na tela | Gravar a cada escolha — um toque errado já mudaria a rodada, e a mensagem de segunda sairia com o erro |
| **Preencher só nos dias vazios** | **Sem território em mãos e sem rascunho**; o que o dono escolheu fica, e o território que o dia já tem não é tocado | "Refazer tudo" — o dono disse que não quer, e quebraria "o território fica até terminar" |
| **Terminou propõe no próprio cartão, como rascunho** | **O próximo aparece no cartão do dia, para salvar com o resto** | Salvar a proposta na hora, como o botão "Dar este território" de hoje — o dono perderia a chance de revisar a semana antes de gravar |
| **Preferências antes do menor número** | **Duas passadas**: cada dia pega o primeiro preferido livre, e só depois os que sobraram pegam o de menor número | Dia a dia, de segunda a domingo, cada um com a regra completa — a segunda levaria o território que o sábado preferia, só por vir antes |
| **O servidor decide e reserva** | **`GET /api/rodada/propostas`**, que propõe todos juntos, sem repetir, e ignora dia que já tem território | O front chamar `/proposta` uma vez por dia — dois dias vazios receberiam o mesmo território, e a regra do dia ocupado ficaria só na tela |
| **A mensagem usa o salvo** | **Só o que está gravado**, com a frase dizendo isso | Usar o rascunho — o grupo receberia um território que ninguém gravou |
| **"Quem dirige" é só da mensagem** | **Campo opcional por dia, dentro do cartão da mensagem, não gravado na rodada** | Gravar o dirigente do fim de semana — contradiz "o território é do dia" e criaria um dado que ninguém consulta |
| **Qualquer território pode ser escolhido** | **O sistema só sinaliza** (`já feito`, `em mãos em outro dia`), nos itens do seletor e na etiqueta | Esconder os já feitos do seletor — o dono não conseguiria lançar um caso fora da ordem |
| **Terminou no fim de semana pergunta quem dirigiu** | **Um seletor "Quem dirigiu" no cartão**, obrigatório nos dias sem dirigente fixo | Pedir o dirigente ao dar o território — a decisão do dono foi a oposta: o território é do dia |

**Duas coisas para o dono confirmar:**

1. **A mensagem usar só o que foi salvo.** Se ele montar a semana e copiar a
   mensagem **antes** de salvar, o texto sai com os territórios antigos (ou sem
   território). A frase de apoio avisa, mas é uma regra que ele precisa topar.
2. **O desempate entre dias com a mesma preferência.** Se o sábado e o
   domingo preferem o mesmo território, vale a **ordem da semana**: o sábado
   leva, e o domingo recebe o próximo preferido ou o de menor número.

### 16. A semana do campo sem rodada (06/10/2026)

Substitui, na entrada 15, tudo o que fala da rodada: "já feito nesta rodada",
as duas passadas de preferência e o resumo com o progresso. O que não fala de
rodada continua valendo (uma tela só, rascunho até Salvar, a mensagem usa o
salvo). A decisão e o porquê estão no
[ADR 0010](adr/0010-territorio-fila-por-saida-sem-rodada.md).

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **O domingo tem dois cartões** | **"Domingo, saída 1" e "Domingo, saída 2"**, cada um com o seu território e o seu "Terminou"; os outros dias seguem com um | Um cartão com dois campos — o "Terminou" e os avisos ficariam ambíguos |
| **A casa é escolhida na tela** | **Um seletor "Casa X / Casa Y" no cartão da saída 2**, que vale para a semana; trocar de casa **refaz a proposta** se ela ainda for rascunho | Guardar a casa em configuração — o dono a muda a cada semana, e uma configuração escondida seria esquecida |
| **O resumo vira a fila** | **"Fila dos territórios"**: do feito há mais tempo ao mais recente, cada um com a data da última vez e, se for o caso, o dia em que está em mãos. Nunca feitos primeiro. Some o "6 de 8" e a legenda de rodada | Manter os contadores — não há mais ciclo para contar |
| **Sinais, não bloqueio** | O seletor continua aceitando qualquer território; o sinal ao lado do número passa a ser `fora do grupo desta saída`, `em mãos na quinta` ou `o Mii proporia o 9, feito há mais tempo` | Esconder do seletor o que não é do grupo — o dono não poderia variar o domingo 1 nem cobrir uma saída |
| **A mensagem de segunda tem duas linhas de domingo** | **Saída 1 e saída 2**, cada uma com o seu território (a confirmar com o dono: a redação exata do modelo dele) | Uma linha só, com os dois números — a pessoa não saberia qual é de qual |
| **As regras são dados, e a tela é a última peça** | Os grupos nascem de uma carga inicial; uma tela **Saídas** no Cadastro do campo, para editá-los, vem **depois**, num pedido à parte | Fazer a tela de edição junto — dobra o trabalho antes de o dono usar a fila uma vez |

**Para o dono confirmar:** como ele quer a mensagem de segunda com duas saídas no
domingo.

### 17. O relatório do território (07/10/2026)

O território é também **registro**: o dono precisa saber quando cada território
foi pego, quando foi entregue e por quem. A aba **Relatório**, ao lado de
**Fila** na tela Território, só lê; o que se grava continua na tela de sempre.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Um cartão por território ativo** | O mesmo cartão e a mesma grade da aba Mês de Registrar semana. **Os não feitos também têm cartão** ("Não foi feito"), porque saber o que ficou de fora é metade do relatório | Só os feitos — o que falta teria de ser deduzido |
| **Dentro do cartão** | O número com a cor do território, "Feito N vezes" e **uma linha por vez**: quem fez, "Pegou em", "entregou em". O que está em mãos leva a etiqueta "Em mãos desde" | Uma tabela — no celular, as colunas não caberiam |
| **Mês ou 6 meses** | Dois botões (`aria-pressed`) e setas que andam **sempre um mês**: nos 6 meses a janela desliza (maio a outubro, depois abril a setembro). Abre terminando no mês corrente; **Próximo** fica desativado nele, e o atalho "Voltar ao mês atual" (um texto sublinhado sob o título, para não parecer uma aba) some, guardando o lugar, porque não há futuro para ver | Setas que pulam seis meses — não se ajusta a janela; duas abas fixas — não se olha um período passado |
| **"Pegou em" no Salvar semana** | *(Substituído em 08/10/2026, entrada 20: o dia vem da semana mostrada, e o campo saiu.)* | Gravar a data do clique — pegar na segunda o que sai na quarta falsificaria o relatório |
| **Corrigir no próprio relatório** | Cada linha tem **Editar** e **Apagar**, em texto sublinhado (como o atalho do mês atual), só para quem altera o campo. Editar abre os campos ali mesmo; Apagar pede confirmação e diz o que acontece ("o território volta na fila") | Uma tela de lançamentos à parte — o erro se vê no relatório, e é lá que se corrige |
| **"Registrar território feito" com início e fim** | "Dia em que pegou (opcional)" e "Dia em que entregou", e o registro já nasce completo | Só uma data — o relatório diria "não registrado" em tudo o que não passou pela semana |
| **"Pegou: não registrado"** | O que foi lançado à mão, sem atribuição, não tem data de pegar, e a tela **diz isso**, em vez de esconder a linha ou inventar uma data | Omitir a data de pegar — pareceria que ela não importa |

### 18. Vários territórios por saída, e a saída que não acontece (08/10/2026)

O cartão da saída passa a ter **vagas**: uma por território que ela leva na semana.
A decisão e o porquê estão no [ADR 0011](adr/0011-varios-territorios-por-saida-e-saida-que-nao-acontece.md).

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Perguntar "quantos" antes** | Um campo numérico **"Quantos territórios (sábado)"** no topo do cartão, só nos dias sem dirigente fixo, de 1 a 9; nunca abaixo do que já está em mãos | Perguntar nos cartões de todos os dias — a terça e as outras ficariam com um campo que nunca muda |
| **Uma vaga por território** | Cada vaga é um seletor, com o rótulo **"Território 1 de sábado"** quando há mais de um (com um só, o "Território de sábado" de sempre). Cada uma leva as suas etiquetas e o seu "Terminou" | Um seletor múltiplo — não dá para terminar um e deixar o outro |
| **O dia em que pegou é do lugar** | Um só "Pegou em" por cartão, para todas as vagas que mudaram | Um por vaga — o dirigente sai com os dois no mesmo dia |
| **Terminar uma vaga** | O que terminou vira uma vaga nova, com a proposta do Mii; o outro continua em mãos. A quantidade do cartão não encolhe sozinha | Encolher a quantidade — na semana seguinte o dono teria de refazer o número |
| **Sem saída nesta semana** | Um **texto sublinhado** no pé do cartão (como o atalho do relatório), que vira "Vai ter saída" depois de marcado. Marcado, o cartão mostra a etiqueta "Sem saída em 10/10/2026", esconde o seletor e o "quantos", e só deixa o que está em mãos com o seu "Terminou" | Um botão cheio — competiria com o Terminou e o Salvar semana, que são o trabalho do cartão |
| **A marca é gravada** | Por data e posição, no banco: a mensagem copiada em outro dia já sai sem a linha | Guardar só na tela — a marca se perderia ao recarregar |
| **Mensagem** | Os números da mesma saída na mesma linha, com "e" no último: `21 e 23`, `21, 23 e 30` | Uma linha por território — o dia apareceria repetido |
### 19. A semana da visita (08/10/2026)

Uma chave no topo da semana do campo liga um modo de uma semana. A decisão e o porquê
estão no [ADR 0012](adr/0012-semana-da-visita-do-superintendente.md).

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Uma chave, e não um botão** | Um **interruptor** (`role="switch"`) com o nome "Semana da visita" ao lado, acima da semana do campo. Liga e desliga um modo, e o estado é lido por quem usa leitor de tela (`aria-checked`) | Um botão "Iniciar visita" — o estado ligado/desligado ficaria só no texto |
| **O interruptor responde ao clique** | Ao clicar, o desenho já vai para o lado que vai ficar (`data-ligada`) e a borda fica tracejada (`data-pendente`) até confirmar no formulário; cancelar o devolve. O estado de verdade, para o leitor de tela, continua no `aria-checked` | Mexer só depois de ligar — o clique parecia não ter feito nada |
| **O superintendente não se escolhe** | O formulário mostra "Superintendente: Nome", do cadastro (a caixa "Superintendente de circuito" no cadastro do irmão). Sem ninguém marcado, um aviso com o caminho para o cadastro, e o botão fica desativado | Um seletor a cada visita — ele só muda de quatro em quatro anos |
| **Ligar abre um formulário no próprio cartão** | Dia de início e, se há território em mãos, "Pausar e retomar depois da visita" (o padrão, a opção que não perde nada) ou "Terminar todos agora" | Perguntar numa janela à parte — a decisão vive junto da chave |
| **Terminar todos pergunta por território** | Cada um com "Quem dirigiu" (o fixo do dia já escolhido) e a data; **tudo é conferido antes de registrar o primeiro**, para não deixar metade feito | Registrar um a um e parar no primeiro erro — sobraria metade |
| **Ligada, a faixa diz o que muda** | "Semana da visita desde 05/10/2026. Superintendente: Nome." e, se houver, "Pausados para a visita: 7 (sábado)" | Só o interruptor ligado — ninguém saberia onde estão os pausados |
| **Desligar pergunta, por território** | "Foi feito" (com data) ou "Volta para a fila", um grupo de opções por território. Sem nada em mãos: "é só desligar" | Terminar tudo ou devolver tudo de uma vez — um território pode ter sido feito e outro não |
| **Na visita a tela é à mão** | "Quantos territórios" em todos os dias, sem Preencher, sem sinais de fora do grupo, e o "Terminou" não pergunta quem dirigiu | Manter o Preencher — ele propõe pela fila, que a visita ignora |
### 20. A semana no território (08/10/2026)

A tela do campo passa a ter **semana**, como Registrar semana. A decisão e o porquê
estão no [ADR 0013](adr/0013-o-territorio-tem-semana.md).

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Uma barra de semana no topo** | "Semana do dia 05/10/2026" (a segunda-feira) entre as setas **Semana anterior** e **Próxima semana**, acima da chave da visita. Abre na semana de hoje; as setas andam de sete em sete dias | Uma data solta — cada cartão a deduzia do dia, e a tela não dizia de qual semana falava |
| **Uma semana só para a tela inteira** | A mesma semana vale para os cartões, para as marcas "Sem saída" e para a Mensagem de segunda, que perde o campo de data próprio | Um seletor em cada bloco — a mensagem podia sair de uma semana e os cartões de outra |
| **Na visita, a semana é a dela** | As setas ficam desativadas e o título diz "(a da visita)" | Deixar navegar — as datas dos territórios da visita saíam de fora dela |
| **Cada lugar tem a sua data** | Terça é a segunda mais um, quarta mais dois. Ela é a que o Salvar semana grava; não há campo "Pegou em" no cartão | Um campo de data por cartão — era a fonte da confusão |
| **O Terminou escolhe o dia da semana** | Um seletor com os dias da semana mostrada ("Terça (06/10/2026)"), começando no dia do lugar e só a partir de quando o território foi pego | Uma data livre com aviso — deixava gravar um dia que o relatório não entendia |
| **O próximo sai uma semana depois** | Terminado o da terça 6, o rascunho do próximo vem com terça 13. É o único dia que foge da semana mostrada, e vale só até salvar | Colocar na mesma semana — o território entregue e o novo ficariam no mesmo dia |

### 21. O calendário do campo (09/10/2026)

Uma terceira aba do Território, **Calendário**, onde o dono diz, por data, quem dirige. A
decisão e o porquê estão no [ADR 0014](adr/0014-escala-do-campo.md). Ela **substitui** a
decisão 15 ("Quem dirige é só da mensagem"): a mensagem passa a ler a escala, e não tem
mais seletor.

**Revisto em 13/10/2026:** a lista de cartões por semana virou uma **grade do mês**, a pedido
do dono, que queria "um calendário de fato". O que se diz de cada data é o mesmo; mudou onde
se diz. As duas primeiras linhas da tabela abaixo substituem a "lista por semana" de antes.

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Uma grade do mês, de segunda a domingo** *(13/10/2026)* | Seletor de mês com setas (**Mês anterior**, **Próximo mês**), e o mês no endereço (`?mes=2026-10`). Abaixo, sete colunas a partir da segunda, porque é assim que o campo conta a semana. Dia sem campo é só o número, apagado; dia com campo é um botão. Hoje tem a borda roxa | A lista por semana de antes — funcionava, mas não parecia um calendário e mostrava todos os seletores de uma vez |
| **A casa do dia é um resumo** *(13/10/2026)* | Na tela larga (≥40rem): o número, "Visita", "Fechada" e, por saída, quem dirige (o nome, ou "Fixos" em cinza) e o território ("T 21") ou o selo "Sem saída". No celular, 1/7 da tela não cabe nome: só o número e um ponto por saída (cheio: escala dita; vazado: fixos; cinza: sem saída). Em qualquer largura, o nome do botão diz tudo ("Terça, 06/10/2026; dirige Irmão Beta, território 24") | Só pontos em todas as larguras — na tela larga sobra espaço e o dono teria que abrir dia por dia |
| **Tocar no dia: popup na tela larga, tela própria no celular** *(13/10/2026)* | A partir de 64rem (o mesmo ponto em que o menu vira lateral, `useTelaLarga`), um `<dialog>` aberto com `showModal()`: o navegador prende o foco, fecha com Esc e com clique no fundo, e devolve o foco ao dia. Abaixo disso, a rota `/territorio/calendario/2026-10-06`, com "‹ Voltar a outubro", que leva ao mês certo | Popup também no celular — os seletores e o teclado não cabem numa janela sobre a grade; um popup feito à mão — teria que reinventar o foco preso e o Esc |
| **A data aparece uma vez, no título** | "Terça, 06/10/2026" é o título do popup ou da tela do dia; os controles dizem só "Quem dirige", "Casa" e "Sem saída", e o dia e a data seguem no nome acessível, escondidos à vista | Repetir a data em cada rótulo — poluía |
| **Um bloco por saída dentro do cartão** | Só quando o dia tem mais de uma saída (o domingo): "Saída 1" e "Saída 2", cada uma com o seu **Quem dirige**, a sua **Casa** (só quando há variantes) e o seu **Sem saída**. Com uma saída só, não há legenda | Um dirigente por dia — o domingo tem duas saídas |
| **O vazio diz o que vale** | A primeira opção do seletor é "Fixos: A e B" (dia com fixos) ou "Ninguém"; escolhê-la apaga a escala | Obrigar a escolher — o sistema propõe e não trava |
| **Grava na hora** | Cada mudança chama o servidor e relê o mês (no popup, a grade atrás já mostra o novo resumo; a tela do dia relê só a data); nada de "Salvar" | Um botão Salvar para o mês — a marca "Sem saída" já gravava na hora |
| **Sem saída desliga o resto** | Marcada, quem dirige e a casa ficam desativados | Deixar escolher uma saída que não acontece |
| **A visita manda** | Na semana da visita o cartão diz "Na semana da visita, dirige Irmão X." e não há seletor | Deixar escalar — a mensagem e o Terminou usariam o superintendente de qualquer jeito |
| **Mostra o que a saída tem** | "Território 24" (ou "Territórios 21, 24"; "(feitos)" quando já foram entregues) | Só a escala — o dono monta o mês de olho no que está em mãos |
| **Só leitura sem permissão** | Quem só consulta vê tudo, com os controles desativados | Esconder a tela |
| **Na Fila, a casa e o "sem saída" só informam** | O cartão mostra "Saída: Casa B" e "Sem saída em 10/10/2026", e o texto do cartão manda para o Calendário | Manter os dois controles nos dois lugares — duas fontes para a mesma informação |
| **A mensagem avisa o que falta** | Sem dirigente em alguma saída, um aviso lista quais e leva ao Calendário; a linha sai sem o "@" | Bloquear o Copiar |

### 22. A visita vem dos Eventos (09/10/2026)

A decisão e o porquê estão no [ADR 0015](adr/0015-a-visita-vem-dos-eventos.md).

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Uma caixa no evento** | "É a visita do superintendente", abaixo da descrição, com uma linha de apoio dizendo o que ela faz. Volta desmarcada depois de gravar | Ler a descrição — um erro de digitação quebra em silêncio |
| **A lista de eventos diz** | "Reunião na terça · visita do superintendente" | Só a descrição livre |
| **Não há chave da visita** | Na semana do evento, o campo já está no molde da visita (sem a fila, com o superintendente), e o que estava em mãos fica pausado. Uma faixa diz "Semana da visita desde…"; antes de ligar, diz que "liga sozinha na segunda"; sem superintendente marcado, avisa para marcar no cadastro | Uma chave ligar/desligar — o dono não quer mais |
| **O fim é em Fechar a semana, e lembrado** | Depois do domingo, uma linha no cartão da visita: "A semana da visita acabou. Use Fechar a semana…" | Encerrar sozinha — perderia o que o dono precisa dizer (feito ou volta para a fila) |
| **O Calendário já mostra o superintendente** | Na semana do evento, o cartão de cada saída diz "Na semana da visita, dirige Irmão X." e não tem seletor; sem superintendente marcado, pede que se marque no cadastro | Esperar ligar — o mês seria montado sem ver a visita |
| **A mensagem já usa o superintendente** | Nessas semanas a mensagem o marca em todas as linhas, mesmo antes de a visita ligar | Esperar ligar — a mensagem da véspera sairia com os dirigentes comuns |

### 23. Fechar a semana (09/10/2026)

Substitui o "Terminou" de cada cartão e o "Desligar" da visita. A decisão e o porquê estão
no [ADR 0016](adr/0016-fechar-a-semana.md).

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **Um cartão "Fechar a semana"**, depois da semana do campo | Um botão. Aberto, uma linha por território em mãos ("Território 3, terça") com três opções em rádio: **Continua**, **Terminou**, **Volta para a fila**; embaixo, **Confirmar o fechamento** e **Cancelar** | Um botão por cartão — a revisão ficava espalhada |
| **O padrão é Continua** | Fechar sem mexer em nada só marca a semana | "Terminou" como padrão — um clique sem querer registraria um feito falso |
| **Cada resposta vem explicada** | Uma lista no alto do painel diz o que cada uma quer dizer. "Volta para a fila (não foi feito)": não foi feito (a saída trabalhou outro território, por exemplo), sai de mãos sem registro de feito, não aparece no Relatório e a posição na fila não muda; outro território feito se registra em "Registrar território feito" | Só os nomes das opções — "volta para a fila" não dizia que não conta como feito |
| **Terminou pede o dia da semana** | Um seletor "Dia em que terminou", a partir do dia da saída e nunca antes de o território ser pego | Uma data livre |
| **Quem dirigiu só aparece quando nada resolve** | Escala, atribuição, superintendente ou um fixo único respondem sozinhos; com dois fixos, a lista é só deles | Perguntar sempre — o dono já disse isso no Calendário |
| **Na visita, sem Continua** | As opções são Terminou e Volta para a fila (o padrão); o texto diz que a visita acaba com a semana. Não há chave da visita | Manter o Desligar — um segundo caminho para fechar |
| **A visita não mostra o que veio de antes** | Na semana da visita, os cartões, o fechamento e a mensagem só trazem o que começou nela. O que continuava ("Continua (depois da visita)") já foi pausado no fechamento anterior e volta para a saída na semana depois dela | Mostrar tudo e esperar a visita ligar na segunda — a semana aberta antes mostrava o território que devia esperar |
| **Antes da visita, sem proposta** | Se a semana seguinte é a da visita (Eventos), o fechamento não propõe nada, "Continua" vira "Continua (depois da visita)" e a tela avisa "A semana seguinte é a da visita: escolha os territórios à mão." | Propor para a visita — ela se preenche à mão |
| **O resumo e a próxima semana** | Depois de confirmar, a tela vai para a semana seguinte e já traz as propostas como rascunho, com o resumo na frente do aviso ("Semana de 05/10/2026 fechada: 1 terminou, 1 continua. Preenchi quarta…") | Voltar à mesma semana — o dono teria de navegar e apertar Preencher |
| **A semana seguinte só depois de fechar** | A seta "Próxima semana" fica desativada, com a linha "A semana seguinte só aparece depois de fechar esta: use Fechar a semana.". Passam livres as semanas que já passaram (e a de hoje) e a seguinte quando é a da visita | Deixar ver qualquer semana futura — propostas sobre território ainda em mãos |
| **O aviso de semana já fechada** | Na semana fechada, um cartão diz "Esta semana já foi fechada. O que estava em mãos já foi decidido no fechamento… Um feito registrado errado se corrige pelo Relatório", com o link. Aparece para todos os papéis | Nada — quem voltasse a uma semana antiga não saberia que ela já tinha sido decidida |
| **O aviso de semana em aberto** | Um cartão acima da visita: "A semana do dia 28/09/2026 ainda não foi fechada, e há 1 território em mãos", com o botão "Ir para a semana do dia 28/09/2026". Só quando a anterior já passou, sem fechar, e há algo em mãos | Abrir o fechamento sozinho — atrapalharia quem só olha |

---

### 24. A enquete do campo e as quadras (09/10/2026)

A decisão e o porquê estão no [ADR 0020](adr/0020-a-enquete-do-campo-e-as-quadras.md).

| Decisão | Escolha | Alternativa |
| ------- | ------- | ----------- |
| **A foto aparece em Meu campo** | A imagem do território na largura da tela (até 32 rem), com o link "Ver a foto" para abrir em tamanho cheio | Só o link — o dirigente saía da tela para ver o mapa |
| **O território diz quantas quadras tem** | Um campo "Quadras" no cadastro, com a ajuda ao vivo: "3 quadras: A, B e C." De 1 a 26 | Cadastrar as quadras uma a uma — ninguém precisa de nome além da letra |
| **"Até onde foi feito" é um resumo** | "Quadra A em parte · Quadras B e C pendentes" sob o rótulo "Quadras que faltam" (com quadras faltando) ou "Até onde foi feito" ("Todas as quadras feitas", "Nenhuma quadra feita"); o texto livre vem à parte, como "Observação". "Todas as quadras feitas" quando acabou; nada quando o território tem uma quadra só e nada foi feito | Só o texto livre — não dava para o Mii somar nada |
| **Só quem altera o campo edita** | Um lápis (botão só de ícone, com nome acessível "Editar até onde foi feito") abre, por quadra, Pendente / Em parte / Feita, e a observação. O dirigente só lê | Deixar o dirigente editar — a resposta da enquete deixaria de ser um registro |
| **A enquete é uma pergunta só** | Um conjunto "Como foi o campo de quarta-feira, 07/10/2026? (Território 21)": **Terminei o território**, **Vou continuar**, **Não houve campo**. Em "Vou continuar", uma linha por quadra; o que já estava feito vem travado e o que estava em parte só sobe para feita. Deixar tudo como está quer dizer que nada foi feito | Um texto livre — voltava ao problema de antes |
| **Enviar avisa que é definitivo** | "Depois de enviar, não dá para mudar. Se errar, avise o administrador." O botão só habilita depois de escolher uma resposta | Confirmar numa janela — uma frase antes do botão basta |
| **Respondida, vira texto** | "Resposta registrada por Fulano: vai continuar (B feita, C em parte). Errou? Avise o administrador." | Esconder a enquete — o dirigente ficaria sem saber se enviou |
| **A enquete só vale para o que já aconteceu** | Aparece nas saídas de hoje e de antes (a tela recebe `hoje` do servidor, em São Paulo); a de amanhã ainda não | Mostrar sempre — respondida antes da hora |
| **A hora é cadastro** | Em cada dia de Dias de campo, "Enquete às": de 0h a 23h, padrão 12h, com a ajuda "para uma saída à tarde ou à noite, escolha uma hora depois dela" | Fixar 12h no código — o sábado e o domingo saem à tarde |
| **O Fechar a semana parte da resposta** | Cada território em mãos mostra "Fulano informou em quarta-feira, 07/10/2026: terminou o território." Quem informou que terminou vem como "Terminou", no dia dele; "vai continuar" e "não houve campo" ficam em "Continua". O cartão da semana só mostra o resultado em "Até onde foi feito", sem repetir a frase | Aplicar a resposta sozinho — fechar é decisão do administrador |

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

**"Nunca fez" e o histórico do Notion.** A fila e o texto "nunca fez" olham
só as partes **com data**. Uma irmã que tem pares importados do Notion, mas
nenhuma semana registrada no Mii, aparece como "nunca fez" — o que é
verdade para a fila e pode soar falso para quem lembra que ela já fez parte.
O texto foi pedido pelo dono e ficou; a página da irmã já usa, para o mesmo
caso, "Nenhuma parte com data ainda". Se a diferença incomodar no uso, a
troca é de texto, não de desenho.

**O `CLAUDE.md` ainda descreve "Montar a semana" e "Confirmar semana".**
*(Parte 16, 30/09/2026.)* A seção "Como o usuário trabalha" fala numa tela
própria e num botão *Confirmar semana*. Com a decisão de pôr a sugestão
dentro de Registrar semana, e com a recomendação de manter "Salvar semana",
esse trecho precisa ser atualizado pelo dono. Não é arquivo que esta spec
edite.

**O contrato do pedido de sugestão.** *(Parte 16.)* A spec supõe três coisas
que dependem da API e precisam ser conferidas quando o endpoint existir: que
o front manda **o rascunho inteiro** (as partes, com os nomes já escolhidos,
para que contem) e, em Outra sugestão, **as duplas recusadas** daquela parte;
que a resposta traz, por parte, a dupla e os códigos de etiqueta **ou** "sem
sugestão"; e se "sem sugestão" pode vir também no Preencher, e não só em
Outra sugestão. A spec cobre os dois casos para nenhum ser inventado na hora,
mas a resposta muda um texto.

**O rascunho quando a sessão expira.** *(Parte 16.)* "A sessão expirou…
Entre de novo para continuar" leva a pessoa ao login, e hoje nada guarda o
que estava na tela. Com a sugestão, o rascunho vale mais (sugestões
recusadas, trocas feitas), e perdê-lo dói mais. Conversa com a lacuna do
rascunho ao trocar de seção, acima.

**Uma data com registro apaga o rascunho feito do zero.** *(Parte 16.)* Se
o dono preencher uma semana numa data sem registro e depois trocar a data
para uma que tem registro, as partes gravadas substituem as da tela, sem
aviso. Com a sugestão, isso pode apagar um Preencher inteiro. É
comportamento de antes desta parte, e não o redesenhei; se incomodar, o
remédio é perguntar antes de substituir um rascunho com nomes.

**Uma contradição a resolver: "O que não anima" contra o catálogo.** A lista
"O que não anima" diz que a etiqueta de regra afrouxada não anima ao
aparecer; o catálogo de movimento já tinha a etiqueta de par repetido
esmaecendo em `--duracao-curta`, e a parte 16 segue o catálogo. As duas
regras precisam virar uma: a leitura que proponho é que a etiqueta **não se
move nem pisca**, mas pode esmaecer, que não é movimento. O item da lista
fica como está até o dono e o `revisor-front` concordarem.

**As ausências e os requisitos do piloto.** *(30/09/2026.)* Se o dono
aprovar a página mínima para quem é só ajudante, `requisitos-do-piloto.md`
precisa deixar de dizer que ela não tem página. Não é arquivo que esta spec
edite.

**O contrato das ausências.** *(30/09/2026.)* A spec supõe, sem que exista
ainda: listar as ausências de uma irmã; criar e remover uma; a lista de
irmãs saber quem está ausente **hoje** e até quando (período contínuo); e
Registrar semana saber quem está ausente **numa data**. Para este último,
recomendo que venha **dentro da resposta da fila**, que já é pedida por data
e nos mesmos momentos: um pedido a menos, e um estado de falha a menos para
desenhar. Mas é decisão do backend, e a spec cobre os dois casos. Três
perguntas ficam para ele: se a sobreposição de ausências é aceita (a spec
recomenda que sim), se remover uma que não existe mais responde "não
encontrada" (a spec trata como sucesso), e qual a data de "hoje" — a spec
usa a do aparelho, e a diferença para a do servidor só aparece perto da
meia-noite.

**Por quanto tempo guardar as ausências passadas.** *(30/09/2026.)* Sem
motivo, uma ausência já é pouco dado; mas continua sendo dado pessoal de
terceiros, e guardar menos é proteger mais. Apagá-las depois de um tempo, ou
nunca, é regra de produto, e o dono decide. A spec as mostra recolhidas e
removíveis, e não muda se elas passarem a ser apagadas sozinhas.

**Quem só consulta não chega à página da irmã.** *(30/09/2026.)* Na lista,
as linhas dessa conta não são links (Parte 12), e a página, que já sabe se
mostrar sem os botões de alterar, só se abre pelo endereço. Com as
ausências, a página passa a ter o que interessa a quem consulta. Abrir a
página em modo de leitura para essa conta seria uma mudança pequena, mas é
mudança de comportamento, e não a desenhei por conta.

**O contrato da substituição.** *(30/09/2026.)* A spec supõe, sem que exista
ainda: que cada parte da semana, ao salvar e ao reabrir, leva as duas marcas
(uma por papel); que a fila, com a "última parte" de cada irmã, já vem sem
as partes de substituta; e que a página da irmã recebe, além da última
parte que conta, **a substituição mais recente depois dela e quantas
foram** — sem isso, a linha "Depois, cobriu…" não tem de onde sair. Os
nomes dos campos são do backend.

**A alternância e a substituição.** *(30/09/2026.)* O dono decidiu que a
fila ignora a parte de substituta. A regra 3 (alternar principal e
ajudante) olha "a última parte", e a spec supõe que é **a mesma** que a
fila usa, porque "foi principal" na opção e "Repetiu o papel…" na sugestão
vêm desse dado. Se a alternância tiver de contar a substituição (a irmã
foi ajudante como substituta; a próxima deveria ser principal?), é regra de
domínio, e o dono decide. A tela não muda; muda o texto que ela recebe.

**"Nunca fez" e a substituição.** *(30/09/2026.)* Uma irmã cuja única parte
com data foi uma substituição aparece na fila como "nunca fez". É verdade
para a fila e soa falso, o mesmo caso do histórico do Notion, acima. A
página dela diz "Nenhuma parte que conte para a fila ainda" e explica; a
fila, não. Se incomodar no uso, a troca é de texto.

**O contrato do cadastro de partes e irmãos.** *(01/10/2026.)* A spec
supõe, sem que exista ainda: que cada pessoa tem um **grupo** (irmã ou
irmão), fixado na criação — hoje a migração da tabela `pessoa` diz, de
propósito, que não há "coluna de tipo de pessoa" até os irmãos chegarem, e
eles chegaram; que cada parte tem **para quem** (irmãs, irmãos ou os dois);
que cada parte aberta a irmãos tem uma **fila dos irmãos**; que a migração
cria Leitura (irmãos, ordem antes de todas, fila própria) e Discurso
(irmãos, depois das atuais) e abre Explicando aos dois, na fila do
Discurso; que a Leitura e o Discurso são reconhecidos por algo que não é o
nome; que dá para criar, renomear e desativar uma parte; e que a edição de
uma parte sabe **quantas pessoas ativas de cada grupo estão marcadas** para
ela, para o aviso de "Hoje, 14 irmãs…". Os nomes e a forma são do backend.

**A regra do Discurso com Explicando, por baixo da tela.** *(01/10/2026.)*
O backend recusa marcar só uma parte da fila, e a spec supõe três coisas
que ele precisa decidir. **Quais partes contam:** só as ativas e abertas a
irmãos — senão, com Explicando fechada aos irmãos, nenhum irmão novo
conseguiria marcar Discurso. **O que acontece quando uma parte volta à
fila** (Explicando reaberta aos irmãos, ou reativada): quem tem marca em
Discurso precisa passar a poder fazer Explicando, inclusive quem foi
cadastrado enquanto ela estava fora. A tela diz isso no aviso; como cumprir
é do backend, e o jeito mais simples de garantir por construção talvez seja
ler o "pode fazer" do irmão **pela fila**, e não parte a parte. **Qual fila
recebe uma parte de irmãs aberta aos irmãos depois** (Iniciando conversas,
por exemplo): a spec supõe fila própria, como uma parte nova.

**Outra fila, quando o dono quiser.** *(01/10/2026.)* A fila dos irmãos não
aparece na página de partes na Parte 20. Se o dono quiser juntar uma parte
nova a uma fila existente, ou separar Discurso de Explicando, é um campo a
mais no formulário da parte, e precisa ser desenhado então — inclusive o
que acontece com as marcas de quem estava na fila antiga.

**Salvar o formulário de uma pessoa não pode apagar marcas adormecidas.**
*(01/10/2026.)* Se uma parte deixou de ser de irmãs, a marca de que a Irmã
Alfa a faz fica guardada, e o formulário dela não a mostra. Se salvar o
formulário regravar a lista inteira de "pode fazer", a marca some na
primeira edição do nome. A gravação precisa mexer só nas partes do grupo
dela. É o tipo de defeito que nenhum teste de tela pega, e por isso fica
escrito aqui, para o backend e para o `revisor-backend`.

**Nome de parte: comparar sem diferenciar maiúsculas, e um tamanho
máximo.** *(01/10/2026.)* O `UNIQUE` de `tipo_de_parte.nome` diferencia
"Leitura da Bíblia" de "leitura da bíblia", e a tela trataria as duas como
partes diferentes. Recomendo que a comparação de nome repetido ignore
maiúsculas. E `tipo_de_parte`, ao contrário de `pessoa`, não tem limite de
tamanho no banco; a tela precisa de um número para o `maxlength`. Os dois
são do backend.

**Uma semana reaberta com uma parte desativada.** *(01/10/2026.)* Com a
desativação de partes na tela, passa a ser possível reabrir em Registrar
semana uma semana cuja parte foi desativada depois. O seletor "Qual parte"
precisa mostrar o nome dela (por exemplo, no grupo "Desativadas"), em vez de
aparecer vazio. Não redesenhei Registrar semana nesta parte; fica para o
front conferir, e para a Parte 21. *Desenhado na Parte 21:* um grupo
"Desativadas" com "Discurso · desativada" (ver "Estados", em "Parte de
irmão").

**O contrato da Parte 21.** *(01/10/2026.)* A spec supõe, sem que exista
ainda:

- **A designação aceita ajudante vazio**, e o banco confere a coerência
  (parte de irmão sem ajudante; parte de irmãs com ajudante). Os pares e a
  fila das irmãs ignoram as partes sem ajudante, que não formam par.
- **O grupo de Explicando numa semana gravada.** A tela precisa saber, ao
  reabrir, se aquela Explicando foi de irmãs ou de irmão. Recomendo que
  isso seja **derivado** (o grupo de quem fez, ou a falta de ajudante), e
  não uma coluna nova: um dado derivado não tem como discordar do registro.
  É decisão do backend.
- **A ordem das partes na semana é guardada.** A tela grava a Leitura
  primeiro e as outras na ordem da tela, e ao reabrir espera recebê-las na
  mesma ordem. Hoje `Parte` não tem campo de ordem; se o backend garante a
  ordem de outro jeito, basta que garanta.
- **As ausências dos irmãos numa data.** Hoje elas chegam dentro da fila,
  que é só das irmãs. Para o aviso no cartão do irmão, Registrar semana
  precisa saber, para a data da reunião, quais irmãos estão ausentes e até
  quando. Pode ser um pedido próprio, ou a resposta da fila trazendo os
  irmãos sem posição; a tela cobre os dois casos.
- **O histórico do irmão.** `UltimaParte` tem data e papel, e a página do
  irmão precisa da **parte** ("— Discurso"); o mesmo vale para a
  substituição mais recente. A contagem por parte já existe.
- **A sugestão com partes de irmão no rascunho.** O pedido de Preencher
  manda a semana inteira; o backend precisa ignorar (ou nem receber) as
  partes de irmão, e a resposta precisa continuar casando com as partes de
  irmãs pela posição.

**O contrato da Parte 22.** *(01/10/2026.)* A spec supõe, sem que exista
ainda:

- **As filas dos irmãos**, uma por fila do cadastro, cada uma com os
  irmãos ativos que a fazem, na ordem do rodízio, e, por irmão, a posição,
  a última parte **daquela fila** (data e qual parte, quando a fila tem
  mais de uma) já sem as partes de substituto, e o fim da ausência na data.
  Se vêm no `GET /api/fila`, junto da fila das irmãs, ou num pedido
  próprio, é do backend; a tela cobre os dois casos, inclusive a falha
  separada.
- **O mês na data.** Para a data da reunião, quem (irmã ou irmão) tem
  outras partes no mesmo mês do calendário, em quais dias, sem as da data
  em edição. Recomendo que venha junto das ausências da data, que já são
  pedidas nos mesmos momentos: uma falha a menos para desenhar, e as duas
  linhas de "não foi possível conferir" viram uma. Depende da resposta do
  item 13 sobre a substituição contar.
- **A sugestão com partes de irmão.** O pedido de Preencher já manda a
  semana inteira (Parte 21); agora o backend sugere também as partes de
  irmão, respondendo, por parte, um irmão (sem ajudante) e os códigos, ou
  "sem sugestão". Outra sugestão manda os irmãos recusados daquela parte.
- **Um código novo para o mês** (aqui, `mes_repetido`), que a tela mostra
  com o nome da pessoa. Numa dupla de irmãs, ele precisa dizer **de quem**
  é — da principal, da ajudante ou das duas —, porque a etiqueta leva o
  nome: um código só para a dupla não basta.
- **Pular pelo mês não gera `fora_da_ordem`.** Hoje `fora_da_ordem` acende
  quando alguém "livre" fez parte há mais tempo e ficou de fora. Quem tem
  parte no mês não pode contar como livre para essa conta, senão toda
  sugestão que respeita a regra do mês ganharia uma etiqueta dizendo que
  algo cedeu. É o tipo de detalhe que nenhum teste de tela pega, e por
  isso fica escrito aqui para o `revisor-backend`.
- **A prioridade do Discurso** como ordem de resolução dentro do pedido,
  conforme a resposta do item 13, e reconhecida pelo sistema (como a
  Leitura), não pelo nome.

**Os requisitos e o `CLAUDE.md` depois da Parte 21.** *(01/10/2026.)* O
roteiro do `CLAUDE.md` descreve a Parte 21 em uma linha, e
`requisitos-do-piloto.md` não fala de parte de irmão. Não são arquivos que
esta spec edite.

**"Quem faz Discurso faz Explicando" é regra ou fato?** *(01/10/2026.)*
*Resolvido no mesmo dia, com o dono: é regra, e o sistema garante*, pela
fila dos irmãos e pela caixa por fila (ver "O formulário do irmão").

**Os requisitos do piloto e o `CLAUDE.md` falam só de irmãs.**
*(01/10/2026.)* `requisitos-do-piloto.md` e o roteiro do `CLAUDE.md` precisam
registrar a Parte 20; não são arquivos que esta spec edite.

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
- A informação mora onde a decisão é tomada: a fila fica dentro de Registrar
  semana, ao lado no computador e recolhida no celular, e as seleções seguem
  a ordem dela, com a posição no texto de cada opção — nome primeiro, depois
  os fatos em ordem de importância, porque o celular corta o fim e o atalho
  de teclado procura o começo. A fila e os pares são pedidos sem a data em
  edição, porque salvar vai substituí-la. A fila é apoio: se ela falhar,
  o registro continua funcionando; se ela ficar velha, ela sai da tela.
- A ausência de aviso tem de significar "conferi", e não "não consegui
  conferir": por isso a etiqueta de par repetido tem um estado de falha
  próprio.
- Exceção rara mora atrás de um botão, no lugar em que acontece: a
  substituição é um "Marcar substituição" discreto em cada cartão, que abre
  uma caixa por papel com o nome no rótulo. A marca é sobre uma pessoa, não
  sobre uma cadeira: trocado o nome, ela sai, e a tela diz por quê.
- Uma regra nova aparece onde a parecida já aparece: a regra do mês segue
  a ausência — fato na opção, etiqueta no cartão, marca na fila —, e o
  dono a lê sem aprender nada. A severidade sai do que a regra protege, e
  não só de quando ela cede: vermelho em decisão certa ensina a ignorar o
  vermelho.

---

Anterior: [Parte 2 — O banco em container](02-o-banco-em-container.md)
