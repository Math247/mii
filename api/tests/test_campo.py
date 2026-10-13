"""O campo: a regra pura da fila e as rotas."""

import datetime
from typing import Any

import pytest
from conftest import DOMINGO, QUARTA, QUINTA, Cenario, csrf
from fastapi.testclient import TestClient

from app.banco import conexao
from app.campo import fila, permitidos, propostas_para, proxima
from app.territorios import Saida

D = datetime.date
ATIVOS = [1, 2, 3, 4, 5, 6]


def _saida(
    id_: int,
    dia: int,
    modo: str,
    territorios: list[int],
    posicao: int = 1,
) -> Saida:
    return Saida(id_, dia, posicao, f"saida {id_}", modo, True, territorios)


# ---------------------------------------------------------------------
# A regra pura: sem banco
# ---------------------------------------------------------------------


def test_quem_nunca_foi_feito_vai_primeiro_e_na_ordem_dos_numeros() -> None:
    assert fila([1, 2, 3, 4], {2: (D(2097, 1, 1), 1)}) == [1, 3, 4, 2]


def test_o_feito_ha_mais_tempo_vai_antes() -> None:
    ultima = {1: (D(2097, 3, 1), 3), 2: (D(2097, 1, 1), 1), 3: (D(2097, 2, 1), 2)}
    assert fila([1, 2, 3], ultima) == [2, 3, 1]


def test_no_empate_de_data_vale_a_ordem_do_registro() -> None:
    ultima = {1: (D(2097, 3, 1), 9), 2: (D(2097, 3, 1), 4)}
    assert fila([1, 2], ultima) == [2, 1]


def test_todos_menos_aceita_todos_os_ativos_fora_da_lista() -> None:
    saida = _saida(1, 3, "todos_menos", [2, 5])
    assert permitidos(saida, ATIVOS) == [1, 3, 4, 6]


def test_somente_aceita_so_a_lista_e_ignora_o_que_saiu_de_uso() -> None:
    saida = _saida(1, 7, "somente", [2, 5, 99])
    assert permitidos(saida, ATIVOS) == [2, 5]


def test_proxima_leva_o_primeiro_da_fila_entre_os_livres() -> None:
    ultima = {1: (D(2097, 1, 1), 1), 2: (D(2097, 2, 1), 2)}
    assert proxima([1, 2, 3], set(), ultima) == (3, "fila")
    assert proxima([1, 2, 3], {3}, ultima) == (1, "fila")


def test_proxima_diz_por_que_nao_propoe() -> None:
    assert proxima([], set(), {}) == (None, "sem_permitidos")
    assert proxima([1, 2], {1, 2}, {}) == (None, "sem_livre")


def test_as_saidas_preenchem_na_ordem_da_semana_sem_repetir() -> None:
    sabado = _saida(1, 6, "todos_menos", [])
    domingo = _saida(2, 7, "somente", [1, 2])
    # Pedidas fora de ordem: o sábado vem antes e leva o 1, o mais antigo.
    r = propostas_para([domingo, sabado], ATIVOS, set())
    assert r == [(1, 1, "fila"), (2, 2, "fila")]


def test_o_domingo_so_usa_o_que_o_sabado_deixou() -> None:
    ultima = {1: (D(2097, 1, 1), 1), 2: (D(2097, 2, 1), 2)}
    sabado = _saida(1, 6, "somente", [1])
    domingo = _saida(2, 7, "somente", [1, 2])
    assert propostas_para([sabado, domingo], ATIVOS, set(), ultima_vez=ultima) == [
        (1, 1, "fila"),
        (2, 2, "fila"),
    ]


def test_em_maos_reservados_e_excluidos_ficam_de_fora() -> None:
    saida = _saida(1, 3, "todos_menos", [])
    r = propostas_para([saida], ATIVOS, em_maos={1}, reservados={2}, excluidos={3})
    assert r == [(1, 4, "fila")]


def test_mais_saidas_que_territorios_deixa_o_resto_sem_proposta() -> None:
    a = _saida(1, 3, "somente", [1])
    b = _saida(2, 4, "somente", [1])
    assert propostas_para([a, b], ATIVOS, set()) == [
        (1, 1, "fila"),
        (2, None, "sem_livre"),
    ]


# ---------------------------------------------------------------------
# O cadastro das saídas
# ---------------------------------------------------------------------


@pytest.mark.banco
def test_as_saidas_sao_cadastro_e_se_leem_de_volta(cenario: Cenario) -> None:
    lista = cenario.cliente.get("/api/saidas-do-campo").json()
    casa = next(s for s in lista if s["id"] == cenario.casa_a)
    assert casa["dia_da_semana"] == 7 and casa["posicao"] == 2
    assert casa["modo"] == "somente"
    assert casa["territorios"] == sorted(cenario.t[:2])


@pytest.mark.banco
def test_saida_com_territorio_inexistente_ou_repetido_e_recusada(
    cenario: Cenario,
) -> None:
    base = {"dia_da_semana": 5, "nome": "Sexta de teste", "modo": "somente"}
    for ruim in ([0], [cenario.t[0], cenario.t[0]]):
        r = cenario.cliente.post(
            "/api/saidas-do-campo",
            json=base | {"territorios": ruim},
            headers=csrf(cenario.cliente),
        )
        assert r.status_code == 422, r.text


@pytest.mark.banco
def test_saida_repetida_no_mesmo_dia_posicao_e_nome_da_409(cenario: Cenario) -> None:
    r = cenario.cliente.post(
        "/api/saidas-do-campo",
        json={
            "dia_da_semana": 7,
            "posicao": 2,
            "nome": "Casa A de teste",
            "modo": "todos_menos",
        },
        headers=csrf(cenario.cliente),
    )
    assert r.status_code == 409


@pytest.mark.banco
def test_editar_a_saida_troca_a_lista_e_o_modo(cenario: Cenario) -> None:
    r = cenario.cliente.put(
        f"/api/saidas-do-campo/{cenario.casa_a}",
        json={
            "dia_da_semana": 7,
            "posicao": 2,
            "nome": "Casa A de teste",
            "modo": "todos_menos",
            "ativa": True,
            "territorios": [cenario.t[0]],
        },
        headers=csrf(cenario.cliente),
    )
    assert r.status_code == 200, r.text
    assert r.json()["modo"] == "todos_menos"
    assert r.json()["territorios"] == [cenario.t[0]]


@pytest.mark.banco
def test_so_administrador_grava_saida(cliente: TestClient, consulta: None) -> None:
    assert cliente.get("/api/saidas-do-campo").status_code == 200
    r = cliente.post(
        "/api/saidas-do-campo",
        json={"dia_da_semana": 5, "nome": "x", "modo": "somente"},
        headers=csrf(cliente),
    )
    assert r.status_code == 403


# ---------------------------------------------------------------------
# As rotas
# ---------------------------------------------------------------------


@pytest.mark.banco
def test_o_cenario_nao_confirma_nada_no_banco_real(cenario: Cenario) -> None:
    """A garantia de que a suíte não mexe no que o dono tem em mãos.

    Olha de **outra** conexão, a real: o que o cenário fez não pode estar lá.
    """
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    cenario.feito(t[0], cenario.a)
    assert cenario.fila()[-1] == t[0]  # o cenário vê o que fez
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT (SELECT count(*) FROM atribuicao WHERE territorio_id = ANY(%s)),"
            " (SELECT count(*) FROM territorio_feito WHERE territorio_id = ANY(%s))",
            (t, t),
        )
        assert cursor.fetchone() == (0, 0)


@pytest.mark.banco
def test_so_administrador_grava(cliente: TestClient, consulta: None) -> None:
    assert cliente.get("/api/campo").status_code == 200
    r = cliente.post(
        "/api/campo/feitos",
        json={"territorio_id": 1, "data": QUARTA, "dirigente_id": 1},
        headers=csrf(cliente),
    )
    assert r.status_code == 403


@pytest.mark.banco
def test_a_fila_comeca_pelo_menor_numero_e_o_feito_vai_para_o_fim(
    cenario: Cenario,
) -> None:
    t = cenario.t
    assert cenario.fila() == t
    cenario.atribuir(cenario.quarta, t[0])
    assert cenario.feito(t[0], cenario.a).status_code == 201
    assert cenario.fila() == [*t[1:], t[0]]
    por_territorio = {n["territorio_id"]: n for n in cenario.estado()["fila"]}
    assert por_territorio[t[0]]["ultima_vez"] == QUARTA
    assert por_territorio[t[1]]["ultima_vez"] is None


@pytest.mark.banco
def test_o_que_a_rodada_guardou_nao_entra_na_fila(cenario: Cenario) -> None:
    """A fila começa zerada: só conta o que nasceu depois da rodada."""
    t = cenario.t
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO rodada (inicio, estado) VALUES ('2097-01-01', 'encerrada')"
            " RETURNING id"
        )
        rodada = cursor.fetchone()
        assert rodada is not None
        cursor.execute(
            "INSERT INTO territorio_feito (rodada_id, territorio_id, data,"
            " dirigente_id) VALUES (%s, %s, '2097-02-01', %s)",
            (rodada[0], t[0], cenario.a),
        )
    assert cenario.fila() == t  # o 1 não foi para o fim


@pytest.mark.banco
def test_atribuir_dentro_do_grupo_e_na_ordem_nao_avisa(cenario: Cenario) -> None:
    r = cenario.atribuir(cenario.quarta, cenario.t[0])
    assert r.status_code == 201 and r.json()["avisos"] == []


@pytest.mark.banco
def test_atribuir_fora_do_grupo_avisa_e_aceita(cenario: Cenario) -> None:
    # A quarta não aceita o quarto território.
    r = cenario.atribuir(cenario.quarta, cenario.t[3])
    assert r.status_code == 201
    assert "fora_do_grupo" in r.json()["avisos"]
    assert cenario.maos() == {cenario.t[3]: (3, 1)}


@pytest.mark.banco
def test_atribuir_o_que_esta_em_maos_noutra_saida_avisa_e_aceita(
    cenario: Cenario,
) -> None:
    cenario.atribuir(cenario.casa_a, cenario.t[1])
    r = cenario.atribuir(cenario.quarta, cenario.t[1])
    assert r.status_code == 201 and "com_outro" in r.json()["avisos"]


@pytest.mark.banco
def test_atribuir_quando_ha_um_mais_antigo_na_fila_avisa_fora_da_ordem(
    cenario: Cenario,
) -> None:
    # O primeiro da fila da quarta é o t[0]; o dono escolheu o t[2].
    r = cenario.atribuir(cenario.quarta, cenario.t[2])
    assert r.status_code == 201 and r.json()["avisos"] == ["fora_da_ordem"]


@pytest.mark.banco
def test_atribuir_de_novo_substitui_o_que_o_lugar_tinha(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    cenario.atribuir(cenario.quarta, t[1])
    assert cenario.maos() == {t[1]: (3, 1)}


@pytest.mark.banco
def test_o_domingo_tem_duas_saidas_abertas_ao_mesmo_tempo(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.domingo1, t[3], DOMINGO)
    cenario.atribuir(cenario.casa_a, t[0], DOMINGO)
    assert cenario.maos() == {t[3]: (7, 1), t[0]: (7, 2)}


@pytest.mark.banco
def test_escolher_a_outra_casa_troca_a_saida_2_e_nao_abre_uma_terceira(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.casa_a, t[0], DOMINGO)
    cenario.atribuir(cenario.casa_b, t[2], DOMINGO)
    assert cenario.maos() == {t[2]: (7, 2)}
    atribuicao = cenario.estado()["atribuicoes"][0]
    assert atribuicao["saida_id"] == cenario.casa_b


@pytest.mark.banco
def test_terminar_o_proprio_territorio_fecha_a_atribuicao(cenario: Cenario) -> None:
    t1 = cenario.t[0]
    assert cenario.atribuir(cenario.quarta, t1).status_code == 201
    r = cenario.feito(t1, cenario.a)
    assert r.status_code == 201
    # O território era da saída, e não do dirigente que o terminou.
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 3}
    ]
    assert t1 not in cenario.maos()


@pytest.mark.banco
def test_o_mesmo_territorio_nao_se_registra_duas_vezes_no_mesmo_dia(
    cenario: Cenario,
) -> None:
    t1 = cenario.t[0]
    assert cenario.feito(t1, cenario.a).status_code == 201
    assert cenario.feito(t1, cenario.b).status_code == 409
    # Em outro dia, pode: a fila é contínua, e o território volta a ser feito.
    assert cenario.feito(t1, cenario.b, QUINTA).status_code == 201


@pytest.mark.banco
def test_terminar_no_domingo_fecha_so_a_saida_do_territorio_feito(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.domingo1, t[3], DOMINGO)
    cenario.atribuir(cenario.casa_a, t[0], DOMINGO)
    r = cenario.feito(t[0], cenario.a, DOMINGO)
    assert r.status_code == 201
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 7}
    ]
    assert cenario.maos() == {t[3]: (7, 1)}


@pytest.mark.banco
def test_fez_outro_pergunta_a_troca(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])  # a quarta tinha o primeiro
    cenario.atribuir(cenario.casa_a, t[1], QUARTA)  # outra saída tinha o segundo
    r = cenario.feito(t[1], cenario.a)  # na quarta, fez o da outra
    assert r.status_code == 409
    assert r.json()["detail"] == {
        "codigo": "troca_pendente",
        "com_dirigente": None,
        "com_dia": 7,
        "deixou": t[0],
    }
    # Nada foi gravado enquanto a pergunta não é respondida.
    assert cenario.fila() == t


@pytest.mark.banco
def test_troca_o_outro_fica_com_o_que_sobrou(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    cenario.atribuir(cenario.casa_a, t[1], QUARTA)
    r = cenario.feito(t[1], cenario.a, troca="outro_fica_com_o_meu")
    assert r.status_code == 201
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 3}
    ]
    # O que a quarta deixou passou para a saída de lá; o feito saiu das mãos.
    assert cenario.maos() == {t[0]: (7, 2)}


@pytest.mark.banco
def test_troca_eu_fico_com_o_meu(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    cenario.atribuir(cenario.casa_a, t[1], QUARTA)
    r = cenario.feito(t[1], cenario.a, troca="eu_fico_com_o_meu")
    assert r.status_code == 201
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 7}
    ]
    assert cenario.maos() == {t[0]: (3, 1)}


@pytest.mark.banco
def test_fez_o_de_outro_sem_ter_nada_nao_pergunta(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.casa_a, t[1], QUARTA)
    r = cenario.feito(t[1], cenario.a)  # a quarta não tinha nada em mãos
    assert r.status_code == 201
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 7}
    ]


@pytest.mark.banco
def test_saida_inexistente_ou_fora_de_uso_e_recusada(cenario: Cenario) -> None:
    assert cenario.atribuir(999_999_999, cenario.t[0]).status_code == 422
    cenario.cliente.put(
        f"/api/saidas-do-campo/{cenario.quarta}",
        json={
            "dia_da_semana": 3,
            "nome": "Quarta de teste",
            "modo": "todos_menos",
            "ativa": False,
            "territorios": [],
        },
        headers=csrf(cenario.cliente),
    )
    assert cenario.atribuir(cenario.quarta, cenario.t[0]).status_code == 422


@pytest.mark.banco
def test_quem_nao_e_dirigente_e_recusado(
    cenario: Cenario, criadas: list[int], tipos: list[int]
) -> None:
    # Sem parte e sem ser dirigente, nem se cadastra; usa uma parte de irmão.
    leitura = [
        x["id"]
        for x in cenario.cliente.get("/api/tipos-de-parte").json()
        if x["primeira"]
    ]
    r = cenario.cliente.post(
        "/api/pessoas",
        json={"nome": "Irmão Comum Campo", "partes": leitura, "grupo": "irmao"},
        headers=csrf(cenario.cliente),
    )
    comum = r.json()["id"]
    criadas.append(comum)
    assert cenario.feito(cenario.t[0], comum).status_code == 422


# ---------------------------------------------------------------------
# A proposta e o Preencher
# ---------------------------------------------------------------------


def _propostas(
    cenario: Cenario, saidas: list[int], **extra: Any
) -> dict[int, int | None]:
    r = cenario.cliente.get("/api/campo/propostas", params={"saidas": saidas} | extra)
    assert r.status_code == 200, r.text
    return {p["saida_id"]: p["territorio_id"] for p in r.json()["propostas"]}


@pytest.mark.banco
def test_a_proposta_de_uma_saida_e_o_primeiro_da_fila_do_grupo(
    cenario: Cenario,
) -> None:
    t = cenario.t
    r = cenario.cliente.get("/api/campo/proposta", params={"saida": cenario.casa_b})
    assert r.json() == {"territorio_id": t[2], "motivo": "fila"}
    cenario.feito(t[2], cenario.a)
    r = cenario.cliente.get("/api/campo/proposta", params={"saida": cenario.casa_b})
    assert r.json()["territorio_id"] == t[4]


@pytest.mark.banco
def test_o_preencher_nao_repete_territorio_entre_as_saidas(cenario: Cenario) -> None:
    t = cenario.t
    r = _propostas(cenario, [cenario.casa_a, cenario.quarta, cenario.domingo1])
    # Na ordem da semana: a quarta leva t[0]; o domingo 1 só aceita t[3]; a casa A
    # fica com o que sobrou do seu grupo.
    assert r == {cenario.quarta: t[0], cenario.domingo1: t[3], cenario.casa_a: t[1]}


@pytest.mark.banco
def test_o_preencher_nao_esconde_mais_o_lugar_que_ja_tem_territorio(
    cenario: Cenario,
) -> None:
    """Quem decide quais vagas estão vazias é a tela, que pede só o que falta.

    Um lugar com território em mãos pode querer outro (o sábado com dois): o
    servidor propõe, e o que está em mãos só fica de fora da conta.
    """
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    r = _propostas(cenario, [cenario.quarta, cenario.casa_a])
    # A quarta ainda recebe (o t[1]); a casa A só aceita t[0] e t[1]: o primeiro está
    # em mãos e o outro foi para a quarta.
    assert r == {cenario.quarta: t[1], cenario.casa_a: None}


@pytest.mark.banco
def test_duas_casas_disputam_o_mesmo_lugar_e_vale_a_primeira_do_pedido(
    cenario: Cenario,
) -> None:
    t = cenario.t
    assert _propostas(cenario, [cenario.casa_b, cenario.casa_a]) == {
        cenario.casa_b: t[2]
    }
    assert _propostas(cenario, [cenario.casa_a, cenario.casa_b]) == {
        cenario.casa_a: t[0]
    }


@pytest.mark.banco
def test_o_preencher_respeita_reservados_e_excluidos(cenario: Cenario) -> None:
    t = cenario.t
    r = _propostas(cenario, [cenario.quarta], reservados=[t[0]], excluidos=[t[1]])
    assert r == {cenario.quarta: t[2]}


@pytest.mark.banco
def test_propor_nao_grava_nada(cenario: Cenario) -> None:
    _propostas(cenario, [cenario.quarta, cenario.casa_a])
    assert cenario.estado()["atribuicoes"] == []


# ---------------------------------------------------------------------
# A campanha muda a ordem, e não pausa nada
# ---------------------------------------------------------------------


@pytest.mark.banco
def test_a_campanha_nao_pausa_nada_e_os_nao_feitos_desde_o_inicio_ja_vem_antes(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.feito(t[0], cenario.a, QUARTA)
    cenario.atribuir(cenario.quarta, t[1], QUINTA)
    r = cenario.cliente.post(
        "/api/campanha",
        json={"inicio": QUINTA, "fim_previsto": "2097-04-07", "nome": "Memorial"},
        headers=csrf(cenario.cliente),
    )
    assert r.status_code == 201, r.text
    assert cenario.estado()["campanha"]["nome"] == "Memorial"
    # Nada foi pausado nem interrompido: o que estava em mãos continua.
    assert cenario.maos() == {t[1]: (3, 1)}
    cenario.feito(t[1], cenario.a, QUINTA)
    # Os que nunca foram feitos, depois o feito antes da campanha, e por último o
    # feito nela: a ordem da campanha sai da fila de sempre.
    assert cenario.fila() == [t[2], t[3], t[4], t[0], t[1]]
    r = cenario.cliente.post(
        "/api/campanha/encerrar",
        json={"data": "2097-04-07"},
        headers=csrf(cenario.cliente),
    )
    assert r.status_code == 204
    assert cenario.estado()["campanha"] is None
    assert cenario.fila() == [t[2], t[3], t[4], t[0], t[1]]


@pytest.mark.banco
def test_so_ha_uma_campanha_por_vez_e_encerrar_sem_campanha_da_409(
    cenario: Cenario,
) -> None:
    dados = {"inicio": QUINTA, "fim_previsto": "2097-04-07"}
    assert (
        cenario.cliente.post(
            "/api/campanha", json=dados, headers=csrf(cenario.cliente)
        ).status_code
        == 201
    )
    assert (
        cenario.cliente.post(
            "/api/campanha", json=dados, headers=csrf(cenario.cliente)
        ).status_code
        == 409
    )
    cenario.cliente.post(
        "/api/campanha/encerrar",
        json={"data": "2097-04-07"},
        headers=csrf(cenario.cliente),
    )
    assert (
        cenario.cliente.post(
            "/api/campanha/encerrar",
            json={"data": "2097-04-07"},
            headers=csrf(cenario.cliente),
        ).status_code
        == 409
    )


# ---------------------------------------------------------------------
# O relatório
# ---------------------------------------------------------------------


SEMANA_ANTES = "2097-02-27"  # uma quarta, a anterior à QUARTA
ANO = {"inicio": "2097-01-01", "fim": "2097-12-31"}


def _relatorio(cenario: Cenario, **params: str) -> dict[int, dict[str, Any]]:
    r = cenario.cliente.get("/api/campo/relatorio", params=params or ANO)
    assert r.status_code == 200, r.text
    return {t["territorio_id"]: t for t in r.json()["territorios"]}


@pytest.mark.banco
def test_o_relatorio_traz_quem_fez_quando_pegou_e_quando_entregou(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    assert cenario.feito(t[0], cenario.a).status_code == 201
    [vez] = _relatorio(cenario)[t[0]]["feitos"]
    assert vez | {"id": 0} == {
        "id": 0,
        "dirigente_id": cenario.a,
        "pegou": SEMANA_ANTES,
        "entregou": QUARTA,
    }


@pytest.mark.banco
def test_o_relatorio_conta_as_vezes_e_so_as_do_periodo(cenario: Cenario) -> None:
    t = cenario.t
    assert cenario.feito(t[0], cenario.a, SEMANA_ANTES).status_code == 201
    assert cenario.feito(t[0], cenario.b, QUARTA).status_code == 201
    dois = _relatorio(cenario)[t[0]]
    assert [f["entregou"] for f in dois["feitos"]] == [SEMANA_ANTES, QUARTA]
    assert dois["ultima_vez"] == QUARTA
    so_marco = _relatorio(cenario, inicio="2097-03-01", fim="2097-03-31")[t[0]]
    assert [f["entregou"] for f in so_marco["feitos"]] == [QUARTA]
    assert so_marco["ultima_vez"] == QUARTA


@pytest.mark.banco
def test_feito_lancado_sem_atribuicao_vem_sem_pegou(cenario: Cenario) -> None:
    t = cenario.t
    assert cenario.feito(t[1], cenario.a).status_code == 201
    assert _relatorio(cenario)[t[1]]["feitos"][0]["pegou"] is None


@pytest.mark.banco
def test_o_relatorio_inclui_o_que_nao_foi_feito_e_o_que_esta_em_maos(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[2], QUARTA)
    r = _relatorio(cenario)
    assert set(t) <= set(r)
    assert r[t[3]]["feitos"] == []
    assert r[t[3]]["em_maos_desde"] is None
    assert r[t[3]]["ultima_vez"] is None
    assert r[t[2]]["feitos"] == []
    assert r[t[2]]["em_maos_desde"] == QUARTA


@pytest.mark.banco
def test_o_relatorio_diz_que_o_pausado_espera_pela_visita_e_para_quando_volta(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[2], QUARTA)
    id_ = cenario.estado()["atribuicoes"][0]["id"]
    assert _relatorio(cenario)[t[2]]["em_espera_desde"] is None

    assert _pausar(cenario, id_).status_code == 204
    r = _relatorio(cenario)[t[2]]
    # Pausado não está em mãos: espera pela visita, com o início de quando foi pego.
    assert r["em_maos_desde"] is None
    assert r["em_espera_desde"] == QUARTA
    assert r["feitos"] == []

    cenario.cliente.post("/api/campo/pausadas/retomar", headers=csrf(cenario.cliente))
    r = _relatorio(cenario)[t[2]]
    # De volta à saída: volta a estar em mãos, e a mensagem de espera some.
    assert r["em_maos_desde"] == QUARTA
    assert r["em_espera_desde"] is None


@pytest.mark.banco
def test_o_relatorio_recusa_periodo_invertido_ou_longo_demais(
    cenario: Cenario,
) -> None:
    def pedir(inicio: str, fim: str) -> int:
        r = cenario.cliente.get(
            "/api/campo/relatorio", params={"inicio": inicio, "fim": fim}
        )
        return int(r.status_code)

    assert pedir("2097-03-10", "2097-03-01") == 422
    assert pedir("2095-01-01", "2097-01-01") == 422
    assert pedir("2097-01-01", "2097-12-31") == 200


@pytest.mark.banco
def test_quem_so_consulta_le_o_relatorio(cliente: TestClient, consulta: None) -> None:
    r = cliente.get("/api/campo/relatorio", params=ANO)
    assert r.status_code == 200


# ---------------------------------------------------------------------
# Registrar com o dia em que pegou, corrigir e apagar
# ---------------------------------------------------------------------


def _id_em_maos(cenario: Cenario, territorio: int) -> int:
    return int(
        next(
            a["id"]
            for a in cenario.estado()["atribuicoes"]
            if a["territorio_id"] == territorio
        )
    )


def _vezes(cenario: Cenario, territorio: int) -> list[dict[str, Any]]:
    return list(_relatorio(cenario)[territorio]["feitos"])


def _corrigir(cenario: Cenario, feito: int, **corpo: Any) -> Any:
    return cenario.cliente.put(
        f"/api/campo/feitos/{feito}", json=corpo, headers=csrf(cenario.cliente)
    )


def _apagar(cenario: Cenario, feito: int) -> Any:
    return cenario.cliente.delete(
        f"/api/campo/feitos/{feito}", headers=csrf(cenario.cliente)
    )


@pytest.mark.banco
def test_registrar_com_o_dia_em_que_pegou_vira_um_feito_completo(
    cenario: Cenario,
) -> None:
    t = cenario.t
    r = cenario.feito(t[1], cenario.a, QUARTA, pegou=SEMANA_ANTES)
    assert r.status_code == 201, r.text
    [vez] = _vezes(cenario, t[1])
    assert (vez["pegou"], vez["entregou"]) == (SEMANA_ANTES, QUARTA)


@pytest.mark.banco
def test_pegou_depois_de_entregar_e_recusado(cenario: Cenario) -> None:
    r = cenario.feito(cenario.t[1], cenario.a, SEMANA_ANTES, pegou=QUARTA)
    assert r.status_code == 422
    assert r.json()["detail"] == "pegou_depois_de_entregar"
    assert _vezes(cenario, cenario.t[1]) == []


@pytest.mark.banco
def test_terminar_o_que_estava_em_maos_liga_o_feito_a_atribuicao(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    cenario.feito(t[0], cenario.a)
    assert _vezes(cenario, t[0])[0]["pegou"] == SEMANA_ANTES


@pytest.mark.banco
def test_terminar_com_a_atribuicao_ignora_o_dia_da_semana_da_data(
    cenario: Cenario,
) -> None:
    t = cenario.t
    pegou = cenario.atribuir(cenario.quarta, t[0], QUARTA).json()["id"]
    # Entregue na quinta, o território da quarta continua sendo o que se termina.
    r = cenario.feito(t[0], cenario.a, QUINTA, atribuicao_id=pegou)
    assert r.status_code == 201
    assert r.json()["precisam_de_territorio"] == [
        {"dirigente_id": None, "dia_da_semana": 3}
    ]
    assert t[0] not in cenario.maos()
    vez = _vezes(cenario, t[0])[0]
    assert (vez["pegou"], vez["entregou"]) == (QUARTA, QUINTA)


@pytest.mark.banco
def test_entregar_noutro_dia_so_pergunta_a_troca_sem_a_atribuicao(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], QUARTA)
    cenario.atribuir(cenario.domingo1, t[3], DOMINGO)
    # No domingo o dirigente tem outro território: sem dizer qual atribuição
    # termina, o servidor entende que ele deixou o do domingo para fazer o da quarta.
    assert cenario.feito(t[0], cenario.a, DOMINGO).status_code == 409
    r = cenario.feito(
        t[0], cenario.a, DOMINGO, atribuicao_id=_id_em_maos(cenario, t[0])
    )
    assert r.status_code == 201
    assert cenario.maos() == {t[3]: (7, 1)}


@pytest.mark.banco
def test_a_atribuicao_precisa_estar_em_maos_e_ser_do_territorio(
    cenario: Cenario,
) -> None:
    t = cenario.t
    pegou = cenario.atribuir(cenario.quarta, t[0], QUARTA).json()["id"]
    errado = cenario.feito(t[1], cenario.a, QUARTA, atribuicao_id=pegou)
    assert (errado.status_code, errado.json()["detail"]) == (
        422,
        "atribuicao_invalida",
    )
    inexistente = cenario.feito(t[0], cenario.a, QUARTA, atribuicao_id=pegou + 100000)
    assert inexistente.json()["detail"] == "atribuicao_invalida"
    assert (
        cenario.feito(t[0], cenario.a, QUARTA, atribuicao_id=pegou).status_code == 201
    )
    # Já terminada: não se termina de novo.
    de_novo = cenario.feito(t[0], cenario.a, QUINTA, atribuicao_id=pegou)
    assert de_novo.json()["detail"] == "atribuicao_invalida"
    assert _vezes(cenario, t[1]) == []


@pytest.mark.banco
def test_terminar_antes_de_pegar_nao_liga_e_o_relatorio_diz_nao_registrado(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], QUARTA)
    cenario.feito(t[0], cenario.a, SEMANA_ANTES)
    assert _vezes(cenario, t[0])[0]["pegou"] is None


@pytest.mark.banco
def test_o_pegou_do_formulario_corrige_o_inicio_da_atribuicao_em_maos(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], QUARTA)
    cenario.feito(t[0], cenario.a, QUARTA, pegou=SEMANA_ANTES)
    assert _vezes(cenario, t[0])[0]["pegou"] == SEMANA_ANTES


@pytest.mark.banco
def test_corrigir_muda_quem_fez_e_as_duas_datas(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    cenario.feito(t[0], cenario.a)
    feito = _vezes(cenario, t[0])[0]["id"]
    r = _corrigir(cenario, feito, data=QUINTA, dirigente_id=cenario.b, pegou=QUARTA)
    assert r.status_code == 204, r.text
    [vez] = _vezes(cenario, t[0])
    assert vez == {
        "id": feito,
        "dirigente_id": cenario.b,
        "pegou": QUARTA,
        "entregou": QUINTA,
    }


@pytest.mark.banco
def test_corrigir_sem_pegou_apaga_a_atribuicao_ligada(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    cenario.feito(t[0], cenario.a)
    feito = _vezes(cenario, t[0])[0]["id"]
    assert (
        _corrigir(
            cenario, feito, data=QUARTA, dirigente_id=cenario.a, pegou=None
        ).status_code
        == 204
    )
    assert _vezes(cenario, t[0])[0]["pegou"] is None
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "SELECT count(*) FROM atribuicao"
            " WHERE territorio_id = %s AND fim IS NOT NULL",
            (t[0],),
        )
        assert cursor.fetchone() == (0,)


@pytest.mark.banco
def test_corrigir_um_feito_sem_atribuicao_pode_dar_o_dia_em_que_pegou(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.feito(t[2], cenario.a)
    feito = _vezes(cenario, t[2])[0]["id"]
    assert _vezes(cenario, t[2])[0]["pegou"] is None
    assert (
        _corrigir(
            cenario, feito, data=QUARTA, dirigente_id=cenario.a, pegou=SEMANA_ANTES
        ).status_code
        == 204
    )
    assert _vezes(cenario, t[2])[0]["pegou"] == SEMANA_ANTES


@pytest.mark.banco
def test_corrigir_recusa_o_que_nao_faz_sentido(cenario: Cenario) -> None:
    t = cenario.t
    cenario.feito(t[0], cenario.a, QUARTA)
    cenario.feito(t[0], cenario.a, SEMANA_ANTES)
    primeiro, segundo = (v["id"] for v in _vezes(cenario, t[0]))
    # Pegou depois de entregar.
    r = _corrigir(
        cenario, primeiro, data=SEMANA_ANTES, dirigente_id=cenario.a, pegou=QUARTA
    )
    assert (r.status_code, r.json()["detail"]) == (422, "pegou_depois_de_entregar")
    # Já há outro feito do mesmo território nessa data.
    r = _corrigir(cenario, primeiro, data=QUARTA, dirigente_id=cenario.a, pegou=None)
    assert (r.status_code, r.json()["detail"]) == (409, "ja_feito")
    # Quem não é dirigente.
    r = _corrigir(
        cenario, segundo, data=SEMANA_ANTES, dirigente_id=999999999, pegou=None
    )
    assert r.status_code == 422
    # Feito que não existe.
    r = _corrigir(cenario, 999999999, data=QUARTA, dirigente_id=cenario.a, pegou=None)
    assert (r.status_code, r.json()["detail"]) == (404, "feito_inexistente")


@pytest.mark.banco
def test_apagar_tira_o_feito_e_o_territorio_volta_na_fila(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    cenario.feito(t[0], cenario.a)
    assert cenario.fila() == [*t[1:], t[0]]
    feito = _vezes(cenario, t[0])[0]["id"]
    assert _apagar(cenario, feito).status_code == 204
    assert _vezes(cenario, t[0]) == []
    assert cenario.fila() == t
    with cenario.conn.cursor() as cursor:  # a atribuição que ele fechou sumiu junto
        cursor.execute(
            "SELECT count(*) FROM atribuicao"
            " WHERE territorio_id = %s AND fim IS NOT NULL",
            (t[0],),
        )
        assert cursor.fetchone() == (0,)
    assert _apagar(cenario, feito).status_code == 404


@pytest.mark.banco
def test_apagar_nao_toca_no_que_esta_em_maos(cenario: Cenario) -> None:
    t = cenario.t
    cenario.feito(t[0], cenario.a, SEMANA_ANTES)
    cenario.atribuir(cenario.quarta, t[1], QUARTA)
    feito = _vezes(cenario, t[0])[0]["id"]
    _apagar(cenario, feito)
    assert t[1] in cenario.maos()


@pytest.mark.banco
def test_o_que_a_rodada_guardou_nao_se_corrige_nem_se_apaga(
    cenario: Cenario,
) -> None:
    t = cenario.t
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO rodada (inicio, estado) VALUES ('2097-01-01', 'encerrada')"
            " RETURNING id"
        )
        rodada = cursor.fetchone()
        assert rodada is not None
        cursor.execute(
            "INSERT INTO territorio_feito (rodada_id, territorio_id, data,"
            " dirigente_id) VALUES (%s, %s, '2097-02-01', %s) RETURNING id",
            (rodada[0], t[0], cenario.a),
        )
        antigo = cursor.fetchone()
        assert antigo is not None
    assert _apagar(cenario, antigo[0]).status_code == 404
    r = _corrigir(cenario, antigo[0], data=QUARTA, dirigente_id=cenario.a, pegou=None)
    assert r.status_code == 404


@pytest.mark.banco
def test_so_quem_altera_o_campo_corrige_ou_apaga(
    cliente: TestClient, consulta: None
) -> None:
    corpo = {"data": QUARTA, "dirigente_id": 1, "pegou": None}
    assert (
        cliente.put(
            "/api/campo/feitos/1", json=corpo, headers=csrf(cliente)
        ).status_code
        == 403
    )
    assert (
        cliente.delete("/api/campo/feitos/1", headers=csrf(cliente)).status_code == 403
    )


# ---------------------------------------------------------------------
# Mais de um território por lugar, e "sem saída nesta semana"
# ---------------------------------------------------------------------


def _abertas(cenario: Cenario) -> dict[int, int]:
    """território -> id da atribuição aberta."""
    return {a["territorio_id"]: a["id"] for a in cenario.estado()["atribuicoes"]}


def _vagas(cenario: Cenario, saidas: list[int]) -> list[tuple[int, int | None]]:
    r = cenario.cliente.get("/api/campo/propostas", params={"saidas": saidas})
    assert r.status_code == 200, r.text
    return [(p["saida_id"], p["territorio_id"]) for p in r.json()["propostas"]]


@pytest.mark.banco
def test_acrescentar_abre_um_segundo_no_mesmo_lugar(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    r = cenario.atribuir(cenario.quarta, t[1], acrescentar=True)
    assert r.status_code == 201, r.text
    assert cenario.maos() == {t[0]: (3, 1), t[1]: (3, 1)}


@pytest.mark.banco
def test_no_lugar_de_troca_so_aquele_e_deixa_o_outro(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    cenario.atribuir(cenario.quarta, t[1], acrescentar=True)
    r = cenario.atribuir(cenario.quarta, t[2], no_lugar_de=_abertas(cenario)[t[1]])
    assert r.status_code == 201, r.text
    assert cenario.maos() == {t[0]: (3, 1), t[2]: (3, 1)}


@pytest.mark.banco
def test_no_lugar_de_recusa_o_que_nao_e_deste_lugar_aberto(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    cenario.atribuir(cenario.domingo1, t[3], DOMINGO)
    abertas = _abertas(cenario)
    # De outro lugar.
    r = cenario.atribuir(cenario.quarta, t[1], no_lugar_de=abertas[t[3]])
    assert (r.status_code, r.json()["detail"]) == (422, "atribuicao_invalida")
    # Que não existe.
    r = cenario.atribuir(cenario.quarta, t[1], no_lugar_de=999999999)
    assert (r.status_code, r.json()["detail"]) == (422, "atribuicao_invalida")
    # Já terminada.
    cenario.feito(t[0], cenario.a)
    r = cenario.atribuir(cenario.quarta, t[1], no_lugar_de=abertas[t[0]])
    assert (r.status_code, r.json()["detail"]) == (422, "atribuicao_invalida")
    assert cenario.maos() == {t[3]: (7, 1)}


@pytest.mark.banco
def test_no_lugar_de_e_acrescentar_juntos_sao_recusados(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    r = cenario.atribuir(
        cenario.quarta, t[1], no_lugar_de=_abertas(cenario)[t[0]], acrescentar=True
    )
    assert r.status_code == 422
    assert cenario.maos() == {t[0]: (3, 1)}


@pytest.mark.banco
def test_terminar_um_dos_dois_fecha_so_ele_e_o_relatorio_liga_cada_um(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0], SEMANA_ANTES)
    cenario.atribuir(cenario.quarta, t[1], SEMANA_ANTES, acrescentar=True)
    assert cenario.feito(t[1], cenario.a).status_code == 201
    assert cenario.maos() == {t[0]: (3, 1)}
    assert _vezes(cenario, t[1])[0]["pegou"] == SEMANA_ANTES
    assert cenario.feito(t[0], cenario.b).status_code == 201
    assert cenario.maos() == {}
    assert _vezes(cenario, t[0])[0]["pegou"] == SEMANA_ANTES


@pytest.mark.banco
def test_fazer_um_terceiro_com_dois_em_maos_nao_pergunta_troca(
    cenario: Cenario,
) -> None:
    """Com dois no mesmo lugar, só o território diz qual era o do dirigente.

    O t[2] está em mãos no domingo; o dirigente o fez numa quarta em que a saída
    tinha dois (t[0] e t[1]). Adivinhar o primeiro como "o que ele deixou" levantaria
    uma troca que não existe.
    """
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    cenario.atribuir(cenario.quarta, t[1], acrescentar=True)
    cenario.atribuir(cenario.casa_b, t[2], DOMINGO)
    r = cenario.feito(t[2], cenario.a, QUARTA, saida_id=cenario.quarta)
    assert r.status_code == 201, r.text
    assert cenario.maos() == {t[0]: (3, 1), t[1]: (3, 1)}


@pytest.mark.banco
def test_a_mesma_saida_repetida_pede_mais_de_um_territorio_sem_repetir(
    cenario: Cenario,
) -> None:
    t = cenario.t
    vagas = _vagas(cenario, [cenario.quarta, cenario.quarta])
    assert vagas == [(cenario.quarta, t[0]), (cenario.quarta, t[1])]


@pytest.mark.banco
def test_lugar_com_territorio_em_maos_ainda_recebe_proposta_para_mais_um(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    assert _vagas(cenario, [cenario.quarta]) == [(cenario.quarta, t[1])]


@pytest.mark.banco
def test_nas_casas_so_as_vagas_da_primeira_do_pedido_entram(
    cenario: Cenario,
) -> None:
    vagas = _vagas(cenario, [cenario.casa_b, cenario.casa_a, cenario.casa_b])
    assert [s for s, _ in vagas] == [cenario.casa_b, cenario.casa_b]
    assert len({t for _, t in vagas}) == 2


def _sem_saida_de_teste(cenario: Cenario) -> list[dict[str, Any]]:
    """As marcas "sem saída" das datas de teste (2097); as do dono ficam de fora."""
    return [
        m for m in cenario.estado()["sem_saida"] if str(m["data"]).startswith("2097")
    ]


@pytest.mark.banco
def test_marcar_sem_saida_aparece_no_estado_e_se_desmarca(cenario: Cenario) -> None:
    c = cenario.cliente
    assert _sem_saida_de_teste(cenario) == []
    r = c.put(f"/api/campo/sem-saida/{QUARTA}/1", headers=csrf(c))
    assert r.status_code == 204, r.text
    # Repetir não faz nada, e não dá erro.
    assert c.put(f"/api/campo/sem-saida/{QUARTA}/1", headers=csrf(c)).status_code == 204
    assert _sem_saida_de_teste(cenario) == [
        {"data": QUARTA, "posicao": 1, "pela_casa": None}
    ]
    assert (
        c.delete(f"/api/campo/sem-saida/{QUARTA}/1", headers=csrf(c)).status_code == 204
    )
    assert _sem_saida_de_teste(cenario) == []


@pytest.mark.banco
def test_marcar_sem_saida_num_lugar_sem_saida_e_recusado(cenario: Cenario) -> None:
    c = cenario.cliente
    # Não há saída na posição 9, em dia nenhum.
    r = c.put(f"/api/campo/sem-saida/{QUARTA}/9", headers=csrf(c))
    assert (r.status_code, r.json()["detail"]) == (422, "saida_invalida")
    assert _sem_saida_de_teste(cenario) == []


@pytest.mark.banco
def test_sem_saida_nao_tira_o_que_esta_em_maos(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[0])
    cenario.cliente.put(
        f"/api/campo/sem-saida/{QUARTA}/1", headers=csrf(cenario.cliente)
    )
    assert cenario.maos() == {t[0]: (3, 1)}


@pytest.mark.banco
def test_quem_so_consulta_nao_marca_sem_saida(
    cliente: TestClient, consulta: None
) -> None:
    caminho = f"/api/campo/sem-saida/{QUARTA}/1"
    assert cliente.put(caminho, headers=csrf(cliente)).status_code == 403
    assert cliente.delete(caminho, headers=csrf(cliente)).status_code == 403


# ---------------------------------------------------------------------
# Fechar a semana: liberar um território e marcar a semana como fechada
# ---------------------------------------------------------------------

SEGUNDA_DA_QUARTA = "2097-03-04"


def _liberar(cenario: Cenario, atribuicao_id: int, data: str = QUINTA) -> Any:
    return cenario.cliente.post(
        f"/api/campo/atribuicoes/{atribuicao_id}/liberar",
        json={"data": data},
        headers=csrf(cenario.cliente),
    )


@pytest.mark.banco
def test_liberar_devolve_o_territorio_a_fila_sem_contar_como_feito(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[3], QUARTA)
    em_maos = cenario.estado()["atribuicoes"]
    assert [a["territorio_id"] for a in em_maos] == [t[3]]
    fila_antes = cenario.fila()

    assert _liberar(cenario, em_maos[0]["id"]).status_code == 204

    assert cenario.maos() == {}
    # Não foi feito: a fila não mudou, e o relatório não tem feito nenhum dele.
    assert cenario.fila() == fila_antes
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "SELECT motivo_do_fim, fim FROM atribuicao WHERE id = %s",
            (em_maos[0]["id"],),
        )
        assert cursor.fetchone() == ("interrompida", datetime.date(2097, 3, 7))
        cursor.execute(
            "SELECT count(*) FROM territorio_feito WHERE territorio_id = %s", (t[3],)
        )
        assert cursor.fetchone() == (0,)


@pytest.mark.banco
def test_liberar_o_que_nao_esta_em_maos_e_recusado(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[3], QUARTA)
    id_ = cenario.estado()["atribuicoes"][0]["id"]
    assert _liberar(cenario, id_).status_code == 204
    # Já devolvido: não está mais em mãos.
    r = _liberar(cenario, id_)
    assert (r.status_code, r.json()["detail"]) == (422, "atribuicao_invalida")
    # Um número que não existe.
    r = _liberar(cenario, 999999999)
    assert (r.status_code, r.json()["detail"]) == (422, "atribuicao_invalida")


@pytest.mark.banco
def test_liberar_nao_mexe_no_que_esta_pausado_pela_visita(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[3], QUARTA)
    id_ = cenario.estado()["atribuicoes"][0]["id"]
    with cenario.conn.cursor() as cursor:
        cursor.execute("UPDATE atribuicao SET pausada = true WHERE id = %s", (id_,))
    r = _liberar(cenario, id_)
    assert (r.status_code, r.json()["detail"]) == (422, "atribuicao_invalida")


def _fechadas_de_teste(cenario: Cenario) -> list[str]:
    todas = cenario.estado()["semanas_fechadas"]
    return [str(d) for d in todas if str(d).startswith("2097")]


@pytest.mark.banco
def test_fechar_a_semana_aparece_no_estado_e_repetir_nao_da_erro(
    cenario: Cenario,
) -> None:
    c = cenario.cliente
    assert _fechadas_de_teste(cenario) == []
    caminho = f"/api/campo/semanas-fechadas/{SEGUNDA_DA_QUARTA}"
    assert c.put(caminho, headers=csrf(c)).status_code == 204
    assert c.put(caminho, headers=csrf(c)).status_code == 204
    assert _fechadas_de_teste(cenario) == [SEGUNDA_DA_QUARTA]


@pytest.mark.banco
def test_fechar_a_semana_so_aceita_a_segunda_feira(cenario: Cenario) -> None:
    c = cenario.cliente
    r = c.put(f"/api/campo/semanas-fechadas/{QUARTA}", headers=csrf(c))
    assert (r.status_code, r.json()["detail"]) == (422, "semana_nao_e_segunda")
    assert _fechadas_de_teste(cenario) == []


def _pausar(cenario: Cenario, atribuicao_id: int) -> Any:
    return cenario.cliente.post(
        f"/api/campo/atribuicoes/{atribuicao_id}/pausar", headers=csrf(cenario.cliente)
    )


@pytest.mark.banco
def test_pausar_tira_o_territorio_da_semana_e_retomar_o_devolve(
    cenario: Cenario,
) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[3], QUARTA)
    antes = cenario.estado()["atribuicoes"][0]

    assert _pausar(cenario, antes["id"]).status_code == 204
    estado = cenario.estado()
    assert estado["atribuicoes"] == []
    assert [a["id"] for a in estado["pausadas"]] == [antes["id"]]
    # Mesmo início: o território só espera.
    assert estado["pausadas"][0]["inicio"] == antes["inicio"]

    r = cenario.cliente.post(
        "/api/campo/pausadas/retomar", headers=csrf(cenario.cliente)
    )
    assert r.status_code == 204
    estado = cenario.estado()
    assert estado["pausadas"] == []
    assert [a["id"] for a in estado["atribuicoes"]] == [antes["id"]]


@pytest.mark.banco
def test_pausar_o_que_nao_esta_em_maos_e_recusado(cenario: Cenario) -> None:
    t = cenario.t
    cenario.atribuir(cenario.quarta, t[3], QUARTA)
    id_ = cenario.estado()["atribuicoes"][0]["id"]
    assert _pausar(cenario, id_).status_code == 204
    # Já pausado, e um que não existe: não estão em mãos.
    for alvo in (id_, 999999999):
        r = _pausar(cenario, alvo)
        assert (r.status_code, r.json()["detail"]) == (422, "atribuicao_invalida")


@pytest.mark.banco
def test_quem_so_consulta_nao_pausa_nem_retoma(
    cliente: TestClient, consulta: None
) -> None:
    assert (
        cliente.post(
            "/api/campo/atribuicoes/1/pausar", headers=csrf(cliente)
        ).status_code
        == 403
    )
    assert (
        cliente.post("/api/campo/pausadas/retomar", headers=csrf(cliente)).status_code
        == 403
    )


# ---------------------------------------------------------------------
# A semana fechada não se altera
# ---------------------------------------------------------------------


def _fechar(cenario: Cenario) -> None:
    c = cenario.cliente
    r = c.put(f"/api/campo/semanas-fechadas/{SEGUNDA_DA_QUARTA}", headers=csrf(c))
    assert r.status_code == 204


def _recusada(r: Any) -> None:
    assert (r.status_code, r.json()["detail"]) == (422, "semana_fechada")


@pytest.mark.banco
def test_na_semana_fechada_nenhuma_escrita_com_data_passa(cenario: Cenario) -> None:
    c = cenario
    cl = c.cliente
    # Antes de fechar, em mãos: o que o fechamento deixaria passar.
    emmaos = c.atribuir(c.quarta, c.t[0], QUARTA)
    assert emmaos.status_code == 201, emmaos.text
    atribuicao = c.estado()["atribuicoes"][0]["id"]
    _fechar(c)

    _recusada(c.atribuir(c.quarta, c.t[1], QUARTA))
    _recusada(c.feito(c.t[0], c.a, QUARTA, atribuicao_id=atribuicao))
    _recusada(
        cl.post(
            f"/api/campo/atribuicoes/{atribuicao}/liberar",
            json={"data": QUARTA},
            headers=csrf(cl),
        )
    )
    _recusada(cl.put(f"/api/campo/sem-saida/{QUARTA}/1", headers=csrf(cl)))
    _recusada(cl.delete(f"/api/campo/sem-saida/{QUARTA}/1", headers=csrf(cl)))
    _recusada(
        cl.put(
            f"/api/campo/escala/{QUARTA}/1",
            json={"dirigente_id": c.a},
            headers=csrf(cl),
        )
    )
    _recusada(cl.delete(f"/api/campo/escala/{QUARTA}/1", headers=csrf(cl)))
    _recusada(
        cl.post("/api/campo/visita/encerrar", json={"data": QUARTA}, headers=csrf(cl))
    )
    # Nada mudou: o território segue em mãos, e nada virou feito.
    assert c.maos() == {c.t[0]: (3, 1)}


@pytest.mark.banco
def test_a_semana_seguinte_a_fechada_continua_livre(cenario: Cenario) -> None:
    c = cenario
    _fechar(c)
    # A quarta da semana de depois (2097-03-13) não foi fechada.
    assert c.atribuir(c.quarta, c.t[0], "2097-03-13").status_code == 201


@pytest.mark.banco
def test_o_relatorio_ainda_corrige_e_apaga_na_semana_fechada(cenario: Cenario) -> None:
    c = cenario
    r = c.feito(c.t[0], c.a, QUARTA)
    assert r.status_code == 201, r.text
    _fechar(c)

    feito = _vezes(c, c.t[0])[0]["id"]
    assert _corrigir(c, feito, dirigente_id=c.b, data=QUARTA).status_code == 204
    assert _vezes(c, c.t[0])[0]["dirigente_id"] == c.b
    assert _apagar(c, feito).status_code == 204
    assert _vezes(c, c.t[0]) == []


# ---------------------------------------------------------------------
# O Relatório corrige o que está em mãos ou pausado (ADR 0024)
# ---------------------------------------------------------------------


def _terminar(cenario: Cenario, atribuicao_id: int, **corpo: Any) -> Any:
    return cenario.cliente.post(
        f"/api/campo/atribuicoes/{atribuicao_id}/terminar",
        json=corpo,
        headers=csrf(cenario.cliente),
    )


def _devolver(cenario: Cenario, atribuicao_id: int, data: str = QUINTA) -> Any:
    return cenario.cliente.post(
        f"/api/campo/atribuicoes/{atribuicao_id}/devolver",
        json={"data": data},
        headers=csrf(cenario.cliente),
    )


def _linha(cenario: Cenario, atribuicao_id: int) -> tuple[Any, ...]:
    with cenario.conn.cursor() as cursor:
        cursor.execute(
            "SELECT fim, motivo_do_fim, pausada FROM atribuicao WHERE id = %s",
            (atribuicao_id,),
        )
        linha = cursor.fetchone()
    assert linha is not None
    return tuple(linha)


def _pausada_na_semana_fechada(cenario: Cenario, territorio: int) -> int:
    """Em mãos desde a QUARTA, pausada para a visita, e a semana fechada."""
    assert cenario.atribuir(cenario.quarta, territorio, QUARTA).status_code == 201
    id_ = _id_em_maos(cenario, territorio)
    assert _pausar(cenario, id_).status_code == 204
    _fechar(cenario)
    return id_


@pytest.mark.banco
def test_o_relatorio_traz_as_abertas_com_a_marca_de_pausada(cenario: Cenario) -> None:
    c = cenario
    c.atribuir(c.quarta, c.t[0], QUARTA)
    c.atribuir(c.quarta, c.t[1], QUARTA, acrescentar=True)
    pausada = _id_em_maos(c, c.t[1])
    assert _pausar(c, pausada).status_code == 204
    r = _relatorio(c)
    [em_maos] = r[c.t[0]]["abertas"]
    [espera] = r[c.t[1]]["abertas"]
    assert (em_maos["id"], em_maos["pausada"]) == (_id_em_maos(c, c.t[0]), False)
    assert (espera["id"], espera["pausada"], espera["inicio"]) == (
        pausada,
        True,
        QUARTA,
    )
    assert r[c.t[2]]["abertas"] == []


@pytest.mark.banco
def test_terminar_pelo_relatorio_o_pausado_na_semana_fechada(cenario: Cenario) -> None:
    c = cenario
    id_ = _pausada_na_semana_fechada(c, c.t[0])

    assert _terminar(c, id_, data=QUINTA, dirigente_id=c.b).status_code == 204

    # Fechou como terminado e saiu da pausa, para a escala daquela semana o ver.
    assert _linha(c, id_) == (datetime.date(2097, 3, 7), "terminou", False)
    [vez] = _vezes(c, c.t[0])
    assert vez | {"id": 0} == {
        "id": 0,
        "dirigente_id": c.b,
        "pegou": QUARTA,
        "entregou": QUINTA,
    }
    assert c.estado()["pausadas"] == []
    # Foi para o fim da fila.
    assert c.fila()[-1] == c.t[0]


@pytest.mark.banco
def test_terminar_pelo_relatorio_o_que_esta_em_maos(cenario: Cenario) -> None:
    c = cenario
    c.atribuir(c.quarta, c.t[0], QUARTA)
    id_ = _id_em_maos(c, c.t[0])
    assert _terminar(c, id_, data=QUARTA, dirigente_id=c.a).status_code == 204
    assert c.maos() == {}
    assert _linha(c, id_) == (datetime.date(2097, 3, 6), "terminou", False)


@pytest.mark.banco
def test_terminar_pelo_relatorio_recusa_o_que_nao_faz_sentido(
    cenario: Cenario,
) -> None:
    c = cenario
    id_ = _pausada_na_semana_fechada(c, c.t[0])

    def detalhe(r: Any) -> tuple[int, str]:
        return r.status_code, r.json()["detail"]

    # Antes do dia em que pegou.
    assert detalhe(_terminar(c, id_, data=SEMANA_ANTES, dirigente_id=c.a)) == (
        422,
        "pegou_depois_de_entregar",
    )
    # Quem não é dirigente.
    assert detalhe(_terminar(c, id_, data=QUINTA, dirigente_id=999999999)) == (
        422,
        "nao_e_dirigente",
    )
    # Já registrado nesse dia.
    with c.conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO territorio_feito (territorio_id, data, dirigente_id)"
            " VALUES (%s, %s, %s)",
            (c.t[0], QUINTA, c.a),
        )
    assert detalhe(_terminar(c, id_, data=QUINTA, dirigente_id=c.a)) == (
        409,
        "ja_feito",
    )
    # Nada mudou na atribuição.
    assert _linha(c, id_) == (None, None, True)
    # Já fechada, ou que não existe.
    assert _terminar(c, id_, data=DOMINGO, dirigente_id=c.a).status_code == 204
    for alvo in (id_, 999999999):
        assert detalhe(_terminar(c, alvo, data=DOMINGO, dirigente_id=c.a)) == (
            422,
            "atribuicao_invalida",
        )


@pytest.mark.banco
def test_devolver_pelo_relatorio_o_pausado_nao_mexe_na_fila(cenario: Cenario) -> None:
    c = cenario
    fila_antes = c.fila()
    id_ = _pausada_na_semana_fechada(c, c.t[3])

    assert _devolver(c, id_).status_code == 204

    assert _linha(c, id_) == (datetime.date(2097, 3, 7), "interrompida", False)
    assert c.fila() == fila_antes
    assert _vezes(c, c.t[3]) == []
    assert c.estado()["pausadas"] == []
    # Já devolvido, e antes de pegar.
    r = _devolver(c, id_)
    assert (r.status_code, r.json()["detail"]) == (422, "atribuicao_invalida")
    c.atribuir(c.quarta, c.t[3], "2097-03-13")
    r = _devolver(c, _id_em_maos(c, c.t[3]), QUARTA)
    assert (r.status_code, r.json()["detail"]) == (422, "pegou_depois_de_entregar")


@pytest.mark.banco
def test_quem_so_consulta_nao_termina_nem_devolve(
    cliente: TestClient, consulta: None
) -> None:
    for acao, corpo in (
        ("terminar", {"data": QUARTA, "dirigente_id": 1}),
        ("devolver", {"data": QUARTA}),
    ):
        r = cliente.post(
            f"/api/campo/atribuicoes/1/{acao}", json=corpo, headers=csrf(cliente)
        )
        assert r.status_code == 403
