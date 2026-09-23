# Mii

Sistema para montar a escala de designações das irmãs na reunião Vida e Ministério:
**Mii** decide quem faz parte com quem, respeitando o rodízio e sem repetir parcerias.
O nome é homenagem à Mirella. Veja o `CLAUDE.md` para o contexto completo do projeto.

O Hourglass continua sendo o sistema de registro — ele diz quais partes o mês tem
e imprime as designações. O que ele não faz é **escolher quem**, e é isso que
este projeto resolve.

## As regras

1. **Nunca repetir o par na mesma direção.** O par é direcionado: Ana principal
   com Bia e Bia principal com Ana são designações diferentes, e as duas precisam
   acontecer. Esta é a regra que o sistema não quebra sozinho.
2. **Rodízio.** Todas as irmãs fazem uma parte antes de qualquer uma repetir. É a
   fila, ordenada pela parte mais antiga — e ela cede: se a próxima da fila já fez
   aquele par, o sistema pula para a seguinte em vez de repetir a dupla.
3. **Alternar principal e ajudante.** Preferência, não proibição. Quando não dá
   (irmãs que só fazem ajudante encolhem o grupo de principais), o sistema
   designa mesmo assim e avisa na tela.

Nada de "quem já fez com quem" é armazenado. Tudo é derivado do histórico de
designações, então **cadastrar uma irmã nova é uma linha só** e tirar alguém é
desmarcar "ativa" — sem atualizar lista nenhuma na mão.

## Estrutura

    index.html            tela
    assets/styles.css     estilo
    src/regras.js         as regras acima, em funções puras (sem DOM, sem banco)
    src/regras.test.js    testes das regras — `npm test`
    src/store.js          Supabase: login e leitura/escrita
    src/app.js            desenho da tela e eventos
    supabase/schema.sql   tabelas, índices e políticas de RLS
    config.js             URL e chave pública do seu projeto Supabase

Sem build, sem framework, sem dependência instalada. A única biblioteca é o
cliente do Supabase, carregado por CDN em `src/store.js`.

## Como colocar no ar

**1. Criar o projeto no Supabase** (plano gratuito serve). Em *SQL Editor*, cole
o conteúdo de `supabase/schema.sql` e execute.

**2. Criar o seu usuário.** Em *Authentication → Users → Add user*, crie um
usuário com e-mail e senha e marque como confirmado. Em
*Authentication → Sign In / Providers*, **desative o cadastro público**
("Allow new users to sign up") — só você deve ter conta neste projeto.

**3. Preencher o `config.js`.** Em *Project Settings → API*, copie a *Project URL*
e a chave **anon / public** para `config.js`. Essa chave é pública por definição e
pode ser versionada; quem protege os dados é o login somado ao RLS. A chave
`service_role` nunca sai do painel.

**4. Publicar.** Qualquer hospedagem de site estático serve. No Netlify, o
caminho mais curto é arrastar a pasta em [app.netlify.com/drop](https://app.netlify.com/drop);
ligando o repositório do GitHub, o deploy passa a ser automático a cada push
(sem comando de build, pasta de publicação `.`).

**5. Rodar local**, se quiser mexer: `npx serve .` ou qualquer servidor estático.
Abrir o `index.html` direto pelo disco não funciona — módulos ES precisam de
`http://`.

## Testes

    npm test

Rodam as regras isoladas, sem banco e sem navegador (`node --test`). São elas que
garantem que a sugestão não repete par, não põe a mesma irmã duas vezes na mesma
noite, respeita quem só faz ajudante e ainda devolve uma opção quando não existe
combinação inédita — sinalizando a repetição em vez de travar.

## Dados

Os nomes das irmãs são dados pessoais de terceiros. Eles ficam no seu projeto
Supabase, visíveis só para o seu usuário. O botão **Exportar CSV** na aba *Irmãs*
baixa o histórico completo e o cadastro, para você ter uma cópia fora da
plataforma a qualquer momento.

Uma irmã que já aparece no histórico não pode ser excluída — o banco recusa
(`on delete restrict`). Para tirá-la da escala, desmarque "ativa": ela sai da fila
e o histórico continua valendo, inclusive se ela voltar depois.
