# Mii

Este arquivo é a passagem de contexto para quem chega agora. Ele é autocontido:
não depende de nenhum outro repositório, e nada do que valha em outro projeto do
usuário vale aqui.

## Idioma

Responda sempre em **português (pt-BR)**, incluindo comentários de código e
mensagens de commit.

---

## O que é o Mii

Um sistema para montar a escala de designações das irmãs na reunião **Vida e
Ministério**. Toda quarta-feira há partes feitas em dupla: uma irmã **principal**
e uma **ajudante**. O sistema decide quem faz com quem.

O nome é homenagem à esposa do usuário, **Mirella** — "Mii" é como ele a chama.
A identidade visual tem preferência por **tonalidades roxas**, porque roxo/lilás é
a cor favorita dela. O sufixo do repositório (`mii-tj`) é só para desambiguar a
pasta; o sistema se chama **Mii**, e é assim que ele aparece na tela.

## De onde veio

Antes, isso era manual no Notion. Cada irmã tinha uma página com a lista de
**todas as outras** e um checkbox marcando com quem ela já havia feito parte.
Duas dores nasciam daí:

1. **Manutenção quadrática.** Irmã nova exigia acrescentar uma linha em todas as
   páginas; irmã que saía, o inverso.
2. **O dado era insuficiente.** Um checkbox único não consegue distinguir "Ana já
   foi principal com Bia" de "Bia já foi principal com Ana" — e, como se vê
   abaixo, essas são designações diferentes.

A virada do projeto foi trocar a **matriz** por um **histórico**. O sistema guarda
apenas a lista de designações (data, parte, principal, ajudante). "Quem já fez com
quem", a fila do rodízio e o ciclo atual **são todos derivados** disso em tempo de
leitura, nunca armazenados.

> **Consequência que não pode ser desfeita por acidente:** cadastrar uma irmã nova
> é inserir uma linha, e só. Ela entra no topo da fila sozinha porque nunca fez
> parte. Se alguma mudança futura voltar a exigir manutenção manual de uma matriz,
> a mudança está errada.

## As regras, na ordem em que cedem

Esta ordem foi decidida com o usuário e é o coração do sistema.

1. **Nunca repetir o par na mesma direção.** O par é **direcionado**: Ana
   principal com Bia e Bia principal com Ana são designações diferentes, e as
   duas precisam acontecer. Esta é a regra que a sugestão automática não quebra.
2. **Rodízio.** Todas as irmãs fazem uma parte antes de qualquer uma repetir. É a
   fila ordenada pela parte mais antiga. Ela **cede** para a regra 1: se a próxima
   da fila já fez aquele par, o sistema pula para a seguinte em vez de repetir a
   dupla.
3. **Alternar principal/ajudante.** Se a última parte da irmã foi como principal,
   a próxima deveria ser como ajudante. É **preferência, não proibição** — quando
   não dá, o sistema designa mesmo assim e sinaliza na tela.

Restrições adicionais, todas já implementadas:

- Algumas irmãs **só fazem ajudante** (campo `soAjudante`). Isso encolhe o grupo
  de principais, então principal repete mais — é aritmética esperada, não bug.
- Ninguém faz duas partes na mesma noite.
- No beco sem saída (as irmãs livres já se parearam todas entre si), o sistema
  tenta outra principal antes de desistir e, só então, repete o par mais antigo —
  **sempre sinalizando** a repetição. Ele nunca trava nem inventa.

**Princípio de interface:** o sistema **propõe e sinaliza, nunca bloqueia.** Toda
escolha manual do usuário é aceita; o que o sistema faz é mostrar, em etiquetas,
qual regra foi afrouxada. A decisão é dele.

## Divisão de trabalho com o Hourglass

O usuário já usa o **Hourglass** (software de programação de congregação) e vai
continuar usando. O Hourglass diz **quais partes o mês tem** e é onde a designação
fica registrada e impressa. O que ele **não** faz é controlar quem pode fazer
parte com quem — e é exatamente esse buraco que o Mii preenche.

Portanto: **o Mii é a camada de decisão, não um segundo sistema de registro.** O
fluxo é o usuário ler no Hourglass quantas duplas a semana precisa, montar aqui e
lançar lá. Não tente transformar o Mii em substituto do Hourglass.

## Como o usuário trabalha

Ele monta o mês seguinte durante o mês corrente (em setembro monta outubro).
Por isso a tela principal se chama **"Montar a semana"**: ele informa a data da
quarta e quantas duplas precisa, clica em *Preencher*, e recebe as duplas
sugeridas em rascunho. Pode trocar qualquer nome, pedir outra sugestão só para uma
dupla (`↻`), tirar ou acrescentar duplas. **Nada é salvo até *Confirmar semana*.**

Depois de tudo designado, ele envia uma mensagem para cada irmã. A aba
*Mensagens* gera o texto pronto com botão de copiar, a partir de um modelo
editável e salvo. A mensagem **não precisa dizer a data nem a parte** — a irmã já
recebeu o papel no Salão do Reino.

## Arquitetura

Site estático, **sem build, sem framework, sem dependência instalada**. Foi uma
decisão deliberada: o projeto é de uma pessoa só, para uma tarefa mensal, e não
deve exigir manutenção de infraestrutura.

    index.html            tela
    assets/styles.css     estilo (tokens de cor no :root, claro e escuro)
    src/regras.js         AS REGRAS, em funções puras — sem DOM, sem banco
    src/regras.test.js    testes das regras — `npm test`
    src/store.js          Supabase: login e leitura/escrita; traduz snake_case ↔ camelCase
    src/app.js            desenho da tela e eventos
    supabase/schema.sql   tabelas, índices e políticas de RLS
    config.js            URL e chave pública do projeto Supabase
    netlify.toml          publica a pasta como está

**A separação mais importante do repositório:** toda decisão vive em
`src/regras.js`, isolada de tela e de banco. É o que permite testá-la de verdade.
Ao mexer em regra, mexa lá e **acrescente teste** — não espalhe lógica de decisão
para dentro de `app.js`.

Dados no **Supabase** (plano gratuito), com login por e-mail e senha e RLS por
usuário. A chave `anon` é pública por definição e pode ficar versionada; quem
protege os dados é o login somado ao RLS. A `service_role` nunca entra no
repositório.

No banco, a chave estrangeira das designações é `on delete restrict`: **uma irmã
que aparece no histórico não pode ser apagada**. Para tirá-la da escala, desmarca-se
"ativa" — ela sai da fila e o histórico continua valendo, inclusive se ela voltar.
A regra está no banco de propósito, para não depender de o código lembrar dela.

## Estado atual

**Pronto e verificado:** as regras, com 13 testes passando (`npm test`), cobrindo
par direcionado sem repetição, fila do rodízio, alternância de papel, só-ajudante,
ninguém duas vezes na mesma noite, ciclo, inativação e beco sem saída.

**Pronto mas NÃO verificado de ponta a ponta:** a aplicação inteira nunca rodou
contra um Supabase real. O usuário ainda não criou o projeto. A fiação entre tela
e banco (`store.js` ↔ `app.js`) é o ponto mais provável de um erro na primeira
execução — se ele relatar falha ao entrar ou ao salvar, comece por aí.

**Passos que dependem do usuário** (estão no README): criar o projeto no Supabase,
rodar `supabase/schema.sql`, criar o usuário dele e **desligar o cadastro
público**, preencher `config.js`, publicar no Netlify.

Existe um protótipo publicado como artefato do Claude, usado durante o desenho.
Ele pode ser apagado quando o site estiver no ar — pergunte antes.

## Pendências, em ordem

1. **Aplicar a paleta roxa.** É a próxima tarefa e ainda não foi feita. Hoje os
   tokens em `assets/styles.css` são azuis (`--accent: #2f5d8c`). Precisa virar
   roxo/lilás nos dois temas, claro e escuro, mantendo contraste legível —
   redefinir os tokens no `:root` e no bloco `prefers-color-scheme: dark`, sem
   espalhar cor literal pelos componentes.
2. **Subir o Supabase e rodar de verdade**, corrigindo o que aparecer.
3. **Publicar no Netlify**, para funcionar no celular (é de lá que ele manda as
   mensagens).

Nada além disso está combinado. **Não acrescente funcionalidade que não foi
pedida** — o usuário cortou escopo várias vezes durante o desenho, de propósito.

## Como rodar

    cd C:\Users\Matheus.Carregal\mii-tj
    npx serve . -l 4173      # módulos ES exigem http://, não funciona abrindo o arquivo
    npm test                 # testes das regras, sem banco e sem navegador

## Como trabalhar aqui

- Português, e prosa clara em vez de listas quando estiver explicando.
- Faça o que foi pedido; não amplie o escopo por conta própria.
- Antes de escrever código novo, verifique se já existe função que resolve —
  `regras.js` provavelmente já tem.
- Lógica de decisão nova ou alterada pede teste em `regras.test.js`.
- Os nomes das irmãs são dados pessoais de terceiros: não os reproduza em
  documentação, commits ou exemplos.
