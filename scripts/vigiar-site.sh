#!/usr/bin/env bash
#
# Confere de tempos em tempos que o Mii responde pelo endereço público e
# avisa o healthchecks.io.
#
#     scripts/vigiar-site.sh
#
# Faz o mesmo caminho que o usuário: DNS, Cloudflare, túnel, API e banco. Pede
# `/saude/pronto` pelo endereço de verdade e exige o JSON `"status":"ok"` --
# só o código 200 não basta, porque o front devolve 200 para qualquer caminho
# que não conhece, e uma API morta com o front de pé passaria batida.
#
# Dois jeitos de o alerta chegar, e os dois importam:
#
#   - falhou a conferência: avisa `<url>/fail` na hora;
#   - o servidor caiu, ficou sem internet ou o timer parou: nada é avisado, e
#     o healthchecks alerta pela FALTA do sinal. Um script que morreu não
#     consegue contar que morreu.
#
# A URL do aviso é um segredo (quem a tem simula um site saudável) e fica fora
# do repositório, ao lado da outra: `mii-dados/site.ping-url`, ou a variável
# `MII_URL_DE_PING_DO_SITE`. Sem ela o script recusa rodar: um vigia mudo é
# pior do que nenhum, porque dá a sensação de que alguém olha.
#
# Duas tentativas, com pausa, antes de dar o site como fora: um soluço de
# rede de segundos não vale um e-mail de madrugada.

set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd -P)"
endereco="${MII_ENDERECO_DO_SITE:-https://miiracle.com.br/saude/pronto}"
arquivo_do_ping="${MII_ARQUIVO_DO_PING_DO_SITE:-$(dirname "$raiz")/mii-dados/site.ping-url}"

url_de_ping="${MII_URL_DE_PING_DO_SITE:-}"
if [ -z "$url_de_ping" ] && [ -r "$arquivo_do_ping" ]; then
  url_de_ping="$(head -n 1 "$arquivo_do_ping" | tr -d '[:space:]')"
fi
[ -n "$url_de_ping" ] || {
  echo "Sem URL de aviso: $arquivo_do_ping não existe e MII_URL_DE_PING_DO_SITE está vazia." >&2
  exit 1
}

avisar() {
  curl -fsS -m 10 --retry 3 -o /dev/null "$1" \
    || echo "Aviso: não consegui avisar o serviço de monitoramento." >&2
}

conferir() {
  local corpo
  corpo="$(curl -fsS -m 15 "$endereco")" || return 1
  [[ "$corpo" == *'"status":"ok"'* ]]
}

for tentativa in 1 2; do
  if conferir; then
    avisar "$url_de_ping"
    echo "Site no ar: $endereco"
    exit 0
  fi
  [ "$tentativa" -lt 2 ] && sleep 15
done

echo "Site FORA: $endereco não respondeu o esperado." >&2
avisar "$url_de_ping/fail"
exit 1
