"""Testes das ausências: a regra no motor e as rotas.

As regras não precisam de banco: o `Rodizio` recebe quem está ausente como
um dicionário. As rotas rodam no banco de dev, com as pessoas criadas pelo
próprio teste (a fixture `criadas` as apaga no fim, e as ausências vão
junto, pela chave estrangeira em cascata) e com datas em abril de 2099.
Aqui não é preciso o ano de 2999 dos outros arquivos: cada teste só olha
as ausências das pessoas que ele mesmo criou, e a data não cruza com nada
real. E 2099 cabe no intervalo que a rota aceita (2000 a 2100).

Os nomes são inventados, pela regra de dados pessoais do projeto.
"""

import datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import pessoas
from app.banco import conexao
from app.csrf import CABECALHO
from app.rodizio import PedidoDeParte, Rodizio
from app.sessoes import COOKIE_CSRF

TIPO = 1
A, B, C = 1, 2, 3
DIA = datetime.date(2026, 10, 7)
FIM = datetime.date(2026, 10, 12)


def irma(id_: int, nome: str) -> pessoas.Pessoa:
    return pessoas.Pessoa(
        id=id_, nome=nome, so_ajudante=False, ativa=True, partes=(TIPO,)
    )


CADASTRO = [irma(A, "Irmã Alfa"), irma(B, "Irmã Bravo"), irma(C, "Irmã Charlie")]


# ---------------------------------------------------------------------
# A regra
# ---------------------------------------------------------------------


def test_a_sugestao_nao_escolhe_quem_esta_ausente() -> None:
    rodizio = Rodizio(CADASTRO, [], ausentes={A: FIM})

    sugestao = rodizio.sugerir(TIPO)

    assert sugestao is not None
    assert (sugestao.principal_id, sugestao.ajudante_id) == (B, C)


def test_a_ausente_escolhida_pelo_dono_vale() -> None:
    # A escolha manual é aceita: a tela avisa, o sistema não desfaz.
    rodizio = Rodizio(CADASTRO, [], ausentes={A: FIM})

    sugestao = rodizio.sugerir(TIPO, principal=A)

    assert sugestao is not None
    assert (sugestao.principal_id, sugestao.ajudante_id) == (A, B)


def test_a_ausencia_nao_mexe_na_fila_e_diz_ate_quando() -> None:
    # Quem volta de uma ausência já está no topo, porque não fez parte no
    # período: não há regra a mais para isso, e a fila não muda de ordem.
    rodizio = Rodizio(CADASTRO, [], ausentes={A: FIM})

    assert [p.id for p in rodizio.fila()] == [A, B, C]
    assert rodizio.ausente_ate(A) == FIM
    assert rodizio.ausente_ate(B) is None


def test_na_semana_a_ausente_nao_sai_em_nenhuma_parte() -> None:
    rodizio = Rodizio([*CADASTRO, irma(4, "Irmã Delta")], [], ausentes={A: FIM})

    semana = rodizio.sugerir_semana([PedidoDeParte(TIPO), PedidoDeParte(TIPO)])

    # Sem Alfa, sobram três: a primeira parte leva duas, e a segunda fica
    # sem dupla -- o sistema não a inventa com quem está ausente.
    assert semana[0] is not None
    assert (semana[0].principal_id, semana[0].ajudante_id) == (B, C)
    assert semana[1] is None

    rodizio = Rodizio(CADASTRO, [])

    assert rodizio.ausente_ate(A) is None


# ---------------------------------------------------------------------
# As rotas
# ---------------------------------------------------------------------


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@pytest.fixture
def duas(tipos: list[int], criadas: list[int]) -> list[int]:
    novas = []
    for letra in "XY":
        pessoa = pessoas.criar(f"Irmã Teste Ausência {letra}", False, tipos)
        criadas.append(pessoa.id)
        novas.append(pessoa.id)
    return novas


def _criar(cliente: TestClient, pessoa_id: int, inicio: str, fim: str) -> Any:
    return cliente.post(
        f"/api/pessoas/{pessoa_id}/ausencias",
        json={"inicio": inicio, "fim": fim},
        headers=_csrf(cliente),
    )


@pytest.mark.banco
def test_criar_e_listar_em_ordem(
    cliente: TestClient, administrador: None, duas: list[int]
) -> None:
    x, _ = duas
    segunda = _criar(cliente, x, "2099-04-20", "2099-04-25")
    primeira = _criar(cliente, x, "2099-04-01", "2099-04-10")

    assert segunda.status_code == primeira.status_code == 201
    lista = cliente.get(f"/api/pessoas/{x}/ausencias")
    assert lista.status_code == 200
    assert lista.headers["Cache-Control"] == "no-store"
    assert [(a["inicio"], a["fim"]) for a in lista.json()] == [
        ("2099-04-01", "2099-04-10"),
        ("2099-04-20", "2099-04-25"),
    ]


@pytest.mark.banco
def test_a_data_final_nao_pode_vir_antes_da_inicial(
    cliente: TestClient, administrador: None, duas: list[int]
) -> None:
    x, _ = duas

    resposta = _criar(cliente, x, "2099-04-10", "2099-04-09")

    assert resposta.status_code == 422
    assert [p["tipo"] for p in resposta.json()["detail"]] == ["fim_antes_do_inicio"]
    # Um dia só vale: a ausência de uma reunião.
    assert _criar(cliente, x, "2099-04-10", "2099-04-10").status_code == 201


@pytest.mark.banco
def test_pessoa_que_nao_existe_e_404(cliente: TestClient, administrador: None) -> None:
    inexistente = 999_999_999

    assert cliente.get(f"/api/pessoas/{inexistente}/ausencias").status_code == 404
    criada = _criar(cliente, inexistente, "2099-04-01", "2099-04-02")
    assert criada.status_code == 404
    assert criada.json()["detail"] == "pessoa_nao_encontrada"


@pytest.mark.banco
def test_apagar_uma_ausencia(
    cliente: TestClient, administrador: None, duas: list[int]
) -> None:
    x, _ = duas
    ausencia = _criar(cliente, x, "2099-04-01", "2099-04-10").json()

    apagada = cliente.delete(
        f"/api/pessoas/{x}/ausencias/{ausencia['id']}", headers=_csrf(cliente)
    )
    de_novo = cliente.delete(
        f"/api/pessoas/{x}/ausencias/{ausencia['id']}", headers=_csrf(cliente)
    )

    assert apagada.status_code == 204
    assert cliente.get(f"/api/pessoas/{x}/ausencias").json() == []
    assert de_novo.status_code == 404
    assert de_novo.json()["detail"] == "ausencia_nao_encontrada"


@pytest.mark.banco
def test_o_endereco_nao_apaga_a_ausencia_de_outra_pessoa(
    cliente: TestClient, administrador: None, duas: list[int]
) -> None:
    x, y = duas
    da_x = _criar(cliente, x, "2099-04-01", "2099-04-10").json()

    resposta = cliente.delete(
        f"/api/pessoas/{y}/ausencias/{da_x['id']}", headers=_csrf(cliente)
    )

    assert resposta.status_code == 404
    assert len(cliente.get(f"/api/pessoas/{x}/ausencias").json()) == 1


@pytest.mark.banco
def test_quem_so_consulta_le_mas_nao_grava(
    cliente: TestClient, consulta: None, duas: list[int]
) -> None:
    x, _ = duas

    assert cliente.get(f"/api/pessoas/{x}/ausencias").status_code == 200
    criada = _criar(cliente, x, "2099-04-01", "2099-04-10")
    assert criada.status_code == 403
    assert criada.json()["detail"] == "sem_permissao"


@pytest.mark.banco
def test_gravar_sem_csrf_ou_sem_sessao_e_recusado(
    cliente: TestClient, administrador: None, duas: list[int]
) -> None:
    x, _ = duas
    corpo = {"inicio": "2099-04-01", "fim": "2099-04-10"}

    sem_csrf = cliente.post(f"/api/pessoas/{x}/ausencias", json=corpo)
    assert sem_csrf.status_code == 403
    assert sem_csrf.json()["detail"] == "csrf_invalido"
    cliente.cookies.clear()
    assert cliente.get(f"/api/pessoas/{x}/ausencias").status_code == 401


@pytest.mark.banco
def test_a_fila_diz_ate_quando_nos_limites_do_periodo(
    cliente: TestClient, administrador: None, duas: list[int]
) -> None:
    # Duas ausências que se sobrepõem: de 01 a 10 e de 05 a 20. Os dois
    # extremos contam; o dia antes e o dia depois, não. Sobrepostas, elas
    # formam um período só, e o "até" é o fim dele -- mesmo no dia 01,
    # quando só a primeira já começou.
    x, _ = duas
    _criar(cliente, x, "2099-04-01", "2099-04-10")
    _criar(cliente, x, "2099-04-05", "2099-04-20")

    def ausente_ate(em: str | None) -> str | None:
        parametros = {"em": em} if em else {}
        fila = cliente.get("/api/fila", params=parametros).json()
        valor: str | None = next(p["ausente_ate"] for p in fila if p["pessoa_id"] == x)
        return valor

    assert ausente_ate("2099-03-31") is None
    assert ausente_ate("2099-04-01") == "2099-04-20"
    assert ausente_ate("2099-04-07") == "2099-04-20"
    assert ausente_ate("2099-04-20") == "2099-04-20"
    assert ausente_ate("2099-04-21") is None
    # Sem data de referência, ninguém está ausente: o servidor não adivinha
    # o "hoje" de quem está usando.
    assert ausente_ate(None) is None


@pytest.mark.banco
def test_o_ate_e_o_fim_do_periodo_continuo(
    cliente: TestClient, administrador: None, duas: list[int]
) -> None:
    # X: de 01 a 10 e de 11 a 20, coladas -- um período só, até 20.
    # Y: de 01 a 10 e de 12 a 20, com o dia 11 livre -- até 10.
    x, y = duas
    _criar(cliente, x, "2099-04-01", "2099-04-10")
    _criar(cliente, x, "2099-04-11", "2099-04-20")
    _criar(cliente, y, "2099-04-01", "2099-04-10")
    _criar(cliente, y, "2099-04-12", "2099-04-20")

    fila = cliente.get("/api/fila", params={"em": "2099-04-05"}).json()
    ate = {p["pessoa_id"]: p["ausente_ate"] for p in fila}

    assert ate[x] == "2099-04-20"
    assert ate[y] == "2099-04-10"


@pytest.mark.banco
def test_um_ano_fora_do_intervalo_e_recusado_na_entrada(
    cliente: TestClient, administrador: None, duas: list[int]
) -> None:
    x, _ = duas

    resposta = _criar(cliente, x, "2099-04-01", "9999-12-31")

    assert resposta.status_code == 422


@pytest.mark.banco
def test_uma_ausencia_no_ultimo_dia_possivel_nao_derruba_a_fila(
    cliente: TestClient, administrador: None, duas: list[int]
) -> None:
    # A entrada recusa um ano assim, mas o banco aceita, e um script
    # distraído poderia gravá-lo. A conta do período contínuo não pode
    # estourar por causa dele: seria a fila de todas fora do ar.
    x, _ = duas
    _criar(cliente, x, "2099-04-01", "2099-04-10")
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO ausencia (pessoa_id, inicio, fim) VALUES (%s, %s, %s)",
            (x, datetime.date(2099, 4, 11), datetime.date.max),
        )
        # Uma terceira, que começa depois: é ao chegar nela que a conta
        # precisaria somar um dia a 31/12/9999 -- e é aí que estouraria.
        cursor.execute(
            "INSERT INTO ausencia (pessoa_id, inicio, fim) VALUES (%s, %s, %s)",
            (x, datetime.date(2099, 5, 1), datetime.date(2099, 5, 2)),
        )

    resposta = cliente.get("/api/fila", params={"em": "2099-04-05"})

    assert resposta.status_code == 200
    ate = {p["pessoa_id"]: p["ausente_ate"] for p in resposta.json()}
    assert ate[x] == "9999-12-31"
