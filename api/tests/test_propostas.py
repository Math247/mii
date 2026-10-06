"""O Preencher do campo: um território para cada dia vazio, sem repetir."""

import datetime
from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import campo
from app.campo import propostas_para
from app.config import config

# ---------------------------------------------------------------------
# A regra pura: sem banco
# ---------------------------------------------------------------------

ATIVOS = [1, 2, 3, 4, 5]
SEGUNDA, TERCA, QUARTA, QUINTA, SEXTA, SABADO, DOMINGO = range(1, 8)


def _propor(
    dias: list[int],
    preferencias: dict[int, list[int]] | None = None,
    *,
    ativos: list[int] = ATIVOS,
    feitos: set[int] | None = None,
    em_maos: set[int] | None = None,
    reservados: set[int] | None = None,
) -> list[tuple[int, int | None, str]]:
    return propostas_para(
        dias,
        preferencias or {},
        ativos,
        feitos or set(),
        em_maos or set(),
        reservados or set(),
    )


def test_cada_dia_leva_o_primeiro_preferido_dele() -> None:
    r = _propor([SABADO, DOMINGO], {SABADO: [5, 4], DOMINGO: [2, 1]})
    assert r == [(SABADO, 5, "preferido"), (DOMINGO, 2, "preferido")]


def test_sem_preferido_o_dia_leva_o_de_menor_numero() -> None:
    assert _propor([QUARTA]) == [(QUARTA, 1, "qualquer")]


def test_dois_dias_vazios_nunca_recebem_o_mesmo_territorio() -> None:
    """O defeito de pedir um dia por vez: nenhum sabe do outro."""
    r = _propor([TERCA, QUARTA, QUINTA])
    territorios = [t for _, t, _ in r]
    assert territorios == [1, 2, 3]
    assert len(set(territorios)) == 3


def test_o_preferido_do_sabado_nao_e_levado_pela_segunda() -> None:
    """Duas passadas: dia a dia, a segunda levaria o 1 só por vir antes."""
    r = _propor([SEGUNDA, SABADO], {SABADO: [1]})
    assert r == [(SEGUNDA, 2, "qualquer"), (SABADO, 1, "preferido")]


def test_dois_dias_com_a_mesma_preferencia_vale_a_ordem_da_semana() -> None:
    r = _propor([DOMINGO, SABADO], {SABADO: [5, 4], DOMINGO: [5, 4]})
    # O sábado leva o 5; o domingo, que também o queria, recebe o próximo dele.
    assert r == [(SABADO, 5, "preferido"), (DOMINGO, 4, "preferido")]


def test_quem_perde_a_preferencia_cai_no_menor_numero() -> None:
    r = _propor([SABADO, DOMINGO], {SABADO: [5], DOMINGO: [5]})
    assert r == [(SABADO, 5, "preferido"), (DOMINGO, 1, "qualquer")]


def test_preferido_ja_feito_ou_em_maos_e_pulado() -> None:
    r = _propor([SABADO], {SABADO: [5, 4, 3]}, feitos={5}, em_maos={4})
    assert r == [(SABADO, 3, "preferido")]


def test_os_reservados_pelo_dono_nao_voltam_a_ser_propostos() -> None:
    r = _propor([QUARTA, QUINTA], reservados={1, 2})
    assert r == [(QUARTA, 3, "qualquer"), (QUINTA, 4, "qualquer")]


def test_feitos_e_em_maos_ficam_de_fora() -> None:
    r = _propor([QUARTA, QUINTA], feitos={1}, em_maos={2})
    assert r == [(QUARTA, 3, "qualquer"), (QUINTA, 4, "qualquer")]


def test_mais_dias_que_territorios_livres_deixa_o_resto_sem_proposta() -> None:
    r = _propor([TERCA, QUARTA, QUINTA], ativos=[1, 2, 3], em_maos={3})
    assert r == [
        (TERCA, 1, "qualquer"),
        (QUARTA, 2, "qualquer"),
        (QUINTA, None, "todos_em_maos"),
    ]


def test_rodada_completa_nao_propoe_nada() -> None:
    r = _propor([QUARTA, SABADO], ativos=[1, 2], feitos={1, 2})
    assert r == [(QUARTA, None, "rodada_completa"), (SABADO, None, "rodada_completa")]


def test_a_resposta_vem_na_ordem_da_semana_e_dia_repetido_conta_uma_vez() -> None:
    r = _propor([SABADO, QUARTA, SABADO])
    assert [dia for dia, _, _ in r] == [QUARTA, SABADO]


def test_sem_dias_nao_propoe_nada() -> None:
    assert _propor([]) == []


# ---------------------------------------------------------------------
# O carregador do banco: numa transação que nunca confirma
# ---------------------------------------------------------------------
# O Preencher LÊ a rodada em andamento, que no banco de quem desenvolve pode
# ser a de verdade. Por isso estes testes criam os territórios e as
# atribuições numa conexão isolada, desfeita no fim: nada confirma, e o que
# está no banco não muda o resultado dos que valem para qualquer estado.

DATA = datetime.date(2097, 3, 6)


@pytest.fixture
def transacao(monkeypatch: pytest.MonkeyPatch) -> Iterator[psycopg.Connection]:
    """Faz o `campo` usar uma conexão que nunca confirma."""
    conn = psycopg.connect(config.banco_url)

    @contextmanager
    def conexao_isolada() -> Iterator[psycopg.Connection]:
        yield conn

    monkeypatch.setattr(campo, "conexao", conexao_isolada)
    yield conn
    conn.rollback()
    conn.close()


@pytest.fixture
def isolado(transacao: psycopg.Connection) -> list[int]:
    """Três territórios de teste, só dentro da transação."""
    ids = []
    with transacao.cursor() as cursor:
        for numero in (9301, 9302, 9303):
            cursor.execute(
                "INSERT INTO territorio (numero) VALUES (%s) RETURNING id", (numero,)
            )
            linha = cursor.fetchone()
            assert linha is not None
            ids.append(int(linha[0]))
    return ids


@pytest.mark.banco
def test_dia_que_ja_tem_territorio_em_maos_nao_recebe_proposta(
    isolado: list[int],
) -> None:
    """O território fica com o dia até terminar: a regra mora no servidor."""
    campo.atribuir(QUARTA, isolado[0], DATA)
    r = campo.propor_varios([QUARTA, QUINTA, SEXTA])
    assert [dia for dia, _, _ in r] == [QUINTA, SEXTA]


@pytest.mark.banco
def test_o_banco_nao_repete_territorio_entre_os_dias(isolado: list[int]) -> None:
    r = campo.propor_varios([SEGUNDA, TERCA, QUINTA, SEXTA, SABADO])
    territorios = [t for _, t, _ in r if t is not None]
    assert len(territorios) == len(set(territorios))


@pytest.mark.banco
def test_o_banco_respeita_os_reservados(isolado: list[int]) -> None:
    primeira = campo.propor_varios([QUINTA])[0][1]
    assert primeira is not None
    de_novo = campo.propor_varios([QUINTA], [primeira])[0][1]
    assert de_novo != primeira


@pytest.mark.banco
def test_propor_nao_grava_nada(
    isolado: list[int], transacao: psycopg.Connection
) -> None:
    def contar() -> int:
        # Na própria transação: enxerga também o que ainda não foi confirmado.
        with transacao.cursor() as cursor:
            cursor.execute("SELECT count(*) FROM atribuicao")
            linha = cursor.fetchone()
            assert linha is not None
            return int(linha[0])

    antes = contar()
    campo.propor_varios([TERCA, QUARTA, QUINTA])
    assert contar() == antes


# ---------------------------------------------------------------------
# A rota
# ---------------------------------------------------------------------


@pytest.mark.banco
def test_a_rota_devolve_uma_proposta_por_dia_pedido(
    cliente: TestClient, administrador: None
) -> None:
    r = cliente.get("/api/rodada/propostas?dias=5&dias=4")
    assert r.status_code == 200
    propostas = r.json()["propostas"]
    # Na ordem da semana, e sem repetir território.
    assert [p["dia_da_semana"] for p in propostas] == [4, 5]
    ids = [p["territorio_id"] for p in propostas if p["territorio_id"] is not None]
    assert len(ids) == len(set(ids))
    assert all(
        p["motivo"] in {"preferido", "qualquer", "todos_em_maos", "rodada_completa"}
        for p in propostas
    )


@pytest.mark.banco
def test_quem_so_consulta_tambem_le_as_propostas(
    cliente: TestClient, consulta: None
) -> None:
    assert cliente.get("/api/rodada/propostas?dias=4").status_code == 200


@pytest.mark.banco
def test_sem_sessao_a_rota_recusa(cliente: TestClient) -> None:
    cliente.cookies.clear()
    assert cliente.get("/api/rodada/propostas?dias=4").status_code == 401


@pytest.mark.banco
@pytest.mark.parametrize(
    "consulta_url",
    [
        "/api/rodada/propostas",  # sem dias
        "/api/rodada/propostas?dias=0",
        "/api/rodada/propostas?dias=8",
        "/api/rodada/propostas?dias=1&dias=2&dias=3&dias=4&dias=5&dias=6&dias=7&dias=1",
        "/api/rodada/propostas?dias=4&reservados=-1",
        "/api/rodada/propostas?dias=4&reservados=abc",
    ],
)
def test_pedido_mal_formado_e_422(
    cliente: TestClient, administrador: None, consulta_url: str
) -> None:
    assert cliente.get(consulta_url).status_code == 422
