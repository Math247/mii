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
| 7 | [A tela de login em React](07-a-tela-de-login-em-react.md) | Origem única e proxy, front sem credencial custodiada, tokens de design em duas camadas, CSS Modules e `useId`, acessibilidade cobrada por teste, `npm ci` e build estático |
| 8 | Hospedagem e deploy contínuo | *a escrever* |
| 9 | Observabilidade e endurecimento | *a escrever* |
| 10 | [O backup (a parte local)](10-o-backup.md) | Cópia lógica × física, formato custom e o índice que se lê sem abrir, restauração testada, gravar como parcial, conferir e renomear, minimização (as linhas de sessão ficam de fora), fora do repositório e caminho físico, `umask` antes do primeiro arquivo, só apagar o que você criou, restaurar é executar código, criptografia do disco × do arquivo. *A cópia fora de casa ainda falta.* |
| 11 | [A navegação em React](11-a-navegacao-em-react.md) | Roteador de SPA, endereço próprio por tela, foco e título na troca de tela, item ativo com `aria-current`, movimento por tokens e movimento reduzido, fallback do servidor |
| 12 | [O cadastro de pessoas](12-o-cadastro-de-pessoas.md) | Esquema pensado para crescer, tabela de ligação, transação e leitura na mesma conexão, papel e controle de acesso, teste estrutural, Unicode invisível, mutação como prova do teste |
| 13 | [As designações](13-as-designacoes.md) | Histórico no lugar da matriz, dado derivado × armazenado, a semana como unidade de escrita, trava consultiva, regra fora do banco e teste que a vigia, teste que observa em vez de supor, fuso e data sem hora |
| 14 | [A carga do Notion](14-a-carga-do-notion.md) | Importação como simulação por padrão, decisão por código sem expor nomes, histórico sem data em tabela própria, uma regra só para quem grava, privacidade que não depende de máscara, bomba de zip, teste que mexe em dado alheio |
| 15 | [As regras do rodízio](15-as-regras-do-rodizio.md) | Fila como dado derivado, histórico sem data não ordena, regra dura × forte × preferência, a ordem entre as regras, etiqueta como código, ordem alfabética com NFD, núcleo puro e borda fina, checagem que esconde outra, gerador lido duas vezes, a semana em edição fora da conta, `NULL` que esvazia a consulta, desenhar um só em vez de esconder, silêncio que precisa significar, recomendação que cede ao uso |
| 16 | [Montar a semana](16-montar-a-semana.md) | Sugestão como rascunho que não grava, uma tarefa numa tela só, escolha do dono fora das regras duras, rascunho que pesa × recusa que exclui, o rodízio é distância e não antes/depois, erro de quem chama × resultado, teto de entrada medido no formato real, resposta atrasada descartada e chave estável, um anúncio por gesto, `aria-disabled` × `disabled`, o instrumento de medição e a rodada de controle, teste intermitente é defeito, espião quando os dados escondem o efeito |
| 17 | Mensagens | *adiada pelo dono — ver "No radar" no CLAUDE.md* |
| 18 | [As ausências](18-as-ausencias.md) | Intervalo fechado × semiaberto, dado que não se guarda não vaza (sem motivo), período contínuo derivado na leitura, regra dura para o sistema e aviso para o dono, avisar escolha × recusar dado impossível, a fila que não precisa mudar, o "hoje" vem da tela e não do servidor em UTC, IDOR e a pessoa no `WHERE`, a mesma coisa no mesmo lugar (página mínima), aritmética de datas na borda do calendário, teste que chega à linha que estoura, gesto fiel ao controle real, teste que confere a própria premissa, mutação equivalente, migração só se edita antes do merge |
| 19 | [A substituição](19-a-substituicao.md) | O registro com uma segunda palavra, "contar" não é uma pergunta só (a vez × o que aconteceu), marca por papel e não por designação, fato gravado e interpretação na leitura, a substituída que volta sozinha, `NOT NULL DEFAULT false` como metadado (`atthasmissing`), um conceito num lugar só, campo opcional com padrão mais salvar que substitui apaga calado, atualização perdida (*lost update*) no React, exceção a uma proteção, filtro testado por um dado que ele exclui, nome acessível × `textContent`, atualizador de estado puro |
| 20 | [O cadastro de partes e os irmãos](20-o-cadastro-de-partes-e-os-irmaos.md) | Estado errado impossível em vez de validado (duas colunas com `CHECK`, três rádios, uma caixa por fila), a marca é o fato e "pode fazer" é derivado, promessa defendida em toda tela que grava o mesmo dado, fila como id de uma parte com `COALESCE`, reconhecer pelo registro e não pelo nome, índice único parcial e índice de expressão, a conferência dá a mensagem e o índice dá a garantia, `FOR SHARE` × `FOR UPDATE`, migração que confere o próprio efeito (`IF NOT FOUND`), sequência que não volta no `ROLLBACK`, região viva e `display: none`, uma tela para dois grupos com os textos juntos, o que ainda não conhece o grupo novo e o filtra |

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
código da aplicação continua somente-leitura ao lado. Na Parte 7 ele
cobrou a fatura de ser copiado pela metade: o Dockerfile do front repetiu
o `USER` sem privilégio, que é a parte visível da prática, e esqueceu o
`chown` que a torna executável — e o Vite não subiu. **Meia prática
transplantada costuma ser pior que nenhuma.** Na Parte 10 ele chegou aos
arquivos: o backup nasce com `umask 077`, antes do primeiro byte, porque um
`chmod` depois deixa uma janela; e a auditoria achou a pasta `mii-dados`
com `775`, aberta não por decisão de alguém, mas pelo padrão do sistema.
Vai reaparecer nas permissões do banco — a mesma parte mostrou que quem
restaura um backup é superusuário, e que restaurar é executar código.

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
verdade no status, porque ocupado é `503` e não `500`. Na Parte 7 ele
atravessou para o front em duas linhas de `catch`: falha de rede ao
perguntar quem está logado vira **deslogado**, nunca logado — mostrar o
sistema para quem talvez não esteja autenticado seria errar na direção
perigosa. Na Parte 12 ele decidiu o sentido de uma comparação: gravar
exige `papel == "administrador"`, e não `papel != "consulta"`. Hoje as
duas fazem o mesmo; no dia em que surgir um terceiro papel, a negativa o
deixaria gravar sem que ninguém tivesse decidido isso. Na Parte 13 ele
decidiu o que a tela faz quando não sabe: se a conferência "esta data já
tem registro?" falha, Registrar semana **recusa salvar** até conferir —
porque salvar substitui a semana, e substituir sem saber o que havia é
apagar às cegas. Na Parte 14 ele decidiu duas recusas da carga do Notion: com
um caso sem resposta do dono, `--gravar` não grava nada, em vez de gravar
o que dá; e uma pessoa já cadastrada com nome parecido só é reaproveitada
com `--reaproveitar`, porque juntar "Ágata" e "Agata" em silêncio poderia
fundir duas pessoas. Na Parte 15 ele decidiu o que a fila faz quando não
consegue se atualizar depois de salvar: a lista antiga **sai**, porque
uma fila de antes do salvamento poria no topo quem acabou de fazer parte —
fila errada é pior que fila nenhuma. E decidiu o que o aviso de par
repetido faz quando não consegue conferir: diz que não conferiu, em vez de
calar, porque a ausência da etiqueta precisa querer dizer "conferi, e está
tudo bem". Na Parte 18 a mesma frase decidiu três silêncios das ausências:
se a fila falha, o cartão diz "não foi possível conferir se as irmãs
escolhidas estão ausentes", e a lista de Irmãs, "quem está ausente hoje";
e, sem data da reunião, a fila não marca ninguém **e diz por quê** — sem a
frase, quem abre a fila antes de escolher a data concluiria que ninguém
está fora.

**Falhar cedo e alto.** É melhor a aplicação morrer na inicialização, com
uma mensagem clara, do que atravessar horas no ar e quebrar no meio de um
pedido do usuário. É o que a validação de configuração faz — e o que o
`--strict-markers` do pytest faz com um marcador digitado errado, que sem
ele viraria um teste silenciosamente não executado. A Parte 5 levou a ideia
para dentro da requisição: quem não acha conexão no pool em cinco segundos,
ou vaga no semáforo do Argon2 em dois, leva um `503` honesto — porque
esperar indefinidamente acumula requisições, memória e threads até o
processo morrer de um jeito que ninguém consegue diagnosticar. Na Parte
16 a ideia separou **erro** de **resultado**: uma parte a completar sem
tipo levanta `ValueError` no núcleo e vira `422` na rota, em vez de
responder "sem dupla possível" — resposta que o dono levaria a sério e que
esconderia o defeito de quem a produziu.

**Reproduzível.** Dado o mesmo código-fonte, o mesmo resultado — hoje, no
servidor, ou daqui a um ano. Versões fixadas e ambiente descrito em arquivo
versionado. A Parte 3 levou isso ao limite: a esteira de CI roda o mesmo
`docker compose` do desenvolvimento, para que o ambiente seja descrito uma
vez só e não haja duas descrições divergindo devagar. Na Parte 7 o mesmo
princípio ganhou o seu equivalente em JavaScript: `npm ci` está para
`npm install` como o `==` está para a versão livre no `requirements.txt`
— o `install` pode reescrever o lock, e aí dois builds do mesmo commit
instalam coisas diferentes.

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
Na Parte 7 o princípio virou uma lição sobre como se erra: o cookie
`__Host-` recusado no jsdom foi diagnosticado de imediato como "é a mesma
armadilha do `delete_cookie` da Parte 6", o conserto foi aplicado, e
**continuou falhando** — a causa real era que o prefixo impõe as mesmas
exigências a quem escreve o cookie por JavaScript. O primeiro diagnóstico
era plausível, conhecido e documentado no capítulo anterior, e errado.
**Reconhecer um padrão não é diagnosticar**: a medição que apontaria a
causa de primeira levou trinta segundos. A mesma parte acrescentou o
corolário do lado do produto — **uma defesa vale o mínimo entre as suas
camadas**: de nada adiantaria o backend igualar status, corpo e tempo de
resposta para não revelar se um e-mail tem conta, se a tela pintasse de
vermelho só o campo da senha. Na Parte 11 o princípio apareceu duas vezes.
A primeira é a de sempre: a API do React Router 8 foi perguntada à
biblioteca instalada, e não lembrada de tutorial. A segunda é nova, e é
sobre o próprio teste: o que garantia "não mexer no foco na primeira
carga" passava sem `StrictMode`, e passaria também com a lógica errada,
porque sem `StrictMode` o efeito roda uma vez só. **Um teste verde num
ambiente mais gentil que o real prova menos do que parece** — ele precisa
montar o código do mesmo jeito que a produção monta. Na Parte 12 a
pergunta sobre o teste virou método: **quebrar o código de propósito** e
ver se o teste fica vermelho. Foi assim que se descobriu que o teste que
exige papel e CSRF em toda rota de escrita passava sem conferir rota
nenhuma — no FastAPI 0.141.1 as rotas de `/api` ficam aninhadas, e o laço
percorria uma lista vazia. **Um teste que itera uma lista vazia passa em
silêncio**; ele precisa exigir que encontrou o que sabe que existe.
Na Parte 13 a mesma pergunta pegou dois testes de formas novas. O da
trava dormia meio segundo e conferia que a gravação não tinha terminado —
e passaria sem trava nenhuma, se a outra thread só não tivesse começado;
a versão final consulta o `pg_locks` até **ver** a espera. **Teste que
observa prova; teste que supõe só mede a própria pressa.** E o teste de
fuso forçava São Paulo depois de o formatador de datas já ter nascido em
UTC: provava a premissa no `Date` e conferia o resultado no `Intl` — a
mutação passou verde, até o fuso ir para o script de teste, antes de
qualquer importação. De quebra, foi o banco quem corrigiu um teste que
esperava `ForeignKeyViolation`: chave `RESTRICT` levanta
`RestrictViolation`, SQLSTATE 23001. Na Parte 14 o princípio pegou uma proteção de
privacidade: o `--sem-nomes` mascarava os nomes procurando aspas simples, e
o `repr` de um nome com apóstrofo usa aspas duplas — o nome passava
inteiro, no único modo feito para escondê-lo. **Privacidade que depende de
máscara falha no primeiro caractere inesperado**; a correção fez cada aviso
nascer com as duas versões. E o teste do `UNION` só prova alguma coisa
porque insere de propósito o mesmo par nas duas fontes: sem valor
repetido, a mutação para `UNION ALL` passaria verde. Na Parte 15 a mesma
lição apareceu sem banco nenhum: tirar a regra "quem é só ajudante nunca é
principal" não quebrou teste algum, porque no teste quem é só ajudante
nascia sem partes, e a falta de parte a barrava sozinha. **Quando duas
checagens barram o mesmo caso, o teste só prova que uma delas funciona.**
E a mesma parte mostrou o limite do método: depois de dezoito mutações
pegas, uma revisão lida por gente achou três comportamentos que nenhuma
mutação tocava — mutação mede a suíte contra os defeitos que alguém
imaginou. Na tela da mesma parte, a pergunta se voltou contra o próprio
método: de três mutações que escaparam, duas não mudavam nada — um
`as never` e um trecho recolocado no mesmo lugar. **Uma mutação que escapa
pode ser defeito do teste ou da mutação**, e é preciso olhar antes de
escrever teste. E a revisão pediu trocar `Infinity - Infinity`, que dá
`NaN`, por uma comparação explícita; perguntado ao Node, o `sort` tratava
o `NaN` como empate, e a ordem saía igual — a troca ficou pela
legibilidade, e o capítulo não repete que havia defeito sem ter visto.
Na Parte 16 a desconfiança chegou ao instrumento que mede os testes. O
script de mutações contava só as linhas `FAILED`, e uma mutação que deixou
o código sem importar — erro de coleta, nenhum teste rodado — saiu como
"escapou". No front, as 21 mutações saíram "escapou", porque o Vitest põe
códigos de cor antes do `×` e a expressão nunca casava. **O instrumento de
medição é código, e tem defeitos de código**: um resultado uniforme demais
pede que se olhe a régua, e uma rodada de controle, sem mutação, diz se ela
está no zero. A mesma parte mostrou que **teste intermitente é defeito
intermitente**: o de Irmãs falhava duas vezes em doze rodadas porque um
erro atrasado apagava a lista, e o teste que o prova segura a resposta em
vez de esperar a sorte. E, com as irmãs reais no topo da fila do banco de
desenvolvimento, dois testes de rota não conseguiam ver o efeito na
resposta; passaram a conferir a chamada, com um espião.
Na Parte 10 o princípio deu nome a um passo da esteira: **um backup que
nunca foi restaurado é uma esperança, não um backup**, e o `backup.sh`
restaura cada arquivo num banco temporário antes de chamá-lo de backup. E
foi o teste de falha que achou o defeito do próprio script: a recusa de
gravar dentro do repositório saía certa, com saída 1, **depois** de a pasta
já ter sido criada lá dentro. Só o teste que olhou o estado depois da
recusa, e não só a mensagem, viu.
Na Parte 18 foram três formas novas. Uma conta de datas somava um dia ao
fim de uma ausência, e a entrada aceitava 31/12/9999: um ano digitado
errado derrubaria a fila de **todas**. O primeiro teste do caso gravava a
data perigosa e passava com a conta errada, porque a soma só acontece ao
chegar numa ausência **depois** dela, e o teste não tinha essa terceira.
**O teste precisa chegar até a linha que estoura, e não só até a data que
a provoca.** Uma mutação da tela escapou porque o teste trocava a data
apagando e digitando, e passava pelo campo vazio — caminho que o seletor
de data do navegador não percorre. **Um teste de interface reproduz o
controle real, e não o gesto que parece natural.** E o teste do "hoje" no
fuso do aparelho confere a própria premissa: rodado sem o `TZ` do script,
ele fica vermelho, em vez de passar por coincidência.
Na Parte 19, uma mutação da contagem de substituições trocou `data > %s`
por "todas as datas" e passou, porque o único teste tinha a substituição
**depois** da última parte, e o filtro não tinha o que tirar. **Um filtro
só é testado por um dado que ele deveria excluir.** E um botão com o
`textContent` certo tinha o nome acessível errado — "substituiçãona", com o
espaço perdido no começo de um `<span>` —, e só o teste que procurava pelo
nome, e não pelo texto, viu. A falha silenciosa da parte foi de outra
natureza: duas decisões certas, "marcar não é edição" e "o contador de
edições descarta a resposta velha", juntas faziam o Preencher desfazer uma
marca quando a resposta chegava. **Toda exceção a uma proteção precisa ser
conferida contra quem dependia dela.**
Na Parte 20 o princípio entrou na migração. Um `UPDATE ... WHERE nome =
'Explicando suas crenças'` que não achasse a parte afetaria zero linhas e
terminaria verde, sem a regra que só ele cria; o bloco `DO` passou a
conferir `FOUND` e parar com `RAISE EXCEPTION`. **Em migração, "não deu
erro" não quer dizer "fez o que devia".** E a rodada de controle das
mutações pagou o que custa: ela falhou sem mutação nenhuma, porque uma
suíte interrompida ainda rodava no mesmo banco. Sem o controle, as
mutações daquela rodada teriam parecido pegas, e a suíte, completa.

**O caminho preguiçoso deve ser o caminho correto.** Quando a segurança de
um arranjo depende de alguém lembrar de fazer a coisa certa, ela vai falhar
um dia. O estágio `producao` é o último do Dockerfile exatamente por isso:
como o Docker constrói o último estágio quando nenhum alvo é informado, o
descuido leva ao resultado seguro, e é a imagem de desenvolvimento que
precisa ser pedida de propósito. Na Parte 6 ele virou o formato de uma
função: `trocar_senha()` grava a senha nova **e** o carimbo da troca no
mesmo comando SQL, porque duas colunas na mesma linha de código não têm
como ser esquecidas pela metade. A alternativa seria um comentário
pedindo que ninguém esquecesse — e pedido não é garantia. A Parte 7
repetiu a forma no Dockerfile do front, onde o estágio `build` é o último
e um `docker build` sem alvo produz o resultado inofensivo — e deixou
anotada a única dívida do gênero nesta fase: em desenvolvimento, abrir a
aplicação pela porta certa ainda depende de alguém lembrar, e é por isso
que produção vai ter um endereço só. Na Parte 14 ele definiu o padrão de um comando:
o importador do Notion **só simula** se ninguém disser nada, e gravar exige
escrever `--gravar`. Na Parte 10 ele decidiu que não existe backup sem
conferência: o `backup.sh` não tem opção para pular a restauração de
teste, e o arquivo só ganha o nome `.dump` depois de ter voltado inteiro. Na Parte 20 ele virou a
forma de um controle de tela: "quem faz Discurso faz Explicando" é uma
caixa só no formulário do irmão, e não duas caixas com uma validação. O
erro deixa de ser algo que se evita lembrando, e passa a ser algo que não
se consegue cometer.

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
risco. Na Parte 12 a mesma conta foi feita com uma palavra: a tabela se
chama `pessoa`, e não `irma`, porque o dono quer cadastrar irmãos no
futuro — e renomear uma tabela com o histórico apontando para ela é o
tipo de migração que esta ideia existe para evitar. Com o limite do
outro lado também registrado: nenhuma coluna de sexo ou de tipo de pessoa
entrou, porque coluna sem regra que a use é futuro construído antes da
hora. Na Parte 15 a conta foi feita pelo avesso: quando o dono decidiu
zerar o histórico do Notion, as tabelas foram **esvaziadas**, e não
apagadas. O código continua lendo as duas fontes, e recarregar a cópia
guardada traria a memória do Notion de volta sem migração nem deploy. **A
decisão mais barata de desfazer é a que não mexe no esquema.** Na Parte 18
a última hora barata ganhou um relógio visível: a migração das ausências
foi corrigida com `downgrade` e `upgrade` no banco de dev, com backup antes
e a tabela conferida vazia — o que só vale porque ela ainda não tinha ido
para a `main`. **Depois do merge, uma migração não se edita: escreve-se
outra**, porque o Alembic só sabe qual revisão cada banco aplicou, e não
que o arquivo mudou. E a mesma parte fez a conta pelo lado dos dados: a
tabela nasceu **sem campo de motivo**, porque acrescentar uma coluna depois
é barato, e tirar dos backups um motivo de saúde já gravado é impossível. Na Parte 20 a
conta da Parte 12 fechou: os irmãos entraram na tabela `pessoa` sem
renomear nada, e a coluna `grupo` chegou no dia em que chegou a regra que
a usa — a irmã faz em dupla, o irmão sozinho —, nem antes nem depois.
