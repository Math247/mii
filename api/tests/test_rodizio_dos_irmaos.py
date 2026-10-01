"""Testes do rodízio dos irmãos e da regra do mês (Parte 22).

Como os de `test_rodizio.py`, quase todos não tocam no banco: o `Rodizio`
recebe o cadastro, as partes e o histórico como listas. Os de rota, no fim,
criam as pessoas de que precisam e usam datas em 2999.

Decisões do dono (01/10/2026) que estes testes seguram:

- as filas dos irmãos são **independentes**: a Leitura e o Discurso (com
  Explicando) andam cada uma por quem fez há mais tempo;
- ninguém repete no **mês do calendário**, e a regra **não trava**: a
  sugestão a respeita, e cede antes do par repetido;
- a parte de quem só cobriu conta para o mês, mas não para a fila;
- o Discurso é resolvido antes da Leitura, dentro da semana sugerida.

Os nomes são inventados, pela regra de dados pessoais do projeto.
"""

import datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import partes, pessoas
from app.csrf import CABECALHO
from app.partes import TipoDeParte
from app.rodizio import Feita, FeitaDeIrmao, PedidoDeParte, Rodizio
from app.sessoes import COOKIE_CSRF

LEITURA, DISCURSO, EXPLICANDO, INICIANDO = 1, 2, 3, 4

TIPOS = [
    # A Leitura, só de irmãos, com fila própria.
    TipoDeParte(LEITURA, "Leitura", True, False, True, LEITURA, True),
    # O Discurso e o Explicando andam na mesma fila dos irmãos.
    TipoDeParte(EXPLICANDO, "Explicando", True, True, True, DISCURSO, False),
    TipoDeParte(DISCURSO, "Discurso", True, False, True, DISCURSO, False),
    TipoDeParte(INICIANDO, "Iniciando", True, True, False, INICIANDO, False),
]

A, B, C, D = 1, 2, 3, 4
NOMES = {A: "Irmão Alfa", B: "Irmão Bravo", C: "Irmão Charlie", D: "Irmão Delta"}


def irmao(
    id_: int,
    partes: tuple[int, ...] = (LEITURA, EXPLICANDO, DISCURSO),
    ativa: bool = True,
) -> pessoas.Pessoa:
    return pessoas.Pessoa(id_, NOMES[id_], False, ativa, partes, "irmao")


def dia(texto: str) -> datetime.date:
    return datetime.date.fromisoformat(texto)


def fez(data: str, quem: int, tipo: int, substituta: bool = False) -> FeitaDeIrmao:
    return FeitaDeIrmao(dia(data), quem, tipo, substituta)


def rodizio(
    *,
    irmaos: list[pessoas.Pessoa] | None = None,
    feitas: list[FeitaDeIrmao] | None = None,
    no_mes: dict[int, tuple[datetime.date, ...]] | None = None,
    ausentes: dict[int, datetime.date] | None = None,
) -> Rodizio:
    todos = irmaos if irmaos is not None else [irmao(i) for i in (A, B, C)]
    return Rodizio(
        [],
        [],
        ausentes=ausentes,
        irmaos=todos,
        partes_dos_irmaos=feitas or [],
        tipos=TIPOS,
        no_mes=no_mes,
    )


def fila(r: Rodizio, tipo: int) -> list[int]:
    f = next(f for f in r.filas_dos_irmaos() if tipo in f.tipos)
    return [p.id for p in f.pessoas]


# ---------------------------------------------------------------------
# As filas
# ---------------------------------------------------------------------


def test_as_filas_sao_independentes() -> None:
    """Quem fez o Discurso continua na frente da fila da Leitura."""
    r = rodizio(feitas=[fez("2999-01-07", A, DISCURSO)])

    assert fila(r, DISCURSO) == [B, C, A]
    # Na da Leitura, o Alfa nunca fez: segue o primeiro, pelo nome.
    assert fila(r, LEITURA) == [A, B, C]


def test_explicando_e_discurso_andam_na_mesma_fila() -> None:
    r = rodizio(feitas=[fez("2999-01-07", A, EXPLICANDO)])

    assert fila(r, DISCURSO) == [B, C, A]
    assert fila(r, EXPLICANDO) == [B, C, A]


def test_a_fila_so_tem_quem_faz_aquela_fila_e_esta_ativo() -> None:
    r = rodizio(
        irmaos=[
            irmao(A, (DISCURSO,)),
            irmao(B, (LEITURA,)),
            irmao(C, (LEITURA,), ativa=False),
        ]
    )

    assert fila(r, LEITURA) == [B]
    assert fila(r, DISCURSO) == [A]


def test_quem_so_cobriu_nao_sai_do_lugar_na_fila_mas_a_parte_dele_e_registrada() -> (
    None
):
    r = rodizio(feitas=[fez("2999-01-07", A, LEITURA, substituta=True)])

    assert fila(r, LEITURA) == [A, B, C]
    assert r.ultima_na_fila(LEITURA, A) is None


def test_a_ultima_diz_a_parte_da_fila() -> None:
    r = rodizio(
        feitas=[
            fez("2999-01-07", A, EXPLICANDO),
            fez("2999-01-14", A, DISCURSO),
        ]
    )

    ultima = r.ultima_na_fila(DISCURSO, A)
    assert ultima is not None
    assert (ultima.data, ultima.tipo_de_parte_id) == (dia("2999-01-14"), DISCURSO)


# ---------------------------------------------------------------------
# A sugestão e a regra do mês
# ---------------------------------------------------------------------


def test_sugere_o_topo_da_fila_da_parte() -> None:
    r = rodizio(feitas=[fez("2999-01-07", A, LEITURA)])

    assert r.sugerir_irmao(LEITURA) == B
    assert r.sugerir_irmao(DISCURSO) == A


def test_pula_quem_esta_ausente_ocupado_ou_recusado() -> None:
    r = rodizio(ausentes={A: dia("2999-01-31")})

    assert r.sugerir_irmao(LEITURA) == B
    assert r.sugerir_irmao(LEITURA, ocupadas=[B]) == C
    assert r.sugerir_irmao(LEITURA, ocupadas=[B], evitar=[C]) is None


def test_quem_tem_parte_no_mes_fica_para_depois() -> None:
    r = rodizio(no_mes={A: (dia("2999-01-21"),)})

    assert r.sugerir_irmao(LEITURA) == B


def test_a_regra_do_mes_nao_trava_se_so_resta_quem_tem_parte_no_mes() -> None:
    r = rodizio(
        irmaos=[irmao(A)],
        no_mes={A: (dia("2999-01-21"),)},
    )

    assert r.sugerir_irmao(LEITURA) == A


def test_entre_quem_tem_parte_no_mes_vale_a_ordem_da_fila() -> None:
    r = rodizio(
        feitas=[fez("2999-01-02", A, LEITURA)],
        no_mes={
            A: (dia("2999-01-21"), dia("2999-01-28")),
            B: (dia("2999-01-14"),),
            C: (dia("2999-01-07"),),
        },
    )

    # Quem tem menos partes no mês seria uma regra nova: vale a fila, em que
    # B e C nunca fizeram e A fez há pouco.
    assert r.sugerir_irmao(LEITURA) == B


def test_o_discurso_e_resolvido_antes_da_leitura() -> None:
    """Quem está no topo das duas filas fica com o Discurso."""
    r = rodizio()

    # A Leitura vem primeiro na semana, mas o Discurso é resolvido antes.
    sugestoes = r.sugerir_semana(
        [
            PedidoDeParte(LEITURA, irmao=True),
            PedidoDeParte(DISCURSO, irmao=True),
        ]
    )

    assert [s.principal_id if s else None for s in sugestoes] == [B, A]
    assert all(s and s.ajudante_id is None and s.etiquetas == () for s in sugestoes)


def test_o_irmao_escolhido_a_mao_fica_e_ocupa_as_outras_partes() -> None:
    r = rodizio()

    sugestoes = r.sugerir_semana(
        [
            PedidoDeParte(LEITURA, irmao=True),
            PedidoDeParte(DISCURSO, principal=A, irmao=True),
        ]
    )

    assert [s.principal_id if s else None for s in sugestoes] == [B, A]


def test_sem_irmao_possivel_a_parte_fica_sem_sugestao() -> None:
    r = rodizio(irmaos=[irmao(A)], ausentes={A: dia("2999-01-31")})

    assert r.sugerir_semana([PedidoDeParte(LEITURA, irmao=True)]) == [None]


def test_outra_sugestao_evita_o_recusado() -> None:
    r = rodizio()

    sugestoes = r.sugerir_semana(
        [PedidoDeParte(LEITURA, irmao=True, evitar_irmaos=(A,))]
    )

    assert sugestoes[0] is not None and sugestoes[0].principal_id == B


# ---------------------------------------------------------------------
# A regra do mês, nas irmãs
# ---------------------------------------------------------------------


def _irma(id_: int) -> pessoas.Pessoa:
    return pessoas.Pessoa(id_, f"Irmã {id_}", False, True, (INICIANDO,), "irma")


def test_a_sugestao_das_irmas_evita_quem_tem_parte_no_mes() -> None:
    irmas = [_irma(i) for i in (11, 12, 13, 14)]
    r = Rodizio(
        irmas,
        [],
        tipos=TIPOS,
        no_mes={11: (dia("2999-01-21"),), 12: (dia("2999-01-21"),)},
    )

    sugestao = r.sugerir(INICIANDO)

    assert sugestao is not None
    assert {sugestao.principal_id, sugestao.ajudante_id} == {13, 14}
    # Pular pelo mês não é furar a fila: nenhuma etiqueta.
    assert sugestao.etiquetas == ()


def test_pular_pelo_mes_nao_acende_fora_da_ordem() -> None:
    """Nenhuma regra cedeu: a 11 foi pulada pela regra do mês, e só isso."""
    irmas = [_irma(i) for i in (11, 12, 13, 14)]
    # A 11 nunca fez e está no topo da fila; a 13 e a 14 já fizeram juntas.
    # Com a 11 fora pelo mês, a sugestão é a 12 com a 13. Sem a exclusão, a
    # 11 contaria como "livre que fez há mais tempo", e a etiqueta mentiria.
    r = Rodizio(
        irmas,
        [Feita(dia("2998-01-01"), 13, 14)],
        tipos=TIPOS,
        no_mes={11: (dia("2999-01-21"),)},
    )

    sugestao = r.sugerir(INICIANDO)

    assert sugestao is not None
    assert 11 not in (sugestao.principal_id, sugestao.ajudante_id)
    assert "fora_da_ordem" not in sugestao.etiquetas


def test_o_mes_cede_antes_do_par_repetido() -> None:
    irmas = [_irma(i) for i in (11, 12, 13)]
    # A 11 tem parte no mês. Com 11 fora, só sobra o par 12-13 -- que já
    # aconteceu nas duas direções. Aceitar a 11 dá um par inédito, e o mês
    # cede antes de a sugestão repetir um par.
    r = Rodizio(
        irmas,
        [
            Feita(dia("2998-01-01"), 12, 13),
            Feita(dia("2998-01-08"), 13, 12),
        ],
        no_mes={11: (dia("2999-01-21"),)},
        tipos=TIPOS,
    )

    sugestao = r.sugerir(INICIANDO)

    assert sugestao is not None
    assert 11 in (sugestao.principal_id, sugestao.ajudante_id)
    assert "par_repetido" not in sugestao.etiquetas


def test_a_escolha_do_dono_vale_mesmo_com_parte_no_mes() -> None:
    irmas = [_irma(i) for i in (11, 12, 13)]
    r = Rodizio(irmas, [], tipos=TIPOS, no_mes={11: (dia("2999-01-21"),)})

    sugestao = r.sugerir(INICIANDO, principal=11)

    assert sugestao is not None and sugestao.principal_id == 11


# ---------------------------------------------------------------------
# A rota
# ---------------------------------------------------------------------


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@pytest.fixture
def irmaos_de_teste(administrador: None, criadas: list[int]) -> dict[str, int]:
    """Dois irmãos que fazem tudo, criados pelo teste."""
    marcadas = [t.id for t in partes.listar() if t.para_irmaos]
    ids = {}
    for chave, nome in (("a", "Irmão Teste Alfa"), ("b", "Irmão Teste Bravo")):
        pessoa = pessoas.criar(nome, False, marcadas, grupo="irmao")
        criadas.append(pessoa.id)
        ids[chave] = pessoa.id
    return ids


def _tipos(cliente: TestClient) -> dict[str, int]:
    lista = cliente.get("/api/tipos-de-parte").json()
    return {
        "leitura": next(t["id"] for t in lista if t["primeira"]),
        "discurso": next(
            t["id"]
            for t in lista
            if t["para_irmaos"] and not t["para_irmas"] and not t["primeira"]
        ),
    }


def _gravar(cliente: TestClient, data: str, partes: list[dict[str, Any]]) -> Any:
    return cliente.put(
        f"/api/semanas/{data}", json={"partes": partes}, headers=_csrf(cliente)
    )


def test_a_rota_das_filas_dos_irmaos_traz_so_irmaos_e_a_parte_da_ultima(
    cliente: TestClient, irmaos_de_teste: dict[str, int]
) -> None:
    tipos = _tipos(cliente)
    _gravar(
        cliente,
        "2999-04-07",
        [{"tipo_de_parte_id": tipos["discurso"], "principal_id": irmaos_de_teste["a"]}],
    )

    filas = cliente.get("/api/filas-dos-irmaos").json()

    da_fila = next(f for f in filas if tipos["discurso"] in f["tipos"])
    nosso = {
        p["pessoa_id"]: p
        for p in da_fila["pessoas"]
        if p["pessoa_id"] in irmaos_de_teste.values()
    }
    assert nosso[irmaos_de_teste["a"]]["ultima"] == {
        "data": "2999-04-07",
        "tipo_de_parte_id": tipos["discurso"],
    }
    assert nosso[irmaos_de_teste["b"]]["ultima"] is None
    # Quem nunca fez vem antes de quem fez.
    posicoes = {i: p["posicao"] for i, p in nosso.items()}
    assert posicoes[irmaos_de_teste["b"]] < posicoes[irmaos_de_teste["a"]]


def test_a_rota_do_mes_conta_outras_datas_do_mesmo_mes_e_nao_a_em_edicao(
    cliente: TestClient, irmaos_de_teste: dict[str, int]
) -> None:
    tipos = _tipos(cliente)
    a = irmaos_de_teste["a"]
    for data in ("2999-05-05", "2999-05-12", "2999-06-02"):
        _gravar(
            cliente, data, [{"tipo_de_parte_id": tipos["leitura"], "principal_id": a}]
        )

    no_mes = cliente.get("/api/no-mes", params={"em": "2999-05-12"}).json()

    dele = next(m for m in no_mes if m["pessoa_id"] == a)
    # A data em edição (12/05) sai, e o mês seguinte não conta.
    assert dele["dias"] == ["2999-05-05"]


def test_preencher_sugere_irmao_e_pula_quem_tem_parte_no_mes(
    cliente: TestClient, irmaos_de_teste: dict[str, int]
) -> None:
    tipos = _tipos(cliente)
    a = irmaos_de_teste["a"]
    # O Alfa tem parte em outra data do mesmo mês.
    _gravar(
        cliente,
        "2999-08-04",
        [{"tipo_de_parte_id": tipos["leitura"], "principal_id": a}],
    )

    resposta = cliente.post(
        "/api/sugestao",
        json={
            "data": "2999-08-11",
            "partes": [{"tipo_de_parte_id": tipos["leitura"], "grupo": "irmao"}],
            "ocupadas": [],
        },
        headers=_csrf(cliente),
    )

    assert resposta.status_code == 200
    sugerida = resposta.json()["partes"][0]
    assert sugerida["ajudante_id"] is None
    # O banco de dev tem irmãos reais, então não dá para prever quem é o
    # topo; o que se prova é que o Alfa, com parte no mês, não foi o escolhido.
    assert sugerida["principal_id"] is not None
    assert sugerida["principal_id"] != a


def test_a_sugestao_recusa_irmao_com_ajudante(
    cliente: TestClient, irmaos_de_teste: dict[str, int]
) -> None:
    tipos = _tipos(cliente)

    resposta = cliente.post(
        "/api/sugestao",
        json={
            "data": "2999-09-01",
            "partes": [
                {
                    "tipo_de_parte_id": tipos["leitura"],
                    "grupo": "irmao",
                    "principal_id": irmaos_de_teste["a"],
                    "ajudante_id": irmaos_de_teste["b"],
                }
            ],
            "ocupadas": [],
        },
        headers=_csrf(cliente),
    )

    assert resposta.status_code == 422
    assert [e["tipo"] for e in resposta.json()["detail"]] == ["irmao_com_ajudante"]


def test_irmao_ausente_na_data_nao_e_sugerido_e_a_fila_diz_ate_quando(
    cliente: TestClient, irmaos_de_teste: dict[str, int]
) -> None:
    """A ausência vale para irmão por rota, e não só no cálculo puro.

    Em 2099, e não em 2999: as ausências só aceitam datas até 2100.
    """
    tipos = _tipos(cliente)
    a = irmaos_de_teste["a"]
    criada = cliente.post(
        f"/api/pessoas/{a}/ausencias",
        json={"inicio": "2099-10-01", "fim": "2099-10-31"},
        headers=_csrf(cliente),
    )
    assert criada.status_code == 201

    filas = cliente.get("/api/filas-dos-irmaos", params={"em": "2099-10-14"}).json()
    da_leitura = next(f for f in filas if tipos["leitura"] in f["tipos"])
    dele = next(p for p in da_leitura["pessoas"] if p["pessoa_id"] == a)
    assert dele["ausente_ate"] == "2099-10-31"

    resposta = cliente.post(
        "/api/sugestao",
        json={
            "data": "2099-10-14",
            "partes": [{"tipo_de_parte_id": tipos["leitura"], "grupo": "irmao"}],
            "ocupadas": [],
        },
        headers=_csrf(cliente),
    )
    assert resposta.status_code == 200
    assert resposta.json()["partes"][0]["principal_id"] != a


def test_parte_dos_dois_grupos_sem_grupo_e_dupla_como_era_antes(
    cliente: TestClient, irmaos_de_teste: dict[str, int]
) -> None:
    """Explicando sem `grupo` continua sendo dupla: a compatibilidade."""
    lista = cliente.get("/api/tipos-de-parte").json()
    dos_dois = next(t["id"] for t in lista if t["para_irmas"] and t["para_irmaos"])

    resposta = cliente.post(
        "/api/sugestao",
        json={
            "data": "2999-11-04",
            "partes": [{"tipo_de_parte_id": dos_dois}],
            "ocupadas": [],
        },
        headers=_csrf(cliente),
    )

    assert resposta.status_code == 200
    # Dupla: tem ajudante (uma parte de irmão não teria).
    sugerida = resposta.json()["partes"][0]
    assert sugerida is None or sugerida["ajudante_id"] is not None


@pytest.mark.parametrize(("so_de", "grupo"), [("irmaos", "irmas"), ("irmas", "irmao")])
def test_o_grupo_pedido_precisa_ser_um_que_a_parte_aceita(
    cliente: TestClient,
    irmaos_de_teste: dict[str, int],
    so_de: str,
    grupo: str,
) -> None:
    lista = cliente.get("/api/tipos-de-parte").json()
    tipo = next(
        t["id"]
        for t in lista
        if t["para_irmaos"] != t["para_irmas"] and t["para_" + so_de]
    )

    resposta = cliente.post(
        "/api/sugestao",
        json={
            "data": "2999-11-04",
            "partes": [{"tipo_de_parte_id": tipo, "grupo": grupo}],
            "ocupadas": [],
        },
        headers=_csrf(cliente),
    )

    assert resposta.status_code == 422
    assert resposta.json()["detail"] == "tipo_nao_encontrado"
