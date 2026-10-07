"""Meu campo (ADR 0018): quem dirige cada saída, e o que o dirigente vê.

Três camadas. A regra de quem dirige, em funções puras, sem banco. O
comportamento das rotas, com o cenário isolado do `conftest` (o campo vive numa
transação que nunca confirma, e aqui também os dias de campo e os dirigentes
fixos, que são configuração real). E a estrutura: a lista exata das rotas que o
papel `dirigente` alcança.
"""

import datetime
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from typing import Any

import psycopg
import pytest
from conftest import QUARTA, Cenario, csrf
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from app import fotos, meu_campo, pessoas, territorios
from app.banco import conexao
from app.dependencias import (
    exigir_administrador,
    exigir_escrita_do_territorio,
    qualquer_sessao,
    usuario_atual,
)
from app.main import app
from app.meu_campo import Dados, EmMaos, Territorio

D = datetime.date
SEGUNDA = D(2097, 3, 4)
TERCA = D(2097, 3, 5)
QUARTA_D = D(2097, 3, 6)
DOMINGO_D = D(2097, 3, 10)
A, B, SUP = 1, 2, 9
T21 = Territorio(21, 21, "#7a4fd1", True)
T23 = Territorio(23, 23, None, False)


def _dados(**mudar: Any) -> Dados:
    """Terça com dois fixos (A e B), quarta com A, domingo sem fixo e com duas
    casas na posição 2."""
    base: dict[str, Any] = {
        "fixos": {2: [A, B], 3: [A], 7: []},
        "variantes": {
            (3, 1): {30: "Quarta"},
            (7, 1): {71: "Domingo 1"},
            (7, 2): {72: "Casa Alfa", 73: "Casa Beta"},
        },
        "escala": {},
        "sem_saida": frozenset(),
        "atribuicoes": [],
        "semanas_de_visita": frozenset(),
        "superintendente_id": SUP,
    }
    return Dados(**(base | mudar))


def _em_maos(
    id_: int,
    territorio: Territorio,
    dia: int,
    inicio: D,
    fim: D | None = None,
    posicao: int = 1,
    saida_id: int | None = None,
) -> EmMaos:
    return EmMaos(id_, territorio, dia, posicao, saida_id, inicio, fim)


# ---------------------------------------------------------------------
# A regra, sem banco
# ---------------------------------------------------------------------


def test_sem_escala_valem_os_fixos_do_dia_os_dois_na_terca() -> None:
    dados = _dados()
    assert meu_campo.quem_dirige(TERCA, 1, dados) == [A, B]
    assert [s.data for s in meu_campo.saidas_de(B, SEGUNDA, dados, 1)] == [TERCA]
    assert [s.data for s in meu_campo.saidas_de(A, SEGUNDA, dados, 1)] == [
        TERCA,
        QUARTA_D,
    ]


def test_a_escala_manda_mais_que_os_fixos() -> None:
    dados = _dados(escala={(TERCA, 1): (B, None)})
    assert meu_campo.quem_dirige(TERCA, 1, dados) == [B]
    assert TERCA not in [s.data for s in meu_campo.saidas_de(A, SEGUNDA, dados, 1)]


def test_na_semana_da_visita_dirige_o_superintendente() -> None:
    dados = _dados(
        semanas_de_visita=frozenset({SEGUNDA}), escala={(QUARTA_D, 1): (A, None)}
    )
    assert meu_campo.quem_dirige(QUARTA_D, 1, dados) == [SUP]
    assert meu_campo.saidas_de(A, SEGUNDA, dados, 1) == []
    # Só naquela semana: na seguinte, os fixos de volta.
    seguinte = QUARTA_D + datetime.timedelta(days=7)
    assert meu_campo.quem_dirige(seguinte, 1, dados) == [A]


def test_visita_sem_superintendente_marcado_cai_na_regra_de_sempre() -> None:
    dados = _dados(semanas_de_visita=frozenset({SEGUNDA}), superintendente_id=None)
    assert meu_campo.quem_dirige(QUARTA_D, 1, dados) == [A]


def test_sem_saida_e_dia_desligado_nao_entram() -> None:
    dados = _dados(sem_saida=frozenset({(QUARTA_D, 1)}))
    assert [s.data for s in meu_campo.saidas_de(A, SEGUNDA, dados, 1)] == [TERCA]
    desligado = _dados(fixos={3: [A]})
    assert [s.data for s in meu_campo.saidas_de(A, SEGUNDA, desligado, 1)] == [QUARTA_D]


def test_o_territorio_que_continua_aparece_nas_duas_semanas() -> None:
    dados = _dados(
        atribuicoes=[
            _em_maos(1, T21, 3, QUARTA_D),
            # Entregue antes da quarta seguinte: só na primeira.
            _em_maos(2, T23, 3, QUARTA_D, fim=D(2097, 3, 8)),
        ]
    )
    quartas = [
        s for s in meu_campo.saidas_de(A, SEGUNDA, dados) if s.data.isoweekday() == 3
    ]
    assert [[t.numero for t in s.territorios] for s in quartas] == [[21, 23], [21]]


def test_o_territorio_de_outro_dia_ou_de_depois_nao_entra() -> None:
    dados = _dados(
        atribuicoes=[
            _em_maos(1, T21, 2, TERCA),
            _em_maos(2, T23, 3, QUARTA_D + datetime.timedelta(days=7)),
        ]
    )
    primeira = meu_campo.saidas_de(A, SEGUNDA, dados, 1)
    assert [t.numero for t in primeira[1].territorios] == []


def test_a_casa_so_aparece_onde_ha_mais_de_uma() -> None:
    dados = _dados(
        fixos={7: [A]},
        escala={(DOMINGO_D, 2): (None, 73)},
        atribuicoes=[_em_maos(1, T21, 7, DOMINGO_D, posicao=1, saida_id=71)],
    )
    domingo = meu_campo.saidas_de(A, SEGUNDA, dados, 1)
    assert [(s.posicao, s.casa, s.varios_no_dia) for s in domingo] == [
        (1, None, True),
        (2, "Casa Beta", True),
    ]
    # Sem escala, a casa é a do território em mãos.
    sem_escala = _dados(
        fixos={7: [A]},
        atribuicoes=[_em_maos(1, T21, 7, DOMINGO_D, posicao=2, saida_id=72)],
    )
    assert meu_campo.saidas_de(A, SEGUNDA, sem_escala, 1)[1].casa == "Casa Alfa"


def test_o_dia_vira_em_sao_paulo_e_nao_em_utc() -> None:
    """Sábado 0h30 em UTC ainda é sexta 21h30 em São Paulo.

    Prova também que a imagem tem a base de fusos: sem ela, o `ZoneInfo`
    falharia aqui, e não às 20h de uma sexta em produção.
    """
    utc = datetime.datetime(2026, 10, 10, 0, 30, tzinfo=datetime.UTC)
    assert utc.astimezone(meu_campo.FUSO).date() == D(2026, 10, 9)
    assert meu_campo.segunda_de(D(2026, 10, 11)) == D(2026, 10, 5)


# ---------------------------------------------------------------------
# As rotas, no cenário isolado
# ---------------------------------------------------------------------


@pytest.fixture
def campo(cenario: Cenario, monkeypatch: pytest.MonkeyPatch) -> Iterator[Cenario]:
    """O cenário, com Meu campo lendo a transação isolada.

    Ali dentro, só as saídas de teste ficam ativas, a quarta tem o irmão A como
    fixo e o "hoje" é a quarta de teste. Nada disso confirma.
    """
    isolada = cenario.conn

    @contextmanager
    def conexao_isolada() -> Iterator[psycopg.Connection]:
        yield isolada

    monkeypatch.setattr(meu_campo, "conexao", conexao_isolada)
    monkeypatch.setattr(territorios, "conexao", conexao_isolada)
    monkeypatch.setattr(meu_campo, "hoje", lambda: QUARTA_D)
    saidas = [cenario.quarta, cenario.domingo1, cenario.casa_a, cenario.casa_b]
    with isolada.cursor() as cursor:
        cursor.execute(
            "UPDATE saida_de_campo SET ativa = false WHERE id <> ALL(%s)", (saidas,)
        )
        cursor.execute("DELETE FROM dirigente_do_dia")
        cursor.execute("UPDATE dia_do_campo SET ativo = false")
        cursor.execute(
            "INSERT INTO dia_do_campo (dia_da_semana, ativo) VALUES (3, true)"
            " ON CONFLICT (dia_da_semana) DO UPDATE SET ativo = true"
        )
        cursor.execute(
            "INSERT INTO dirigente_do_dia (dia_da_semana, pessoa_id) VALUES (3, %s)",
            (cenario.a,),
        )
    yield cenario


@pytest.fixture
def ligada(campo: Cenario, usuario: dict[str, str]) -> Iterator[Cenario]:
    """A conta de teste ligada ao irmão A (desligada no fim, antes de `criadas`
    apagar a pessoa: a ligação é RESTRICT)."""
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET pessoa_id = %s WHERE email = %s",
            (campo.a, usuario["email"]),
        )
    yield campo
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET pessoa_id = NULL, papel = 'administrador'"
            " WHERE email = %s",
            (usuario["email"],),
        )


def _entrar_como(cliente: TestClient, usuario: dict[str, str], papel: str) -> None:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE usuario SET papel = %s WHERE email = %s", (papel, usuario["email"])
        )
    cliente.cookies.clear()
    assert cliente.post("/api/login", json=usuario).status_code == 204


@pytest.mark.banco
def test_o_administrador_que_dirige_ve_o_proprio_campo(ligada: Cenario) -> None:
    assert ligada.atribuir(ligada.quarta, ligada.t[0]).status_code in (200, 201)
    eu = ligada.cliente.get("/api/eu").json()
    assert eu["papel"] == "administrador" and eu["dirigente"] is True
    r = ligada.cliente.get("/api/meu-campo")
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["segunda"] == "2097-03-04"
    # Esta quarta e a seguinte, com o território que continua.
    quartas = [
        (s["data"], [t["numero"] for t in s["territorios"]]) for s in corpo["saidas"]
    ]
    assert quartas == [(QUARTA, [9101]), ("2097-03-13", [9101])]
    # E ele continua vendo tudo.
    assert ligada.cliente.get("/api/pessoas").status_code == 200


@pytest.mark.banco
def test_quem_nao_dirige_recebe_a_lista_vazia(campo: Cenario) -> None:
    # A conta de teste não está ligada a ninguém.
    r = campo.cliente.get("/api/meu-campo")
    assert r.status_code == 200 and r.json()["saidas"] == []
    assert campo.cliente.get("/api/eu").json()["dirigente"] is False


@pytest.mark.banco
def test_o_dirigente_so_ve_o_proprio_campo(
    ligada: Cenario, usuario: dict[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:
    assert ligada.atribuir(ligada.quarta, ligada.t[0]).status_code in (200, 201)
    _entrar_como(ligada.cliente, usuario, "dirigente")
    cliente = ligada.cliente
    assert cliente.get("/api/eu").json() == {
        "nome": "Irmão Campo Alfa",
        "papel": "dirigente",
        "dirigente": True,
    }
    assert cliente.get("/api/meu-campo").status_code == 200
    for caminho in (
        "/api/pessoas",
        "/api/campo",
        "/api/territorios",
        "/api/fotos-dos-territorios",
        "/api/mapa-dos-territorios",
    ):
        assert cliente.get(caminho).status_code == 403, caminho

    # A foto do território dele sai; a dos outros responde como a que não
    # existe. Todos "têm" foto aqui, para a recusa ser a do papel.
    monkeypatch.setattr(fotos, "buscar", lambda _id: ("image/png", b"\x89PNG"))
    assert cliente.get(f"/api/territorios/{ligada.t[0]}/foto").status_code == 200
    assert cliente.get(f"/api/territorios/{ligada.t[1]}/foto").status_code == 404


@pytest.mark.banco
def test_o_papel_dirigente_e_so_de_quem_dirige(
    campo: Cenario, criadas: list[int]
) -> None:
    cliente = campo.cliente
    sem_marca = pessoas.criar("Irmão Sem Campo Teste", False, [], "irmao")
    criadas.append(sem_marca.id)
    sem_campo = cliente.post(
        "/api/convites",
        json={"papel": "dirigente", "pessoa_id": sem_marca.id},
        headers=csrf(cliente),
    )
    assert sem_campo.status_code == 422
    assert sem_campo.json()["detail"] == "nao_e_dirigente"
    dirigente = cliente.post(
        "/api/convites",
        json={"papel": "dirigente", "pessoa_id": campo.a},
        headers=csrf(cliente),
    )
    assert dirigente.status_code == 201
    # Tirada a marca antes do aceite, o convite de dirigente deixa de valer.
    token = dirigente.json()["token"]
    assert cliente.get(f"/api/convites/{token}").status_code == 200
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("UPDATE pessoa SET dirigente = false WHERE id = %s", (campo.a,))
    try:
        assert cliente.get(f"/api/convites/{token}").status_code == 404
    finally:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                "UPDATE pessoa SET dirigente = true WHERE id = %s", (campo.a,)
            )
            cursor.execute("DELETE FROM convite WHERE pessoa_id = %s", (campo.a,))


# ---------------------------------------------------------------------
# A estrutura
# ---------------------------------------------------------------------


def _rotas(rotas: list[Any]) -> Iterator[APIRoute]:
    for rota in rotas:
        if isinstance(rota, APIRoute):
            yield rota
        interno = getattr(rota, "original_router", None)
        if interno is not None:
            yield from _rotas(interno.routes)


def test_a_lista_exata_do_que_o_dirigente_alcanca() -> None:
    """O dirigente passa só pelas rotas que pedem `qualquer_sessao` sem pedir
    também `usuario_atual` (ou um papel que grava).

    Abrir uma rota para ele é trocar a dependência, e esta lista muda junto, de
    propósito. As rotas públicas (login, aceitar convite) não pedem sessão
    nenhuma e não entram aqui.
    """

    def chamadas(dependente: Any) -> list[Callable[..., Any]]:
        todas: list[Callable[..., Any]] = []
        for sub in dependente.dependencies:
            todas.append(sub.call)
            todas.extend(chamadas(sub))
        return todas

    fechadas = {usuario_atual, exigir_administrador, exigir_escrita_do_territorio}
    do_dirigente = set()
    sem_sessao = set()
    com_sessao = 0
    for rota in _rotas(app.routes):
        feitas = chamadas(rota.dependant)
        if qualquer_sessao not in feitas:
            if rota.path.startswith("/api"):
                for metodo in rota.methods or set():
                    sem_sessao.add((metodo, rota.path))
            continue
        com_sessao += 1
        if fechadas.isdisjoint(feitas):
            for metodo in rota.methods or set():
                do_dirigente.add((metodo, rota.path))
    assert do_dirigente == {
        ("GET", "/api/eu"),
        ("GET", "/api/meu-campo"),
        ("GET", "/api/territorios/{territorio_id}/foto"),
    }
    # E as que não pedem sessão nenhuma: abertas a todos, inclusive ao
    # dirigente e a quem nem entrou. Uma rota nova esquecida sem dependência
    # cairia aqui, e não passaria em silêncio.
    assert sem_sessao == {
        ("POST", "/api/login"),
        ("POST", "/api/logout"),
        ("GET", "/api/convites/{token}"),
        ("POST", "/api/convites/aceitar"),
    }
    # Sem isto, uma lista de rotas vazia passaria em silêncio.
    assert com_sessao > 50
