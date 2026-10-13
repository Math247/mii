"""Testes das rotas de pessoas e de tipos de parte.

Cada grupo aqui corresponde a uma promessa que a API faz: quem pode ler,
quem pode gravar, o que ela aceita, o que ela nunca devolve, e que uma
gravação que falha no meio não deixa metade feita.

**Estes testes rodam no mesmo banco do desenvolvimento.** Por isso nenhum
deles apaga a tabela inteira: cada pessoa criada tem o id anotado e é
apagada no fim, e só ela. Um `DELETE FROM pessoa` num teste apagaria o
cadastro de verdade de quem roda os testes na própria máquina. Pelo
mesmo motivo, os ids dos tipos de parte são lidos da API, e não escritos
à mão: o banco de quem roda pode não ter os tipos nos ids 1 a 4.

Os nomes são claramente inventados, pela regra de dados pessoais do
projeto.
"""

from collections.abc import Callable, Iterator
from typing import Any

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from psycopg_pool import PoolTimeout

from app import pessoas
from app.banco import conexao
from app.csrf import CABECALHO
from app.dependencias import (
    exigir_administrador,
    exigir_csrf,
    exigir_escrita_do_territorio,
)
from app.main import app
from app.sessoes import COOKIE_CSRF

pytestmark = pytest.mark.banco

NOME = "Irmã Teste Alfa"


# ---------------------------------------------------------------------
# Preparação
# ---------------------------------------------------------------------


@pytest.fixture
def pessoa(cliente: TestClient, tipos: list[int], criadas: list[int]) -> dict[str, Any]:
    """Uma pessoa já cadastrada, com a primeira parte."""
    return _cadastrar(cliente, criadas, partes=[tipos[0]])


def _csrf(cliente: TestClient) -> dict[str, str]:
    """O cabeçalho que o front copia do cookie em toda escrita."""
    return {CABECALHO: cliente.cookies[COOKIE_CSRF]}


def _cadastrar(cliente: TestClient, criadas: list[int], **dados: Any) -> dict[str, Any]:
    corpo = {"nome": NOME} | dados
    resposta = cliente.post("/api/pessoas", json=corpo, headers=_csrf(cliente))
    assert resposta.status_code == 201, resposta.text
    pessoa: dict[str, Any] = resposta.json()
    criadas.append(int(pessoa["id"]))
    return pessoa


def _quantas() -> int:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT count(*) FROM pessoa")
        linha = cursor.fetchone()
    assert linha is not None
    return int(linha[0])


def _anotar_se_criou(resposta: Any, criadas: list[int]) -> None:
    """Se uma recusa falhar e a pessoa for gravada, ela ainda é apagada.

    Sem isto, uma regressão que deixasse o POST passar faria o teste
    falhar -- e deixaria a pessoa no banco de quem rodou.
    """
    if resposta.status_code == 201:
        criadas.append(int(resposta.json()["id"]))


# ---------------------------------------------------------------------
# Quem pode ler e quem pode gravar
# ---------------------------------------------------------------------

# As duas rotas de escrita. Cada recusa é testada nas duas, porque a
# exigência é declarada rota por rota -- e o risco é justamente esquecer
# numa delas.
ESCRITAS = [
    ("POST", "/api/pessoas"),
    ("PUT", "/api/pessoas/1"),
]


def _corpo(tipos: list[int] | None = None) -> dict[str, Any]:
    return {"nome": NOME, "partes": [tipos[0] if tipos else 1], "ativa": True}


@pytest.mark.parametrize(
    "caminho", ["/api/pessoas", "/api/pessoas/1", "/api/tipos-de-parte"]
)
def test_sem_sessao_nao_se_le_nada(cliente: TestClient, caminho: str) -> None:
    cliente.cookies.clear()

    assert cliente.get(caminho).status_code == 401


@pytest.mark.parametrize(("metodo", "caminho"), ESCRITAS)
def test_sem_sessao_nao_se_grava_nada(
    cliente: TestClient, metodo: str, caminho: str, criadas: list[int]
) -> None:
    cliente.cookies.clear()
    antes = _quantas()

    resposta = cliente.request(metodo, caminho, json=_corpo())
    _anotar_se_criou(resposta, criadas)

    assert resposta.status_code == 401
    assert _quantas() == antes


@pytest.mark.parametrize(("metodo", "caminho"), ESCRITAS)
def test_quem_so_consulta_nao_grava(
    cliente: TestClient, consulta: None, metodo: str, caminho: str, criadas: list[int]
) -> None:
    """O papel de consulta, previsto no ADR 0005, entra em uso aqui."""
    antes = _quantas()

    resposta = cliente.request(metodo, caminho, json=_corpo(), headers=_csrf(cliente))
    _anotar_se_criou(resposta, criadas)

    assert resposta.status_code == 403
    assert resposta.json() == {"detail": "sem_permissao"}
    assert _quantas() == antes


def test_quem_so_consulta_le(cliente: TestClient, consulta: None) -> None:
    assert cliente.get("/api/pessoas").status_code == 200
    assert cliente.get("/api/tipos-de-parte").status_code == 200


@pytest.mark.parametrize(("metodo", "caminho"), ESCRITAS)
@pytest.mark.parametrize("token", [None, "um-token-que-nao-e-o-do-cookie"])
def test_gravar_sem_o_token_de_csrf_certo_e_recusado(
    cliente: TestClient,
    administrador: None,
    tipos: list[int],
    metodo: str,
    caminho: str,
    token: str | None,
    criadas: list[int],
) -> None:
    antes = _quantas()
    cabecalhos = {} if token is None else {CABECALHO: token}

    resposta = cliente.request(metodo, caminho, json=_corpo(tipos), headers=cabecalhos)
    _anotar_se_criou(resposta, criadas)

    assert resposta.status_code == 403
    assert resposta.json() == {"detail": "csrf_invalido"}
    assert _quantas() == antes


def _rotas(rotas: list[Any]) -> Iterator[APIRoute]:
    """Todas as rotas da aplicação, inclusive as de roteadores incluídos.

    A partir do FastAPI 0.14x, `include_router` não desmonta mais o
    roteador em rotas soltas: ele entra em `app.routes` como um objeto
    só, que guarda o roteador original em `original_router`. Percorrer só
    o primeiro nível não enxerga rota nenhuma de `/api` -- e foi assim que
    a primeira versão do teste abaixo passou verificando uma lista vazia.
    """
    for rota in rotas:
        if isinstance(rota, APIRoute):
            yield rota
        interno = getattr(rota, "original_router", None)
        if interno is not None:
            yield from _rotas(interno.routes)


def test_toda_rota_que_grava_exige_papel_e_csrf() -> None:
    """Um teste que olha a **estrutura**, e não o comportamento.

    Os testes acima provam que as rotas de hoje recusam. Este prova que
    nenhuma rota de amanhã vai esquecer: ele percorre todas as rotas da
    API e exige, em cada uma que não é leitura, as duas dependências. Uma
    rota nova que grave sem elas quebra a suíte no dia em que nasce.

    Login e logout ficam de fora por natureza: o login é como se ganha a
    sessão, e o logout serve a qualquer papel (e tem teste próprio de
    CSRF). Aceitar um convite também: é como uma conta nasce, então não
    há sessão nem papel a exigir (o token do convite é a credencial, e a
    rota tem testes próprios).

    **A última linha é a mais importante.** Um teste que percorre uma
    lista e confere cada item passa em silêncio quando a lista vem vazia.
    Exigir que as rotas conhecidas tenham sido encontradas é o que impede
    este teste de voltar a não testar nada.
    """
    # A inscrição no aviso da véspera também (ADR 0019): qualquer papel se
    # inscreve, e cada um mexe só na inscrição da própria conta. Ela exige
    # sessão e CSRF, e tem testes próprios.
    isentas = {
        "/api/login",
        "/api/logout",
        "/api/convites/aceitar",
        "/api/redefinicoes/usar",
        "/api/avisos/inscricao",
        # A enquete do dia (ADR 0020): o dirigente responde as saídas dele, e a
        # rota confere isso por dentro (test_enquete_do_campo.py).
        "/api/meu-campo/relatos",
        # A observação do território em mãos, pelo dirigente: idem.
        "/api/meu-campo/atribuicoes/{atribuicao_id}/nota",
    }

    def dependencias(chamadas: list[Callable[..., Any]], dependente: Any) -> None:
        for sub in dependente.dependencies:
            chamadas.append(sub.call)
            dependencias(chamadas, sub)

    conferidas = set()
    faltando = []
    do_territorio = set()
    for rota in _rotas(app.routes):
        metodos = rota.methods or set()
        if not rota.path.startswith("/api") or rota.path in isentas:
            continue
        if metodos <= {"GET", "HEAD"}:
            continue
        chamadas: list[Callable[..., Any]] = []
        dependencias(chamadas, rota.dependant)
        for metodo in metodos:
            conferidas.add((metodo, rota.path))
        # Exatamente UMA das duas exigências: a do administrador (reunião,
        # usuários) ou a do território. Nenhuma, ou as duas, é engano.
        so_um_papel = (exigir_administrador in chamadas) != (
            exigir_escrita_do_territorio in chamadas
        )
        if not so_um_papel or exigir_csrf not in chamadas:
            faltando.append(f"{sorted(metodos)} {rota.path}")
        if exigir_escrita_do_territorio in chamadas:
            for metodo in metodos:
                do_territorio.add((metodo, rota.path))

    assert faltando == []
    assert {
        ("POST", "/api/pessoas"),
        ("PUT", "/api/pessoas/{pessoa_id}"),
        ("PUT", "/api/semanas/{data}"),
    } <= conferidas
    # A lista COMPLETA do que o papel `territorio` pode alterar. Uma rota da
    # reunião que ganhasse essa exigência por engano, ou uma do campo que a
    # perdesse, quebra aqui: abrir uma permissão tem de ser um ato
    # consciente, com esta lista editada de propósito.
    assert do_territorio == {
        ("POST", "/api/territorios"),
        ("PUT", "/api/territorios/{territorio_id}"),
        ("PUT", "/api/dias-do-campo/{dia}"),
        ("POST", "/api/saidas-do-campo"),
        ("PUT", "/api/saidas-do-campo/{saida_id}"),
        ("PUT", "/api/territorios/{territorio_id}/foto"),
        ("DELETE", "/api/territorios/{territorio_id}/foto"),
        ("PUT", "/api/mapa-dos-territorios"),
        ("DELETE", "/api/mapa-dos-territorios"),
        ("POST", "/api/campo/feitos"),
        ("PUT", "/api/campo/feitos/{feito_id}"),
        ("DELETE", "/api/campo/feitos/{feito_id}"),
        ("POST", "/api/campo/atribuicoes"),
        ("PUT", "/api/campo/atribuicoes/{atribuicao_id}/nota"),
        ("POST", "/api/campo/atribuicoes/{atribuicao_id}/liberar"),
        ("POST", "/api/campo/atribuicoes/{atribuicao_id}/terminar"),
        ("POST", "/api/campo/atribuicoes/{atribuicao_id}/devolver"),
        ("POST", "/api/campo/atribuicoes/{atribuicao_id}/pausar"),
        ("POST", "/api/campo/pausadas/retomar"),
        ("PUT", "/api/campo/semanas-fechadas/{segunda}"),
        ("PUT", "/api/campo/sem-saida/{data}/{posicao}"),
        ("DELETE", "/api/campo/sem-saida/{data}/{posicao}"),
        ("PUT", "/api/campo/escala/{data}/{posicao}"),
        ("DELETE", "/api/campo/escala/{data}/{posicao}"),
        ("POST", "/api/campanha"),
        ("POST", "/api/campanha/encerrar"),
        ("POST", "/api/campo/visita/encerrar"),
    }


def test_apagar_uma_pessoa_tem_rota_e_o_resto_esta_em_test_apagar_pessoa(
    cliente: TestClient, administrador: None, pessoa: dict[str, Any]
) -> None:
    """Apagar existe (decisão do dono), e leva junto o que é da pessoa.

    Os casos com histórico, as ausências e o campo estão em `test_apagar_pessoa`.
    """
    resposta = cliente.delete(f"/api/pessoas/{pessoa['id']}", headers=_csrf(cliente))

    assert resposta.status_code == 204


# ---------------------------------------------------------------------
# Os tipos de parte
# ---------------------------------------------------------------------


def test_os_quatro_tipos_vem_na_ordem_da_reuniao(
    cliente: TestClient, administrador: None
) -> None:
    # A ordem relativa, e não a lista exata: quem roda os testes pode ter
    # acrescentado um tipo no próprio banco.
    nomes = [t["nome"] for t in cliente.get("/api/tipos-de-parte").json()]
    do_piloto = [
        "Iniciando conversas",
        "Cultivando o interesse",
        "Explicando suas crenças",
        "Fazendo discípulos",
    ]

    assert [n for n in nomes if n in do_piloto] == do_piloto


# ---------------------------------------------------------------------
# Cadastrar, ler e editar
# ---------------------------------------------------------------------


def test_cadastrar_devolve_a_pessoa_com_as_partes_em_ordem(
    cliente: TestClient, administrador: None, tipos: list[int], criadas: list[int]
) -> None:
    # Pedidas fora de ordem e com repetição: voltam na ordem da reunião,
    # sem repetir.
    pessoa = _cadastrar(cliente, criadas, partes=[tipos[3], tipos[1], tipos[1]])

    assert pessoa["nome"] == NOME
    assert pessoa["so_ajudante"] is False
    assert pessoa["ativa"] is True
    assert pessoa["partes"] == [tipos[1], tipos[3]]


def test_o_nome_e_gravado_sem_espacos_nas_pontas(
    cliente: TestClient, administrador: None, tipos: list[int], criadas: list[int]
) -> None:
    pessoa = _cadastrar(cliente, criadas, nome=f"   {NOME}  ", partes=[tipos[0]])

    assert pessoa["nome"] == NOME


def test_so_ajudante_e_cadastrada_sem_partes(
    cliente: TestClient, administrador: None, criadas: list[int]
) -> None:
    pessoa = _cadastrar(cliente, criadas, so_ajudante=True, partes=[])

    assert pessoa["so_ajudante"] is True
    assert pessoa["partes"] == []


def test_a_lista_traz_quem_foi_cadastrada(
    cliente: TestClient, administrador: None, pessoa: dict[str, Any]
) -> None:
    assert pessoa in cliente.get("/api/pessoas").json()


def test_buscar_uma_pessoa_e_uma_que_nao_existe(
    cliente: TestClient, administrador: None, pessoa: dict[str, Any]
) -> None:
    assert cliente.get(f"/api/pessoas/{pessoa['id']}").json() == pessoa

    resposta = cliente.get("/api/pessoas/999999999")
    assert resposta.status_code == 404
    assert resposta.json() == {"detail": "pessoa_nao_encontrada"}


def test_editar_substitui_os_dados_e_as_partes(
    cliente: TestClient, administrador: None, tipos: list[int], criadas: list[int]
) -> None:
    pessoa = _cadastrar(cliente, criadas, partes=[tipos[0], tipos[1]])

    resposta = cliente.put(
        f"/api/pessoas/{pessoa['id']}",
        json={"nome": "Irmã Teste Beta", "partes": [tipos[2]], "ativa": True},
        headers=_csrf(cliente),
    )

    assert resposta.status_code == 200
    assert resposta.json()["nome"] == "Irmã Teste Beta"
    # Substituídas, não somadas: as duas primeiras saem.
    assert resposta.json()["partes"] == [tipos[2]]


def test_desativar_mantem_a_pessoa_na_lista(
    cliente: TestClient, administrador: None, pessoa: dict[str, Any]
) -> None:
    """Desativada sai da escala, mas não some: a tela mostra num grupo à parte."""
    cliente.put(
        f"/api/pessoas/{pessoa['id']}",
        json={"nome": NOME, "partes": pessoa["partes"], "ativa": False},
        headers=_csrf(cliente),
    )

    lista = cliente.get("/api/pessoas").json()
    desativada = next(p for p in lista if p["id"] == pessoa["id"])
    assert desativada["ativa"] is False


def test_cadastrar_desativada_sem_partes_e_aceito(
    cliente: TestClient, administrador: None, criadas: list[int]
) -> None:
    pessoa = _cadastrar(cliente, criadas, ativa=False, partes=[])
    assert pessoa["ativa"] is False
    assert pessoa["partes"] == []


def test_reativar_sem_partes_e_recusado(
    cliente: TestClient, administrador: None, criadas: list[int]
) -> None:
    pessoa = _cadastrar(cliente, criadas, ativa=False, partes=[])
    resposta = cliente.put(
        f"/api/pessoas/{pessoa['id']}",
        json={"nome": pessoa["nome"], "partes": [], "ativa": True},
        headers=_csrf(cliente),
    )
    assert resposta.status_code == 422
    assert ("partes", "partes_obrigatorias") in _erros(resposta.json())


def test_editar_quem_nao_existe_e_404_mesmo_com_tipo_invalido(
    cliente: TestClient, administrador: None
) -> None:
    """O id errado é o erro mais fundamental, e é ele que responde primeiro."""
    resposta = cliente.put(
        "/api/pessoas/999999999",
        json={"nome": NOME, "partes": [999999], "ativa": True},
        headers=_csrf(cliente),
    )

    assert resposta.status_code == 404


# ---------------------------------------------------------------------
# O que a API recusa
# ---------------------------------------------------------------------


def _erros(resposta_json: dict[str, Any]) -> list[tuple[str, str]]:
    """Cada problema como (último pedaço do campo, tipo)."""
    return [(p["campo"][-1], p["tipo"]) for p in resposta_json["detail"]]


@pytest.mark.parametrize(
    ("corpo", "esperado"),
    [
        ({"nome": "   ", "partes": ["t0"]}, ("nome", "nome_vazio")),
        ({"nome": "x" * 101, "partes": ["t0"]}, ("nome", "string_too_long")),
        # NUL: o PostgreSQL recusa em `text`, e sem a validação viraria 500.
        (
            {"nome": "Irmã\x00Alfa", "partes": ["t0"]},
            ("nome", "nome_caractere_invalido"),
        ),
        # Espaço de largura zero: passaria pelo strip() e gravaria um nome
        # que aparece vazio.
        ({"nome": "​", "partes": ["t0"]}, ("nome", "nome_caractere_invalido")),
        # Inversão bidirecional: o nome se exibiria de trás para frente.
        ({"nome": "Irmã‮Alfa", "partes": ["t0"]}, ("nome", "nome_caractere_invalido")),
        ({"nome": NOME, "partes": []}, ("partes", "partes_obrigatorias")),
        ({"nome": NOME}, ("partes", "partes_obrigatorias")),
        (
            {"nome": NOME, "so_ajudante": True, "partes": ["t0"]},
            ("partes", "so_ajudante_sem_partes"),
        ),
        ({"nome": NOME, "partes": [0]}, (0, "greater_than")),
        ({"nome": NOME, "partes": list(range(1, 22))}, ("partes", "too_long")),
    ],
)
def test_entrada_invalida_e_recusada_com_o_campo_e_o_motivo(
    cliente: TestClient,
    administrador: None,
    tipos: list[int],
    corpo: dict[str, Any],
    esperado: tuple[Any, str],
    criadas: list[int],
) -> None:
    # "t0" é o marcador do primeiro tipo real, lido da API.
    if "partes" in corpo:
        corpo = corpo | {
            "partes": [tipos[0] if p == "t0" else p for p in corpo["partes"]]
        }

    resposta = cliente.post("/api/pessoas", json=corpo, headers=_csrf(cliente))
    _anotar_se_criou(resposta, criadas)

    assert resposta.status_code == 422
    assert esperado in _erros(resposta.json())


def test_tipo_de_parte_inexistente_e_recusado_sem_gravar_nada(
    cliente: TestClient, administrador: None, tipos: list[int], criadas: list[int]
) -> None:
    antes = _quantas()
    inexistente = max(tipos) + 1000

    resposta = cliente.post(
        "/api/pessoas",
        json={"nome": NOME, "partes": [tipos[0], inexistente]},
        headers=_csrf(cliente),
    )
    _anotar_se_criou(resposta, criadas)

    assert resposta.status_code == 422
    assert resposta.json() == {"detail": "tipo_de_parte_invalido"}
    assert _quantas() == antes


def test_o_erro_de_validacao_nao_devolve_o_que_foi_enviado(
    cliente: TestClient, administrador: None, tipos: list[int]
) -> None:
    """O tratador do main.py descarta o valor recebido -- vale aqui também."""
    nome_longo = "Nome Que Nao Deveria Voltar " * 5

    resposta = cliente.post(
        "/api/pessoas",
        json={"nome": nome_longo, "partes": [tipos[0]]},
        headers=_csrf(cliente),
    )

    assert resposta.status_code == 422
    assert "Nao Deveria Voltar" not in resposta.text


# ---------------------------------------------------------------------
# A transação: falhar no meio não deixa metade feita
# ---------------------------------------------------------------------


def _explodir(*_: object) -> None:
    raise RuntimeError("falha provocada no meio da gravação")


def test_cadastro_que_falha_nas_partes_nao_deixa_a_pessoa(
    cliente: TestClient, tipos: list[int], monkeypatch: pytest.MonkeyPatch
) -> None:
    """A pessoa é gravada primeiro; as partes, depois. Se as partes falham,
    a pessoa tem de sumir junto -- senão sobraria uma irmã sem as partes
    que foram pedidas para ela.

    O teste provoca a falha exatamente entre as duas gravações. Só
    conferir que um tipo inválido é recusado não provaria isto: a recusa
    poderia estar acontecendo antes de qualquer gravação.
    """
    antes = _quantas()
    monkeypatch.setattr(pessoas, "_gravar_partes", _explodir)

    with pytest.raises(RuntimeError, match="falha provocada"):
        pessoas.criar(NOME, False, [tipos[0]])

    assert _quantas() == antes


def test_edicao_que_falha_nas_partes_mantem_as_antigas(
    cliente: TestClient,
    tipos: list[int],
    pessoa: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A edição apaga as partes antigas antes de gravar as novas. Se a
    gravação falha, o apagamento e a troca de nome têm de ser desfeitos."""
    monkeypatch.setattr(pessoas, "_gravar_partes", _explodir)

    with pytest.raises(RuntimeError, match="falha provocada"):
        pessoas.atualizar(pessoa["id"], "Outro Nome", False, True, [tipos[2]])

    monkeypatch.undo()
    depois = pessoas.buscar(pessoa["id"])
    assert depois is not None
    assert depois.nome == NOME
    assert list(depois.partes) == pessoa["partes"]


# ---------------------------------------------------------------------
# Cache e saturação
# ---------------------------------------------------------------------


def test_as_respostas_de_sucesso_nao_vao_para_cache(
    cliente: TestClient, administrador: None, tipos: list[int], criadas: list[int]
) -> None:
    """As respostas carregam nomes de pessoas, que são dado de terceiro."""
    criada = cliente.post(
        "/api/pessoas",
        json={"nome": NOME, "partes": [tipos[0]]},
        headers=_csrf(cliente),
    )
    _anotar_se_criou(criada, criadas)
    editada = cliente.put(
        f"/api/pessoas/{criada.json()['id']}",
        json={"nome": NOME, "partes": [tipos[0]], "ativa": True},
        headers=_csrf(cliente),
    )

    for resposta in [
        cliente.get("/api/pessoas"),
        cliente.get("/api/tipos-de-parte"),
        cliente.get(f"/api/pessoas/{criada.json()['id']}"),
        criada,
        editada,
    ]:
        assert resposta.headers["cache-control"] == "no-store"


def test_pool_esgotado_responde_503_e_nao_500(
    cliente: TestClient, administrador: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Sem conexão livre, o serviço está ocupado, não quebrado.

    Um 500 levaria o orquestrador a reiniciar um processo que só estava
    cheio. O tratador global do main.py é o que garante o 503 nas rotas
    que não tratam o PoolTimeout uma a uma.
    """

    def esgotado() -> None:
        raise PoolTimeout("sem conexão livre")

    monkeypatch.setattr(pessoas, "listar", esgotado)

    resposta = cliente.get("/api/pessoas")

    assert resposta.status_code == 503
    assert resposta.json() == {"detail": "tente_novamente"}
    assert resposta.headers["retry-after"] == "5"
