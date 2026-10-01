"""Testes do importador do Notion.

O export aqui é **fictício**, montado dentro de cada teste num zip
temporário, com o mesmo formato do arquivo real: uma página por irmã como
principal, a lista de checkboxes e a tabela de contagens. Nenhum dado do
export verdadeiro entra em teste.

Os testes que gravam rodam numa transação que é **desfeita no fim**. Eles
não deixam nada no banco de desenvolvimento -- e não esbarram na carga
real, se o dono já a tiver feito ali.
"""

import re
import zipfile
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import psycopg
import pytest

from app import importar_notion as imp
from app.banco import conexao

CABECALHO = (
    "| Iniciando Conversas | Cultivando Interesse | Fazendo Discipulos "
    "| **Explicando suas crenças** |\n| --- | --- | --- | --- |\n"
)


def _pagina(
    titulo: str, marcadas: list[str], livres: list[str], valores: str | None
) -> str:
    linhas = [f"# {titulo}", ""]
    linhas += [f"- [x]  {n}" for n in marcadas]
    linhas += [f"- [ ]  {n}" for n in livres]
    if valores is not None:
        linhas += ["", CABECALHO + valores]
    return "\n".join(linhas) + "\n"


def _export(pasta: Path, paginas: dict[str, str]) -> Path:
    caminho = pasta / "export.zip"
    with zipfile.ZipFile(caminho, "w") as z:
        for i, texto in enumerate(paginas.values()):
            z.writestr(f"Designações Irmãs/pagina {i}.md", texto)
    return caminho


@pytest.fixture
def export(tmp_path: Path) -> Path:
    """Um export pequeno, com um caso de cada tipo.

    - Alfa, Beta e Gama têm página; Alfa e Beta com contagem.
    - Delta só aparece nas listas (caso A).
    - Épsilon tem página vazia (caso B).
    - "Irmã Gamma" difere de "Irmã Gama" em uma letra (caso C).
    - "irma beta", sem acento e em minúscula, é a Beta.
    - A página de Gama marca a própria Gama.
    """
    return _export(
        tmp_path,
        {
            "alfa": _pagina(
                "Irmã Alfa",
                ["irma beta", "Irmã Delta"],
                ["Irmã Gamma", "Irmã Épsilon"],
                "| 2 | 1 |  |  |",
            ),
            "beta": _pagina(
                "Irmã Beta",
                ["Irmã Gamma"],
                ["Irmã Alfa", "Irmã Delta"],
                "| 1 |  |  | 3 |",
            ),
            "gama": _pagina("Irmã Gama", ["Irmã Gama"], ["Irmã Alfa"], None),
            "epsilon": _pagina("Irmã Épsilon", [], [], None),
        },
    )


# ---------------------------------------------------------------------
# Leitura
# ---------------------------------------------------------------------


def test_le_a_pagina_com_a_contagem_pelo_nome_da_coluna(export: Path) -> None:
    """As colunas do Notion vêm em outra ordem e com nomes diferentes dos
    do Mii; o casamento é pelo nome, com o negrito e o acento tirados."""
    alfa = next(p for p in imp.ler(export) if p.titulo == "Irmã Alfa")

    assert alfa.itens[:2] == ((True, "irma beta"), (True, "Irmã Delta"))
    assert alfa.contagem == {
        "Iniciando Conversas": 2,
        "Cultivando Interesse": 1,
        "Fazendo Discipulos": 0,
        "Explicando suas crenças": 0,
    }


def test_coluna_de_tipo_desconhecida_para_a_leitura(tmp_path: Path) -> None:
    """Um tipo novo no Notion não pode virar contagem perdida em silêncio."""
    texto = "# Irmã Alfa\n\n| Parte Nova |\n| --- |\n| 3 |\n"
    paginas = imp.ler(_export(tmp_path, {"a": texto}))

    with pytest.raises(ValueError, match="coluna de tipo desconhecida"):
        imp.planejar(paginas, {})


# ---------------------------------------------------------------------
# O plano e as decisões
# ---------------------------------------------------------------------


def test_cada_caso_ganha_um_codigo_e_fica_pendente_sem_decisao(export: Path) -> None:
    plano = imp.planejar(imp.ler(export), {})

    assert [c.codigo for c in plano.casos] == ["A1", "B1", "C1"]
    assert plano.pendentes == ["A1", "B1", "C1"]


def test_grafia_com_outro_acento_ou_caixa_e_a_mesma_pessoa(export: Path) -> None:
    plano = imp.planejar(imp.ler(export), {})

    assert ("irma alfa", "irma beta") in plano.pares
    assert "irma beta" in plano.pessoas
    assert any("outro acento ou caixa" in a.com_nomes for a in plano.avisos)


def test_a_irma_marcada_na_propria_pagina_e_ignorada(export: Path) -> None:
    plano = imp.planejar(imp.ler(export), {})

    assert ("irma gama", "irma gama") not in plano.pares
    assert any("marca a própria irmã" in a.com_nomes for a in plano.avisos)


def test_as_decisoes_valem_pelo_codigo(export: Path) -> None:
    plano = imp.planejar(
        imp.ler(export), {"A1": "ajudante", "B1": "fora", "C1": "mesma"}
    )

    assert plano.pendentes == []
    # A1 (Delta): só ajudante, e o par com Alfa entra.
    assert plano.pessoas["irma delta"] == imp.PessoaDoPlano("Irmã Delta", True)
    assert ("irma alfa", "irma delta") in plano.pares
    # B1 (Épsilon): fora, e não vira pessoa.
    assert "irma epsilon" not in plano.pessoas
    # C1 (Gamma = Gama): o par marcado na página da Beta vai para a Gama.
    assert ("irma beta", "irma gama") in plano.pares
    assert "irma gamma" not in plano.pessoas
    # A contagem entra por tipo do Mii, só com o que é maior que zero.
    assert plano.contagens == {
        ("irma alfa", "Iniciando conversas"): 2,
        ("irma alfa", "Cultivando o interesse"): 1,
        ("irma beta", "Iniciando conversas"): 1,
        ("irma beta", "Explicando suas crenças"): 3,
    }


def test_responder_diferente_nao_muda_os_outros_codigos(export: Path) -> None:
    """Os códigos anotados na simulação têm de valer na gravação.

    Se "diferente" num caso C empurrasse o nome para o grupo A, os códigos
    A mudariam conforme a resposta -- e a decisão dada pelo código antigo
    cairia na pessoa errada.
    """
    antes = imp.planejar(imp.ler(export), {})
    depois = imp.planejar(imp.ler(export), {"C1": "diferente"})

    assert [(c.codigo, c.descricao) for c in antes.casos] == [
        (c.codigo, c.descricao) for c in depois.casos
    ]
    assert depois.pessoas["irma gamma"] == imp.PessoaDoPlano("Irmã Gamma", True)


def test_decisao_com_opcao_invalida_continua_pendente(export: Path) -> None:
    plano = imp.planejar(imp.ler(export), {"A1": "talvez"})

    assert "A1" in plano.pendentes


def test_ler_decisoes() -> None:
    assert imp.ler_decisoes(" a1 = Ajudante, B9=fora ,") == {
        "A1": "ajudante",
        "B9": "fora",
    }
    with pytest.raises(ValueError):
        imp.ler_decisoes("A1 ajudante")


# ---------------------------------------------------------------------
# O comando
# ---------------------------------------------------------------------


def test_sem_gravar_so_simula(export: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert imp.main([str(export)]) == 0

    saida = capsys.readouterr().out
    assert "Simulação: nada foi gravado" in saida
    assert "Irmã Delta" in saida


def test_sem_nomes_o_relatorio_so_tem_numeros(
    export: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    imp.main([str(export), "--sem-nomes"])

    saida = capsys.readouterr().out
    assert "Irmã" not in saida
    assert "<nome oculto>" in saida


def test_gravar_com_caso_pendente_e_recusado_sem_tocar_no_banco(
    export: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert imp.main([str(export), "--gravar"]) == 2
    assert "Faltam decisões: A1, B1, C1" in capsys.readouterr().err


# ---------------------------------------------------------------------
# A gravação
# ---------------------------------------------------------------------


@pytest.fixture
def transacao(cliente: Any) -> Iterator[psycopg.Connection[Any]]:
    """Uma conexão cuja transação é desfeita no fim do teste.

    Depende de `cliente` porque é ele quem abre o pool.
    """
    with conexao() as conn:
        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    "SELECT (SELECT count(*) FROM historico_importado_par)"
                    " + (SELECT count(*) FROM historico_importado_contagem)"
                )
                linha = cursor.fetchone()
            if linha is not None and linha[0] > 0:
                pytest.skip("o banco de desenvolvimento já tem a carga real do Notion")
            yield conn
        finally:
            conn.rollback()


def _valores(conn: psycopg.Connection[Any], sql: str) -> list[tuple[Any, ...]]:
    with conn.cursor() as cursor:
        cursor.execute(sql)
        return cursor.fetchall()


DECIDIDO = {"A1": "ajudante", "B1": "principal", "C1": "mesma"}


def test_grava_pessoas_pares_e_contagens(
    export: Path, transacao: psycopg.Connection[Any]
) -> None:
    plano = imp.planejar(imp.ler(export), DECIDIDO)

    resultado = imp.gravar(plano, transacao)

    assert resultado.criadas == 5
    # Alfa->Beta, Alfa->Delta e Beta->Gama (a "Gamma" da lista). A Gama
    # marcando a si mesma não entra.
    assert resultado.pares == len(plano.pares) == 3
    assert resultado.contagens == 4
    pessoas = dict(
        _valores(
            transacao, "SELECT nome, so_ajudante FROM pessoa WHERE nome LIKE 'Irmã %'"
        )
    )
    assert pessoas["Irmã Delta"] is True
    assert pessoas["Irmã Épsilon"] is False
    assert "Irmã Gamma" not in pessoas


def test_a_carga_grava_o_nome_na_forma_da_tela(
    tmp_path: Path, transacao: psycopg.Connection[Any]
) -> None:
    """Um título com tabulação e espaço dobrado no meio: a tela aceitaria,
    gravando com um espaço só, e a carga faz igual -- confere e grava o
    nome já normalizado."""
    export = _export(
        tmp_path,
        {"a": _pagina("Irmã\tTeste  Carga", [], ["Irmã Beta"], "| 1 |  |  |  |")},
    )

    imp.gravar(imp.planejar(imp.ler(export), {"A1": "ajudante"}), transacao)

    nomes = [n for (n,) in _valores(transacao, "SELECT nome FROM pessoa")]
    assert "Irmã Teste Carga" in nomes


def test_quem_pode_ser_principal_ganha_todos_os_tipos_de_irmas(
    export: Path, transacao: psycopg.Connection[Any]
) -> None:
    """O Notion não diz quais partes cada uma faz; o dono decidiu marcar
    todas e desmarcar depois o que não se aplica. Todas as **de irmãs**:
    desde a Parte 20, a Leitura e o Discurso são ativos, e são de irmãos."""
    imp.gravar(imp.planejar(imp.ler(export), DECIDIDO), transacao)

    partes = dict(
        _valores(
            transacao,
            """
            SELECT p.nome, count(f.tipo_de_parte_id)
              FROM pessoa p LEFT JOIN pessoa_pode_fazer f ON f.pessoa_id = p.id
             WHERE p.nome IN ('Irmã Alfa', 'Irmã Delta')
             GROUP BY p.nome
            """,
        )
    )
    ativos = _valores(
        transacao, "SELECT count(*) FROM tipo_de_parte WHERE ativo AND para_irmas"
    )[0][0]
    assert partes == {"Irmã Alfa": ativos, "Irmã Delta": 0}


def test_a_carga_so_acontece_uma_vez(
    export: Path, transacao: psycopg.Connection[Any]
) -> None:
    """Rodar de novo somaria as contagens em dobro."""
    plano = imp.planejar(imp.ler(export), DECIDIDO)
    imp.gravar(plano, transacao)

    with pytest.raises(imp.ImportacaoRepetida):
        imp.gravar(plano, transacao)


def test_pessoa_ja_cadastrada_e_reaproveitada_sem_ser_alterada(
    export: Path, transacao: psycopg.Connection[Any]
) -> None:
    """O cadastro feito à mão vale mais que o palpite do importador."""
    with transacao.cursor() as cursor:
        cursor.execute(
            "INSERT INTO pessoa (nome, so_ajudante)"
            " VALUES ('IRMÃ ALFA', true) RETURNING id"
        )
        linha = cursor.fetchone()
        assert linha is not None
        id_manual = linha[0]

    plano = imp.planejar(imp.ler(export), DECIDIDO)
    # Sem confirmação, recusa: unir por nome parecido é decisão do dono.
    with pytest.raises(imp.ReaproveitamentoNaoConfirmado), transacao.transaction():
        imp.gravar(plano, transacao)

    resultado = imp.gravar(plano, transacao, reaproveitar=True)

    assert resultado.reaproveitadas == 1
    alfas = _valores(
        transacao,
        "SELECT id, nome, so_ajudante FROM pessoa WHERE nome ILIKE 'irmã alfa'",
    )
    assert alfas == [(id_manual, "IRMÃ ALFA", True)]


def test_so_o_importador_grava_o_historico_importado() -> None:
    """O histórico importado é o que o Notion disse, e só a carga o grava.

    A partir dela, o histórico novo nasce em `designacao`, com data e tipo.
    Se um dia outro arquivo passar a escrever aqui, a suíte quebra -- e
    obriga a perguntar se aquele dado é mesmo "importado".
    """
    raiz = Path(imp.__file__).parent
    escrevem = sorted(
        arquivo.name
        for arquivo in raiz.rglob("*.py")
        if re.search(
            r"(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+historico_importado",
            arquivo.read_text(encoding="utf-8"),
            re.IGNORECASE,
        )
    )

    assert escrevem == ["importar_notion.py"]


# ---------------------------------------------------------------------
# O que a revisão pediu: privacidade, estabilidade e as bordas
# ---------------------------------------------------------------------


def test_sem_nomes_nao_vaza_nome_nenhum_nem_com_apostrofo(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    """A primeira versão mascarava os avisos procurando nomes entre aspas
    simples. Um nome com apóstrofo sai entre aspas duplas no `repr` -- e
    passava. Aqui o nome com apóstrofo está justamente no aviso."""
    export = _export(
        tmp_path,
        {
            "a": _pagina(
                "Irmã D'Alfa", ["Irmã D'Alfa", "Irmã Beta"], [], "| 1 |  |  |  |"
            ),
            "b": _pagina("Irmã Beta", [], ["Irmã D'Alfa"], None),
        },
    )

    imp.main([str(export), "--sem-nomes", "--decisoes", "Z9=fora"])

    saida = capsys.readouterr()
    assert "Alfa" not in saida.out + saida.err
    assert "Beta" not in saida.out + saida.err
    assert "marca a própria irmã" in saida.out


def test_erro_de_leitura_nao_cita_o_nome_da_pagina(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    """No export do Notion, o nome do arquivo é o nome da irmã. O erro diz
    a posição da página, e nunca o nome."""
    texto = "# Irmã Alfa\n\n| Iniciando Conversas |\n| --- |\n| muitas |\n"

    assert imp.main([str(_export(tmp_path, {"a": texto})), "--sem-nomes"]) == 1

    erro = capsys.readouterr().err
    assert "página 1 do export: contagem não numérica" in erro
    assert "Alfa" not in erro


def test_os_codigos_nao_dependem_da_ordem_das_paginas_no_zip(tmp_path: Path) -> None:
    """A propriedade central: decidir na simulação e gravar depois."""
    paginas = {
        "alfa": _pagina("Irmã Alfa", ["Irmã Delta"], ["Irmã Gamma"], "| 1 |  |  |  |"),
        "gama": _pagina("Irmã Gama", [], ["Irmã Zeta"], None),
        "eta": _pagina("Irmã Eta", [], [], None),
        "teta": _pagina("Irmã Teta", [], [], None),
    }
    ida = tmp_path / "ida"
    volta = tmp_path / "volta"
    ida.mkdir()
    volta.mkdir()
    em_ordem = imp.planejar(imp.ler(_export(ida, paginas)), {})
    invertido = imp.planejar(
        imp.ler(_export(volta, dict(reversed(list(paginas.items()))))), {}
    )

    assert [(c.codigo, c.descricao) for c in em_ordem.casos] == [
        (c.codigo, c.descricao) for c in invertido.casos
    ]


@pytest.mark.parametrize(
    ("a", "b", "esperada"),
    [
        ("", "abc", 3),
        ("abc", "abc", 0),
        ("gama", "gamma", 1),  # inserção
        ("gamma", "gama", 1),  # remoção
        ("gama", "gema", 1),  # troca
        ("ab", "ba", 2),  # transposição vale duas
        ("alfa", "zeta", 3),
    ],
)
def test_distancia(a: str, b: str, esperada: int) -> None:
    assert imp.distancia(a, b) == esperada


def test_decisao_com_codigo_ou_opcao_errados_vira_aviso(export: Path) -> None:
    plano = imp.planejar(imp.ler(export), {"A9": "fora", "A1": "talvez"})

    textos = [a.sem_nomes for a in plano.avisos]
    assert "a decisão A9=fora não corresponde a caso nenhum" in textos
    assert any(t.startswith("a decisão A1=talvez tem opção inválida") for t in textos)


# O último é só um espaço não separável: não é vazio em bytes, mas é vazio
# depois de normalizado, que é o que seria gravado.
@pytest.mark.parametrize(
    "nome", ["Irmã\u200bAlfa", "Irmã\u202eAlfa", "x" * 101, "\u00a0"]
)
def test_nome_que_a_tela_recusaria_a_carga_tambem_recusa(
    tmp_path: Path, nome: str
) -> None:
    """Uma regra só para gravar pessoa: a da tela e a da carga são a mesma."""
    export = _export(
        tmp_path, {"a": _pagina(nome, [], ["Irmã Beta"], "| 1 |  |  |  |")}
    )

    with pytest.raises(ValueError, match="caractere invisível"):
        imp.planejar(imp.ler(export), {"A1": "ajudante"})


def test_falha_do_banco_nao_mostra_a_mensagem_do_psycopg(
    export: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """A mensagem de erro do psycopg pode trazer a URL de conexão, com a
    senha do banco. O comando mostra só o tipo do erro."""

    def falhar(*_: object, **__: object) -> None:
        raise RuntimeError("postgresql://mii:senha-secreta@db/mii")

    monkeypatch.setattr(imp, "gravar", falhar)
    monkeypatch.setattr(
        "app.importar_notion.psycopg.connect", lambda *_a, **_k: _ConexaoFalsa()
    )

    assert imp.main([str(export), "--gravar", "--decisoes", _TUDO]) == 1

    erro = capsys.readouterr().err
    assert "RuntimeError" in erro
    assert "senha-secreta" not in erro


class _ConexaoFalsa:
    def __enter__(self) -> "_ConexaoFalsa":
        return self

    def __exit__(self, *_: object) -> None:
        return None


_TUDO = "A1=ajudante,B1=principal,C1=mesma"


def test_homonimas_fora_da_carga_nao_a_travam(
    export: Path, transacao: psycopg.Connection[Any]
) -> None:
    """O nome não é único de propósito. Duas homônimas que nada têm a ver
    com o export não podem impedir a carga."""
    with transacao.cursor() as cursor:
        cursor.execute(
            "INSERT INTO pessoa (nome) VALUES ('Irmã Homônima'), ('Irmã Homônima')"
        )

    resultado = imp.gravar(imp.planejar(imp.ler(export), DECIDIDO), transacao)

    assert resultado.criadas == 5


def test_homonimas_que_a_carga_precisaria_escolher_a_travam(
    export: Path, transacao: psycopg.Connection[Any]
) -> None:
    with transacao.cursor() as cursor:
        cursor.execute("INSERT INTO pessoa (nome) VALUES ('Irmã Alfa'), ('irmã alfa')")

    with pytest.raises(ValueError, match="batem com duas pessoas"):
        imp.gravar(
            imp.planejar(imp.ler(export), DECIDIDO), transacao, reaproveitar=True
        )


def test_tipo_de_parte_faltando_diz_qual(
    export: Path, transacao: psycopg.Connection[Any]
) -> None:
    with transacao.cursor() as cursor:
        cursor.execute(
            "UPDATE tipo_de_parte SET ativo = false WHERE nome = 'Fazendo discípulos'"
        )

    with pytest.raises(ValueError, match="Fazendo discípulos"):
        imp.gravar(imp.planejar(imp.ler(export), DECIDIDO), transacao)


def test_gravar_com_pendencia_e_recusado(
    export: Path, transacao: psycopg.Connection[Any]
) -> None:
    with pytest.raises(ValueError, match="casos sem decisão: A1, B1, C1"):
        imp.gravar(imp.planejar(imp.ler(export), {}), transacao)


def test_falha_no_meio_da_gravacao_nao_deixa_nada(
    export: Path, transacao: psycopg.Connection[Any]
) -> None:
    """Tudo ou nada: um erro depois das pessoas criadas desfaz as pessoas.

    O teste usa um ponto de salvamento (SAVEPOINT) para desfazer só a
    tentativa, sem sair da transação que a fixture desfaz no fim.
    """
    plano = imp.planejar(imp.ler(export), DECIDIDO)
    # Um par que aponta para alguém fora do plano faz o INSERT dos pares
    # falhar -- depois de as pessoas já terem sido inseridas.
    plano.pares.add(("irma alfa", "ninguem"))
    antes = _valores(transacao, "SELECT count(*) FROM pessoa")[0][0]

    with pytest.raises(KeyError), transacao.transaction():
        imp.gravar(plano, transacao)

    assert _valores(transacao, "SELECT count(*) FROM pessoa")[0][0] == antes


def test_zip_grande_demais_e_recusado_sem_ser_lido_inteiro(tmp_path: Path) -> None:
    """Uma página muito comprimida -- a "bomba de zip" -- é cortada no teto."""
    caminho = tmp_path / "bomba.zip"
    with zipfile.ZipFile(caminho, "w", compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr("pagina.md", "# Irmã Alfa\n" + " " * (imp.MAXIMO_POR_PAGINA + 10))

    with pytest.raises(ValueError, match="página 1 do export grande demais"):
        imp.ler(caminho)


def test_pagina_ilegivel_nao_repassa_o_erro_do_zipfile(tmp_path: Path) -> None:
    """Os erros do `zipfile` citam o nome do arquivo -- que é o nome da irmã."""
    caminho = tmp_path / "corrompido.zip"
    with zipfile.ZipFile(caminho, "w", compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr("Irmã Alfa 123.md", "# Irmã Alfa\n" * 50)
    bruto = bytearray(caminho.read_bytes())
    # Estraga os bytes comprimidos, que começam depois do cabeçalho local.
    inicio = 30 + len("Irmã Alfa 123.md".encode())
    bruto[inicio : inicio + 8] = b"\xff" * 8
    caminho.write_bytes(bytes(bruto))

    with pytest.raises(ValueError) as erro:
        imp.ler(caminho)

    assert "Alfa" not in str(erro.value)
    assert "página 1 do export" in str(erro.value)


def test_desativada_entra_com_o_historico_mas_fora_da_escala(
    export: Path, transacao: psycopg.Connection[Any]
) -> None:
    """Para quem já participou e não participa mais: os pares com ela
    continuam valendo, e ela pode ser reativada pela tela depois."""
    plano = imp.planejar(imp.ler(export), DECIDIDO | {"A1": "desativada"})

    assert plano.pessoas["irma delta"] == imp.PessoaDoPlano("Irmã Delta", False, False)
    assert ("irma alfa", "irma delta") in plano.pares

    imp.gravar(plano, transacao)

    assert _valores(
        transacao, "SELECT so_ajudante, ativa FROM pessoa WHERE nome = 'Irmã Delta'"
    ) == [(False, False)]
