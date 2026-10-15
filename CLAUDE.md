# Mii

Este arquivo é a passagem de contexto para quem chega agora — pessoa ou
agente. Ele é autocontido: não depende de nenhum outro repositório, e nada
do que valha em outro projeto do usuário vale aqui.

## Idioma

Responda sempre em **português (pt-BR)**, incluindo comentários de código,
mensagens de commit e documentação.

---

## O que é o Mii

Um sistema para montar a escala de designações das irmãs na reunião **Vida
e Ministério**. Toda quarta-feira há partes feitas em dupla: uma irmã
**principal** e uma **ajudante**. O sistema decide quem faz com quem.

O nome é homenagem à esposa do usuário — "Mii" é como ele a chama. A
identidade visual tem preferência por **tonalidades roxas**, porque
roxo/lilás é a cor favorita dela. O sufixo da pasta (`mii-tj`) é só para
desambiguar o diretório; o sistema se chama **Mii**, e é assim que ele
aparece na tela. O repositório é `Math247/mii`, privado.

## Estado: reconstrução do zero

Em setembro de 2026 o projeto foi reiniciado. A versão anterior — site
estático em HTML/CSS/JS puro com Supabase — foi removida. O histórico
continua acessível no commit `840809c`, e vale consultá-lo: ele tem as
regras de rodízio implementadas e **13 testes** que servem de referência
quando a lógica de domínio voltar, na Fase 5.

A reconstrução tem um objetivo declarado além do produto: o usuário está
**migrando para a área de DevOps** e usa este projeto para aprender
Full Stack e DevOps na prática. Isso muda como se trabalha aqui — veja
"Como trabalhar neste repositório".

## Para onde o sistema vai

O Mii começa resolvendo a escala das irmãs, mas **não vai parar aí**. Duas
direções de crescimento foram declaradas pelo dono, e elas mudam decisões
que estão sendo tomadas agora:

**Mais pessoas na mesma congregação.** O sistema vai deixar de ter um
usuário só. Haverá vários acessos, possivelmente com papéis diferentes —
quem monta a escala e quem apenas consulta. A consequência imediata é que
o login **já nasce preparado para múltiplos usuários com papel**, mesmo
que hoje exista apenas uma conta. Remendar isso depois significaria mexer
na autenticação com o sistema em uso, que é a pior hora.

**Mais tipos de designação e de reunião.** Além das duplas de quarta,
outras partes e outras reuniões, com regras próprias. A consequência é que
o esquema do banco **não deve fixar "quarta-feira" nem "dupla"** como
verdades imutáveis, e as regras de rodízio devem ser escritas de forma que
possam vir a ser configuráveis, em vez de constantes no código.

**Território (o campo).** Terceira direção, declarada pelo dono em
02/10/2026: controlar quais territórios cada dirigente recebe no campo, em
rodadas. É um domínio novo, e não mais uma parte da reunião: tem as suas
próprias entidades (território, rodada, campanha). Compartilha com o resto
o login, os papéis, o cadastro de pessoas e as mensagens. O levantamento
está em `docs/requisitos-do-territorio.md`; **nada foi construído**, e as
perguntas abertas lá precisam de resposta antes da spec.

Duas direções foram **descartadas** e não devem guiar decisão nenhuma:
servir a várias congregações isoladas entre si, e virar produto genérico
de escalas para qualquer tipo de grupo. Não há coluna de organização a
prever, nem vocabulário de domínio a generalizar.

> O equilíbrio aqui é deliberado: **não construir hoje o que ainda não é
> preciso, mas não tomar decisão que impeça o amanhã.** Preparar o terreno
> é barato; escavar por baixo de um sistema em uso, não.

## Arquitetura

Tudo roda em container. **Nada é instalado na máquina do usuário** (o
Python local é 3.7 e ficou deliberadamente de fora).

    docker-compose.yml        orquestra os containers em desenvolvimento
    .env.example              modelo das variáveis (o .env real nunca é versionado)
    .github/workflows/        esteira de CI

    api/Dockerfile            quatro estágios: base, dev, migração e produção
    api/requirements.txt      dependências de produção, com versão fixada
    api/requirements-dev.txt  pytest, ruff e mypy
    api/requirements-migracao.txt   o Alembic, isolado por peso
    api/pyproject.toml        configuração do ruff, do mypy e do pytest
    api/alembic.ini           configuração das migrações

    api/app/config.py         configuração lida do ambiente (pydantic-settings)
    api/app/banco.py          acesso ao PostgreSQL
    api/app/seguranca.py      hash de senha e a política que a cerca
    api/app/criar_usuario.py  comando para criar conta, rodado à mão
    api/app/main.py           a aplicação FastAPI
    api/migracoes/            migrações do esquema
    api/tests/                testes do backend

    scripts/                  backup, vigias e o aviso da véspera (timers no servidor)
    docs/                     caderno de estudo, um capítulo por parte
    docs/adr/                 registros de decisão de arquitetura
    docs/guias/               passo a passo do que o dono faz fora do código
    docs/design-system.md     a especificação visual
    docs/requisitos-do-piloto.md   o que a Fase 5 entrega
    prototipo/                páginas de apoio, em HTML e CSS puros
    CLAUDE.md                 este arquivo

**Stack decidida:**

| Camada     | Escolha                                    |
| ---------- | ------------------------------------------ |
| Backend    | Python 3.13 + FastAPI                      |
| Banco      | PostgreSQL 18                              |
| Front      | React em SPA, com build próprio            |
| Ambiente   | Docker e Docker Compose                    |
| Repositório| GitHub (`Math247/mii`), privado            |
| CI/CD      | GitHub Actions                             |

**Restrição que vale para tudo: só ferramenta gratuita.** Hospedagem,
banco em produção e pipeline precisam caber em plano gratuito. **Há uma
exceção, decidida pelo dono em 06/10/2026: o domínio** (`miiracle.com.br`,
Registro.br, cerca de R$ 40 por ano), que o Cloudflare Tunnel exige para ter
um endereço permanente. O resto continua gratuito: o notebook em casa, o
plano Free da Cloudflare e o Drive pessoal do backup.

### Front e backend separados, mesma origem

O front é React com build próprio, em container separado. Mas a
arquitetura de rede é deliberada e **não deve ser trocada por acidente**:

- em desenvolvimento, o Vite faz proxy de `/api` para o container da API;
- em produção, o build estático é servido no mesmo domínio da API, com
  `/api` roteado para o backend.

O navegador enxerga **uma origem só** nos dois casos. Isso existe por um
motivo de segurança: permite que a sessão viva num cookie `httpOnly`, que
o JavaScript não consegue ler, o que neutraliza roubo de sessão por XSS.
Separar as origens empurraria a sessão para um token em `localStorage`,
legível por qualquer script injetado.

> Se alguma mudança futura separar as origens, ela precisa resolver a
> sessão antes — não depois.

## Autenticação

O login é escrito **à mão, sem biblioteca pronta de autenticação**. É uma
decisão pedagógica consciente: o objetivo é entender hash de senha, sessão,
cookie, CSRF e rate limit, não configurar uma dependência que faça isso
escondido. Não substitua por uma biblioteca sem combinar antes.

Papéis dos usuários, desde 07/10/2026: `administrador` (altera tudo),
`territorio` (vê e altera só o campo, sem acesso à reunião, desde 09/10/2026,
ADR 0021: os irmãos que cuidam do território) e `consulta` (só vê). A trava é por papel, em duas
dependências do servidor (`ExigeAdministrador` e `ExigeEscritaDoTerritorio`),
e um teste estrutural lista exatamente as rotas que o `territorio` altera,
então abrir uma permissão é um ato consciente. A leitura tem a mesma trava
invertida do dirigente: `usuario_atual` recusa o `territorio`, e só as rotas do
campo usam `leitura_do_campo`, que o aceita. A marca de dirigente no
cadastro do irmão continua só do administrador (decisão do dono). Limitar
por tela dentro de um papel seria a próxima camada.

**A conta é de uma pessoa do cadastro** (ADR 0017, 07/10/2026):
`usuario.pessoa_id` é UNIQUE e RESTRICT, o convite nasce no bloco "Acesso ao
Mii" da página do irmão ou da irmã, e a conta herda o nome do cadastro. O
papel é da conta e a marca de dirigente é da pessoa: são eixos
independentes. As contas de antes ficam soltas até o dono ligá-las em
Usuários; depois, uma migração torna a coluna `NOT NULL` e tira
`usuario.nome`. Pessoa com conta não se apaga.

**Quem esquece a senha** pede ao administrador um link de nova senha (ADR 0022,
13/10/2026): ele o gera na página da pessoa ("Acesso ao Mii") e o manda pelo
WhatsApp. É a tabela `redefinicao_senha`, com o desenho do convite (só o hash do
token no banco, 24 horas, uso único, só o link mais novo da conta vale, só conta
ativa). Gerar o link não toca na senha; usá-lo troca a senha, derruba as sessões
e leva ao login, sem abrir sessão. As duas rotas do link são públicas
(`/api/redefinicoes/...`) e constam nos testes estruturais.

**O papel `dirigente`** (ADR 0018) só vê "Meu campo". A trava é invertida:
`usuario_atual` (o `UsuarioAtual` de toda rota de leitura) **recusa** o
dirigente, e só `qualquer_sessao` o aceita, nas rotas dele (`/api/eu`,
`/api/meu-campo`, a foto do território dele, o aviso e a resposta da enquete,
`POST /api/meu-campo/relatos`, e a observação do território,
`PUT /api/meu-campo/atribuicoes/{id}/nota`), fixadas por um teste estrutural. Rota nova de
leitura usa `UsuarioAtual` e nasce fechada para
ele. "Meu campo" é da **marca** da pessoa, e não do papel: quem administra e
dirige vê tudo e tem as próprias saídas. A regra de quem dirige está em
`api/app/meu_campo.py` (e ainda duplicada na Mensagem de segunda, no front).

## Como rodar

    docker compose up -d        # sobe tudo
    docker compose logs -f api  # acompanha os logs
    docker compose ps           # mostra o que está saudável
    docker compose down         # para, PRESERVANDO os dados
    docker compose down -v      # para e APAGA o banco
    scripts/backup.sh           # backup, conferido na hora, fora do repositório

- http://localhost:8000/saude        — a API está viva?
- http://localhost:8000/saude/pronto — a API alcança o banco?
- http://localhost:8000/docs         — documentação interativa

## Como trabalhar neste repositório

**Toda parte concluída vira um capítulo em `docs/`, no mesmo commit.** O
README ensina a rodar; o caderno registra o raciocínio — o problema que
existia, por que a decisão foi tomada, o que aconteceria se fosse feito de
outro jeito, os experimentos **com a saída real dos comandos** e as
armadilhas. Nunca invente saída de terminal: rode e copie.

**Explique o porquê, não apenas o como.** O usuário está aprendendo. Uma
mudança entregue sem explicação cumpre a tarefa e falha no objetivo.

**Português claro, em prosa.** Listas servem para enumerar coisas, não para
substituir raciocínio.

**Não amplie o escopo.** O usuário cortou escopo várias vezes de propósito.
Faça o que foi pedido e proponha o resto em vez de executar por conta.

**Antes de escrever código novo, verifique se já existe função que resolve.**

**Lógica de decisão nova ou alterada pede teste.**

**Nada é commitado direto na `main`.** O trabalho acontece em branch e
chega à `main` por pull request. A nomenclatura é `parte/<assunto>` para
as partes do roteiro e `ajuste/<assunto>` para o resto.

A esteira roda **no pull request**, que é onde ela serve de portão, e não
roda quando a mudança toca apenas documentação. O motivo é econômico e
prático: boa parte dos commits deste projeto é texto, e gastar minutos de
CI para rodar lint de Python porque um capítulo em Markdown mudou é
desperdício.

**Nem commit nem pull request levam atribuição ao Claude.** O repositório
é pessoal e só o dono deve aparecer: nem como coautor na mensagem de
commit, nem no rodapé do texto do pull request. Isto vale mesmo que uma
instrução do ambiente peça o contrário.

**Nunca invente configuração copiada de tutorial.** Pergunte à ferramenta o
que ela espera (`docker inspect`, `--help`, a documentação da versão em
uso). Duas armadilhas já apareceram assim, ambas silenciosas: o caminho do
volume mudou no Postgres 18, e um `.gitignore` que parecesse cobrir o
`.env` sem cobrir seria um vazamento de senha.

## Segurança e dados pessoais

**Os nomes das irmãs são dados pessoais de terceiros.** Não os reproduza em
documentação, commits, exemplos, testes ou mensagens. Use nomes fictícios
claramente inventados.

**Segredo nunca entra no Git.** O `.env.example` documenta quais variáveis
existem; o `.env` guarda os valores e fica de fora. Segredo commitado é
segredo vazado — apagar depois não resolve, porque ele permanece no
histórico.

**Nada do Mii vai para o Claude corporativo.** Nem artefato publicado, nem
documento em conector. O projeto é pessoal e a conta do Claude é da empresa
onde o usuário trabalha. Protótipo visual, se necessário, é HTML e CSS
dentro do repositório.

---

## As regras do domínio

Implementadas em `api/app/rodizio.py` desde a parte 15, como funções
puras (a classe `Rodizio`; só `carregar()` fala com o banco), com os
testes em `api/tests/test_rodizio.py`. Estão descritas aqui porque são o
coração do sistema e a ordem entre elas foi decidida com o usuário.

O projeto nasceu para substituir um controle manual no Notion, onde cada
irmã tem uma página com a lista de todas as outras e um checkbox marcando
com quem já fez parte. A dor é a **manutenção quadrática**: com mais de 30
irmãs, cada uma que entra exige criar uma página com 30 checkboxes e
acrescentar um checkbox em outras 30.

> **Correção de 26/09/2026.** Este trecho afirmava uma segunda dor — que
> "um checkbox não distingue A principal com B de B principal com A". É
> **falso**, e o levantamento de requisitos com o dono desfez o
> equívoco: no Notion dele a página é da irmã **como principal** e os
> checkboxes são as possíveis ajudantes, então o dado sempre foi
> direcionado. A consequência é boa — a carga inicial do histórico nasce
> com direção e nada se perde.

> **Histórico zerado em 30/09/2026, por decisão do dono.** Todas as irmãs
> começam como "nunca fez". O Notion serve só para dizer quem são as irmãs
> e quem é só ajudante. As tabelas `historico_importado_*` foram
> **esvaziadas** no banco de desenvolvimento (com cópia guardada fora do
> repositório), mas as tabelas e o código que as lê continuam: a regra 1
> ainda consulta as duas fontes. O motivo é que o histórico importado não
> tem data, e a fila por "quem fez há mais tempo" não teria como ordenar
> quem só tinha par importado. O custo aceito: a regra 1 esquece os pares
> do Notion.

A virada foi trocar a **matriz** por um **histórico**. O sistema guarda
apenas as designações (data, parte, principal, ajudante). "Quem já fez com
quem" e a fila do rodízio **são derivados** disso em tempo de leitura,
nunca armazenados.

> **Correção de 26/09/2026.** Onde este arquivo falava em "o ciclo atual",
> e onde um dos testes da versão anterior se chamava "o ciclo conta a
> volta atual e quem ainda falta nela", havia a ideia de uma volta que
> zera quando todas fazem. O dono esclareceu que **não é isso**: é apenas
> a fila, ordenada por quem fez há mais tempo, com quem nunca fez na
> frente. O conceito de ciclo sai do modelo.

> **Consequência que não pode ser desfeita por acidente:** cadastrar uma
> irmã nova é inserir uma linha, e só. Se alguma mudança futura voltar a
> exigir manutenção manual de uma matriz, a mudança está errada.

### A ordem em que as regras cedem

1. **Nunca repetir o par na mesma direção.** O par é **direcionado**: A
   principal com B e B principal com A são designações diferentes, e as
   duas precisam acontecer. Esta regra a sugestão automática não quebra.
2. **Rodízio.** Todas fazem uma parte antes de qualquer uma repetir — a
   fila ordenada pela parte mais antiga. Ela **cede** para a regra 1: se a
   próxima da fila já fez aquele par, o sistema pula para a seguinte.
3. **Alternar principal/ajudante.** Se a última parte foi como principal, a
   próxima deveria ser como ajudante. É **preferência, não proibição** —
   quando não dá, designa mesmo assim e sinaliza na tela.

**A dupla invertida espera** (08/10/2026, decisão do dono). A regra 1
sozinha deixava B principal com A logo na volta seguinte de A principal com
B: as duas fizeram parte no mesmo dia, ficam lado a lado na fila, e a
alternância pede justamente a troca. Agora a sugestão prefere, para a irmã
do topo, uma parceira com quem ela nunca fez **em nenhum sentido**, enquanto
houver uma. A invertida não é proibida, só espera, e quando sai leva a
etiqueta `dupla_invertida`. Ela troca a parceira, nunca a do topo (o rodízio
fica acima), e é a primeira preferência a ceder, antes da regra do mês.

Restrições adicionais: algumas irmãs **só fazem ajudante**; ninguém faz
duas partes na mesma noite; no beco sem saída, o sistema tenta outra
principal antes de desistir e, só então, repete o par mais antigo —
**sempre sinalizando**. Ele nunca trava nem inventa.

**Princípio de interface: o sistema propõe e sinaliza, nunca bloqueia.**
Toda escolha manual do usuário é aceita; o que o sistema faz é mostrar, em
etiquetas, qual regra foi afrouxada. A decisão é dele.

### Divisão de trabalho com o Hourglass

O usuário usa o **Hourglass** (software de programação de congregação) e
vai continuar usando. O Hourglass diz **quais partes o mês tem** e é onde a
designação fica registrada e impressa. O que ele não faz é controlar quem
pode fazer parte com quem — e é esse buraco que o Mii preenche.

**O Mii é a camada de decisão, não um segundo sistema de registro.** Não
tente transformá-lo em substituto do Hourglass.

### Como o usuário trabalha

Ele monta o mês seguinte durante o mês corrente. **Não há tela "Montar a
semana"**: a sugestão mora dentro de **Registrar semana**. Ele informa a
data, copia do Hourglass as partes da reunião, e clica em **Preencher**,
que sugere duplas só para o que estiver em branco — **o que ele já
escolheu fica**. Pode trocar qualquer nome, pedir **Outra sugestão** numa
parte (troca a dupla inteira e evita as que ele já recusou ali), tirar ou
acrescentar partes. **Nada é salvo até *Salvar semana*.**

Decisões do dono na Parte 16, com o porquê no capítulo
`docs/16-montar-a-semana.md`:

- **Uma tela só.** Duas telas para a mesma tarefa seriam regras mantidas em
  dobro, e Registrar semana já é um rascunho que só grava ao salvar.
- **Preencher mantém o que foi escolhido**, para ele poder fixar as duplas
  que já tem em mente e deixar o sistema completar em volta.
- **A sugestão conta o histórico inteiro**, inclusive as semanas depois da
  data; só a data em edição sai. Se uma irmã já está gravada em 21/10,
  sugeri-la para 14/10 a faria fazer partes em semanas seguidas.
- **O botão continua "Salvar semana"**: nomeia o efeito, e não a
  intenção, e a tela também registra semanas passadas e corrige semanas
  gravadas.
- **Outra sugestão troca a dupla inteira.**

Depois envia uma mensagem para cada irmã, a partir de um modelo editável e
salvo. A mensagem **não precisa dizer a data nem a parte** — a irmã já
recebeu o papel no Salão do Reino.

---

## Roteiro

**Fase 1 — Ambiente** *(concluída)*
1. [x] Um container que responde
2. [x] PostgreSQL em container, conversando com a API

**Fase 2 — Fundação de engenharia** *(concluída)*
3. [x] pytest em container, ruff, mypy, CI no GitHub Actions, ADRs

**Fase 3 — Login** *(concluída)*
4. [x] Tabela de usuários e migrações versionadas (Alembic)
5. [x] O endpoint de login: resposta genérica, enumeração e limite de tentativas
6. [x] Sessão: cookie `httpOnly`, `SameSite` e CSRF
7. [x] A tela de login em React

**Fase 4 — Produção** *(decisão no ADR 0009: um notebook em casa, com
Ubuntu Server e Docker Compose, exposto pelo Cloudflare Tunnel; substitui
o ADR 0007. O preparo do notebook está em docs/guias/o-notebook-servidor.md)*
8. [x] Hospedagem, deploy e ambientes no notebook: o Mii está no ar em
       `miiracle.com.br` (Registro.br, DNS e Cloudflare Tunnel, plano
       gratuito; o único custo é o domínio), com os dados reais. O DNSSEC
       está ativo e o teste de reinício do servidor foi feito (06/10/2026).
       O primeiro backup automático foi conferido em 07/10/2026 (check
       verde e arquivo novo no Drive). O deploy é
       um comando, `scripts/deploy.sh` (backup, `git pull`, `build migracao`,
       migração e só então `up -d --build`, com conferência pelo endereço
       público; o roteiro e o porquê estão em "Subir uma versão nova", em
       docs/guias/o-notebook-servidor.md; o `up --build` não reconstrói a
       imagem da migração)
9. [x] Observabilidade, cabeçalhos de segurança, rate limit, varredura de
       dependências. **Feitos:** os cabeçalhos de segurança (CSP estrito,
       HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy)
       em `api/app/cabecalhos.py`, a documentação interativa fechada fora
       do desenvolvimento, e o rate limit do login provado atrás do túnel.
       **Também:** o aviso quando o backup falha e o vigia do
       site (`scripts/vigiar-site.sh`, healthchecks.io). A varredura de
       dependências (`.github/workflows/dependencias.yml`: pip-audit e npm
       audit, no PR que muda dependência e toda segunda-feira; reprova só
       pelo que vai para produção). O aviso de disco
       (`scripts/vigiar-disco.sh`, de hora em hora, healthchecks.io).
       Memória e CPU ficam para quando houver sintoma
10. [x] Backup com restauração testada — **pré-requisito** para os dados
        reais irem para o notebook, e não o último passo (ADR 0009).
        `scripts/backup.sh` restaura cada backup num banco temporário
        (também na esteira); `scripts/backup-para-fora.sh` o criptografa
        com `age`, chave pública no servidor e privada só com o dono, e o
        envia ao Drive pessoal, todo dia, por um timer do systemd. A
        restauração foi provada a partir do Drive. O `age` recusa arquivo
        adulterado, cortado ou aberto com a chave errada (testado). O aviso de
        falha (healthchecks.io, ao fim do script) está no ar; a limpeza do Drive
        (30 dias, definitiva, só depois do envio conferido) está no código.

**Fase 5 — O produto** *(requisitos em docs/requisitos-do-piloto.md)*
11. [x] A navegação entre as telas (React Router, ADR 0008)
12. [x] O cadastro de pessoas (tabela `pessoa`, a tela ainda diz "Irmãs")
13. [x] Designações: registrar a semana e a página da irmã
14. [x] A carga inicial, a partir do export do Notion
15. [x] As regras de rodízio, com os testes de volta
16. [x] Montar a semana (Preencher e Outra sugestão, dentro de Registrar semana)
18. [x] Ausências: de tal a tal dia, na página da irmã; a sugestão não
        escolhe quem está ausente, e a escolha manual avisa e aceita
19. [x] Substituição: ao editar uma semana, marcar quem só cobriu; a fila
        ignora a participação dela, e o par conta como feito
20. [x] Cadastro de partes e irmãos: cada parte diz se é de irmãs (em
        dupla), de irmãos (sozinho) ou dos dois; a aba Irmãos ao lado de
        Irmãs; tirar um grupo de uma parte guarda as marcas; para irmão,
        Discurso e Explicando andam juntos, numa fila só
21. [x] Parte de irmão em Registrar semana: um campo só quando a parte é
        de irmão, e o dono escolhe, parte por parte, se "Explicando" é de
        irmãs ou de irmão; a Leitura da Bíblia sempre primeiro
22. [x] Rodízio dos irmãos: duas filas (Leitura; Discurso com Explicando),
        por quem fez há mais tempo, **independentes** (quem fez Leitura em
        outubro não vai para o fim da fila do Discurso; só não faz outra
        parte em outubro); nenhum irmão repete no **mês do calendário**
        (28/10 e 4/11 são meses diferentes), e o Discurso tem prioridade
        sobre a Leitura. Decisão do dono em 01/10/2026: a regra do mês vale
        **também para as irmãs**, e não trava -- a sugestão a respeita, e a
        escolha manual que a quebra (uma substituição, por exemplo) leva um
        aviso de que a pessoa já fez parte no mês

Ajuste de 02/10/2026, fora do roteiro numerado: **Contar as partes da
semana**, um bloco em Registrar semana em que o dono diz quais partes a
semana tem e quantas de cada, e o Mii monta os cartões (só acrescenta,
usando antes os em branco). Spec em `docs/design-system.md`.

O item 17, Mensagens, foi adiado pelo dono em 30/09/2026 (uma integração
com o WhatsApp é cara, e por ora não é preciso) e saiu do radar. O plano
original era copiar uma mensagem de um modelo salvo e enviar pelo próprio
celular; se voltar, a saída gratuita é o link `wa.me`.

**Fase 6 — Território** *(sem rodada desde o ADR 0010, de 06/10/2026;
requisitos em docs/requisitos-do-territorio.md)*
23. [x] Território: só o campo de casa em casa.
    - Cadastro: territórios (número e cor em `#rrggbb`), marca de dirigente no
      cadastro do irmão, dias de campo (os sete ligam e desligam) com
      dirigentes fixos, fotos (uma por território e uma geral, no Postgres)
    - **Saídas do campo, como cadastro** (dentro de cada dia, na aba Dias de campo): dia da semana, posição
      nele (domingo 1, domingo 2), nome e a lista de territórios que a saída
      **não pode** ou **só pode** usar. Saídas no mesmo dia e posição são
      variantes (as casas do domingo): o dono escolhe uma por semana. Nenhuma
      regra de território mora no código
    - **A fila**: não há rodada. Cada saída leva o território feito há mais
      tempo entre os que aceita; a fila começa zerada. Preencher distribui na
      ordem da semana, sem repetir; o dono escolhe o que quiser e o Mii só avisa
      (`com_outro`, `fora_do_grupo`, `fora_da_ordem`)
    - Campanha: não pausa nada e não tem regra de fila (os ainda não feitos
      desde o início já vêm primeiro, por serem os mais antigos)
    - A mensagem de segunda tem uma linha por saída; na saída com casas, o
      parêntese leva o nome da casa
    - **Fim de semana com vários territórios** (08/10/2026, ADR 0011): uma saída
      pode levar mais de um território (cada um com o seu "Terminou"; o cartão
      pergunta "quantos" nos dias sem dirigente fixo), e o dono marca "Sem saída
      nesta semana" (por data, gravado) para a saída que não acontece: o Preencher e
      a mensagem a pulam. A mensagem junta os números: `- Sábado (@Dirigente) - 21 e 23`
    - **Semana da visita** (08/10/2026, ADR 0012): uma chave no topo da semana do
      campo. Ligada, o dono põe à mão quantos territórios quiser em cada dia, sem
      a fila, e o dirigente de tudo é o superintendente (o irmão com a marca
      "Superintendente de circuito" no cadastro; um só, e marcar outro tira a do
      atual; o "Pegou em" é o dia da semana da visita). Ao
      ligar, o que estava em mãos é terminado ou pausado (`atribuicao.pausada`, com
      o mesmo "pegou"); ao desligar, cada território da visita foi feito ou volta
      para a fila (`interrompida`)
    - **A semana no território** (08/10/2026, ADR 0013): a tela do campo tem semana
      ("Semana do dia 05/10/2026", a segunda, com setas), e a data de cada lugar é a segunda
      mais o dia dele; o mesmo vale para "Sem saída" e para a Mensagem de segunda. O
      campo "Pegou em" saiu do cartão; o "Terminou" escolhe o dia da semana e manda o
      `atribuicao_id` (qual atribuição fecha; hoje dentro de Fechar a semana, ADR 0016)
    - **Relatório** (aba ao lado de Fila): um cartão por território ativo,
      Mês ou 6 meses, com quem fez, quando pegou e quando entregou;
      pelo próprio relatório se corrige ou se apaga um registro (Editar, Apagar). O
      "pegou" é o dia em que o dirigente sai ao campo, ligado ao feito por
      `territorio_feito.atribuicao_id`
    - **Calendário e escala do campo** (09/10/2026, ADR 0014): uma aba ao lado de Fila e
      Relatório onde o dono diz, **por data**, quem dirige cada saída, a casa do domingo e
      se a saída acontece (`escala_do_campo`, por data e posição; o "sem saída" segue em
      `lugar_sem_saida`). A mensagem de segunda e o "Terminou" leem a escala: sem ela, os
      dirigentes fixos (a terça traz os dois); com dois fixos e nenhuma escala, o
      "Terminou" pergunta quem dirigiu. Saem da Fila o seletor de casa e o botão "Sem
      saída", e da mensagem os seletores "Quem dirige"
    - **A visita vem dos Eventos** (09/10/2026, ADR 0015): o evento tem a marca
      `visita` (caixa em Eventos). Na semana dele a visita **liga sozinha** e pausa o que
      estava em mãos (a primeira leitura de `GET /api/campo` a liga; encerrada, não liga
      de novo). **Não há chave** de ligar nem de desligar (o dono não quer): ela acaba em
      Fechar a semana. O Calendário e a mensagem de segunda usam o superintendente nessas
      semanas, mesmo antes de ligar. **Desde o ADR 0023 (12/10/2026), a visita vale só de
      quarta a domingo**: liga na primeira leitura a partir da quarta, pausa e dá ao
      superintendente só as saídas desses dias, e a terça segue normal (fila, dirigentes
      e "Continua")
    - **Fechar a semana** (09/10/2026, ADR 0016): um passo no fim da semana do campo, em que
      o dono diz de cada território em mãos se **continua** (o padrão), **terminou** (e em
      que dia) ou **volta para a fila** (`POST /api/campo/atribuicoes/{id}/liberar`, sem
      contar como feito). Substitui o "Terminou" por cartão e o encerrar da visita (que
      acaba com a semana). Marca a semana (`semana_fechada`), vai para a seguinte e propõe
      sozinho; um aviso lembra a semana anterior em aberto. **A semana seguinte só se
      mostra com a atual fechada** (a de visita passa livre; as que já passaram andam
      livres). "Volta para a fila" não é feito: sem registro, fila intacta. Antes da visita,
      o fechamento só propõe a terça e o "Continua" de quarta a domingo fica pausado até
      depois dela; de quarta a domingo, a semana marcada como visita é à mão desde o evento
      e só mostra o que começou nela (o que continuava é pausado no fechamento anterior e
      volta depois da visita)
    - **Nota do território em mãos** (07/10/2026): "Até onde foi feito", na atribuição
      (`atribuicao.nota`, `nota_em`, `nota_por`), e por isso atravessa as semanas enquanto o
      território continua e recomeça vazia quando ele é dado de novo. **Desde a enquete
      (item 27) só quem altera o campo mexe nas quadras**, pelo lápis do cartão da semana
      (`PUT /api/campo/atribuicoes/{id}/nota`). **A observação (o texto) é uma só e o
      dirigente também a escreve** em Meu campo (ADR 0026, 13/10/2026,
      `PUT /api/meu-campo/atribuicoes/{id}/nota`, só o texto): vale o último que gravou
    - **Fotos da semana** (07/10/2026): abaixo da Mensagem de segunda, um link de baixar
      por território da mensagem que tem foto (o mapa geral não entra). O servidor dá o
      nome (`GET /api/territorios/{id}/foto?baixar=1` → `attachment;
      filename="territorio-21.jpg"`), e onde o navegador compartilha arquivos (o
      celular) um botão manda a mensagem e as fotos juntas (Web Share API). A CSP não mudou

**Fase 7 — Os dirigentes no Mii** *(decidida em 07/10/2026; três PRs em
sequência)*
24. [x] A conta é de uma pessoa (ADR 0017): convite na página da pessoa,
        nome do cadastro, ligar as contas antigas em Usuários
25. [x] Meu campo (ADR 0018): o papel `dirigente` (só vê as próprias
        saídas, desta semana e da seguinte), a trava de leitura invertida e a
        regra de quem dirige em Python; quem tem outro papel e dirige também
        ganha "Meu campo"
26. [x] Aviso na véspera (ADR 0019): PWA instalável (manifesto, ícones e
        `front/public/sw.js`, sem cache), Web Push às 20h da véspera para todo
        dirigente com conta, seja qual for o papel. `python -m app.avisos
        vespera`, chamado por `scripts/avisar-vespera.sh` num timer do
        systemd; cifra com `http-ece` e assinatura com `py-vapid`, o POST à mão
        (sem `pywebpush`); o endereço da inscrição só de serviços de push
        conhecidos (contra SSRF). Passo a passo no servidor em "O aviso da
        véspera", em docs/guias/o-notebook-servidor.md

27. [x] A enquete do campo e as quadras (ADR 0020, 09/10/2026): o território tem
        quadras (`territorio.quadras`, 1 = A, 2 = A e B…), e "Até onde foi feito" mostra
        `Quadra A em parte · Quadras B e C pendentes`. Na hora cadastrada em cada dia de campo
        (`dia_do_campo.hora_da_enquete`, padrão 12h), o dirigente do dia recebe um Web
        Push (`python -m app.avisos enquete`, `scripts/avisar-enquete.sh`, timer de hora em
        hora) e responde em Meu campo: terminou, continua (quadras feitas, em parte ou
        pendentes) ou não houve campo. A resposta (`relato_do_campo`, UNIQUE por atribuição
        e data) **não se edita**; as quadras só avançam (`campo.avancar`); quem errou avisa o
        administrador, que corrige em "Até onde foi feito". O Fechar a semana abre com a
        resposta escolhida e quem decide é o administrador. A foto do território também
        aparece em Meu campo

Ajuste de 09/10/2026, depois da enquete (ADR 0021): **a semana fechada não se
altera** (toda escrita com data recusa `semana_fechada`; só o Relatório e a nota
seguem livres, e não há "reabrir"); **o fixo que vai ao relatório** é escolhido em
Dias de campo (`dirigente_do_dia.vai_ao_relatorio`) e o Fechar a semana deixa de
perguntar quem dirigiu; **a casa que é a única saída do dia** é uma marca na saída
(`saida_de_campo.unica_do_dia`) que derruba as outras posições na leitura, sem
gravar `lugar_sem_saida`; e a lista de territórios diz "Quadra: A" também com uma
quadra só.

Ajuste de 13/10/2026 (ADR 0025, que substitui a 0024): **Corrigir o fechamento**. Na semana
já fechada, quem altera o campo tem o mesmo formulário do Fechar a semana para o que daquela
semana ainda está em mãos ou pausado: Continua (com o lápis das quadras), Terminou (dia e quem
dirigiu, `POST /api/campo/atribuicoes/{id}/terminar`) ou Volta para a fila (`.../devolver`).
As duas rotas valem na semana fechada e no pausado, e fechar tira a pausa. A semana continua
fechada e não há "reabrir"; o Relatório voltou a ser só o registro (Editar e Apagar do feito).
Todas as quadras feitas é "terminou", nos dois sentidos: a enquete grava "continua" com todas
feitas como "terminou" (na tela e no servidor), o "terminou" marca todas as quadras feitas, e o Fechar a semana e a correção já o propõem como Terminou. As setas da semana andam também com a visita
ligada (15/10/2026), para corrigir as semanas de antes dela: a visita só vale na semana dela, e
nas outras a tela é a de uma semana comum (fechar uma semana antiga não encerra a visita).

Ajuste de 14/10/2026: **Ancião**, uma marca no cadastro do irmão (`pessoa.anciao`, só
irmão por CHECK), como a de dirigente e a de superintendente: o irmão se salva só com ela,
sem parte nenhuma, e a marca não leva a fila nem a escala. Diferente do superintendente,
**pode haver vários**, então não há índice único nem passa a marca de um para outro.

**No radar** *(pedidos do dono, sem fase definida)*

- **Esqueci minha senha, sem o administrador.** O caminho pelo administrador já
  existe (ADR 0022); o que falta é o self-service, que exige mandar e-mail, e
  isso pede um serviço de envio que caiba em plano gratuito. Reaproveitaria a
  tabela `redefinicao_senha`; a resposta da tela não pode revelar se o e-mail
  existe — a mesma defesa contra enumeração que o login já tem.
- **Dependabot.** Sugerido, não pedido: abriria PRs sozinho quando uma
  dependência tiver versão nova ou corrigida.
- **`source-map-js`.** O `npm audit` o aponta como alta, mas só no grupo de
  desenvolvimento (dependência indireta do Vite, via PostCSS); não vai para
  produção e por isso não reprova a esteira. Não corrigido.
