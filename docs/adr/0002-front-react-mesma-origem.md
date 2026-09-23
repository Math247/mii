# ADR 0002 — Front em React servido na mesma origem da API

**Estado:** aceita · **Data:** 22/09/2026

## Contexto

O front precisava de uma stack. Duas direções foram consideradas: páginas
geradas pelo próprio FastAPI com templates, ou uma aplicação React
separada, com build próprio.

React tem valor de mercado e era a preferência declarada do dono. Mas a
decisão tem uma consequência de segurança que não é evidente: **ela
determina onde a sessão do usuário pode morar**.

Quando front e API estão em origens diferentes, cookies ficam
desconfortáveis de usar e a gravidade empurra o projeto para guardar um
token em `localStorage` — que qualquer script injetado na página
consegue ler. É a origem de boa parte dos vazamentos de sessão em SPAs.

## Decisão

O front é **React com build próprio**, em container separado — mas
servido na **mesma origem** da API:

- em desenvolvimento, o Vite roda em container próprio e faz proxy de
  `/api` para o container da API;
- em produção, o build estático é servido no mesmo domínio da API, com
  `/api` roteado para o backend.

O navegador enxerga uma origem só nos dois casos. A sessão vive em cookie
`httpOnly`, inacessível ao JavaScript.

**Esta premissa não pode ser quebrada por acidente.** Separar as origens
exige resolver a sessão antes, não depois.

## Consequências

**Aceitas:**

- Um proxy reverso passa a fazer parte da arquitetura, em
  desenvolvimento e em produção. É uma peça a mais para configurar e
  entender.
- O build de Node entra na esteira de CI e no deploy.
- Dois containers em desenvolvimento em vez de um.

**Obtidas:**

- A sessão fica em cookie `httpOnly`, o que neutraliza roubo de sessão
  por XSS — o script injetado simplesmente não alcança o cookie.
- Não há CORS para configurar, porque não há requisição entre origens.
- Um único domínio e um único deploy em produção, o que também ajuda a
  caber no plano gratuito.
- React permanece disponível como aprendizado e como linha de currículo.

## Alternativas descartadas

**Páginas geradas pelo FastAPI com Jinja2.** Seria o caminho mais simples
e chegaria à mesma segurança de sessão. Descartada por decisão do dono:
React tem mais valor de mercado, e aprender a stack faz parte do objetivo
do projeto.

**React em domínio separado, com token JWT em `localStorage`.** É o
arranjo mais comum em tutoriais. Descartada porque expõe a sessão a
qualquer XSS, e porque o ganho — poder hospedar front e API em lugares
diferentes — não tem valor num projeto de um usuário.

**React em subdomínio separado com cookie compartilhado.** Funcionaria,
já que subdomínios do mesmo domínio registrável são considerados o mesmo
*site* para efeito de `SameSite`. Descartada por acrescentar configuração
de CORS e de domínio de cookie sem entregar vantagem sobre a origem
única.
