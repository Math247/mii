"""Testes da parte de irmão (Parte 21): a designação sem ajudante.

A parte de irmão é de uma pessoa só, e o irmão fica em `principal_id`. O
que se testa aqui é a forma do dado -- quem vai sozinho, quem vai em
dupla --, a ordem da semana (a Leitura primeiro), e que o resto do
sistema, feito para duplas, não tropeça na ajudante vazia: os pares, a
fila das irmãs e a página de cada um.

Como nos outros testes de rota, as pessoas são criadas aqui e apagadas no
fim (fixture `criadas`), e as datas são de 2999. Os nomes são inventados.
"""

from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import pessoas
from app.banco import conexao
from app.csrf import CABECALHO
from app.sessoes import COOKIE_CSRF

DATA = "2999-02-03"
OUTRA_DATA = "2999-02-10"


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


def _gravar(cliente: TestClient, data: str, partes: list[dict[str, Any]]) -> Any:
    return cliente.put(
        f"/api/semanas/{data}", json={"partes": partes}, headers=_csrf(cliente)
    )


def _parte(
    tipo: int, principal: int, ajudante: int | None = None, **marcas: bool
) -> dict[str, Any]:
    return {
        "tipo_de_parte_id": tipo,
        "principal_id": principal,
        "ajudante_id": ajudante,
        **marcas,
    }


@pytest.fixture
def partes(cliente: TestClient, administrador: None) -> dict[str, int]:
    """As partes que a migração da Parte 20 cria, pelo papel de cada uma."""
    lista = cliente.get("/api/tipos-de-parte").json()
    return {
        "leitura": next(t["id"] for t in lista if t["primeira"]),
        "explicando": next(
            t["id"] for t in lista if t["para_irmas"] and t["para_irmaos"]
        ),
        "discurso": next(
            t["id"]
            for t in lista
            if t["para_irmaos"] and not t["para_irmas"] and not t["primeira"]
        ),
        "dupla": next(
            t["id"] for t in lista if t["para_irmas"] and not t["para_irmaos"]
        ),
    }


@pytest.fixture
def gente(
    administrador: None, partes: dict[str, int], criadas: list[int]
) -> dict[str, int]:
    """Duas irmãs e dois irmãos de teste."""
    ids = {}
    for chave, nome, grupo in (
        ("irma_a", "Irmã Teste Alfa", "irma"),
        ("irma_b", "Irmã Teste Beta", "irma"),
        ("irmao_a", "Irmão Teste Alfa", "irmao"),
        ("irmao_b", "Irmão Teste Bravo", "irmao"),
    ):
        pessoa = pessoas.criar(nome, False, [], grupo=grupo)
        criadas.append(pessoa.id)
        ids[chave] = pessoa.id
    return ids


# ---------------------------------------------------------------------
# A forma da parte
# ---------------------------------------------------------------------


def test_parte_de_irmao_grava_sem_ajudante_e_volta_igual(
    cliente: TestClient, partes: dict[str, int], gente: dict[str, int]
) -> None:
    resposta = _gravar(cliente, DATA, [_parte(partes["discurso"], gente["irmao_a"])])

    assert resposta.status_code == 200
    gravada = cliente.get(f"/api/semanas/{DATA}").json()["partes"]
    assert gravada == [
        {
            "tipo_de_parte_id": partes["discurso"],
            "principal_id": gente["irmao_a"],
            "ajudante_id": None,
            "principal_substituta": False,
            "ajudante_substituta": False,
        }
    ]


def test_explicando_aceita_os_dois_grupos_na_mesma_semana(
    cliente: TestClient, partes: dict[str, int], gente: dict[str, int]
) -> None:
    # A parte dos dois grupos: numa semana de irmão, na outra de irmãs.
    sozinho = _gravar(cliente, DATA, [_parte(partes["explicando"], gente["irmao_a"])])
    dupla = _gravar(
        cliente,
        OUTRA_DATA,
        [_parte(partes["explicando"], gente["irma_a"], gente["irma_b"])],
    )

    assert sozinho.status_code == 200
    assert dupla.status_code == 200


@pytest.mark.parametrize(
    ("montar", "motivo"),
    [
        # O irmão faz a parte sozinho.
        (lambda g, t: _parte(t, g["irmao_a"], g["irmao_b"]), "irmao_com_ajudante"),
        (lambda g, t: _parte(t, g["irmao_a"], g["irma_a"]), "irmao_com_ajudante"),
        # A irmã faz em dupla, com outra irmã.
        (lambda g, t: _parte(t, g["irma_a"]), "ajudante_obrigatoria"),
        (lambda g, t: _parte(t, g["irma_a"], g["irmao_a"]), "ajudante_de_outro_grupo"),
    ],
)
def test_parte_que_nao_combina_com_o_grupo_e_recusada(
    cliente: TestClient,
    partes: dict[str, int],
    gente: dict[str, int],
    montar: Any,
    motivo: str,
) -> None:
    resposta = _gravar(cliente, DATA, [montar(gente, partes["explicando"])])

    assert resposta.status_code == 422
    assert resposta.json()["detail"] == motivo
    # Recusada inteira: nada da semana foi gravado.
    assert cliente.get(f"/api/semanas/{DATA}").json()["partes"] == []


def test_o_grupo_da_parte_nao_e_conferido(
    cliente: TestClient, partes: dict[str, int], gente: dict[str, int]
) -> None:
    """Uma dupla de irmãs numa parte que hoje é só de irmãos passa.

    É o caso de corrigir uma semana antiga: a parte pode ter deixado de ser
    de irmãs depois (Parte 20), e a correção tem de continuar funcionando.
    Quem decide a forma da parte é o grupo de quem está nela.
    """
    resposta = _gravar(
        cliente, DATA, [_parte(partes["discurso"], gente["irma_a"], gente["irma_b"])]
    )

    assert resposta.status_code == 200


def test_substituta_sem_ajudante_e_recusada_na_entrada(
    cliente: TestClient, partes: dict[str, int], gente: dict[str, int]
) -> None:
    resposta = _gravar(
        cliente,
        DATA,
        [_parte(partes["discurso"], gente["irmao_a"], ajudante_substituta=True)],
    )

    assert resposta.status_code == 422
    assert [p["tipo"] for p in resposta.json()["detail"]] == ["substituta_sem_ajudante"]


def test_o_irmao_pode_marcar_que_so_cobriu(
    cliente: TestClient, partes: dict[str, int], gente: dict[str, int]
) -> None:
    resposta = _gravar(
        cliente,
        DATA,
        [_parte(partes["discurso"], gente["irmao_a"], principal_substituta=True)],
    )

    assert resposta.status_code == 200
    assert resposta.json()["partes"][0]["principal_substituta"] is True


def test_ninguem_faz_duas_partes_vale_para_irmao(
    cliente: TestClient, partes: dict[str, int], gente: dict[str, int]
) -> None:
    resposta = _gravar(
        cliente,
        DATA,
        [
            _parte(partes["leitura"], gente["irmao_a"]),
            _parte(partes["discurso"], gente["irmao_a"]),
        ],
    )

    assert resposta.status_code == 422
    assert [p["tipo"] for p in resposta.json()["detail"]] == ["pessoa_em_duas_partes"]


# ---------------------------------------------------------------------
# A Leitura primeiro
# ---------------------------------------------------------------------


def test_a_leitura_e_gravada_primeiro_e_as_outras_ficam_na_ordem(
    cliente: TestClient, partes: dict[str, int], gente: dict[str, int]
) -> None:
    pedidas = [
        _parte(partes["dupla"], gente["irma_a"], gente["irma_b"]),
        _parte(partes["discurso"], gente["irmao_b"]),
        _parte(partes["leitura"], gente["irmao_a"]),
    ]

    resposta = _gravar(cliente, DATA, pedidas)

    esperada = [partes["leitura"], partes["dupla"], partes["discurso"]]
    assert [p["tipo_de_parte_id"] for p in resposta.json()["partes"]] == esperada
    relida = cliente.get(f"/api/semanas/{DATA}").json()["partes"]
    assert [p["tipo_de_parte_id"] for p in relida] == esperada


# ---------------------------------------------------------------------
# O resto do sistema, que é de duplas, não tropeça na ajudante vazia
# ---------------------------------------------------------------------


def test_pares_e_fila_ignoram_a_parte_de_irmao(
    cliente: TestClient, partes: dict[str, int], gente: dict[str, int]
) -> None:
    _gravar(
        cliente,
        DATA,
        [
            _parte(partes["leitura"], gente["irmao_a"]),
            _parte(partes["dupla"], gente["irma_a"], gente["irma_b"]),
        ],
    )

    pares = cliente.get("/api/pares").json()
    fila = cliente.get("/api/fila").json()

    assert all(p["ajudante_id"] is not None for p in pares)
    assert {"principal_id": gente["irma_a"], "ajudante_id": gente["irma_b"]} in pares
    na_fila = {p["pessoa_id"] for p in fila}
    assert gente["irma_a"] in na_fila
    assert gente["irmao_a"] not in na_fila


def test_historico_do_irmao_diz_a_parte_e_nao_tem_ajudantes(
    cliente: TestClient, partes: dict[str, int], gente: dict[str, int]
) -> None:
    irmao = gente["irmao_a"]
    _gravar(cliente, DATA, [_parte(partes["leitura"], irmao)])
    _gravar(cliente, OUTRA_DATA, [_parte(partes["discurso"], irmao)])
    # Uma semana depois, ele só cobriu a Leitura de outro irmão.
    _gravar(
        cliente,
        "2999-02-17",
        [_parte(partes["leitura"], irmao, principal_substituta=True)],
    )

    historico = cliente.get(f"/api/pessoas/{irmao}/historico").json()

    assert historico["ultima"] == {
        "data": OUTRA_DATA,
        "papel": "principal",
        "tipo_de_parte_id": partes["discurso"],
    }
    assert historico["ultima_substituicao"] == {
        "data": "2999-02-17",
        "papel": "principal",
        "tipo_de_parte_id": partes["leitura"],
    }
    assert historico["substituicoes_depois"] == 1
    # A contagem conta a substituição também, como na irmã.
    assert historico["contagem"] == sorted(
        [
            {"tipo_de_parte_id": partes["leitura"], "quantidade": 2},
            {"tipo_de_parte_id": partes["discurso"], "quantidade": 1},
        ],
        key=lambda c: c["tipo_de_parte_id"],
    )
    assert historico["ajudantes"] == []


def test_o_banco_recusa_marca_de_ajudante_sem_ajudante(
    partes: dict[str, int], gente: dict[str, int]
) -> None:
    """O CHECK da migração vale mesmo para quem escreve sem passar pela API."""
    with pytest.raises(psycopg.errors.CheckViolation), conexao() as conn:
        conn.execute(
            "INSERT INTO designacao"
            " (data, tipo_de_parte_id, principal_id, ajudante_id, ajudante_substituta)"
            " VALUES ('2999-03-03', %s, %s, NULL, true)",
            (partes["discurso"], gente["irmao_a"]),
        )
