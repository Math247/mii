"""normalizar nomes

ID da revisao: a8987cccc9f5
Revisa: b0efb20d5766
Criada em: 2026-10-01 12:00:00.000000+00:00

Desde este ajuste, a API grava todo nome de pessoa e de parte numa forma
so: NFC, sem espaco nas pontas, um espaco entre as palavras (ver
`pessoas.normalizar_nome`). Esta migracao poe na mesma forma os nomes que
ja estavam gravados, para que o antigo e o novo se comparem como iguais.

A conta e feita aqui, em Python, com a mesma regra da API, e nao em SQL: o
`normalize()` do PostgreSQL faz a NFC, mas o que o `\\s` de uma expressao
regular chama de espaco depende da configuracao do banco.

A regra e uma **copia congelada** de `pessoas.normalizar_nome`, e nao um
import dela, de proposito. Uma migracao precisa dar o mesmo resultado para
sempre: se a funcao do app mudar um dia, esta migracao, rodada num banco
novo, passaria a fazer outra coisa. E a imagem da migracao nao tem as
dependencias do app.

So as linhas que mudam sao gravadas, e a migracao diz quantas foram.

Parte com nome que, normalizado, fica igual ao de outra parte faria o
indice unico recusar a gravacao com um erro cru. A migracao confere antes
e para com uma mensagem que diz quais renomear.

O downgrade nao desfaz nada: a forma antiga de cada nome nao foi guardada,
e ela so diferia em bytes que ninguem via.
"""

import unicodedata
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a8987cccc9f5"
down_revision: str | None = "b0efb20d5766"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def normalizar_nome(nome: str) -> str:
    """Copia congelada de `pessoas.normalizar_nome` em 01/10/2026."""
    return " ".join(unicodedata.normalize("NFC", nome).split())


# As duas consultas por tabela, escritas por inteiro: o nome de tabela nao
# vira parametro de SQL, e montar a string com ele seria o jeito de abrir
# espaco para injecao no dia em que alguem passasse outra coisa.
_CONSULTAS = {
    "tipo_de_parte": (
        "SELECT id, nome FROM tipo_de_parte",
        "UPDATE tipo_de_parte SET nome = :nome WHERE id = :id",
    ),
    "pessoa": (
        "SELECT id, nome FROM pessoa",
        "UPDATE pessoa SET nome = :nome WHERE id = :id",
    ),
}


def _normalizar(tabela: str) -> int:
    """Grava a forma normalizada dos nomes de uma tabela; devolve quantos."""
    conexao = op.get_bind()
    selecionar, atualizar = _CONSULTAS[tabela]
    linhas = conexao.execute(sa.text(selecionar)).fetchall()
    # Um nome feito só de espaço não separável passa pelo CHECK de nome não
    # vazio (o `btrim` só tira o espaço comum), e normalizado viraria "".
    # Para com uma mensagem, em vez de cair no CHECK com erro de banco. Sem
    # o nome, que pode ser de pessoa: só o id.
    vazios = [id_ for id_, nome in linhas if not normalizar_nome(nome)]
    if vazios:
        raise RuntimeError(
            f"{tabela}: nome so de espacos nos ids {vazios}; corrija antes de migrar"
        )
    mudadas = [
        (id_, normalizar_nome(nome))
        for id_, nome in linhas
        if normalizar_nome(nome) != nome
    ]
    for id_, novo in mudadas:
        conexao.execute(sa.text(atualizar), {"nome": novo, "id": id_})
    return len(mudadas)


def upgrade() -> None:
    """Normaliza os nomes de partes e de pessoas."""
    conexao = op.get_bind()
    partes = conexao.execute(sa.text("SELECT nome FROM tipo_de_parte")).fetchall()
    grupos: dict[str, list[str]] = {}
    for (nome,) in partes:
        grupos.setdefault(normalizar_nome(nome).lower(), []).append(nome)
    colidem = [nomes for nomes in grupos.values() if len(nomes) > 1]
    if colidem:
        # Nome de parte nao e dado pessoal: pode aparecer na mensagem. Com
        # `ascii`, e nao `repr`: os nomes que colidem sao iguais na tela, e
        # so o escape do caractere diferente mostra qual e qual.
        raise RuntimeError(
            "partes com o mesmo nome depois de normalizar; renomeie: "
            + "; ".join(" / ".join(ascii(n) for n in nomes) for nomes in colidem)
        )

    print(f"partes normalizadas: {_normalizar('tipo_de_parte')}")
    print(f"pessoas normalizadas: {_normalizar('pessoa')}")


def downgrade() -> None:
    """Nada a desfazer: a forma antiga dos nomes nao foi guardada."""
