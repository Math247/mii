#!/usr/bin/env bash
#
# Manda a enquete do dia a quem dirige o campo hoje (ADR 0020).
#
#     COMPOSE_FILE=docker-compose.producao.yml scripts/avisar-enquete.sh
#
# Roda de hora em hora, por um timer do systemd (`mii-enquete.timer`). O
# trabalho é do comando `python -m app.avisos enquete`, dentro do container do
# Mii: ele olha a hora cadastrada em cada dia de campo (Dias de campo), calcula
# quem dirigiu hoje, com a mesma regra do Meu campo, e pergunta, por
# notificação, como foi o campo. Quem já respondeu, ou já foi avisado, não é
# avisado de novo: rodar a cada hora não repete.
#
# Avisa o healthchecks.io como os vigias: `<url>` quando deu certo, e
# `<url>/fail` com a saída do comando quando algum aviso não chegou ou o
# comando falhou. A URL fica fora do repositório, em `mii-dados/enquete.ping-url`,
# ou na variável `MII_URL_DE_PING_DA_ENQUETE`. Sem ela o script recusa rodar.

set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd -P)"
dados="$(dirname "$raiz")/mii-dados"
arquivo_do_ping="${MII_ARQUIVO_DO_PING_DA_ENQUETE:-$dados/enquete.ping-url}"

url_de_ping="${MII_URL_DE_PING_DA_ENQUETE:-}"
if [ -z "$url_de_ping" ] && [ -r "$arquivo_do_ping" ]; then
  url_de_ping="$(head -n 1 "$arquivo_do_ping" | tr -d '[:space:]')"
fi
[ -n "$url_de_ping" ] || {
  echo "Sem URL da enquete: $arquivo_do_ping não existe e MII_URL_DE_PING_DA_ENQUETE está vazia." >&2
  exit 1
}

avisar() {
  curl -fsS -m 10 --retry 3 -o /dev/null --data-raw "$2" "$1" \
    || echo "Aviso: não consegui avisar o serviço de monitoramento." >&2
}

cd "$raiz"
# `exec` no container que já está no ar: o comando usa a mesma imagem, o mesmo
# .env (as chaves) e a mesma rede do Mii. `-T`: o timer não tem terminal.
if saida="$(docker compose exec -T app python -m app.avisos enquete "$@" 2>&1)"; then
  echo "$saida"
  avisar "$url_de_ping" "$saida"
else
  echo "$saida" >&2
  avisar "$url_de_ping/fail" "$saida"
  exit 1
fi
