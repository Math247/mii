# Mii

Sistema para montar a escala de duplas da reuniao Vida e Ministerio.

Em reconstrucao. O projeto esta sendo refeito por partes, comecando pela
autenticacao, com FastAPI em container e pratica de DevOps desde o inicio.

## O que voce precisa ter instalado

Apenas o **Docker Desktop**. Nao e preciso instalar Python, nem banco de
dados, nem biblioteca nenhuma no Windows: tudo roda dentro de containers.

## Como rodar

```bash
docker compose up --build   # sobe a API (o --build so e necessario na
                            # primeira vez ou quando mudar o Dockerfile
                            # ou o requirements.txt)
```

Depois acesse:

- http://localhost:8000/saude — verificacao de que a API esta de pe
- http://localhost:8000/docs  — documentacao interativa gerada pelo FastAPI

Para parar, `Ctrl+C` ou, em outro terminal:

```bash
docker compose down         # para e remove os containers
docker compose logs -f api  # acompanha os logs em tempo real
docker compose ps           # mostra o que esta rodando
```

O codigo em `api/app/` esta montado como volume, entao editar um arquivo
reinicia a API sozinha. Nao e preciso refazer o build a cada alteracao.

## Estrutura

    docker-compose.yml     como os containers sobem juntos
    api/Dockerfile         receita da imagem da API
    api/requirements.txt   dependencias com versao fixada
    api/app/main.py        a aplicacao FastAPI

## Roteiro

1. [x] Um container que responde
2. [ ] Postgres em container, conversando com a API
3. [ ] Tabela de usuarios e migracoes versionadas
4. [ ] Senha: hash, salt e algoritmo lento de proposito
5. [ ] Sessao: cookie, httpOnly, SameSite e CSRF
6. [ ] Tela de login em HTML e CSS
7. [ ] Esteira de CI/CD e publicacao
