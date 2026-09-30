# Parte 7 — A tela de login em React

> O que esta parte entrega: uma tela em http://localhost:5173 por onde se
> entra no Mii de verdade — e o proxy que faz o navegador enxergar **uma
> origem só**, que é o que torna verdadeira, pela primeira vez, a premissa
> em que as Partes 5 e 6 foram construídas.

## O problema que existia

No fim da Parte 6 o login estava inteiro. Havia tabela de usuários, hash
Argon2, resposta genérica, limite de tentativas, token de sessão sorteado,
cookie `httpOnly` com `SameSite=Strict` e prefixo `__Host-`, duplo envio de
CSRF, revogação no servidor e 52 testes verdes.

E **nenhuma pessoa conseguia entrar no sistema.** Só o `curl` conseguia.

Isso não é uma piada sobre falta de interface. É uma consequência direta
das decisões da Parte 6, e vale entender por quê. A documentação interativa
do FastAPI, em `/docs`, normalmente serve de tela provisória para testar um
endpoint — mas ela não resolve aqui. O cookie de sessão é `httpOnly`, então
o JavaScript da página não o lê; é `Secure`, então não volta por HTTP; e o
CSRF exige que alguém copie o valor de um cookie para um cabeçalho a cada
requisição que altera estado. Nada disso o Swagger faz.

Então a Parte 7 é a tela. Só que existe uma segunda dor escondida aqui, e
ela é a razão de este capítulo falar tanto de rede para uma parte que era
"só o front".

### A armadilha que estava esperando

O jeito óbvio de montar um front React ao lado de uma API é este: o Vite
sobe em `localhost:5173`, a API está em `localhost:8000`, e o código do
front chama `fetch("http://localhost:8000/api/login")`. É o que praticamente
todo tutorial mostra.

Com o backend desta reconstrução, esse arranjo **falha de um jeito que
parece sucesso**. A sequência seria assim: o navegador vê uma requisição
para outra origem e exige CORS; você configura o CORS no FastAPI, com
`allow_credentials=True`, e o login passa a responder `204`; os dois
`Set-Cookie` chegam; e o `GET /api/eu` seguinte volta `401`. Ninguém fica
logado. Não há erro no servidor, não há exceção, não há log vermelho.

A causa é o `SameSite=Strict` do cookie de sessão. Ele instrui o navegador
a **não anexar o cookie em requisição que parta de outro site** — e, para
esse atributo, "outro site" inclui um front em outra porta. O cookie está
guardado no navegador, visível no DevTools, e simplesmente não viaja.

Você passaria horas procurando o defeito no backend, que está correto. A
saída para esse buraco não é relaxar o `SameSite`: é não cair nele.

## Uma origem, e o que "origem" quer dizer

Para o navegador, **origem** é a tripla esquema + host + porta. Mudar
qualquer uma das três cria outra origem. `http://localhost:5173` e
`http://localhost:8000` são origens diferentes, apesar do "localhost" igual
nos dois — a porta basta.

Origem é a unidade de isolamento do navegador. É o que impede um site
aberto numa aba de ler o conteúdo de outro. E é o eixo em torno do qual
giram três coisas que decidimos nas partes anteriores:

|  | Uma origem só | Front e API em origens separadas |
| --- | --- | --- |
| CORS | não existe, não há o que configurar | obrigatório, com `allow_credentials` e lista de origens |
| Cookie `SameSite=Strict` | anexado normalmente | **não é anexado** |
| Onde a sessão pode morar | cookie `httpOnly`, que o JS não lê | token em `localStorage`, legível por qualquer script |
| Efeito de um XSS | atacante executa código, mas não carrega a sessão embora | atacante lê o token e o usa de onde quiser |

A última linha é a que decide. Se as origens fossem separadas, o caminho
prático seria empurrar a sessão para um token guardado em `localStorage` —
e aí qualquer script injetado na página, por uma dependência comprometida
que seja, lê a credencial e a exfiltra. O cookie `httpOnly` existe
exatamente para tornar isso impossível.

Foi por isso que o [ADR 0002](adr/0002-front-react-mesma-origem.md) fixou a
origem única lá atrás, antes de existir uma linha de React. **Esta parte é
onde aquele ADR deixa de ser intenção e passa a ser código.**

## O proxy do Vite

O arquivo [`front/vite.config.ts`](../front/vite.config.ts) tem oito linhas
que são o centro desta parte:

```ts
server: {
  host: "0.0.0.0",
  port: 5173,
  proxy: {
    "/api": {
      target: "http://api:8000",
      changeOrigin: false,
    },
  },
}
```

O que isso faz: tudo que o navegador pede sai para `localhost:5173`. O que
começar com `/api`, o Vite não responde sozinho — ele reencaminha para a
API e devolve a resposta como se fosse dele. O navegador nunca fica sabendo
que existem dois servidores. Para ele, há um site só, numa origem só.

Três detalhes merecem atenção.

**`target: "http://api:8000"` usa o DNS da rede do Compose.** `api` não é
um apelido inventado: é o nome do serviço no `docker-compose.yml`, exatamente
como o `db` da Parte 2. Quem resolve esse nome é o DNS interno do Docker, e
ele só existe dentro da rede — o seu Windows não sabe o que é `api`. O
proxy funciona porque o container do front está na mesma rede que o da API.

**`host: "0.0.0.0"` é o mesmo cuidado do uvicorn.** Dentro de um container,
escutar em `127.0.0.1` significa escutar apenas a si mesmo. A Parte 1 já
ensinou o sintoma: o log diz que o servidor subiu, e o navegador diz que a
conexão foi recusada.

**`changeOrigin: false` mantém o cabeçalho `Host` original.** O padrão de
muitos exemplos é `true`, que reescreve o `Host` para o do destino. Aqui
isso seria errado, e o motivo vem direto da Parte 6: o cookie é emitido
**sem** atributo `Domain`, porque o prefixo `__Host-` proíbe esse atributo.
Um cookie sem `Domain` vale para o host que o navegador enxergou. Reescrever
o `Host` no caminho criaria uma divergência entre o que o navegador acha
que está falando e o que a API acha que respondeu — e o tipo de defeito que
sai daí é, de novo, silencioso.

Vale notar uma coisa que **não** está ali: nenhuma reescrita de caminho. O
`/api` não é um prefixo criado pelo proxy para depois ser removido; é o
prefixo real do roteador do FastAPI (`APIRouter(prefix="/api")`). As duas
pontas concordam, e o proxy só encaminha. Em produção o arranjo é
equivalente, com um servidor de arquivos estáticos no lugar do Vite fazendo
o mesmo roteamento.

## O front não guarda sessão nenhuma

Este é o conceito mais importante do capítulo, e ele aparece como uma
ausência. Procure em [`front/src/api/cliente.ts`](../front/src/api/cliente.ts)
por `localStorage`, por `sessionStorage`, por uma variável que guarde
"token" ou "estaLogado". Não existe nenhuma.

O que existe é uma pergunta, em [`App.tsx`](../front/src/App.tsx):

```tsx
const usuario = await quemSouEu();   // GET /api/eu
setEstado(usuario ? { nome: "logado", usuario } : { nome: "deslogado" });
```

A verdade sobre estar logado mora no servidor, e o front a consulta. Isso
parece menos eficiente — é uma ida à rede para descobrir algo que
"poderíamos ter anotado" — e é a escolha certa, por um motivo que vale
memorizar:

> **Estado duplicado é estado que diverge.**

Uma cópia local de "estou logado" pode ficar errada de pelo menos quatro
maneiras, todas previstas pelo próprio backend que construímos:

A sessão **expira** (`Max-Age=43200`, doze horas). Ela pode ser **revogada
noutro aparelho**, porque a Parte 6 guarda a sessão no banco e o logout
marca `revogada_em`. Ela cai quando a **senha é trocada**, pela quinta
condição da validação — aquela que derruba a sessão de um invasor no
instante em que a vítima troca a senha. E ela pode simplesmente ser apagada
pelo usuário no navegador.

Em todos esses casos, um front com estado próprio continuaria exibindo o
sistema, com botões que não funcionam e erros que não explicam nada. Repare
no absurdo do terceiro caso: a Parte 6 construiu com cuidado uma defesa que
derruba a sessão do atacante, e um `localStorage` no front a anularia na
tela — a pessoa trocaria a senha, o invasor continuaria vendo o sistema
carregado, e só descobriria o problema ao clicar em algo. A defesa do
servidor continua valendo, mas a experiência mentiria.

Perguntar ao servidor não tem esse problema, porque não há segunda cópia da
verdade para discordar da primeira.

### Três estados, não dois

Uma sutileza que parece decoração e não é:

```tsx
type Estado =
  | { nome: "carregando" }
  | { nome: "deslogado" }
  | { nome: "logado"; usuario: Usuario };
```

O reflexo comum seria um booleano `estaLogado`, começando em `false`. O
efeito colateral: enquanto a resposta do `GET /api/eu` não chega, o front
acha que está deslogado e **pinta a tela de login** — que some meio segundo
depois, quando a resposta confirma a sessão. Quem já usou um sistema que
pisca a tela de login em toda recarga viu exatamente esse booleano.

"Ainda não sei" é um estado diferente de "sei que não". O TypeScript ajuda
a levar isso a sério: com uma união marcada como essa, esquecer de tratar um
dos três casos é erro de compilação, não uma tela em branco em produção.

E repare no tratamento do fracasso:

```tsx
} catch {
  setEstado({ nome: "deslogado" });
}
```

Falha de rede vira "deslogado", não "logado". É **falhar fechado** outra
vez: quando a informação falta, conceda o mínimo. Mostrar o sistema para
quem talvez não esteja autenticado seria errar na direção perigosa.

## Os tokens são gerados do design system, não copiados

O arquivo [`front/src/estilos/tokens.css`](../front/src/estilos/tokens.css)
não foi escrito olhando a tela e escolhendo cores. Ele foi **extraído** de
[`docs/design-system.md`](design-system.md), que é a fonte — e o cabeçalho
do arquivo diz isso, para que ninguém tenha dúvida de qual dos dois está
certo quando divergirem.

A organização tem duas camadas, e a camada do meio é o ponto:

```css
/* 1. a escala — o vocabulário */
--roxo-600: #802dd1;
--neutro-700: #4d4d6e;

/* 2. os papéis — o que os componentes consomem */
--cor-primaria: var(--roxo-600);
--cor-texto-suave: var(--neutro-700);
```

Nenhum componente usa `--roxo-600`. Os componentes usam `--cor-primaria`.
A diferença parece burocrática até você querer um tema escuro: com papéis,
o tema escuro é **um bloco de CSS** que reaponta os papéis para outros
pontos da escala, e nenhum componente precisa saber que algo mudou. Sem
papéis, seria uma varredura pelo projeto inteiro procurando cada uso de cada
cor — e a varredura erraria alguns.

É a mesma ideia de "configuração vem do ambiente", da Parte 2, aplicada a
cor: **o componente declara o que a cor significa, não qual cor ela é.**

## CSS Modules e `useId`: o mesmo problema, em dois lugares

CSS tem um espaço de nomes global. Se dois componentes definirem `.cartao`,
o último a carregar vence, e o primeiro quebra — em silêncio, porque
ninguém emite erro por isso.

Os arquivos `.module.css` resolvem isso deixando o Vite reescrever os nomes
na hora do build. Você escreve `.tela`; o navegador recebe algo como
`_tela_1gs06`. Duas classes com o mesmo nome em componentes diferentes
recebem sufixos diferentes e nunca se cruzam. (O experimento mais adiante
mostra isso no arquivo compilado.)

O mesmo problema existe um andar abaixo, nos atributos `id` do HTML, que
também são globais na página — e é o que o `useId` resolve em
[`TelaDeLogin.tsx`](../front/src/componentes/TelaDeLogin.tsx):

```tsx
const idEmail = useId();
const idSenha = useId();
```

Escrever `id="email"` à mão funcionaria hoje e quebraria no dia em que dois
formulários coexistissem na mesma página: dois elementos com o mesmo `id`, e
um `<label htmlFor="email">` apontando para o campo errado. Sem erro, sem
aviso — só um rótulo que não foca mais o que deveria, e um leitor de tela
anunciando a coisa errada.

| | Escrito à mão | Gerado |
| --- | --- | --- |
| Classe CSS | `.cartao` colide entre componentes | CSS Modules sufixa por arquivo |
| `id` de elemento | `id="email"` colide entre formulários | `useId()` sorteia um por instância |
| Como a colisão aparece | silenciosamente, no dia errado | não aparece |

## Os detalhes que parecem arbitrários e não são

A tela de login tem uns quinze elementos. Vários deles carregam uma decisão
que custaria caro descobrir depois.

### `type="button"` no botão de mostrar a senha

```tsx
<button type="button" onClick={() => setMostrandoSenha((antes) => !antes)}>
```

Dentro de um `<form>`, o tipo padrão de um `<button>` é `submit`. Sem o
`type="button"` explícito, clicar em "Mostrar" **envia o formulário**. É um
bug clássico e silencioso: a tela parece só piscar, mas o que aconteceu foi
uma tentativa de login — que, com a senha ainda pela metade, falha, e conta
no limite de tentativas da Parte 5. Duas ou três curiosidades sobre o botão
do olhinho e a pessoa se tranca fora do sistema.

Há um teste dedicado a isso, e ele é bonito porque não verifica o atributo:
verifica que clicar em "Mostrar" **não chamou o `fetch`**. Testar o efeito
em vez do atributo é o que faz o teste continuar valendo se alguém trocar o
`<button>` por outra coisa.

### `aria-busy` em vez de `disabled`

Enquanto o login está em curso, o botão muda de aparência e continua
clicável e focável:

```tsx
<button type="submit" aria-busy={enviando}>
  {enviando ? "Entrando…" : "Entrar"}
</button>
```

O reflexo comum é `disabled`. O problema: um controle desabilitado **sai da
ordem de navegação por teclado**. Quem apertou Enter com o foco no botão
perde o foco no instante em que ele desabilita — o foco volta para o início
do documento — e, quando a resposta chega, a pessoa está perdida na página.
Para quem usa leitor de tela, o elemento simplesmente sumiu.

O `aria-busy` informa o mesmo ("algo está acontecendo") sem remover ninguém
do fluxo, e o CSS acrescenta a pista visual com `opacity` e `cursor:
progress`.

### A ausência de `autofocus`

Focar o primeiro campo ao abrir a tela parece uma gentileza. No celular,
não é: o foco faz o teclado subir imediatamente, cobrindo metade da tela
antes de a pessoa ter visto onde está. Como este sistema vai ser usado
majoritariamente no celular, o `autofocus` ficou de fora — e há um teste
afirmando isso, para que a "gentileza" não volte numa refatoração
distraída.

### `autocomplete="username"` e `"current-password"`

Esses dois valores não são enfeite semântico: são o contrato que faz o
gerenciador de senhas do aparelho reconhecer o formulário e oferecer o
preenchimento.

E isso conecta com uma recomendação do backend. O
[`criar_usuario.py`](../api/app/criar_usuario.py) pede que a senha seja
longa e aleatória, gerada no gerenciador. Uma senha assim só é sustentável
se a pessoa **nunca precisar digitá-la**. Sem o `autocomplete` certo, o
preenchimento automático falha, a digitação manual vira rotina, e a senha
encolhe até caber na memória. **A decisão de usabilidade aqui é o que
sustenta a decisão de segurança lá.**

### Nenhum campo em vermelho quando o login falha

Esta é a mais contraintuitiva, e é segurança disfarçada de decisão visual.

Quando a credencial é recusada, a tela mostra uma tarja com "E-mail ou
senha incorretos." e **não marca campo nenhum**: nada de borda vermelha,
nada de `aria-invalid`.

O motivo vem inteiro da Parte 5. O backend faz um trabalho cuidadoso para
que e-mail inexistente, senha errada e conta desativada produzam o mesmo
status, o mesmo corpo e o mesmo tempo de resposta — para não confirmar a um
atacante que determinado endereço tem conta. Se a tela marcasse **só** o
campo da senha em vermelho, ela entregaria de graça exatamente o que o
backend escondeu com tanto esforço: "o e-mail está certo, a senha é que
não".

O `aria-invalid` diria a mesma coisa para quem usa leitor de tela, e por
isso também ficou de fora. Há um teste para cada uma das duas afirmações.

> A lição geral: **uma defesa vale o mínimo entre as suas camadas.** Não
> adianta o backend ser cuidadoso com o tempo de resposta se o front conta
> a história no `border-color`.

### `role="alert"` na mensagem de erro

```tsx
<p className={estilo.erro} id={idErro} role="alert">
```

Sem isso, a mensagem aparece na tela e quem não a vê não fica sabendo de
nada — descobriria o erro tateando de volta pelo formulário, campo a campo.
O `role="alert"` faz o leitor de tela anunciar o texto assim que ele surge,
interrompendo o que estava lendo. O ícone de aviso ao lado leva
`aria-hidden="true"`, porque a mensagem já diz tudo e repeti-lo seria ruído.

## Testes que cobram acessibilidade

Repare em como os elementos são procurados nos testes:

```tsx
expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
```

Por **papel** e por **nome acessível** — nunca por classe CSS, nunca por
`id`. Isso não é preciosismo, é o que dá ao teste um poder que ele não teria
de outro jeito.

Considere as duas versões do mesmo teste:

| Busca | O que acontece se alguém remover o `<label>` |
| --- | --- |
| `container.querySelector(".campo-email")` | continua passando |
| `screen.getByLabelText("E-mail")` | **quebra na hora** |

Um campo sem rótulo associado é um campo que o leitor de tela anuncia como
"caixa de edição", sem dizer do quê. Visualmente a tela continua idêntica,
porque o texto ainda está lá ao lado. A regressão é invisível para quem
enxerga — e é justamente a classe de defeito que ninguém percebe até
alguém reclamar.

Ao procurar como uma pessoa procuraria, o teste passa a **cobrar** a
acessibilidade em vez de descrevê-la. É o mesmo princípio que a Parte 3
registrou: regra escrita em documento é combinado; regra executada num passo
que falha é garantia.

## O Dockerfile de três estágios, e a diferença para a API

A estrutura repete a da Parte 3 — `base`, e dois estágios partindo dele — mas
o que sai no fim é de outra natureza:

```dockerfile
FROM node:24-alpine AS base     # dependências instaladas
FROM base AS dev                # o servidor do Vite, com proxy e recarga
FROM base AS build              # tsc + vite build -> /app/dist
```

A API entrega um **processo** que fica no ar: a imagem de produção precisa
do Python, do uvicorn e das bibliotecas para sempre. O front entrega
**arquivos**: HTML, CSS e JavaScript já compilados. Depois que o `vite
build` termina, o Node não é mais necessário para nada — o que vai para
produção é uma pasta, servida por qualquer servidor estático.

O tamanho conta a história melhor que qualquer explicação: a imagem com
Node e `node_modules` tem **837 MB**; o que o navegador precisa receber tem
**240 KB**. É por isso que, na Parte 8, o front não vai virar um container
rodando — vai virar um punhado de arquivos publicados.

A ordem dos estágios segue a regra da Parte 3: o último é o inofensivo. Um
`docker build` sem `--target` produz o `build`, não o ambiente de
desenvolvimento. **O caminho preguiçoso deve ser o caminho correto.**

### `npm ci` em vez de `npm install`

```dockerfile
COPY package.json package-lock.json ./
RUN npm ci
```

A diferença importa mais do que o nome sugere. O `npm install` pode
**atualizar** o `package-lock.json` se achar que deve, o que significa que
dois builds do mesmo commit podem instalar coisas diferentes. O `npm ci`
exige que o lock exista, instala exatamente o que está nele, e falha se o
`package.json` discordar do lock.

É o equivalente exato das versões fixadas com `==` no `requirements.txt` da
Parte 1, e pelo mesmo motivo: **build reproduzível**. Dado o mesmo
código-fonte, o mesmo artefato — hoje, no CI, ou daqui a um ano.

O `package.json` também fixa versão exata em tudo (`"react": "19.3.0"`, sem
o `^` que o `npm init` colocaria), o que torna o lock uma confirmação e não
a única linha de defesa.

### O volume monta `src/`, e não a pasta inteira

```yaml
volumes:
  - ./front/src:/app/src:ro
  - ./front/index.html:/app/index.html:ro
  - ./front/vite.config.ts:/app/vite.config.ts:ro
```

O instinto seria montar `./front:/app` e acabar. Isso quebraria o
container, e de um jeito confuso: a pasta do host tem — ou terá, no dia em
que alguém rodar `npm install` no Windows para o editor parar de reclamar —
um `node_modules` com **binários compilados para outra plataforma**. Montado
por cima do `/app/node_modules` instalado dentro da imagem Linux, ele
substitui o que funciona pelo que não funciona.

Montar só o que muda evita o problema pela raiz. É o mesmo raciocínio do
`.dockerignore`, que já exclui `node_modules` da cópia para a imagem.

## Biome: o ruff do JavaScript

O ecossistema JavaScript tradicionalmente usa duas ferramentas separadas —
uma para lint, outra para formatação — com uma terceira para fazer as duas
pararem de brigar. O Biome faz as duas coisas sozinho, escrito em Rust, e
roda em centenas de milissegundos.

É exatamente o papel que o `ruff` cumpre do lado do Python, e a simetria
entre os dois lados do projeto ficou assim:

| Função | Backend | Front |
| --- | --- | --- |
| Lint e formatação | `ruff` | `biome` |
| Verificação de tipos | `mypy` | `tsc --noEmit` |
| Testes | `pytest` | `vitest` |

Vale repetir sobre o `tsc` a mesma observação que a Parte 3 fez sobre o
mypy: o TypeScript só verifica se alguém mandar verificar. O navegador
nunca vê as anotações de tipo — elas são apagadas na compilação. Sem um
passo explícito, o `strict: true` do `tsconfig.json` é decoração.

Na esteira, o comando é `biome check` **sem** `--write`. Formatação errada
deve reprovar o pull request, não ser corrigida em silêncio dentro de um
container efêmero de onde ninguém vai buscar o resultado.

## A esteira dobrou de tamanho sem ficar mais lenta

O front ganhou um **job próprio** no `ci.yml`, em vez de mais passos dentro
do job do backend. Duas razões.

Jobs do GitHub Actions rodam **em paralelo** por padrão. O job do front leva
mais ou menos o tempo do job do backend, e os dois acontecem ao mesmo
tempo: a esteira passou a verificar o dobro de coisas na mesma duração de
parede. Passos dentro de um job, ao contrário, são sequenciais — a mesma
verificação somaria minutos.

E quando algo quebra, o nome do job vermelho já diz de que lado está o
problema, antes de você abrir o log.

O job do front faz cinco coisas, e a última é a que costuma ser esquecida:
constrói a imagem de desenvolvimento, roda lint, roda os tipos, roda os
testes, e **roda o build de produção de verdade**. Um projeto pode passar no
lint, nos tipos e nos testes e ainda assim falhar ao compilar — um import
que só existia em desenvolvimento, um recurso que não foi encontrado.
Descobrir isso na hora de publicar seria tarde.

## Os experimentos

### 1. O proxy existe, e a porta do front alcança a API

```
$ curl -s -i http://localhost:5173/api/eu
HTTP/1.1 401 Unauthorized
Vary: Origin
date: Sat, 26 Sep 2026 00:41:58 GMT
server: uvicorn
cache-control: no-store
content-length: 28
content-type: application/json

{"detail":"nao_autenticado"}
```

Repare no `server: uvicorn`. A requisição foi para a porta 5173, que é o
Vite — um servidor Node. Quem respondeu foi o uvicorn, do outro container.
O proxy funcionou, e o navegador não teria como saber.

A mesma porta serve as duas coisas:

```
$ curl -s -i http://localhost:5173/ | head -4
HTTP/1.1 200 OK
Vary: Origin
Content-Type: text/html
Cache-Control: no-cache

$ curl -s -o /dev/null -w "GET /api/eu -> %{http_code}\n" http://localhost:5173/api/eu
GET /api/eu -> 401

$ curl -s -o /dev/null -w "GET /api/saude -> %{http_code}\n" http://localhost:5173/api/saude
GET /api/saude -> 404
```

O `404` do último não é defeito: os endereços de saúde da API vivem em
`/saude`, fora do prefixo `/api`, e portanto fora do que o proxy encaminha.
Eles são endereços de operação, para o Docker e para o hospedeiro — não
para o navegador.

### 2. O login inteiro, pela porta do front

Com um usuário fictício criado só para isto:

```
$ curl -s -i -X POST http://localhost:5173/api/login \
       -H "Content-Type: application/json" \
       -d '{"email":"ana@exemplo.com","senha":"uma senha longa de teste 12345"}'
HTTP/1.1 204 No Content
Vary: Origin
date: Sat, 26 Sep 2026 00:42:57 GMT
server: uvicorn
content-type: application/json
cache-control: no-store
set-cookie: __Host-sessao=PuirpxP-buGH0fkcgU1bUZkmBe27UtU2EJE3doXMCCE; HttpOnly; Max-Age=43200; Path=/; SameSite=strict; Secure
set-cookie: __Host-csrf=4EDe8F4cCfU_VZYZoiZYWQ; Max-Age=43200; Path=/; SameSite=strict; Secure
```

Os dois `Set-Cookie` da Parte 6 atravessam o proxy com todos os atributos
intactos — `HttpOnly`, `Secure`, `SameSite=strict`, `Path=/`, e nenhum
`Domain`, como o prefixo `__Host-` exige. O proxy não é um intermediário
que mexe na resposta; ele encaminha.

E é isso que a origem única compra: do ponto de vista do navegador, esses
cookies vieram de `localhost:5173`, que é o mesmo site que vai fazer o
próximo `GET /api/eu`. O `SameSite=Strict` não tem objeção nenhuma.

*(O usuário `ana@exemplo.com` e a sessão criada por este experimento foram
apagados do banco em seguida.)*

### 3. Os testes, dos dois lados

```
$ docker compose run --rm front npm run teste
 RUN  v5.0.2 /app

 ✓ src/api/cliente.test.ts (9 tests) 54ms
 ✓ src/componentes/TelaDeLogin.test.tsx (10 tests) 2056ms

 Test Files  2 passed (2)
      Tests  19 passed (19)
   Duration  4.64s
```

```
$ docker compose run --rm api pytest -q
collected 52 items

tests/test_config.py ..                                                  [  3%]
tests/test_login.py ..........                                           [ 23%]
tests/test_rede.py .......                                               [ 36%]
tests/test_saude.py .....                                                [ 46%]
tests/test_seguranca.py ..........                                       [ 65%]
tests/test_sessao.py ..................                                  [100%]

============================= 52 passed in 15.20s ==============================
```

71 testes no total. Note a diferença de duração: os 19 do front levam mais
tempo que boa parte dos 52 do backend, e o arquivo da tela sozinho consome
2 segundos. Não é lentidão gratuita — cada teste monta a árvore React num
DOM simulado e digita caractere a caractere, com atraso, porque o
`userEvent` imita uma pessoa de verdade. É o preço de testar o que a pessoa
percebe em vez do que a função devolve.

### 4. Os tipos

```
$ docker compose run --rm front sh -c 'npx tsc --noEmit; echo "codigo de saida: $?"'
codigo de saida: 0
```

Silêncio é aprovação. O `tsc` só fala quando tem o que reclamar — e vale
lembrar que esse silêncio cobre também o `vite.config.ts`, incluído no
`tsconfig.json` de propósito: configuração errada de proxy é o tipo de coisa
que se descobre tarde.

### 5. O build de produção

```
$ docker build --target build -t mii-front:build ./front
#11 [build 1/1] RUN npm run build
#11 1.027 > tsc --noEmit && vite build
#11 1.955 vite v8.3.1 building client environment for production...
#11 2.289 ✓ 20 modules transformed.
#11 2.459 dist/index.html                   0.63 kB │ gzip:  0.40 kB
#11 2.459 dist/assets/index-hWiJ9G-0.css    6.31 kB │ gzip:  1.87 kB
#11 2.459 dist/assets/index-CS1YQPVZ.js   224.09 kB │ gzip: 70.34 kB
#11 2.462 ✓ built in 502ms

$ docker run --rm mii-front:build du -sh dist
240.0K  dist
```

Duas coisas para reparar. O `npm run build` é `tsc --noEmit && vite build`:
se os tipos não passarem, **não há artefato**. O `&&` faz a verificação ser
um portão, não um aviso.

E o resultado tem 240 KB, dos quais 70 KB de JavaScript depois de
compressão — o React inteiro incluído. Compare com os 837 MB da imagem que
o produziu: praticamente tudo ali era ferramenta de construção.

Os nomes dos arquivos (`index-CS1YQPVZ.js`) carregam um resumo do conteúdo.
Isso é *cache busting*: o navegador pode guardar o arquivo para sempre, e
uma mudança no código produz outro nome, que ele nunca viu.

### 6. Os CSS Modules, no arquivo compilado

`App.module.css` e `TelaDeLogin.module.css` definem, os dois, uma classe
chamada `.tela`. No CSS final:

```
$ docker run --rm mii-front:build sh -c "grep -o '_tela_[a-z0-9]*' dist/assets/*.css | sort -u"
_tela_1gs06
_tela_koyri
```

Duas classes, dois sufixos, nenhuma colisão. E ninguém precisou inventar
prefixo manual nem convenção de nomenclatura para isso — a ferramenta
resolve o que era um problema de disciplina.

### 7. A permissão que faltava, reproduzida

Para confirmar a primeira armadilha, construí uma imagem idêntica à nossa
**sem** a linha `chown`:

```
$ docker run --rm mii-front:sem-chown
> vite --host 0.0.0.0

failed to load config from /app/vite.config.ts
error when starting dev server:
Error: EACCES: permission denied, open '/app/vite.config.ts.timestamp-1790383616773-78c610ff626838.mjs'
    at async open (node:internal/fs/promises:1345:25)
    at async Object.writeFile (node:internal/fs/promises:1965:14)
    at async loadConfigFromBundledFile (...)
  errno: -13,
  code: 'EACCES',
  syscall: 'open',
  path: '/app/vite.config.ts.timestamp-1790383616773-78c610ff626838.mjs'
}
```

O servidor não sobe. A seção de armadilhas explica por quê.

### 8. O prefixo `__Host-` visto de dentro do jsdom

Este experimento desmente o meu primeiro diagnóstico, e por isso ele está
aqui. Um script que tenta definir o cookie de CSRF em seis combinações de
URL e atributos:

```
$ docker run --rm mii-front:build node -e '...'
http://localhost   ""                     -> document.cookie = ""
http://localhost   "; Secure; Path=/"     -> document.cookie = "__Host-csrf=token-de-teste"
https://localhost  ""                     -> document.cookie = ""
https://localhost  "; Path=/"             -> document.cookie = ""
https://localhost  "; Secure"             -> document.cookie = "__Host-csrf=token-de-teste"
https://localhost  "; Secure; Path=/"     -> document.cookie = "__Host-csrf=token-de-teste"
```

Leia a coluna da direita: em quatro casos o cookie **não foi definido**, e
em nenhum deles houve erro, exceção ou aviso. `document.cookie` aceitou a
atribuição e descartou o valor.

O que separa os casos que funcionam dos que não funcionam é a presença do
`Secure` — não o esquema da URL. Volto a isso na armadilha 2.

Ampliando o teste para um host que não seja `localhost`:

```
http://mii.exemplo.com   "; Secure; Path=/"   -> ""
https://mii.exemplo.com  "; Secure; Path=/"   -> "__Host-csrf=token"
http://localhost         "; Secure; Path=/"   -> "__Host-csrf=token"
```

Aqui o esquema importa. `localhost` é uma exceção da especificação —
considerado uma origem confiável mesmo em HTTP, porque não há rede no meio
para escutar. É por isso que o desenvolvimento local funciona sem
certificado.

## Armadilhas desta parte

**A linha `chown` que eu esqueci de transplantar.** No Dockerfile, o `COPY`
acontece como root, e os arquivos ficam com dono root. Ao trocar para
`USER node`, o processo perde permissão de escrever em `/app` — e o Vite
precisa escrever ali: ele gera um arquivo temporário ao lado do
`vite.config.ts` para transpilá-lo antes de ler. O servidor nem sobe, com
`EACCES: permission denied`.

A correção é uma linha que o Dockerfile da API **já tinha** desde a Parte 1:
`RUN chown -R node:node /app`. A lição não é sobre permissão de arquivo; é
sobre transplante de decisão entre contextos. Eu repeti o `USER` sem
privilégio, que é a parte visível da prática, e deixei para trás o `chown`,
que é a parte que a faz funcionar. **Meia prática copiada costuma ser pior
que nenhuma** — aqui foi barato, porque falhou alto e na hora; se tivesse
falhado em silêncio, teria custado uma tarde.

**O cookie `__Host-` no jsdom, e um diagnóstico plausível que estava
errado.** Esta merece a história inteira, porque ela é uma aula sobre como
se erra.

O teste que confere o envio do token de CSRF precisava de um cookie
plantado antes, imitando o que o navegador faria ao receber o `Set-Cookie`
do servidor. A primeira versão era a óbvia:

```ts
document.cookie = "__Host-csrf=token-de-teste";
```

O teste falhou: `document.cookie` continuava vazio, e a função devolvia
`null`. O reconhecimento foi imediato — **é a mesma armadilha do
`delete_cookie` da Parte 6**, onde apagar um cookie `__Host-` exigia repetir
`Secure` e `Path=/`. O jsdom roda em `http://localhost` por padrão, um
contexto inseguro; cookie `Secure` não vive em contexto inseguro; logo, o
conserto é dizer ao jsdom que a URL é `https`.

Configurei `environmentOptions: { jsdom: { url: "https://localhost" } }`. E
**continuou falhando**.

A causa real era outra, e o experimento 8 a mostra: o prefixo `__Host-`
impõe as mesmas exigências a quem define o cookie **por JavaScript** que a
quem o define por cabeçalho. Sem `Secure` e sem `Path=/` na própria
atribuição, o navegador recusa — em `https` também. A linha que funciona é:

```ts
document.cookie = "__Host-csrf=token-de-teste; Secure; Path=/";
```

Duas coisas para levar daqui. A primeira é o princípio, que é o mesmo da
Parte 6: **um prefixo de cookie é o navegador auditando a configuração, e a
auditoria vale para os dois lados da porta** — para o servidor que emite,
para o script que escreve e para o código que apaga. Em todos os casos, o
sintoma da recusa é o silêncio.

A segunda é sobre o erro em si. O primeiro diagnóstico era plausível,
conhecido, documentado no capítulo anterior — e errado. Ele "se encaixava"
tão bem que eu o apliquei sem medir. **Reconhecer um padrão não é
diagnosticar**; a medição do experimento 8 levou trinta segundos e teria
apontado a causa de primeira. (A URL `https` ficou na configuração, e foi
uma escolha: ela alinha o ambiente de teste com a realidade de produção,
onde `localhost` não é a exceção benevolente. Mas é honesto dizer que não é
ela que faz o teste passar hoje.)

**Configurar a ferramenta em vez de aceitar o resultado.** O `tokens.css` é
gerado do design system, e lá os comentários ficam alinhados em colunas,
o que deixa a tabela de cores legível. O Biome desfaz esse alinhamento.

O reflexo foi abrir uma exceção no formatador para aquele arquivo. A
exceção impedia a **escrita**, mas não o **relatório**: `biome check`
continuava reportando o arquivo como mal formatado, então a esteira
continuaria vermelha. Restaria adicionar mais configuração para silenciar o
relatório também.

A decisão final foi deixar o formatador formatar. O arquivo é gerado,
ninguém o edita à mão, e a versão alinhada e legível continua existindo no
design system, que é a fonte. **Manter configuração para ganhar estética
num arquivo gerado não se paga** — configuração é código, envelhece, quebra
em atualização de versão, e alguém no futuro vai gastar meia hora
entendendo por que ela existe.

**`biome-ignore` quebrado em duas linhas não suprime nada.** A justificativa
precisa caber numa linha. Quebrando-a, o resultado é pior do que não
suprimir:

```
src/api/cliente.test.ts:36:3 lint/suspicious/noDocumentCookie
  ! Direct assigning to document.cookie is not recommended.

    34 │   // biome-ignore lint/suspicious/noDocumentCookie: o jsdom não tem
    35 │   // CookieStore implementado
  > 36 │   document.cookie = "__Host-csrf=token-de-teste; Secure; Path=/";

src/api/cliente.test.ts:34:3 suppressions/unused
  ! Suppression comment has no effect. Remove the suppression or make sure
    you are suppressing the correct rule.

Found 2 warnings.
```

Dois avisos pelo mesmo trecho: a violação que você achou ter suprimido, e a
supressão que não funcionou. A segunda mensagem sugere que você errou o nome
da regra — que é a hipótese mais natural e a errada. A solução é encurtar a
justificativa e, se ela não couber, pôr o texto longo num comentário normal
**acima** da linha de supressão, que foi o que fizemos.

**Abrir o sistema pela porta 8000.** A API continua publicada em
`localhost:8000`, e é útil para o `/docs` e para os endereços de saúde. Mas
usar a aplicação por ali quebra a premissa inteira desta parte: seria uma
origem diferente daquela que o front espera, e a sessão não se comportaria
como no ambiente real. **A aplicação se usa pela 5173.** O README diz isso
com destaque, e é a única coisa desta parte que depende de alguém lembrar —
motivo pelo qual, na Parte 8, produção vai ter um endereço só.

**Montar a pasta `front/` inteira como volume.** Cobriria o `node_modules`
de dentro da imagem com o do host, que tem binários de outra plataforma. O
sintoma é um erro de módulo nativo sem relação aparente com o que você
mudou.

## Em resumo

- **Origem** é esquema + host + porta. Mudar a porta já cria outra origem,
  e `SameSite=Strict` leva isso a sério.
- O proxy do Vite existe por segurança, não por conveniência: ele é o que
  permite a sessão morar num cookie `httpOnly` em vez de num
  `localStorage` legível por qualquer script injetado.
- **O front não custodia credencial nenhuma.** Não há token, não há "está
  logado". Há uma pergunta ao servidor — porque estado duplicado é estado
  que diverge.
- "Ainda não sei" é um estado diferente de "sei que não". Três estados, não
  um booleano.
- Tokens em duas camadas — escala e papéis — são o que fazem o tema escuro
  custar um bloco de CSS. O componente declara o que a cor *significa*.
- CSS Modules e `useId` resolvem o mesmo problema em andares diferentes:
  nome global que colide em silêncio.
- Uma defesa vale o mínimo entre as suas camadas. Marcar o campo da senha
  em vermelho entregaria o que a mensagem genérica escondeu.
- Teste que procura por papel e nome acessível **cobra** acessibilidade;
  teste que procura por classe CSS apenas descreve o HTML.
- `npm ci` está para `npm install` como `==` está para versão livre no
  `requirements.txt`.
- O front entrega arquivos, não processo: 837 MB de imagem produzem 240 KB
  de artefato.
- Jobs de CI em paralelo: a esteira dobrou de escopo sem dobrar de duração.
- Prefixo de cookie é o navegador auditando a configuração, e ele audita
  também o JavaScript que escreve o cookie. A recusa é sempre silenciosa.
- Reconhecer um padrão não é diagnosticar. Meça antes de consertar.

---

Anterior: [Parte 6 — A sessão, o cookie e o CSRF](06-a-sessao-o-cookie-e-o-csrf.md)

Próximo: [Parte 11 — A navegação em React](11-a-navegacao-em-react.md)
