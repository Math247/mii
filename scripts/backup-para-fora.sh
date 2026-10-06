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
# Depois de tudo certo, os arquivos locais com mais de 7 dias são apagados, e
# os do Drive com mais de `MII_DIAS_NO_DRIVE` dias (30, se não for dito outra
# coisa). A limpeza do Drive só roda DEPOIS do envio de hoje ser conferido:
# o `set -e` para antes se algo falhou, então nunca se apaga o passado sem ter
# o presente garantido. Só mexe em `mii_*.dump.age`; qualquer outra coisa na
# pasta é deixada em paz. O apagamento é definitivo (sem lixeira): a lixeira
# do Drive continua contando no espaço, e o objetivo aqui é justamente liberá-lo.
#
# AVISO. Se existir o arquivo `backup.ping-url` (ao lado da chave pública) ou
# a variável `MII_URL_DE_PING`, o script avisa o healthchecks.io ao terminar:
# `<url>/0` quando deu certo e `<url>/<código>` quando falhou. O serviço manda
# e-mail nos dois casos ruins: a falha avisada e o SILÊNCIO (se o servidor
# estiver desligado ou o timer parado, o aviso nunca chega, e é a falta dele
# que alerta). A URL é um segredo -- quem a tem pode simular um backup
# saudável --, por isso vive fora do repositório. Falha no aviso nunca
# derruba o backup.

set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd -P)"
cd "$raiz"

pasta="${MII_PASTA_DE_BACKUP:-$(dirname "$raiz")/mii-dados/backups}"
chave="${MII_CHAVE_PUBLICA_AGE:-$(dirname "$raiz")/mii-dados/backup.age.pub}"
remoto="${MII_REMOTO_DE_BACKUP:-mii-drive:mii-backups}"
dias_no_drive="${MII_DIAS_NO_DRIVE:-30}"
# Um valor que não é número positivo viraria "apague tudo" ou erro obscuro.
[[ "$dias_no_drive" =~ ^[1-9][0-9]*$ ]] \
  || { echo "MII_DIAS_NO_DRIVE deve ser um número de dias: $dias_no_drive" >&2; exit 1; }
arquivo_do_ping="${MII_ARQUIVO_DO_PING:-$(dirname "$raiz")/mii-dados/backup.ping-url}"

url_de_ping="${MII_URL_DE_PING:-}"
if [ -z "$url_de_ping" ] && [ -r "$arquivo_do_ping" ]; then
  url_de_ping="$(head -n 1 "$arquivo_do_ping" | tr -d '[:space:]')"
fi

cifrado=""
# Roda em QUALQUER saída, com sucesso ou não. O `$?` tem de ser lido primeiro:
# qualquer comando depois dele o sobrescreve.
ao_sair() {
  local codigo=$?
  [ -n "$cifrado" ] && rm -f "$cifrado.parcial"
  if [ -n "$url_de_ping" ]; then
    curl -fsS -m 10 --retry 3 -o /dev/null "$url_de_ping/$codigo" \
      || echo "Aviso: não consegui avisar o serviço de monitoramento." >&2
  fi
  return "$codigo"
}
trap ao_sair EXIT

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

# Limpeza do Drive: só os backups cifrados mais velhos que o prazo.
rclone delete "$remoto" --min-age "${dias_no_drive}d" --include 'mii_*.dump.age' \
  --drive-use-trash=false
echo "Drive limpo: nada com mais de $dias_no_drive dias."
