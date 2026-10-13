"""A semana da visita do superintendente: liga pelo evento, pausa, encerra.

Não há rota para ligar (ADR 0015): os testes ligam por `visita.iniciar`, o mesmo que o
evento chama, e o ligar sozinho tem os seus testes mais abaixo. Tudo no cenário isolado
do `conftest.py`: o que o campo e a visita gravam vai para uma transação que nunca
confirma.
"""

import datetime
from typing import Any

import pytest
from conftest import DOMINGO, QUARTA, QUARTA_D, Cenario, csrf
from fastapi.testclient import TestClient

from app import meu_campo
from app import visita as modulo_visita

SEMANA_ANTES = "2097-02-27"  # uma quarta, a anterior à QUARTA


def _marcar(cenario: Cenario, quem: int | None) -> None:
    """Marca o superintendente de circuito (na transação isolada, que não confirma)."""
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "UPDATE pessoa SET superintendente = false WHERE superintendente"
        )
        if quem is not None:
            cursor.execute(
                "UPDATE pessoa SET superintendente = true WHERE id = %s", (quem,)
            )


def _ligar(cenario: Cenario, inicio: str = QUARTA, marcar: bool = True) -> None:
    """Liga a visita como o evento a liga (na transação isolada). Por padrão, o
    superintendente é o primeiro dirigente de teste."""
    if marcar:
        _marcar(cenario, cenario.a)
    modulo_visita.iniciar(datetime.date.fromisoformat(inicio))


def _desligar(cenario: Cenario, data: str = DOMINGO) -> Any:
    return cenario.cliente.post(
        "/api/campo/visita/encerrar",
        json={"data": data},
        headers=csrf(cenario.cliente),
    )


def _pausadas(cenario: Cenario) -> list[int]:
    return [a["territorio_id"] for a in cenario.estado()["pausadas"]]


@pytest.mark.banco
def test_sem_visita_o_estado_diz_nulo_e_nada_pausado(cenario: Cenario) -> None:
    e = cenario.estado()
    assert e["visita"] is None
    assert e["pausadas"] == []


@pytest.mark.banco
def test_ligar_com_a_visita_aparece_no_estado(cenario: Cenario) -> None:
    _ligar(cenario)
    visita = cenario.estado()["visita"]
    assert visita["superintendente_id"] == cenario.a
    assert visita["inicio"] == QUARTA
    assert visita["superintendente_nome"]


@pytest.mark.banco
def test_ligar_pausando_tira_o_que_estava_em_maos_e_guarda_o_inicio(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    _ligar(cenario)
    e = cenario.estado()
    assert e["atribuicoes"] == []
    assert _pausadas(cenario) == [t[0]]
    assert e["pausadas"][0]["inicio"] == SEMANA_ANTES
    # O pausado não conta como em mãos: a fila o vê livre.
    assert cenario.maos() == {}


@pytest.mark.banco
def test_desligar_devolve_o_pausado_com_o_mesmo_inicio(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    _ligar(cenario)
    assert _desligar(cenario).status_code == 204
    e = cenario.estado()
    assert e["visita"] is None
    assert e["pausadas"] == []
    assert cenario.maos() == {t[0]: (3, 1)}
    assert e["atribuicoes"][0]["inicio"] == SEMANA_ANTES


@pytest.mark.banco
def test_so_ha_uma_visita_por_vez(cenario: Cenario) -> None:
    _ligar(cenario)
    with pytest.raises(modulo_visita.VisitaEmAndamento):
        _ligar(cenario)


@pytest.mark.banco
def test_sem_superintendente_marcado_nao_liga(cenario: Cenario) -> None:
    _marcar(cenario, None)
    with pytest.raises(modulo_visita.SemSuperintendente):
        _ligar(cenario, marcar=False)
    assert cenario.estado()["visita"] is None


@pytest.mark.banco
def test_superintendente_desativado_nao_conta(cenario: Cenario) -> None:
    _marcar(cenario, cenario.a)
    with cenario.conn.cursor() as cursor:
        cursor.execute("UPDATE pessoa SET ativa = false WHERE id = %s", (cenario.a,))
    assert cenario.estado()["superintendente"] is None
    with pytest.raises(modulo_visita.SemSuperintendente):
        _ligar(cenario, marcar=False)


@pytest.mark.banco
def test_o_superintendente_da_visita_e_o_marcado_no_cadastro(cenario: Cenario) -> None:
    _marcar(cenario, cenario.b)
    assert cenario.estado()["superintendente"]["id"] == cenario.b
    _ligar(cenario, marcar=False)
    assert cenario.estado()["visita"]["superintendente_id"] == cenario.b
    # Mudar a marca depois não troca o superintendente de uma visita em andamento.
    _marcar(cenario, cenario.a)
    assert cenario.estado()["visita"]["superintendente_id"] == cenario.b


@pytest.mark.banco
def test_o_superintendente_pode_registrar_feito_sem_ser_dirigente(
    cenario: Cenario,
) -> None:
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "UPDATE pessoa SET dirigente = false WHERE id = %s", (cenario.a,)
        )
    _ligar(cenario)
    r = cenario.feito(cenario.t[0], cenario.a, QUARTA)
    assert r.status_code == 201, r.text


@pytest.mark.banco
def test_encerrar_sem_visita_da_409(cenario: Cenario) -> None:
    r = _desligar(cenario)
    assert (r.status_code, r.json()["detail"]) == (409, "sem_visita")


@pytest.mark.banco
def test_na_visita_vale_acrescentar_vários_e_so_avisa_o_que_esta_em_maos(
    cenario: Cenario,
) -> None:
    t = cenario.t
    _ligar(cenario)
    # t[4] está fora do que a quarta usa, e t[3] também: na visita não há aviso disso.
    r = cenario.atribuir(cenario.quarta, t[4], acrescentar=True)
    assert r.status_code == 201
    assert r.json()["avisos"] == []
    r = cenario.atribuir(cenario.quarta, t[3], acrescentar=True)
    assert r.json()["avisos"] == []
    # Dar o que já está em mãos avisa.
    r = cenario.atribuir(cenario.quarta, t[4], acrescentar=True)
    assert r.json()["avisos"] == ["com_outro"]
    assert set(cenario.maos()) == {t[3], t[4]}


@pytest.mark.banco
def test_fora_da_visita_os_avisos_de_grupo_continuam(cenario: Cenario) -> None:
    t = cenario.t
    r = cenario.atribuir(cenario.quarta, t[4])
    assert "fora_do_grupo" in r.json()["avisos"]


@pytest.mark.banco
def test_terminar_na_visita_vira_feito_normal_e_vai_para_o_fim_da_fila(
    cenario: Cenario,
) -> None:
    t = cenario.t
    _ligar(cenario)
    cenario.atribuir(cenario.quarta, t[0], QUARTA)
    assert cenario.feito(t[0], cenario.a, QUARTA).status_code == 201
    assert cenario.fila() == [*t[1:], t[0]]
    vezes = cenario.cliente.get(
        "/api/campo/relatorio", params={"inicio": "2097-01-01", "fim": "2097-12-31"}
    ).json()["territorios"]
    feitos = next(x["feitos"] for x in vezes if x["territorio_id"] == t[0])
    assert [f["dirigente_id"] for f in feitos] == [cenario.a]


@pytest.mark.banco
def test_desligar_fecha_o_da_visita_como_interrompida_e_a_fila_nao_muda(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    _ligar(cenario)
    cenario.atribuir(cenario.quarta, t[1], QUARTA, acrescentar=True)
    fila_antes = cenario.fila()
    assert _desligar(cenario).status_code == 204
    # O t[1], da visita, voltou para a fila sem ser feito; o t[0] voltou a valer.
    assert cenario.maos() == {t[0]: (3, 1)}
    assert cenario.fila() == fila_antes
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "SELECT motivo_do_fim FROM atribuicao WHERE territorio_id = %s"
            " AND fim IS NOT NULL",
            (t[1],),
        )
        assert cursor.fetchall() == [("interrompida",)]
        cursor.execute(
            "SELECT count(*) FROM territorio_feito WHERE territorio_id = %s", (t[1],)
        )
        assert cursor.fetchone() == (0,)


@pytest.mark.banco
def test_o_pausado_nao_atrapalha_a_visita_nem_a_proposta(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    _ligar(cenario)
    r = cenario.cliente.get("/api/campo/propostas", params={"saidas": [cenario.quarta]})
    # O t[0], pausado, não está em mãos: volta a ser o primeiro da fila.
    assert r.json()["propostas"][0]["territorio_id"] == t[0]


@pytest.mark.banco
def test_quem_so_consulta_nao_encerra(cliente: TestClient, consulta: None) -> None:
    r = cliente.post(
        "/api/campo/visita/encerrar", json={"data": DOMINGO}, headers=csrf(cliente)
    )
    assert r.status_code == 403
    # Não existe rota para ligar: a visita liga pelo evento.
    r = cliente.post(
        "/api/campo/visita",
        json={"inicio": QUARTA, "pausar": False},
        headers=csrf(cliente),
    )
    assert r.status_code in (404, 405)


def _evento_de_visita(
    cenario: Cenario, quarta: datetime.date = QUARTA_D, visita: bool = True
) -> datetime.date:
    """Põe, na transação isolada, o evento da semana da `quarta`.

    Devolve a segunda-feira dessa semana. As datas são as do cenário (2097), e não as
    de hoje: a visita só liga de quarta a domingo, e um teste com a semana de hoje
    passaria ou falharia conforme o dia em que a suíte roda.
    """
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO evento (semana, tipo, descricao, visita)"
            " VALUES (%s, 'sem_reuniao', NULL, %s)"
            " ON CONFLICT (semana) DO UPDATE SET visita = EXCLUDED.visita",
            (quarta, visita),
        )
    return quarta - datetime.timedelta(days=2)


def _hoje(monkeypatch: pytest.MonkeyPatch, dia: datetime.date) -> None:
    """Fixa o "hoje" de São Paulo, com que a leitura do campo liga a visita."""
    monkeypatch.setattr(meu_campo, "hoje", lambda: dia)


@pytest.mark.banco
def test_o_hoje_do_ligar_e_o_de_sao_paulo_e_nao_o_do_banco(
    cenario: Cenario, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Terça, 21h em São Paulo: no banco, em UTC, já é quarta. A visita espera.
    segunda = _evento_de_visita(cenario)
    _marcar(cenario, cenario.a)
    _hoje(monkeypatch, segunda + datetime.timedelta(days=1))
    assert not modulo_visita.ligar_a_da_semana()
    _hoje(monkeypatch, segunda + datetime.timedelta(days=2))
    assert modulo_visita.ligar_a_da_semana()


@pytest.mark.banco
def test_a_visita_cadastrada_em_eventos_liga_sozinha_na_semana_dela(
    cenario: Cenario, monkeypatch: pytest.MonkeyPatch
) -> None:
    segunda = _evento_de_visita(cenario)
    _marcar(cenario, cenario.a)
    cenario.atribuir(cenario.quarta, cenario.t[0], "2020-01-01")
    _hoje(monkeypatch, QUARTA_D)

    visita = cenario.estado()["visita"]
    assert visita is not None
    assert visita["inicio"] == str(segunda)
    assert visita["superintendente_id"] == cenario.a
    # O que estava em mãos ficou pausado, como no padrão de quem liga à mão.
    assert cenario.maos() == {}
    assert _pausadas(cenario) == [cenario.t[0]]


@pytest.mark.banco
def test_a_visita_nao_liga_na_terca_mas_liga_no_domingo(cenario: Cenario) -> None:
    segunda = _evento_de_visita(cenario)
    _marcar(cenario, cenario.a)
    assert not modulo_visita.ligar_a_da_semana(segunda + datetime.timedelta(days=1))
    assert modulo_visita.ligar_a_da_semana(segunda + datetime.timedelta(days=6))


@pytest.mark.banco
def test_a_visita_preserva_a_atribuicao_de_terca(
    cenario: Cenario, monkeypatch: pytest.MonkeyPatch
) -> None:
    segunda = _evento_de_visita(cenario)
    # A terça é criada na transação isolada: a esteira roda com o banco vazio.
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO saida_de_campo (dia_da_semana, posicao, nome, modo)"
            " VALUES (2, 1, 'Terça da visita de teste', 'todos_menos') RETURNING id"
        )
        linha = cursor.fetchone()
    assert linha is not None
    terca_antes = segunda - datetime.timedelta(days=6)
    r = cenario.atribuir(int(linha[0]), cenario.t[1], str(terca_antes))
    assert r.status_code == 201, r.text
    _marcar(cenario, cenario.a)
    _hoje(monkeypatch, QUARTA_D)

    assert cenario.estado()["visita"] is not None
    assert cenario.maos()[cenario.t[1]] == (2, 1)
    assert _pausadas(cenario) == []
    assert _desligar(cenario).status_code == 204
    assert cenario.maos()[cenario.t[1]] == (2, 1)


@pytest.mark.banco
def test_antes_de_ligar_a_semana_da_visita_ja_nao_avisa_fila_nem_grupo(
    cenario: Cenario,
) -> None:
    # Na segunda e na terça a visita ainda não ligou, mas o dono já prepara a quarta.
    _evento_de_visita(cenario)
    # t[4] está fora do grupo da quarta: fora da visita, o aviso viria.
    r = cenario.atribuir(cenario.quarta, cenario.t[4], QUARTA)
    assert r.status_code == 201, r.text
    assert r.json()["avisos"] == []
    assert cenario.estado()["visita"] is None


@pytest.mark.banco
def test_fora_da_semana_da_visita_o_aviso_de_grupo_continua(cenario: Cenario) -> None:
    _evento_de_visita(cenario, QUARTA_D + datetime.timedelta(days=7))
    r = cenario.atribuir(cenario.quarta, cenario.t[4], QUARTA)
    assert r.status_code == 201, r.text
    assert r.json()["avisos"] == ["fora_do_grupo"]


@pytest.mark.banco
def test_sem_superintendente_marcado_a_visita_nao_liga(
    cenario: Cenario, monkeypatch: pytest.MonkeyPatch
) -> None:
    _evento_de_visita(cenario)
    _marcar(cenario, None)
    _hoje(monkeypatch, QUARTA_D)
    assert cenario.estado()["visita"] is None


@pytest.mark.banco
def test_evento_sem_a_marca_ou_de_outra_semana_nao_liga(
    cenario: Cenario, monkeypatch: pytest.MonkeyPatch
) -> None:
    _marcar(cenario, cenario.a)
    _hoje(monkeypatch, QUARTA_D)
    _evento_de_visita(cenario, visita=False)
    assert cenario.estado()["visita"] is None
    _evento_de_visita(cenario, QUARTA_D + datetime.timedelta(days=7))
    assert cenario.estado()["visita"] is None


@pytest.mark.banco
def test_encerrada_a_mao_a_visita_da_semana_nao_liga_de_novo(
    cenario: Cenario, monkeypatch: pytest.MonkeyPatch
) -> None:
    _evento_de_visita(cenario)
    _marcar(cenario, cenario.a)
    _hoje(monkeypatch, QUARTA_D)
    assert cenario.estado()["visita"] is not None
    assert _desligar(cenario).status_code == 204
    assert cenario.estado()["visita"] is None
    assert cenario.estado()["visita"] is None


@pytest.mark.banco
def test_ler_o_estado_nao_liga_uma_segunda_visita_por_cima_da_ligada_a_mao(
    cenario: Cenario, monkeypatch: pytest.MonkeyPatch
) -> None:
    _evento_de_visita(cenario)
    _marcar(cenario, cenario.a)
    _ligar(cenario)
    _hoje(monkeypatch, QUARTA_D)
    primeiro = cenario.estado()["visita"]
    assert cenario.estado()["visita"] == primeiro


@pytest.mark.banco
def test_ao_ligar_so_pausa_o_que_comecou_antes_da_visita(cenario: Cenario) -> None:
    t = cenario.t
    # t[0] vinha de antes; t[3] o dono já preencheu para a própria semana da visita.
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    cenario.atribuir(cenario.quarta, t[3], QUARTA, acrescentar=True)
    _ligar(cenario, inicio=QUARTA)
    assert _pausadas(cenario) == [t[0]]
    assert set(cenario.maos()) == {t[3]}
