"""As quadras do território e a enquete do dirigente (ADR 0020).

Em três camadas, como o Meu campo: a regra em funções puras (`avancar`,
`para_a_enquete`, o texto), as rotas sobre o cenário isolado do `conftest` (o
campo vive numa transação que nunca confirma) e o envio, com o dublê do push.
"""

import datetime
from collections.abc import Collection
from typing import Any

import pytest
from conftest import QUARTA, QUARTA_D, Cenario, csrf
from fastapi.testclient import TestClient

from app import avisos, campo, meu_campo
from app.banco import conexao
from app.meu_campo import Dados, EmMaos, MinhaSaida, Territorio
from app.relatos import Relato

D = datetime.date
A = 1
T21 = Territorio(21, 21, None, False, atribuicao_id=7, quadras=3)


# ---------------------------------------------------------------------
# A regra, sem banco
# ---------------------------------------------------------------------


def test_a_quadra_so_avanca_e_nunca_volta() -> None:
    # Nada marcado agora: o que já estava feito continua feito.
    assert campo.avancar([0], [], [], []) == ([0], [])
    # Em parte vira feita, e sai da lista de "em parte".
    assert campo.avancar([], [1], [1], []) == ([1], [])
    # Uma feita não volta a ser "em parte".
    assert campo.avancar([0], [], [], [0]) == ([0], [])
    # O que é novo entra, e o que já era parcial continua parcial.
    assert campo.avancar([0], [1], [2], []) == ([0, 2], [1])


@pytest.mark.parametrize(
    ("feitas", "em_parte", "valido"),
    [
        ([0, 1], [2], True),
        ([], [], True),
        ([3], [], False),  # o território só tem A, B e C
        ([-1], [], False),
        ([0], [0], False),  # a mesma quadra feita e em parte
        ([1, 1], [], False),
    ],
)
def test_as_quadras_cabem_no_territorio(
    feitas: list[int], em_parte: list[int], valido: bool
) -> None:
    if valido:
        campo.conferir_quadras(3, feitas, em_parte)
    else:
        with pytest.raises(campo.QuadraInvalida):
            campo.conferir_quadras(3, feitas, em_parte)


def _dados(**mudar: Any) -> Dados:
    """A quarta com o dirigente A e o T21 em mãos; a enquete às 12h."""
    base: dict[str, Any] = {
        "fixos": {3: [A]},
        "variantes": {(3, 1): {30: "Quarta"}},
        "escala": {},
        "sem_saida": frozenset(),
        "atribuicoes": [EmMaos(7, T21, 3, 1, 30, D(2097, 3, 6), None)],
        "semanas_de_visita": frozenset(),
        "superintendente_id": None,
        "horas": {3: 12},
    }
    return Dados(**(base | mudar))


def _relato(resposta: str = "terminou") -> Relato:
    return Relato(7, QUARTA_D, resposta, (), (), None)  # type: ignore[arg-type]


def test_a_enquete_sai_na_hora_do_dia_para_quem_dirige() -> None:
    por_pessoa = meu_campo.para_a_enquete(QUARTA_D, 12, _dados())
    assert list(por_pessoa) == [A]
    assert [t.numero for t in por_pessoa[A][0].territorios] == [21]
    # Em outra hora, não: a hora é do cadastro do dia.
    assert meu_campo.para_a_enquete(QUARTA_D, 11, _dados()) == {}
    assert meu_campo.para_a_enquete(QUARTA_D, 20, _dados(horas={3: 20})) != {}


def test_a_enquete_nao_vai_onde_nao_ha_o_que_perguntar() -> None:
    # Já respondida nesta data.
    respondida = _dados(relatos={(7, QUARTA_D): _relato()})
    assert meu_campo.para_a_enquete(QUARTA_D, 12, respondida) == {}
    # A resposta de outro dia não vale para este.
    outro_dia = _dados(relatos={(7, D(2097, 2, 27)): _relato()})
    assert meu_campo.para_a_enquete(QUARTA_D, 12, outro_dia) != {}
    # "Sem saída nesta semana", saída sem território e dia desligado.
    assert (
        meu_campo.para_a_enquete(
            QUARTA_D, 12, _dados(sem_saida=frozenset({(QUARTA_D, 1)}))
        )
        == {}
    )
    assert meu_campo.para_a_enquete(QUARTA_D, 12, _dados(atribuicoes=[])) == {}
    assert meu_campo.para_a_enquete(QUARTA_D, 12, _dados(horas={})) == {}


def test_o_texto_da_enquete_so_cita_o_que_falta_responder() -> None:
    t23 = Territorio(23, 23, None, False, atribuicao_id=8)
    saida = MinhaSaida(QUARTA_D, 1, False, None, [T21, t23], {7: _relato()})
    titulo, corpo = avisos.texto_da_enquete([saida])
    assert titulo == "Como foi o campo de hoje? (quarta, 06/03)"
    assert corpo == "Território 23: terminou ou vai continuar? Responda no Mii."
    juntas = MinhaSaida(QUARTA_D, 1, False, None, [T21, t23], {})
    assert "Territórios 21 e 23" in avisos.texto_da_enquete([juntas])[1]


# ---------------------------------------------------------------------
# As rotas, sobre o cenário isolado
# ---------------------------------------------------------------------


def _atribuir(c: Cenario, territorio_indice: int = 0, quadras: int = 3) -> int:
    """Põe o território em mãos na quarta, com `quadras` quadras."""
    numero = 9101 + territorio_indice
    r = c.cliente.put(
        f"/api/territorios/{c.t[territorio_indice]}",
        json={"numero": numero, "quadras": quadras},
        headers=csrf(c.cliente),
    )
    assert r.status_code == 200, r.text
    r = c.atribuir(c.quarta, c.t[territorio_indice])
    assert r.status_code in (200, 201), r.text
    return int(r.json()["id"])


def _responder(
    c: Cenario,
    atribuicao: int,
    resposta: str = "continua",
    feitas: Collection[int] = (),
    em_parte: Collection[int] = (),
    data: str = QUARTA,
) -> Any:
    return c.cliente.post(
        "/api/meu-campo/relatos",
        json={
            "atribuicao_id": atribuicao,
            "data": data,
            "resposta": resposta,
            "quadras_feitas": list(feitas),
            "quadras_em_parte": list(em_parte),
        },
        headers=csrf(c.cliente),
    )


def _dele(c: Cenario) -> dict[str, Any]:
    """O primeiro território da primeira saída do Meu campo."""
    saidas = c.cliente.get("/api/meu-campo").json()["saidas"]
    return dict(saidas[0]["territorios"][0])


@pytest.mark.banco
def test_o_territorio_tem_quadras_de_1_a_26(
    cliente: TestClient, administrador: None
) -> None:
    corpo = {"numero": 9190}
    r = cliente.post("/api/territorios", json=corpo, headers=csrf(cliente))
    assert r.status_code == 201 and r.json()["quadras"] == 1
    id_ = r.json()["id"]
    for quadras, esperado in ((26, 200), (0, 422), (27, 422)):
        r = cliente.put(
            f"/api/territorios/{id_}",
            json={"numero": 9190, "quadras": quadras},
            headers=csrf(cliente),
        )
        assert r.status_code == esperado, (quadras, r.text)
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("DELETE FROM territorio WHERE id = %s", (id_,))


@pytest.mark.banco
def test_continuar_com_quadras_avanca_o_estado_e_chega_ao_campo(
    ligada: Cenario,
) -> None:
    c = ligada
    atribuicao = _atribuir(c)
    r = _responder(c, atribuicao, feitas=[0], em_parte=[1])
    assert r.status_code == 204, r.text

    t = _dele(c)
    assert (t["quadras"], t["quadras_feitas"], t["quadras_em_parte"]) == (3, [0], [1])
    assert t["relato"]["resposta"] == "continua"
    assert t["relato"]["pessoa_nome"] == "Irmão Campo Alfa"

    # E quem fecha a semana vê o relato e as quadras no estado do campo.
    estado = c.estado()
    [aberta] = [a for a in estado["atribuicoes"] if a["id"] == atribuicao]
    assert aberta["quadras_feitas"] == [0] and aberta["quadras_em_parte"] == [1]
    [relato] = [x for x in estado["relatos"] if x["atribuicao_id"] == atribuicao]
    assert relato["data"] == QUARTA and relato["quadras_feitas"] == [0]


@pytest.mark.banco
def test_continuar_com_todas_as_quadras_feitas_vira_terminou(
    ligada: Cenario, monkeypatch: pytest.MonkeyPatch
) -> None:
    c = ligada
    atribuicao = _atribuir(c)
    # A e B em parte numa quarta; na seguinte, ele diz que continua e fecha as três.
    assert _responder(c, atribuicao, feitas=[0], em_parte=[1]).status_code == 204
    monkeypatch.setattr(meu_campo, "hoje", lambda: D(2097, 3, 13))
    r = _responder(c, atribuicao, feitas=[1, 2], data="2097-03-13")
    assert r.status_code == 204, r.text

    estado = c.estado()
    [aberta] = [a for a in estado["atribuicoes"] if a["id"] == atribuicao]
    # As quadras avançam, e o relato do dia é "terminou", sem quadras.
    assert aberta["quadras_feitas"] == [0, 1, 2] and aberta["quadras_em_parte"] == []
    [relato] = [
        x
        for x in estado["relatos"]
        if x["atribuicao_id"] == atribuicao and x["data"] == "2097-03-13"
    ]
    assert relato["resposta"] == "terminou"
    assert relato["quadras_feitas"] == [] and relato["quadras_em_parte"] == []


@pytest.mark.banco
def test_continuar_com_quadra_faltando_continua(ligada: Cenario) -> None:
    c = ligada
    atribuicao = _atribuir(c)
    assert _responder(c, atribuicao, feitas=[0, 1], em_parte=[2]).status_code == 204
    assert _dele(c)["relato"]["resposta"] == "continua"


@pytest.mark.banco
def test_a_resposta_so_se_da_uma_vez(ligada: Cenario) -> None:
    c = ligada
    atribuicao = _atribuir(c)
    assert _responder(c, atribuicao, feitas=[0]).status_code == 204
    segunda = _responder(c, atribuicao, "terminou")
    assert segunda.status_code == 409
    assert segunda.json()["detail"] == "ja_respondido"
    # E a recusa não mexeu em nada: a primeira resposta é a que vale.
    t = _dele(c)
    assert t["relato"]["resposta"] == "continua" and t["quadras_feitas"] == [0]


@pytest.mark.banco
def test_a_resposta_seguinte_nao_desfaz_o_que_ja_estava_feito(
    ligada: Cenario, monkeypatch: pytest.MonkeyPatch
) -> None:
    c = ligada
    atribuicao = _atribuir(c)
    assert _responder(c, atribuicao, feitas=[0], em_parte=[1]).status_code == 204
    # Na quarta seguinte o mesmo território continua em mãos.
    monkeypatch.setattr(meu_campo, "hoje", lambda: D(2097, 3, 13))
    r = _responder(c, atribuicao, feitas=[1], data="2097-03-13")
    assert r.status_code == 204, r.text
    [aberta] = [a for a in c.estado()["atribuicoes"] if a["id"] == atribuicao]
    # A A continua feita (ele nem a marcou de novo) e a B passou a feita.
    assert aberta["quadras_feitas"] == [0, 1] and aberta["quadras_em_parte"] == []


@pytest.mark.banco
@pytest.mark.parametrize(
    ("resposta", "feitas", "em_parte"),
    [
        ("continua", [3], []),  # o território só tem A, B e C
        ("continua", [0], [0]),  # a mesma quadra feita e em parte
        ("sem_campo", [0], []),  # sem campo não há o que marcar
        ("terminou", [], [1]),
    ],
)
def test_quadra_que_nao_cabe_e_recusada_sem_gravar(
    ligada: Cenario, resposta: str, feitas: list[int], em_parte: list[int]
) -> None:
    c = ligada
    atribuicao = _atribuir(c)
    r = _responder(c, atribuicao, resposta, feitas, em_parte)
    assert r.status_code == 422 and r.json()["detail"] == "quadra_invalida"
    # Nada gravado: ele ainda pode responder direito.
    assert _dele(c)["relato"] is None
    assert _responder(c, atribuicao, "sem_campo").status_code == 204


@pytest.mark.banco
def test_terminou_marca_todas_as_quadras_feitas_e_continua_em_maos(
    ligada: Cenario,
) -> None:
    c = ligada
    atribuicao = _atribuir(c)
    # Uma em parte antes: terminar a fecha também.
    with c.conn.cursor() as cursor:
        cursor.execute(
            "UPDATE atribuicao SET quadras_em_parte = '{1}' WHERE id = %s",
            (atribuicao,),
        )
    assert _responder(c, atribuicao, "terminou").status_code == 204
    t = _dele(c)
    assert t["relato"]["resposta"] == "terminou"
    assert t["quadras_feitas"] == [0, 1, 2] and t["quadras_em_parte"] == []
    # Quem fecha a semana é que decide: o território continua em mãos.
    assert atribuicao in [a["id"] for a in c.estado()["atribuicoes"]]


@pytest.mark.banco
def test_sem_campo_fica_registrado_sem_mexer_nas_quadras(ligada: Cenario) -> None:
    c = ligada
    atribuicao = _atribuir(c)
    assert _responder(c, atribuicao, "sem_campo").status_code == 204
    t = _dele(c)
    assert t["relato"]["resposta"] == "sem_campo"
    assert t["quadras_feitas"] == [] and t["quadras_em_parte"] == []


@pytest.mark.banco
def test_so_responde_quem_dirige_a_saida_e_so_do_que_ja_aconteceu(
    ligada: Cenario,
) -> None:
    c = ligada
    do_domingo = c.atribuir(c.domingo1, c.t[3])
    assert do_domingo.status_code in (200, 201)
    # O domingo 1 não é do irmão A.
    r = _responder(c, int(do_domingo.json()["id"]), "terminou", data="2097-03-10")
    assert r.status_code == 404
    atribuicao = _atribuir(c)
    # Quarta que vem: ainda não aconteceu.
    assert _responder(c, atribuicao, data="2097-03-13").status_code == 404
    # Atribuição que não existe responde igual.
    assert _responder(c, 2**62).status_code == 404


@pytest.mark.banco
def test_a_resposta_exige_csrf_e_a_marca_de_dirigente(ligada: Cenario) -> None:
    c = ligada
    atribuicao = _atribuir(c)
    sem = c.cliente.post(
        "/api/meu-campo/relatos",
        json={"atribuicao_id": atribuicao, "data": QUARTA, "resposta": "terminou"},
    )
    assert sem.status_code == 403
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("UPDATE pessoa SET dirigente = false WHERE id = %s", (c.a,))
    try:
        assert _responder(c, atribuicao, "terminou").status_code == 404
    finally:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute("UPDATE pessoa SET dirigente = true WHERE id = %s", (c.a,))


@pytest.mark.banco
def test_quem_altera_o_campo_corrige_as_quadras_e_pode_desfazer(
    ligada: Cenario,
) -> None:
    c = ligada
    atribuicao = _atribuir(c)
    assert _responder(c, atribuicao, feitas=[0, 1]).status_code == 204

    def corrigir(corpo: dict[str, Any]) -> Any:
        return c.cliente.put(
            f"/api/campo/atribuicoes/{atribuicao}/nota",
            json=corpo,
            headers=csrf(c.cliente),
        )

    # O dirigente se enganou: a B era só em parte. O administrador desfaz.
    r = corrigir({"nota": "", "quadras_feitas": [0], "quadras_em_parte": [1]})
    assert r.status_code == 204, r.text
    [a] = [x for x in c.estado()["atribuicoes"] if x["id"] == atribuicao]
    assert (a["quadras_feitas"], a["quadras_em_parte"]) == ([0], [1])
    # Sem as listas, o texto muda e as quadras ficam como estão.
    assert corrigir({"nota": "Parou na rua 3"}).status_code == 204
    [a] = [x for x in c.estado()["atribuicoes"] if x["id"] == atribuicao]
    assert a["nota"] == "Parou na rua 3" and a["quadras_feitas"] == [0]
    # Quadra que o território não tem, ou repetida, é recusada.
    for corpo in (
        {"nota": "", "quadras_feitas": [5], "quadras_em_parte": []},
        {"nota": "", "quadras_feitas": [0], "quadras_em_parte": [0]},
    ):
        r = corrigir(corpo)
        assert r.status_code == 422 and r.json()["detail"] == "quadra_invalida"


def _observar(c: Cenario, atribuicao: int, nota: str) -> Any:
    return c.cliente.put(
        f"/api/meu-campo/atribuicoes/{atribuicao}/nota",
        json={"nota": nota},
        headers=csrf(c.cliente),
    )


@pytest.mark.banco
def test_a_observacao_e_uma_so_para_o_dirigente_e_quem_altera_o_campo(
    ligada: Cenario,
) -> None:
    c = ligada
    atribuicao = _atribuir(c)
    assert _responder(c, atribuicao, feitas=[0]).status_code == 204
    # O dirigente escreve: quem altera o campo lê, com o nome dele.
    assert _observar(c, atribuicao, "  Fizemos um L na B  ").status_code == 204
    [a] = [x for x in c.estado()["atribuicoes"] if x["id"] == atribuicao]
    assert a["nota"] == "Fizemos um L na B" and a["nota_por_nome"]
    # Só o texto: as quadras da enquete ficam como estavam.
    assert (a["quadras_feitas"], a["quadras_em_parte"]) == ([0], [])
    # Quem altera o campo escreve por cima: o dirigente lê o mesmo texto.
    r = c.cliente.put(
        f"/api/campo/atribuicoes/{atribuicao}/nota",
        json={"nota": "Falta o L da C"},
        headers=csrf(c.cliente),
    )
    assert r.status_code == 204
    assert _dele(c)["nota"] == "Falta o L da C"
    # Vazia apaga, como na nota de quem altera o campo.
    assert _observar(c, atribuicao, "").status_code == 204
    assert _dele(c)["nota"] is None


@pytest.mark.banco
def test_a_observacao_so_nas_saidas_dele_com_csrf_e_a_marca(ligada: Cenario) -> None:
    c = ligada
    # O domingo 1 não é do irmão A: responde como o que não existe.
    do_domingo = c.atribuir(c.domingo1, c.t[3])
    assert do_domingo.status_code in (200, 201)
    assert _observar(c, int(do_domingo.json()["id"]), "x").status_code == 404
    assert _observar(c, 2**62, "x").status_code == 404
    atribuicao = _atribuir(c)
    sem = c.cliente.put(
        f"/api/meu-campo/atribuicoes/{atribuicao}/nota", json={"nota": "x"}
    )
    assert sem.status_code == 403
    assert _observar(c, atribuicao, "\x00").status_code == 422
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("UPDATE pessoa SET dirigente = false WHERE id = %s", (c.a,))
    try:
        assert _observar(c, atribuicao, "x").status_code == 404
    finally:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute("UPDATE pessoa SET dirigente = true WHERE id = %s", (c.a,))
    [a] = [x for x in c.estado()["atribuicoes"] if x["id"] == atribuicao]
    assert a["nota"] is None


@pytest.mark.banco
def test_a_hora_da_enquete_e_do_cadastro_do_dia(ligada: Cenario) -> None:
    c = ligada
    dia = c.cliente.get("/api/dias-do-campo").json()[2]  # a quarta
    assert dia["hora_da_enquete"] == 12  # o padrão
    r = c.cliente.put(
        "/api/dias-do-campo/3",
        json={"ativo": True, "dirigentes": [c.a], "hora_da_enquete": 20},
        headers=csrf(c.cliente),
    )
    assert r.status_code == 200 and r.json()["hora_da_enquete"] == 20
    assert c.cliente.get("/api/dias-do-campo").json()[2]["hora_da_enquete"] == 20
    for hora in (-1, 24):
        r = c.cliente.put(
            "/api/dias-do-campo/3",
            json={"ativo": True, "dirigentes": [c.a], "hora_da_enquete": hora},
            headers=csrf(c.cliente),
        )
        assert r.status_code == 422


# ---------------------------------------------------------------------
# O envio da enquete (os testes com o dublê do push estão em test_avisos.py)
# ---------------------------------------------------------------------


def test_a_enquete_sai_na_hora_ou_nas_duas_seguintes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """O timer roda de hora em hora, e ao ligar o notebook roda o que perdeu."""
    chamadas: list[int] = []
    monkeypatch.setattr(avisos, "ligado", lambda: True)
    monkeypatch.setattr(avisos, "abrir_pool", lambda: None)
    monkeypatch.setattr(avisos, "fechar_pool", lambda: None)

    def enquete(dia: datetime.date, hora: int) -> avisos.Resultado:
        chamadas.append(hora)
        return avisos.Resultado(0, 0, 0, 0)

    monkeypatch.setattr(avisos, "enquete", enquete)
    agora = datetime.datetime(2097, 3, 6, 13, 5, tzinfo=meu_campo.FUSO)
    monkeypatch.setattr(avisos, "_agora", lambda: agora)
    assert avisos.main(["enquete"]) == 0
    assert chamadas == [13, 12, 11]
    # Uma hora explícita (para provar à mão) vale sozinha.
    chamadas.clear()
    assert avisos.main(["enquete", "--hora", "20"]) == 0
    assert chamadas == [20]
