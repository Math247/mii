# O notebook como servidor: o preparo

Este guia leva o notebook parado de "um computador com Windows, ou vazio"
até "um servidor Linux com Docker, que se administra pela rede de casa".
É o primeiro passo da Fase 4, e a decisão por trás dele está no
[ADR 0009](../adr/0009-hospedagem-no-notebook-com-cloudflare-tunnel.md).

Ele **não** põe o Mii na internet ainda. Isso vem depois, com o domínio e o
Cloudflare Tunnel, e com uma condição que o ADR deixou clara: **os dados
reais só vão para o notebook depois que houver backup fora de casa, com a
restauração testada.**

> **Sobre os comandos daqui.** Eles foram escritos a partir da documentação
> oficial, mas não foram rodados no seu notebook — e versões mudam. Por
> isso cada passo termina com o comando que **confirma** o resultado, e as
> partes que dependem da versão mandam à fonte. É a regra do projeto: não
> copiar configuração de tutorial, perguntar à própria ferramenta. Quando
> um comando daqui divergir do que a ferramenta disser, vale a ferramenta.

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

## 1. Baixar o Ubuntu Server e gravar o pendrive

Baixe o **Ubuntu Server** na versão **LTS mais recente**, em
<https://ubuntu.com/download/server>. LTS quer dizer suporte longo, de
cinco anos de atualizações de segurança: para um servidor, é o que
importa. A versão de todo mês não serve, porque o suporte dela acaba
depressa.

Grave a imagem no pendrive com um programa como o balenaEtcher ou o Rufus,
seguindo o site do próprio programa.

**Por que Server, e não o Ubuntu comum:** o Server vem sem interface
gráfica. Tudo o que roda no notebook passa a ser o que o Mii precisa, e
menos coisa rodando é menos coisa para atualizar e menos coisa para dar
errado.

## 2. Instalar

Dê partida pelo pendrive (a tecla varia com o fabricante: F12, F2, Esc) e
siga o instalador. Os pontos que importam:

- **Rede:** deixe o instalador configurar pelo cabo, por DHCP.
- **Disco:** use o disco inteiro. Aqui mora a **decisão da criptografia**,
  logo abaixo.
- **Usuário:** escolha um nome e uma senha forte. Esta senha é a do
  `sudo`; guarde-a no seu gerenciador de senhas.
- **SSH:** marque **Install OpenSSH server**. É por ele que você vai
  administrar o notebook do seu computador.
- **Pacotes extras** (os *snaps* oferecidos no fim): não marque nenhum. O
  Docker vai ser instalado do jeito oficial, no passo 6, e a versão
  oferecida pelo instalador não é a recomendada.

### A decisão da criptografia do disco

O instalador oferece criptografar o disco (LUKS). Com o disco
criptografado, quem levar o notebook embora não lê nada: nem o banco, nem
o `.env` com as senhas. Como os nomes das irmãs são dados de terceiros,
isso tem peso.

**O custo:** a senha do disco é pedida **a cada vez que o notebook liga**,
na tela do próprio notebook. Depois de uma queda de energia que esgote a
bateria, ou de uma atualização que exija reiniciar, o Mii só volta quando
alguém digitar a senha ali.

As duas escolhas razoáveis:

- **Criptografar (recomendado).** Os dados ficam protegidos se o notebook
  sumir, e o preço é digitar a senha nas raras vezes em que ele desligar
  de verdade. Com a bateria segurando as quedas curtas e uso semanal, isso
  deve acontecer poucas vezes por ano.
- **Não criptografar.** O notebook volta sozinho de qualquer queda, e quem
  levar o notebook leva os dados junto.

> **Decidido pelo dono em 30/09/2026: criptografar.** O guia segue as
> duas opções mesmo assim, para o caso de a escolha ser revista: onde ela
> muda um passo, o passo diz.

**Para conferir depois de instalar:** `lsblk -f` mostra os discos; com a
criptografia ligada, aparece uma partição do tipo `crypto_LUKS`.

## 3. Descobrir o endereço e fixá-lo no roteador

Entre no notebook com o usuário criado e rode:

```
ip -brief address
```

Anote o endereço da interface de rede com fio (algo como `192.168.0.25`).
Depois, no roteador de casa, procure a **reserva de DHCP** (o nome varia:
"endereço fixo", "IP reservado") e reserve esse endereço para o notebook.
Sem isso, o endereço pode mudar a cada reinício, e o SSH do passo 4 vai
bater na porta errada.

Isto é só para a rede de casa. Na internet, quem chega ao Mii é o Tunnel,
que não precisa de endereço nenhum.

## 4. Entrar por SSH, com chave

A partir daqui, você não precisa mais do teclado do notebook. Pode
fechá-lo (depois do passo 5) e administrar tudo do seu computador.

**No seu computador**, crie uma chave, se ainda não tiver:

```
ssh-keygen -t ed25519
```

e copie a parte pública para o notebook:

```
ssh-copy-id seu-usuario@192.168.0.25
```

Teste: `ssh seu-usuario@192.168.0.25` tem de entrar **sem pedir a senha do
usuário** (pode pedir a senha da chave, se você pôs uma).

**Só depois de o teste funcionar**, desligue o login por senha no SSH.
Fazer isso antes é o jeito clássico de se trancar para fora: sem senha e
sem chave, o SSH não deixa ninguém entrar, e aí só com o teclado do
notebook. A configuração fica num arquivo em `/etc/ssh/sshd_config.d/`,
com a linha `PasswordAuthentication no`; confira no `man sshd_config` da
versão instalada. Depois de reiniciar o SSH, confirme:

```
sudo sshd -T | grep -i passwordauthentication
```

tem de responder `passwordauthentication no`.

**Por que chave, e não senha:** uma senha pode ser adivinhada tentando;
uma chave, na prática, não. É a mesma lógica do limite de tentativas do
login do Mii, levada ao extremo.

## 5. Não dormir, e não desligar ao fechar a tampa

Um notebook dorme ao fechar a tampa, e um servidor que dorme não responde.
O comportamento é do `systemd-logind`, configurado em
`/etc/systemd/logind.conf`. As opções que interessam são as da tampa
(`HandleLidSwitch` e a variante com a tomada ligada); o valor `ignore` faz
a tampa não fazer nada. Confira os nomes exatos no `man logind.conf` da
versão instalada antes de editar.

Para confirmar: feche a tampa com uma sessão SSH aberta, espere um minuto
e veja se a sessão continua viva.

**Se a BIOS tiver** uma opção de ligar sozinho quando a energia volta (o
nome varia: "AC Power Recovery", "Power On AC"), ligue-a. Muitos
notebooks não têm, e aí vale saber: se a bateria acabar numa queda longa,
o notebook fica desligado até alguém apertar o botão.

## 6. Instalar o Docker, pelo repositório oficial

Siga a página oficial para o Ubuntu, em
<https://docs.docker.com/engine/install/ubuntu/>, na seção que instala
pelo repositório (`apt`). Não use o Docker do *snap* nem o pacote
`docker.io` da própria distribuição: a página oficial explica por quê, e
o Compose do Mii espera o plugin `docker compose` que vem com a instalação
oficial.

Depois, a página de pós-instalação
(<https://docs.docker.com/engine/install/linux-postinstall/>) mostra como
rodar o Docker sem `sudo` e como ligá-lo junto com o sistema.

Para confirmar:

```
docker run --rm hello-world
docker compose version
```

**Uma armadilha que vale saber desde já:** o Docker **não respeita o
firewall do Ubuntu** (o `ufw`) para as portas que um container publica.
Uma porta publicada como `8000:8000` fica aberta para a rede inteira,
mesmo com o `ufw` dizendo que não. O Compose do Mii já se protege disso,
porque publica as portas só em `127.0.0.1` (o próprio computador), e o
Tunnel vai buscá-las ali. Qualquer porta nova precisa seguir o mesmo
padrão.

## 7. Atualizações de segurança automáticas

O Ubuntu Server costuma vir com as atualizações de segurança automáticas
ligadas, pelo `unattended-upgrades`. Confirme:

```
systemctl status unattended-upgrades
cat /etc/apt/apt.conf.d/20auto-upgrades
```

O segundo tem de mostrar as linhas de atualização com o valor `"1"`.

**O reinício automático**, quando uma atualização exige reiniciar, é uma
opção do mesmo `unattended-upgrades`. Ele conversa com a decisão da
criptografia: **com o disco criptografado, não ligue o reinício
automático**, porque o notebook reiniciaria sozinho e ficaria parado
pedindo a senha do disco. Sem a criptografia, o reinício automático de
madrugada é uma boa escolha.

## 8. Um firewall, para o que não é Docker

Com o Tunnel, nada precisa entrar no notebook vindo da internet. O único
acesso de fora é o seu SSH, e só da rede de casa. O `ufw` fecha o resto:
negar o que entra, permitir o que sai, e abrir o SSH só para a rede local
(por exemplo, `192.168.0.0/24`; use a faixa da sua rede, que aparece no
passo 3). Confira a sintaxe em `man ufw` e, **antes de ligar o firewall**,
permita o SSH, pelo mesmo motivo do passo 4: senão, a sessão cai e não
volta.

Para confirmar: `sudo ufw status verbose`.

## Até aqui

O notebook agora é um servidor: sem tela, acordado, administrado por SSH
com chave, atualizado sozinho, com Docker e com firewall. Ainda não tem o
Mii, e ainda não está na internet.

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
  teclado dele, até a regra ser trocada. Dá para trocá-la antes de
  desmontar, se a faixa nova já for conhecida, ou na casa nova, com o
  notebook aberto.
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

1. **O Mii no notebook, só na rede de casa.** O Compose de produção, com o
   FastAPI servindo o front, rodando no notebook e acessível pelo endereço
   do passo 3.
2. **Um teste com Quick Tunnel.** A Cloudflare dá um endereço aleatório e
   temporário, sem domínio. Serve para ver o Mii pela internet uma vez,
   com dados de teste.
3. **O backup, com a restauração testada** (item 10). É a condição para os
   dados reais irem para o notebook.
4. **O domínio e o Tunnel definitivo.** Com o domínio escolhido e no DNS
   da Cloudflare, o `cloudflared` vira um serviço do sistema, e o Mii
   ganha o endereço que não muda.
5. **Os dados reais**, e o Mii passa a ser usado de verdade.
