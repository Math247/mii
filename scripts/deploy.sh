#!/usr/bin/env bash
#
# Sobe uma versão nova do Mii no servidor, na ordem certa.
#
#     scripts/deploy.sh [--sim]
#
# Roda NO servidor, na pasta do repositório. Do notebook de trabalho, sem
# guardar nada nele:
#
#     ssh mii-server '~/mii/scripts/deploy.sh --sim'
#
# A ordem, e o motivo de cada passo:
#
#   1. confere que o servidor está na `main` e sem alteração local: um deploy
#      não pode carregar, calado, uma edição feita à mão;
#   2. faz o backup, conferido, ANTES de mexer em qualquer coisa. Se ele
#      falhar, o deploy para: o backup é a única volta de uma migração;
#   3. `git pull --ff-only`: só avança, nunca mistura;
#   4. reconstrói a imagem da migração. O `up --build` NÃO a reconstrói, e sem
#      isto o `upgrade head` roda as migrações de antes do pull, não acha
#      nada novo e termina sem erro -- a tabela nova nunca nasce;
#   5. se há migração nova, mostra e pede confirmação (ou `--sim`);
#   6. aplica a migração e exige que o banco termine no `(head)`;
#   7. só então sobe a API e o front: a API nova consulta tabelas que a velha
#      não conhecia, então a migração vem antes;
#   8. espera o app ficar saudável e pede `/saude/pronto` pelo endereço
#      público, o caminho que o usuário faz.
#
# O `git pull` pode trocar este mesmo arquivo, e o bash lê um script aos
# poucos: continuar rodando a cópia antiga seria executar metade de uma
# versão e metade de outra. Por isso a primeira metade termina com um `exec`
# neste arquivo, já atualizado, e a segunda metade é a que roda a versão nova.
#
# Não desfaz migração. Com dados novos gravados, `alembic downgrade` apaga o
# que foi gravado no modelo novo; a volta é o backup do passo 2, e o script
# diz qual arquivo foi.

set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd -P)"
cd "$raiz"

# O Compose de produção: os scripts de backup e os comandos abaixo chamam
# `docker compose` sem `-f`, e sem isto falariam com o de desenvolvimento.
export COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.producao.yml}"
endereco="${MII_ENDERECO_DO_SITE:-https://miiracle.com.br/saude/pronto}"

sim=0
for argumento in "$@"; do
  case "$argumento" in
    --sim) sim=1 ;;
    *) echo "Uso: scripts/deploy.sh [--sim]" >&2; exit 2 ;;
  esac
done

falhar() { echo "DEPLOY INTERROMPIDO: $*" >&2; exit 1; }

# ---------------------------------------------------------------------
# Primeira metade: confere, faz o backup e traz o código.
# ---------------------------------------------------------------------
if [ -z "${MII_DEPLOY_SEGUNDA_METADE:-}" ]; then
  [ "$(git branch --show-current)" = "main" ] \
    || falhar "o servidor não está na main."
  [ -z "$(git status --porcelain --untracked-files=no)" ] \
    || falhar "há alteração local não commitada; veja 'git status'."

  echo "== 1/2: backup antes de mexer"
  saida_do_backup="$(mktemp)"
  trap 'rm -f "$saida_do_backup"' EXIT
  # `pipefail` faz a falha do backup valer, mesmo passando pelo `tee`.
  "$raiz/scripts/backup-para-fora.sh" 2>&1 | tee "$saida_do_backup" \
    || falhar "o backup falhou; nada foi alterado."
  backup="$(grep 'Enviado e conferido' "$saida_do_backup" | tail -n 1 || true)"
  [ -n "$backup" ] || falhar "o backup não confirmou o envio; nada foi alterado."

  echo "== o código novo"
  git pull --ff-only || falhar "o git pull não avança direto (ff-only)."
  git log --oneline -1

  export MII_DEPLOY_SEGUNDA_METADE=1 MII_DEPLOY_BACKUP="$backup"
  exec "$raiz/scripts/deploy.sh" "$@"
fi

# ---------------------------------------------------------------------
# Segunda metade: a versão NOVA deste script migra, sobe e confere.
# ---------------------------------------------------------------------
echo "== 2/2: migração e subida"

docker compose build migracao

# `-T`: sem terminal, para a saída não vir com caracteres de controle. O
# `(head)` só aparece quando o banco está na migração mais nova que a imagem
# conhece; sem ele, há migração por aplicar (ou o banco está sem versão).
atual="$(docker compose run --rm -T migracao alembic current 2>/dev/null | tail -n 1)"
if [[ "$atual" == *"(head)"* ]]; then
  echo "Sem migração nova: o banco já está em $atual"
else
  echo "Há migração por aplicar. O banco está em: ${atual:-nenhuma versão}"
  if [ "$sim" -eq 0 ]; then
    [ -t 0 ] || falhar "há migração por aplicar e não há terminal para perguntar; rode de novo com --sim (o backup de agora vale)."
    read -r -p "Aplicar a migração? [s/N] " resposta
    [ "$resposta" = "s" ] || falhar "migração recusada; o código novo já foi baixado, mas nada subiu."
  fi
  docker compose run --rm -T migracao
  atual="$(docker compose run --rm -T migracao alembic current 2>/dev/null | tail -n 1)"
  [[ "$atual" == *"(head)"* ]] \
    || falhar "o banco terminou em '$atual', e não no (head). Não subi a API."
fi

docker compose up -d --build

echo "== esperando o app ficar saudável"
saudavel=""
for _ in $(seq 1 45); do
  id="$(docker compose ps -q app 2>/dev/null || true)"
  if [ -n "$id" ] \
    && [ "$(docker inspect --format '{{.State.Health.Status}}' "$id" 2>/dev/null)" = "healthy" ]; then
    saudavel=1
    break
  fi
  sleep 2
done
[ -n "$saudavel" ] || falhar "o app não ficou saudável em 90 s; veja 'docker compose logs app'."

echo "== conferindo pelo endereço público"
publico=""
for _ in $(seq 1 10); do
  if corpo="$(curl -fsS -m 15 "$endereco" 2>/dev/null)" && [[ "$corpo" == *'"status":"ok"'* ]]; then
    publico=1
    break
  fi
  sleep 3
done
[ -n "$publico" ] || falhar "o app está de pé, mas $endereco não respondeu o esperado (túnel?)."

echo
echo "DEPLOY OK"
git log --oneline -1
echo "Banco em: $atual"
echo "Backup de antes: ${MII_DEPLOY_BACKUP#*: }"
echo "Recarregue o navegador com Ctrl+Shift+R, para pegar o front novo."
