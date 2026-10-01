"""Testes da substituição: quem só cobriu a parte de outra irmã.

A regra, decidida com o dono: a fila ignora a participação de quem foi
substituta -- a posição dela não muda --, mas o par conta como feito e a
parte conta na contagem dela. Quem foi substituída sai do registro e volta
sozinha à posição real, porque a fila é calculada do histórico.

As regras rodam sem banco. As rotas rodam no banco de dev, com as pessoas
criadas pelo teste e datas em junho de 2999, só deste arquivo: gravar uma
semana apaga o que houver naquela data.

Os nomes são inventados, pela regra de dados pessoais do projeto.
"""

import datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import pessoas
from app.csrf import CABECALHO
from app.rodizio import Feita, Rodizio
from app.sessoes import COOKIE_CSRF

TIPO = 1
A, B, C = 1, 2, 3
ANTES = datetime.date(2026, 10, 7)
DEPOIS = datetime.date(2026, 10, 14)


def irma(id_: int, nome: str) -> pessoas.Pessoa:
    return pessoas.Pessoa(
        id=id_, nome=nome, so_ajudante=False, ativa=True, partes=(TIPO,)
    )


CADASTRO = [irma(A, "Irmã Alfa"), irma(B, "Irmã Bravo"), irma(C, "Irmã Charlie")]


# ---------------------------------------------------------------------
# A regra
# ---------------------------------------------------------------------


def test_a_substituta_nao_sai_do_lugar_na_fila() -> None:
    # Bravo nunca fez parte; em 14/10, cobriu Charlie como principal. Para
    # a fila, ela continua sem parte nenhuma -- e na frente.
    rodizio = Rodizio(
        CADASTRO,
        [
            Feita(ANTES, A, C),
            Feita(DEPOIS, B, A, principal_substituta=True),
        ],
    )

    assert rodizio.ultima(B) is None
    assert rodizio.fila()[0].id == B


def test_a_ajudante_substituta_tambem_nao_sai_do_lugar() -> None:
    rodizio = Rodizio(
        CADASTRO,
        [Feita(ANTES, A, B), Feita(DEPOIS, C, B, ajudante_substituta=True)],
    )

    ultima = rodizio.ultima(B)
    assert ultima is not None
    assert (ultima.data, ultima.papel) == (ANTES, "ajudante")
    # Quem não foi substituta conta normalmente.
    ultima_c = rodizio.ultima(C)
    assert ultima_c is not None
    assert (ultima_c.data, ultima_c.papel) == (DEPOIS, "principal")


def test_o_par_com_a_substituta_conta_como_feito() -> None:
    rodizio = Rodizio(CADASTRO, [Feita(DEPOIS, B, A, principal_substituta=True)])

    assert rodizio.par_feito(B, A)


def test_a_alternancia_segue_o_papel_da_ultima_parte_de_verdade() -> None:
    # Alfa foi ajudante em 07/10 e cobriu uma principal em 14/10. Para a
    # alternância, a última vez dela foi como ajudante: a próxima deveria
    # ser como principal.
    rodizio = Rodizio(
        CADASTRO,
        [
            Feita(ANTES, B, A),
            Feita(DEPOIS, A, C, principal_substituta=True),
        ],
    )

    ultima = rodizio.ultima(A)
    assert ultima is not None
    assert ultima.papel == "ajudante"


# ---------------------------------------------------------------------
# As rotas
# ---------------------------------------------------------------------

SEMANA_ANTES = "2999-06-02"
SEMANA_DEPOIS = "2999-06-09"


@pytest.fixture
def tres(tipos: list[int], criadas: list[int]) -> list[int]:
    novas = []
    for letra in "XYZ":
        pessoa = pessoas.criar(f"Irmã Teste Substituição {letra}", False, tipos)
        criadas.append(pessoa.id)
        novas.append(pessoa.id)
    return novas


def _gravar(cliente: TestClient, data: str, partes: list[dict[str, Any]]) -> Any:
    return cliente.put(
        f"/api/semanas/{data}",
        json={"partes": partes},
        headers={CABECALHO: cliente.cookies[COOKIE_CSRF]},
    )


@pytest.mark.banco
def test_a_marca_e_gravada_e_lida_de_volta(
    cliente: TestClient, administrador: None, tipos: list[int], tres: list[int]
) -> None:
    x, y, _ = tres
    parte = {
        "tipo_de_parte_id": tipos[0],
        "principal_id": x,
        "ajudante_id": y,
        "ajudante_substituta": True,
    }

    gravada = _gravar(cliente, SEMANA_DEPOIS, [parte])
    lida = cliente.get(f"/api/semanas/{SEMANA_DEPOIS}")

    assert gravada.status_code == 200
    esperada = {**parte, "principal_substituta": False}
    assert lida.json()["partes"] == [esperada]


@pytest.mark.banco
def test_a_pagina_e_a_fila_ignoram_a_substituicao_mas_contam_o_par(
    cliente: TestClient, administrador: None, tipos: list[int], tres: list[int]
) -> None:
    # Y fez uma parte de verdade em 02/06 e cobriu uma principal em 09/06.
    x, y, z = tres
    _gravar(
        cliente,
        SEMANA_ANTES,
        [{"tipo_de_parte_id": tipos[0], "principal_id": x, "ajudante_id": y}],
    )
    _gravar(
        cliente,
        SEMANA_DEPOIS,
        [
            {
                "tipo_de_parte_id": tipos[0],
                "principal_id": y,
                "ajudante_id": z,
                "principal_substituta": True,
            }
        ],
    )

    historico = cliente.get(f"/api/pessoas/{y}/historico").json()
    fila = {p["pessoa_id"]: p for p in cliente.get("/api/fila").json()}
    pares = cliente.get("/api/pares").json()

    # A última parte, na página e na fila, é a de verdade: 02/06, ajudante.
    assert historico["ultima"] == {
        "data": SEMANA_ANTES,
        "papel": "ajudante",
        "tipo_de_parte_id": tipos[0],
    }
    # E a página sabe da substituição, para dizer que ela existe.
    assert historico["ultima_substituicao"] == {
        "data": SEMANA_DEPOIS,
        "papel": "principal",
        "tipo_de_parte_id": tipos[0],
    }
    assert historico["substituicoes_depois"] == 1
    assert fila[y]["ultima"] == {"data": SEMANA_ANTES, "papel": "ajudante"}
    # Mas ela fez a parte: conta, e o par com Z aconteceu.
    assert historico["contagem"] == [{"tipo_de_parte_id": tipos[0], "quantidade": 1}]
    assert z in historico["ajudantes"]
    assert {"principal_id": y, "ajudante_id": z} in pares


@pytest.mark.banco
def test_a_substituicao_antes_da_ultima_parte_nao_entra_na_conta(
    cliente: TestClient, administrador: None, tipos: list[int], tres: list[int]
) -> None:
    # Ao contrário do teste acima: Y cobriu em 02/06 e fez uma parte de
    # verdade em 09/06. A substituição ficou para trás, e a página não
    # tem o que dizer "depois".
    x, y, z = tres
    _gravar(
        cliente,
        SEMANA_ANTES,
        [
            {
                "tipo_de_parte_id": tipos[0],
                "principal_id": y,
                "ajudante_id": z,
                "principal_substituta": True,
            }
        ],
    )
    _gravar(
        cliente,
        SEMANA_DEPOIS,
        [{"tipo_de_parte_id": tipos[0], "principal_id": x, "ajudante_id": y}],
    )

    historico = cliente.get(f"/api/pessoas/{y}/historico").json()

    assert historico["ultima"] == {
        "data": SEMANA_DEPOIS,
        "papel": "ajudante",
        "tipo_de_parte_id": tipos[0],
    }
    assert historico["ultima_substituicao"] == {
        "data": SEMANA_ANTES,
        "papel": "principal",
        "tipo_de_parte_id": tipos[0],
    }
    assert historico["substituicoes_depois"] == 0


@pytest.mark.banco
def test_quem_so_cobriu_nao_tem_ultima_parte_e_conta_todas(
    cliente: TestClient, administrador: None, tipos: list[int], tres: list[int]
) -> None:
    # Sem parte de verdade, o limite da conta é `date.min`: entram todas.
    x, y, _ = tres
    for data in (SEMANA_ANTES, SEMANA_DEPOIS):
        _gravar(
            cliente,
            data,
            [
                {
                    "tipo_de_parte_id": tipos[0],
                    "principal_id": x,
                    "ajudante_id": y,
                    "ajudante_substituta": True,
                }
            ],
        )

    historico = cliente.get(f"/api/pessoas/{y}/historico").json()

    assert historico["ultima"] is None
    assert historico["ultima_substituicao"] == {
        "data": SEMANA_DEPOIS,
        "papel": "ajudante",
        "tipo_de_parte_id": tipos[0],
    }
    assert historico["substituicoes_depois"] == 2


@pytest.mark.banco
def test_regravar_sem_a_marca_a_tira_do_registro(
    cliente: TestClient, administrador: None, tipos: list[int], tres: list[int]
) -> None:
    # Salvar substitui a semana inteira: desmarcar e salvar é o caminho para
    # corrigir uma marca feita por engano.
    x, y, _ = tres
    parte = {"tipo_de_parte_id": tipos[0], "principal_id": x, "ajudante_id": y}
    _gravar(cliente, SEMANA_DEPOIS, [{**parte, "ajudante_substituta": True}])
    _gravar(cliente, SEMANA_DEPOIS, [parte])

    lida = cliente.get(f"/api/semanas/{SEMANA_DEPOIS}").json()
    historico = cliente.get(f"/api/pessoas/{y}/historico").json()

    assert lida["partes"][0]["ajudante_substituta"] is False
    assert historico["ultima"] == {
        "data": SEMANA_DEPOIS,
        "papel": "ajudante",
        "tipo_de_parte_id": tipos[0],
    }
    assert historico["ultima_substituicao"] is None
    assert historico["substituicoes_depois"] == 0
