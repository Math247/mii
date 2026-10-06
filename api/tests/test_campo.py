"""A rodada do campo: a regra pura e as rotas."""

from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import campo
from app.banco import conexao
from app.campo import proxima
from app.config import config
from app.csrf import CABECALHO
from app.sessoes import COOKIE_CSRF

QUARTA = "2097-03-06"  # isoweekday 3
QUINTA = "2097-03-07"  # isoweekday 4


# ---------------------------------------------------------------------
# A regra pura: sem banco
# ---------------------------------------------------------------------


def test_propoe_o_primeiro_preferido_que_falta() -> None:
    assert proxima([7, 3], [1, 3, 7], set(), set()) == (7, "preferido")


def test_pula_preferido_ja_feito_ou_em_maos() -> None:
    assert proxima([7, 3, 1], [1, 3, 7], {7}, set()) == (3, "preferido")
    assert proxima([7, 3, 1], [1, 3, 7], {7}, {3}) == (1, "preferido")


def test_sem_preferido_livre_vai_o_de_menor_numero() -> None:
    assert proxima([7], [1, 3, 7], {7}, set()) == (1, "qualquer")
    assert proxima([], [4, 9], set(), {4}) == (9, "qualquer")


def test_faltam_mas_todos_estao_em_maos() -> None:
    assert proxima([], [1, 3], {1}, {3}) == (None, "todos_em_maos")


def test_rodada_completa() -> None:
    assert proxima([1], [1, 3], {1, 3}, set()) == (None, "rodada_completa")


def test_territorio_fora_de_uso_nao_entra() -> None:
    # `ativos` já vem sem os fora de uso: o 5 não existe para a conta.
    assert proxima([5, 1], [1], set(), set()) == (1, "preferido")


# ---------------------------------------------------------------------
# As rotas
# ---------------------------------------------------------------------


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@dataclass
class Cenario:
    cliente: TestClient
    t: list[int]  # três territórios de teste
    a: int  # dirigentes de teste
    b: int
    # A transação isolada em que a rodada vive: nunca confirma.
    conn: psycopg.Connection

    def feito(
        self, territorio: int, quem: int, data: str = QUARTA, **extra: Any
    ) -> Any:
        corpo = {
            "territorio_id": territorio,
            "data": data,
            "dirigente_id": quem,
        } | extra
        return self.cliente.post(
            "/api/rodada/feitos", json=corpo, headers=_csrf(self.cliente)
        )

    def atribuir(self, dia: int, territorio: int, data: str = QUARTA) -> Any:
        corpo = {
            "dia_da_semana": dia,
            "territorio_id": territorio,
            "data": data,
        }
        return self.cliente.post(
            "/api/rodada/atribuicoes", json=corpo, headers=_csrf(self.cliente)
        )

    def estado(self) -> dict[str, Any]:
        return dict(self.cliente.get("/api/rodada").json())

    def maos(self) -> dict[int, int]:
        """territorio -> dia da semana, só do que está em mãos."""
        return {
            a["territorio_id"]: a["dia_da_semana"] for a in self.estado()["atribuicoes"]
        }


@pytest.fixture
def cenario(
    cliente: TestClient,
    administrador: None,
    criadas: list[int],
    monkeypatch: pytest.MonkeyPatch,
) -> Iterator[Cenario]:
    """Territórios e dirigentes de teste, e a rodada **isolada** do banco real.

    Os territórios e os dirigentes são confirmados (as outras rotas os criam), mas
    tudo o que o `campo` grava -- rodadas, atribuições, feitos -- vai para uma
    transação que **nunca confirma**. Não é cuidado a mais: `atribuir` substitui
    **tudo** o que o dia tem em mãos, e num teste que confirma isso fechava o
    território que o dono tem de verdade na quinta ou na sexta, a cada vez que a
    suíte rodava. Dentro da transação, o que o dono tem sai da conta, e o
    resultado dos testes não depende do que há no banco.
    """
    ids = []
    for numero in (9101, 9102, 9103):
        r = cliente.post(
            "/api/territorios", json={"numero": numero}, headers=_csrf(cliente)
        )
        assert r.status_code == 201, r.text
        ids.append(r.json()["id"])
    dirigentes = []
    for nome in ("Irmão Campo Alfa", "Irmão Campo Beta"):
        r = cliente.post(
            "/api/pessoas",
            json={"nome": nome, "partes": [], "grupo": "irmao", "dirigente": True},
            headers=_csrf(cliente),
        )
        assert r.status_code == 201, r.text
        dirigentes.append(r.json()["id"])
        criadas.append(r.json()["id"])

    isolada = psycopg.connect(config.banco_url)

    @contextmanager
    def conexao_isolada() -> Iterator[psycopg.Connection]:
        yield isolada

    monkeypatch.setattr(campo, "conexao", conexao_isolada)
    with isolada.cursor() as cursor:
        cursor.execute("DELETE FROM campanha")
        cursor.execute(
            "UPDATE atribuicao SET fim = inicio, motivo_do_fim = 'interrompida'"
            " WHERE fim IS NULL"
        )
        cursor.execute(
            "UPDATE rodada SET estado = 'encerrada', pausada_como = NULL,"
            " fim = COALESCE(fim, inicio)"
        )
        cursor.execute("UPDATE territorio SET ativo = false WHERE numero < 9000")
        cursor.execute("DELETE FROM preferencia_do_dia")

    c = Cenario(cliente, ids, dirigentes[0], dirigentes[1], isolada)
    yield c

    # Antes de `criadas` apagar as pessoas, e dos territórios: a transação
    # isolada os referencia, e ao desfazê-la não sobra nada deles.
    isolada.rollback()
    isolada.close()
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "DELETE FROM preferencia_do_dia WHERE territorio_id = ANY(%s)", (ids,)
        )
        cursor.execute("DELETE FROM territorio WHERE id = ANY(%s)", (ids,))


@pytest.mark.banco
def test_o_cenario_nao_confirma_nada_no_banco_real(cenario: Cenario) -> None:
    """A garantia de que a suíte não mexe no que o dono tem em mãos.

    `atribuir` substitui tudo o que o dia tem, então um cenário que confirmasse
    fecharia o território de verdade nos dias que ele usa. Olha de **outra**
    conexão, a real: o que o cenário fez não pode estar lá.
    """
    t1, t2, _ = cenario.t
    cenario.atribuir(3, t1)
    cenario.atribuir(4, t2)
    cenario.feito(t1, cenario.a)
    assert cenario.estado()["rodada_id"] is not None  # o cenário vê o que fez
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT (SELECT count(*) FROM atribuicao WHERE territorio_id = ANY(%s)),"
            " (SELECT count(*) FROM territorio_feito WHERE territorio_id = ANY(%s))",
            (cenario.t, cenario.t),
        )
        assert cursor.fetchone() == (0, 0)


@pytest.mark.banco
def test_so_administrador_grava(cliente: TestClient, consulta: None) -> None:
    assert cliente.get("/api/rodada").status_code == 200
    r = cliente.post(
        "/api/rodada/feitos",
        json={"territorio_id": 1, "data": QUARTA, "dirigente_id": 1},
        headers=_csrf(cliente),
    )
    assert r.status_code == 403


@pytest.mark.banco
def test_terminar_o_proprio_territorio_fecha_a_atribuicao(cenario: Cenario) -> None:
    t1, _, _ = cenario.t
    assert cenario.atribuir(3, t1).status_code == 201
    assert cenario.maos()[t1] == 3

    r = cenario.feito(t1, cenario.a)
    assert r.status_code == 201
    # O território era do dia, e não do dirigente que o terminou.
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 3}
    ]
    assert t1 not in cenario.maos()
    assert any(f["territorio_id"] == t1 for f in cenario.estado()["feitos"])


@pytest.mark.banco
def test_o_mesmo_territorio_nao_se_faz_duas_vezes_na_rodada(cenario: Cenario) -> None:
    t1, _, _ = cenario.t
    assert cenario.feito(t1, cenario.a).status_code == 201
    assert cenario.feito(t1, cenario.b).status_code == 409


@pytest.mark.banco
def test_fez_outro_pergunta_a_troca(cenario: Cenario) -> None:
    t1, t2, _ = cenario.t
    cenario.atribuir(3, t1)  # a quarta tinha o primeiro
    cenario.atribuir(4, t2)  # a quinta tinha o segundo
    r = cenario.feito(t2, cenario.a)  # na quarta, fez o da quinta
    assert r.status_code == 409
    detalhe = r.json()["detail"]
    assert detalhe == {
        "codigo": "troca_pendente",
        "com_dirigente": None,
        "com_dia": 4,
        "deixou": t1,
    }
    # Nada foi gravado enquanto a pergunta não é respondida.
    assert not any(f["territorio_id"] == t2 for f in cenario.estado()["feitos"])


@pytest.mark.banco
def test_troca_o_outro_fica_com_o_que_sobrou(cenario: Cenario) -> None:
    t1, t2, _ = cenario.t
    cenario.atribuir(3, t1)
    cenario.atribuir(4, t2)
    r = cenario.feito(t2, cenario.a, troca="outro_fica_com_o_meu")
    assert r.status_code == 201
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 3}
    ]
    # O que a quarta deixou passou para a quinta; o feito saiu das mãos.
    assert cenario.maos() == {t1: 4}


@pytest.mark.banco
def test_troca_eu_fico_com_o_meu(cenario: Cenario) -> None:
    t1, t2, _ = cenario.t
    cenario.atribuir(3, t1)
    cenario.atribuir(4, t2)
    r = cenario.feito(t2, cenario.a, troca="eu_fico_com_o_meu")
    assert r.status_code == 201
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 4}
    ]
    assert cenario.maos() == {t1: 3}


@pytest.mark.banco
def test_fez_o_de_outro_sem_ter_nada_nao_pergunta(cenario: Cenario) -> None:
    _, t2, _ = cenario.t
    cenario.atribuir(4, t2)
    r = cenario.feito(t2, cenario.a)  # a quarta não tinha nada em mãos
    assert r.status_code == 201
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 4}
    ]


@pytest.mark.banco
def test_atribuir_avisa_e_nao_bloqueia(cenario: Cenario) -> None:
    t1, t2, _ = cenario.t
    cenario.feito(t1, cenario.a)
    ja_feito = cenario.atribuir(4, t1)
    assert ja_feito.status_code == 201 and "ja_feito" in ja_feito.json()["avisos"]
    cenario.atribuir(3, t2)
    com_outro = cenario.atribuir(5, t2)
    assert com_outro.status_code == 201 and "com_outro" in com_outro.json()["avisos"]


@pytest.mark.banco
def test_atribuir_de_novo_substitui_o_que_o_dia_tinha(
    cenario: Cenario,
) -> None:
    t1, t2, _ = cenario.t
    cenario.atribuir(3, t1)
    cenario.atribuir(3, t2)
    assert cenario.maos() == {t2: 3}


@pytest.mark.banco
def test_quem_nao_e_dirigente_e_recusado(
    cenario: Cenario, criadas: list[int], tipos: list[int]
) -> None:
    r = cenario.cliente.post(
        "/api/pessoas",
        json={
            "nome": "Irmão Comum Campo",
            "partes": [],
            "grupo": "irmao",
            "dirigente": False,
        },
        headers=_csrf(cenario.cliente),
    )
    # Sem parte e sem ser dirigente, nem se cadastra; usa uma parte de irmão.
    leitura = [
        x["id"]
        for x in cenario.cliente.get("/api/tipos-de-parte").json()
        if x["primeira"]
    ]
    assert r.status_code == 422
    r = cenario.cliente.post(
        "/api/pessoas",
        json={"nome": "Irmão Comum Campo", "partes": leitura, "grupo": "irmao"},
        headers=_csrf(cenario.cliente),
    )
    comum = r.json()["id"]
    criadas.append(comum)
    assert cenario.feito(cenario.t[0], comum).status_code == 422


@pytest.mark.banco
def test_ultimo_territorio_encerra_a_rodada(cenario: Cenario) -> None:
    for t in cenario.t[:-1]:
        assert cenario.feito(t, cenario.a).json()["rodada_encerrada"] is False
    r = cenario.feito(cenario.t[-1], cenario.a)
    assert r.json()["rodada_encerrada"] is True
    # A rodada fechou: não há mais rodada em andamento.
    assert cenario.estado()["rodada_id"] is None


@pytest.mark.banco
def test_o_territorio_e_do_dia_e_dar_outro_substitui_nao_soma(
    cenario: Cenario,
) -> None:
    t1, t2, _ = cenario.t
    cenario.atribuir(3, t1)
    # Sem dirigente: vale para quem dirigir no dia.
    assert cenario.maos() == {t1: 3}
    cenario.atribuir(3, t2)
    assert cenario.maos() == {t2: 3}


@pytest.mark.banco
def test_quem_dirige_no_dia_termina_o_territorio_do_dia(cenario: Cenario) -> None:
    t1, _, _ = cenario.t
    cenario.atribuir(3, t1)
    r = cenario.feito(t1, cenario.b)  # qualquer dirigente do dia o termina
    assert r.status_code == 201
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 3}
    ]
    assert cenario.maos() == {}


@pytest.mark.banco
def test_dia_sem_dirigente_fixo_tambem_tem_territorio_do_dia(
    cenario: Cenario,
) -> None:
    """A quinta não tem dirigente fixo, e nem por isso pede quem recebe."""
    t1, _, _ = cenario.t
    r = cenario.atribuir(4, t1)
    assert r.status_code == 201
    assert cenario.maos() == {t1: 4}


SABADO = "2097-03-09"  # isoweekday 6


@pytest.mark.banco
def test_no_fim_de_semana_o_territorio_tambem_e_do_dia(cenario: Cenario) -> None:
    """Quem vier dirigir no sábado pega o território do dia até fechar."""
    t1, t2, _ = cenario.t
    cenario.atribuir(6, t1)
    cenario.atribuir(6, t2)  # o dia não fica com dois: o segundo substitui
    assert cenario.maos() == {t2: 6}
    # Quem dirigiu foi informado só ao registrar, e termina o do dia.
    r = cenario.feito(t2, cenario.b, data=SABADO)
    assert r.status_code == 201
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 6}
    ]
    assert cenario.maos() == {}


@pytest.mark.banco
def test_dar_territorio_ao_dia_fecha_tambem_a_atribuicao_antiga_de_dirigente(
    cenario: Cenario,
) -> None:
    """Dados de antes da regra: o dia nunca pode ficar com duas em mãos."""
    t1, t2, t3 = cenario.t
    cenario.atribuir(3, t1)  # só para existir a rodada
    rodada = cenario.estado()["rodada_id"]
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO atribuicao"
            " (rodada_id, territorio_id, dirigente_id, dia_da_semana, inicio)"
            " VALUES (%s, %s, %s, 6, %s)",
            (rodada, t2, cenario.a, QUARTA),
        )
    assert cenario.maos() == {t1: 3, t2: 6}
    cenario.atribuir(6, t3)
    assert cenario.maos() == {t1: 3, t3: 6}
