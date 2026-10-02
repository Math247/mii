"""Testes das semanas e do histórico de cada irmã.

As datas ficam no ano 2999, longe de qualquer semana de verdade, e as
pessoas são criadas pelo próprio teste e apagadas no fim junto com as
designações delas (veja a fixture `criadas`). Nada aqui toca no que o
dono registrou no banco de desenvolvimento.
"""

import datetime
import pathlib
import re
import threading
import time
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import designacoes, pessoas
from app.banco import conexao
from app.csrf import CABECALHO
from app.sessoes import COOKIE_CSRF

pytestmark = pytest.mark.banco

DATA = "2999-01-06"
OUTRA_DATA = "2999-01-13"


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@pytest.fixture
def irmas(
    cliente: TestClient, administrador: None, tipos: list[int], criadas: list[int]
) -> list[int]:
    """Quatro pessoas de teste, todas podendo ser principal em qualquer parte."""
    ids = []
    for letra in "ABCD":
        pessoa = pessoas.criar(f"Irmã Teste {letra}", False, tipos)
        criadas.append(pessoa.id)
        ids.append(pessoa.id)
    return ids


def _parte(
    tipo: int,
    principal: int,
    ajudante: int,
    principal_substituta: bool = False,
    ajudante_substituta: bool = False,
) -> dict[str, int | bool]:
    return {
        "tipo_de_parte_id": tipo,
        "principal_id": principal,
        "ajudante_id": ajudante,
        "principal_substituta": principal_substituta,
        "ajudante_substituta": ajudante_substituta,
    }


def _gravar(cliente: TestClient, data: str, partes: list[dict[str, int]]) -> Any:
    return cliente.put(
        f"/api/semanas/{data}", json={"partes": partes}, headers=_csrf(cliente)
    )


def _erros(resposta: Any) -> list[tuple[Any, ...]]:
    return [(tuple(p["campo"]), p["tipo"]) for p in resposta.json()["detail"]]


# ---------------------------------------------------------------------
# Gravar, ler e corrigir uma semana
# ---------------------------------------------------------------------


def test_semana_sem_registro_e_lista_vazia_e_nao_404(
    cliente: TestClient, administrador: None
) -> None:
    """Toda semana futura começa assim; não é um erro."""
    resposta = cliente.get(f"/api/semanas/{DATA}")

    assert resposta.status_code == 200
    assert resposta.json() == {"data": DATA, "partes": []}


def test_lista_as_datas_com_registro_em_ordem(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    a, b, c, d = irmas
    # Duas datas gravadas fora de ordem; a que ficou vazia não aparece.
    _gravar(cliente, "2999-03-17", [_parte(tipos[0], a, b)])
    _gravar(cliente, "2999-03-10", [_parte(tipos[0], c, d)])
    _gravar(cliente, "2999-03-24", [_parte(tipos[0], a, b)])
    _gravar(cliente, "2999-03-24", [])

    datas = cliente.get("/api/semanas").json()["datas"]

    assert [d for d in datas if d.startswith("2999-03")] == ["2999-03-10", "2999-03-17"]


def test_datas_registradas_pedem_sessao(cliente: TestClient) -> None:
    assert cliente.get("/api/semanas").status_code == 401


def test_gravar_e_ler_a_semana(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    a, b, c, d = irmas
    partes = [_parte(tipos[0], a, b), _parte(tipos[2], c, d)]

    gravada = _gravar(cliente, DATA, partes)

    assert gravada.status_code == 200
    assert gravada.json() == {"data": DATA, "partes": partes}
    assert cliente.get(f"/api/semanas/{DATA}").json()["partes"] == partes


def test_gravar_de_novo_substitui_a_semana_inteira(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    """É assim que se corrige uma semana registrada errada."""
    a, b, c, d = irmas
    _gravar(cliente, DATA, [_parte(tipos[0], a, b), _parte(tipos[1], c, d)])

    corrigida = _gravar(cliente, DATA, [_parte(tipos[0], a, c)])

    assert corrigida.json()["partes"] == [_parte(tipos[0], a, c)]
    assert cliente.get(f"/api/semanas/{DATA}").json()["partes"] == [
        _parte(tipos[0], a, c)
    ]


def test_lista_vazia_apaga_o_registro_da_semana(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    a, b, _, _ = irmas
    _gravar(cliente, DATA, [_parte(tipos[0], a, b)])

    _gravar(cliente, DATA, [])

    assert cliente.get(f"/api/semanas/{DATA}").json()["partes"] == []


def test_uma_semana_nao_mexe_na_outra(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    a, b, c, d = irmas
    _gravar(cliente, DATA, [_parte(tipos[0], a, b)])
    _gravar(cliente, OUTRA_DATA, [_parte(tipos[0], c, d)])

    _gravar(cliente, DATA, [])

    assert cliente.get(f"/api/semanas/{OUTRA_DATA}").json()["partes"] == [
        _parte(tipos[0], c, d)
    ]


def test_irma_desativada_depois_ainda_entra_na_correcao(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    """Corrigir uma semana antiga não pode depender de quem continua ativa.

    Se a irmã foi desativada depois daquela reunião, a semana dela ainda
    precisa poder ser corrigida. Quem oferece só as ativas é a tela.
    """
    a, b, _, _ = irmas
    pessoas.atualizar(b, "Irmã Teste B", False, False, tipos)

    resposta = _gravar(cliente, DATA, [_parte(tipos[0], a, b)])

    assert resposta.status_code == 200


# ---------------------------------------------------------------------
# O que a semana recusa
# ---------------------------------------------------------------------


def test_ninguem_faz_duas_partes_na_mesma_reuniao(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    """Em papel nenhum: aqui, B é ajudante numa parte e principal na outra."""
    a, b, c, _ = irmas

    resposta = _gravar(cliente, DATA, [_parte(tipos[0], a, b), _parte(tipos[1], b, c)])

    assert resposta.status_code == 422
    assert (("body", "partes"), "pessoa_em_duas_partes") in _erros(resposta)
    assert cliente.get(f"/api/semanas/{DATA}").json()["partes"] == []


def test_a_ajudante_precisa_ser_outra_pessoa(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    a, b, c, _ = irmas

    resposta = _gravar(cliente, DATA, [_parte(tipos[0], b, c), _parte(tipos[1], a, a)])

    assert resposta.status_code == 422
    # O erro aponta a parte certa: a segunda, índice 1.
    assert (("body", "partes", 1), "ajudante_igual_a_principal") in _erros(resposta)


def test_pessoa_inexistente_e_recusada(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    a, *_ = irmas

    resposta = _gravar(cliente, DATA, [_parte(tipos[0], a, max(irmas) + 1000)])

    assert resposta.status_code == 422
    assert resposta.json() == {"detail": "pessoa_inexistente"}


def test_tipo_inexistente_e_recusado(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    a, b, _, _ = irmas

    resposta = _gravar(cliente, DATA, [_parte(max(tipos) + 1000, a, b)])

    assert resposta.status_code == 422
    assert resposta.json() == {"detail": "tipo_de_parte_invalido"}


def test_data_que_nao_existe_e_recusada(
    cliente: TestClient, administrador: None
) -> None:
    assert cliente.get("/api/semanas/2999-02-30").status_code == 422


def test_quem_so_consulta_le_a_semana_mas_nao_grava(
    cliente: TestClient, consulta: None
) -> None:
    assert cliente.get(f"/api/semanas/{DATA}").status_code == 200

    resposta = cliente.put(
        f"/api/semanas/{DATA}", json={"partes": []}, headers=_csrf(cliente)
    )

    assert resposta.status_code == 403
    assert resposta.json() == {"detail": "sem_permissao"}


def test_gravar_semana_sem_csrf_e_recusado(
    cliente: TestClient, administrador: None
) -> None:
    resposta = cliente.put(f"/api/semanas/{DATA}", json={"partes": []})

    assert resposta.status_code == 403
    assert resposta.json() == {"detail": "csrf_invalido"}


# ---------------------------------------------------------------------
# As garantias do banco
# ---------------------------------------------------------------------


def test_quem_esta_no_historico_nao_pode_ser_apagada(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    """O "desativar, nunca apagar" deixa de ser convenção e vira garantia.

    Nem um script que fale direto com o banco consegue apagar uma irmã que
    aparece numa designação: a chave estrangeira é RESTRICT.
    """
    a, b, _, _ = irmas
    _gravar(cliente, DATA, [_parte(tipos[0], a, b)])

    # RestrictViolation (SQLSTATE 23001), e não ForeignKeyViolation
    # (23503): o PostgreSQL distingue a recusa de uma chave RESTRICT da
    # violação comum de chave estrangeira. A primeira versão deste teste
    # esperava a segunda, e foi o banco que corrigiu.
    with (
        pytest.raises(psycopg.errors.RestrictViolation),
        conexao() as conn,
        conn.cursor() as cursor,
    ):
        cursor.execute("DELETE FROM pessoa WHERE id = %s", (b,))


def _alguem_esperando_a_trava(chave: int) -> bool:
    """Há uma conexão parada, esperando a trava de semana com esta chave?

    O `pg_locks` é a visão do PostgreSQL sobre quem segura e quem espera
    cada trava. Uma trava consultiva de dois números aparece com os dois
    em `classid` e `objid`; `granted = false` é quem está na fila.
    """
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT count(*) FROM pg_locks
             WHERE locktype = 'advisory'
               AND classid = %s AND objid = %s
               AND NOT granted
            """,
            (designacoes._TRAVA_DE_SEMANA, chave),
        )
        linha = cursor.fetchone()
    return linha is not None and linha[0] > 0


def test_duas_gravacoes_da_mesma_semana_esperam_uma_pela_outra(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    """A trava da semana, observada -- e não suposta.

    O teste segura a trava daquela data numa transação aberta e manda
    gravar a semana por outra conexão. A gravação precisa **esperar**: se
    passasse direto, duas gravações simultâneas poderiam se intercalar e
    deixar alguém em duas partes na mesma noite.

    A primeira versão deste teste dormia meio segundo e conferia que a
    gravação não tinha terminado. Isso passaria até **sem trava nenhuma**,
    se a outra conexão simplesmente não tivesse começado a tempo -- numa
    esteira lenta, é o que aconteceria. Aqui o teste só solta a trava
    depois de **ver**, no `pg_locks`, a outra conexão parada na fila.
    """
    a, b, _, _ = irmas
    data = datetime.date.fromisoformat(DATA)
    terminou = threading.Event()

    def gravar() -> None:
        designacoes.substituir_semana(data, [designacoes.Parte(tipos[0], a, b)])
        terminou.set()

    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT pg_advisory_xact_lock(%s, %s)",
            (designacoes._TRAVA_DE_SEMANA, data.toordinal()),
        )
        outra = threading.Thread(target=gravar)
        outra.start()

        prazo = time.monotonic() + 5
        while not _alguem_esperando_a_trava(data.toordinal()):
            assert time.monotonic() < prazo, (
                "a outra gravação não chegou a esperar a trava"
            )
            time.sleep(0.02)
        assert not terminou.is_set()
    # Fim do `with`: a transação fecha e solta a trava.

    outra.join(timeout=5)
    assert terminou.is_set()


def test_so_um_lugar_do_codigo_grava_designacoes() -> None:
    """A regra "ninguém em duas partes" mora na API, e não no banco.

    A migração explica por quê, e a exceção só se sustenta enquanto a
    semana for gravada por um caminho único. Este teste transforma essa
    condição de convenção em verificação: se um dia outro arquivo -- a
    carga do Notion, a montagem da semana -- ganhar um INSERT próprio em
    `designacao`, a suíte quebra e obriga a decidir onde a regra passa a
    morar.
    """
    raiz = pathlib.Path(designacoes.__file__).parent
    escrevem = sorted(
        arquivo.name
        for arquivo in raiz.rglob("*.py")
        if re.search(
            r"(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+designacao\b",
            arquivo.read_text(encoding="utf-8"),
            re.IGNORECASE,
        )
    )

    assert escrevem == ["designacoes.py"]


# ---------------------------------------------------------------------
# O histórico, calculado
# ---------------------------------------------------------------------


def test_historico_de_quem_nunca_fez_parte(
    cliente: TestClient, irmas: list[int]
) -> None:
    resposta = cliente.get(f"/api/pessoas/{irmas[0]}/historico")

    assert resposta.status_code == 200
    assert resposta.json() == {
        "contagem": [],
        "ultima": None,
        "ajudantes": [],
        "ultima_substituicao": None,
        "substituicoes_depois": 0,
    }


def test_historico_conta_so_como_principal_e_respeita_a_direcao(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    """A foi principal com B duas vezes (em tipos diferentes) e ajudante de C.

    - a contagem de A só inclui as partes em que ela foi principal;
    - B aparece como ajudante de A, mas A **não** aparece como ajudante de
      B: o par é direcionado, e as duas direções precisam acontecer;
    - a última parte de A é a mais recente, no papel em que ela estava.
    """
    a, b, c, d = irmas
    _gravar(cliente, DATA, [_parte(tipos[0], a, b), _parte(tipos[1], c, d)])
    _gravar(cliente, OUTRA_DATA, [_parte(tipos[1], a, b)])
    _gravar(cliente, "2999-01-20", [_parte(tipos[2], c, a)])

    de_a = cliente.get(f"/api/pessoas/{a}/historico").json()
    de_b = cliente.get(f"/api/pessoas/{b}/historico").json()

    assert de_a["contagem"] == sorted(
        [
            {"tipo_de_parte_id": tipos[0], "quantidade": 1},
            {"tipo_de_parte_id": tipos[1], "quantidade": 1},
        ],
        key=lambda c: c["tipo_de_parte_id"],
    )
    assert de_a["ajudantes"] == [b]
    assert de_a["ultima"] == {
        "data": "2999-01-20",
        "papel": "ajudante",
        "tipo_de_parte_id": tipos[2],
    }
    assert de_b["ajudantes"] == []
    assert de_b["contagem"] == []


def test_historico_soma_o_que_veio_do_notion_ao_que_foi_registrado(
    cliente: TestClient, tipos: list[int], irmas: list[int]
) -> None:
    """As duas fontes, juntas na página.

    A carga do Notion disse que A fez 2 partes do primeiro tipo e que B já
    foi ajudante dela. No Mii, registra-se mais uma parte do mesmo tipo,
    com C. A página de A precisa mostrar 3 partes e as duas ajudantes --
    e a última parte vem só do Mii, porque o Notion não tem data.
    """
    a, b, c, _ = irmas
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO historico_importado_par (principal_id, ajudante_id)"
            " VALUES (%s, %s)",
            (a, b),
        )
        cursor.execute(
            "INSERT INTO historico_importado_contagem"
            " (pessoa_id, tipo_de_parte_id, quantidade) VALUES (%s, %s, 2)",
            (a, tipos[0]),
        )
        # O mesmo par nas duas fontes: marcado no Notion e registrado de
        # novo no Mii. Tem de aparecer uma vez só -- é o que o UNION (e não
        # UNION ALL) garante, e este par é o que o prova.
        cursor.execute(
            "INSERT INTO historico_importado_par (principal_id, ajudante_id)"
            " VALUES (%s, %s)",
            (a, c),
        )
    _gravar(cliente, DATA, [_parte(tipos[0], a, c)])

    de_a = cliente.get(f"/api/pessoas/{a}/historico").json()

    assert de_a["contagem"] == [{"tipo_de_parte_id": tipos[0], "quantidade": 3}]
    assert de_a["ajudantes"] == sorted([b, c])
    assert de_a["ultima"] == {
        "data": DATA,
        "papel": "principal",
        "tipo_de_parte_id": tipos[0],
    }


def test_historico_de_quem_nao_existe_e_404(
    cliente: TestClient, administrador: None
) -> None:
    assert cliente.get("/api/pessoas/999999999/historico").status_code == 404
