"""A nota do território em mãos: até onde ele foi feito.

Sobre o cenário isolado do `conftest`: a conta de teste ligada ao irmão A, que é o
dirigente fixo da quarta de teste. Tudo o que o campo grava fica na transação que
nunca confirma.
"""

from typing import Any

import pytest
from conftest import Cenario, csrf
from fastapi.testclient import TestClient

from app import campo
from app.banco import conexao

pytestmark = pytest.mark.banco


def _atribuir(c: Cenario, territorio: int, saida: int | None = None) -> int:
    r = c.atribuir(saida or c.quarta, territorio)
    assert r.status_code in (200, 201), r.text
    return int(r.json()["id"])


def _anotar(cliente: TestClient, atribuicao_id: int, nota: str) -> Any:
    return cliente.put(
        f"/api/campo/atribuicoes/{atribuicao_id}/nota",
        json={"nota": nota},
        headers=csrf(cliente),
    )


def _como(c: Cenario, usuario: dict[str, str], papel: str) -> None:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET papel = %s WHERE email = %s", (papel, usuario["email"])
        )
    c.cliente.cookies.clear()
    assert c.cliente.post("/api/login", json=usuario).status_code == 204


def _notas_do_meu_campo(cliente: TestClient) -> list[tuple[str, str | None]]:
    return [
        (s["data"], t["nota"])
        for s in cliente.get("/api/meu-campo").json()["saidas"]
        for t in s["territorios"]
    ]


def test_o_dirigente_anota_e_a_nota_atravessa_as_semanas(
    ligada: Cenario, usuario: dict[str, str]
) -> None:
    c = ligada
    atribuicao = _atribuir(c, c.t[0])
    _como(c, usuario, "dirigente")
    assert _anotar(c.cliente, atribuicao, "  Até a rua das Flores  ").status_code == 204
    # Esta quarta e a seguinte: o território continua, a nota vai junto.
    assert _notas_do_meu_campo(c.cliente) == [
        ("2097-03-06", "Até a rua das Flores"),
        ("2097-03-13", "Até a rua das Flores"),
    ]
    territorio = c.cliente.get("/api/meu-campo").json()["saidas"][0]["territorios"][0]
    assert territorio["nota_por_nome"] == "Irmão Campo Alfa"
    assert territorio["nota_em"] is not None

    # E quem cuida do território a vê no cartão (GET /api/campo).
    _como(c, usuario, "territorio")
    [aberta] = [a for a in c.estado()["atribuicoes"] if a["id"] == atribuicao]
    assert aberta["nota"] == "Até a rua das Flores"


def test_texto_vazio_apaga(ligada: Cenario) -> None:
    c = ligada
    atribuicao = _atribuir(c, c.t[0])
    assert _anotar(c.cliente, atribuicao, "Metade feita").status_code == 204
    assert _anotar(c.cliente, atribuicao, "   ").status_code == 204
    [aberta] = [a for a in c.estado()["atribuicoes"] if a["id"] == atribuicao]
    assert aberta["nota"] is None and aberta["nota_por_nome"] is None


def test_o_dirigente_nao_anota_no_territorio_dos_outros(
    ligada: Cenario, usuario: dict[str, str]
) -> None:
    c = ligada
    # O domingo 1 não tem o irmão A como fixo nem na escala.
    do_outro = _atribuir(c, c.t[3], c.domingo1)
    _como(c, usuario, "dirigente")
    r = _anotar(c.cliente, do_outro, "invadindo")
    # Responde como o que não existe: a recusa não diz que a atribuição existe.
    assert r.status_code == 404
    assert _anotar(c.cliente, 2**62, "nada").status_code == 404


def test_quem_altera_o_campo_anota_em_qualquer_um(
    ligada: Cenario, usuario: dict[str, str]
) -> None:
    c = ligada
    do_domingo = _atribuir(c, c.t[3], c.domingo1)
    _como(c, usuario, "territorio")
    assert _anotar(c.cliente, do_domingo, "Feito o lado par").status_code == 204


def test_territorio_que_terminou_nao_recebe_nota(ligada: Cenario) -> None:
    c = ligada
    atribuicao = _atribuir(c, c.t[0])
    with c.conn.cursor() as cursor:
        cursor.execute(
            "UPDATE atribuicao SET fim = inicio, motivo_do_fim = 'terminou'"
            " WHERE id = %s",
            (atribuicao,),
        )
    assert _anotar(c.cliente, atribuicao, "tarde demais").status_code == 404


def test_nota_longa_demais_e_recusada(ligada: Cenario) -> None:
    c = ligada
    atribuicao = _atribuir(c, c.t[0])
    r = _anotar(c.cliente, atribuicao, "x" * (campo.TAMANHO_DA_NOTA + 1))
    assert r.status_code == 422


def test_quem_perdeu_a_marca_de_dirigente_nao_anota(
    ligada: Cenario, usuario: dict[str, str]
) -> None:
    """A escrita usa a mesma condição da leitura (auditoria): sem a marca, a
    pessoa não vê o Meu campo, e também não escreve nele, mesmo que ainda esteja
    como fixa no dia."""
    c = ligada
    atribuicao = _atribuir(c, c.t[0])
    _como(c, usuario, "dirigente")
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("UPDATE pessoa SET dirigente = false WHERE id = %s", (c.a,))
    try:
        assert _anotar(c.cliente, atribuicao, "sem a marca").status_code == 404
    finally:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute("UPDATE pessoa SET dirigente = true WHERE id = %s", (c.a,))


def test_caractere_nulo_e_recusado_e_nao_e_erro_do_servidor(ligada: Cenario) -> None:
    c = ligada
    atribuicao = _atribuir(c, c.t[0])
    assert _anotar(c.cliente, atribuicao, "a\x00b").status_code == 422
