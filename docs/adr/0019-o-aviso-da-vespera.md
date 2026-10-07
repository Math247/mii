# ADR 0019 — O aviso da véspera, por Web Push

**Estado:** aceita · **Data:** 07/10/2026 · **Usa** o
[ADR 0018](0018-o-papel-dirigente-e-meu-campo.md) (Meu campo e a regra de quem dirige)

## Contexto

O dono quer que quem dirige o campo receba no celular, na noite anterior, o aviso de
que dirige e qual território vai trabalhar. Isso vale para qualquer dia de campo e para
qualquer papel: o administrador que dirige no sábado também recebe.

As restrições são as de sempre: tudo gratuito, o servidor é um notebook em casa atrás do
Cloudflare Tunnel, e o Mii não vai virar aplicativo de loja. A pesquisa do dono
comparou três caminhos:

- **WebSocket**: só funciona com a página aberta, e o celular derruba a conexão quando a
  tela apaga.
- **App nativo**: teria custo de loja (US$ 25 no Google e US$ 99 por ano na Apple) e uma
  segunda base de código.
- **PWA com Web Push**: gratuito, e chega com o Mii fechado.

## Decisão

**O Mii vira um app instalável (PWA) e manda Web Push do próprio servidor.**

- **O front ganha o mínimo de um PWA**: o manifesto, os ícones e um service worker
  (`front/public/sw.js`). O service worker só mostra a notificação e abre Meu campo no
  toque. **Ele não guarda páginas em cache**: um cache de service worker serve telas
  velhas até alguém lembrar de invalidá-lo, e o Mii não precisa funcionar sem internet.
  A CSP não mudou, porque tudo é da própria origem.
- **A inscrição é por aparelho e por conta.** O dirigente toca em "Receber aviso na
  véspera" em Meu campo, e a permissão é pedida dentro desse toque, nunca ao abrir a
  tela. O navegador se inscreve no serviço de push dele, e o Mii guarda o endereço e as
  chaves em `inscricao_aviso`. Conta desativada não recebe.
- **O envio sai de um comando, e não da API.** `python -m app.avisos vespera` roda às
  20h por um **timer do systemd no host** (`mii-aviso.timer`), como o backup e os
  vigias. Ele calcula quem dirige amanhã com a regra do Meu campo (`meu_campo.do_dia`) e
  manda um aviso por pessoa, com os territórios e a casa.
  - `aviso_enviado` impede repetir o aviso da mesma data.
  - `Persistent=true` faz o aviso sair ao ligar o notebook, se ele estava desligado às
    20h. Mesmo assim, o comando só manda entre 18h e 23h.
  - O healthchecks.io avisa quando algum aviso não chega.
- **Criptografia de biblioteca; o resto, à mão.** `http-ece` cifra a mensagem para o
  navegador (RFC 8291), de modo que o serviço de push a transporta sem conseguir lê-la.
  `py-vapid` assina cada envio com a chave do Mii (RFC 8292), e o serviço só aceita
  envio para inscrição feita com a chave pública correspondente. O POST é montado com
  `urllib`. O `pywebpush`, que faria o mesmo, traria 16 pacotes, entre eles `aiohttp`
  e `requests`.
- **As chaves VAPID ficam no `.env`** (`MII_VAPID_CHAVE_PRIVADA` como `SecretStr`). São
  geradas uma vez, no servidor, por `python -m app.avisos chaves`. Sem elas, o aviso
  fica desligado, e a tela diz isso.

**Contra SSRF.** O endereço da inscrição vem do navegador, e o servidor faz POST nele.
Sem limite, quem tem conta poderia cadastrar um endereço da rede interna (o banco, o
roteador) e fazer o Mii bater lá. Por isso o endereço precisa ser `https`, na porta 443,
sem usuário na URL, e de um serviço de push conhecido: Google, Apple, Mozilla ou
Microsoft. Isso é conferido ao cadastrar e de novo ao enviar. Redirecionamentos não
são seguidos.

**O iPhone** só recebe Web Push com o Mii **adicionado à Tela de Início** e aberto pelo
ícone (iOS 16.4 ou mais novo). A tela explica o caminho quando detecta o iPhone fora
desse modo.

## Alternativas descartadas

- **Agendador dentro da API.** Com mais de um processo do uvicorn, ou num reinício, o
  aviso dispararia duas vezes ou nenhuma. O timer do host já é o padrão do servidor
  (backup, vigias), recupera a execução perdida e avisa o healthchecks.io.
- **WhatsApp.** A integração é paga, e foi o motivo de a parte 17 ter sido adiada.
- **E-mail.** Pediria um serviço de envio e o e-mail de cada dirigente, e chega pior
  que uma notificação.
