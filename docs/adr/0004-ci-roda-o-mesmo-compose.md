# ADR 0004 — A esteira roda o mesmo `docker compose` do desenvolvimento

**Estado:** aceita · **Data:** 23/09/2026

## Contexto

A esteira de CI precisa instalar Python, instalar dependências, subir um
PostgreSQL e rodar lint, tipos e testes.

O arranjo mais comum em GitHub Actions faz isso com as ferramentas do
próprio runner: `actions/setup-python` para o interpretador, `pip
install` para as dependências, e o bloco `services:` para subir um banco.

Esse arranjo funciona, e tem um defeito que só aparece com o tempo: ele
descreve o ambiente **uma segunda vez**. A versão do Python passa a estar
no `Dockerfile` e no workflow; a versão do Postgres, no `docker-compose`
e no `services:`. As duas descrições começam idênticas e divergem devagar,
conforme uma é atualizada e a outra é esquecida. O resultado é o
inverso do problema clássico: passa na sua máquina e quebra no CI, ou
pior, passa no CI e quebra em produção.

## Decisão

A esteira roda os mesmos comandos que se roda localmente:

```
docker compose build api
docker compose run --rm api ruff check .
docker compose run --rm api mypy
docker compose run --rm api pytest
```

O ambiente é descrito **uma vez só**, nos arquivos do Docker. O workflow
apenas os invoca. O `.env` que o Compose exige é montado no início da
execução a partir do `.env.example` versionado, com uma senha sorteada
válida só para aquela execução.

A esteira também verifica que a imagem de produção não contém ferramenta
de teste, construindo o estágio `producao` e falhando se `pytest` estiver
importável dentro dele.

## Consequências

**Aceitas:**

- Cada execução reconstrói a imagem, o que é mais lento que instalar
  pacotes com cache do `pip`. Se o tempo incomodar, a solução é cache de
  camadas Docker — não abandonar o compose.
- O workflow fica dependente do Docker estar disponível no runner (está,
  nos runners do GitHub).

**Obtidas:**

- Uma descrição única de ambiente. Atualizar a versão do Python no
  `Dockerfile` atualiza a esteira junto, sem nada a lembrar.
- O que falha no CI falha igual na máquina de desenvolvimento, com o
  mesmo comando — o que torna a investigação trivial.
- A premissa do multi-stage build passa a ser verificada automaticamente,
  em vez de depender de disciplina.

## Alternativas descartadas

**`actions/setup-python` com `services:` para o banco.** É o padrão dos
tutoriais e é mais rápido. Descartada por duplicar a descrição do
ambiente, que é justamente a fonte de divergência entre CI e
desenvolvimento.

**Rodar os testes dentro de um container construído no workflow, sem
compose.** Resolveria a duplicação do Python, mas não a do banco, que
continuaria descrito em dois lugares.
