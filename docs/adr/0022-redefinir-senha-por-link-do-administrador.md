# ADR 0022 — Redefinir a senha por um link que o administrador gera

**Estado:** aceita · **Data:** 13/10/2026 · **Usa** o
[ADR 0017](0017-a-conta-e-de-uma-pessoa.md) (o convite e a conta da pessoa) e
**revisita** o [ADR 0003](0003-autenticacao-escrita-a-mao.md) e o
[ADR 0006](0006-autenticacao-a-mao-reavaliada-e-mantida.md) (a autenticação à mão)

## Contexto

Quem esquece a senha ficava sem acesso. Não havia troca de senha, nem pela própria
pessoa nem pelo administrador: só existia o helper `usuarios.trocar_senha`, sem rota. O
Mii não manda e-mail, e o "Esqueci minha senha" clássico depende de um serviço de envio
que caiba em plano gratuito, o que continua no radar.

O dono escolheu o caminho que não precisa de e-mail: **o administrador gera um link de
nova senha na página da pessoa e o manda pelo WhatsApp**, do mesmo jeito que já faz com o
convite.

## Decisão

**Uma tabela própria, `redefinicao_senha`, com o mesmo desenho do convite.** O token tem
256 bits sorteados (`secrets.token_urlsafe(32)`), o banco guarda só o SHA-256, e usar o
link é uma transação só (`SELECT … FOR UPDATE`, marca `usado_em`, troca a senha). Não é um
`tipo` dentro de `convite` porque o convite carrega `papel`, `pessoa_id`, `falhas` e a regra
"pessoa ainda sem conta", e nada disso vale aqui: misturar faria o `_VALIDO` de um vazar
para o outro.

**Gerar o link não toca na senha.** A senha antiga vale até o link ser usado. Se gerar já
a invalidasse, um link gerado por engano, ou nunca aberto, trancaria a pessoa.

**O link vale 24 horas, e só o mais novo da conta vale.** O convite vale 7 dias, mas este
link troca a senha de uma conta que já existe, e um link esquecido numa conversa vale mais
para quem o achar. Gerar outro invalida o anterior (a consulta exige que não haja
redefinição mais nova da mesma conta). Só conta **ativa** recebe link, e desativar a conta
depois o inutiliza.

**Usar o link derruba todas as sessões e não abre nenhuma.** A troca grava
`senha_hash` e `senha_alterada_em` no mesmo comando (o que `trocar_senha` já fazia), o que
derruba as sessões criadas antes; `sessoes.revogar_todas` reforça de forma explícita. Não
se faz login ali dentro: a pessoa vai ao login. Isso também evita a armadilha de `now()`
documentada em `usuarios.trocar_senha` (sessão criada na mesma transação da troca nasce
morta).

**As rotas.** `POST /api/usuarios/{id}/redefinicao` é só do administrador, com CSRF.
`GET /api/redefinicoes/{token}` e `POST /api/redefinicoes/usar` são públicas: o GET devolve
só o primeiro nome, e o POST confere o token **antes** do Argon2 e usa o mesmo semáforo de
vagas do login, para token inventado não custar 19 MiB. Link inexistente, usado, expirado
ou substituído recebe sempre o mesmo 404 `redefinicao_invalida`. Não há contador de falhas
como no convite: ele existe por causa do e-mail em uso, e aqui não há nada a adivinhar além
de um token de 256 bits.

**A cláusula dos ADRs 0003 e 0006 não dispara.** Eles mandam reavaliar a autenticação à
mão se entrar recuperação de senha **por e-mail**. Esta recuperação é por um canal que o
administrador controla, e o login continua escrito à mão.

## Consequências

- Quem esquece a senha depende do administrador. Para o tamanho atual do Mii, é o que se
  quer; o self-service continua sendo o item "Esqueci minha senha" do radar, e quando
  vier, reaproveita a tabela e as consultas.
- O administrador que perder a própria senha não tem a quem pedir o link. A saída é a
  mesma de antes: outro administrador, ou o comando em `criar_usuario` no servidor.
- O link aparece uma vez só na tela. Se a pessoa o perder, gera-se outro.
- A tela do link (`/nova-senha/:token`) só existe para quem **não** está logado, como a do
  convite: quem abre o link com uma sessão aberta cai no app, e basta sair antes.
- Uma migração, com `downgrade`: `a4d7c1e8f053`.
