# Parte 12 — O cadastro de pessoas

> O que esta parte entrega: as primeiras tabelas do domínio — `pessoa`,
> `tipo_de_parte` e a ligação entre as duas —, as rotas que leem e gravam
> o cadastro, a primeira conferência de **papel** do sistema, e as telas de
> lista, cadastro e edição de irmãs. É também a parte em que três revisões
> encontraram defeitos que não davam erro nenhum, e o capítulo conta cada
> um deles.

## O problema que existia

No fim da Parte 11, tocar em **Irmãs** no menu levava a uma tela honesta
e vazia: "o cadastro ainda está sendo construído". O prédio estava de pé,
sem nenhum móvel dentro.

E o móvel que faltava é o primeiro de todos. O piloto existe para
registrar quem fez parte com quem, e nada disso pode ser registrado antes
de existir o "quem". Uma designação aponta para duas pessoas; a página de
uma irmã lista todas as outras; a carga do histórico do Notion precisa de
alguém a quem atribuir cada par. Tudo o que vem depois pendura-se nesta
tabela.

Por isso ela é, também, **a decisão mais cara de errar do projeto até
agora**. A tabela de usuários da Parte 4 tem uma linha e vai ter poucas;
esta vai ter trinta, depois o histórico inteiro vai apontar para ela, e a
partir daí toda mudança de forma é uma migração num banco em uso. O
`CLAUDE.md` avisa, na seção "Para onde o sistema vai", que o sistema vai
crescer em duas direções — mais tipos de designação e mais gente — e diz
com todas as letras: **não construir hoje o que ainda não é preciso, mas
não tomar decisão que impeça o amanhã.** Esta parte é o primeiro teste
real dessa frase.

E há uma segunda novidade, mais silenciosa. Até aqui, o único dado vindo
de fora que a API gravava era uma tentativa de login. A partir desta
parte, ela grava **nomes de pessoas** — dado de terceiros, digitado à mão,
por uma conta que pode ou não ter permissão para isso. Quem pode gravar, o
que se aceita num campo de nome e o que acontece quando a gravação falha
no meio deixam de ser perguntas teóricas.

**O que esta parte não faz, de propósito.** A página de cada irmã (com a
lista das outras e os checkboxes de "já fez") e o registro de designações
foram para a Parte 13; a carga inicial do export do Notion, para a 14. O
recorte tem uma consequência visível: por enquanto, **toda linha da lista
abre a edição**. Quando a página da irmã existir, quem pode ser principal
passa a abrir a própria página.

## Os conceitos

### O nome da tabela é o que o banco guarda, não o que a tela diz

A tela diz "Irmãs". O banco diz `pessoa`. Parece um desencontro, e é uma
separação deliberada entre dois vocabulários que costumam ser tratados
como um só.

| | O vocabulário da tela | O vocabulário do banco |
| --- | --- | --- |
| Fala com | quem usa o sistema hoje | todo código que vai existir |
| Muda quando | o texto fica melhor | o **significado** do dado muda |
| Custo de mudar | trocar uma string | migração, com o sistema em uso |
| Aqui | "Irmãs", "Cadastrar irmã" | `pessoa`, `pessoa_pode_fazer` |

O dono disse que quer, no futuro, cadastrar também irmãos, para outros
tipos de designação. Se a tabela se chamasse `irma`, esse dia exigiria
escolher entre duas coisas ruins: renomear a tabela (e toda chave
estrangeira, toda consulta, todo teste que a cita) com o histórico já
apontando para ela, ou guardar irmãos numa tabela chamada `irma` e viver
com um banco que mente sobre o que tem dentro.

O nome certo, hoje, custa zero. É a "última hora barata" deste caderno
aplicada a uma palavra.

E repare no que **não** veio junto: nenhuma coluna de sexo, de tipo de
pessoa, de reunião. Os irmãos ainda não chegaram, não há regra que use
essas colunas, e coluna sem regra é futuro construído antes da hora — ela
precisaria de valor padrão, de validação, de teste, e ninguém saberia
dizer se o valor está certo. **Preparar o terreno é escolher um nome que
não feche a porta; construir antes da hora é pôr a porta, a maçaneta e a
fechadura num cômodo que ainda não existe.**

### Uma tabela de tipos, e não uma lista escrita numa restrição

As quatro partes da reunião — Iniciando conversas, Cultivando o
interesse, Explicando suas crenças, Fazendo discípulos — poderiam morar
numa restrição `CHECK (tipo IN ('Iniciando conversas', …))`. Moram numa
tabela própria, `tipo_de_parte`, com uma linha por tipo. A diferença é a
de uma lista impressa na parede e de um fichário.

| | `CHECK` com a lista | Tabela `tipo_de_parte` |
| --- | --- | --- |
| Tipo novo | alterar a restrição: migração e deploy | um `INSERT` |
| Tipo que deixa de existir | tirar da lista quebra as linhas antigas | `ativo = false`, e o histórico continua válido |
| Ordem na tela | escrita no código | coluna `ordem` |
| Integridade | o banco confere o texto | chave estrangeira |
| Custo | nenhum a mais | um `JOIN` |

O `CLAUDE.md` diz que outros tipos de designação vão chegar. Com a
tabela, esse dia é um `INSERT`; com o `CHECK`, seria uma versão nova do
sistema. E os quatro tipos entram **pela própria migração**, não por uma
tela de cadastro, porque sem eles o sistema não funciona: são parte do
esquema, e todo banco novo — o de teste, o de um colega, o de produção —
precisa nascer com eles.

### A tabela de ligação, e por que ela tem dois índices

"Partes que pode fazer" é uma relação de **muitos para muitos**: uma irmã
pode fazer várias partes, e cada parte pode ser feita por várias irmãs.
Nenhuma das duas tabelas consegue guardar isso sozinha sem repetir linha
ou empilhar valores numa coluna. A saída clássica é uma terceira tabela,
em que cada linha é um par:

```sql
CREATE TABLE pessoa_pode_fazer (
    pessoa_id bigint NOT NULL
        REFERENCES pessoa (id) ON DELETE CASCADE,
    tipo_de_parte_id bigint NOT NULL
        REFERENCES tipo_de_parte (id) ON DELETE RESTRICT,
    PRIMARY KEY (pessoa_id, tipo_de_parte_id)
)
```

A chave primária é **composta** — as duas colunas juntas — e isso já
resolve uma regra sem código nenhum: marcar a mesma parte duas vezes para
a mesma irmã é uma chave repetida, e o banco recusa.

Agora a parte que costuma passar despercebida. Um índice composto é como
uma lista telefônica ordenada por sobrenome e, dentro do sobrenome, por
nome. Achar todos os "Silva" é rápido: estão juntos. Achar todas as
"Marias" é ler a lista inteira, porque elas estão espalhadas por todos os
sobrenomes. O índice da chave primária está ordenado por `pessoa_id` e,
dentro dela, por tipo. Ele responde bem "o que esta irmã pode fazer?" e
mal "quem pode fazer esta parte?".

A segunda pergunta é exatamente a que a sugestão de duplas vai fazer, lá
na frente: "quem pode conduzir Fazendo discípulos nesta quarta?". Por
isso a migração cria um segundo índice, na ordem inversa:

```sql
CREATE INDEX pessoa_pode_fazer_por_tipo
    ON pessoa_pode_fazer (tipo_de_parte_id)
```

Com trinta irmãs, a diferença não se mede. Ele está aqui porque é um
índice numa tabela vazia — grátis agora, e uma migração depois.

### Autenticado não é autorizado

Esta é a primeira parte em que o sistema pergunta **o que** a pessoa pode
fazer, e não só **quem** ela é. São duas perguntas diferentes, com duas
respostas HTTP diferentes, e confundi-las é comum.

| | Autenticação | Autorização |
| --- | --- | --- |
| Pergunta | quem é você? | você pode fazer isto? |
| Onde mora aqui | `usuario_atual` (Parte 6) | `exigir_administrador` (esta parte) |
| Quando falha | não há sessão válida | a sessão é válida, falta permissão |
| Status | `401` — "identifique-se" | `403` — "eu sei quem você é, e não" |
| O que resolve | entrar de novo | outra conta, ou outro papel |

A coluna `papel` existe desde a Parte 4, com `DEFAULT 'consulta'`, e o
[ADR 0005](adr/0005-login-preparado-para-varios-usuarios.md) previu
contas que só consultam a escala. Ela passou três partes sem ser lida por
ninguém. É aqui que ela começa a trabalhar: **ler** o cadastro é para
qualquer sessão válida; **gravar** é só para `administrador`, e sempre com
o token de CSRF.

### Idempotência: a pergunta que decide se "tente de novo" é seguro

Uma operação é **idempotente** quando repeti-la dá o mesmo resultado que
fazê-la uma vez. Apertar o botão do elevador cinco vezes chama um
elevador. Pôr uma moeda na máquina cinco vezes compra cinco refrigerantes.

| | Idempotente? | Repetir por engano… |
| --- | --- | --- |
| `GET /api/pessoas` | sim | não muda nada |
| `PUT /api/pessoas/7` com os mesmos dados | sim | grava de novo o mesmo estado |
| `POST /api/pessoas` | **não** | cadastra **outra** irmã |

A tabela parece acadêmica, e é o que explica o defeito mais sério desta
parte, contado nas armadilhas. Toda resposta que diz ao cliente "tente de
novo" — um `503`, um `Retry-After` — só é segura se o que foi tentado não
aconteceu. Numa operação idempotente, tanto faz. Num `POST`, "tente de
novo" dito depois de a gravação ter acontecido é uma instrução para
duplicar.

## As decisões, uma a uma

### Nome sem `UNIQUE`, e um aviso em vez de um bloqueio

A tentação é pôr `UNIQUE` no nome: evitaria cadastrar a mesma irmã duas
vezes. Mas duas irmãs podem ter o mesmo nome, e numa congregação de
trinta pessoas isso não é hipótese distante. Com `UNIQUE`, o banco
impediria o cadastro da segunda, e o dono teria de inventar uma grafia
diferente só para o sistema aceitar.

O que ficou foi o princípio de interface do projeto — **o sistema
sinaliza, nunca bloqueia**. Enquanto a pessoa digita, a tela compara o
nome com os já cadastrados e, se bater, diz: "Já existe uma irmã com este
nome. Dá para salvar assim mesmo, se forem pessoas diferentes." O botão
continua funcionando.

A comparação usa o comparador de [`ordenar.ts`](../front/src/ordenar.ts):

```ts
const COMPARADOR = new Intl.Collator("pt-BR", { sensitivity: "base" });

export function mesmoNome(a: string, b: string): boolean {
  return COMPARADOR.compare(a.trim(), b.trim()) === 0;
}
```

O `sensitivity: "base"` é o que faz "irma alfa" bater com "Irmã Alfa":
ele ignora acento e maiúscula na comparação de igualdade. Um `===` não
avisaria, e o caso mais provável de cadastro repetido é justamente alguém
digitando rápido, sem acento.

O custo da decisão é real e fica anotado: **o banco não tem mais nenhuma
defesa contra duplicata**. Tudo depende de a tela avisar e de nenhum
caminho gravar duas vezes sem querer. Guarde isso — é o que torna a
primeira armadilha tão grave.

### Sem rota de apagar: desativar

Não existe `DELETE /api/pessoas/{id}`. Irmã que sai da escala é
desativada, com `ativa: false` no `PUT`, e vai para um grupo "Mostrar
desativadas" no fim da lista, fora da contagem e ao alcance de um toque
para reativar.

O motivo é o histórico que vai chegar na Parte 13. Uma designação aponta
para duas pessoas; se uma delas pudesse ser apagada, o registro de "Irmã Alfa
foi principal com Irmã Beta em março" passaria a apontar para o nada. A
migração já deixa escrito o que vai acontecer: a chave estrangeira das
designações será `ON DELETE RESTRICT`, e aí **o banco** impede o
apagamento de quem aparece no histórico. Hoje, a rota simplesmente não
existe — e há um teste que confere o `405`.

E a desativação não pede "tem certeza?". Ela se desfaz com um toque, e
confirmação para o que é reversível ensina a pessoa a clicar em "sim" sem
ler — o que tira o valor da confirmação no dia em que ela for necessária
de verdade.

### `CASCADE` de um lado, `RESTRICT` do outro

Na tabela de ligação, as duas chaves estrangeiras têm comportamentos
opostos ao apagar, e cada um diz algo sobre o dado:

- `pessoa_id … ON DELETE CASCADE`: "o que ela pode fazer" é um atributo
  da pessoa. Se ela deixasse de existir, esse atributo não teria a quem
  pertencer.
- `tipo_de_parte_id … ON DELETE RESTRICT`: um tipo em uso não pode sumir
  debaixo das irmãs que o fazem. Tipo que sai de cena é desativado, como
  a pessoa.

Como não há rota que apague pessoa, o `CASCADE` hoje só age quando os
testes limpam o que criaram. Ele está certo mesmo assim, porque descreve
a relação — e a relação é o que o próximo leitor do esquema vai procurar.

### A ordem alfabética é do front, porque o banco não sabe português

A lista chega da API em ordem de cadastro, e quem põe em ordem alfabética
é o front, com o mesmo `Intl.Collator("pt-BR")`. Parece trabalho no lugar
errado — ordenar é o que banco faz de melhor — e seria, se o banco
soubesse ordenar português.

A imagem do PostgreSQL usada aqui é a Alpine, que usa a biblioteca C
`musl`. A `musl` não implementa ordenação por idioma: o banco declara
`en_US.utf8`, e ordena por código de caractere. O experimento 2 mostra o
resultado — "Irmã Érica" depois de "Irmã Fabiana", e um nome digitado em
minúscula depois de todos. O `ORDER BY` não dá erro; ele só ordena
errado, e ninguém percebe até ter trinta nomes na tela.

As alternativas eram duas, e ambas piores para agora: trocar a imagem do
banco (maior, e uma mudança de infraestrutura para resolver um detalhe de
tela) ou configurar uma *collation* ICU no PostgreSQL (possível, e mais
uma peça para acertar também no banco gerenciado de produção). Com trinta
nomes, ordenar no navegador custa nada, e o `Intl.Collator` é a mesma
ferramenta que o aviso de nome repetido já usa.

### Uma consulta para a lista inteira

A lista precisa de cada irmã **com** as partes que ela pode fazer. O jeito
ingênuo é uma consulta para as irmãs e, para cada uma, outra consulta para
as partes: 31 idas ao banco para 30 irmãs, o famoso problema do "N+1".
A consulta de [`pessoas.py`](../api/app/pessoas.py) faz tudo de uma vez:

```sql
SELECT p.id, p.nome, p.so_ajudante, p.ativa,
       COALESCE(
           array_agg(t.id ORDER BY t.ordem, t.id) FILTER (WHERE t.id IS NOT NULL),
           '{}'
       )
  FROM pessoa p
  LEFT JOIN pessoa_pode_fazer f ON f.pessoa_id = p.id
  LEFT JOIN tipo_de_parte t ON t.id = f.tipo_de_parte_id AND t.ativo
```

Três detalhes, cada um corrigindo um defeito que não daria erro.

O `LEFT JOIN` mantém quem não tem parte nenhuma — quem é só ajudante —, e
para essa pessoa ele produz uma linha com `t.id` nulo. Sem o `FILTER`, o
`array_agg` juntaria esse nulo e a lista viria `[None]` em vez de vazia: o
front receberia uma parte de id nulo.

O `AND t.ativo` fica **na condição do `JOIN`**, e não no `WHERE`. No
`WHERE`, ele descartaria a pessoa inteira que só tivesse partes de tipos
desativados; no `JOIN`, descarta só a parte. E a parte de um tipo
desativado precisa sumir da resposta por um motivo prático: se ela
viesse, o front a reenviaria no próximo `PUT` e levaria `422` por um tipo
que ele nem mostra na tela.

E o `ORDER BY t.ordem, t.id` tem desempate. A coluna `ordem` não é única;
sem o `id` no fim, duas partes de mesma ordem poderiam trocar de lugar
entre uma consulta e a seguinte, e um teste que comparasse listas
falharia de vez em quando, sem ninguém ter mudado nada.

### Cada escrita é uma transação só — e a leitura de volta mora dentro dela

Cadastrar uma irmã grava em duas tabelas: a linha em `pessoa` e as linhas
em `pessoa_pode_fazer`. Se a segunda gravação falhar, a primeira não pode
ficar — sobraria uma irmã sem as partes que foram pedidas para ela, e
nada na tela diria isso.

O `conexao()` de [`banco.py`](../api/app/banco.py) já resolve: ele empresta uma conexão do pool, e o
pool confirma a transação ao fim do bloco `with`, ou a desfaz se algo
levantar exceção no meio. A função `criar` usa isso em quatro passos:

```python
with conexao() as conn, conn.cursor() as cursor:
    cursor.execute("INSERT INTO pessoa (nome, so_ajudante) VALUES (%s, %s) RETURNING id", …)
    pessoa_id = …
    _conferir_tipos(cursor, partes)
    _gravar_partes(cursor, pessoa_id, partes)
    pessoa = _buscar(cursor, pessoa_id)
```

Repare em duas escolhas de ordem.

**A conferência dos tipos vem depois do `INSERT`, e não antes.** Parece
desperdício gravar para depois descobrir que não podia. Mas, dentro da
transação, é o uso mais natural dela: se o tipo for inválido, a exceção
desfaz o `INSERT` junto. Conferir antes exigiria que nada mudasse entre a
conferência e a gravação — o que, fora da transação, ninguém garante.

**A leitura de volta usa o mesmo cursor.** O `_buscar` recebe o cursor de
quem chamou, em vez de abrir uma conexão própria. Na primeira versão não
era assim, e essa diferença de uma linha é a armadilha mais grave da
parte.

A edição segue o mesmo desenho, com uma ordem pensada para a resposta:

```python
cursor.execute("UPDATE pessoa SET … WHERE id = %s", …)
if cursor.rowcount == 0:
    return None                       # → 404
_conferir_tipos(cursor, partes)       # → 422, com o UPDATE desfeito
cursor.execute("DELETE FROM pessoa_pode_fazer WHERE pessoa_id = %s", …)
_gravar_partes(cursor, pessoa_id, partes)
```

O `UPDATE` vem primeiro para que "essa irmã não existe" seja respondido
antes de "esse tipo é inválido". Um id errado é o erro mais fundamental
dos dois — não adianta corrigir o tipo de uma irmã que não existe —, e é
ele que a tela precisa ouvir. E as partes são **substituídas**, apagando
as antigas e gravando as novas: dentro da transação, ninguém de fora vê o
instante em que a irmã ficou sem parte nenhuma.

### Atomicidade provada, e não presumida

Dizer "está numa transação, então é atômico" é uma afirmação sobre o
código. Um teste precisa prová-la, e o jeito óbvio de testar não prova.

O óbvio seria mandar um tipo inválido e conferir que nada foi gravado. Mas
esse teste passaria também se a recusa acontecesse **antes** de qualquer
gravação — ele não distingue "desfez" de "nunca fez". O teste que prova
precisa provocar a falha exatamente entre as duas gravações:

```python
def _explodir(*_: object) -> None:
    raise RuntimeError("falha provocada no meio da gravação")

monkeypatch.setattr(pessoas, "_gravar_partes", _explodir)

with pytest.raises(RuntimeError, match="falha provocada"):
    pessoas.criar(NOME, False, [tipos[0]])

assert _quantas() == antes
```

O `monkeypatch` troca a função que grava as partes por uma que explode.
Quando ela é chamada, o `INSERT` da pessoa **já aconteceu**. Se a contagem
volta ao que era, foi a transação que desfez. Na edição, o teste confere o
outro lado: depois da explosão, o nome antigo e as partes antigas voltaram
— o `UPDATE` e o `DELETE` foram desfeitos juntos.

### As regras entre campos, e onde o erro aparece

Há duas regras que ligam `so_ajudante` e `partes`: quem **não** é só
ajudante precisa de ao menos uma parte (senão seria uma principal que não
conduz nada); quem **é** só ajudante não tem partes (a lista diz o que ela
conduz, e ela não conduz). O reflexo, em Pydantic, é um validador do
modelo inteiro. Ficou um validador **do campo `partes`**, em
[`rotas_pessoas.py`](../api/app/rotas_pessoas.py):

```python
so_ajudante: bool = False

partes: list[Annotated[int, Field(gt=0)]] = Field(
    default_factory=list, max_length=MAXIMO_DE_PARTES, validate_default=True
)

@field_validator("partes")
@classmethod
def _partes_combinam_com_o_papel(cls, partes, info): …
```

A razão é onde o erro sai. O tratador de validação do `main.py`, desde a
Parte 5, devolve para cada problema o **campo** e o **tipo** do erro. Um
validador de modelo sairia com um campo vazio, e o front não saberia
debaixo de qual pergunta pendurar a mensagem. Como validador de `partes`,
ele sai como `["body", "partes"]`, `partes_obrigatorias`.

Duas linhas do trecho acima têm função escondida. O `so_ajudante` é
declarado **antes** de `partes` porque o Pydantic valida na ordem da
declaração, e o validador de `partes` lê o outro campo em `info.data`. E o
`validate_default=True` existe porque, sem ele, um corpo que simplesmente
não mandasse `partes` usaria a lista vazia **sem passar pelo validador** —
e "não é só ajudante e não tem parte nenhuma" gravaria calado. Há um caso
de teste só para o corpo sem o campo.

### O papel: comparar com quem pode, e o servidor como barreira

A dependência nova, em [`dependencias.py`](../api/app/dependencias.py), é
curta:

```python
PAPEL_ADMINISTRADOR = "administrador"

def exigir_administrador(usuario: …) -> Autenticado:
    if usuario.papel != PAPEL_ADMINISTRADOR:
        raise HTTPException(status_code=403, detail="sem_permissao", …)
    return usuario
```

O detalhe que importa é o **sentido** da comparação. Daria para escrever
`if usuario.papel == "consulta": recusar`, e hoje, com dois papéis, as
duas versões fazem o mesmo. No dia em que surgir um terceiro papel — um
"revisor", digamos —, a versão negativa o deixaria gravar sem que ninguém
tivesse decidido isso; a positiva o recusa até alguém decidir o contrário.
É **falhar fechado**, o mesmo princípio do `DEFAULT 'consulta'` da Parte
4: quando a informação falta, concede-se o mínimo.

Cada rota declara na assinatura o que exige, e a leitura é imediata:

```python
@roteador.post("/pessoas", status_code=status.HTTP_201_CREATED)
def criar(dados: DadosDaPessoa, _: ExigeAdministrador, __: ExigeCsrf) -> PessoaResposta:
```

No front, quem só consulta vê a lista, mas não vê o botão **Cadastrar
irmã**, e as linhas não são links. Isso é cortesia, não segurança: é para
não oferecer um caminho que termina em erro. A barreira é o servidor, que
recusa com `403` de qualquer jeito — o front é só um dos jeitos de chamar
a API, e qualquer pessoa com um `curl` e uma sessão de consulta chegaria
direto na rota.

### Um teste que olha a estrutura, além do comportamento

Os testes de permissão provam que as duas rotas de escrita de hoje
recusam quem só consulta e quem não manda CSRF. Eles não dizem nada sobre
a rota que alguém vai escrever na Parte 13. Esquecer o `ExigeAdministrador`
numa rota nova é exatamente o tipo de erro que não quebra nada: a rota
funciona, os testes dela passam, e ela aceita gravação de qualquer sessão.

Por isso existe `test_toda_rota_que_grava_exige_papel_e_csrf`. Ele não
chama rota nenhuma: percorre **todas** as rotas da aplicação, e exige que
cada uma que não seja `GET` tenha as duas dependências na árvore de
dependências. Uma rota nova que grave sem elas quebra a suíte no dia em
que nasce. Login e logout ficam de fora por natureza — o login é como se
ganha a sessão, e o logout serve a qualquer papel.

E este teste tem uma história própria, que está nas armadilhas: a
primeira versão dele passava sem testar nada.

### `no-store` no roteador inteiro

As respostas carregam nomes de pessoas. Sem `Cache-Control: no-store`, um
proxy no caminho ou o cache do navegador num computador compartilhado
poderia guardar a lista. A declaração mora **no roteador**, como
dependência, e não em cada rota — uma rota nova que esquecesse iria para
o cache sem ninguém notar.

Mas há uma sutileza: a dependência só marca as respostas de **sucesso**.
Quando uma rota levanta `HTTPException`, o FastAPI monta uma resposta
nova, que não herda o cabeçalho. Por isso cada exceção daqui — `404`,
`422`, `403` — carrega o `no-store` por conta própria. O teste confere as
cinco respostas de sucesso, e o `curl` do experimento 3 mostra o `401`
com o cabeçalho.

### O `503` do pool, para todas as rotas de uma vez

Desde a Parte 5, pool de conexões esgotado responde `503`, e não `500`: o
serviço está ocupado, não quebrado, e um `500` levaria um orquestrador a
reiniciar um processo que só estava cheio. Até aqui, isso era feito rota a
rota, com um `try` em volta de cada acesso ao banco.

Com as rotas de pessoas, cada rota nova precisaria lembrar do mesmo `try`,
e a que esquecesse mentiria no status. Agora há um tratador global, no
[`main.py`](../api/app/main.py):

```python
@app.exception_handler(PoolTimeout)
async def pool_esgotado(pedido: Request, _: PoolTimeout) -> JSONResponse:
    registro.warning("pool de conexões esgotado: %s %s", pedido.method, pedido.url.path)
    …
```

E ele **registra no log**. Pool esgotado é exatamente o sinal que quem
opera o sistema precisa ver; um `503` que ninguém registra é um problema
que só se descobre pela reclamação de quem usa. E é "o caminho preguiçoso
é o caminho correto" de novo: quem escrever a próxima rota não precisa
lembrar de nada.

### O front: uma tela para cadastrar e editar

[`FormularioIrma.tsx`](../front/src/telas/FormularioIrma.tsx) serve aos
dois endereços, `/irmas/nova` e `/irmas/:id/editar`, e o endereço decide
se ela abre vazia ou preenchida. Duas telas parecidas divergem devagar:
um ajuste feito numa e esquecido na outra, e o formulário de edição passa
a aceitar o que o de cadastro recusa.

Algumas decisões dela merecem uma frase cada.

**As partes somem quando "Só ajudante" é marcado, em vez de desabilitar.**
Quatro caixas apagadas parecem defeito, e a frase ao lado já diz por que
as partes não se aplicam. E as marcações ficam guardadas: desmarcar "Só
ajudante" devolve as caixas como estavam.

**A caixa de seleção é o `<input type="checkbox">` nativo**, com um
desenho por cima, no componente [`Caixa`](../front/src/componentes/Caixa.tsx).
É o nativo que recebe o foco, o espaço do teclado e o toque, e que o
leitor de tela anuncia. Trocá-lo por uma `<div>` clicável exigiria refazer
tudo isso à mão — e o que se esquece de refazer é justamente o que alguém
precisava.

**Um endereço que não é número é irmã que não existe.** `/irmas/abc/editar`
daria `Number("abc")`, que é `NaN`; a API responderia `422`, e a tela o
traduziria como "verifique a internet". A tela confere antes e diz a
verdade, sem perguntar nada à API.

**Depois de salvar, a navegação é `replace`.** É o REPLACE do capítulo
anterior finalmente em uso: o voltar do navegador não deve reabrir o
formulário com os dados de antes de salvar.

### O aviso que fica, e o recado que não volta

Ao salvar, a lista mostra "Irmã Gama cadastrada." e destaca a linha. Dois
cuidados nesse aviso.

Ele **fica** até a pessoa sair da tela, em vez de sumir em cinco segundos
como uma notificação passageira. Quem usa o sistema uma vez por mês pode
ter desviado o olho para o Hourglass justo nos cinco segundos em que o
aviso existiu. E ele recebe o foco no lugar do título, pela marca
`data-foco-inicial` que a `Estrutura` agora respeita: quem acabou de
salvar quer saber, antes de tudo, se deu certo.

O texto do aviso viaja no `state` da navegação — um pacote que acompanha
a entrada do histórico. Só que o `state` **sobrevive a um F5** e ao voltar
para aquela entrada. Sem cuidado, "Irmã Gama cadastrada." reapareceria
uma hora depois, ao recarregar a lista, como se tivesse acabado de
acontecer. O `useRecado` da [`Irmas.tsx`](../front/src/telas/Irmas.tsx)
lê o recado uma vez, guarda no estado do componente e o tira do histórico
com um `replace` no mesmo caminho. Como o caminho não muda, a `Estrutura`
não trata isso como troca de tela — a lição do `pathname` da Parte 11
pagando de novo.

E fica resolvida, de um jeito mais simples do que se previa, a pendência
que o capítulo anterior deixou para esta parte: como o `key={pathname}`
remonta a lista a cada visita, ela é sempre buscada de novo, com
esqueleto; a regra é que a lista anima **quando os dados chegam no lugar
do esqueleto**, e as desativadas, dentro do `<details>`, nunca animam.

## Os experimentos

### 1. O esquema, como o banco o vê

A migração, aplicada durante a implementação, deixou esta linha no log do
Alembic:

```
INFO  [alembic.runtime.migration] Running upgrade 04937881142d -> f60032e2bebe, criar tabelas de pessoa
```

E o banco, perguntado diretamente, confirma o que o capítulo afirma sobre
a tabela de ligação:

```
$ docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d pessoa_pode_fazer"'
              Table "public.pessoa_pode_fazer"
      Column      |  Type  | Collation | Nullable | Default 
------------------+--------+-----------+----------+---------
 pessoa_id        | bigint |           | not null | 
 tipo_de_parte_id | bigint |           | not null | 
Indexes:
    "pessoa_pode_fazer_pkey" PRIMARY KEY, btree (pessoa_id, tipo_de_parte_id)
    "pessoa_pode_fazer_por_tipo" btree (tipo_de_parte_id)
Foreign-key constraints:
    "pessoa_pode_fazer_pessoa_id_fkey" FOREIGN KEY (pessoa_id) REFERENCES pessoa(id) ON DELETE CASCADE
    "pessoa_pode_fazer_tipo_de_parte_id_fkey" FOREIGN KEY (tipo_de_parte_id) REFERENCES tipo_de_parte(id) ON DELETE RESTRICT
```

Os dois índices estão lá, em ordens opostas: a chave primária começa por
`pessoa_id`, o outro por `tipo_de_parte_id` — as duas perguntas, "o que
ela faz" e "quem faz isto". E as duas chaves estrangeiras mostram os
comportamentos opostos ao apagar.

Os tipos semeados pela migração:

```
 id |          nome           | ordem | ativo 
----+-------------------------+-------+-------
  1 | Iniciando conversas     |     1 | t
  2 | Cultivando o interesse  |     2 | t
  3 | Explicando suas crenças |     3 | t
  4 | Fazendo discípulos      |     4 | t
(4 rows)
```

Ids de 1 a 4 aqui. Os testes, mesmo assim, **não** escrevem esses números
— a armadilha correspondente conta por quê.

### 2. O banco que não sabe português

Os mesmos quatro nomes, ordenados de três jeitos. Primeiro pelo próprio
PostgreSQL, junto com a *collation* que ele declara:

```
collation do banco: ('en_US.utf8', 'c')
ORDER BY do banco: ['Irmã Elisa', 'Irmã Fabiana', 'Irmã Érica', 'irmã Beatriz']
```

Depois no navegador — o Node do container do front —, com o `sort()` sem
argumento e com o `Intl.Collator`:

```
$ docker run --rm mii-front:dev node -e '…'
sort():        [ 'Irmã Elisa', 'Irmã Fabiana', 'Irmã Érica', 'irmã Beatriz' ]
Intl.Collator: [ 'irmã Beatriz', 'Irmã Elisa', 'Irmã Érica', 'Irmã Fabiana' ]
"Irmã Alfa" x "irma alfa": 0
"Irmã Alfa" === "irma alfa": false
```

A primeira linha é a que ensina. O banco **declara** `en_US.utf8` e ordena
exatamente como o `sort()` ingênuo do JavaScript: por código de
caractere, com o `É` depois do `F` e a minúscula depois de tudo. Nenhum
erro, nenhum aviso — só uma ordem errada, que com três nomes passa
despercebida e com trinta vira "o sistema bagunça a lista".

As duas últimas linhas são o aviso de nome repetido: para o comparador,
"Irmã Alfa" e "irma alfa" são o mesmo nome (`0`); para o `===`, não.

### 3. Sem sessão não se lê, e apagar não existe

```
$ for m in GET POST DELETE; do … curl -X $m localhost:8000/api/pessoas/1; done
GET    /api/pessoas/1 -> 401
POST   /api/pessoas/1 -> 411
DELETE /api/pessoas/1 -> 405

$ curl -s -i localhost:8000/api/pessoas
HTTP/1.1 401 Unauthorized
cache-control: no-store
{"detail":"nao_autenticado"}
```

O `401` vem com `no-store` — uma resposta de erro, que não herda o
cabeçalho do roteador, levando-o por conta própria. O `DELETE` é `405`,
*Method Not Allowed*: a rota não está protegida, ela não existe. (O `411`
do `POST` sem corpo é o limite de tamanho da Parte 5 recusando uma
requisição sem `Content-Length` antes de qualquer outra coisa, e não tem
relação com esta parte.)

### 4. O caractere que o banco recusa, e o que ele aceita calado

O NUL, mandado ao banco pelo mesmo driver que a API usa:

```
psycopg DataError PostgreSQL text fields cannot contain NUL (0x00) bytes
```

O PostgreSQL não guarda NUL em campo de texto, e o psycopg recusa o valor
antes de enviá-lo. Sem a validação desta parte, essa exceção subiria até
o FastAPI como erro não tratado: `500`, para uma entrada que é apenas
inválida.

O espaço de largura zero é o caso inverso, e pior:

```
U+200B no CHECK do banco: (True, 1)
```

O `btrim(nome) <> ''` do `CHECK` dá **verdadeiro** — para o banco, é um
nome de um caractere, não vazio. E o `strip()` do Python também não o
tira. O que decide é a categoria Unicode de cada caractere:

```
'\x00' Cc '\x00'
'​' Cf '​'
'‮' Cf '‮'
'A' Lu 'A'
'ã' Ll 'ã'
' ' Zs ''
```

A segunda coluna é a categoria; a terceira, o que sobra depois do
`strip()`. Só o espaço comum (`Zs`) é removido. Os três problemáticos
estão nas categorias que começam com `C` — `Cc`, controle, e `Cf`,
formatação — e passam intactos pelo `strip()`. Letras são `L`. É isso que
a regra `nome_caractere_invalido` recusa.

### 5. O roteador que o laço não via

A inspeção que explicou por que o teste estrutural não testava nada:

```
$ docker compose run --rm -T api python - <<'EOF'
…
fastapi 0.141.1
starlette.routing Route /openapi.json {'GET', 'HEAD'}
starlette.routing Route /docs {'GET', 'HEAD'}
starlette.routing Route /docs/oauth2-redirect {'GET', 'HEAD'}
starlette.routing Route /redoc {'GET', 'HEAD'}
fastapi.routing _IncludedRouter None None
fastapi.routing _IncludedRouter None None
fastapi.routing APIRoute /saude {'GET'}
fastapi.routing APIRoute /saude/pronto {'GET'}
```

Não há uma única rota `/api` nessa lista. O login e as pessoas estão
dentro dos dois `_IncludedRouter`, sem caminho e sem método no primeiro
nível. Um laço que procurasse `APIRoute` em `app.routes` encontraria só
`/saude` e `/saude/pronto` — as duas `GET`, as duas puladas. E a lista de
rotas de escrita a conferir sairia vazia.

### 6. Quebrar de propósito: o teste de mutação

Um teste verde diz "o código faz o que o teste confere". Ele não diz se o
teste confere alguma coisa. O jeito de saber é **quebrar o código de
propósito** e ver se o teste percebe — é o que se chama teste de mutação,
feito aqui à mão.

A mutação: no `PUT`, trocar `_: ExigeAdministrador` por `_: UsuarioAtual`
— exatamente o esquecimento que o teste estrutural existe para pegar. Numa
cópia do código **dentro do container**, sem tocar no repositório:

```
$ docker compose run --rm -T api sh -c 'cp -r /app /tmp/m && cd /tmp/m && … && pytest -q tests/test_pessoas.py'
214:    _: UsuarioAtual,
=========================== short test summary info ============================
FAILED tests/test_pessoas.py::test_quem_so_consulta_nao_grava[PUT-/api/pessoas/1]
FAILED tests/test_pessoas.py::test_toda_rota_que_grava_exige_papel_e_csrf - a...
========================= 2 failed, 37 passed in 6.64s =========================
```

Dois vermelhos: o teste de comportamento (quem só consulta conseguiu
gravar) e o estrutural (uma rota de escrita sem a dependência). Esse é o
resultado **depois** da correção. Com a primeira versão do teste
estrutural, a mesma mutação tinha dado isto:

```
FAILED tests/test_pessoas.py::test_quem_so_consulta_nao_grava[PUT-/api/pessoas/1]
1 failed, 38 passed
```

Um vermelho só. O teste estrutural, o que protege as rotas de amanhã,
tinha passado com a proteção arrancada. Sem a mutação, ninguém saberia —
ele estava verde desde o primeiro dia.

O mesmo foi feito no front, com a correção do foco. A mutação: forçar
`key={carga.nome}` no `Cabecalho` do formulário, o que faz o `<h1>` ser
desmontado e remontado a cada estado da carga:

```
$ docker run --rm -e NO_COLOR=1 mii-front:dev sh -c 'sed -i "s|<Cabecalho titulo=…|<Cabecalho key={carga.nome} titulo=…|" … && npx vitest run src/telas/Irmas.test.tsx -t "foco fica no título"'
92:      <Cabecalho key={carga.nome} titulo={pessoa ? `Editar ${pessoa.nome}` : aba} aba={aba} />
 ❯ src/telas/Irmas.test.tsx (20 tests | 1 failed | 19 skipped) 263ms
     × vindo da lista, o foco fica no título mesmo depois de os dados chegarem 261ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  1 failed (1)
      Tests  1 failed | 19 skipped (20)
```

O teste pega. Os dezenove "skipped" são o filtro `-t`, que rodou só esse.

### 7. A suíte, e o banco depois dela

```
$ docker compose run --rm api pytest -q
collected 91 items

tests/test_config.py ..                                                  [  2%]
tests/test_login.py ..........                                           [ 13%]
tests/test_pessoas.py .......................................            [ 56%]
tests/test_rede.py .......                                               [ 63%]
tests/test_saude.py .....                                                [ 69%]
tests/test_seguranca.py ..........                                       [ 80%]
tests/test_sessao.py ..................                                  [100%]

============================= 91 passed in 14.50s ==============================

$ docker compose run --rm api sh -c 'ruff check . && mypy'
All checks passed!
Success: no issues found in 24 source files

$ docker run --rm -e NO_COLOR=1 mii-front:dev npm run teste
 ✓ src/api/cliente.test.ts (9 tests) 23ms
 ✓ src/App.test.tsx (11 tests) 766ms
 ✓ src/componentes/TelaDeLogin.test.tsx (10 tests) 979ms
 ✓ src/telas/Irmas.test.tsx (20 tests) 1639ms

 Test Files  4 passed (4)
      Tests  50 passed (50)
```

Trinta e nove testes novos no backend, vinte no front. E, porque os
testes do backend rodam contra o banco de desenvolvimento, a conferência
que importa vem depois deles — quantas pessoas, quantas ligações e o papel
das contas que existem:

```
$ docker compose exec -T db sh -c "psql … -At -c \"select (select count(*) from pessoa), (select count(*) from pessoa_pode_fazer), string_agg(papel, ',') from usuario\""
0|0|administrador
```

Nenhuma pessoa de teste sobrou, nenhuma ligação órfã, e a única conta do
banco — a do dono — continua administradora, apesar de um teste rebaixar
**uma** conta para `consulta`. Essa leitura foi feita depois da suíte e
depois das mutações.

### 8. Quanto a parte pesou no navegador

```
$ docker run --rm mii-front:build sh -c 'for f in dist/assets/*.js dist/assets/*.css; do …; done'
dist/assets/index-D6cXA9Qh.js  278079 bytes   (gzip: 87184)
dist/assets/index-BMjrsreR.css  18915 bytes   (gzip: 4172)
```

No fim da Parte 11, o JavaScript tinha 266155 bytes (83917 comprimidos).
Duas telas, um componente e as funções de API somaram cerca de 3,2 KB
comprimidos — nenhuma dependência nova.

## Armadilhas desta parte

As três revisões — backend, segurança e front — leram a implementação
antes de ela ser dada como pronta. Quase tudo o que segue foi encontrado
assim, e quase nada daria erro.

**A duplicata que o "tente de novo" fabricava.** É a falha silenciosa da
parte, e a mais instrutiva. A primeira versão de `criar` fazia assim:
gravava a pessoa e as partes, **fechava a transação**, e chamava a função
pública `buscar`, que pedia **outra conexão** ao pool para ler o que tinha
acabado de gravar.

Agora imagine o pool cheio exatamente no segundo pedido. O
`PoolTimeout` sobe, o tratador global responde, honestamente, `503` com
`Retry-After` — "ocupado, tente de novo". Só que a irmã **já está
gravada**: a transação foi confirmada antes da leitura. A tela mostra "O
sistema está ocupado. Tente de novo em instantes.", o dono toca em Salvar
outra vez, e nasce uma segunda irmã idêntica.

E nada acusa. O nome não é `UNIQUE`, por decisão. O aviso de nome repetido
só aparece enquanto se digita, com a lista carregada na abertura do
formulário — que não tem a primeira cópia. A lista passa a ter duas "Irmã
Gama", e quando isso for notado, uma delas pode já ter designações.

A correção é a da seção das decisões: `_buscar(cursor, pessoa_id)` dentro
da mesma transação. O pool não é mais consultado depois da gravação, e se
faltar conexão, falta **antes**, quando nada foi gravado e o `503` diz a
verdade. De brinde, cada escrita usa uma conexão em vez de duas.

> A regra geral: **um status que manda tentar de novo só é seguro se nada
> aconteceu.** Em operação idempotente, tanto faz. Em `POST`, antes de
> responder "tente de novo", pergunte se a coisa já não foi feita.

**O teste que percorria uma lista vazia.** O teste estrutural passou desde
a primeira versão, e passou com o `PUT` desprotegido de propósito — é o
`1 failed, 38 passed` do experimento 6. A causa está no experimento 5: no
FastAPI 0.141.1, o `include_router` não desmonta mais o roteador em rotas
soltas; ele entra em `app.routes` como um objeto só, um `_IncludedRouter`,
que guarda o roteador original em `original_router`. O laço olhava o
primeiro nível, não encontrava nenhuma rota `/api`, conferia **zero**
rotas, e concluía que nenhuma estava faltando.

Um teste que percorre uma lista e confere cada item **passa em silêncio
quando a lista vem vazia**. A correção tem duas metades, e a segunda é a
importante. A primeira é descer recursivamente pelos `original_router`. A
segunda é a última linha do teste:

```python
assert {("POST", "/api/pessoas"), ("PUT", "/api/pessoas/{pessoa_id}")} <= conferidas
```

Ela exige que as rotas conhecidas **tenham sido encontradas**. Se uma
versão futura do FastAPI mudar a estrutura de novo, o teste não volta a
passar vazio: ele falha dizendo que não achou as rotas que sabe que
existem. E vale reparar como o defeito foi achado — não por leitura, mas
porque alguém quebrou o código e esperou dois vermelhos.

**Caracteres que ninguém digita, e que fazem estrago.** O campo de nome
tinha `max_length`, `strip()` e o `CHECK` do banco, e parecia coberto. Três
caracteres atravessavam:

- o **NUL** (`\x00`) passava pelo Pydantic e virava `500` no banco — o
  experimento 4 mostra o `DataError`;
- o **espaço de largura zero** (U+200B) passava pelo `strip()` e pelo
  `CHECK`, e gravava um nome que aparece vazio na lista;
- a **inversão bidirecional** (U+202E) faz o texto se exibir de trás para
  frente, e um nome pode se passar por outro.

Nenhum deles aparece digitando; todos aparecem colando de outro lugar ou
chamando a API diretamente. A correção não foi uma lista dos três, e sim
a família inteira: recusar qualquer caractere de categoria Unicode
começada por `C`, com o erro `nome_caractere_invalido`. Lista de
proibidos esquece o quarto caractere; categoria não.

**O título desmontado no meio da carga.** A `Estrutura` da Parte 11 leva o
foco ao `<h1>` assim que a tela monta. No formulário, a tela monta
**carregando** — e a primeira versão desenhava um cabeçalho por estado: um
no "Carregando…", outro no formulário pronto. Quando os dados chegavam, o
React desmontava o `<h1>` que tinha o foco e montava outro. O foco caía no
`<body>`, e o leitor de tela ficava mudo. Para quem enxerga, nada mudava
na tela.

A correção é um cabeçalho único, do carregando ao pronto, que só troca o
texto ("Editar irmã" vira "Editar Irmã Alfa") — o elemento continua o
mesmo. O teste que protege isso é o que a mutação do experimento 6
quebrou.

**`requestAnimationFrame` como palpite.** Para levar o foco à mensagem de
erro depois de um salvamento recusado, a primeira versão esperava um
quadro de animação e chamava `focus()`. É um palpite sobre quando o React
termina de desenhar, e depois de um `await` o palpite pode errar: o bloco
ainda não existe, o `focus()` não acha nada, e o foco se perde sem erro.
Virou um `useEffect` que depende do erro, e que por definição roda depois
de o bloco estar no DOM.

**Acessibilidade que a revisão pegou e ninguém ouviria.** Três defeitos
da mesma família:

- `aria-invalid` no `<fieldset>` das partes: o `<fieldset>` tem papel de
  grupo, e grupo não aceita esse atributo — o leitor de tela o ignora ou
  anuncia de um jeito imprevisível. O erro passou a ser marcado por
  classe, para o estilo, e ligado por `aria-describedby` ao **primeiro
  checkbox**, que é para onde o foco vai;
- o `aria-label` da linha da lista substituía todo o texto visível, e
  **escondia "Desativada"**: quem enxergava via a etiqueta, quem ouvia não
  ouvia. O rótulo passou a incluir o estado;
- `/irmas/abc/editar` virava `NaN`, contado nas decisões.

**A mensagem de 403 que mentia para o administrador.** O `403` vem de dois
lugares: papel sem permissão e token de CSRF inválido, e o front não tem
como distinguir um do outro pelo status. A primeira mensagem falava de
falta de permissão da conta — falsa para o administrador cujo token de
CSRF venceu. Ele leria que não pode gravar, sendo o dono do sistema. A mensagem virou "Não foi possível salvar com esta sessão.
Recarregue a página e tente de novo", que é verdadeira nos dois casos.

**O corpo sem `partes` que passava calado.** Sem `validate_default=True`,
o Pydantic não roda o validador de um campo que usou o valor padrão. Um
corpo sem a chave `partes` gravaria uma principal sem parte nenhuma — a
regra estava escrita, testada com `partes: []`, e contornada pela ausência
do campo. Há um caso de teste só para isso.

**Os testes rodam no banco de verdade de quem desenvolve.** A suíte do
backend usa o mesmo banco do `docker compose`, onde está a conta do dono.
Um `DELETE FROM pessoa` num `teardown` — o jeito mais comum de limpar
entre testes — apagaria, no dia em que o cadastro real existir nessa
máquina, as trinta irmãs de verdade. Por isso a fixture `criadas` anota o
id de cada pessoa que o teste criou e apaga **só essas**. E cada teste de
recusa confere a contagem antes e depois e, se um `201` escapar por uma
regressão, anota o id mesmo assim — para que o teste falhe sem deixar
lixo. O experimento 7 é a conferência.

**Os ids 1 a 4 que só existem no seu banco.** Os tipos de parte têm ids de
1 a 4 no banco do experimento 1, e escrevê-los nos testes seria natural.
Mas um banco onde a migração foi desfeita e refeita, ou onde alguém
inseriu um tipo à mão, tem outros ids. Os testes leem os tipos da própria
API, e o teste de ordem confere a ordem **relativa** dos quatro do piloto,
não a lista exata.

## As bordas que ficaram, e por que ficaram

**Sessão que expira no meio do formulário.** Se as doze horas acabarem
enquanto o dono preenche uma irmã, o `401` do salvamento vira apenas uma
mensagem — "A sessão expirou. Entre de novo para salvar." Não há, ainda,
um caminho que leve ao login e traga a pessoa de volta ao formulário com
o que ela digitou. Ficou registrado como pendência, e pesa mais quando
houver formulários maiores, como o da semana.

**Uma janela teórica entre conferir o tipo e gravá-lo.** O
`_conferir_tipos` confere que os tipos estão ativos, e depois o `INSERT`
grava. Se alguém desativasse um tipo nesse intervalo, a gravação passaria
com um tipo desativado. Hoje não existe rota que desative tipo, e a janela
não se abre. Quando existir, um `SELECT … FOR SHARE` na conferência trava
as linhas lidas até o fim da transação, e fecha a janela. Está escrito no
docstring da função, para quem escrever essa rota.

**`try` redundantes no login.** Com o tratador global de `PoolTimeout`,
os `try` que as rotas de login fazem um a um passaram a ser redundantes.
Eles continuam lá, corretos e cobertos pelos testes do login, e a limpeza
ficou registrada como pendência — para um ajuste próprio, e não de
carona numa parte sobre pessoas.

## Em resumo

- O banco diz o que guarda; a tela diz o que a pessoa entende. `pessoa`
  hoje custa nada; renomear `irma` com histórico apontando custaria uma
  migração.
- Preparar o terreno é escolher o nome que não fecha a porta; coluna sem
  regra que a use é futuro construído antes da hora.
- Tipos numa tabela, e não num `CHECK`: tipo novo vira `INSERT`, e tipo
  que sai é desativado sem quebrar o histórico.
- Índice composto é lista telefônica: responde pela primeira coluna. A
  pergunta inversa precisa de índice próprio.
- Autenticação é quem você é (`401`); autorização é o que você pode
  (`403`). Compare com o papel que **pode**, para falhar fechado.
- A tela esconde o que não funciona; **a barreira é o servidor**.
- Gravar e ler de volta na mesma transação. **"Tente de novo" só é seguro
  se nada aconteceu** — e `POST` não é idempotente.
- Atomicidade se prova provocando a falha entre as duas gravações, e não
  mandando um dado inválido.
- Recuse a família de caracteres (categoria Unicode `C`), e não uma lista
  deles.
- **Um teste que percorre uma lista vazia passa em silêncio.** Exija que
  ele tenha encontrado o que sabe que existe.
- Um teste verde só prova algo se ficar vermelho quando o código quebra.
  Quebre de propósito e confira.
- O banco não sabe português na imagem Alpine: a ordem alfabética é do
  `Intl.Collator`.

---

Anterior: [Parte 11 — A navegação em React](11-a-navegacao-em-react.md)

Próximo: [Parte 13 — As designações](13-as-designacoes.md)
