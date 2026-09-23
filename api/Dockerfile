# ---------------------------------------------------------------------
# Receita da imagem da API do Mii.
#
# Este Dockerfile e *multi-stage*: ele descreve varios estagios, e cada
# um pode servir de base para o seguinte. O motivo e simples de enunciar
# e importante na pratica:
#
#   a imagem que roda em producao NAO deve conter ferramenta de teste.
#
# pytest, ruff e mypy sao necessarios na sua maquina e na esteira de CI,
# e sao peso morto no servidor -- alem de aumentarem a superficie de
# ataque sem entregar nada ao usuario final.
#
# Com multi-stage, um arquivo so descreve as duas imagens, e elas
# compartilham tudo o que tem em comum.
#
# Cada instrucao vira uma "camada". O Docker guarda cada camada em cache
# e so refaz da linha alterada para baixo. Por isso a ordem importa:
# dependencias vem antes do codigo, porque o codigo muda toda hora e as
# dependencias quase nunca.
# ---------------------------------------------------------------------


# =====================================================================
# Estagio 1: base -- tudo que os dois lados precisam
# =====================================================================
# Imagem base. "slim" e uma versao enxuta do Debian com Python instalado:
# menos programas dentro, imagem menor, menos falhas de seguranca
# herdadas.
FROM python:3.13-slim AS base

# PYTHONDONTWRITEBYTECODE: nao gera arquivos .pyc, inuteis dentro de um
# container que e descartavel.
# PYTHONUNBUFFERED: faz o print e os logs sairem na hora, sem ficarem
# presos em buffer. Sem isso, log de container aparece atrasado.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Pasta padrao de trabalho dentro do container.
WORKDIR /app

# Copia so a lista de dependencias e instala.
# Enquanto o requirements.txt nao mudar, o Docker reaproveita o cache
# desta camada e pula a instalacao inteira no proximo build.
COPY requirements.txt .
RUN pip install --no-cache-dir --root-user-action=ignore -r requirements.txt

# Agora sim o codigo. Como esta depois do pip install, alterar o codigo
# nao obriga a reinstalar as bibliotecas.
COPY app ./app

# Cria um usuario comum e passa a rodar como ele.
# Por padrao um container roda como root; se a aplicacao for invadida, o
# atacante ja comeca com poder maximo la dentro. Esta linha tira esse
# poder.
RUN useradd --create-home --uid 1000 mii && chown -R mii:mii /app
USER mii

# Documenta que o processo escuta na porta 8000. Nao publica nada
# sozinho: quem publica e o docker-compose.
EXPOSE 8000

# Comando que sobe quando o container inicia.
# 0.0.0.0 e essencial: escutar so em 127.0.0.1 funcionaria dentro do
# container, mas ninguem de fora conseguiria falar com ele.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]


# =====================================================================
# Estagio 2: dev -- a base mais as ferramentas de teste e qualidade
# =====================================================================
# Usado na sua maquina e na esteira de CI. E aqui que vivem pytest, ruff
# e mypy.
FROM base AS dev

# Instalar pacote exige escrever em diretorio do sistema, entao voltamos
# a root apenas para isso -- e saimos logo em seguida.
USER root

COPY requirements-dev.txt .
RUN pip install --no-cache-dir --root-user-action=ignore -r requirements-dev.txt

# A configuracao das tres ferramentas mora num arquivo so.
COPY pyproject.toml .

# Os testes precisam estar DENTRO da imagem por causa do CI, onde nao ha
# volume montado da sua maquina. Em desenvolvimento o volume sobrepoe
# esta copia, o que da o efeito de editar teste e rodar na hora.
COPY tests ./tests

# Devolve a posse dos arquivos novos ao usuario comum e volta para ele.
RUN chown -R mii:mii /app
USER mii


# =====================================================================
# Estagio 3: migracao -- a base mais o Alembic
# =====================================================================
# Existe separado por peso. O Alembic depende do SQLAlchemy, que sozinho
# ocupa 23 MB; com Mako e greenlet sao uns 26 MB, cerca de 10% da imagem
# de producao -- para uma ferramenta que a aplicacao nunca usa enquanto
# esta no ar.
#
# Migracao e trabalho pontual: roda antes de a aplicacao subir, aplica o
# que falta e morre. Separando o estagio, esse peso fica confinado ao job
# de migracao e a imagem que atende as requisicoes segue enxuta.
#
# E um habito que vale levar adiante: **ferramenta de manutencao nao
# precisa viajar junto com o que esta em producao.**
FROM base AS migracao

USER root

COPY requirements-migracao.txt .
RUN pip install --no-cache-dir --root-user-action=ignore -r requirements-migracao.txt

COPY alembic.ini .
COPY migracoes ./migracoes

RUN chown -R mii:mii /app
USER mii

# Sem CMD proprio: o comando vem de quem invoca o job, normalmente
# `alembic upgrade head`.


# =====================================================================
# Estagio 4: producao -- a base, e nada alem dela
# =====================================================================
# Este estagio existe por um motivo de seguranca que nao e obvio: quando
# nenhum alvo e informado, o Docker constroi o ULTIMO estagio do arquivo.
# Se "dev" fosse o ultimo, um `docker build` distraido produziria a
# imagem de producao COM pytest, ruff e mypy dentro.
#
# Deixando producao por ultimo, o descuido leva ao resultado seguro.
# Quem quer a imagem de desenvolvimento precisa pedi-la de proposito,
# com --target dev (ou `target: dev` no docker-compose).
FROM base AS producao
