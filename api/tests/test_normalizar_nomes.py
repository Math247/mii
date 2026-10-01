"""Testes da forma única dos nomes: `pessoas.normalizar_nome`.

Rodam sem banco. A regra é de duas metades, e as duas ficam fixadas aqui:
o que é espaço (de qualquer tipo, nas pontas ou no meio) vira um espaço só;
o que é invisível e não é espaço continua recusado por `problema_no_nome`,
que vem depois. Os nomes são inventados.
"""

import pytest

from app.pessoas import normalizar_nome, problema_no_nome


@pytest.mark.parametrize(
    ("digitado", "gravado"),
    [
        # O acento combinante vira o caractere pronto.
        ("Irma\u0303 Alfa", "Irmã Alfa"),
        # Espaço não separável, dois espaços, tabulação e quebra de linha.
        ("Irmã\u00a0Alfa", "Irmã Alfa"),
        ("Irmã  Alfa", "Irmã Alfa"),
        ("Irmã\tAlfa\n", "Irmã Alfa"),
        # \x1f é de controle, mas o Python o trata como espaço: vira espaço,
        # e o caractere de controle nunca é gravado.
        ("Irmã\x1fAlfa", "Irmã Alfa"),
    ],
)
def test_o_que_parece_espaco_vira_um_espaco_so(digitado: str, gravado: str) -> None:
    assert normalizar_nome(digitado) == gravado


def test_normalizar_de_novo_nao_muda_nada() -> None:
    uma_vez = normalizar_nome("  Irma\u0303\u00a0 Alfa ")
    assert normalizar_nome(uma_vez) == uma_vez


def test_so_espaco_nao_separavel_e_nome_vazio() -> None:
    assert problema_no_nome(normalizar_nome("\u00a0 \u00a0")) == "nome_vazio"


@pytest.mark.parametrize("invisivel", ["\u200b", "\u202e", "\ufeff", "\x1b"])
def test_o_invisivel_que_nao_e_espaco_continua_recusado(invisivel: str) -> None:
    # Espaço de largura zero, inversão bidirecional, BOM e o escape de
    # terminal: nenhum é espaço para o `split()`, e todos seguem recusados.
    nome = normalizar_nome(f"Irmã{invisivel}Alfa")
    assert problema_no_nome(nome) == "nome_caractere_invalido"
