# ---------------------------------------------------------------------
# Receita das imagens do front.
#
# Mesma ideia do Dockerfile da API: estagios separados, para que o que e
# necessario em desenvolvimento nao viaje junto com o resultado.
#
# A diferenca e o que sai no fim. A API entrega um processo que fica no
# ar; o front entrega **arquivos estaticos** -- HTML, CSS e JavaScript ja
# compilados. Depois do build, o Node nao e mais necessario para nada.
# ---------------------------------------------------------------------

# =====================================================================
# Estagio 1: base -- dependencias instaladas
# =====================================================================
FROM node:24-alpine AS base

WORKDIR /app

# `npm ci` em vez de `npm install`, e a diferenca importa:
#
# - o `install` pode ATUALIZAR o package-lock.json se achar que deve,
#   entao dois builds da mesma versao do codigo podem instalar coisas
#   diferentes;
# - o `ci` exige que o lock exista, instala exatamente o que esta nele e
#   falha se o package.json discordar.
#
# E a mesma ideia das versoes fixadas no requirements.txt da API: build
# reproduzivel nao e detalhe, e o `ci` existe justamente para isso.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# A copia acontece como root, entao os arquivos ficam com dono root. O
# usuario `node` precisa poder escrever em /app -- o Vite gera um arquivo
# temporario ao lado do vite.config.ts para transpila-lo antes de ler.
#
# Sem isto o servidor nem sobe: `EACCES: permission denied`. E a mesma
# linha que o Dockerfile da API ja tinha, e que faltou aqui.
RUN chown -R node:node /app

# =====================================================================
# Estagio 2: dev -- o servidor de desenvolvimento do Vite
# =====================================================================
# O Vite serve os arquivos e troca o que mudou no navegador sem recarregar
# a pagina. E tambem quem faz o proxy de /api para a API, o que mantem a
# origem unica em desenvolvimento -- veja o ADR 0002.
FROM base AS dev

# A imagem oficial do Node ja traz um usuario comum chamado `node`.
# Mesmo motivo do usuario `mii` na API: processo invadido nao deve
# comecar com poder maximo.
USER node

EXPOSE 5173

CMD ["npm", "run", "dev"]

# =====================================================================
# Estagio 3: build -- os arquivos estaticos prontos
# =====================================================================
# Roda a verificacao de tipos e compila para /app/dist. E o ultimo
# estagio de proposito: um `docker build` sem alvo produz o resultado
# inofensivo, nao o ambiente de desenvolvimento.
FROM base AS build

USER node

RUN npm run build
