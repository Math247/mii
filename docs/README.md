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
| 3 | [A fundação de engenharia](03-a-fundacao-de-engenharia.md) | Multi-stage build, análise estática (ruff, mypy), pytest com `monkeypatch`, integração contínua, ADR |
| 4 | [A tabela de usuários e as migrações](04-a-tabela-de-usuarios-e-as-migracoes.md) | Migração versionada, job × serviço, Argon2 (memória × tempo), salt embutido, `CHECK` e defesa em profundidade, falhar fechado |
| 5 | [O endpoint de login](05-o-endpoint-de-login.md) | Enumeração de usuários, tempo como canal de vazamento, limite de tentativas, IP real atrás de proxy, pool de conexões, semáforo e pool de threads |
| 6 | [A sessão, o cookie e o CSRF](06-a-sessao-o-cookie-e-o-csrf.md) | Token sorteado e hash rápido × Argon2, atributos do cookie e `__Host-`, XSS × CSRF, duplo envio, fixação de sessão, revogação no servidor |
| 7 | A tela de login em React | *a escrever* |
| 8 | Hospedagem e deploy contínuo | *a escrever* |
| 9 | Observabilidade e endurecimento | *a escrever* |
| 10 | Backup com restauração testada | *a escrever* |
| 11 | Irmãs e designações | *a escrever* |
| 12 | As regras de rodízio | *a escrever* |
| 13 | Montar a semana | *a escrever* |
| 14 | Mensagens | *a escrever* |

## Decisões de arquitetura

Ao lado dos capítulos há a pasta [`adr/`](adr/README.md), com os **registros
de decisão de arquitetura**. A diferença entre as duas coisas é de função: o
capítulo *ensina* — longo, com analogias e experimentos; o ADR *registra* —
uma página seca com contexto, decisão, consequências aceitas e alternativas
descartadas.

Quando você quiser entender como algo funciona, leia o capítulo. Quando
estiver prestes a mudar uma escolha estrutural, leia o ADR antes: ele guarda
a razão que o tempo apaga, e a lista do que já foi avaliado e recusado.

## Ideias que atravessam o projeto inteiro

Alguns princípios aparecem em vários capítulos e vale reconhecê-los quando
reaparecerem.

**Os doze fatores** (*12-factor app*) são um conjunto de práticas para
aplicações em nuvem. Até aqui usamos três: configuração em variáveis de
ambiente (Parte 2), dependências declaradas e fixadas (Parte 1) e
semelhança entre desenvolvimento e produção (Parte 2).

**Menor privilégio.** Todo processo roda com o mínimo de poder necessário.
Apareceu no usuário sem privilégio do Dockerfile e no volume de código
montado como somente-leitura. Na Parte 3 reapareceu duas vezes: a imagem de
produção que não carrega ferramenta de teste, e o `permissions: contents:
read` da esteira, que tira do CI a permissão de escrever no repositório. Na
Parte 4 ele apareceu dentro de um container só: no job de migração, a pasta
de migrações é gravável porque é a área de trabalho da ferramenta, e o
código da aplicação continua somente-leitura ao lado. Vai reaparecer nas
permissões do banco.

**Falhar fechado.** Parente do anterior, e introduzido na Parte 4: quando a
informação falta, o sistema concede o **mínimo**, não o máximo. É por isso
que o `DEFAULT` da coluna `papel` é `'consulta'` — com o padrão invertido,
qualquer inserção distraída criaria um administrador em silêncio, sem erro
e sem log. A mesma ideia vale para regra de firewall, permissão de arquivo
e verificação de token que não conseguiu decidir. Na Parte 5 ele reapareceu
três vezes: `MII_PROXIES_CONFIAVEIS` nasce **vazio**, então esquecer de
configurar faz o `X-Forwarded-For` ser ignorado em vez de obedecido; um
CIDR malformado é descartado em vez de interpretado de algum jeito
criativo; e o limite de tentativas, se não conseguir consultar o banco,
recusa a entrada em vez de liberá-la. Na Parte 6 o mesmo raciocínio
atravessou **toda** requisição autenticada: quando não há conexão livre
para validar a sessão, ninguém entra — e o cuidado ali foi só dizer a
verdade no status, porque ocupado é `503` e não `500`.

**Falhar cedo e alto.** É melhor a aplicação morrer na inicialização, com
uma mensagem clara, do que atravessar horas no ar e quebrar no meio de um
pedido do usuário. É o que a validação de configuração faz — e o que o
`--strict-markers` do pytest faz com um marcador digitado errado, que sem
ele viraria um teste silenciosamente não executado. A Parte 5 levou a ideia
para dentro da requisição: quem não acha conexão no pool em cinco segundos,
ou vaga no semáforo do Argon2 em dois, leva um `503` honesto — porque
esperar indefinidamente acumula requisições, memória e threads até o
processo morrer de um jeito que ninguém consegue diagnosticar.

**Reproduzível.** Dado o mesmo código-fonte, o mesmo resultado — hoje, no
servidor, ou daqui a um ano. Versões fixadas e ambiente descrito em arquivo
versionado. A Parte 3 levou isso ao limite: a esteira de CI roda o mesmo
`docker compose` do desenvolvimento, para que o ambiente seja descrito uma
vez só e não haja duas descrições divergindo devagar.

**Não confie, verifique.** Consultar a imagem antes de copiar um caminho de
tutorial, conferir se o `.gitignore` está realmente cobrindo o `.env`. Os
dois casos mais caros desta reconstrução até agora seriam falhas
silenciosas. Na Parte 3 o princípio virou automação: os testes passaram a
conferir as afirmações do Capítulo 2 sobre o 503 e o vazamento de senha, e a
esteira passou a conferir que a imagem de produção não tem `pytest` dentro.
**Regra escrita em documento é combinado; regra executada num passo que
falha é garantia.** Na Parte 4 o princípio foi aplicado a uma promessa do
próprio código: o docstring de `conferir()` dizia "nunca levanta exceção",
e o primeiro teste a verificar isso provou que levantava. **O contrato de
uma função de segurança precisa ser verificado, não declarado.** Na Parte 5
aconteceu de novo, e pior: um comentário afirmava que o `max_length` da
senha impedia a API de ler megabytes, e a medição mostrou 19 MB lidos,
73 MiB de memória consumidos e zero linhas na tabela de tentativas.
**Um comentário que descreve uma proteção sem que alguém tenha medido é um
palpite com aparência de garantia** — e é pior que nenhum comentário,
porque o próximo leitor confia nele e para de procurar. Na Parte 6 o
princípio apareceu na sua forma mais pura: a coluna `senha_alterada_em`
era lida pela validação de sessão e exercitada por um teste, e **nenhum
código do sistema escrevia nela**. A defesa estava armada, documentada e
sem gatilho. **Defesa que nada dispara não é defesa fraca, é defesa
inexistente** — com o agravante de convencer o próximo leitor de que o
assunto está resolvido. E, no caminho inverso, a mesma parte ensinou que
**quando um teste falha por causa de uma defesa, a suspeita padrão deve
ser o teste**: os cookies `Secure` quebraram a suíte inteira, e a
correção certa foi ajustar o cliente de teste, não desligar a proteção.

**O caminho preguiçoso deve ser o caminho correto.** Quando a segurança de
um arranjo depende de alguém lembrar de fazer a coisa certa, ela vai falhar
um dia. O estágio `producao` é o último do Dockerfile exatamente por isso:
como o Docker constrói o último estágio quando nenhum alvo é informado, o
descuido leva ao resultado seguro, e é a imagem de desenvolvimento que
precisa ser pedida de propósito. Na Parte 6 ele virou o formato de uma
função: `trocar_senha()` grava a senha nova **e** o carimbo da troca no
mesmo comando SQL, porque duas colunas na mesma linha de código não têm
como ser esquecidas pela metade. A alternativa seria um comentário
pedindo que ninguém esquecesse — e pedido não é garantia.

**A última hora barata.** Algumas decisões ficam caras de reverter no
momento exato em que o sistema passa a ser usado. Esquema de banco é o
caso extremo: depois que há dados reais, toda correção vira outra migração,
com risco e janela de manutenção. Por isso a Parte 4 pediu a auditoria de
segurança **antes** de escrever o código, e não depois — auditoria antes
produz um roteiro, auditoria depois produz uma lista de defeitos, e o custo
por item é dez vezes maior no segundo caso. A Parte 6 é o recibo dessa
aposta: a coluna `senha_alterada_em`, criada vazia e sem uso na Parte 4,
é hoje a condição que derruba a sessão de um invasor no momento em que a
senha é trocada. Acrescentá-la a uma tabela vazia foi grátis;
acrescentá-la a uma tabela em uso seria outra migração, com janela e
risco.
