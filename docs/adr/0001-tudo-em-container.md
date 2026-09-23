# ADR 0001 — Todo o ambiente roda em container

**Estado:** aceita · **Data:** 22/09/2026

## Contexto

O Python instalado na máquina de desenvolvimento é o 3.7.9, versão fora
de manutenção desde 2023 e incompatível com as versões atuais do FastAPI.
O projeto também precisa de PostgreSQL.

A saída convencional seria instalar Python 3.13 e PostgreSQL no Windows.
Isso deixaria o ambiente descrito em lugar nenhum: a versão de cada peça
e sua configuração existiriam apenas naquela máquina, e o servidor de
produção teria outro conjunto, sem que a diferença estivesse escrita.

Há ainda um objetivo declarado além do produto — o dono do projeto está
migrando para DevOps e usa este repositório para aprender.

## Decisão

Tudo roda em container, orquestrado por Docker Compose. **Nada é
instalado na máquina**: nem Python, nem PostgreSQL, nem bibliotecas.

O ambiente é descrito em arquivos versionados (`Dockerfile`,
`docker-compose.yml`, `requirements.txt` com versões fixadas) que
produzem o mesmo resultado na máquina de desenvolvimento, na esteira de
CI e em produção.

## Consequências

**Aceitas:**

- O projeto passa a exigir Docker instalado. Quem não tiver, não roda.
- Há uma camada a mais entre o código e a execução: comandos passam a ser
  `docker compose run --rm api pytest` em vez de `pytest`.
- O primeiro build é lento, e alterações em `requirements.txt` custam uma
  reinstalação.

**Obtidas:**

- A versão do Python deixa de ser assunto da máquina hospedeira.
- O ambiente é reproduzível: mesmo código-fonte, mesmo resultado, hoje ou
  daqui a um ano.
- Desenvolvimento e produção partem da mesma descrição, o que elimina uma
  classe inteira de defeitos que só aparecem depois do deploy.
- `docker compose down -v` devolve a máquina ao estado anterior sem
  deixar resíduo.

## Alternativas descartadas

**Instalar Python 3.13 e PostgreSQL no Windows.** Mais rápido de começar.
Descartada porque recria o problema de ambiente não descrito e porque
contraria o objetivo de aprender prática de DevOps.

**Ambiente virtual do Python (`venv`) sem container.** Resolve o
isolamento de bibliotecas, mas não o da versão do interpretador nem o do
banco, e não se parece com o que roda em produção.

**SQLite no lugar do PostgreSQL em desenvolvimento.** Dispensaria um
container. Descartada porque o banco de produção será PostgreSQL, e a
diferença entre os dois ambientes produziria bugs que só apareceriam
depois de publicar.
