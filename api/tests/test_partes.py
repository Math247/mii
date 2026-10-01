"""Testes do Cadastro de partes e dos irmãos (Parte 20).

As promessas, decididas com o dono:

- cada parte diz para quem é -- irmãs, irmãos ou os dois -- e a Leitura da
  Bíblia é a primeira, sempre;
- tirar um grupo de uma parte **guarda** as marcas de quem estava nela, e
  elas voltam sozinhas se o grupo voltar;
- para irmão, as partes de uma fila andam juntas ("quem faz Discurso faz
  Explicando"), e o sistema garante;
- os irmãos ficam fora da fila, dos pares e da sugestão das irmãs, até as
  Partes 21 e 22.

**Estes testes rodam no banco do desenvolvimento**, que tem o cadastro de
verdade. Nenhum deles mexe numa parte que não criou: as seis partes da
migração só são lidas. As partes criadas aqui são anotadas e apagadas no
fim, com as marcas delas; as pessoas, pelo `criadas`.

Os nomes são claramente inventados, pela regra de dados pessoais do
projeto.
"""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.banco import conexao
from app.csrf import CABECALHO
from app.sessoes import COOKIE_CSRF

pytestmark = pytest.mark.banco

PREFIXO = "Parte Teste Cadastro"


def _csrf(cliente: TestClient) -> dict[str, str]:
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


@pytest.fixture
def partes_criadas() -> Iterator[list[int]]:
    """Anota cada parte criada no teste e a apaga no fim, só ela.

    As marcas de quem pode fazer saem antes, porque a chave de
    `pessoa_pode_fazer` para a parte é RESTRICT. E só as marcas destas
    partes, que só existem por causa deste teste.
    """
    ids: list[int] = []
    yield ids
    if ids:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                "DELETE FROM pessoa_pode_fazer WHERE tipo_de_parte_id = ANY(%s)",
                (ids,),
            )
            cursor.execute(
                "UPDATE tipo_de_parte SET fila_dos_irmaos = NULL WHERE id = ANY(%s)",
                (ids,),
            )
            cursor.execute("DELETE FROM tipo_de_parte WHERE id = ANY(%s)", (ids,))


def _criar_parte(
    cliente: TestClient,
    partes_criadas: list[int],
    nome: str,
    para_irmas: bool = True,
    para_irmaos: bool = False,
) -> dict[str, Any]:
    resposta = cliente.post(
        "/api/tipos-de-parte",
        json={"nome": nome, "para_irmas": para_irmas, "para_irmaos": para_irmaos},
        headers=_csrf(cliente),
    )
    assert resposta.status_code == 201, resposta.text
    parte: dict[str, Any] = resposta.json()
    partes_criadas.append(int(parte["id"]))
    return parte


def _editar_parte(cliente: TestClient, parte: dict[str, Any], **mudancas: Any) -> Any:
    corpo = {
        "nome": parte["nome"],
        "para_irmas": parte["para_irmas"],
        "para_irmaos": parte["para_irmaos"],
        "ativo": parte["ativo"],
    } | mudancas
    return cliente.put(
        f"/api/tipos-de-parte/{parte['id']}", json=corpo, headers=_csrf(cliente)
    )


def _cadastrar(
    cliente: TestClient, criadas: list[int], nome: str, **dados: Any
) -> dict[str, Any]:
    resposta = cliente.post(
        "/api/pessoas", json={"nome": nome} | dados, headers=_csrf(cliente)
    )
    assert resposta.status_code == 201, resposta.text
    pessoa: dict[str, Any] = resposta.json()
    criadas.append(int(pessoa["id"]))
    return pessoa


def _tentar_cadastrar(
    cliente: TestClient, criadas: list[int], nome: str, **dados: Any
) -> Any:
    """Um cadastro que deveria ser recusado. Se passar, a pessoa é apagada."""
    resposta = cliente.post(
        "/api/pessoas", json={"nome": nome} | dados, headers=_csrf(cliente)
    )
    if resposta.status_code == 201:
        criadas.append(int(resposta.json()["id"]))
    return resposta


def _editar_pessoa(cliente: TestClient, pessoa: dict[str, Any], **mudancas: Any) -> Any:
    corpo = {
        "nome": pessoa["nome"],
        "so_ajudante": pessoa["so_ajudante"],
        "partes": pessoa["partes"],
        "ativa": pessoa["ativa"],
    } | mudancas
    return cliente.put(
        f"/api/pessoas/{pessoa['id']}", json=corpo, headers=_csrf(cliente)
    )


def _pessoa(cliente: TestClient, pessoa_id: int) -> dict[str, Any]:
    resposta: dict[str, Any] = cliente.get(f"/api/pessoas/{pessoa_id}").json()
    return resposta


def _da_migracao(cliente: TestClient) -> dict[str, dict[str, Any]]:
    """As partes da migração, pelo papel, e não pelo id nem pelo nome."""
    lista = cliente.get("/api/tipos-de-parte").json()
    primeira = next(t for t in lista if t["primeira"])
    # A fila de irmãos com duas partes ativas é a do Discurso com Explicando.
    dupla = next(
        t
        for t in lista
        if t["para_irmas"]
        and t["para_irmaos"]
        and any(o["id"] != t["id"] and o["fila"] == t["fila"] for o in lista)
    )
    discurso = next(
        t for t in lista if t["fila"] == dupla["fila"] and t["id"] != dupla["id"]
    )
    return {"leitura": primeira, "explicando": dupla, "discurso": discurso}


# ---------------------------------------------------------------------
# A lista e a migração
# ---------------------------------------------------------------------


def test_a_leitura_vem_primeiro_e_explicando_anda_com_discurso(
    cliente: TestClient, administrador: None
) -> None:
    lista = cliente.get("/api/tipos-de-parte").json()
    partes = _da_migracao(cliente)

    assert lista[0] == partes["leitura"]
    assert partes["leitura"]["para_irmaos"] and not partes["leitura"]["para_irmas"]
    assert partes["discurso"]["para_irmaos"] and not partes["discurso"]["para_irmas"]
    assert partes["explicando"]["fila"] == partes["discurso"]["fila"]
    # Só uma parte é a primeira: o índice único parcial garante.
    assert sum(t["primeira"] for t in lista) == 1


def test_parte_nova_vai_para_o_fim_com_fila_propria(
    cliente: TestClient, administrador: None, partes_criadas: list[int]
) -> None:
    nova = _criar_parte(cliente, partes_criadas, f"{PREFIXO} Fim", para_irmaos=True)

    lista = cliente.get("/api/tipos-de-parte").json()
    assert lista[-1]["id"] == nova["id"]
    assert nova["fila"] == nova["id"]
    assert not nova["primeira"]


def test_desativada_sai_da_lista_e_aparece_com_todas(
    cliente: TestClient, administrador: None, partes_criadas: list[int]
) -> None:
    parte = _criar_parte(cliente, partes_criadas, f"{PREFIXO} Desativar")

    resposta = _editar_parte(cliente, parte, ativo=False)

    assert resposta.status_code == 200
    ativas = {t["id"] for t in cliente.get("/api/tipos-de-parte").json()}
    todas = {t["id"] for t in cliente.get("/api/tipos-de-parte?todas=true").json()}
    assert parte["id"] not in ativas
    assert parte["id"] in todas


# ---------------------------------------------------------------------
# O que o cadastro recusa
# ---------------------------------------------------------------------


def test_nome_repetido_e_recusado_sem_olhar_maiusculas(
    cliente: TestClient, administrador: None, partes_criadas: list[int]
) -> None:
    parte = _criar_parte(cliente, partes_criadas, f"{PREFIXO} Repetida")

    resposta = cliente.post(
        "/api/tipos-de-parte",
        json={
            "nome": f"  {PREFIXO.upper()} REPETIDA ",
            "para_irmas": True,
            "para_irmaos": False,
        },
        headers=_csrf(cliente),
    )
    if resposta.status_code == 201:
        partes_criadas.append(int(resposta.json()["id"]))

    assert resposta.status_code == 409
    assert resposta.json()["detail"] == "nome_repetido"

    # Repetido de uma desativada: a tela diz "reative-a".
    _editar_parte(cliente, parte, ativo=False)
    outra = _criar_parte(cliente, partes_criadas, f"{PREFIXO} Outra")
    # Com outra caixa, também: é a conferência do nome que sabe dizer
    # "desativada", e não o índice do banco.
    resposta = _editar_parte(cliente, outra, nome=parte["nome"].upper())
    assert resposta.status_code == 409
    assert resposta.json()["detail"] == "nome_repetido_desativada"


def test_renomear_a_propria_parte_nao_e_repetir(
    cliente: TestClient, administrador: None, partes_criadas: list[int]
) -> None:
    parte = _criar_parte(cliente, partes_criadas, f"{PREFIXO} Caixa")

    resposta = _editar_parte(cliente, parte, nome=f"{PREFIXO} CAIXA")

    assert resposta.status_code == 200
    assert resposta.json()["nome"] == f"{PREFIXO} CAIXA"


def test_parte_para_ninguem_e_recusada(
    cliente: TestClient, administrador: None, partes_criadas: list[int]
) -> None:
    resposta = cliente.post(
        "/api/tipos-de-parte",
        json={"nome": f"{PREFIXO} Ninguem", "para_irmas": False, "para_irmaos": False},
        headers=_csrf(cliente),
    )
    if resposta.status_code == 201:
        partes_criadas.append(int(resposta.json()["id"]))

    assert resposta.status_code == 422
    assert resposta.json()["detail"][0]["tipo"] == "para_quem_obrigatorio"


def test_quem_so_consulta_le_as_partes_mas_nao_grava(
    cliente: TestClient, consulta: None, partes_criadas: list[int]
) -> None:
    assert cliente.get("/api/tipos-de-parte").status_code == 200

    resposta = cliente.post(
        "/api/tipos-de-parte",
        json={"nome": f"{PREFIXO} Consulta", "para_irmas": True, "para_irmaos": False},
        headers=_csrf(cliente),
    )
    if resposta.status_code == 201:
        partes_criadas.append(int(resposta.json()["id"]))

    assert resposta.status_code == 403


def test_a_leitura_nao_se_desativa_nem_sai_dos_irmaos(
    cliente: TestClient, administrador: None
) -> None:
    # A única exceção à regra de não mexer nas partes da migração: o teste
    # tenta mudar a Leitura de verdade, porque é ela que a regra protege. O
    # `finally` a devolve como estava, mesmo se a regra falhar e a mudança
    # passar -- o banco de dev é o do dono.
    leitura = _da_migracao(cliente)["leitura"]
    try:
        desativar = _editar_parte(cliente, leitura, ativo=False)
        sem_irmaos = _editar_parte(cliente, leitura, para_irmas=True, para_irmaos=False)
        renomear = _editar_parte(cliente, leitura, nome=f"{leitura['nome']} (teste)")

        assert desativar.status_code == 409
        assert desativar.json()["detail"] == "primeira_fixa"
        assert sem_irmaos.status_code == 409
        # Renomear pode: o sistema a reconhece pelo registro, e não pelo nome.
        assert renomear.status_code == 200
        assert renomear.json()["primeira"]
    finally:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                """
                UPDATE tipo_de_parte
                   SET nome = %s, ativo = %s, para_irmas = %s, para_irmaos = %s
                 WHERE id = %s
                """,
                (
                    leitura["nome"],
                    leitura["ativo"],
                    leitura["para_irmas"],
                    leitura["para_irmaos"],
                    leitura["id"],
                ),
            )


def test_parte_que_nao_existe_e_404(cliente: TestClient, administrador: None) -> None:
    assert cliente.get("/api/tipos-de-parte/999999999").status_code == 404
    resposta = cliente.put(
        "/api/tipos-de-parte/999999999",
        json={"nome": "X", "para_irmas": True, "para_irmaos": False, "ativo": True},
        headers=_csrf(cliente),
    )
    assert resposta.status_code == 404


# ---------------------------------------------------------------------
# As marcas guardadas
# ---------------------------------------------------------------------


def test_tirar_as_irmas_guarda_a_marca_e_voltar_a_devolve(
    cliente: TestClient,
    administrador: None,
    tipos: list[int],
    criadas: list[int],
    partes_criadas: list[int],
) -> None:
    parte = _criar_parte(cliente, partes_criadas, f"{PREFIXO} Guardada")
    irma = _cadastrar(
        cliente, criadas, "Irmã Teste Cadastro Alfa", partes=[tipos[0], parte["id"]]
    )

    _editar_parte(cliente, parte, para_irmas=False, para_irmaos=True)
    agora = _pessoa(cliente, irma["id"])
    assert agora["partes"] == [tipos[0]]

    # Editar a irmã com a parte fora do formulário não pode apagar a marca.
    assert (
        _editar_pessoa(
            cliente, agora, nome="Irmã Teste Cadastro Alfa Editada"
        ).status_code
        == 200
    )

    _editar_parte(cliente, parte, para_irmas=True, para_irmaos=False)
    assert _pessoa(cliente, irma["id"])["partes"] == [tipos[0], parte["id"]]


def test_as_marcadas_contam_quem_perde_a_parte(
    cliente: TestClient,
    administrador: None,
    criadas: list[int],
    partes_criadas: list[int],
) -> None:
    parte = _criar_parte(
        cliente, partes_criadas, f"{PREFIXO} Contada", para_irmas=True, para_irmaos=True
    )
    _cadastrar(cliente, criadas, "Irmã Teste Cadastro Bravo", partes=[parte["id"]])
    _cadastrar(cliente, criadas, "Irmã Teste Cadastro Charlie", partes=[parte["id"]])
    _cadastrar(
        cliente,
        criadas,
        "Irmão Teste Cadastro Delta",
        grupo="irmao",
        partes=[parte["id"]],
    )
    # Quem está desativada não está na escala, e não conta.
    desativada = _cadastrar(
        cliente, criadas, "Irmã Teste Cadastro Eco", partes=[parte["id"]]
    )
    _editar_pessoa(cliente, desativada, ativa=False)

    marcadas = cliente.get(f"/api/tipos-de-parte/{parte['id']}").json()["marcadas"]

    assert marcadas == {"irmas": 2, "irmaos": 1}


# ---------------------------------------------------------------------
# Os irmãos
# ---------------------------------------------------------------------


def test_o_irmao_nasce_irmao_e_so_com_partes_de_irmaos(
    cliente: TestClient, administrador: None, tipos: list[int], criadas: list[int]
) -> None:
    partes = _da_migracao(cliente)
    leitura = partes["leitura"]["id"]

    irmao = _cadastrar(
        cliente,
        criadas,
        "Irmão Teste Cadastro Foxtrot",
        grupo="irmao",
        partes=[leitura],
    )
    so_de_irmas = next(t for t in tipos if t != partes["explicando"]["id"])
    recusado = _tentar_cadastrar(
        cliente,
        criadas,
        "Irmão Teste Cadastro Golf",
        grupo="irmao",
        partes=[so_de_irmas],
    )
    irma_na_leitura = _tentar_cadastrar(
        cliente, criadas, "Irmã Teste Cadastro Hotel", partes=[leitura]
    )

    assert irmao["grupo"] == "irmao"
    assert irmao["partes"] == [leitura]
    assert recusado.status_code == 422
    assert recusado.json()["detail"] == "tipo_de_parte_invalido"
    assert irma_na_leitura.status_code == 422


def test_o_irmao_nao_e_so_ajudante(
    cliente: TestClient, administrador: None, criadas: list[int]
) -> None:
    resposta = _tentar_cadastrar(
        cliente,
        criadas,
        "Irmão Teste Cadastro India",
        grupo="irmao",
        so_ajudante=True,
    )

    assert resposta.status_code == 422


def test_discurso_sem_explicando_e_recusado(
    cliente: TestClient, administrador: None, criadas: list[int]
) -> None:
    partes = _da_migracao(cliente)
    discurso, explicando = partes["discurso"]["id"], partes["explicando"]["id"]

    so_um = _tentar_cadastrar(
        cliente,
        criadas,
        "Irmão Teste Cadastro Juliett",
        grupo="irmao",
        partes=[discurso],
    )
    os_dois = _cadastrar(
        cliente,
        criadas,
        "Irmão Teste Cadastro Kilo",
        grupo="irmao",
        partes=[discurso, explicando],
    )
    editado = _editar_pessoa(cliente, os_dois, partes=[explicando])

    assert so_um.status_code == 422
    assert so_um.json()["detail"] == "fila_incompleta"
    assert sorted(os_dois["partes"]) == sorted([discurso, explicando])
    assert editado.status_code == 422


def test_a_fila_dos_irmaos_volta_inteira_quando_a_parte_reabre(
    cliente: TestClient,
    administrador: None,
    criadas: list[int],
    partes_criadas: list[int],
) -> None:
    # Duas partes de irmãos na mesma fila, como Discurso e Explicando. A
    # fila não se escolhe pela tela, então ela é ligada aqui, nas partes
    # que o teste criou.
    a = _criar_parte(
        cliente, partes_criadas, f"{PREFIXO} Fila A", para_irmas=False, para_irmaos=True
    )
    b = _criar_parte(
        cliente, partes_criadas, f"{PREFIXO} Fila B", para_irmas=False, para_irmaos=True
    )
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "UPDATE tipo_de_parte SET fila_dos_irmaos = %s WHERE id = %s",
            (a["id"], b["id"]),
        )
    b = cliente.get(f"/api/tipos-de-parte/{b['id']}").json()

    # Com B fechada aos irmãos, o irmão é cadastrado só com A...
    _editar_parte(cliente, b, para_irmas=True, para_irmaos=False)
    irmao = _cadastrar(
        cliente, criadas, "Irmão Teste Cadastro Lima", grupo="irmao", partes=[a["id"]]
    )
    assert irmao["partes"] == [a["id"]]

    # ...e, reaberta, B volta para ele sozinha, pela fila.
    _editar_parte(cliente, b, para_irmas=False, para_irmaos=True)
    assert _pessoa(cliente, irmao["id"])["partes"] == [a["id"], b["id"]]


def test_editar_o_irmao_nao_apaga_a_marca_da_parte_fechada(
    cliente: TestClient,
    administrador: None,
    criadas: list[int],
    partes_criadas: list[int],
) -> None:
    # A mesma promessa da irmã, do lado do irmão: a parte fechada aos irmãos
    # sai do formulário, e editar o nome dele não pode apagar a marca.
    a = _criar_parte(
        cliente,
        partes_criadas,
        f"{PREFIXO} Irmao A",
        para_irmas=False,
        para_irmaos=True,
    )
    b = _criar_parte(
        cliente,
        partes_criadas,
        f"{PREFIXO} Irmao B",
        para_irmas=False,
        para_irmaos=True,
    )
    irmao = _cadastrar(
        cliente,
        criadas,
        "Irmão Teste Cadastro Oscar",
        grupo="irmao",
        partes=[a["id"], b["id"]],
    )

    _editar_parte(cliente, b, para_irmas=True, para_irmaos=False)
    agora = _pessoa(cliente, irmao["id"])
    assert agora["partes"] == [a["id"]]
    assert (
        _editar_pessoa(
            cliente, agora, nome="Irmão Teste Cadastro Oscar Editado"
        ).status_code
        == 200
    )

    _editar_parte(cliente, b, para_irmas=False, para_irmaos=True)
    assert _pessoa(cliente, irmao["id"])["partes"] == [a["id"], b["id"]]


def test_os_irmaos_ficam_fora_da_fila_das_irmas(
    cliente: TestClient, administrador: None, criadas: list[int]
) -> None:
    leitura = _da_migracao(cliente)["leitura"]["id"]
    irmao = _cadastrar(
        cliente, criadas, "Irmão Teste Cadastro Mike", grupo="irmao", partes=[leitura]
    )

    fila = {p["pessoa_id"] for p in cliente.get("/api/fila").json()}

    assert irmao["id"] not in fila


def test_ausentes_na_data_inclui_os_irmaos(
    cliente: TestClient, administrador: None, criadas: list[int]
) -> None:
    leitura = _da_migracao(cliente)["leitura"]["id"]
    irmao = _cadastrar(
        cliente,
        criadas,
        "Irmão Teste Cadastro November",
        grupo="irmao",
        partes=[leitura],
    )
    cliente.post(
        f"/api/pessoas/{irmao['id']}/ausencias",
        json={"inicio": "2099-03-01", "fim": "2099-03-10"},
        headers=_csrf(cliente),
    )

    ausentes = cliente.get("/api/ausentes?em=2099-03-05").json()
    depois = cliente.get("/api/ausentes?em=2099-03-11").json()

    assert {"pessoa_id": irmao["id"], "ate": "2099-03-10"} in ausentes
    assert all(a["pessoa_id"] != irmao["id"] for a in depois)


def test_a_sugestao_recusa_parte_que_nao_e_do_grupo_pedido(
    cliente: TestClient, administrador: None
) -> None:
    # Uma parte só de irmãs não é de irmão: pedir "irmao" para ela é erro de
    # quem chamou, e sai como tipo não encontrado, antes de ler o histórico.
    lista = cliente.get("/api/tipos-de-parte").json()
    so_de_irmas = next(
        t["id"] for t in lista if t["para_irmas"] and not t["para_irmaos"]
    )

    resposta = cliente.post(
        "/api/sugestao",
        json={
            "data": "2999-07-07",
            "partes": [{"tipo_de_parte_id": so_de_irmas, "grupo": "irmao"}],
            "ocupadas": [],
        },
        headers=_csrf(cliente),
    )

    assert resposta.status_code == 422
    assert resposta.json()["detail"] == "tipo_nao_encontrado"


# ---------------------------------------------------------------------
# Nomes numa forma só
# ---------------------------------------------------------------------


def test_o_nome_da_pessoa_e_gravado_numa_forma_so(
    cliente: TestClient, administrador: None, tipos: list[int], criadas: list[int]
) -> None:
    # O "ã" decomposto (a + til combinante), dois espaços e um espaço não
    # separável: na tela, o mesmo nome; em bytes, outro.
    digitado = "  Irma\u0303 Teste  Cadastro\u00a0Papa "

    pessoa = _cadastrar(cliente, criadas, digitado, partes=[tipos[0]])

    assert pessoa["nome"] == "Irmã Teste Cadastro Papa"


def test_a_leitura_com_o_acento_escrito_de_outro_jeito_e_repetida(
    cliente: TestClient, administrador: None, partes_criadas: list[int]
) -> None:
    # "í" como "i" mais o acento combinante: sem a normalização, passaria
    # como uma segunda Leitura da Bíblia.
    leitura = _da_migracao(cliente)["leitura"]
    decomposto = leitura["nome"].replace("\u00ed", "i\u0301")
    assert decomposto != leitura["nome"]

    resposta = cliente.post(
        "/api/tipos-de-parte",
        json={"nome": decomposto, "para_irmas": False, "para_irmaos": True},
        headers=_csrf(cliente),
    )
    if resposta.status_code == 201:
        partes_criadas.append(int(resposta.json()["id"]))

    assert resposta.status_code == 409
    assert resposta.json()["detail"] == "nome_repetido"
