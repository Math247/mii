# ADR 0009 — Hospedagem num notebook em casa, exposto pelo Cloudflare Tunnel

**Estado:** aceita, implementação a começar · **Data:** 30/09/2026 ·
**Substitui:** [ADR 0007](0007-hospedagem-render-e-neon.md)

## Contexto

O [ADR 0007](0007-hospedagem-render-e-neon.md) escolheu o Render para a
aplicação e o Neon para o banco, e deixou a implementação adiada. Três
fatos novos, todos de 30/09/2026, pedem que a decisão seja revista antes
de ela ser implementada.

**O dono tem um notebook parado**, com SSD e 16 GB de memória, e propôs
usá-lo como servidor. É, na prática, o que um EC2 da AWS é: um computador
ligado o tempo todo, só que na casa dele, e não num data center.

**O objetivo declarado do projeto é aprender DevOps.** No Render, quase
tudo o que a área faz — preparar o servidor, a rede, o TLS, o deploy, o
backup e o monitoramento — fica escondido atrás do painel. Num servidor
próprio, cada uma dessas coisas passa pelas mãos de quem opera.

**A Cloudflare foi pesquisada, a pedido do dono**, e dela ficou uma peça
que resolve o problema mais difícil de hospedar em casa: pôr o serviço na
internet sem abrir porta no roteador. Detalhes em "Alternativas".

As restrições do 0007 continuam valendo: **origem única**
([ADR 0002](0002-front-react-mesma-origem.md)), porque a sessão vive num
cookie `httpOnly` com `Secure`, que exige HTTPS; e **processo
persistente**, porque o pool de conexões e o semáforo do Argon2 dependem
disso.

## Decisão

**O Mii roda num notebook em casa, com Ubuntu Server e Docker Compose, e é
exposto à internet pelo Cloudflare Tunnel, num domínio próprio.**

- **O sistema operacional é o Ubuntu Server, na versão LTS mais recente.**
  Sem interface gráfica: o notebook vira um servidor, e tudo o que ele roda
  é o que o Mii precisa.
- **A aplicação e o banco rodam no mesmo Docker Compose** que já existe,
  numa variante de produção. O PostgreSQL de produção é o **mesmo** do
  desenvolvimento, na mesma versão e na mesma imagem. Não há diferença
  entre o banco em que os testes rodam e o banco em que os dados moram.
- **O Cloudflare Tunnel publica o serviço.** Um programa pequeno no
  notebook, o `cloudflared`, abre uma conexão **de dentro para fora** até a
  Cloudflare, e a Cloudflare entrega o site no domínio, com HTTPS. Nenhuma
  porta do roteador fica aberta, e o notebook não precisa de IP fixo.
- **O domínio fica no DNS da Cloudflare** (plano gratuito), que é o que o
  Tunnel exige para um endereço permanente. Qual domínio, e onde
  registrá-lo, fica para o dono escolher.

## Consequências

**Aceitas:**

- **O Mii fica no ar só enquanto a casa tem luz e internet.** A bateria do
  notebook segura as quedas curtas de energia; uma queda longa, ou a
  internet fora, tira o sistema do ar. Para um uso semanal, de uma pessoa,
  é aceitável.
- **O backup deixa de ser um item e vira condição.** Um SSD que morre leva
  o histórico junto, e não há provedor para recorrer. **Os dados reais só
  vão para o notebook depois que houver backup fora de casa, com a
  restauração testada** — o item 10 do roteiro deixa de ser o último e
  passa a ser pré-requisito do primeiro uso real.
- **Os nomes das irmãs passam a morar num computador numa casa.** A
  mitigação é tripla: nenhuma porta aberta (pelo Tunnel), o disco
  criptografado e o sistema com atualizações de segurança automáticas. O
  acesso para administrar é por SSH, com chave, e só pela rede de casa.
- **A Cloudflare vê o tráfego.** O HTTPS do visitante termina nos
  servidores da Cloudflare, e o trecho até o notebook segue por dentro do
  túnel. Na prática, a Cloudflare enxerga as páginas do Mii, com os nomes.
  É o mesmo nível de confiança que qualquer hospedagem exige — o Render e
  o Neon também veriam os dados —, mas precisa estar escrito, porque os
  nomes são dados de terceiros.
- **Disco criptografado e religar sozinho brigam.** Com a criptografia
  padrão do instalador, a senha do disco é pedida a cada vez que o
  notebook liga, e depois de uma queda longa o Mii só volta quando alguém
  digitar a senha no próprio notebook. **O dono escolheu criptografar**
  (30/09/2026); o raciocínio está no guia de preparação.
- **O domínio é o único custo**, na casa de dezenas de reais por ano. É a
  primeira exceção à regra "só ferramenta gratuita" do `CLAUDE.md`, e a
  regra precisa ser atualizada quando o dono escolher o domínio.
- **A manutenção do sistema operacional passa a ser do dono.** Atualizar,
  olhar o disco, trocar a bateria um dia.

**Obtidas:**

- **Sem cold start.** O Render dormia depois de 15 minutos e levava cerca
  de um minuto para acordar; o notebook fica acordado.
- **O banco de produção é igual ao de desenvolvimento.** Nenhuma
  diferença de versão, de extensão ou de comportamento entre os dois.
- **Nenhuma defesa da Fase 3 precisa ser revista.** O processo é
  persistente, e o pool e o semáforo continuam fazendo o que fazem.
- **O aprendizado que o projeto existe para dar:** servidor Linux, rede,
  TLS, deploy, backup e monitoramento, sem painel no meio.
- **Mudar de casa não muda a configuração.** O túnel é aberto pelo
  notebook, de dentro para fora, e a Cloudflare não guarda o endereço da
  casa: o domínio e o HTTPS continuam iguais. Muda só a rede local, e o
  guia tem uma seção para isso. O dono vai se mudar na virada do ano.
- **A saída continua barata.** Tudo roda em container descrito em arquivo
  versionado ([ADR 0001](0001-tudo-em-container.md)); mudar para outro
  servidor, na nuvem ou não, é levar o mesmo Compose.

## O que muda no código

A Fase 4 do roteiro continua com os mesmos três itens, agora aplicados ao
notebook. O que já se sabe que o código vai precisar:

- **Um Compose de produção**, sem o código montado por volume, com as
  imagens de produção e com os serviços voltando sozinhos quando o
  notebook reinicia.
- **O FastAPI servindo o build do front**, papel que hoje é do Vite e que
  já estava anotado como pendência. É isso que mantém a origem única.
- **Os segredos no notebook**, num `.env` que nunca entra no Git, como
  hoje.
- **O deploy**, que pode começar manual (baixar a versão nova e subir o
  Compose) e depois virar automático. Como, fica para a parte.

## Alternativas descartadas

### Render e Neon (o ADR 0007)

Continua sendo uma boa opção, e é o **plano B** se o notebook não der
certo. Deixou de ser a escolha pelo cold start de um minuto e porque
esconde, atrás de um painel, justamente o que o projeto existe para
ensinar.

### Cloudflare Workers com o D1 (SQLite)

O plano gratuito do D1 sobra para o Mii: 5 GB, e 5 milhões de linhas lidas
por dia. O problema é **como se acessa**. O D1 foi feito para ser usado de
dentro de um Worker da Cloudflare; a API por HTTP, que o acessaria de
fora, divide o limite geral da conta (1.200 pedidos a cada 5 minutos) e é
indicada para uso administrativo. O backend teria de virar um Python
Worker — cujo Python não roda o `psycopg` — e o banco deixaria de ser
PostgreSQL. Seriam reescritos o acesso ao banco, as migrações e o que se
usa de propósito, como a trava da semana (`pg_advisory_xact_lock`).
Trabalho grande para trocar uma coisa que funciona por outra que não
ensina nada novo.

### Cloudflare Containers (Workers Paid, US$ 5 por mês)

Roda o mesmo container, dorme quando ninguém usa e acorda em segundos. O
banco continuaria de fora (o container não guarda dados de forma
permanente), e o custo é mensal e sem teto de gasto. Discutido com o dono
em 30/09/2026, antes do notebook entrar na conversa.

### Abrir uma porta no roteador, com DNS dinâmico

É o jeito antigo de hospedar em casa. Expõe o IP da casa na internet,
exige cuidar do certificado TLS à mão e, principalmente, **muitas vezes
nem funciona**: é comum a internet doméstica no Brasil vir atrás de CGNAT,
em que o roteador não tem IP público próprio, e aí não há porta para
abrir. O Tunnel contorna isso, porque a conexão sai de dentro.

### Quick Tunnel, sem domínio

A Cloudflare oferece túneis sem domínio próprio, com um endereço aleatório.
Serve para testar, e vai ser usado assim. Para uso real, não: o endereço
muda, e uma sessão num cookie precisa de um domínio que não muda.

## Revisão

As condições da Cloudflare foram levantadas em **30/09/2026**, e o Tunnel
passou a ser gratuito para todos em julho de 2026. Reconfira antes de
implementar, e reavalie se o plano gratuito mudar. Os números do D1 e da
API também devem ser reconferidos, não copiados.

## Fontes

- [Preços do D1](https://developers.cloudflare.com/d1/platform/pricing/)
- [Limites do plano gratuito do D1 passam a ser aplicados](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/)
- [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/)
- [Perguntas frequentes sobre o Tunnel](https://developers.cloudflare.com/cloudflare-one/faq/cloudflare-tunnels-faq/)
