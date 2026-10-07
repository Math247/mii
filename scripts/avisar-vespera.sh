#!/usr/bin/env bash
#
# Manda o aviso da véspera a quem dirige o campo amanhã (ADR 0019).
#
#     COMPOSE_FILE=docker-compose.producao.yml scripts/avisar-vespera.sh
#
# Roda às 20h, por um timer do systemd (`mii-aviso.timer`). O trabalho é do
# comando `python -m app.avisos vespera`, dentro do container do Mii: ele
# calcula quem dirige amanhã, com a mesma regra do Meu campo, e manda a
# notificação a cada aparelho inscrito. Rodar duas vezes não avisa duas vezes.
#
# Avisa o healthchecks.io como os vigias: `<url>` quando deu certo, e
# `<url>/fail` com a saída do comando quando algum aviso não chegou ou o
# comando falhou. A URL fica fora do repositório, em `mii-dados/aviso.ping-url`,
# ou na variável `MII_URL_DE_PING_DO_AVISO`. Sem ela o script recusa rodar.

set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd -P)"
dados="$(dirname "$raiz")/mii-dados"
arquivo_do_ping="${MII_ARQUIVO_DO_PING_DO_AVISO:-$dados/aviso.ping-url}"

url_de_ping="${MII_URL_DE_PING_DO_AVISO:-}"
if [ -z "$url_de_ping" ] && [ -r "$arquivo_do_ping" ]; then
  url_de_ping="$(head -n 1 "$arquivo_do_ping" | tr -d '[:space:]')"
fi
[ -n "$url_de_ping" ] || {
  echo "Sem URL de aviso: $arquivo_do_ping não existe e MII_URL_DE_PING_DO_AVISO está vazia." >&2
  exit 1
}

avisar() {
  curl -fsS -m 10 --retry 3 -o /dev/null --data-raw "$2" "$1" \
    || echo "Aviso: não consegui avisar o serviço de monitoramento." >&2
}

cd "$raiz"
# `exec` no container que já está no ar: o comando usa a mesma imagem, o mesmo
# .env (as chaves) e a mesma rede do Mii. `-T`: o timer não tem terminal.
if saida="$(docker compose exec -T app python -m app.avisos vespera "$@" 2>&1)"; then
  echo "$saida"
  avisar "$url_de_ping" "$saida"
else
  echo "$saida" >&2
  avisar "$url_de_ping/fail" "$saida"
  exit 1
fi
