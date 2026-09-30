#!/usr/bin/env bash
#
# Faz um backup do banco do Mii e confere, na hora, que ele restaura.
#
#     scripts/backup.sh
#
# O arquivo vai para uma pasta FORA do repositório -- por padrão,
# `../mii-dados/backups`, ao lado da pasta do projeto. Para escolher outra:
#
#     MII_PASTA_DE_BACKUP=/outro/lugar scripts/backup.sh
#
# O backup tem os nomes das irmãs, que são dados de terceiros. Por isso ele
# nunca é gravado dentro do repositório (estaria a um `git add` de ser
# publicado), e o arquivo e a pasta só podem ser lidos pelo seu usuário.
#
# Tudo roda dentro do container do banco, como o resto do projeto: o
# `pg_dump` é o da mesma imagem do PostgreSQL, na mesma versão do servidor.
# Um `pg_dump` de outra versão, instalado na máquina, pode recusar o
# servidor ou gerar um arquivo que a versão do servidor não lê.

set -euo pipefail

# O caminho físico (-P), como o da pasta abaixo: comparar um caminho
# lógico com um físico deixaria passar uma pasta dentro do repositório
# aberto por um link simbólico.
raiz="$(cd "$(dirname "$0")/.." && pwd -P)"
cd "$raiz"

pasta="${MII_PASTA_DE_BACKUP:-$(dirname "$raiz")/mii-dados/backups}"
# O caminho completo, calculado SEM criar a pasta: a verificação abaixo
# precisa vir antes de qualquer coisa ser criada dentro do repositório.
pasta="$(realpath -m "$pasta")"

case "$pasta/" in
  "$raiz"/*)
    echo "Recusado: a pasta de backup ($pasta) fica dentro do repositório." >&2
    echo "O backup tem dados pessoais e não pode morar onde o Git enxerga." >&2
    exit 1
    ;;
esac

# O que for criado daqui para a frente, só o dono do usuário lê.
umask 077
if [ -d "$pasta" ]; then
  # Uma pasta que já existia não tem as permissões mudadas sem aviso:
  # apontar para o próprio home o fecharia inteiro.
  if [ "$(stat -c '%a' "$pasta")" != "700" ]; then
    echo "Aviso: $pasta não é só sua (permissão $(stat -c '%a' "$pasta")). O arquivo será 600 mesmo assim." >&2
  fi
else
  mkdir -p "$pasta"
  chmod 700 "$pasta"
fi

destino="$pasta/mii_$(date +%Y-%m-%d_%H%M%S).dump"
parcial="$destino.parcial"

# Se algo falhar no meio, o arquivo pela metade some: um backup parcial com
# cara de backup bom é pior que nenhum, porque ninguém desconfia dele.
trap 'rm -f "$parcial"' EXIT

echo "Gravando o backup..."
# Formato "custom": comprimido, e o pg_restore consegue listar e restaurar
# o que quiser dele. As variáveis vêm do próprio container do banco.
#
# As LINHAS de `sessao` e `tentativa_login` ficam de fora; as tabelas vão.
# Não há o que recuperar nelas -- basta entrar de novo, e a janela do
# limite de tentativas é de minutos --, e levá-las seria guardar à toa IPs
# e e-mails digitados. Pior: restaurar sessões antigas traria de volta uma
# sessão que o dono revogou depois do backup.
docker compose exec -T db sh -c \
  'pg_dump --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --format=custom \
     --exclude-table-data=sessao --exclude-table-data=tentativa_login' \
  > "$parcial"

# Um backup só vale se restaura. A conferência restaura o arquivo num
# banco temporário e compara, tabela por tabela, com o banco de verdade --
# ainda com o nome de parcial: só o que passou ganha o nome de backup.
"$raiz/scripts/conferir-backup.sh" "$parcial" --comparar-com-o-banco

mv "$parcial" "$destino"

echo "Backup gravado e conferido: $destino ($(du -h "$destino" | cut -f1))"
