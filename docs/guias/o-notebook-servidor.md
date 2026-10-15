# O notebook como servidor: o preparo

Este guia leva o notebook parado de "um computador com Windows, ou vazio"
até "um servidor Linux com Docker, que se administra pela rede de casa".
É o primeiro passo da Fase 4, e a decisão por trás dele está no
[ADR 0009](../adr/0009-hospedagem-no-notebook-com-cloudflare-tunnel.md).

Ele **não** põe o Mii na internet ainda. Isso vem depois, com o domínio e o
Cloudflare Tunnel, e com uma condição que o ADR deixou clara: **os dados
reais só vão para o notebook depois que houver backup fora de casa, com a
restauração testada.**

> **Sobre os comandos daqui.** Eles foram conferidos em 01/10/2026 na
> documentação oficial (a do Docker e a do Ubuntu) e nos manuais do
> Ubuntu 26.04.1 LTS, a mesma versão que vai para o notebook. Mas não foram
> rodados no notebook, e versões mudam. Por isso cada passo termina com o
> comando que **confirma** o resultado. Quando um comando daqui divergir do
> que a ferramenta disser, vale a ferramenta.

## Como ler este guia

Há **dois computadores** nesta história, e cada bloco de comandos diz em
qual deles roda:

- **No seu computador** — o de sempre, de onde você programa.
- **No notebook** — o que vai virar servidor. Até o passo 4, você digita
  no teclado dele; do passo 4 em diante, por SSH, a partir do seu
  computador.

Os comandos usam dois valores que são **seus**, e você troca ao copiar:

- `voce` — o nome de usuário que você criar no passo 2;
- `192.168.0.25` — o endereço do notebook na rede de casa, que você
  descobre no passo 3.

Rode **um bloco de cada vez** e leia a saída antes de seguir. Se algum
comando reclamar, pare ali: o próximo passo quase sempre depende do
anterior.

## O notebook continua seu?

Continua. Ele não fica preso ao Mii, e nada aqui é irreversível. O que
muda é **o que ele é**:

- **O Windows, ou o que houver no disco, vai embora.** A instalação apaga
  tudo. Isso é a única coisa que não volta, e por isso o primeiro item da
  lista abaixo é salvar o que importar.
- **Ele deixa de ser um computador de usar na frente.** O Ubuntu Server
  não tem tela gráfica: liga direto num terminal preto. Navegador, vídeo,
  editor de texto com janela, nada disso existe ali.
- **Ele continua sendo um computador Linux completo**, só que se usa pela
  rede. Do seu computador, por SSH, você pode rodar nele qualquer coisa que
  rode em terminal ou em container: outro projeto, um banco para estudar,
  um serviço de casa. Para quem está indo para DevOps, ter um servidor de
  verdade à disposição é um laboratório, e não uma perda. A única regra é
  não atrapalhar o Mii: não desligar, não lotar o disco, não abrir portas.
- **Se um dia você quiser o notebook de volta** como computador pessoal,
  basta reinstalar outro sistema pelo mesmo pendrive (ou um com o Ubuntu
  comum). Antes, um backup, e o Mii vai para outro lugar: o ADR 0009 tem o
  Render e o Neon como plano B.

O que **não** vale a pena é *dual boot* — o Windows de um lado, o Ubuntu do
outro, escolhendo na hora de ligar. Toda vez que ele estivesse no Windows,
o Mii estaria fora do ar.

## Por que um servidor é diferente de um computador

Vale entender a mudança de mentalidade antes de instalar qualquer coisa,
porque ela explica quase todas as escolhas abaixo.

Um computador pessoal existe para alguém sentado na frente dele: tela,
teclado, programas abertos, e ele dorme quando ninguém usa. Um servidor
existe para **responder a outros computadores**, sem ninguém na frente. Ele
não dorme, não precisa de tela, volta sozinho quando reinicia, se atualiza
sem pedir e é administrado de longe. Cada passo deste guia tira do
notebook um comportamento de computador pessoal e põe no lugar um de
servidor.

É também o que um EC2 da AWS é: um servidor sem tela, que se administra
por SSH. A diferença é que este está na sua casa.

## Antes de começar

- **Salve o que houver no notebook.** A instalação apaga o disco inteiro.
- **Um pendrive de 8 GB ou mais**, que também vai ser apagado.
- **O notebook ligado na tomada e no cabo de rede**, se der. O cabo é mais
  estável que o Wi-Fi para um servidor, e o instalador configura a rede
  sozinho por ele.
- **A bateria.** Um notebook ligado na tomada o tempo todo mantém a
  bateria carregada no máximo, e baterias de lítio sofrem com isso: com
  meses assim, algumas incham. Procure na BIOS, ou no manual do modelo,
  uma opção de **limitar a carga** (muitas vezes a 80%). Se não houver,
  vale olhar a bateria de tempos em tempos. Ela tem um lado bom: é o que
  segura o Mii no ar nas quedas curtas de energia.
- **Duas senhas novas, no gerenciador de senhas, antes de começar:** a do
  disco (passo 2) e a do usuário (passo 2). Perder a do disco é perder o
  notebook inteiro: não há como recuperar.

## 1. Baixar o Ubuntu Server e gravar o pendrive

**No seu computador.** A versão é a **26.04.1 LTS**. LTS quer dizer suporte
longo, de cinco anos de atualizações de segurança, que é o que importa num
servidor. Se, quando você ler isto, houver uma versão `26.04.2`, use-a e
troque o número nos comandos.

Baixe a imagem e a lista oficial de somas de verificação:

```
cd ~/Downloads
wget https://releases.ubuntu.com/26.04.1/ubuntu-26.04.1-live-server-amd64.iso
wget https://releases.ubuntu.com/26.04.1/SHA256SUMS
```

Confira que o arquivo chegou inteiro, sem um byte trocado:

```
sha256sum -c SHA256SUMS --ignore-missing
```

Tem de responder `ubuntu-26.04.1-live-server-amd64.iso: OK`. Qualquer
outra coisa, baixe de novo. **Por que conferir:** uma imagem corrompida no
download dá erros estranhos no meio da instalação, que parecem defeito do
notebook.

**Agora, o pendrive.** Este é o comando mais perigoso do guia, porque
grava por cima de um disco inteiro, e se o disco for o errado, apaga o seu
computador. Por isso, primeiro descubra qual é o pendrive. **Sem o pendrive
conectado**, rode:

```
lsblk -o NAME,SIZE,TRAN,MODEL
```

**Conecte o pendrive** e rode de novo. O que apareceu de novo, com `usb` na
coluna `TRAN` e o tamanho do pendrive, é ele: algo como `sda`. No seu
computador o disco do sistema é o `nvme0n1`, e **esse nunca é o alvo**.

Se o Ubuntu montou o pendrive sozinho, desmonte (troque `sdX` pelo nome
que você achou, nos dois comandos):

```
sudo umount /dev/sdX*
```

(Se responder que não estava montado, tudo bem.) E grave:

```
sudo dd if=ubuntu-26.04.1-live-server-amd64.iso of=/dev/sdX bs=4M status=progress oflag=sync
```

Note que é `/dev/sda`, o disco inteiro, e não `/dev/sda1`, uma partição.
O comando demora uns minutos e termina sozinho. Quando o terminal voltar,
o pendrive está pronto.

> **Se preferir sem terminal:** o aplicativo **Discos** do Ubuntu faz o
> mesmo. Escolha o pendrive na coluna da esquerda, abra o menu dos três
> pontos, **Restaurar imagem de disco**, e aponte para o `.iso`. A
> armadilha é a mesma: conferir que o disco escolhido é o pendrive.

## 2. Instalar

**No notebook.** Com o pendrive espetado, ligue o notebook segurando a
tecla do **menu de boot**, que varia com o fabricante (F12 é a mais comum;
F9, F10, F11 e Esc também existem). Escolha o pendrive, e depois **Try or
Install Ubuntu Server**.

> **Se o notebook ignorar o pendrive** e ligar o sistema antigo: entre na
> BIOS (F2 ou Del, em geral) e procure **Secure Boot** e a ordem de boot.
> O Ubuntu funciona com o Secure Boot ligado; mude só a ordem.

O instalador é de texto: as setas andam, o Enter escolhe, o Tab pula de
campo. Tela por tela:

1. **Idioma.** Português serve. Inglês tem uma vantagem: as mensagens de
   erro saem em inglês, e é assim que se acha a resposta na internet.
2. **Teclado.** *Portuguese (Brazil)*. Teste no campo da tela: a senha
   do disco vai ser digitada neste teclado, e um `ç` no lugar errado
   tranca você para fora.
3. **Tipo de instalação.** *Ubuntu Server*, e não a versão *minimized*.
4. **Rede.** Com o cabo, ele já mostra um endereço; siga. Sem cabo, é aqui
   que se escolhe o Wi-Fi e se digita a senha da rede.
5. **Proxy.** Em branco.
6. **Espelho (mirror).** Deixe o que ele sugerir e espere o teste passar.
7. **Disco.** *Use an entire disk*, com o disco interno do notebook
   selecionado, **e marque** *Set up this disk as an LVM group* e *Encrypt
   the LVM group with LUKS*. Ele pede a **senha do disco** duas vezes: é a
   do gerenciador de senhas. Na tela seguinte, ele mostra o resumo e avisa
   que vai apagar tudo; confirme com **Continue**. (Por que criptografar:
   veja logo abaixo.)
8. **Perfil.** *Your name*: o seu. *Your server's name*: `mii-servidor`.
   *Pick a username*: um nome curto, sem acento (é o `voce` dos comandos
   deste guia). *Password*: a senha do usuário, que é também a do `sudo`.
9. **Ubuntu Pro.** *Skip for now*.
10. **SSH.** **Marque** *Install OpenSSH server*. Deixe a autenticação por
    senha ligada **por enquanto**: ela é desligada no passo 4, depois que a
    chave estiver funcionando. Não importe identidade nenhuma.
11. **Snaps em destaque** (Docker, Nextcloud e outros): **não marque
    nenhum**. O Docker do *snap* não é o recomendado, e entra no passo 6
    pelo jeito oficial.

Ele instala. Quando aparecer **Reboot Now**, escolha, e **tire o pendrive**
quando ele pedir. Na volta, ele pede a senha do disco, e depois o login:
o usuário e a senha do item 8.

### A decisão da criptografia do disco

Com o disco criptografado, quem levar o notebook embora não lê nada: nem o
banco, nem o `.env` com as senhas. Como os nomes das irmãs são dados de
terceiros, isso tem peso.

**O custo:** a senha do disco é pedida **a cada vez que o notebook liga**,
na tela do próprio notebook. Depois de uma queda de energia que esgote a
bateria, ou de uma atualização que exija reiniciar, o Mii só volta quando
alguém digitar a senha ali.

> **Decidido pelo dono em 30/09/2026: criptografar.** Se a escolha for
> revista, no item 7 deixe *Encrypt the LVM group with LUKS* desmarcado, e
> leia a nota do passo 7.

### Logo depois de instalar

**No notebook**, confira a criptografia:

```
lsblk -f
```

Tem de aparecer uma linha com `crypto_LUKS`.

Confira se o sistema ficou com o disco todo. O instalador, em algumas
versões, deixa parte do espaço reservada e sem uso:

```
df -h /
sudo vgs
```

Se o `df` mostrar um `/` bem menor que o disco, e o `vgs` mostrar espaço
na coluna `VFree`, estenda o sistema para o espaço livre:

```
sudo lvextend -r -l +100%FREE /dev/ubuntu-vg/ubuntu-lv
```

(Os nomes `ubuntu-vg` e `ubuntu-lv` são os que o instalador costuma dar;
`sudo lvs` mostra os de verdade.) Se `VFree` já estiver perto de zero,
pule este comando.

E traga o sistema para as últimas atualizações:

```
sudo apt update
sudo apt full-upgrade -y
sudo reboot
```

O `reboot` pede a senha do disco de novo, na tela do notebook.

## 3. Descobrir o endereço e fixá-lo no roteador

**No notebook:**

```
ip -brief address
```

Procure a interface com fio (o nome começa com `en`, algo como `enp3s0`;
no Wi-Fi, começa com `wl`). Ao lado dela há algo como `192.168.0.25/24`.
**Anote as duas partes:** o endereço (`192.168.0.25`) e a faixa da rede,
que é o mesmo começo com `.0` no fim e o `/24` (`192.168.0.0/24`). A faixa
é usada no passo 8.

Depois, **no roteador de casa** (pelo navegador do seu computador, no
endereço que vem na etiqueta do roteador), procure a **reserva de DHCP** —
o nome varia: "endereço fixo", "IP reservado", "DHCP estático" — e reserve
esse endereço para o notebook. Sem isso, o endereço pode mudar a cada
reinício, e o SSH do passo 4 vai bater na porta errada.

Isto é só para a rede de casa. Na internet, quem chega ao Mii é o Tunnel,
que não precisa de endereço nenhum.

## 4. Entrar por SSH, com chave

A partir daqui, o teclado do notebook só serve para a senha do disco.
Todo o resto se faz do seu computador.

**No seu computador**, confira se já tem uma chave:

```
ls ~/.ssh/id_ed25519.pub
```

Se o arquivo não existir, crie a chave (ele pergunta onde salvar: Enter
aceita; e uma senha para a chave, que é opcional, mas recomendada):

```
ssh-keygen -t ed25519
```

Copie a parte pública para o notebook. Esta é a última vez que a senha do
usuário é pedida pelo SSH:

```
ssh-copy-id voce@192.168.0.25
```

Na primeira conexão, o SSH mostra a "impressão digital" do notebook e
pergunta se você confia nela; responda `yes`. Teste:

```
ssh voce@192.168.0.25
```

Tem de entrar **sem pedir a senha do usuário** (pode pedir a da chave, se
você pôs uma). Se pediu a senha do usuário, a chave não foi copiada:
**pare aqui** e não siga para a próxima parte.

**Agora, desligar o login por senha.** **No notebook** (já dentro do SSH):

```
printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\n' | sudo tee /etc/ssh/sshd_config.d/10-so-chave.conf
sudo sshd -t
sudo systemctl restart ssh
```

O `sshd -t` confere a configuração antes de aplicar: se não disser nada,
está certa. Se disser alguma coisa, **não reinicie**; corrija antes.

**Não feche esta sessão ainda.** Abra **outro terminal no seu
computador** e prove as duas coisas:

```
ssh voce@192.168.0.25
ssh -o PubkeyAuthentication=no voce@192.168.0.25
```

O primeiro tem de entrar. O segundo — que finge não ter chave — tem de ser
**recusado** com `Permission denied`, sem nem perguntar senha. Se o
primeiro falhar, a sessão que ficou aberta ainda está lá para desfazer:
`sudo rm /etc/ssh/sshd_config.d/10-so-chave.conf` e
`sudo systemctl restart ssh`.

Uma última confirmação, **no notebook**:

```
sudo sshd -T | grep -i -E '^(passwordauthentication|kbdinteractiveauthentication)'
```

As duas linhas têm de terminar em `no`.

**Por que o arquivo se chama `10-...`:** o SSH lê os arquivos dessa pasta
em ordem alfabética, e **o primeiro valor que encontra para cada opção é o
que vale** — os seguintes são ignorados (está no `man sshd_config`). O
instalador pode deixar ali um `50-cloud-init.conf` com
`PasswordAuthentication yes`. Um arquivo `99-...` perderia para ele sem
dar erro nenhum. O `sshd -T` do fim é o que pega isso.

**Por que chave, e não senha:** uma senha pode ser adivinhada tentando;
uma chave, na prática, não. É a mesma lógica do limite de tentativas do
login do Mii, levada ao extremo.

**Por que fazer nesta ordem:** desligar a senha antes de a chave
funcionar é o jeito clássico de se trancar para fora. Sem senha e sem
chave, o SSH não deixa ninguém entrar, e aí só com o teclado do notebook.

**Um atalho: `ssh mii-server`.** Digitar usuário e IP toda vez cansa, e o
SSH deixa dar um nome à conexão. **No seu computador**, o ideal é guardar
esse nome num arquivo só do Mii, e não no `~/.ssh/config` principal, que
pode ter conexões de outros assuntos (o trabalho, por exemplo) e não deve
ser aberto nem mostrado numa sessão do Mii:

```
mkdir -p ~/.ssh/config.d
nano ~/.ssh/config.d/mii
```

Com este conteúdo (troque o usuário e o IP pelos seus):

```
Host mii-server
    HostName 192.168.0.25
    User voce
    IdentityFile ~/.ssh/id_ed25519
```

E, no **começo** do `~/.ssh/config`, uma linha que manda o SSH ler essa
pasta:

```
Include config.d/*
```

Ajuste as permissões e confira como o SSH enxerga o atalho, sem conectar:

```
chmod 700 ~/.ssh/config.d && chmod 600 ~/.ssh/config ~/.ssh/config.d/mii
ssh -G mii-server | grep -E '^(user|hostname|identityfile) '
```

As três linhas têm de mostrar o seu usuário, o IP e a chave. Depois é só
`ssh mii-server`.

**A armadilha que apareceu aqui:** o `Include` precisa vir **antes** de
qualquer `Host *`. Vale a mesma regra do `sshd`: **o primeiro valor que o
SSH encontra para cada opção é o que vale**. Se o `~/.ssh/config` tiver um
`Host *` com `User` lá em cima (comum em quem já usa SSH para outros
servidores), esse usuário ganha do `User` do atalho, e a conexão tenta
entrar com o usuário errado, sem nenhum aviso de que o atalho foi
ignorado. O `ssh -G` acima é o que pega isso: ele mostra o valor que
realmente vai ser usado.

## 5. Não dormir, e não desligar ao fechar a tampa

Um notebook dorme ao fechar a tampa, e um servidor que dorme não responde.
Foi exatamente o que aconteceu no primeiro teste: o SSH funcionava com a
tampa aberta, e ao fechá-la o notebook suspendeu e a conexão deixou de
achar o servidor. Quem decide é o `systemd-logind`. **No notebook:**

```
sudo mkdir -p /etc/systemd/logind.conf.d
printf '[Login]\nHandleLidSwitch=ignore\nHandleLidSwitchExternalPower=ignore\nHandleLidSwitchDocked=ignore\n' | sudo tee /etc/systemd/logind.conf.d/tampa.conf
sudo systemctl restart systemd-logind
```

As três opções são as três situações em que a tampa fecha: na bateria, na
tomada e com monitor externo. `ignore` faz a tampa não fazer nada em
nenhuma. O arquivo vai numa pasta `.conf.d` em vez de editar o
`logind.conf` original por um motivo prático: uma atualização do sistema
pode trocar o original, e a pasta é sua.

E, por garantia, proíba o sistema de dormir por qualquer outro caminho:

```
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
```

Para confirmar:

```
systemd-analyze cat-config systemd/logind.conf | grep -i '^HandleLid'
systemctl is-enabled suspend.target
```

O primeiro mostra as três linhas com `ignore`; o segundo responde
`masked`. E a prova de verdade: **feche a tampa** com a sessão SSH aberta,
espere dois minutos, e digite qualquer coisa nela. Tem de responder.

**E se a ideia for deixar a tampa aberta, mas a tela apagada?** Tela acesa
o tempo todo gasta energia e esquenta à toa. Dá para apagar a luz de fundo
pelo sistema, **no notebook**:

```
ls /sys/class/backlight/
echo 0 | sudo tee /sys/class/backlight/*/brightness
```

Em alguns modelos o `0` ainda deixa uma luz fraca; nesses, tente
`echo 1 | sudo tee /sys/class/backlight/*/bl_power`. O servidor continua
rodando normalmente, só a tela apaga. **Esse ajuste some quando o
notebook reinicia**: depois de um reinício, repita o comando por SSH. Para
acender de novo, escreva de volta o valor que a tela tinha (o máximo está em
`/sys/class/backlight/*/max_brightness`). Outras saídas, se o `0` não
funcionar no seu modelo: as teclas de brilho do teclado, ou o parâmetro
`consoleblank=60` no GRUB (`/etc/default/grub`, depois `sudo update-grub`),
que apaga o console após 60 segundos, embora em alguns notebooks a luz de
fundo continue acesa.

**Se a BIOS tiver** uma opção de ligar sozinho quando a energia volta (o
nome varia: "AC Power Recovery", "Power On AC"), ligue-a. Muitos
notebooks não têm, e aí vale saber: se a bateria acabar numa queda longa,
o notebook fica desligado até alguém apertar o botão.

## 6. Instalar o Docker, pelo repositório oficial

Os comandos abaixo são os da página oficial,
<https://docs.docker.com/engine/install/ubuntu/>, conferidos em 01/10/2026;
ela lista o Ubuntu 26.04 como suportado. **No notebook.**

Primeiro, ensinar o `apt` a confiar no repositório do Docker:

```
sudo apt update
sudo apt install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
```

Depois, cadastrar o repositório. Copie o bloco inteiro, do `sudo tee` até
o `EOF`, e cole de uma vez:

```
sudo tee /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
```

O `tee` mostra o arquivo que gravou. Na linha `Suites`, tem de aparecer o
nome da versão (`resolute`, no 26.04), e não o texto `$(...)`.

E instalar:

```
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

**Por que não o Docker do *snap* nem o pacote `docker.io` do Ubuntu:** os
dois ficam atrás da versão oficial, e o Compose do Mii espera o plugin
`docker compose`, que é o `docker-compose-plugin` acima.

Agora, a página de pós-instalação
(<https://docs.docker.com/engine/install/linux-postinstall/>): ligar o
Docker junto com o sistema, e deixar o seu usuário usá-lo sem `sudo`.

```
sudo systemctl enable docker.service containerd.service
sudo usermod -aG docker $USER
```

O grupo novo só vale numa sessão nova. **Saia do SSH** (`exit`) e entre de
novo. Então, para confirmar:

```
docker run --rm hello-world
docker compose version
systemctl is-enabled docker
```

O primeiro imprime uma mensagem que começa com `Hello from Docker!`; o
segundo, a versão do Compose; o terceiro, `enabled`.

**Saiba o que o grupo `docker` significa:** a documentação avisa que ele
dá **poder de root** a quem está nele, porque quem manda no Docker pode
montar o disco inteiro dentro de um container. Num servidor com um único
administrador, que já tem `sudo`, isso não muda nada. Mas não ponha mais
ninguém nesse grupo.

**Uma armadilha que vale saber desde já:** o Docker **não respeita o
firewall do Ubuntu** (o `ufw`, do passo 8) para as portas que um container
publica. Uma porta publicada como `8000:8000` fica aberta para a rede
inteira, mesmo com o `ufw` dizendo que não. O Compose do Mii já se protege
disso, porque publica as portas só em `127.0.0.1` (o próprio computador),
e o Tunnel vai buscá-las ali. Qualquer porta nova precisa seguir o mesmo
padrão.

## 7. Atualizações de segurança automáticas

O Ubuntu Server vem com as atualizações de segurança automáticas ligadas,
pelo `unattended-upgrades`. Aqui não se instala nada: só se confere.
**No notebook:**

```
systemctl is-enabled unattended-upgrades
apt-config dump | grep -E 'APT::Periodic::(Update-Package-Lists|Unattended-Upgrade) |Unattended-Upgrade::Automatic-Reboot '
```

O primeiro responde `enabled`. No segundo, as duas linhas `APT::Periodic`
têm de terminar em `"1"`. A linha `Automatic-Reboot`, se aparecer, tem de
terminar em `"false"`; se não aparecer, também está desligado, que é o
padrão.

**Por que o reinício automático fica desligado:** com o disco
criptografado, o notebook reiniciaria sozinho de madrugada e ficaria
parado, pedindo a senha do disco, até alguém digitá-la. Quando uma
atualização pedir reinício, o próprio login avisa (`*** System restart
required ***`), e você reinicia num momento em que puder digitar a senha.

> Sem a criptografia, o reinício automático de madrugada seria uma boa
> escolha. A opção é `Unattended-Upgrade::Automatic-Reboot`, em
> `/etc/apt/apt.conf.d/50unattended-upgrades`.

## 8. Um firewall, para o que não é Docker

Com o Tunnel, nada precisa entrar no notebook vindo da internet. O único
acesso de fora é o seu SSH, e só da rede de casa. **No notebook**, troque
`192.168.0.0/24` pela faixa que você anotou no passo 3:

```
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from 192.168.0.0/24 to any port 22 proto tcp comment 'SSH, so da rede de casa'
sudo ufw enable
```

A ordem importa: **a regra do SSH vem antes do `enable`**. Ligar o
firewall antes de permitir o SSH derruba a sessão em que você está, e ela
não volta — o mesmo tranca-fora do passo 4. O `enable` avisa que pode
interromper conexões SSH e pede confirmação; com a regra já criada, pode
responder `y`.

Para confirmar:

```
sudo ufw status verbose
```

Tem de mostrar `Status: active`, `deny (incoming)`, `allow (outgoing)` e a
regra da porta 22 vinda da sua faixa. E, no seu computador, abra uma
sessão SSH nova para ver que ainda entra.

## Até aqui

O notebook agora é um servidor: sem tela, acordado, administrado por SSH
com chave, atualizado sozinho, com Docker e com firewall. Ainda não tem o
Mii, e ainda não está na internet. Ele pode ficar fechado, num canto
ventilado, na tomada e no cabo.

Uma checagem final, **no notebook**, que repassa o guia inteiro de uma
vez; cada linha deve bater com o que o passo correspondente pediu:

```
lsblk -f | grep crypto_LUKS
sudo sshd -T | grep -i -E '^(passwordauthentication|kbdinteractiveauthentication)'
systemctl is-enabled suspend.target
docker compose version
systemctl is-enabled docker unattended-upgrades
sudo ufw status
```

## 9. O Mii no notebook, só na rede de casa

Com o servidor pronto, falta pôr o Mii nele. Este passo ainda **não** usa a
internet: o Mii roda no notebook e só é visto de dentro da sua casa, por um
túnel dentro do SSH. A publicação (Cloudflare Tunnel) vem depois.

**Levar o código: uma deploy key, só de leitura.** O repositório é privado,
então o notebook precisa de permissão para lê-lo. O jeito mais seguro não é
dar a ele a sua senha do GitHub, e sim uma chave que só serve para este
repositório e só para ler. **No notebook:**

```
ssh-keygen -t ed25519 -f ~/.ssh/mii_deploy -C "mii-server deploy key" -N ""
cat ~/.ssh/mii_deploy.pub
```

O segundo comando mostra a parte **pública**, que pode ser copiada à
vontade. Nunca mostre nem copie o arquivo `mii_deploy` sem o `.pub`: é a
privada. No GitHub, em `Math247/mii` → **Settings** → **Deploy keys** →
**Add deploy key**, cole a linha inteira (do `ssh-ed25519` ao comentário
final) e **deixe desmarcado** "Allow write access". Depois, no notebook:

```
printf 'Host github.com\n    IdentityFile ~/.ssh/mii_deploy\n    IdentitiesOnly yes\n' >> ~/.ssh/config
chmod 600 ~/.ssh/config
git clone git@github.com:Math247/mii.git ~/mii
```

Na primeira conexão o SSH pergunta se confia no GitHub. Compare a
impressão digital ED25519 com a publicada na documentação do GitHub antes
de responder `yes`.

**Os segredos: o `.env` de produção.** Ele nasce do `.env.example`, e a
senha do banco é gerada no próprio notebook, para nunca passar por chat,
e-mail ou anotação:

```
cd ~/mii
cp .env.example .env
chmod 600 .env
SENHA=$(openssl rand -base64 32 | tr -d '/+=')
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$SENHA|; s|^MII_AMBIENTE=.*|MII_AMBIENTE=producao|" .env
unset SENHA
```

O `tr` tira `/`, `+` e `=` porque esses caracteres atrapalham quando a senha
vira parte de uma URL de conexão. Para conferir **sem mostrar a senha**:

```
grep -v '^#' .env | grep -v '^$' | sed 's/^\(POSTGRES_PASSWORD=\).*/\1<oculta>/'
git status --short
```

O primeiro mostra as variáveis, com a senha como `<oculta>`; o segundo **não
pode mostrar nada**. Se o `.env` aparecesse ali como arquivo novo, o
`.gitignore` não o estaria cobrindo, e a senha iria para o Git no próximo
commit. O `MII_PROXIES_CONFIAVEIS` fica **vazio** por enquanto: não há proxy
na frente da API, e esse campo decide em quem o sistema acredita quando ele
diz o endereço do visitante. Será preenchido quando o Cloudflare Tunnel
entrar.

**Subir, migrar e criar a primeira conta.** O repositório já tem o Compose
de produção, que difere do de desenvolvimento no que importa: não monta o
código por volume, a imagem é a verdade, e **não publica nenhuma porta**. O
banco e a API só se alcançam por dentro da rede do Docker, e os dois voltam
sozinhos (`restart: unless-stopped`) quando o notebook reinicia.

```
docker compose -f docker-compose.producao.yml up -d --build
docker compose -f docker-compose.producao.yml ps
```

A primeira vez constrói a imagem (compila o front com Node e instala as
dependências do Python) e leva alguns minutos. O `ps` tem de mostrar `db` e
`app` como `healthy`; o `app` pode ficar `starting` por alguns segundos. A
coluna `PORTS` mostra só `8000/tcp` e `5432/tcp`, sem endereço nenhum na
frente, e é isso que prova que nada foi aberto para fora.

O banco nasce vazio. A migração cria as tabelas, e o `alembic current` confere
que está na versão mais recente:

```
docker compose -f docker-compose.producao.yml run --rm migracao
docker compose -f docker-compose.producao.yml run --rm migracao alembic current
```

A saída do segundo termina com um identificador seguido de `(head)`. Por
último, a conta de administrador. O comando pede e-mail, papel e senha **no
teclado**, sem ecoar, e grava só o hash; a senha não passa por variável de
ambiente nem por argumento, porque assim ficaria no histórico do shell:

```
docker compose -f docker-compose.producao.yml exec app python -m app.criar_usuario
```

**Ver o Mii: um túnel dentro do SSH.** Como nenhuma porta está publicada,
o navegador não alcança a API direto. O túnel resolve sem abrir nada: o seu
computador abre uma porta local, e o SSH leva o que chegar nela até o
container. **No seu computador**, não no notebook:

```
IP=$(ssh mii-server "docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' mii-producao-app-1")
ssh -N -L 8080:$IP:8000 mii-server
```

O primeiro comando pergunta ao Docker o endereço do container da API dentro
da rede dele. O segundo fica rodando **sem imprimir nada**, e é assim
mesmo; o túnel vive enquanto ele estiver aberto. Escolhi a porta `8080` no
seu computador para não colidir com a `8000` do Mii de desenvolvimento.
Abra **http://localhost:8080** e entre com a conta que você criou.

**Por que `localhost` e não o IP do notebook:** o cookie de sessão é `Secure`,
e o navegador só o aceita em HTTP puro nesse endereço. Com o IP do notebook
ele seria recusado, o login pareceria funcionar e a sessão não seguraria.
**O endereço do container muda** se a API for recriada; se o túnel parar
depois de um novo `up`, repita os dois comandos.

**Por que o túnel, e não abrir a porta:** o Docker não respeita o `ufw` para
portas publicadas (seção 6). Publicar a `8000` deixaria o login do Mii, em
HTTP puro, aberto para a rede inteira, e o firewall que você montou na seção
8 não protegeria isso. Pelo túnel, o notebook continua com tudo fechado.

**O banco ainda é de teste.** Nenhum dado real entra aqui antes do backup com
a restauração testada (item 10 do roteiro, ADR 0009).

## 10. Um teste pela internet: o Quick Tunnel

Até aqui o Mii só foi visto de dentro de casa. Este passo mostra, **uma
vez**, que o caminho pela internet funciona, sem domínio e sem conta na
Cloudflare. O Quick Tunnel dá um endereço `https://...trycloudflare.com`
aleatório e temporário; o `docker-compose.producao.yml` já traz o serviço
`tunel`, num perfil que fica desligado por padrão.

**Antes de ligar: dizer à API em quem confiar.** Com o túnel na frente, toda
requisição chega do container do `cloudflared`, e o endereço do visitante
vem no cabeçalho `X-Forwarded-For`. A API (`api/app/rede.py`) só acredita
nesse cabeçalho quando a conexão vem de uma rede listada em
`MII_PROXIES_CONFIAVEIS`. As duas maneiras de errar anulam o limite de
tentativas do login: deixar o campo vazio faz o mundo inteiro cair num balde
só, e abri-lo demais deixa um atacante inventar um endereço novo a cada
tentativa.

Por isso o Compose fixa o endereço do `tunel` (`172.30.0.10`, numa rede de
faixa conhecida), e o campo recebe **só esse endereço**, e não a rede inteira.
**No notebook**, em `~/mii`:

```
sed -i 's|^MII_PROXIES_CONFIAVEIS=.*|MII_PROXIES_CONFIAVEIS=172.30.0.10/32|' .env
docker compose -f docker-compose.producao.yml down
docker compose -f docker-compose.producao.yml --profile tunel up -d --build
docker compose -f docker-compose.producao.yml ps
```

**O `down` é sem `-v`, de propósito.** Com `-v` o volume do banco é apagado.
Aqui o `down` serve para o Compose recriar a rede, que mudou de faixa. O
`ps` tem de mostrar `app`, `db` e `tunel`, com `app` e `db` `healthy`. Se
aparecer `Pool overlaps`, a faixa `172.30.0.0/24` colide com outra rede do
Docker do notebook; troque a faixa no Compose e o valor do `.env`, juntos.

O endereço sai do log do túnel:

```
docker compose -f docker-compose.producao.yml logs tunel | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | head -1
```

Abra no **celular, com o Wi-Fi desligado**, para ter certeza de que veio pela
internet, e entre com a sua conta.

**O aviso de "site suspeito" é esperado.** Os navegadores desconfiam de todo
endereço `trycloudflare.com`, porque ele é grátis, anônimo e muito usado em
golpes de phishing; a reputação do domínio inteiro é ruim. O aviso é sobre o
endereço, e não sobre o Mii. O Tunnel definitivo, com um domínio seu, não tem
esse problema, e esse é um motivo a mais para o passo 4 do roteiro.

**Depois de testar, desligue o túnel**, para a tela de login não ficar
pública sem necessidade:

```
docker compose -f docker-compose.producao.yml stop tunel
```

Com o túnel parado, o `MII_PROXIES_CONFIAVEIS` no `.env` não precisa ser
desfeito: ninguém usa aquele endereço, e a regra não abre nada.

**Um teste que vale fazer e que ainda não foi feito:** errar a senha umas dez
vezes pelo celular até aparecer o aviso do limite de tentativas, e então abrir
o login pelo túnel SSH do passo 9. O segundo acesso tem de entrar
normalmente, porque a API enxerga os dois como endereços diferentes. Se
também fosse bloqueado, o `X-Forwarded-For` não estaria sendo lido, e todo o
tráfego do túnel cairia no mesmo balde. É o erro que o `rede.py` descreve
como o que "funciona nos testes e só falha no ataque".

## 11. O backup, fora de casa

O `scripts/backup.sh` gera um backup e prova que ele restaura, mas o arquivo
fica no mesmo notebook que o banco: se o SSD morrer, os dois somem juntos.
Por isso o ADR 0009 faz da cópia fora de casa uma **condição** para os dados
reais irem para o notebook. Aqui o destino é um Google Drive pessoal.

**Três regras que desenham tudo o que segue** (o capítulo 10 do caderno tem
o porquê):

- **Criptografar antes de sair.** A criptografia do disco do notebook não
  acompanha o arquivo que sai dele. O backup tem os nomes das irmãs, e o Drive
  só pode ver um arquivo embaralhado.
- **Chave pública no servidor, privada longe dele.** Com o `age`, o servidor
  guarda só a chave que **fecha** o cadeado. Quem invadir o servidor não lê os
  backups que já saíram. O `age` também é autenticado: um arquivo trocado no
  Drive é recusado antes de o `pg_restore` ver qualquer byte.
- **Conta pessoal, nunca a da empresa**, e com acesso só a uma pasta.

**A chave: no seu computador, sem instalar nada.** Um container descartável
gera o par, e **nada é gravado em disco**:

```
docker run --rm alpine sh -c 'apk add --no-cache age >/dev/null && age-keygen'
```

A saída tem uma linha `# public key: age1...` (pública) e uma linha
`AGE-SECRET-KEY-1...` (a privada). **Guarde a privada agora**, num gerenciador
de senhas e em uma segunda cópia fora da nuvem do mesmo Gmail do Drive (papel,
por exemplo): uma chave guardada ao lado do backup que ela abre é um cadeado
com a chave pendurada, e uma cópia só some junto com o celular. Se você
perdê-la, **os backups não abrem nunca mais**. Antes de qualquer backup
existir, perder a chave não custa nada: basta gerar outra.

**No notebook servidor**, instale as duas ferramentas e guarde só a pública:

```
sudo apt install -y age rclone
mkdir -p ~/mii-dados && chmod 700 ~/mii-dados
echo 'age1...a-sua-chave-publica' > ~/mii-dados/backup.age.pub
```

**Autorizar o Drive.** O `rclone` precisa de um navegador para o login, e o
servidor não tem. Então a autorização é feita no seu computador, e só o
resultado vai para o servidor. Dois terminais abertos ao mesmo tempo. **No
servidor:**

```
rclone config
```

Responda: `n` (novo), nome `mii-drive`, tipo `drive`, `client_id` e
`client_secret` em branco, **`scope`: `drive.file`** (arquivos criados pelo
próprio `rclone`; **não** o acesso total), `service_account_file` em branco,
"advanced config" `n`, "use web browser" **`n`**. O servidor imprime um
comando `rclone authorize "drive" "eyJ..."` e fica esperando. O trecho entre
aspas depois de `"drive"` não é segredo, e precisa estar lá: sem ele, o token
sairia com acesso total ao Drive, ao contrário do que foi escolhido.

**No seu computador**, em outro terminal, com o texto que o servidor mostrou:

```
docker run --rm -it --network host rclone/rclone authorize "drive" "TEXTO-DO-SERVIDOR" --auth-no-open-browser
```

Ele imprime um endereço `http://127.0.0.1:53682/auth?...`. Abra no navegador
**com o Gmail pessoal** (aba anônima, se o navegador estiver logado numa
conta de trabalho) e aceite. O terminal então imprime um texto que começa em
`{"access_token":...`: **ele é a credencial do seu Drive**, e vai do terminal do
computador para o do servidor, sem passar por nenhum outro lugar. Cole-o no
prompt que o servidor está esperando, responda `n` a "Shared Drive", `y` para
guardar e `q` para sair. Para conferir, **no servidor**:

```
rclone mkdir mii-drive:mii-backups
rclone lsd mii-drive:
ls -l ~/.config/rclone/rclone.conf
```

O `lsd` tem de listar `mii-backups`, e o arquivo de configuração tem de ser
`-rw-------`. Esse arquivo guarda o token: quem o tem acessa a pasta do
backup, e o `drive.file` limita o estrago a ela.

**O script.** O `scripts/backup-para-fora.sh` faz, nesta ordem, parando na
primeira falha: o `backup.sh` (que restaura num banco temporário), a
criptografia com a chave pública, o envio e a conferência no Drive pelo MD5.
Só depois apaga os arquivos locais com mais de sete dias, e nunca apaga nada no
Drive. Ele recusa uma chave **privada** no lugar da pública. No servidor, o
Compose de produção é indicado por `COMPOSE_FILE`, porque os scripts de backup
chamam `docker compose` sem `-f` e, sem isso, falariam com o banco de
desenvolvimento:

```
COMPOSE_FILE=docker-compose.producao.yml scripts/backup-para-fora.sh
```

Tem de terminar com `Enviado e conferido: mii-drive:mii-backups/mii_....dump.age`.

**Agendar: um timer do systemd.** São dois arquivos: o `.service` diz o que
rodar, e o `.timer` diz quando. **No servidor** (troque `SEU-USUARIO`):

```
sudo tee /etc/systemd/system/mii-backup.service <<'EOF'
[Unit]
Description=Backup do Mii para fora de casa
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
User=SEU-USUARIO
WorkingDirectory=/home/SEU-USUARIO/mii
Environment=COMPOSE_FILE=docker-compose.producao.yml
ExecStart=/home/SEU-USUARIO/mii/scripts/backup-para-fora.sh
EOF
sudo systemctl daemon-reload
sudo systemctl start mii-backup.service
journalctl -u mii-backup.service -n 25 --no-pager
```

O `User=` faz o backup rodar como você, e não como root: ele usa o seu
`rclone.conf` e o seu grupo `docker`. **Teste o serviço antes de agendar**:
já ter dado certo na sua mão não prova que dá certo sob o systemd, sem o seu
terminal. O fim do log tem de trazer `Enviado e conferido` e
`Finished mii-backup.service`. Só então o timer:

```
sudo tee /etc/systemd/system/mii-backup.timer <<'EOF'
[Unit]
Description=Backup diario do Mii

[Timer]
OnCalendar=*-*-* 03:30:00
Persistent=true

[Install]
WantedBy=timers.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now mii-backup.timer
systemctl list-timers mii-backup.timer --no-pager
```

O `Persistent=true` faz o backup perdido por uma queda de energia rodar assim
que o notebook voltar. O servidor está em **UTC**: 03:30 ali é meia-noite e
meia em Brasília.

**A prova que vale: restaurar a partir do Drive**, no seu computador, e não
no servidor, para a chave privada nunca ir para lá. Baixe pelo navegador o
`.dump.age` mais recente (a pasta `mii-backups` aparece no seu Drive) e, na
pasta onde ele caiu:

```
umask 077
read -rs -p "Cole a AGE-SECRET-KEY e dê Enter: " CHAVE; echo
printf '%s\n' "$CHAVE" > chave-temporaria.txt; unset CHAVE
docker run --rm -v "$PWD":/w alpine sh -c 'apk add --no-cache age >/dev/null && age -d -i /w/chave-temporaria.txt -o /w/restaurado.dump.parcial /w/NOME-DO-ARQUIVO.dump.age && mv /w/restaurado.dump.parcial /w/restaurado.dump'
```

O `read -rs` não mostra a chave nem a deixa no histórico do shell. O arquivo
restaurado é **menor** que o cifrado, uns 200 bytes: o `age` acrescenta
cabeçalho e assinatura. **O nome `.parcial` e o `&&` não são enfeite:** o `age`
autentica o arquivo em blocos de 64 KB e vai gravando o que já verificou,
então, se um bloco adiante estiver adulterado, ele falha **depois** de deixar
no disco o começo bom. Só o `mv` depois de um `age` bem-sucedido dá ao arquivo
o nome de backup; um `restaurado.dump` que existe é, por construção, um que
passou inteiro. Depois, no repositório, com o banco de
desenvolvimento no ar:

```
scripts/conferir-backup.sh ~/Downloads/restaurado.dump
```

Ele restaura num banco temporário, com outro nome, e o apaga no fim; a saída
tem só nomes de tabela e números. Tem de terminar com `Conferido: o backup
restaura`, com a versão das migrações igual à do servidor. **Apague tudo
depois**: a chave temporária, o `.dump` restaurado e o `.age` baixado.

**O aviso de falha (healthchecks.io, plano gratuito).** O script avisa o
serviço ao terminar, com o código de saída: `/0` é sucesso e qualquer outro é
falha. O serviço manda e-mail quando recebe uma falha **e também quando o aviso
não chega no prazo**, e esse segundo caso é o que pega o servidor desligado ou
o timer parado, coisas que um script nunca conseguiria avisar sozinho.

1. **No navegador:** crie uma conta em healthchecks.io e um *check* chamado
   `mii-backup`, com **Period** de 1 dia e **Grace Time** de 3 horas. Copie a
   *ping URL* (algo como `https://hc-ping.com/...`).
2. **No servidor:** guarde-a num arquivo fora do repositório, ao lado da chave
   pública. Ela é um segredo: quem a tem pode simular um backup saudável.

```
umask 077
read -r -p "Cole a ping URL e dê Enter: " URL
printf '%s\n' "$URL" > ~/mii-dados/backup.ping-url; unset URL
sudo systemctl start mii-backup.service
journalctl -u mii-backup.service -n 15 --no-pager
```

3. **No navegador:** o *check* deve ficar verde. Para provar o alerta de
   falha, rode no servidor `curl -fsS "$(cat ~/mii-dados/backup.ping-url)/1"` e
   confira que o e-mail chega; depois rode o serviço de novo para voltar ao
   verde. Um alerta nunca testado é esperança, não monitoramento.

Se o aviso em si falhar (sem internet, por exemplo), o script só escreve uma
linha de aviso: o backup não é derrubado por causa do monitoramento.

**A limpeza do Drive.** No fim, depois de o envio de hoje ser conferido, o
script apaga do Drive os `mii_*.dump.age` com mais de **30 dias** (mude com
`MII_DIAS_NO_DRIVE`, um número de dias). Por rodar só depois da conferência, o
backup de hoje sempre existe; arquivos com outro nome ficam intocados. O
apagamento é definitivo, sem lixeira, porque a lixeira do Drive continua
ocupando espaço. Para ver o que seria apagado antes de confiar, **no servidor**:
`rclone delete mii-drive:mii-backups --min-age 30d --include 'mii_*.dump.age' --dry-run`
(o `--dry-run` só lista). Com o prazo de 30 dias, o Drive guarda um mês de
pontos de restauração, e o aviso do healthchecks cobre o resto.

**O que ainda não existe no backup:** nada do que foi planejado. Resta o
travamento do disco, que não é do script: se o servidor reiniciar, espera a
senha do disco, e é aí que o aviso por silêncio do healthchecks faz falta.

**O teste de adulteração, feito.** Com uma chave descartável, um arquivo de
150 KB cifrado, e uma cópia alterada de cada jeito, o `age -d` abriu o intacto
e **recusou** os outros quatro, todos com código de saída 1: um byte trocado no
meio e no final (`failed to decrypt and authenticate payload chunk, file may
be corrupted or tampered with`), o arquivo cortado, e a chave errada (`no
identity matched any of the recipients`). O achado é o do parágrafo acima: no
byte trocado no meio ele deixou 64 KB abertos no disco antes de falhar. Por
isso o código de saída e o nome `.parcial` importam.

**Uma limitação a saber:** quem invadir o servidor consegue apagar os
backups do Drive (o token está lá). O `drive.file` impede que ele alcance o
resto do Drive, mas não que apague a própria pasta. O Drive guarda as versões
apagadas por um tempo, e um backup manual de vez em quando num pendrive é a
segunda linha de defesa.

## 12. No ar: o domínio, o Cloudflare Tunnel e o HTTPS

Até aqui o Mii só era visto de dentro de casa ou por um endereço temporário.
Este passo põe o Mii num endereço que não muda, com HTTPS, sem abrir nenhuma
porta do roteador.

**O domínio.** Foi registrado no Registro.br (`.com.br`, cerca de R$ 40 por
ano, em nome de uma pessoa física, só com CPF). Dois cuidados: use uma senha
longa e única na conta, com autenticação em dois fatores se ela existir, porque
quem controla o domínio controla para onde o endereço aponta; e saiba que o
**nome do titular e o e-mail do contato técnico são públicos** (o CPF aparece
mascarado, e o endereço, só o país). Consulte o que um registro expõe sem
entrar na conta: `https://rdap.registro.br/domain/SEU-DOMINIO`. O nome do
domínio também é público por outro caminho: todo certificado HTTPS emitido
fica num registro aberto, então não ponha nele nada que identifique a
congregação ou as pessoas.

**O DNS na Cloudflare.** O Cloudflare Tunnel exige que o domínio use os
servidores de nome da Cloudflare, e o plano gratuito basta. Em
`dash.cloudflare.com`, **Add a Site**, o domínio, plano **Free**. Ela mostra dois
servidores de nome (`algo.ns.cloudflare.com`) e lista os registros que
encontrou. Num domínio novo, o Registro.br já cria três registros de e-mail
(um MX nulo, um SPF `-all` e um DMARC `reject`) que **fecham o domínio para
falsificação de remetente**: deixe-os como estão. Depois, no painel do
Registro.br, **Alterar servidores DNS** e troque os dois servidores pelos da
Cloudflare. **Não ligue o DNSSEC ainda.**

**A espera:** um domínio recém-registrado não aceita servidores de nome
externos de imediato. O painel avisa quanto falta (foram cerca de duas horas)
e a troca só é aceita depois disso. Para acompanhar sem o painel:

```
dig +short NS SEU-DOMINIO @1.1.1.1
```

Quando mostrar os dois servidores da Cloudflare, a delegação pegou, e a
Cloudflare passa a zona para **Ativo** (há um botão para verificar na hora).

**O túnel.** No painel da Cloudflare, o túnel é um recurso da **conta**, e não
do domínio: o menu do domínio (o que tem **Back to Domains** no topo) não o
tem. Saia dele, e em **Rede** → **Túneis**: **Criar um túnel**, tipo
**Cloudflared**, um nome, ambiente **Docker**. A tela mostra um comando com o
**token** depois de `--token`; ele é um segredo, e é só ele que se copia. Quem
tem o token pode montar um túnel próprio e receber o tráfego do domínio. No
servidor, guarde-o num arquivo **à parte** do `.env`, sem passar pelo
histórico do shell:

```
cd ~/mii
umask 077
read -rs -p "Cole o token e dê Enter: " T; echo
printf 'TUNNEL_TOKEN=%s\n' "$T" > .env.tunel; unset T
ls -l .env.tunel
```

O arquivo é à parte porque o `.env` inteiro é carregado no container da API:
com o token lá dentro, quem tomasse a API poderia usar o túnel. O Compose de
produção entrega o `.env.tunel` só ao serviço `tunel`, que usa uma versão
**fixa** do `cloudflared`. O `.gitignore` já cobre `.env.*`.

O assistente da Cloudflare só deixa avançar depois que **um conector se
conecta**, e o conector é justamente o serviço `tunel` do Compose. Então
suba-o antes de continuar:

```
git switch main && git pull
docker compose -f docker-compose.producao.yml up -d --build
docker compose -f docker-compose.producao.yml logs --tail 15 tunel
```

O log tem de trazer `Registered tunnel connection` (normalmente quatro
vezes), e a lista de túneis na Cloudflare mostra o túnel **Íntegro**, com a
versão fixada e **Nenhuma rota**. A rota é o que falta: **Adicionar uma rota**
→ **Aplicativo publicado** (as outras opções são para redes privadas e Workers).
Subdomínio em branco para o domínio raiz, ou o que você escolher; **tipo
`HTTP`; URL `http://app:8000`**. O `http://` é obrigatório no campo, e é HTTP e
não HTTPS porque o trecho do `cloudflared` até a API acontece dentro da rede do
Docker, onde a API não tem certificado: o HTTPS do visitante termina na
Cloudflare. A Cloudflare cria sozinha o registro DNS.

**O HTTPS: um redirecionamento que não vem de graça.** Logo depois de
funcionar, `curl -s -o /dev/null -w '%{http_code}' http://SEU-DOMINIO/`
respondeu **200**: o site abria em HTTP puro, sem redirecionar. O login e o
cookie ficam sem proteção nessa conexão, e o HSTS só vale depois de o
navegador ter visitado por HTTPS uma vez. A correção é uma chave:
**SSL/TLS** → **Certificados de borda** → **Sempre usar HTTPS**. A tela
parecida, **Visão geral**, é só o modo de criptografia entre a Cloudflare e a
origem, e **não precisa mudar** com o túnel. **Não ligue o HSTS da
Cloudflare**: o Mii já envia o próprio cabeçalho, e dois só atrapalham.

**Conferir de fora**, sem o navegador, que é o que mais pega surpresa:

```
curl -s -D - -o /dev/null https://SEU-DOMINIO/ | grep -i -E '^(HTTP|strict|content-security|x-)'
for p in /docs /redoc /openapi.json; do curl -s -o /dev/null -w "$p %{http_code} %{content_type}\n" https://SEU-DOMINIO$p; done
curl -s -L -o /dev/null -w 'passos: %{num_redirects} final: %{http_code}\n' http://SEU-DOMINIO/
```

Os cabeçalhos de segurança têm de estar todos lá; `/docs`, `/redoc` e
`/openapi.json` têm de devolver a página do React (`text/html`), e não o
Swagger; e o HTTP tem de dar um único redirecionamento e terminar em 200.

**O console do navegador (F12), depois do login.** Três mensagens apareceram, e
só uma é do Mii:

- `api/eu` com **401**, duas vezes: é a tela perguntando "tem sessão?" ao abrir.
  Esperado.
- **O beacon do Web Analytics da Cloudflare**, bloqueado pelo CSP
  (`script-src 'self'`). A Cloudflare injeta esse script no HTML para
  navegadores reais, e o `curl` não o vê. O CSP faz o que deve, e como o script
  é bloqueado, não coleta nada. Para tirar a linha do console, desligue o Web
  Analytics do domínio; **não afrouxe o CSP**.
- **Catorze violações de `font-src`**: eram de uma extensão do navegador, e não
  do Mii (o CSS e o JS servidos não têm nenhuma fonte). Numa janela anônima,
  onde as extensões ficam desligadas, sumiram.

**O limite de tentativas, atrás do túnel.** É o teste que prova o
`MII_PROXIES_CONFIAVEIS`: com o túnel na frente, toda requisição chega do
container do `cloudflared`, e a API só descobre o visitante lendo o
`X-Forwarded-For`. De um computador, dez logins errados de um e-mail inventado
(o domínio `.invalid` nunca existe, e a conta de verdade não é tocada):

```
for i in $(seq 1 13); do curl -s -o /dev/null -w '%{http_code}\n' -X POST https://SEU-DOMINIO/api/login -H 'Content-Type: application/json' -d '{"email":"teste@exemplo.invalid","senha":"errada"}'; done
```

Saíram dez `401` e, da décima primeira em diante, `429`, com `Retry-After` de
cerca de quinze minutos. Depois, **do celular, no 4G e com o Wi-Fi desligado**
(outro endereço), o login com a conta de verdade **entrou normalmente**. Esse
segundo passo é o que decide: se o celular também fosse recusado, todo o tráfego
do túnel estaria caindo no mesmo balde, e qualquer pessoa trancaria o Mii para
todos errando dez vezes. Enquanto o teste vale, o computador usado fica sem
conseguir entrar por uns quinze minutos; quem já está logado continua.

## Vigiar o site

O backup já avisa quando falha. Falta avisar quando o **Mii cai**. O
`scripts/vigiar-site.sh` pede `https://miiracle.com.br/saude/pronto` a cada 5
minutos, pelo mesmo caminho do usuário (DNS, Cloudflare, túnel, API e banco), e
avisa um segundo *check* do healthchecks.io. Ele exige o JSON `"status":"ok"`, e
não só o código 200, porque o front devolve 200 para qualquer caminho: uma API
morta com o front de pé passaria batida. São duas tentativas, com 15 segundos
de pausa, antes de dar o site como fora.

O alerta chega de dois jeitos. Se a conferência falha, o script avisa `/fail` na
hora. Se o **servidor** cai, perde a internet ou o timer para, ninguém avisa
nada, e o healthchecks alerta pela **falta** do sinal. Um script que morreu não
consegue contar que morreu, e é por isso que o vigia roda no servidor e a
campainha mora fora dele.

**1. No navegador (healthchecks.io):** crie um segundo check, `mii-site`, com
**Period** de 5 minutos e **Grace Time** de 10 minutos. Copie a *ping URL*.

**2. No servidor:** guarde-a ao lado da outra, fora do repositório, e teste:

```
cd ~/mii && git pull
umask 077
read -r -p "Cole a ping URL do mii-site e dê Enter: " URL
printf '%s\n' "$URL" > ~/mii-dados/site.ping-url; unset URL
scripts/vigiar-site.sh
```

Tem de imprimir `Site no ar: https://miiracle.com.br/saude/pronto`, e o check
fica verde.

**3. Agendar, no servidor** (troque `SEU-USUARIO`):

```
sudo tee /etc/systemd/system/mii-vigia.service <<'EOF'
[Unit]
Description=Vigiar o Mii no endereco publico
After=network-online.target

[Service]
Type=oneshot
User=SEU-USUARIO
ExecStart=/home/SEU-USUARIO/mii/scripts/vigiar-site.sh
EOF
sudo tee /etc/systemd/system/mii-vigia.timer <<'EOF'
[Unit]
Description=Vigiar o Mii a cada 5 minutos

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min

[Install]
WantedBy=timers.target
EOF
sudo systemctl daemon-reload
sudo systemctl start mii-vigia.service
journalctl -u mii-vigia.service -n 5 --no-pager
sudo systemctl enable --now mii-vigia.timer
systemctl list-timers mii-vigia.timer --no-pager
```

O `OnUnitActiveSec` conta 5 minutos a partir da **última execução**, e o
`OnBootSec` faz a primeira vir 2 minutos depois do boot, sem esperar.

**Prove os dois alertas.** O de falha: `curl -fsS "$(cat ~/mii-dados/site.ping-url)/fail"`
deixa o check vermelho e manda e-mail; na próxima execução do timer ele volta ao
verde. O de silêncio: `sudo systemctl stop mii-vigia.timer`, espere passar o
prazo (cerca de 15 minutos), confira o e-mail e religue com
`sudo systemctl start mii-vigia.timer`.

**O que isto não vê.** O vigia roda dentro de casa, então enxerga o site como o
servidor o enxerga. Um problema só da internet de fora (um provedor que não
resolve o domínio, por exemplo) passaria. Para esse caso seria preciso um
monitor externo, e por ora não vale o custo de mais um serviço.

## Vigiar o disco

O que enche o disco do servidor, devagar e sem barulho, são as imagens e camadas
do Docker, o banco, os logs e os backups locais. Um disco cheio faz o PostgreSQL
parar de escrever e derruba o Mii inteiro, e só se descobre quando já aconteceu.
O `scripts/vigiar-disco.sh` confere o uso do disco **de hora em hora** e avisa
um terceiro check do healthchecks.io quando passa de **80%** (mude com
`MII_LIMITE_DO_DISCO`). Ele olha a raiz, a pasta do Docker e a pasta de dados do
Mii, e vale o pior uso entre elas. Como o vigia do site, ele avisa `/fail` com a
mensagem quando passa do limite (o e-mail já diz qual disco e quanto), e o
silêncio alerta pela falta do sinal.

**1. No navegador (healthchecks.io):** crie um terceiro check, `mii-disco`, com
**Period** de 1 hora e **Grace Time** de 2 horas. Copie a *ping URL*.

**2. No servidor:** guarde-a ao lado das outras, fora do repositório, e teste:

```
cd ~/mii && git pull
umask 077
read -r -p "Cole a ping URL do mii-disco e dê Enter: " URL
printf '%s\n' "$URL" > ~/mii-dados/disco.ping-url; unset URL
scripts/vigiar-disco.sh
```

Tem de imprimir `Disco ok (limite 80%)` com o uso de cada caminho, e o check fica
verde. Se um caminho aparecer a mais ou a menos do que você espera, é o `df`
dizendo em qual disco ele mora.

**3. Agendar, no servidor** (troque `SEU-USUARIO`):

```
sudo tee /etc/systemd/system/mii-disco.service <<'EOF'
[Unit]
Description=Vigiar o disco do servidor do Mii

[Service]
Type=oneshot
User=SEU-USUARIO
ExecStart=/home/SEU-USUARIO/mii/scripts/vigiar-disco.sh
EOF
sudo tee /etc/systemd/system/mii-disco.timer <<'EOF'
[Unit]
Description=Vigiar o disco do Mii de hora em hora

[Timer]
OnBootSec=5min
OnUnitActiveSec=1h

[Install]
WantedBy=timers.target
EOF
sudo systemctl daemon-reload
sudo systemctl start mii-disco.service
journalctl -u mii-disco.service -n 5 --no-pager
sudo systemctl enable --now mii-disco.timer
systemctl list-timers mii-disco.timer --no-pager
```

**Prove o alerta de falha** sem esperar o disco encher, baixando o limite só
nesta execução: `MII_LIMITE_DO_DISCO=1 scripts/vigiar-disco.sh`. Tem de sair
`Disco CHEIO`, o check fica vermelho e chega e-mail; na próxima execução do
timer volta ao verde.

**Quando o alerta chegar de verdade**, o que olhar, nesta ordem: `df -h` para
ver qual disco encheu; `docker system df` para ver o quanto é do Docker;
`docker image prune` para apagar imagens antigas que nenhum container usa (a
cada deploy fica uma versão para trás); e `du -sh ~/mii-dados/*` para o que é
de backup local, que o script de backup já limpa depois de 7 dias.

**O que ainda falta depois de estar no ar:**

- **O DNSSEC e o reinício do servidor: feitos em 06/10/2026.** O DNSSEC ficou
  ativo (a Cloudflare mostrou "protegido"); o Registro.br pede só a **Keytag** e o
  **Digest**, e deduz o resto. Se um dia for preciso desfazer, remova **primeiro**
  o DS no Registro.br e só depois desative na Cloudflare; o inverso deixa um DS
  apontando para chaves que já não existem. No reinício, com a senha do disco
  digitada, o banco, a API, o túnel e o timer voltaram sozinhos.
- Conferir o primeiro **backup automático** (passo 11).
- Desligar o **Web Analytics** da Cloudflare, e ligar o monitoramento de
  **transparência de certificado**, que avisa por e-mail quando alguém emite um
  certificado para o domínio.

## O aviso da véspera

Às 20h, o Mii avisa no celular de cada dirigente qual território ele dirige no dia
seguinte (ADR 0019). O aviso é Web Push, sem serviço pago: o próprio servidor
manda, pelo serviço de notificação do Google (Android) ou da Apple (iPhone). Faça
estes passos **depois** do deploy da versão que traz o aviso, porque é a migração
que cria as tabelas.

**1. As chaves, no servidor Mii.** O Mii se identifica para os serviços de
notificação com um par de chaves, gerado uma vez só. A privada assina cada envio
e nunca sai do servidor; a pública vai para o celular quando o dirigente ativa o
aviso. Troque `SEU-EMAIL` por um e-mail seu. É o contato que os serviços usam se
o Mii abusar.

```
cd ~/mii
echo >> .env
docker compose -f docker-compose.producao.yml run --rm --no-deps app \
  python -m app.avisos chaves >> .env
echo 'MII_VAPID_CONTATO=mailto:SEU-EMAIL' >> .env
grep -c MII_VAPID .env
docker compose -f docker-compose.producao.yml up -d
```

O `grep` tem de responder `3`, e o `up -d` recria o container com as variáveis
novas. **Trocar as chaves depois invalida todas as inscrições**: cada celular
teria de ativar o aviso de novo.

**2. No celular.** Abra `miiracle.com.br`, entre e vá em **Meu campo**, que só
aparece para quem tem a marca de dirigente. No fim da tela, toque em **Receber
aviso na véspera** e aceite a permissão.

No **iPhone**, antes disso: toque em Compartilhar, depois em **Adicionar à Tela de
Início**, e abra o Mii pelo ícone. Fora disso, o iPhone não recebe notificação de
site; é regra da Apple, a partir do iOS 16.4.

**3. No navegador (healthchecks.io):** crie o check `mii-aviso`, com **Period** de
1 dia e **Grace Time** de 2 horas. Copie a *ping URL*.

**4. No servidor Mii**, guarde a URL e teste com uma data em que você dirige
(troque `AAAA-MM-DD`). Com data explícita, o comando manda a qualquer hora:

```
cd ~/mii
umask 077
read -r -p "Cole a ping URL do mii-aviso e dê Enter: " URL
printf '%s\n' "$URL" > ~/mii-dados/aviso.ping-url; unset URL
COMPOSE_FILE=docker-compose.producao.yml scripts/avisar-vespera.sh --data AAAA-MM-DD
```

Tem de imprimir `AAAA-MM-DD: 1 avisado(s), 0 sem entrega, 0 inscrição(ões)
removida(s), 0 sem aviso ativado.`. A notificação chega no celular e o check fica verde.

Rodar de novo com a mesma data responde `0 avisado(s)`: o Mii guarda quem já foi
avisado e não repete. Se a resposta for `0 avisado(s)` logo na primeira vez,
confira em Meu campo se a data mostra você dirigindo.

**Sem nenhuma data em que você dirige?** Ponha-se como dirigente de uma data no
Calendário (aba da tela Território), num dia que tem campo, e teste com ela.
Depois, desfaça as duas coisas: tire você do Calendário e apague o "já avisado"
daquela data. Sem apagar, se um dia você dirigir de verdade nela, o aviso não
sairia:

```
docker compose -f docker-compose.producao.yml exec db \
  psql -U mii -d mii -c "DELETE FROM aviso_enviado WHERE data = 'AAAA-MM-DD';"
```

**5. Agendar, no servidor Mii.** Os comandos usam `$USER` e `$HOME`, que o shell
troca pelo seu usuário e pela sua pasta. Por isso o `FIM` vai **sem aspas**: com
aspas, o shell não troca nada. O `umask 022` desfaz o `umask 077` do passo 4. Sem
ele, os arquivos nascem legíveis só pelo root (o systemd funcionaria igual, mas o
`cat` para conferir daria `Permission denied`).

O **fuso vai escrito no próprio timer** (`America/Sao_Paulo`). O servidor está em
UTC (`timedatectl` mostra `Etc/UTC`), e um `20:00:00` sem fuso dispararia às 17h
de Brasília. Mudar o fuso do servidor inteiro deslocaria os outros timers (o
backup das 03h30, por exemplo); escrever no timer muda só o que precisa.

```
umask 022
systemd-analyze calendar "*-*-* 20:00:00 America/Sao_Paulo"
sudo tee /etc/systemd/system/mii-aviso.service <<FIM
[Unit]
Description=Aviso da vespera do Mii
After=docker.service

[Service]
Type=oneshot
User=$USER
WorkingDirectory=$HOME/mii
Environment=COMPOSE_FILE=docker-compose.producao.yml
ExecStart=$HOME/mii/scripts/avisar-vespera.sh
FIM
sudo tee /etc/systemd/system/mii-aviso.timer <<FIM
[Unit]
Description=Aviso da vespera do Mii, todo dia as 20h de Brasilia

[Timer]
OnCalendar=*-*-* 20:00:00 America/Sao_Paulo
Persistent=true

[Install]
WantedBy=timers.target
FIM
sudo systemctl daemon-reload
sudo systemctl enable --now mii-aviso.timer
systemctl list-timers mii-aviso.timer --no-pager --full
```

O `systemd-analyze calendar` mostra, antes de gravar qualquer coisa, como o
systemd entende o horário: o próximo disparo tem de ser às 23:00 UTC. O primeiro
`tee` mostra o arquivo já com o seu usuário e os caminhos preenchidos; confira ali
que `User=` não ficou vazio nem `root`. O `list-timers --full` mostra a próxima
execução às `23:00:00 UTC`.

Logo depois de ligar, a coluna LAST pode aparecer preenchida sem que o serviço
tenha rodado: é o momento em que o timer foi ligado. Para saber se o aviso rodou
de fato, e o que ele imprimiu, use o journal **com `sudo`**. Sem `sudo`, o seu
usuário não lê o journal do sistema, e a resposta é um enganoso `-- No entries --`:

```
sudo journalctl -u mii-aviso.service -n 10 --no-pager
```

O `Persistent=true` faz o aviso sair ao ligar o notebook, se ele estava desligado
às 20h. Mesmo assim, o comando só manda entre 18h e 23h de Brasília, para não
acordar ninguém quando o notebook liga de madrugada.

**Quando o check ficar vermelho**, o e-mail traz a saída do comando:

- `Aviso desligado`: faltam as chaves no `.env` (volte ao passo 1).
- `N sem entrega`: um serviço de notificação recusou o envio. O motivo está em
  `docker compose -f docker-compose.producao.yml logs app`.
- `inscrição(ões) removida(s)`: o celular desinstalou o Mii ou tirou a
  permissão. Não é erro; aquele dirigente só precisa ativar o aviso de novo.

O check **verde** também merece um olhar de vez em quando. `N sem aviso ativado`
conta quem dirige na data mas não tem aparelho inscrito (ou está com a conta
desativada): o Mii o pula sem erro, porque não há conserto a fazer no servidor.
Se toda noite aparece `0 avisado(s)` com `1 sem aviso ativado`, nenhum aviso está
saindo, e é o dirigente que precisa ativá-lo em Meu campo, no celular.

## A enquete do campo

No dia do campo, o Mii pergunta ao dirigente, por notificação, como foi: se o
território terminou, se continua ou se não houve campo (ADR 0020). A hora da
pergunta é cadastro: em **Cadastro do campo > Dias de campo**, cada dia tem o
campo **Enquete às** (padrão 12h; o sábado e o domingo, que saem à tarde,
costumam ser 20h). Os passos abaixo repetem os do aviso da véspera, e usam o mesmo
Web Push: quem já ativou o aviso no celular não precisa fazer nada de novo.
Faça-os **depois** do deploy da versão que traz a enquete, porque é a migração que
cria a tabela das respostas.

**1. No navegador (healthchecks.io):** crie o check `mii-enquete`, com **Period**
de 1 hora e **Grace Time** de 30 minutos, porque o timer roda de hora em hora.
Copie a *ping URL*.

**2. No servidor Mii**, guarde a URL e teste. Com data e hora explícitas, o comando
manda a qualquer momento: use uma data em que você dirige e tem território em
mãos, e a hora que o dia tem em "Enquete às" (troque `AAAA-MM-DD` e `12`):

```
cd ~/mii
umask 077
read -r -p "Cole a ping URL do mii-enquete e dê Enter: " URL
printf '%s\n' "$URL" > ~/mii-dados/enquete.ping-url; unset URL
COMPOSE_FILE=docker-compose.producao.yml scripts/avisar-enquete.sh --data AAAA-MM-DD --hora 12
```

Tem de imprimir `enquete: 1 avisado(s), 0 sem entrega, 0 inscrição(ões)
removida(s), 0 sem aviso ativado.`, e a notificação "Como foi o campo de hoje?" chega no celular. Rodar
de novo responde `0 avisado(s)`: o Mii guarda quem já foi avisado da enquete
daquela data. `0 avisado(s)` logo na primeira vez quer dizer que não há o que
perguntar: a hora não é a do dia, o território não está em mãos nessa data, você
não dirige nela ou já respondeu. Depois do teste, apague o "já avisado" para o dia
de verdade (e a resposta, se você a deu):

```
docker compose -f docker-compose.producao.yml exec db \
  psql -U mii -d mii -c "DELETE FROM aviso_enviado WHERE data = 'AAAA-MM-DD' AND tipo = 'enquete';"
```

**3. Agendar, no servidor Mii.** Como no aviso da véspera, o `FIM` vai **sem
aspas** (para o shell trocar `$USER` e `$HOME`), o `umask 022` desfaz o `077` do
passo anterior, e o fuso vai escrito no próprio timer, porque o servidor está em
UTC:

```
umask 022
systemd-analyze calendar "*-*-* *:00:00 America/Sao_Paulo"
sudo tee /etc/systemd/system/mii-enquete.service <<FIM
[Unit]
Description=Enquete do campo do Mii
After=docker.service

[Service]
Type=oneshot
User=$USER
WorkingDirectory=$HOME/mii
Environment=COMPOSE_FILE=docker-compose.producao.yml
ExecStart=$HOME/mii/scripts/avisar-enquete.sh
FIM
sudo tee /etc/systemd/system/mii-enquete.timer <<FIM
[Unit]
Description=Enquete do campo do Mii, de hora em hora

[Timer]
OnCalendar=*-*-* *:00:00 America/Sao_Paulo
Persistent=true

[Install]
WantedBy=timers.target
FIM
sudo systemctl daemon-reload
sudo systemctl enable --now mii-enquete.timer
systemctl list-timers mii-enquete.timer --no-pager --full
```

Sem argumentos, o comando manda a enquete cuja hora cadastrada é a de agora ou
das duas horas anteriores: se o notebook estava desligado ao meio-dia e ligou às
13h, a enquete das 12h ainda sai; ligado de madrugada, não acorda ninguém. Para
ver o que ele imprimiu a cada hora (use `sudo`; sem ele, o journal do sistema
responde um enganoso `-- No entries --`):

```
sudo journalctl -u mii-enquete.service -n 10 --no-pager
```

A maioria das horas imprime `enquete: 0 avisado(s)...`, e é o certo: só há
enquete na hora do dia de campo. Quando o check ficar vermelho, o e-mail traz a
saída do comando, e valem as mesmas causas do aviso da véspera.

## Subir uma versão nova

A cada versão do Mii que chega à `main`, o servidor se atualiza com **um
comando**, que faz tudo na ordem certa. No servidor (`ssh mii-server`), ou do
notebook de trabalho, sem guardar nada nele:

```
ssh mii-server '~/mii/scripts/deploy.sh --sim'
```

Sem o `--sim`, e com terminal, ele **pergunta** antes de aplicar uma migração
nova. Sem terminal (como no `ssh` acima) e com migração por aplicar, ele se recusa
a seguir sem o `--sim`, para uma migração nunca ser aplicada às cegas.

O que ele faz, e o motivo de cada passo:

1. **Confere** que o servidor está na `main` e sem alteração local.
2. **Faz o backup, conferido, antes de mexer em qualquer coisa**, e para tudo se
   falhar. O backup é a única volta de uma migração. Roda direto, e não por
   `systemctl`, porque o `sudo` não funciona num `ssh` sem terminal.
3. **`git pull --ff-only`**: só avança, nunca mistura. Em seguida o script se
   re-executa: o `pull` pode trocar o próprio arquivo, e o bash lê um script aos
   poucos.
4. **Reconstrói a imagem da migração.** O `up --build` **não** a reconstrói, e sem
   isto o `upgrade head` roda as migrações de antes do `pull`, não acha nada novo e
   termina **sem erro**: a tabela nova nunca nasce. Foi assim que a versão do campo
   sem rodada (07/10/2026) subiu com o banco ainda na versão anterior, e o erro só
   apareceu na tela, como "Não foi possível carregar os dias de campo".
5. **Aplica a migração** e exige que o banco termine no `(head)`. A migração vem
   **antes** do `up`, porque a API nova consulta tabelas que a velha não conhecia.
6. **Sobe a API e o front**, espera o app ficar saudável e pede `/saude/pronto`
   pelo **endereço público**, o caminho que o usuário faz.

Termina com `DEPLOY OK`, o commit, a versão do banco e o nome do backup de antes.
Se parar no meio, a mensagem `DEPLOY INTERROMPIDO` diz por quê. Depois, recarregue a
página com Ctrl+Shift+R, para o navegador pegar o front novo.

**Se algo falhar depois de a migração rodar**, não use `alembic downgrade` com
dados novos gravados: ele apaga o que foi gravado no modelo novo. O backup que o
script imprimiu é a volta.

**À mão**, se um dia o script não servir, os mesmos passos são: o backup
(`scripts/backup-para-fora.sh`, com `COMPOSE_FILE=docker-compose.producao.yml`),
`git pull`, `docker compose -f docker-compose.producao.yml build migracao`,
`run --rm migracao`, `run --rm migracao alembic current` (tem de terminar em
`(head)`) e só então `up -d --build`.

## Quando mudar de casa

O dono vai se mudar na virada do ano, e a boa notícia é que o Mii quase
não percebe. O Tunnel é aberto **pelo notebook, de dentro para fora**:
na casa nova, ele liga, acha a internet e reabre o túnel sozinho. A
Cloudflare não guarda o endereço da casa, e por isso o domínio, o HTTPS e
o código não mudam. Se o Mii dependesse de uma porta aberta no roteador,
a mudança exigiria reconfigurar o roteador novo e o DNS. Com o Tunnel, não.

O que muda é só a rede **de dentro** de casa:

- **O endereço do notebook na rede local.** O roteador é outro, e o
  endereço também. Refaça a reserva de DHCP no roteador novo (passo 3) e
  use o endereço novo no SSH.
- **A regra do firewall que libera o SSH** (passo 8). Ela permite só a
  faixa da rede antiga. Se o roteador novo usar outra faixa (de
  `192.168.0.0/24` para `192.168.1.0/24`, por exemplo), o SSH fica
  bloqueado: o Mii continua no ar, mas administrar o notebook só pelo
  teclado dele, até a regra ser trocada. Se a faixa nova já for conhecida,
  dá para acrescentá-la antes de desmontar, com o mesmo `sudo ufw allow`
  do passo 8; na casa nova, apague a antiga com `sudo ufw status numbered`
  e `sudo ufw delete` seguido do número dela.
- **O Wi-Fi**, se o notebook não estiver no cabo: o nome e a senha da
  rede nova.

**No dia:**

- **Faça um backup antes de desligar.** Um notebook em mudança é um
  notebook que pode cair.
- **Evite a semana em que a escala é montada.** O Mii fica fora do ar
  enquanto o notebook estiver na caixa.
- **Desligue pelo sistema** (`sudo poweroff`), e não arrancando da
  tomada: um desligamento no meio de uma escrita é o jeito de corromper
  o banco.
- **Na casa nova, digite a senha do disco** na primeira vez que ligar.
- **Confira:** `ip -brief address` para o endereço novo, e o Mii pelo
  domínio, de fora de casa (pelo celular sem o Wi-Fi, por exemplo).

## O que vem depois

Estes passos já são parte do item 8 do roteiro, e serão feitos junto,
com o capítulo de cada um:

1. **O Mii no notebook, só na rede de casa.** Feito: é o passo 9 acima,
   com o Compose de produção e o acesso por túnel SSH.
2. **Um teste com Quick Tunnel.** Feito: é o passo 10 acima. O teste do
   limite de tentativas, que fecha a conferência do `MII_PROXIES_CONFIAVEIS`,
   foi feito já pelo túnel definitivo (passo 12).
3. **O backup, com a restauração testada** (item 10). Feito: é o passo 11
   acima, com a cópia criptografada no Drive e a restauração provada a partir
   dele. O aviso de falha e a limpeza do Drive também estão feitos.
4. **O domínio e o Tunnel definitivo.** Feito: é o passo 12 acima. O
   `cloudflared` roda como serviço do Compose, e o Mii tem um endereço que não
   muda. O teste do limite de tentativas pelo túnel passou.
5. **Os dados reais.** Copiados para o servidor (dump do banco do computador,
   restaurado numa transação só e conferido por contagem de linhas). Falta a
   conferência do primeiro backup automático antes de o Mii ser a única cópia.
