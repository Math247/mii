# ---------------------------------------------------------------------
# Receita da imagem da API do Mii.
#
# Cada instrucao abaixo vira uma "camada". O Docker guarda cada camada em
# cache e so refaz da linha alterada para baixo. Por isso a ordem importa:
# dependencias vem antes do codigo, porque o codigo muda toda hora e as
# dependencias quase nunca.
# ---------------------------------------------------------------------

# Imagem base. "slim" e uma versao enxuta do Debian com Python instalado:
# menos programas dentro, imagem menor, menos falhas de seguranca herdadas.
FROM python:3.13-slim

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
# atacante ja comeca com poder maximo la dentro. Esta linha tira esse poder.
RUN useradd --create-home --uid 1000 mii && chown -R mii:mii /app
USER mii

# Documenta que o processo escuta na porta 8000. Nao publica nada sozinho:
# quem publica e o docker-compose.
EXPOSE 8000

# Comando que sobe quando o container inicia.
# 0.0.0.0 e essencial: escutar so em 127.0.0.1 funcionaria dentro do
# container, mas ninguem de fora conseguiria falar com ele.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
