#!/usr/bin/env bash
#
# Faz o backup do Mii, criptografa e envia para fora de casa (o Drive).
#
#     COMPOSE_FILE=docker-compose.producao.yml scripts/backup-para-fora.sh
#
# O `COMPOSE_FILE` aponta o Compose de produção: o `backup.sh` e o
# `conferir-backup.sh` chamam `docker compose` sem `-f`, e sem isso falariam
# com o banco de desenvolvimento. O próprio Compose lê essa variável.
#
# Quatro etapas, nesta ordem, e a que falha para tudo:
#
#   1. `backup.sh`: gera o backup e o restaura num banco temporário, para
#      provar que ele serve;
#   2. `age`: criptografa com a chave PÚBLICA do dono. O servidor só tem a
#      pública, que fecha o cadeado e não o abre; a privada mora longe daqui,
#      e por isso quem invadir o servidor não lê os backups que já saíram;
#   3. `rclone`: envia o arquivo cifrado;
#   4. `rclone check`: confere no Drive que o arquivo chegou igual. Enviar
#      sem conferir é a esperança que o capítulo 10 manda não confundir com
#      backup.
#
# O arquivo cifrado é autenticado: se alguém o trocar no Drive, o `age`
# recusa abri-lo antes de o `pg_restore` ver qualquer byte.
#
# Depois de tudo certo, os arquivos locais com mais de 7 dias são apagados.
# O Drive não é limpo por aqui, de propósito: apagar lá é uma decisão que
# merece ser tomada olhando o que existe.

set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd -P)"
cd "$raiz"

pasta="${MII_PASTA_DE_BACKUP:-$(dirname "$raiz")/mii-dados/backups}"
chave="${MII_CHAVE_PUBLICA_AGE:-$(dirname "$raiz")/mii-dados/backup.age.pub}"
remoto="${MII_REMOTO_DE_BACKUP:-mii-drive:mii-backups}"

for ferramenta in age rclone; do
  command -v "$ferramenta" > /dev/null \
    || { echo "Falta o programa '$ferramenta'." >&2; exit 1; }
done

# Só a chave PÚBLICA é aceita. Se por engano apontarem para a privada, o
# backup sairia cifrado, mas a chave que abre estaria no servidor.
[ -r "$chave" ] || { echo "Chave pública não encontrada: $chave" >&2; exit 1; }
if grep -q 'AGE-SECRET-KEY' "$chave"; then
  echo "Recusado: $chave contém uma chave PRIVADA." >&2
  echo "Aqui só vai a pública (a linha que começa com 'age1')." >&2
  exit 1
fi
grep -q '^age1' "$chave" \
  || { echo "$chave não parece uma chave pública do age." >&2; exit 1; }

# 1. O backup, já conferido.
"$raiz/scripts/backup.sh"

# O mais recente: o `backup.sh` acabou de gravá-lo, e sairia com erro se
# não tivesse conseguido.
arquivo="$(find "$pasta" -maxdepth 1 -name 'mii_*.dump' -printf '%T@ %p\n' \
  | sort -n | tail -1 | cut -d' ' -f2-)"
[ -f "$arquivo" ] || { echo "Não achei o backup em $pasta." >&2; exit 1; }

# 2. Criptografar. Com o nome parcial, para um arquivo cifrado pela metade
# nunca ter cara de backup.
umask 077
cifrado="$arquivo.age"
trap 'rm -f "$cifrado.parcial"' EXIT
echo "Criptografando..."
age --recipients-file "$chave" --output "$cifrado.parcial" "$arquivo"
mv "$cifrado.parcial" "$cifrado"

# 3. Enviar.
nome="$(basename "$cifrado")"
echo "Enviando para $remoto..."
rclone copyto "$cifrado" "$remoto/$nome"

# 4. Conferir lá. O Drive guarda o MD5, e o `check` compara o do arquivo
# local com o dele; `--one-way` olha só o que existe aqui.
rclone check "$pasta" "$remoto" --one-way --include "$nome"

echo "Enviado e conferido: $remoto/$nome"

# Só chega aqui se tudo deu certo (o `set -e` para antes).
find "$pasta" -maxdepth 1 -name 'mii_*' -mtime +7 -delete
