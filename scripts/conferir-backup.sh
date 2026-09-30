#!/usr/bin/env bash
#
# Restaura um backup num banco TEMPORÁRIO e confere que ele voltou inteiro.
#
#     scripts/conferir-backup.sh ARQUIVO.dump
#     scripts/conferir-backup.sh ARQUIVO.dump --comparar-com-o-banco
#
# É a "restauração testada" da Fase 4. O banco de verdade não é tocado: o
# arquivo é restaurado num banco com outro nome, que é apagado no fim, dê
# certo ou não.
#
# Sem a opção, mostra quantas linhas cada tabela tem no backup e a versão
# das migrações. Com `--comparar-com-o-banco`, compara as contagens com as
# do banco de verdade -- o que só faz sentido logo depois de fazer o
# backup, e é o que o `backup.sh` usa.
#
# A saída tem só nomes de tabela e números. Nenhum dado aparece.

set -euo pipefail

arquivo="${1:?Informe o arquivo do backup.}"
comparar="${2:-}"
[ -f "$arquivo" ] || { echo "Arquivo não encontrado: $arquivo" >&2; exit 1; }
# O caminho completo antes de trocar de pasta: um caminho relativo passaria
# no teste acima e, depois do `cd`, abriria outro arquivo, ou nenhum.
arquivo="$(realpath "$arquivo")"

cd "$(dirname "$0")/.."

# As tabelas que o backup leva vazias, de propósito (veja o backup.sh).
# Na comparação com o banco, elas ficam de fora.
SEM_LINHAS='sessao|tentativa_login'

# Um nome que nenhum banco de verdade tem, e que não se repete entre duas
# conferências ao mesmo tempo.
temporario="mii_conferencia_$(date +%s)_$$"

no_banco() {
  # Roda um comando no container do banco, com o nome do banco temporário
  # na variável ALVO. Passar por variável, e não montando a string, é o que
  # evita problemas de aspas.
  docker compose exec -T -e ALVO="$temporario" db sh -c "$1"
}

# Só se apaga o que esta conferência criou: se o `createdb` falhasse
# porque o nome já existia, apagar "o temporário" apagaria o banco de
# outro. A mesma regra dos testes: só limpar o que você criou.
criado=0
apagar_o_temporario() {
  [ "$criado" = 1 ] || return 0
  no_banco 'dropdb --username="$POSTGRES_USER" --if-exists "$ALVO"' >/dev/null 2>&1 || true
}
trap apagar_o_temporario EXIT

# Uma conferência interrompida à força (um kill, o container caindo) deixa o
# temporário para trás, com dados pessoais dentro. As sobras são apagadas
# aqui, e só as que têm exatamente o formato do nome, nenhum outro banco.
docker compose exec -T db sh -c '
  psql --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" -At -c \
    "SELECT datname FROM pg_database WHERE datname ~ '"'"'^mii_conferencia_[0-9]+_[0-9]+$'"'"'" |
  while read -r sobra; do
    echo "Apagando o temporário de uma conferência interrompida: $sobra" >&2
    dropdb --username="$POSTGRES_USER" --if-exists "$sobra"
  done'


# As contagens de cada tabela, uma por linha: "tabela|linhas".
contagens() {
  local banco="$1"
  docker compose exec -T -e BANCO="$banco" db sh -c \
    'psql --username="$POSTGRES_USER" --dbname="$BANCO" -v ON_ERROR_STOP=1 -At' <<'SQL'
SELECT format('SELECT %L || ''|'' || count(*) FROM %I.%I', table_name, table_schema, table_name)
  FROM information_schema.tables
 WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
 ORDER BY table_name
\gexec
SQL
}

echo "Restaurando num banco temporário..."
no_banco 'createdb --username="$POSTGRES_USER" "$ALVO"'
criado=1
# --no-owner: o banco temporário é do usuário que restaura, e o backup não
# precisa dizer quem é o dono de cada objeto. --exit-on-error: um erro no
# meio para tudo, em vez de restaurar pela metade e dizer que deu certo.
no_banco 'pg_restore --username="$POSTGRES_USER" --dbname="$ALVO" --no-owner --exit-on-error' \
  < "$arquivo"

no_backup="$(contagens "$temporario")"
versao="$(no_banco 'psql --username="$POSTGRES_USER" --dbname="$ALVO" -At -c "SELECT version_num FROM alembic_version"')"

echo "Tabelas no backup:"
printf '  %s\n' $no_backup
echo "Versão das migrações: $versao"

if [ "$comparar" = "--comparar-com-o-banco" ]; then
  no_banco_real="$(docker compose exec -T db sh -c 'echo "$POSTGRES_DB"' | tr -d '\r')"
  esperado="$(contagens "$no_banco_real" | grep -Ev "^($SEM_LINHAS)\|" || true)"
  obtido="$(echo "$no_backup" | grep -Ev "^($SEM_LINHAS)\|" || true)"
  if [ "$obtido" != "$esperado" ]; then
    echo "FALHOU: o backup não tem as mesmas linhas que o banco." >&2
    diff <(echo "$obtido") <(echo "$esperado") >&2 || true
    exit 1
  fi
  echo "Conferido: o backup restaura, e tem as mesmas linhas que o banco."
else
  echo "Conferido: o backup restaura."
fi
