# Registros de decisão de arquitetura (ADR)

Um **ADR** (*Architecture Decision Record*) é um texto curto que registra
uma decisão estrutural: o que foi decidido, por quê, e o que se passou a
aceitar em troca.

## Por que isso existe

Toda decisão de arquitetura tem um custo. Escolher container significa
aceitar que o projeto passa a exigir Docker instalado. Escolher escrever
a autenticação à mão significa aceitar que ela vai demorar mais e que
você assume a responsabilidade por acertá-la.

O problema é que, meses depois, **o custo continua visível e a razão
some**. Alguém — inclusive você mesmo — bate na restrição, não lembra por
que ela existe, e a remove. Aí o motivo original reaparece, agora como
defeito.

O ADR resolve isso guardando a razão junto da decisão. E guarda uma coisa
que quase nunca é escrita em lugar nenhum: **o que foi considerado e
descartado**. Saber que uma alternativa já foi avaliada e recusada poupa
a discussão inteira de acontecer de novo.

## A diferença entre isto e o caderno de estudo

Os capítulos em [`docs/`](../README.md) **ensinam** — eles explicam
conceitos, com analogias e experimentos, para quem está aprendendo. Um
ADR **registra** — ele é curto, seco, e serve para consulta.

O mesmo assunto pode aparecer nos dois. O capítulo 1 explica o que é uma
imagem, o que é uma camada e por que a ordem do Dockerfile importa; o
ADR 0001 diz apenas "decidimos rodar tudo em container, por estes
motivos, aceitando estes custos".

## Como escrever um

Numeração sequencial, nome curto: `0004-titulo-da-decisao.md`. A estrutura
é sempre a mesma — contexto, decisão, consequências, alternativas
descartadas.

Duas regras que fazem o formato funcionar:

**ADR não se edita depois de aceito.** Se a decisão mudar, escreve-se um
ADR novo que substitui o anterior, e marca-se o antigo como substituído. O
histórico de decisões é tão útil quanto a decisão vigente — ele mostra
como se chegou até aqui.

**Só merece ADR o que é caro de reverter.** Escolha de banco, de
arquitetura de rede, de linguagem. O nome de uma variável, não.

## Decisões registradas

| # | Decisão | Estado |
| - | ------- | ------ |
| [0001](0001-tudo-em-container.md) | Todo o ambiente roda em container | Aceita |
| [0002](0002-front-react-mesma-origem.md) | Front em React servido na mesma origem da API | Aceita |
| [0003](0003-autenticacao-escrita-a-mao.md) | Autenticação escrita à mão, sem biblioteca | Aceita |
| [0004](0004-ci-roda-o-mesmo-compose.md) | A esteira roda o mesmo `docker compose` do desenvolvimento | Aceita |
| [0005](0005-login-preparado-para-varios-usuarios.md) | O login nasce preparado para vários usuários com papel | Aceita |
| [0006](0006-autenticacao-a-mao-reavaliada-e-mantida.md) | A autenticação à mão foi reavaliada e é mantida | Aceita |
| [0007](0007-hospedagem-render-e-neon.md) | Hospedagem no Render, banco no Neon | Substituída pela 0009 |
| [0008](0008-react-router-no-modo-declarativo.md) | React Router, no modo declarativo | Aceita |
| [0009](0009-hospedagem-no-notebook-com-cloudflare-tunnel.md) | Hospedagem num notebook em casa, exposto pelo Cloudflare Tunnel | Aceita, implementação a começar |
| [0010](0010-territorio-fila-por-saida-sem-rodada.md) | Território: uma fila contínua, por saída, no lugar de rodadas | Aceita |
| [0011](0011-varios-territorios-por-saida-e-saida-que-nao-acontece.md) | Mais de um território por saída, e a saída que não acontece | Aceita |
| [0012](0012-semana-da-visita-do-superintendente.md) | A semana da visita do superintendente | Aceita |
| [0013](0013-o-territorio-tem-semana.md) | O território tem semana | Aceita |
| [0014](0014-escala-do-campo.md) | A escala do campo: quem dirige, por data | Aceita |
| [0015](0015-a-visita-vem-dos-eventos.md) | A visita do superintendente vem dos Eventos | Aceita, alterada pela 0023 |
| [0016](0016-fechar-a-semana.md) | Fechar a semana | Aceita |
| [0017](0017-a-conta-e-de-uma-pessoa.md) | A conta é de uma pessoa do cadastro | Aceita |
| [0018](0018-o-papel-dirigente-e-meu-campo.md) | O papel dirigente e o Meu campo | Aceita |
| [0019](0019-o-aviso-da-vespera.md) | O aviso da véspera, por Web Push | Aceita |
| [0020](0020-a-enquete-do-campo-e-as-quadras.md) | A enquete do campo e as quadras do território | Aceita |
| [0021](0021-semana-fechada-casa-unica-e-o-papel-do-territorio.md) | A semana fechada, a casa única, o fixo do relatório e o papel do território | Aceita |
| [0022](0022-redefinir-senha-por-link-do-administrador.md) | Redefinir a senha por um link que o administrador gera | Aceita |
| [0023](0023-a-visita-vale-de-quarta-a-domingo.md) | A visita vale de quarta a domingo | Aceita |
| [0024](0024-o-relatorio-corrige-o-que-esta-em-maos.md) | O Relatório corrige o que está em mãos ou pausado | Substituída pela 0025 (as rotas ficam) |
| [0025](0025-corrigir-o-fechamento.md) | Corrigir o fechamento, na própria semana fechada | Aceita |
| [0026](0026-o-dirigente-escreve-a-observacao.md) | O dirigente escreve a observação do território em mãos | Aceita |

O ADR 0007 registrou uma decisão **tomada e ainda não implementada**, e
isso foi deliberado. A pesquisa que a sustenta — preços, limites de planos
gratuitos, uma estimativa de AWS — envelhece depressa e se perderia se
ficasse apenas numa conversa. Ele também guarda o motivo de cada
alternativa descartada, que é justamente o que ninguém lembra meses depois
e o que faz a discussão recomeçar do zero. Antes de ser implementado, ele
foi substituído pelo 0009 — e a primeira regra acima mostrou para que
serve: o 0007 não foi apagado nem reescrito, e quem quiser saber por que o
Render deixou de ser a escolha lê os dois na ordem.

O ADR 0005 é um bom exemplo da segunda regra acima: ele não edita o 0003,
que continua valendo, mas **atualiza a premissa** em que o 0003 se apoiava.
Quem ler os dois na ordem vê o raciocínio mudar de ideia com o projeto — e
é exatamente isso que um histórico de decisões serve para mostrar.
