# Mii

Sistema para montar a escala de duplas da reuniao Vida e Ministerio.

Em reconstrucao. O projeto esta sendo refeito por partes, comecando pela
autenticacao, com FastAPI em container e pratica de DevOps desde o inicio.

> **Estudando o projeto?** O raciocinio por tras de cada decisao esta no
> [caderno de estudo](docs/README.md), um capitulo por parte. Este README
> ensina a *rodar*; o caderno explica o *porque*.

## O que voce precisa ter instalado

Apenas o **Docker Desktop**. Nao e preciso instalar Python, nem
PostgreSQL, nem biblioteca nenhuma no Windows: tudo roda em containers.

## Primeira vez

```bash
cp .env.example .env    # depois abra o .env e defina uma senha propria
docker compose up --build
```

O `.env` guarda as senhas e **nunca** vai para o Git.

## Dia a dia

```bash
docker compose up -d        # sobe em segundo plano
docker compose logs -f api  # acompanha os logs
docker compose ps           # mostra o que esta rodando e se esta saudavel
docker compose down         # para tudo, PRESERVANDO os dados do banco
docker compose down -v      # para tudo e APAGA o banco (recomeca do zero)
```

### Backup

```bash
scripts/backup.sh                       # grava um backup e confere que ele restaura
scripts/conferir-backup.sh ARQUIVO.dump # restaura um backup antigo num banco temporário
```

O backup vai para `../mii-dados/backups`, **fora do repositório**, porque tem
os nomes das irmãs; o script se recusa a gravar dentro dele. Para outra
pasta: `MII_PASTA_DE_BACKUP=/outro/lugar scripts/backup.sh`. Faça um depois
de registrar cada semana, e **sempre antes de um `docker compose down -v`**,
que apaga o banco.

Endereços:

- **http://localhost:5173** — a aplicação, que é por onde se usa
- http://localhost:8000/saude — a API está viva?
- http://localhost:8000/saude/pronto — a API alcança o banco?
- http://localhost:8000/docs — documentação interativa da API

O código em `api/app/` e em `front/src/` está montado como volume, então
salvar um arquivo tem efeito na hora — a API reinicia sozinha e o
navegador troca o que mudou sem recarregar a página. Só é preciso
`--build` ao mexer num `Dockerfile`, no `requirements.txt` ou no
`package.json`.

> **Use o endereço do front, não o da API.** É o Vite, na porta 5173,
> que faz o proxy de `/api` para o backend — e é isso que faz o navegador
> enxergar **uma origem só**. Abrir a API direto pela 8000 quebraria a
> premissa: o cookie de sessão é `SameSite=Strict` e não seria anexado
> numa requisição entre origens diferentes. Veja o
> [ADR 0002](docs/adr/0002-front-react-mesma-origem.md).

### Abrir um terminal no banco

```bash
docker compose exec db psql -U mii -d mii
```

Ou conecte um cliente grafico (DBeaver, pgAdmin) em `localhost:5432`,
com os dados do `.env`.

### Quando a senha do banco nao pega

O Postgres so cria banco e usuario na **primeira** vez que sobe com o
volume vazio. Trocar `POSTGRES_PASSWORD` no `.env` depois disso nao muda
nada. Para valer a senha nova:

```bash
docker compose down -v && docker compose up -d
```

## Qualidade e testes

```bash
docker compose run --rm api pytest                  # testes
docker compose run --rm api pytest -m "not banco"   # só os que dispensam o banco
docker compose run --rm api ruff check .            # lint
docker compose run --rm api ruff format .           # formata o código
docker compose run --rm api mypy                    # verificação de tipos
```

E os do front:

```bash
docker compose run --rm front npm run teste       # testes
docker compose run --rm front npm run verificar   # lint e formatação
docker compose run --rm front npx tsc --noEmit    # tipos
docker compose run --rm front npm run formatar    # corrige o que der
```

São exatamente os comandos que a esteira roda no GitHub Actions a cada
push — o ambiente é descrito uma vez só, no Docker, e o CI apenas o
invoca. Veja o [ADR 0004](docs/adr/0004-ci-roda-o-mesmo-compose.md).

## Banco de dados: migrações e o primeiro usuário

O esquema do banco é versionado com Alembic. As migrações rodam como um
**job**, não como serviço: elas aplicam o que falta e o container morre.

```bash
docker compose run --rm migracao                  # aplica o que estiver pendente
docker compose run --rm migracao alembic current  # em que ponto o banco está
docker compose run --rm migracao alembic history  # a corrente de migrações
docker compose run --rm migracao alembic downgrade -1   # volta uma
```

Para criar uma migração nova:

```bash
docker compose run --rm migracao alembic revision -m "descrição curta"
```

Ela nasce vazia, em `api/migracoes/versions/`, e o SQL é escrito à mão —
não há ORM neste projeto, e o Alembic entra apenas como controle de
versão do esquema.

### O primeiro usuário

A migração cria **apenas o esquema**, nunca uma conta. Usuário nasce de um
comando rodado à mão:

```bash
docker compose run --rm api python -m app.criar_usuario
```

Ele pergunta e-mail, nome, papel e senha — a senha não aparece na tela e
não é aceita por variável de ambiente.

Isso existe para evitar uma armadilha específica: criar a conta dentro da
migração colocaria o hash da senha no histórico do Git **para sempre**, e
hash roubado é hash que o atacante quebra offline, sem pressa e sem
ninguém vendo. Vale a mesma regra do `.env`: segredo commitado é segredo
vazado, e apagar depois não resolve.

Gere uma senha longa e aleatória no seu gerenciador de senhas. Um sistema
usado uma dúzia de vezes por ano não deve depender de memória.

## Entrar no sistema

```bash
curl -i -X POST http://localhost:8000/api/login \
  -H "Content-Type: application/json" \
  -d '{"email":"voce@exemplo.com","senha":"sua frase-senha"}'
```

Responde **204** quando as credenciais conferem, **401** quando não, e
**429** quando há tentativas demais do mesmo endereço.

Três detalhes que parecem defeito e são proposital:

**A resposta de falha é sempre a mesma** — e-mail inexistente, senha
errada e conta desativada devolvem o mesmo status e o mesmo corpo. Se
diferissem, bastaria varrer uma lista de e-mails para descobrir quais têm
conta.

**O tempo de resposta também é o mesmo**, mesmo quando o e-mail não
existe. A verificação roda contra um hash descartável nesse caso, porque
a mensagem genérica não protege nada se o cronômetro entrega a resposta.

**O `X-Forwarded-For` é ignorado** enquanto `MII_PROXIES_CONFIAVEIS`
estiver vazio. Aceitar esse cabeçalho de qualquer origem anularia o limite
de tentativas, já que o atacante inventaria um endereço novo a cada
requisição.

### Depois de entrar

O login devolve dois cookies. O de sessão é `httpOnly` — o JavaScript da
página não consegue lê-lo, o que impede que um script injetado **copie** a
sessão para fora. O de CSRF é legível de propósito: o front precisa
copiá-lo para o cabeçalho `X-CSRF-Token` em toda requisição que mude
estado.

```bash
# quem está logado
curl -s -b "__Host-sessao=<token>" http://localhost:8000/api/eu

# sair
curl -s -X POST --data-raw '' http://localhost:8000/api/logout \
  -b "__Host-sessao=<token>;__Host-csrf=<token-csrf>" \
  -H "X-CSRF-Token: <token-csrf>"
```

> **Dois cuidados ao testar com `curl`**, e os dois são o `curl` sendo
> mais literal que o navegador.
>
> O `--data-raw ''` no logout não é enfeite: o middleware de tamanho
> exige `Content-Length`, e um `POST` sem corpo nenhum leva **411**. O
> navegador e o `httpx` mandam `Content-Length: 0` sozinhos; o `curl`
> não manda nada.
>
> E os cookies são `Secure`, então clientes que seguem a norma **não os
> enviam por HTTP** — daí o `-b` passando o valor à mão nos exemplos
> acima. O navegador abre exceção para `localhost`; o `curl` não. Os
> testes contornam isso usando `https://testserver` como URL base, e a
> saída certa é essa: ajustar o cliente, nunca desligar o `Secure`.

A sessão dura 12 horas e morre sozinha. O logout **revoga no servidor**,
não apenas apaga o cookie: quem já copiou o valor continuaria com ele.

E ela cai antes da hora em três situações: a conta é desativada, a senha é
trocada (o que derruba tudo que foi aberto antes da troca), ou alguém faz
logout.

## Estrutura

    docker-compose.yml        como os containers sobem juntos
    .env.example              modelo das variáveis (o .env real fica de fora)
    .github/workflows/        esteira de CI

    api/Dockerfile            receita das imagens (base, dev, migração, produção)
    api/requirements.txt      dependências de produção, com versão fixada
    api/requirements-dev.txt  ferramentas de teste e qualidade
    api/requirements-migracao.txt   o Alembic, isolado por peso
    api/pyproject.toml        configuração do ruff, do mypy e do pytest
    api/alembic.ini           configuração das migrações

    api/app/config.py         configuração lida do ambiente
    api/app/banco.py          conexão com o PostgreSQL
    api/app/seguranca.py      hash de senha e a política que a cerca
    api/app/usuarios.py       leitura e escrita da tabela de usuários
    api/app/tentativas.py     limite de tentativas de login
    api/app/rede.py           o endereço real de quem chamou
    api/app/sessoes.py        sessão, token e os cookies
    api/app/csrf.py           proteção contra CSRF por duplo envio
    api/app/dependencias.py   as exigências que uma rota declara
    api/app/rotas_login.py    login, logout e "quem sou eu"
    api/app/criar_usuario.py  comando para criar conta, rodado à mão
    api/app/main.py           a aplicação FastAPI
    api/migracoes/            migrações do esquema
    api/tests/                testes do backend

    front/Dockerfile          três estágios: base, dev e build
    front/package.json        dependências do front, com versão fixada
    front/vite.config.ts      o proxy que mantém a origem única
    front/biome.json          lint e formatação numa ferramenta só
    front/src/api/            conversa com a API
    front/src/componentes/    a tela de login
    front/src/estilos/        tokens gerados do design system

    docs/                     caderno de estudo, um capítulo por parte
    docs/adr/                 registros de decisão de arquitetura
    docs/design-system.md     a especificação visual
    docs/requisitos-do-piloto.md   o que a Fase 5 entrega
    prototipo/                páginas de apoio, em HTML e CSS puros

## Roteiro

**Fase 1 — Ambiente** *(concluída)*

1. [x] [Um container que responde](docs/01-um-container-que-responde.md)
2. [x] [PostgreSQL em container, conversando com a API](docs/02-o-banco-em-container.md)

**Fase 2 — Fundação de engenharia** *(concluída)*

3. [x] [pytest em container, ruff, mypy, CI no GitHub Actions, ADRs](docs/03-a-fundacao-de-engenharia.md)

**Fase 3 — Login** *(concluída)*

4. [x] [A tabela de usuários e as migrações](docs/04-a-tabela-de-usuarios-e-as-migracoes.md)
5. [x] [O endpoint de login: resposta genérica, enumeração e limite de tentativas](docs/05-o-endpoint-de-login.md)
6. [x] [A sessão, o cookie `httpOnly`, `SameSite` e CSRF](docs/06-a-sessao-o-cookie-e-o-csrf.md)
7. [x] [A tela de login em React](docs/07-a-tela-de-login-em-react.md)

**Fase 4 — Produção** *(um notebook em casa, exposto pelo Cloudflare Tunnel — [ADR 0009](docs/adr/0009-hospedagem-no-notebook-com-cloudflare-tunnel.md), que substitui o [0007](docs/adr/0007-hospedagem-render-e-neon.md); o preparo está em [docs/guias/o-notebook-servidor.md](docs/guias/o-notebook-servidor.md))*

8. [ ] Hospedagem, deploy e ambientes no notebook
9. [ ] Observabilidade, cabeçalhos de segurança, rate limit, varredura de dependências
10. [ ] Backup com restauração testada — pré-requisito para os dados reais irem para o notebook. **A parte local está feita** ([scripts/backup.sh](scripts/backup.sh), [capítulo](docs/10-o-backup.md)); falta a cópia fora de casa.

**Fase 5 — O produto** *(requisitos levantados em [docs/requisitos-do-piloto.md](docs/requisitos-do-piloto.md))*

11. [x] [A navegação entre as telas](docs/11-a-navegacao-em-react.md)
12. [x] [O cadastro de pessoas](docs/12-o-cadastro-de-pessoas.md)
13. [x] [Designações: registrar a semana e a página da irmã](docs/13-as-designacoes.md)
14. [x] [A carga inicial, a partir do export do Notion](docs/14-a-carga-do-notion.md)
15. [x] [As regras de rodízio, com os testes de volta](docs/15-as-regras-do-rodizio.md)
16. [x] [Montar a semana](docs/16-montar-a-semana.md)
18. [x] [Ausências](docs/18-as-ausencias.md)
19. [x] [Substituição ao editar uma semana](docs/19-a-substituicao.md)
20. [x] [Cadastro de partes e irmãos](docs/20-o-cadastro-de-partes-e-os-irmaos.md)

O item 17, Mensagens, foi adiado: uma integração com o WhatsApp é cara e, por ora, desnecessária.
