"""Leitura e escrita da tabela de usuários.

Tudo que toca a tabela `usuario` passa por aqui. Concentrar isso num
módulo não é organização por organização: é o que torna possível garantir,
olhando um arquivo só, que nenhuma consulta monta SQL por concatenação e
que o hash da senha nunca sai por engano numa resposta.
"""

from dataclasses import dataclass

from .banco import conexao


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
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET senha_hash = %s WHERE id = %s",
            (novo_hash, id_usuario),
        )
