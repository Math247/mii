# Caderno de estudo do Mii

Este projeto está sendo reconstruído do zero como estudo prático de Full
Stack e DevOps. Cada parte do roteiro vira um capítulo aqui.

Os capítulos não são um manual de uso — para isso existe o
[README da raiz](../README.md), que ensina a rodar o projeto. Aqui o
objetivo é outro: registrar **por que** cada decisão foi tomada, o que
aconteceria se fosse feito de outro jeito, e quais armadilhas apareceram no
caminho. É o tipo de coisa que não cabe num comentário de código e que se
perde se não for escrita na hora.

Cada capítulo segue a mesma estrutura: o problema que existia, os conceitos
envolvidos, as decisões tomadas, os experimentos com a saída real dos
comandos, as armadilhas e um resumo.

## Capítulos

| # | Capítulo | Conceitos centrais |
| - | -------- | ------------------ |
| 1 | [Um container que responde](01-um-container-que-responde.md) | Imagem × container, cache de camadas, portas, bind mount, menor privilégio, build reproduzível, health check |
| 2 | [O banco em container](02-o-banco-em-container.md) | Rede privada e DNS interno, volume nomeado, variáveis de ambiente e segredos, `depends_on` com condição, liveness × readiness |
| 3 | Tabela de usuários e migrações | *a escrever* |
| 4 | Senha: hash, salt e custo | *a escrever* |
| 5 | Sessão: cookie, `SameSite` e CSRF | *a escrever* |
| 6 | A tela de login | *a escrever* |
| 7 | Esteira de CI/CD e publicação | *a escrever* |

## Ideias que atravessam o projeto inteiro

Alguns princípios aparecem em vários capítulos e vale reconhecê-los quando
reaparecerem.

**Os doze fatores** (*12-factor app*) são um conjunto de práticas para
aplicações em nuvem. Até aqui usamos três: configuração em variáveis de
ambiente (Parte 2), dependências declaradas e fixadas (Parte 1) e
semelhança entre desenvolvimento e produção (Parte 2).

**Menor privilégio.** Todo processo roda com o mínimo de poder necessário.
Apareceu no usuário sem privilégio do Dockerfile e no volume de código
montado como somente-leitura. Vai reaparecer nas permissões do banco.

**Falhar cedo e alto.** É melhor a aplicação morrer na inicialização, com
uma mensagem clara, do que atravessar horas no ar e quebrar no meio de um
pedido do usuário. É o que a validação de configuração faz.

**Reproduzível.** Dado o mesmo código-fonte, o mesmo resultado — hoje, no
servidor, ou daqui a um ano. Versões fixadas e ambiente descrito em arquivo
versionado.

**Não confie, verifique.** Consultar a imagem antes de copiar um caminho de
tutorial, conferir se o `.gitignore` está realmente cobrindo o `.env`. Os
dois casos mais caros desta reconstrução até agora seriam falhas
silenciosas.
