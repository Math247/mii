# Parte 10 — O backup (a parte local)

> O que esta parte entrega: `scripts/backup.sh`, que faz o `pg_dump` dentro
> do container do banco, grava o arquivo **fora do repositório**, com
> permissão só do dono, e o **restaura na hora** num banco temporário antes
> de chamá-lo de backup; e `scripts/conferir-backup.sh`, que faz essa
> restauração de conferência com qualquer backup antigo. A esteira ganhou o
> passo "O backup restaura", que repete o ciclo a cada pull request, e o
> `.gitignore` ganhou `*.dump` como segunda barreira. **A cópia fora de casa
> ainda não existe**: o item 10 do roteiro continua aberto, e o fim do
> capítulo diz o que falta e por quê.
>
> Este capítulo foi escrito depois da Parte 16. O número é o do roteiro, que
> pôs o backup na Fase 4; a ordem dos acontecimentos pôs ele aqui, porque o
> uso real chegou antes da produção.

## O problema que existia

O dono decidiu começar a usar o Mii de verdade, no computador em que ele é
desenvolvido, antes de o notebook servidor do ADR 0009 estar pronto. A
pergunta que ele fez foi a mais natural possível: "se eu registrar as
semanas aqui, consigo levar os dados para o notebook depois?".

A resposta é sim, e o motivo está na Parte 4. O esquema do banco é
versionado pelo Alembic, e a própria versão mora numa tabela,
`alembic_version`. Um backup lógico leva essa tabela junto com as outras:
o banco que chegar ao notebook vai dizer em que migração parou, e o job de
migração de lá sabe continuar dali. Sem migrações versionadas, a pergunta
seria "o esquema daqui é igual ao de lá?", e ninguém saberia responder.

Mas a pergunta escondia outra, mais urgente. **Até esta parte, não havia
backup nenhum.** O banco inteiro — as pessoas, o que cada uma pode fazer, e,
a partir de agora, as semanas registradas à mão — morava num volume nomeado
do Docker, e só ali. O Capítulo 2 explicou que o volume sobrevive a
`docker compose down`, e avisou em negrito que `docker compose down -v`
apaga o banco. Um comando com duas letras a mais, digitado por hábito ao
recomeçar do zero, e meses de escala iriam embora. E há um agravante que
os capítulos 15 e 16 mostraram de perto: **os testes do backend rodam
nesse mesmo banco.** A regra do projeto é que cada teste só apaga o que ele
criou, e ela tem sido cumprida; mas "tem sido cumprida" é a descrição de uma
disciplina, não de uma garantia. Um teste errado, um `DELETE` com o `WHERE`
esquecido, e não haveria de onde voltar.

Enquanto o banco era de mentira, isso não importava: perder tudo custava um
`docker compose up`. No dia em que ele passa a guardar o histórico real, o
histórico real passa a ter um único ponto de falha. O ADR 0009 já tinha
tirado essa conclusão para o notebook — "o backup deixa de ser um item e
vira condição" —, e ela vale igual para o computador de casa.

Esta parte responde a duas perguntas, e a segunda é a que importa: **como
fazer uma cópia**, e **como saber que a cópia serve**.

## Os conceitos

### Copiar os arquivos ou pedir ao banco que se descreva

Há dois jeitos de copiar um PostgreSQL, e eles são coisas de natureza
diferente.

O primeiro é a **cópia física**: copiar a pasta onde o servidor guarda os
dados, byte a byte — no caso do Mii, o conteúdo do volume. O segundo é a
**cópia lógica**: pedir ao próprio servidor, pelo `pg_dump`, que escreva a
descrição do banco — as tabelas, os índices, as restrições e as linhas —
num arquivo que outro servidor consegue ler e reconstruir.

A analogia é a de uma receita. A cópia física é fotografar a cozinha no
meio do preparo: sai tudo, mas só serve para uma cozinha idêntica, e se a
foto for tirada com a panela no fogo, o que aparece é um estado de
transição. A cópia lógica é a receita escrita: serve em qualquer cozinha
que saiba ler a receita, e escrevê-la não exige desligar o fogão.

| | Cópia física (os arquivos do volume) | Cópia lógica (`pg_dump`) |
| --- | --- | --- |
| O que copia | os arquivos internos do servidor | a descrição do banco: esquema e linhas |
| Com o banco no ar | não, sem ferramenta própria: os arquivos mudam durante a cópia | sim: o `pg_dump` lê uma foto consistente, de uma transação só |
| Onde restaura | só num servidor da mesma versão principal | num servidor igual ou mais novo |
| Escolher o que vai | não: vai tudo | sim: tabela por tabela, e até só o esquema de uma |
| Tamanho | o do banco, com os índices e o espaço livre | só o necessário para reconstruir; os índices são refeitos |

Para o Mii, a lógica ganha em todas as linhas que importam. O banco é
pequeno, o destino — o notebook — vai rodar outro servidor, e, como a
decisão das sessões vai mostrar, poder escolher **o que não vai** é uma
necessidade, e não um luxo.

### O formato "custom": uma receita que dá para folhear

O `pg_dump` escreve em mais de um formato. O mais conhecido é o SQL puro:
um arquivo de texto com os `CREATE TABLE` e os dados, que se restaura
jogando dentro do `psql`. O Mii usa o formato **custom** (`--format=custom`).

| | SQL puro | Custom |
| --- | --- | --- |
| Como é o arquivo | texto, legível num editor | binário, comprimido |
| Como se restaura | `psql < arquivo.sql` | `pg_restore` |
| Ver o que tem dentro sem restaurar | lendo o arquivo inteiro | `pg_restore --list`, só o índice |
| Restaurar só uma parte | editando o texto à mão | escolhendo no `pg_restore` |
| Um erro no meio | o `psql` segue para o próximo comando, por padrão | `--exit-on-error` para tudo |

A linha do meio é a que este capítulo usa. O arquivo custom tem um
**índice** — a lista do que está dentro, objeto por objeto —, e o
`pg_restore --list` mostra esse índice sem tocar nas linhas. É o que permite
provar, no experimento 3, o que um backup leva e o que não leva, sem abrir
dado pessoal nenhum.

### Um backup que nunca foi restaurado é uma esperança

A frase está no comentário da esteira, e é a ideia central da parte. Um
backup não é um arquivo; é a **capacidade de voltar**. O arquivo pode estar
pela metade, porque o disco encheu. Pode ter sido gravado por um `pg_dump`
que falhou sem ninguém ver a mensagem. Pode ser de uma versão que o
servidor de destino não lê. Em todos esses casos, o arquivo existe, tem
tamanho, tem data — e não serve. E ninguém descobre, porque ninguém
restaura um backup até o dia em que precisa dele, que é o pior dia possível
para descobrir.

A analogia é o estepe. Todo carro tem um, e a maioria dos motoristas só
descobre que ele está murcho com o pneu furado, no acostamento. Calibrar o
estepe na revisão custa cinco minutos; descobrir na estrada custa a viagem.

Por isso a palavra que importa no item 10 do roteiro não é "backup", é
"**restauração testada**". E a decisão desta parte foi levar isso ao
extremo: o `backup.sh` **não sabe** fazer um backup sem restaurá-lo. Não há
opção para pular a conferência, e o arquivo só ganha o nome de backup
depois de ter voltado inteiro.

### Restaurar é executar código

Este é o conceito que a auditoria do `seguranca-appsec` trouxe, e ele muda
como se deve olhar para um arquivo de backup.

O arquivo parece dados: uma cópia do banco. Mas o que o `pg_restore` faz
com ele é **executar**: o formato custom é, por dentro, uma sequência de
comandos SQL, e o `pg_restore` os manda para o servidor, um por um. E quem
os manda é o usuário do banco, que na imagem oficial do PostgreSQL é
superusuário — o experimento 6 pergunta ao banco, e ele responde `t`.
Superusuário no PostgreSQL pode, por exemplo, rodar um `COPY ... TO
PROGRAM`, que executa um programa no sistema operacional do servidor.

Então **um backup adulterado é um programa malicioso rodado com o poder
máximo do banco.** Quem consegue trocar o arquivo, consegue executar o que
quiser no servidor, no dia em que alguém restaurar.

Hoje isso não é explorável, e vale dizer por quê: o arquivo nasce na
máquina do dono, fica na máquina do dono, e só o usuário dele o lê e o
escreve. Quem conseguisse trocá-lo já teria a máquina, e não precisaria do
backup para nada. O risco aparece **no passo que falta**: quando o arquivo
for para fora de casa e voltar de um lugar que o dono não controla. Aí a
pergunta deixa de ser "alguém leu o backup?" e passa a ser também "este é o
mesmo arquivo que eu mandei?".

### Criptografia do disco não protege a cópia que sai

O ADR 0009 decidiu criptografar o disco do notebook, e é tentador achar que
isso cobre o backup. Não cobre, e a razão é onde cada proteção vale:

| | Criptografia do disco | Criptografia do arquivo de backup |
| --- | --- | --- |
| Protege contra | o notebook roubado, desligado | a cópia lida ou trocada onde ela for guardada |
| Enquanto o computador está ligado | os arquivos estão abertos para quem está dentro | o arquivo continua cifrado |
| Quando o arquivo é copiado para fora | sai **decifrado**: a cópia não leva a proteção | sai cifrado |
| Percebe um arquivo adulterado | não | sim, se for **autenticada** |
| Onde está a chave | no próprio computador | onde se decidir — e precisa ser longe do arquivo |

O backup que sai de casa precisa de três coisas ao mesmo tempo:
**confidencialidade** (quem o guarda não o lê), **autenticação** (um arquivo
trocado é recusado antes do `pg_restore`, e não depois) e **a chave longe do
arquivo** (uma chave guardada ao lado do backup cifrado é um cadeado com a
chave pendurada). Isso é o passo fora de casa, e não está nesta parte.

## As decisões, uma a uma

### O `pg_dump` roda dentro do container do banco

A tentação era instalar o cliente do PostgreSQL na máquina e rodar o
`pg_dump` direto contra a porta 5432, que o Compose já expõe no
`127.0.0.1`. Seriam duas linhas a menos no script. O ADR 0001 recusa isso
por princípio — nada é instalado na máquina do usuário —, mas aqui há uma
razão técnica mais forte do que o princípio.

O `pg_dump` precisa **combinar com o servidor**. Um `pg_dump` mais velho que
o servidor se recusa a trabalhar com ele; um mais novo grava um arquivo que
o `pg_restore` de uma versão mais velha pode não ler. A versão que viria do
gerenciador de pacotes da máquina é a que ele tiver, e muda quando a
máquina atualiza — não quando o `docker-compose.yml` muda. Dentro do
container do banco, o `pg_dump` é o da mesma imagem, e portanto da mesma
versão, por construção. O experimento 4 mostra os dois números lado a lado.

E o script não precisa saber senha nem nome de banco:

```bash
docker compose exec -T db sh -c \
  'pg_dump --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --format=custom \
     --exclude-table-data=sessao --exclude-table-data=tentativa_login' \
  > "$parcial"
```

As aspas simples fazem o `$POSTGRES_USER` ser lido **dentro** do container,
onde a variável já existe. O `-T` desliga o terminal virtual, que
corromperia um arquivo binário passando pela saída padrão. E o redirecionamento
`>` acontece do lado de fora: o arquivo sai do container pelo cano, e é
gravado pela máquina, com as permissões que a máquina decidir.

### As linhas de `sessao` e `tentativa_login` ficam de fora; as tabelas vão

O backup leva todas as tabelas, mas **não leva as linhas** de duas delas.
Cada uma tem a sua razão.

A primeira é **minimização**. `tentativa_login` guarda os IPs e os e-mails
digitados em cada tentativa de entrar — inclusive os errados, que podem ser
o e-mail de outra pessoa digitado por engano. `sessao` guarda o IP de onde cada
sessão foi aberta. Nada disso tem valor de recuperação: a janela do limite
de tentativas é de minutos, e uma sessão perdida custa entrar de novo.
Levá-los para cada backup seria multiplicar cópias de dado pessoal sem
nenhum ganho — e cada cópia é um lugar a mais de onde ele pode vazar.

A segunda é mais sutil, e é de segurança. A Parte 6 fez as sessões viverem
no servidor justamente para poderem ser **revogadas**: sair apaga a linha,
e o cookie de quem a tinha para de valer. Agora imagine uma
sessão esquecida aberta num computador emprestado, que o dono encerra na
terça-feira, e um backup de segunda restaurado na quinta. Com as linhas de
`sessao` no backup, a sessão que ele revogou **voltaria a valer**. A
restauração desfaria, em silêncio, uma decisão de segurança.

Por que `--exclude-table-data`, e não `--exclude-table`? Porque tirar a
tabela inteira produziria um banco que mente sobre si mesmo. A
`alembic_version` do backup diria "estou na migração `763afaec32e9`", e o
banco restaurado não teria as tabelas que essa migração criou. A primeira
tentativa de login, depois da restauração, quebraria procurando
`tentativa_login`. Com as tabelas e sem as linhas, o banco restaurado é
exatamente o que a migração promete, com duas tabelas vazias — o estado de
um sistema em que ninguém entrou ainda.

### O backup mora fora do repositório, e a recusa vem antes de qualquer `mkdir`

O backup tem os nomes das irmãs. Um arquivo dentro da pasta do projeto
estaria a um `git add .` de ser publicado — e o `CLAUDE.md` lembra que
segredo commitado é segredo vazado, porque apagar depois não o tira do
histórico. Por isso o destino padrão é `../mii-dados/backups`, ao lado do
repositório, a mesma pasta onde o export do Notion da Parte 14 já morava.

Recusar uma pasta dentro do repositório parece uma comparação de texto, e
tem duas pegadinhas. A primeira é que "dentro" precisa ser comparado em
caminhos **físicos**:

```bash
raiz="$(cd "$(dirname "$0")/.." && pwd -P)"
...
pasta="$(realpath -m "$pasta")"
```

O `pwd -P` e o `realpath` resolvem os links simbólicos. Sem isso, um link
`~/meu-atalho` apontando para `~/mii/algum-lugar` passaria pela comparação
— o texto `~/meu-atalho` não começa com `~/mii` —, e o backup cairia dentro
do repositório por um caminho que o texto não revela. O `-m` do `realpath`
calcula o caminho completo **sem exigir que a pasta exista**, e esse é o
ponto da segunda pegadinha: a verificação tem de vir antes de qualquer coisa
ser criada. A primeira versão do script fazia o `mkdir -p` e só depois
comparava — e quem descobriu foi o teste de falha, contado nas armadilhas.

A comparação em si usa um truque de uma linha:

```bash
case "$pasta/" in
  "$raiz"/*)
```

As duas barras têm um trabalho cada. A do padrão, depois de `"$raiz"`,
impede o falso positivo: sem ela, `/home/cliente/mii-dados` "começaria
com" `/home/cliente/mii` e seria recusada — o destino padrão seria
recusado. A que se acrescenta a `$pasta` impede o falso negativo: sem ela,
a própria raiz do repositório, `/home/cliente/mii`, não casaria com
`/home/cliente/mii/*`, e apontar o backup para a raiz passaria. Com as
duas, `mii-dados/` não casa com `mii/*`, e `mii/` casa.

O `.gitignore` ganhou `*.dump` e `*.dump.parcial`, e o comentário dele diz
o papel exato: **segunda defesa**. A primeira é o arquivo nunca estar lá. Um
`.gitignore` sozinho protegeria contra o `git add .`, mas não contra um
`git add -f`, nem contra um backup copiado para dentro de outra pasta que
um dia vire repositório. A regra que não depende de ninguém lembrar é o
script que se recusa.

### Só o dono lê: `umask 077`, pasta 700, arquivo 600

```bash
umask 077
if [ -d "$pasta" ]; then
  if [ "$(stat -c '%a' "$pasta")" != "700" ]; then
    echo "Aviso: $pasta não é só sua (...). O arquivo será 600 mesmo assim." >&2
  fi
else
  mkdir -p "$pasta"
  chmod 700 "$pasta"
fi
```

A ordem importa. A `umask` diz ao sistema quais permissões **tirar** de
tudo o que o processo criar dali em diante, e `077` tira tudo do grupo e
dos outros. Ela vem antes do primeiro arquivo, e não depois, porque um
`chmod 600` aplicado depois da gravação deixa uma janela: entre o arquivo
nascer e o `chmod` rodar, ele existe com as permissões padrão, legível pelo
grupo. Com a `umask` antes, o arquivo já nasce fechado.

A outra metade é o que o script **não** faz. Numa pasta que já existia, ele
não muda a permissão: avisa. A tentação seria um `chmod 700` sempre, e a
auditoria mostrou o custo: se o dono apontasse `MII_PASTA_DE_BACKUP` para o
próprio home, o script fecharia o home inteiro, e outras coisas da máquina
que dependem de lê-lo parariam de funcionar sem nenhuma pista do porquê.
**Um script de backup não tem autoridade para mudar uma pasta que não
criou.** O arquivo sai 600 de qualquer jeito, pela `umask`; a pasta alheia
ganha um aviso, e a decisão fica com o dono.

### Gravar num `.parcial`, conferir, e só então renomear

```bash
destino="$pasta/mii_$(date +%Y-%m-%d_%H%M%S).dump"
parcial="$destino.parcial"
trap 'rm -f "$parcial"' EXIT
...
"$raiz/scripts/conferir-backup.sh" "$parcial" --comparar-com-o-banco
mv "$parcial" "$destino"
```

O arquivo nasce com o nome de parcial, é conferido **ainda com esse nome**,
e só o que passou ganha o nome de backup. Se qualquer passo falhar — o
`pg_dump`, a restauração, a comparação —, o `set -e` para o script, o
`trap` apaga o parcial na saída, e o `mv` nunca acontece.

A razão é que **um backup parcial com cara de backup bom é pior que
nenhum**. Sem backup, o dono sabe que não tem. Com um `.dump` pela metade
na pasta, com data e tamanho plausíveis, ele acredita que tem — e só
descobre que não tem no dia da restauração. Quem olhar a pasta tem de
poder confiar numa regra simples: **se o nome termina em `.dump`, o arquivo
restaurou.**

O `mv` no fim também não é detalhe. Dentro da mesma pasta, renomear é uma
operação atômica: o arquivo passa de "não existe com esse nome" para
"existe inteiro" sem estado intermediário. Uma cópia não teria essa
garantia.

### A conferência restaura num banco que ninguém usa

`conferir-backup.sh` é a "restauração testada". Ela cria um banco novo,
restaura o arquivo nele e conta as linhas de cada tabela:

```bash
no_banco 'pg_restore --username="$POSTGRES_USER" --dbname="$ALVO" --no-owner --exit-on-error' \
  < "$arquivo"
```

**Num banco temporário, e não no de verdade**, porque restaurar sobre o banco
em uso substituiria os dados atuais pelos do backup — o contrário do que se
quer quando o objetivo é só saber se o backup presta. O `--exit-on-error`
é o `set -e` do `pg_restore`: sem ele, um erro no meio seria impresso e a
restauração seguiria, e o banco temporário ficaria pela metade com o script
dizendo que deu certo. O `--no-owner` faz os objetos restaurados serem de
quem restaura, sem o backup ter de dizer quem era o dono de cada um.

A conferência mostra **contagens**, e não conteúdo, por uma decisão de
privacidade: a saída precisa poder ser lida, colada num chat, posta neste
caderno. Nomes de tabela e números não são dado pessoal; o conteúdo seria.
O preço é um limite honesto: contagens iguais não provam que o conteúdo é
igual. Um backup que trocasse o nome de uma irmã pelo de outra passaria.
Contra a corrupção que acontece de verdade — o arquivo cortado, o
`pg_dump` que falhou, a tabela que não veio —, a contagem basta, porque
nenhuma delas produz um banco com exatamente as mesmas contagens.

Com `--comparar-com-o-banco`, que é como o `backup.sh` a chama, as
contagens do temporário são comparadas com as do banco real, deixando de
fora as duas tabelas que o backup leva vazias de propósito. Sem a opção,
ela só restaura e mostra — é o modo de conferir um backup antigo, que não
tem mais por que bater com o banco de hoje.

A conferência também mostra a **versão das migrações**. É a linha que
responde à pergunta do dono: é o número que o notebook vai ler para saber
de onde continuar.

### O temporário tem nome que não se repete, e só é apagado por quem o criou

```bash
temporario="mii_conferencia_$(date +%s)_$$"
```

Os segundos desde 1970 e o número do processo. Dois backups ao mesmo tempo
— um no terminal e outro esquecido rodando noutro — teriam nomes
diferentes, e nenhum pisaria no do outro.

O cuidado maior é com o apagar. O `trap` de saída derruba o temporário,
dê certo ou não — ele tem dados pessoais dentro, e não pode ficar para
trás. Mas "derrubar o temporário" só é seguro se **o temporário for
nosso**:

```bash
criado=0
apagar_o_temporario() {
  [ "$criado" = 1 ] || return 0
  ...
}
...
no_banco 'createdb --username="$POSTGRES_USER" "$ALVO"'
criado=1
```

Se o `createdb` falhasse porque um banco com esse nome já existia, o
script pararia ali, o `trap` rodaria, e — sem a flag — apagaria um banco
que ele não criou. É a mesma regra que o projeto já cobra dos testes: **só
limpar o que você criou.** A flag só vira 1 na linha depois do `createdb`
que deu certo.

E há o caso que o `trap` não cobre. Um `kill -9`, ou o container do banco
caindo no meio, mata o script sem dar a ele a chance de rodar coisa
nenhuma. O temporário fica — com as pessoas dentro, num banco com nome que
ninguém olha. Por isso cada conferência começa apagando as **sobras** de
conferências interrompidas:

```sql
SELECT datname FROM pg_database WHERE datname ~ '^mii_conferencia_[0-9]+_[0-9]+$'
```

A expressão regular é o cinto de segurança. `^` e `$` exigem que o nome
**inteiro** tenha o formato, e `[0-9]+` exige números onde o script põe
números. Um banco chamado `mii_conferencia_parecido`, ou
`mii_conferencia_1_1_meu`, não é apagado: não foi este script que o
nomeou. O experimento 5 põe um de cada lado da linha.

### A esteira restaura um backup a cada pull request

```yaml
- name: O backup restaura
  run: MII_PASTA_DE_BACKUP="$RUNNER_TEMP/backups" scripts/backup.sh
```

O script que um dia vai salvar os dados é justamente o que menos roda: uma
vez por semana, na mão. É o candidato perfeito a apodrecer em silêncio —
uma mudança no Compose, uma migração nova com um tipo que o `pg_restore`
estranha, e ele quebra sem ninguém ver, até o dia em que é preciso. Na
esteira, ele roda a cada pull request, contra o banco da esteira, que já
está de pé porque o passo dos testes o subiu. **O caminho de volta é
testado sempre, e não só no dia em que for necessário.**

O `$RUNNER_TEMP` é a pasta temporária do executor, fora do repositório — o
script recusaria gravar dentro, também lá. E há uma coisa que o passo
**não** faz, e a auditoria pediu que continuasse não fazendo: não há
`upload-artifact` do backup. Seria tentador guardá-lo como artefato "para
inspecionar se falhar", e o backup iria parar no GitHub. Na esteira o banco
é descartável e só tem o que os testes criam, então hoje não vazaria nada.
Mas a regra é o hábito: um passo que publica backups é um passo que, no
dia em que alguém apontar a esteira para outro banco, publica os nomes.

## Os experimentos

Nenhum experimento desta parte leu o conteúdo de um backup ou consultou
dado pessoal no banco. As saídas mostram nomes de tabela, números,
permissões e versões.

### 1. O primeiro backup de verdade

O primeiro backup do banco real, ainda antes das correções da auditoria:

```
Gravando o backup...
Restaurando num banco temporário...
Tabelas no backup:
  alembic_version|1
  designacao|0
  historico_importado_contagem|0
  historico_importado_par|0
  pessoa|46
  pessoa_pode_fazer|176
  sessao|1
  tentativa_login|1
  tipo_de_parte|4
  usuario|1
Versão das migrações: 763afaec32e9
Conferido: o backup restaura, e tem as mesmas linhas que o banco.
Backup gravado e conferido: /home/cliente/mii-dados/backups/mii_2026-09-30_173215.dump (28K)
```

Três coisas para ler aí. `designacao|0` e as duas tabelas do histórico
importado vazias são o estado real: o histórico do Notion foi zerado na
Parte 15, e nenhuma semana foi registrada ainda. É exatamente o momento
certo de ter backup — antes da primeira semana, e não depois da décima.
`sessao|1` e `tentativa_login|1` são o login do dono, e é essa linha que a
decisão das sessões mudou: depois do endurecimento, os backups saem com
`sessao|0` e `tentativa_login|0`, e o arquivo caiu para `(24K)`. E a
versão `763afaec32e9` é a resposta à pergunta do dono, em forma de número.

As permissões, conferidas logo depois: a pasta com `700
/home/cliente/mii-dados/backups` e o arquivo com `600
.../mii_2026-09-30_173215.dump`. Conferidas de novo para este capítulo,
com os três backups que existem hoje:

```
$ stat -c '%a %n' /home/cliente/mii-dados/backups /home/cliente/mii-dados/backups/*.dump
700 /home/cliente/mii-dados/backups
600 /home/cliente/mii-dados/backups/mii_2026-09-30_173215.dump
600 /home/cliente/mii-dados/backups/mii_2026-09-30_173248.dump
600 /home/cliente/mii-dados/backups/mii_2026-09-30_173627.dump
```

### 2. Conferindo um backup antigo

O modo sem comparação, que é o que se usa com um backup de outro dia,
rodado para este capítulo com o backup mais recente:

```
$ scripts/conferir-backup.sh /home/cliente/mii-dados/backups/mii_2026-09-30_173627.dump
Restaurando num banco temporário...
Tabelas no backup:
  alembic_version|1
  designacao|0
  historico_importado_contagem|0
  historico_importado_par|0
  pessoa|46
  pessoa_pode_fazer|176
  sessao|0
  tentativa_login|0
  tipo_de_parte|4
  usuario|1
Versão das migrações: 763afaec32e9
Conferido: o backup restaura.
saida: 0
```

A última linha de texto é outra: "o backup restaura", sem "e tem as mesmas
linhas que o banco". Sem a opção de comparar, a conferência não finge ter
comparado. E `sessao|0` e `tentativa_login|0` mostram as duas tabelas
restauradas, vazias — elas existem no banco temporário, como a migração
promete.

### 3. O que o arquivo leva, sem abrir o arquivo

O índice do formato custom, pelo `pg_restore --list`, filtrado para as
entradas de dados — só os nomes das tabelas cujas linhas estão no arquivo.
O primeiro backup, de antes do endurecimento, e o de hoje:

```
$ for f in mii_2026-09-30_173215.dump mii_2026-09-30_173627.dump; do echo "== $f"; docker compose exec -T db pg_restore --list < /home/cliente/mii-dados/backups/$f | grep 'TABLE DATA' | awk '{print $4, $5, $6, $7}'; done
== mii_2026-09-30_173215.dump
TABLE DATA public alembic_version
TABLE DATA public designacao
TABLE DATA public historico_importado_contagem
TABLE DATA public historico_importado_par
TABLE DATA public pessoa
TABLE DATA public pessoa_pode_fazer
TABLE DATA public sessao
TABLE DATA public tentativa_login
TABLE DATA public tipo_de_parte
TABLE DATA public usuario
== mii_2026-09-30_173627.dump
TABLE DATA public alembic_version
TABLE DATA public designacao
TABLE DATA public historico_importado_contagem
TABLE DATA public historico_importado_par
TABLE DATA public pessoa
TABLE DATA public pessoa_pode_fazer
TABLE DATA public tipo_de_parte
TABLE DATA public usuario
```

Dez entradas de dados no primeiro, oito no segundo: `sessao` e
`tentativa_login` sumiram. E as tabelas continuam no índice do backup de
hoje, como definição:

```
$ docker compose exec -T db pg_restore --list < /home/cliente/mii-dados/backups/mii_2026-09-30_173627.dump | grep -E ' TABLE public (sessao|tentativa_login) ' | awk '{print $4, $5, $6}'
TABLE public sessao
TABLE public tentativa_login
```

É a diferença entre `--exclude-table-data` e `--exclude-table`, vista no
próprio arquivo: a estrutura vai, as linhas não.

### 4. A versão do `pg_dump`

```
$ command -v pg_dump || echo "pg_dump: não instalado na máquina"
pg_dump: não instalado na máquina
$ docker compose exec -T db sh -c 'pg_dump --version; postgres --version'
pg_dump (PostgreSQL) 18.6
postgres (PostgreSQL) 18.6
```

Na máquina, não há `pg_dump` — e o backup funciona assim mesmo. No
container, o cliente e o servidor têm a mesma versão, até o número menor.
Não por cuidado de ninguém: porque vêm da mesma imagem. No dia em que a
imagem do Postgres subir de versão no `docker-compose.yml`, o `pg_dump`
sobe junto, no mesmo commit.

### 5. Os testes de falha

Um script de backup precisa ser testado principalmente no que ele faz
quando as coisas dão errado. Foram três casos na primeira rodada.

**Uma pasta dentro do repositório**, pelo `MII_PASTA_DE_BACKUP`:

```
== 1: dentro do repositorio
Recusado: a pasta de backup (/home/cliente/mii/dentro) fica dentro do repositório.
O backup tem dados pessoais e não pode morar onde o Git enxerga.
saida: 1
```

A mensagem estava certa e a saída era 1 — e, na primeira versão, a pasta
`dentro` tinha sido **criada** antes da recusa, e foi apagada à mão. É a
primeira armadilha do capítulo. Na versão corrigida, o mesmo caso termina
sem nada criado.

**Um arquivo corrompido**, dado à conferência:

```
== 2: arquivo corrompido
Restaurando num banco temporário...
pg_restore: error: could not read from input file: end of file
saida: 1
0
```

O `0` no fim é o número de bancos temporários que sobraram: nenhum. O
`pg_restore` parou no erro, por causa do `--exit-on-error`, e o `trap`
derrubou o temporário que a conferência tinha criado.

**Um `pg_dump` que falha**, apontado para um banco que não existe:

```
== 3: pg_dump que falha
Gravando o backup...
pg_dump: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: FATAL:  database "banco_que_nao_existe" does not exist
saida: 1
total 0
```

O `total 0` é a listagem da pasta de backup depois da falha: vazia. Nem
`.dump`, nem `.parcial`. O redirecionamento `>` tinha criado o parcial
antes de o `pg_dump` falhar, e o `trap` o apagou.

Depois das correções da auditoria, mais três:

```
== 1: sobra de conferencia
Apagando o temporário de uma conferência interrompida: mii_conferencia_1_1
Conferido: o backup restaura.
mii_conferencia_parecido
== 2: conferencia que reprova
FALHOU: o backup não tem as mesmas linhas que o banco.
saida: 1
0
== 3: caminho relativo de outra pasta
Conferido: o backup restaura.
```

No primeiro, havia dois bancos plantados: `mii_conferencia_1_1`, no
formato exato de uma sobra, e `mii_conferencia_parecido`, fora dele. O
primeiro foi apagado, com aviso; o segundo é a última linha da saída,
listado depois da conferência — **intocado**, como devia. No segundo, a
conferência reprovou, e o `0` é o número de arquivos na pasta depois disso:
nem o backup reprovado ganhou o nome de `.dump`, nem o parcial ficou. No
terceiro, a conferência foi chamada de outra pasta com um caminho relativo
para o arquivo, e achou o arquivo certo — a razão está nas armadilhas.

### 6. Quem restaura é superusuário

```
$ docker compose exec -T db sh -c 'psql --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" -At -c "SELECT rolname, rolsuper FROM pg_roles WHERE rolname = current_user"'
mii|t
```

O usuário com que o `pg_restore` roda é o `mii`, e `rolsuper` é `t`. É o
fato por trás do conceito "restaurar é executar código": tudo o que estiver
no arquivo roda com o poder máximo do banco.

### 7. A segunda barreira

```
$ git check-ignore -v qualquer.dump qualquer.dump.parcial
.gitignore:26:*.dump	qualquer.dump
.gitignore:27:*.dump.parcial	qualquer.dump.parcial
```

É o mesmo `git check-ignore` do Capítulo 2, que conferiu o `.env`: não
basta a linha estar no `.gitignore`, é preciso perguntar ao Git se ela
cobre o arquivo. O `-v` diz qual linha cobriu, e cada extensão tem a sua.

### 8. A pasta de fora do repositório, que ninguém tinha olhado

A auditoria olhou também para o que estava fora do branch, e a pasta
`mii-dados` — onde o export do Notion da Parte 14 morava desde antes —
estava aberta para o grupo:

```
775 /home/cliente/mii-dados
664 /home/cliente/mii-dados/export-notion.zip
--- depois:
700 /home/cliente/mii-dados
600 /home/cliente/mii-dados/export-notion.zip
```

O `664` do zip é o padrão de um arquivo baixado ou copiado, e o `775` é o
padrão de uma pasta criada à mão. Ninguém decidiu abri-los: eles nasceram
abertos, e ninguém decidiu fechá-los. A armadilha correspondente diz por
que isso importa.

## Armadilhas desta parte

**A pasta criada antes da recusa.** É a armadilha que o próprio teste de
falha achou, e o modelo de por que esses testes existem. A primeira versão
do `backup.sh` fazia `mkdir -p "$pasta"` e, depois, conferia se a pasta
ficava dentro do repositório. A mensagem de recusa saía certa, a saída era
1, e o script parecia ter se defendido. Mas a pasta `dentro` já existia
dentro do repositório, criada pelo próprio script que se recusava a usá-la.
Um diretório vazio não é um vazamento; é a prova de que a verificação
estava no lugar errado — se a ordem fosse `mkdir`, gravar, verificar, o
backup inteiro estaria lá. A correção pôs o `realpath -m`, que calcula o
caminho sem criar nada, antes de qualquer `mkdir`.

> **Uma verificação que vem depois do efeito não é uma verificação, é um
> relatório.** Ela precisa estar antes da primeira coisa que ela existe para
> impedir. E só um teste que olha **o estado depois da recusa** — e não só a
> mensagem e o código de saída — enxerga a diferença.

**O `.dump` com cara de bom.** A primeira versão conferia o backup **depois**
de dar a ele o nome definitivo. Se a conferência reprovasse, o script saía
com erro — e o arquivo reprovado ficava na pasta, com nome de backup, data
e tamanho plausíveis. É a falha silenciosa por excelência deste assunto:
nada quebra no dia, e o arquivo espera meses pelo único dia em que alguém o
restaura de verdade. A correção é a ordem descrita nas decisões — conferir
o `.parcial`, e renomear só o que passou —, e o caso 2 da segunda rodada
do experimento 5 é a prova.

**O `trap` que apagaria um banco que ele não criou.** O `trap` de saída da
conferência apagava "o temporário" pelo nome. Se o `createdb` falhasse
porque o nome já existia, o `trap` apagaria o banco que já existia — de
outra conferência rodando ao mesmo tempo, ou de qualquer outra coisa com o
mesmo nome. A flag `criado`, que só vira 1 depois do `createdb` que deu
certo, é a tradução para Bash da regra que os testes do projeto já seguem.

**A sobra que o `kill -9` deixa.** O `trap` não roda quando o processo é
morto à força. Uma conferência interrompida deixaria um banco
`mii_conferencia_...` com todas as pessoas dentro, e nada o apagaria —
nenhum erro, nenhum aviso, só uma cópia a mais de dado pessoal num banco
que ninguém lista. A limpeza de sobras, no começo de cada conferência, fecha
isso; a expressão regular com `^` e `$` é o que garante que a limpeza não
vire uma forma nova de apagar o que não é seu.

**Caminho lógico × caminho físico.** Comparar o `pwd` comum do repositório
com um caminho resolvido pelo `realpath`, ou o contrário, deixa passar uma
pasta dentro do repositório alcançada por um link simbólico. Os dois lados
da comparação precisam estar na mesma forma, e a forma segura é a física.

**O caminho relativo depois do `cd`.** A conferência confere que o arquivo
existe e, logo depois, faz `cd` para a raiz do projeto, porque o `docker
compose` precisa rodar de lá. Chamada de outra pasta com um caminho
relativo — `conferir-backup.sh ../backups/x.dump` —, ela passava pela
verificação de existência e, depois do `cd`, abria outro arquivo, ou
nenhum. O `realpath` antes do `cd` transforma o caminho em absoluto
enquanto ele ainda significa o que o usuário quis dizer. O caso 3 da
segunda rodada é esse.

**O `chmod 700` que fecharia o home.** Descrito nas decisões: um script que
"corrige" a permissão de toda pasta de destino corrigiria também o home, se
o dono apontasse para ele. Consertar o que não é seu, mesmo com boa
intenção, é quebrar alguma coisa que você não vê.

**As pastas que nasceram abertas.** O experimento 8. Nada no Mii criou
`mii-dados` com `775`; ela foi criada à mão, antes de haver regra, com o
padrão do sistema. É o avesso do "caminho preguiçoso" das ideias
transversais: **quando ninguém decide a permissão, quem decide é o padrão,
e o padrão é feito para compartilhar.** A `umask 077` do script é a decisão
tomada, para tudo o que ele criar; o que já existia precisou ser olhado.

**O `upload-artifact` que publicaria o backup.** Descrito nas decisões: o
passo da esteira não guarda o backup como artefato, e não deve passar a
guardar. É uma armadilha que ainda não aconteceu, e que acontece com uma
linha bem-intencionada de YAML.

**Restaurar de verdade desfaz decisões de segurança.** Excluir as linhas de
`sessao` resolveu metade: uma sessão revogada depois do backup não volta. A
outra metade continua aberta, e precisa estar escrita. A tabela `usuario`
**vai** no backup, com o hash da senha. Se o dono trocar a senha na
quarta — porque desconfiou que ela vazou — e restaurar na sexta um backup
de segunda, a senha que vale de novo é a antiga, a que ele quis matar. E
ninguém avisa: a restauração dá certo, e a senha vazada volta a abrir o
sistema. Isso não é defeito da conferência, que nunca toca o banco real; é
um requisito do **procedimento de restauração de verdade**, que ainda não
existe: ele precisa revogar as sessões e pedir a troca de senha quando
houve troca depois do backup.

**Restaurar é executar código.** Não é explorável hoje, pelo raciocínio dos
conceitos: o arquivo nasce e fica na máquina, com `600`. Passa a ser no dia
em que o arquivo voltar de fora de casa. A defesa, registrada para esse
passo, é criptografia **autenticada** — que recusa um arquivo alterado
antes de o `pg_restore` ver um byte dele.

> **Um backup é dado quando é guardado e programa quando é restaurado.** A
> pergunta de segurança muda junto: guardar pede "quem consegue ler?";
> restaurar pede também "quem conseguiu escrever?".

## As bordas que ficaram, e por que ficaram

Esta é a parte **local** do item 10. O que falta não é acabamento: é o que
torna o backup um backup contra a perda do computador, e não só contra um
`down -v`.

**A cópia fora de casa, com criptografia autenticada e a chave longe.** Hoje
o backup mora no mesmo disco do banco. Protege contra o comando errado e o
teste que apaga demais; não protege contra o disco que morre, o computador
roubado ou a casa que pega fogo. O passo que falta é mandar o arquivo para
outro lugar, e ele precisa das três coisas dos conceitos. A direção
registrada pela auditoria é o `age`, rodando num container, como tudo aqui:
o servidor tem só a chave **pública**, que cifra e não decifra, e a
**privada** fica longe dele. Assim, nem quem invadir o servidor consegue
ler os backups antigos que ele mandou para fora — e um arquivo adulterado
no caminho de volta é recusado antes da restauração.

**A política de retenção.** Hoje os backups se acumulam para sempre. Cada
um é mais uma cópia dos nomes, e "para sempre" não é uma decisão, é a
ausência de uma. Há um caso concreto já: os dois primeiros backups, de
antes do endurecimento, levam as linhas de `sessao` e `tentativa_login`
(o experimento 3 mostra o primeiro; o índice do segundo, `173248`, tem as
mesmas duas entradas). Quantos guardar, por quanto tempo, e o que fazer
com esses dois, é decisão do dono, a tomar junto com a cópia fora de casa.

**O procedimento de restauração real.** A conferência restaura num banco
temporário; restaurar de verdade é outra coisa, com outras perguntas: parar
a API antes, restaurar num banco vazio e não sobre um que as migrações já
criaram, revogar sessões e tratar a senha, como a armadilha descreveu. É
com esse procedimento que a resposta à pergunta do dono — "consigo levar os
dados para o notebook?" — fica completa. A parte do "sim, o esquema é
versionado e o backup diz a versão" está provada; a parte do "e assim se
faz, com segurança" ainda não foi escrita.

**Restaurar com um papel sem superusuário.** Opcional, como estudo. Um papel
que só pode criar objetos no próprio banco reduziria o estrago de um
arquivo adulterado, mesmo sem criptografia. Com a criptografia autenticada,
deixa de ser necessário; é defesa em profundidade, e ensina bastante sobre
permissões no PostgreSQL — a ideia transversal do menor privilégio, no
índice do caderno, já tinha prometido que elas iam aparecer.

**O lembrete.** Hoje o backup é manual. O combinado é fazer um depois de
cada semana registrada e **sempre** antes de um `docker compose down -v`.
É uma regra que depende de alguém lembrar, que é o tipo de regra que as
ideias transversais dizem que vai falhar um dia. Um agendamento ou um
lembrete entram junto com o resto.

## Em resumo

- **Um backup que nunca foi restaurado é uma esperança.** O `backup.sh`
  não sabe gravar sem conferir, e a esteira restaura um a cada pull request.
- **Cópia lógica** (`pg_dump`), no formato custom: roda com o banco no ar,
  restaura em outro servidor, deixa escolher o que vai e tem um índice que
  se lê sem abrir as linhas.
- **O `pg_dump` roda dentro do container do banco**: a mesma versão do
  servidor por construção, e nada instalado na máquina.
- **As linhas de `sessao` e `tentativa_login` ficam de fora; as tabelas
  vão.** Minimização, e uma sessão revogada que não pode voltar.
- **Fora do repositório, recusado antes de criar**, com caminhos físicos;
  `umask 077` antes do primeiro arquivo; pasta alheia ganha aviso, não
  `chmod`.
- **Gravar como parcial, conferir, renomear.** Se termina em `.dump`,
  restaurou.
- **Só apague o que você criou**, e limpe as sobras só pelo formato exato
  do nome.
- **Uma verificação depois do efeito é um relatório.** Teste de falha olha o
  estado depois da recusa, não só a mensagem.
- **Restaurar é executar código**, como superusuário; criptografia do disco
  não protege a cópia que sai. O passo fora de casa precisa de
  confidencialidade, autenticação e a chave longe do arquivo.
- A parte local está feita; **a cópia fora de casa, a retenção e o
  procedimento de restauração real ainda não**, e o item 10 continua aberto.

---

Anterior: [Parte 7 — A tela de login em React](07-a-tela-de-login-em-react.md)

Próximo: [Parte 11 — A navegação em React](11-a-navegacao-em-react.md)

Na ordem em que foi escrito, este capítulo vem depois da
[Parte 16 — Montar a semana](16-montar-a-semana.md), e antes da
[Parte 18 — As ausências](18-as-ausencias.md).
