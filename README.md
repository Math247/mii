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

Enderecos:

- http://localhost:8000/saude        — a API esta viva?
- http://localhost:8000/saude/pronto — a API alcanca o banco?
- http://localhost:8000/docs         — documentacao interativa

O codigo em `api/app/` esta montado como volume, entao salvar um arquivo
reinicia a API sozinha. So e preciso `--build` quando mudar o
`Dockerfile` ou o `requirements.txt`.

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

São exatamente os comandos que a esteira roda no GitHub Actions a cada
push — o ambiente é descrito uma vez só, no Docker, e o CI apenas o
invoca. Veja o [ADR 0004](docs/adr/0004-ci-roda-o-mesmo-compose.md).

## Estrutura

    docker-compose.yml     como os containers sobem juntos
    .env.example           modelo das variaveis (o .env real fica de fora)
    api/Dockerfile         receita da imagem da API
    api/requirements.txt   dependencias com versao fixada
    api/app/config.py      configuracao lida do ambiente
    api/app/banco.py       conexao com o PostgreSQL
    api/app/main.py        a aplicacao FastAPI
    api/tests/             testes do backend
    api/pyproject.toml     configuração do ruff, do mypy e do pytest
    .github/workflows/     esteira de CI
    docs/                  caderno de estudo, um capítulo por parte
    docs/adr/              registros de decisão de arquitetura

## Roteiro

**Fase 1 — Ambiente** *(concluída)*

1. [x] [Um container que responde](docs/01-um-container-que-responde.md)
2. [x] [PostgreSQL em container, conversando com a API](docs/02-o-banco-em-container.md)

**Fase 2 — Fundação de engenharia** *(concluída)*

3. [x] [pytest em container, ruff, mypy, CI no GitHub Actions, ADRs](docs/03-a-fundacao-de-engenharia.md)

**Fase 3 — Login**

4. [ ] Tabela de usuários e migrações versionadas
5. [ ] Senha: hash, salt e algoritmo lento de propósito
6. [ ] Sessão: cookie `httpOnly`, `SameSite` e CSRF
7. [ ] A tela de login em React

**Fase 4 — Produção**

8. [ ] Hospedagem, banco gerenciado, deploy contínuo, ambientes
9. [ ] Observabilidade, cabeçalhos de segurança, rate limit, varredura de dependências
10. [ ] Backup com restauração testada

**Fase 5 — O produto**

11. [ ] Irmãs e designações
12. [ ] As regras de rodízio, com os testes de volta
13. [ ] Montar a semana
14. [ ] Mensagens
