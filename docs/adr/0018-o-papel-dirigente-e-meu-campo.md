# ADR 0018 — O papel dirigente e o Meu campo

**Estado:** aceita · **Data:** 07/10/2026 · **Usa** o
[ADR 0017](0017-a-conta-e-de-uma-pessoa.md) (a conta é de uma pessoa), o
[ADR 0014](0014-escala-do-campo.md) (a escala) e o
[ADR 0015](0015-a-visita-vem-dos-eventos.md) (a visita)

## Contexto

Os dirigentes do campo vão entrar no Mii para ver o território que vão trabalhar, e mais
adiante receber um aviso na véspera. Eles não precisam da reunião, do cadastro das irmãs nem
do campo inteiro, e não devem ver isso: é dado pessoal de terceiros, e quanto menos gente vê,
menos se expõe.

Ao mesmo tempo, quem administra o Mii ou cuida do território também pode dirigir. O dono
deixou claro que essa pessoa continua vendo tudo **e** tem as próprias saídas, como qualquer
dirigente.

## Decisão

**Ser dirigente e o papel da conta são eixos independentes.**

- **A marca de dirigente é da pessoa** (`pessoa.dirigente` ou `pessoa.superintendente`). Ela
  decide quem tem "Meu campo": qualquer conta cuja pessoa dirige ganha a entrada, seja qual
  for o papel.
- **O papel `dirigente` é da conta.** Ele vê só "Meu campo" e é dado apenas a quem tem a
  marca, no convite e na troca de papel em Usuários. Sem a marca, a conta não veria nada.

**Meu campo** (`GET /api/meu-campo`) mostra as saídas que a pessoa dirige nesta semana e na
seguinte, com o território de cada uma e a foto. A regra de quem dirige é a mesma da
Mensagem de segunda, nesta ordem: a visita (o superintendente), a escala do Calendário, os
dirigentes fixos do dia e, por fim, ninguém. A regra foi escrita **em Python**
(`api/app/meu_campo.py`), com funções puras e testes. Antes ela só existia no front. O
território de uma saída é o que estava em mãos naquele dia, então o que continua de uma
semana para a outra aparece nas duas. O dia de hoje é o de São Paulo, nunca o
`CURRENT_DATE` do banco, que está em UTC.

**A trava de leitura inverte o padrão.** Antes, toda rota de leitura aceitava qualquer
sessão. Agora o `usuario_atual`, que essas rotas já usavam, **recusa o `dirigente`** (403).
Uma dependência nova, `qualquer_sessao`, aceita todos os papéis e serve só onde o dirigente
precisa:

- `GET /api/eu`;
- `GET /api/meu-campo`;
- a foto de um território (`GET /api/territorios/{id}/foto`). Para o dirigente, só a dos
  territórios dele; a dos outros responde como a que não existe (404).

Assim, uma rota de leitura escrita amanhã já nasce fechada para ele. Um teste estrutural
fixa a lista exata do que o dirigente alcança, e abrir uma rota nova para ele muda essa
lista de propósito.

O `/api/eu` passa a dizer `dirigente: bool`, para o front mostrar ou não a entrada. É um
booleano; ele continua sem id e sem e-mail.

## Alternativas descartadas

- **Pendurar a trava em cada roteador** (`include_router(..., dependencies=...)`). Funciona
  hoje, mas um roteador novo que esquecesse a trava ficaria aberto ao dirigente sem ninguém
  notar. Falharia aberto.
- **Usar o papel `consulta` para o dirigente.** Ele veria a reunião e o cadastro inteiro,
  que não são dele.
- **Ligar "Meu campo" ao papel, e não à marca.** O administrador que dirige ficaria sem as
  próprias saídas, ou precisaria de duas contas.

## O que fica para depois

A Mensagem de segunda continua montando a regra no front. Trocá-la para ler o servidor
tiraria a duplicação. Não foi feito aqui, para não mexer numa tela que está em uso sem que o
dono tenha pedido.
