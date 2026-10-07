"""Leitura e escrita da tabela de usuários.

Tudo que toca a tabela `usuario` passa por aqui. Concentrar isso num
módulo não é organização por organização: é o que torna possível garantir,
olhando um arquivo só, que nenhuma consulta monta SQL por concatenação e
que o hash da senha nunca sai por engano numa resposta.
"""

from dataclasses import dataclass
from typing import Literal, get_args

from .banco import conexao

# Os papéis que existem. É o ÚNICO lugar do Python que os lista: a validação
# da API (`Papel`) e o comando de criar conta (`PAPEIS`) saem daqui. O CHECK
# do banco é a outra ponta, e um teste confere que as duas coincidem. Papel
# novo: acrescentar aqui, numa migração que troque o CHECK, e decidir em
# `dependencias.py` o que ele pode alterar (por padrão, nada).
Papel = Literal["administrador", "consulta", "territorio", "dirigente"]
PAPEIS: tuple[str, ...] = get_args(Papel)


@dataclass(frozen=True)
class Usuario:
    """Uma linha da tabela, como o código a enxerga.

    É `frozen` de propósito — uma vez lido do banco, o objeto não muda.
    Alteração acontece por uma função que escreve no banco, não mexendo
    no objeto e torcendo para alguém salvar depois.

    **Este objeto nunca deve virar resposta da API**, porque carrega o
    `senha_hash`. Se ele chegasse ao navegador, o atacante ganharia o
    alvo para quebrar offline sem precisar invadir o banco. A resposta
    tem um formato próprio, sem esse campo.
    """

    id: int
    email: str
    nome: str
    senha_hash: str
    papel: str
    ativo: bool


def normalizar_email(email: str) -> str:
    """Põe o e-mail na forma que é gravada e consultada.

    Minúsculas e sem espaços nas pontas. Sem isso,
    `Maria@exemplo.com` e `maria@exemplo.com` viram duas linhas
    distintas — o `UNIQUE` da tabela não impede nada — e quem digitar com
    a capitalização "errada" simplesmente não entra, sem entender por
    quê, porque a mensagem de erro do login é genérica de propósito.

    A normalização acontece **aqui, na aplicação**, e não na consulta com
    `lower(email)`: a versão com `lower()` ignoraria o índice do `UNIQUE`
    e faria uma varredura da tabela inteira, justamente no endpoint que é
    alvo de força bruta.

    Tecnicamente a parte antes do `@` é sensível a maiúsculas segundo a
    norma; na prática nenhum provedor real trata assim, e a confusão que
    isso causaria é pior que a conformidade.
    """
    return email.strip().lower()


def buscar_por_email(email: str) -> Usuario | None:
    """Procura um usuário pelo e-mail já normalizado.

    Os `%s` **não são formatação de string do Python**. O valor viaja
    separado do comando, e o banco nunca o interpreta como SQL — é por
    isso que aspas e `OR 1=1` dentro dele viram apenas texto.

    Esta é a primeira consulta do projeto em que entrada de usuário toca
    o banco, e é um lugar onde a injeção nem precisaria extrair dados
    para vencer: bastaria fazer a condição ser verdadeira.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT id, email, nome, senha_hash, papel, ativo
            FROM usuario
            WHERE email = %s
            """,
            (email,),
        )
        linha = cursor.fetchone()

    if linha is None:
        return None

    return Usuario(
        id=int(linha[0]),
        email=str(linha[1]),
        nome=str(linha[2]),
        senha_hash=str(linha[3]),
        papel=str(linha[4]),
        ativo=bool(linha[5]),
    )


def atualizar_hash(id_usuario: int, novo_hash: str) -> None:
    """Grava um hash novo para um usuário que já existe.

    Serve ao reforço silencioso do custo: quando alguém entra com a senha
    certa e o hash guardado foi gerado com parâmetros mais fracos que os
    atuais, aproveitamos que temos a senha em claro naquele instante —
    o único em que a temos — para regravá-la mais cara.

    Note que **`senha_alterada_em` não é tocado aqui**, e isso é
    deliberado. A senha não mudou; só o custo do hash mudou. Aquela
    coluna existe para invalidar sessões abertas antes de uma troca de
    senha, e um rehash não deve derrubar ninguém.

    Por isso esta função **não** serve para trocar senha. Para isso há a
    `trocar_senha`, logo abaixo, e a separação é proposital.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET senha_hash = %s WHERE id = %s",
            (novo_hash, id_usuario),
        )


def trocar_senha(id_usuario: int, novo_hash: str) -> None:
    """Troca a senha **e** marca o instante da troca, no mesmo comando.

    Esta função existe por causa de uma falha que uma auditoria
    encontrou, e o modo como ela falhava vale mais que a correção.

    A validação de sessão exige `sessao.criada_em > usuario.senha_alterada_em`.
    É o que derruba a sessão de um atacante quando o dono, depois de um
    vazamento, troca a senha. A coluna existia desde a parte 4, a consulta
    a lia, e o teste a exercitava — **mas nenhum código do sistema
    escrevia nela.** A defesa estava armada e nada a disparava.

    O perigo não era hoje (não há rota de troca de senha ainda), e sim
    amanhã: quem fosse escrever essa rota leria o comentário da migração,
    concluiria que estava coberto, faria `UPDATE usuario SET senha_hash`
    — e a sessão do atacante sobreviveria à troca, que é exatamente o
    cenário que a coluna existe para impedir.

    Daí a forma desta função: **um comando, duas colunas**. Não há como
    escrever uma e esquecer a outra.

    Uma armadilha para quando a rota de troca de senha existir: `now()`
    no PostgreSQL é o instante de *início da transação*, e a comparação
    acima é `>` estrito. Se a rota trocar a senha e criar a sessão nova
    **na mesma transação**, os dois carimbos saem iguais, a comparação dá
    falso, e a pessoa é deslogada no exato momento em que trocou a senha.
    Transações separadas, nessa ordem.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            UPDATE usuario
            SET senha_hash = %s, senha_alterada_em = now()
            WHERE id = %s
            """,
            (novo_hash, id_usuario),
        )
