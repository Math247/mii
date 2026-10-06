#!/usr/bin/env bash
#
# Avisa quando o disco do servidor está enchendo.
#
#     scripts/vigiar-disco.sh
#
# O que enche o disco do Mii, devagar e sem barulho: as imagens e camadas do
# Docker, o banco, os logs e os backups locais. Um disco cheio derruba o
# PostgreSQL (que para de escrever) e, com ele, o Mii inteiro; e o pior é que
# só se descobre quando já aconteceu. O aviso existe para chegar com folga.
#
# Confere cada caminho de `MII_CAMINHOS_DO_DISCO` (por padrão, a raiz, a pasta
# do Docker e a pasta de dados do Mii) e olha o PIOR uso entre eles: se mais
# de um mora no mesmo disco, o resultado é o mesmo, e se moram em discos
# diferentes, o mais cheio é o que importa. O limite é `MII_LIMITE_DO_DISCO`,
# em porcentagem (80 por padrão).
#
# Avisa o healthchecks.io como o vigia do site: `<url>` quando está dentro do
# limite, `<url>/fail` com a mensagem quando passou, e o SILÊNCIO alerta pela
# falta do sinal. A URL é um segredo e fica fora do repositório, em
# `mii-dados/disco.ping-url`, ou na variável `MII_URL_DE_PING_DO_DISCO`. Sem
# ela o script recusa rodar: um vigia mudo é pior do que nenhum.

set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd -P)"
dados="$(dirname "$raiz")/mii-dados"
limite="${MII_LIMITE_DO_DISCO:-80}"
caminhos="${MII_CAMINHOS_DO_DISCO:-/ /var/lib/docker $dados}"
arquivo_do_ping="${MII_ARQUIVO_DO_PING_DO_DISCO:-$dados/disco.ping-url}"

[[ "$limite" =~ ^[1-9][0-9]?$|^100$ ]] \
  || { echo "MII_LIMITE_DO_DISCO deve ser de 1 a 100: $limite" >&2; exit 1; }

url_de_ping="${MII_URL_DE_PING_DO_DISCO:-}"
if [ -z "$url_de_ping" ] && [ -r "$arquivo_do_ping" ]; then
  url_de_ping="$(head -n 1 "$arquivo_do_ping" | tr -d '[:space:]')"
fi
[ -n "$url_de_ping" ] || {
  echo "Sem URL de aviso: $arquivo_do_ping não existe e MII_URL_DE_PING_DO_DISCO está vazia." >&2
  exit 1
}

# Manda o texto como corpo do aviso: o healthchecks o guarda no registro do
# check, e quem abre o e-mail já vê qual disco encheu.
avisar() {
  curl -fsS -m 10 --retry 3 -o /dev/null --data-raw "$2" "$1" \
    || echo "Aviso: não consegui avisar o serviço de monitoramento." >&2
}

pior=0
relatorio=""
for caminho in $caminhos; do
  # Um caminho que não existe aqui (a pasta do Docker, num servidor sem
  # Docker, por exemplo) é pulado, e não um erro: o que se vigia é o que há.
  [ -e "$caminho" ] || continue
  uso="$(df --output=pcent "$caminho" 2>/dev/null | tail -n 1 | tr -dc '0-9')"
  [ -n "$uso" ] || continue
  relatorio+="$caminho: ${uso}%  "
  [ "$uso" -gt "$pior" ] && pior="$uso"
done

[ -n "$relatorio" ] || { echo "Nenhum caminho de disco pôde ser conferido." >&2; exit 1; }

if [ "$pior" -ge "$limite" ]; then
  echo "Disco CHEIO (limite ${limite}%): $relatorio" >&2
  avisar "$url_de_ping/fail" "Disco acima de ${limite}%: $relatorio"
  exit 1
fi

avisar "$url_de_ping" "Disco ok (limite ${limite}%): $relatorio"
echo "Disco ok (limite ${limite}%): $relatorio"
