"""Testes das regras do rodízio: a fila e a sugestão de duplas.

A maior parte não toca no banco: o `Rodizio` recebe o cadastro e o
histórico como listas, e cada teste monta só o pedaço de histórico que a
regra precisa. Os testes da rota, no fim, rodam no banco de dev com as
pessoas criadas pelo próprio teste e datas em 2999.

Vêm da versão anterior do Mii (commit 840809c) os testes da fila, do par
direcionado, de quem só faz ajudante, da alternância, da mesma noite, do
rascunho e do beco sem saída. Dois ficaram para trás de propósito: o do
"ciclo", conceito que o dono tirou do modelo em 26/09/2026, e o das
"parcerias restantes", que nenhuma tela pede.

Os nomes são inventados, pela regra de dados pessoais do projeto.
"""

import datetime
import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import pessoas, rodizio
from app.banco import conexao
from app.csrf import CABECALHO
from app.main import TAMANHO_MAXIMO_DO_CORPO
from app.rodizio import Feita, PedidoDeParte, Rodizio
from app.sessoes import COOKIE_CSRF

TIPO = 1
OUTRO_TIPO = 2
TODOS_OS_TIPOS = (1, 2, 3, 4)

A, B, C, D, E, F = 1, 2, 3, 4, 5, 6
NOMES = {
    A: "Irmã Alfa",
    B: "Irmã Bravo",
    C: "Irmã Charlie",
    D: "Irmã Delta",
    E: "Irmã Echo",
    F: "Irmã Foxtrot",
}


def irma(
    id_: int,
    *,
    so_ajudante: bool = False,
    partes: tuple[int, ...] = TODOS_OS_TIPOS,
    ativa: bool = True,
    nome: str | None = None,
) -> pessoas.Pessoa:
    return pessoas.Pessoa(
        id=id_,
        nome=nome or NOMES[id_],
        so_ajudante=so_ajudante,
        ativa=ativa,
        partes=() if so_ajudante else partes,
    )


def feita(data: str, principal: int, ajudante: int) -> Feita:
    return Feita(datetime.date.fromisoformat(data), principal, ajudante)


def ids(fila: list[pessoas.Pessoa]) -> list[int]:
    return [p.id for p in fila]


def dupla(rodizio: Rodizio, **kwargs: Any) -> tuple[int, int, tuple[str, ...]]:
    sugestao = rodizio.sugerir(TIPO, **kwargs)
    assert sugestao is not None
    assert sugestao.ajudante_id is not None
    return (sugestao.principal_id, sugestao.ajudante_id, sugestao.etiquetas)


# ---------------------------------------------------------------------
# A fila
# ---------------------------------------------------------------------


def test_fila_poe_quem_nunca_fez_na_frente() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [feita("2026-10-07", A, B)])

    assert ids(rodizio.fila()) == [C, A, B]


def test_fila_vai_de_quem_fez_ha_mais_tempo_para_a_mais_recente() -> None:
    cadastro = [irma(A), irma(B), irma(C), irma(D)]

    antes = Rodizio(cadastro, [feita("2026-10-07", A, B), feita("2026-10-14", C, D)])
    depois = Rodizio(cadastro, [feita("2026-10-14", A, B), feita("2026-10-07", C, D)])

    assert ids(antes.fila()) == [A, B, C, D]
    assert ids(depois.fila()) == [C, D, A, B]


def test_empate_se_desfaz_pela_ordem_alfabetica_do_portugues() -> None:
    # "Épsilon" vai entre "Delta" e "Zeta". Comparando códigos de
    # caractere, ela iria para o fim: o É vem depois de todo o alfabeto.
    cadastro = [
        irma(1, nome="Irmã Zeta"),
        irma(2, nome="Irmã Épsilon"),
        irma(3, nome="Irmã Delta"),
    ]

    assert ids(Rodizio(cadastro, []).fila()) == [3, 2, 1]


def test_ultima_parte_e_a_mais_recente_com_o_papel() -> None:
    rodizio = Rodizio(
        [irma(A), irma(B), irma(C)],
        [feita("2026-10-14", B, A), feita("2026-10-07", A, C)],
    )

    ultima = rodizio.ultima(A)
    assert ultima is not None
    assert (ultima.data, ultima.papel) == (datetime.date(2026, 10, 14), "ajudante")
    assert rodizio.ultima(D) is None


def test_desativada_sai_da_fila_mas_o_par_dela_continua_valendo() -> None:
    rodizio = Rodizio(
        [irma(A), irma(B, ativa=False), irma(C)], [feita("2026-10-07", A, B)]
    )

    assert ids(rodizio.fila()) == [C, A]
    assert rodizio.par_feito(A, B)
    sugestao = rodizio.sugerir(TIPO)
    assert sugestao is not None
    assert B not in (sugestao.principal_id, sugestao.ajudante_id)


# ---------------------------------------------------------------------
# Regra 1: o par não se repete na mesma direção
# ---------------------------------------------------------------------


def test_os_pares_vem_das_duas_fontes_cada_um_na_sua_direcao() -> None:
    rodizio = Rodizio(
        [irma(A), irma(B), irma(C)],
        [feita("2026-10-07", B, A), feita("2026-10-14", B, A)],
        importados=[(A, C)],
    )

    # O mesmo par duas vezes é um par só; a direção separa (B, A) de (A, B).
    assert rodizio.pares() == [(A, C), (B, A)]


def test_o_par_e_direcionado() -> None:
    rodizio = Rodizio([irma(A), irma(B)], [feita("2026-10-07", A, B)])

    assert rodizio.par_feito(A, B)
    assert not rodizio.par_feito(B, A)


def test_a_sugestao_nunca_repete_um_par_ja_feito_na_mesma_direcao() -> None:
    # Todas empatadas, e a primeira da fila (Alfa) já foi principal com a
    # segunda (Bravo). A sugestão pula para a terceira.
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [], importados=[(A, B)])

    assert dupla(rodizio) == (A, C, ())


def test_o_par_importado_do_notion_conta_mas_nao_mexe_na_fila() -> None:
    rodizio = Rodizio([irma(A), irma(B)], [], importados=[(A, B)])

    assert rodizio.par_feito(A, B)
    assert ids(rodizio.fila()) == [A, B]
    # A direção que falta é a que a sugestão oferece -- e, como é a
    # invertida de um par feito, avisa.
    assert dupla(rodizio) == (B, A, ("dupla_invertida",))


def test_antes_de_repetir_um_par_a_sugestao_tenta_outra_principal() -> None:
    # Alfa já fez com as duas, nas duas direções. Bravo e Charlie, não.
    rodizio = Rodizio(
        [irma(A), irma(B), irma(C)],
        [],
        importados=[(A, B), (B, A), (A, C), (C, A)],
    )

    assert dupla(rodizio) == (B, C, ())


# ---------------------------------------------------------------------
# A dupla invertida fica para quando não houver outra
# ---------------------------------------------------------------------


def test_a_dupla_nao_volta_invertida_na_volta_seguinte() -> None:
    # O caso que o dono levantou. Alfa principal com Bravo, Charlie com
    # Delta, na mesma noite: as quatro empatam, e Alfa (principal da última
    # vez) entra como ajudante. Bravo, a primeira empatada, alternaria -- mas
    # seria a mesma dupla com os papéis trocados. A parceira é Delta.
    rodizio = Rodizio(
        [irma(A), irma(B), irma(C), irma(D)],
        [feita("2026-10-07", A, B), feita("2026-10-07", C, D)],
    )

    assert dupla(rodizio) == (D, A, ())


def test_sem_outra_parceira_a_invertida_sai_e_e_sinalizada() -> None:
    rodizio = Rodizio([irma(A), irma(B)], [feita("2026-10-07", A, B)])

    # Não é par repetido: a direção é outra, e a regra 1 não cedeu.
    assert dupla(rodizio) == (B, A, ("dupla_invertida",))


def test_a_invertida_troca_a_parceira_e_nao_a_do_topo() -> None:
    # Alfa, no topo, só tem parceira na invertida: já foi principal com
    # Bravo e com Charlie. Bravo com Charlie seria uma dupla nova, mas
    # deixaria de fora a primeira da fila. O rodízio vem antes: Alfa entra,
    # e a etiqueta avisa.
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [], importados=[(A, B), (A, C)])

    assert dupla(rodizio) == (B, A, ("dupla_invertida",))


def test_a_invertida_de_uma_dupla_do_rascunho_tambem_e_evitada() -> None:
    # Bravo principal com Alfa já está noutra parte desta semana. Alfa
    # principal com Bravo, logo em seguida, seria a mesma dupla trocada.
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [])

    assert dupla(rodizio, rascunho=[(B, A)]) == (A, C, ())


def test_a_invertida_cede_antes_da_regra_do_mes() -> None:
    # Charlie, a do topo, já tem parte no mês. Sem ela, só sobra Bravo com
    # Alfa, a invertida de 07/10. A sugestão prefere a invertida a pôr
    # Charlie duas vezes no mês.
    rodizio = Rodizio(
        [irma(A), irma(B), irma(C)],
        [feita("2026-10-07", A, B)],
        no_mes={C: (datetime.date(2026, 11, 4),)},
    )

    assert dupla(rodizio) == (B, A, ("dupla_invertida",))


# ---------------------------------------------------------------------
# Regra 2: o rodízio
# ---------------------------------------------------------------------


def test_com_todas_empatadas_a_sugestao_e_o_topo_da_fila() -> None:
    rodizio = Rodizio([irma(D), irma(C), irma(B), irma(A)], [])

    assert dupla(rodizio) == (A, B, ())


def test_pular_a_fila_por_causa_do_par_e_sinalizado() -> None:
    # Fila: Alfa (nunca fez), Bravo (07/10), Charlie (14/10). Alfa já foi
    # principal com Bravo, então a parceira é Charlie -- e Bravo, que fez parte
    # há mais tempo que Charlie, ficou de fora. Delta e Echo só existem no
    # histórico: estão desativadas.
    rodizio = Rodizio(
        [irma(A), irma(B), irma(C), irma(D, ativa=False), irma(E, ativa=False)],
        [feita("2026-10-07", B, D), feita("2026-10-14", C, E)],
        importados=[(A, B)],
    )

    assert dupla(rodizio) == (A, C, ("fora_da_ordem",))


def test_ficar_de_fora_de_um_empate_nao_e_furar_a_fila() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [], importados=[(A, B)])

    _, _, etiquetas = dupla(rodizio)
    assert "fora_da_ordem" not in etiquetas


def test_quem_ja_esta_na_reuniao_fica_de_fora() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [])

    assert dupla(rodizio, ocupadas=[A]) == (B, C, ())


def test_ninguem_e_sugerida_duas_vezes_na_mesma_semana() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(C), irma(D)], [])

    semana = rodizio.sugerir_semana([PedidoDeParte(TIPO), PedidoDeParte(TIPO)])

    assert [(s.principal_id, s.ajudante_id) for s in semana if s] == [(A, B), (C, D)]


def test_parte_sem_dupla_possivel_fica_vazia_e_a_semana_segue() -> None:
    # Delta já está noutra parte; das três que sobram, a primeira dupla
    # leva duas, e a segunda parte não tem com quem ser feita.
    rodizio = Rodizio([irma(A), irma(B), irma(C), irma(D)], [])
    ocupadas = [D]

    semana = rodizio.sugerir_semana(
        [PedidoDeParte(TIPO), PedidoDeParte(TIPO)], ocupadas
    )

    assert len(semana) == 2
    assert semana[0] is not None
    assert (semana[0].principal_id, semana[0].ajudante_id) == (A, B)
    assert semana[1] is None
    # A lista de quem chamou não é mexida: ela é da tela, não do motor.
    assert ocupadas == [D]


def test_os_pares_do_rascunho_contam_como_feitos() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [])

    assert dupla(rodizio, rascunho=iter([(A, B)])) == (A, C, ())


# ---------------------------------------------------------------------
# Regras duras: quem pode ser principal
# ---------------------------------------------------------------------


def test_quem_so_faz_ajudante_nunca_e_sugerida_como_principal() -> None:
    rodizio = Rodizio([irma(A, so_ajudante=True), irma(B)], [])

    assert dupla(rodizio) == (B, A, ())


def test_so_ajudante_vale_mesmo_com_partes_marcadas() -> None:
    # A API grava quem é só ajudante sem partes, mas a regra não pode
    # depender disso: um cadastro inconsistente -- marcado "só ajudante"
    # e com partes que sobraram -- ainda não a faz principal. Sem este
    # teste, a lista vazia de partes escondia a regra: tirá-la do código
    # não quebrava nada.
    inconsistente = pessoas.Pessoa(
        id=A, nome=NOMES[A], so_ajudante=True, ativa=True, partes=TODOS_OS_TIPOS
    )
    rodizio = Rodizio([inconsistente, irma(B)], [])

    assert dupla(rodizio) == (B, A, ())


def test_a_principal_precisa_ter_a_parte_no_cadastro() -> None:
    rodizio = Rodizio([irma(A, partes=(OUTRO_TIPO,)), irma(B)], [])

    assert dupla(rodizio) == (B, A, ())


def test_sem_principal_possivel_a_sugestao_nao_inventa() -> None:
    so_ajudantes = Rodizio([irma(A, so_ajudante=True), irma(B, so_ajudante=True)], [])
    uma_so = Rodizio([irma(A)], [])

    assert so_ajudantes.sugerir(TIPO) is None
    assert uma_so.sugerir(TIPO) is None


# ---------------------------------------------------------------------
# Regra 3: alternar principal e ajudante
# ---------------------------------------------------------------------


def test_quem_foi_principal_da_ultima_vez_entra_como_ajudante() -> None:
    # Alfa é a primeira da fila e foi principal: entra como ajudante.
    # Bravo e Charlie empatam (14/10); Bravo foi principal e Charlie, ajudante --
    # então é Charlie quem alterna para principal.
    rodizio = Rodizio(
        [irma(A), irma(B), irma(C), irma(D, ativa=False)],
        [feita("2026-10-07", A, D), feita("2026-10-14", B, C)],
    )

    assert dupla(rodizio) == (C, A, ())


def test_a_do_topo_troca_de_papel_antes_de_perder_a_vez() -> None:
    # Alfa está no topo e foi principal: preferiria ser ajudante. Mas
    # Bravo e Charlie já foram principais com ela. Em vez de pular Alfa, a
    # sugestão a mantém como principal -- o rodízio vem antes da
    # alternância -- e a etiqueta avisa. Pular para a seguinte daria
    # Bravo com Charlie, e Alfa, a que fez parte há mais tempo, ficaria
    # de fora.
    rodizio = Rodizio(
        [
            irma(A),
            irma(B),
            irma(C),
            irma(D, ativa=False),
            irma(E, ativa=False),
            irma(F, ativa=False),
        ],
        [
            feita("2026-10-07", A, D),
            feita("2026-10-14", E, B),
            feita("2026-10-21", C, F),
        ],
        importados=[(B, A), (C, A)],
    )

    # Sem parceira nova para Alfa, a invertida de (Bravo, Alfa) cede antes
    # de Alfa perder a vez.
    assert dupla(rodizio) == (
        A,
        B,
        ("dupla_invertida", "repetiu_principal", "repetiu_ajudante"),
    )


def test_a_alternancia_nao_passa_na_frente_da_fila() -> None:
    # Bravo (14/10) está à frente de Charlie (21/10). Charlie alternaria, Bravo
    # não -- mas Bravo fez parte há mais tempo, e o rodízio vem antes da
    # alternância. Bravo repete o papel, e a etiqueta avisa.
    rodizio = Rodizio(
        [
            irma(A),
            irma(B),
            irma(C),
            irma(D, ativa=False),
            irma(E, ativa=False),
            irma(F, ativa=False),
        ],
        [
            feita("2026-10-07", A, D),
            feita("2026-10-14", B, E),
            feita("2026-10-21", F, C),
        ],
    )

    assert dupla(rodizio) == (B, A, ("repetiu_principal",))


def test_repetir_o_papel_de_ajudante_tambem_e_sinalizado() -> None:
    # Bravo não tem esta parte no cadastro, então só pode entrar como
    # ajudante -- e ela foi ajudante da última vez. É preferência que
    # cede, não regra que bloqueia: a dupla sai, com a etiqueta.
    rodizio = Rodizio(
        [irma(A), irma(B, partes=(OUTRO_TIPO,)), irma(D, ativa=False)],
        [feita("2026-10-07", D, A), feita("2026-10-14", D, B)],
    )

    assert dupla(rodizio) == (A, B, ("repetiu_ajudante",))


def test_quem_so_faz_ajudante_nao_ganha_etiqueta_por_repetir_o_papel() -> None:
    rodizio = Rodizio([irma(A), irma(B, so_ajudante=True)], [feita("2026-10-07", C, B)])

    assert dupla(rodizio) == (A, B, ())


# ---------------------------------------------------------------------
# O que o dono já escolheu (parte 16)
# ---------------------------------------------------------------------


def test_com_a_principal_escolhida_a_sugestao_completa_so_a_ajudante() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [])

    assert dupla(rodizio, principal=C) == (C, A, ())


def test_com_a_ajudante_escolhida_a_sugestao_completa_so_a_principal() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [])

    assert dupla(rodizio, ajudante=A) == (B, A, ())


def test_a_escolha_do_dono_nao_passa_pelas_regras_duras() -> None:
    # Charlie é só ajudante, e Delta está desativada: nenhuma das duas o
    # sistema escolheria como principal. Mas foi o dono quem escolheu.
    rodizio = Rodizio(
        [irma(A), irma(B), irma(C, so_ajudante=True), irma(D, ativa=False)], []
    )

    assert dupla(rodizio, principal=C) == (C, A, ())
    assert dupla(rodizio, principal=D) == (D, A, ())


def test_as_etiquetas_falam_so_de_quem_o_sistema_escolheu() -> None:
    # Charlie foi principal em 14/10, mais recente que Bravo (07/10). O
    # dono a escolheu de novo como principal: nem "repetiu o papel" nem
    # "fora da ordem" são culpa da sugestão, que só escolheu Alfa, a
    # primeira da fila.
    rodizio = Rodizio(
        [irma(A), irma(B), irma(C), irma(D, ativa=False), irma(E, ativa=False)],
        [feita("2026-10-07", B, D), feita("2026-10-14", C, E)],
    )

    assert dupla(rodizio, principal=C) == (C, A, ())


def test_outra_sugestao_evita_as_duplas_recusadas() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [])

    assert dupla(rodizio, evitar=[(A, B)]) == (A, C, ())


def test_recusadas_ficam_de_fora_ate_no_beco_sem_saida() -> None:
    # Alfa e Bravo, nas duas direções, recusadas. O beco repetiria um par
    # -- mas repetir um recusado seria o sistema não ouvir.
    rodizio = Rodizio([irma(A), irma(B)], [])

    assert rodizio.sugerir(TIPO, evitar=[(A, B), (B, A)]) is None


def test_na_semana_quem_o_dono_escolheu_noutra_parte_esta_ocupada() -> None:
    # A Parte 2 já tem Alfa e Bravo. A Parte 1, vazia e primeiro na
    # ordem, não pode levar nenhuma das duas.
    rodizio = Rodizio([irma(A), irma(B), irma(C), irma(D)], [])

    semana = rodizio.sugerir_semana(
        [PedidoDeParte(TIPO), PedidoDeParte(TIPO, principal=A, ajudante=B)]
    )

    assert [(s.principal_id, s.ajudante_id, s.etiquetas) for s in semana if s] == [
        (C, D, ()),
        (A, B, ()),
    ]


def test_com_as_duas_escolhidas_a_dupla_volta_como_esta() -> None:
    # Charlie é só ajudante e foi posta como principal: é escolha do dono,
    # e nenhuma etiqueta a acusa.
    rodizio = Rodizio([irma(A), irma(C, so_ajudante=True)], [feita("2026-10-07", C, A)])

    assert dupla(rodizio, principal=C, ajudante=A) == (C, A, ())


def test_com_a_principal_escolhida_a_recusa_pode_nao_deixar_dupla() -> None:
    # Alfa é a única ajudante possível para Bravo, e foi recusada.
    rodizio = Rodizio([irma(A), irma(B)], [])

    assert rodizio.sugerir(TIPO, principal=B, evitar=[(B, A)]) is None


def test_com_a_principal_escolhida_o_beco_repete_e_so_acusa_o_par() -> None:
    # Bravo já foi principal com Alfa, a única ajudante que existe. O beco
    # repete o par, e a etiqueta avisa. Alfa, que o sistema escolheu, foi
    # ajudante da última vez e repete o papel: isso é dito. Bravo também
    # repete o papel de principal -- mas foi o dono quem a escolheu, e
    # "repetiu o papel de principal" não aparece.
    rodizio = Rodizio([irma(A), irma(B)], [feita("2026-10-07", B, A)])

    assert dupla(rodizio, principal=B) == (B, A, ("par_repetido", "repetiu_ajudante"))


def test_desativada_escolhida_como_ajudante_tambem_vale() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(D, ativa=False)], [])

    assert dupla(rodizio, ajudante=D) == (A, D, ())


def test_quem_o_dono_escolheu_vale_mesmo_se_tambem_vier_como_ocupada() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [])

    assert dupla(rodizio, principal=C, ocupadas=[C]) == (C, A, ())


def test_na_semana_a_desativada_escolhida_fica_ocupada_para_as_outras() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(C), irma(D, ativa=False)], [])

    semana = rodizio.sugerir_semana(
        [PedidoDeParte(TIPO, principal=D), PedidoDeParte(TIPO)]
    )

    assert [(s.principal_id, s.ajudante_id) for s in semana if s] == [(D, A), (B, C)]


def test_parte_a_completar_sem_tipo_e_erro_de_quem_chamou() -> None:
    rodizio = Rodizio([irma(A), irma(B)], [])

    with pytest.raises(ValueError, match="precisa do tipo"):
        rodizio.sugerir_semana([PedidoDeParte(None)])


def test_na_semana_a_parte_recusada_leva_o_evitar() -> None:
    rodizio = Rodizio([irma(A), irma(B), irma(C)], [])

    semana = rodizio.sugerir_semana([PedidoDeParte(TIPO, evitar=((A, B),))])

    assert semana[0] is not None
    assert (semana[0].principal_id, semana[0].ajudante_id) == (A, C)


# ---------------------------------------------------------------------
# O beco sem saída
# ---------------------------------------------------------------------


def test_sem_par_inedito_repete_o_mais_antigo_e_sinaliza() -> None:
    rodizio = Rodizio(
        [irma(A), irma(B)],
        [feita("2026-10-07", A, B), feita("2026-10-14", B, A)],
    )

    assert dupla(rodizio) == (A, B, ("par_repetido",))


def test_no_beco_o_par_importado_conta_como_o_mais_antigo() -> None:
    # O Notion não sabe quando Bravo foi principal com Alfa, mas foi antes
    # de o Mii existir: antes de qualquer data registrada.
    rodizio = Rodizio(
        [irma(A), irma(B)], [feita("2026-10-07", A, B)], importados=[(B, A)]
    )

    assert dupla(rodizio) == (B, A, ("par_repetido",))


def test_no_beco_o_par_do_rascunho_conta_como_o_mais_novo() -> None:
    # Sem o rascunho, o par mais antigo seria Bravo com Alfa (importado).
    # Mas ele já está noutra dupla desta semana: repeti-lo seria a mesma
    # dupla duas vezes na mesma noite. O mais antigo que sobra é Alfa com
    # Bravo, de 07/10.
    rodizio = Rodizio(
        [irma(A), irma(B)], [feita("2026-10-07", A, B)], importados=[(B, A)]
    )

    assert dupla(rodizio, rascunho=[(B, A)]) == (
        A,
        B,
        ("par_repetido", "repetiu_principal", "repetiu_ajudante"),
    )


# ---------------------------------------------------------------------
# A rota
# ---------------------------------------------------------------------

# Uma quarta só deste arquivo. Gravar uma semana apaga o que houver
# naquela data, e dividir a data com outro arquivo de teste faria um
# apagar a semana do outro se um dia rodarem ao mesmo tempo.
DATA = "2999-03-06"


@pytest.mark.banco
def test_a_fila_exige_sessao(cliente: TestClient) -> None:
    cliente.cookies.clear()

    assert cliente.get("/api/fila").status_code == 401


@pytest.mark.banco
def test_quem_so_consulta_tambem_le_a_fila(cliente: TestClient, consulta: None) -> None:
    assert cliente.get("/api/fila").status_code == 200


@pytest.mark.banco
def test_a_fila_pela_rota(
    cliente: TestClient, administrador: None, tipos: list[int], criadas: list[int]
) -> None:
    novas = []
    for letra in "ABC":
        pessoa = pessoas.criar(f"Irmã Teste Rodízio {letra}", False, tipos)
        criadas.append(pessoa.id)
        novas.append(pessoa.id)
    alfa, beta, gama = novas

    gravada = cliente.put(
        f"/api/semanas/{DATA}",
        json={
            "partes": [
                {
                    "tipo_de_parte_id": tipos[0],
                    "principal_id": alfa,
                    "ajudante_id": beta,
                }
            ]
        },
        headers={CABECALHO: cliente.cookies[COOKIE_CSRF]},
    )
    assert gravada.status_code == 200

    resposta = cliente.get("/api/fila")

    assert resposta.status_code == 200
    assert resposta.headers["Cache-Control"] == "no-store"
    fila = resposta.json()
    assert [p["posicao"] for p in fila] == list(range(1, len(fila) + 1))

    por_id = {p["pessoa_id"]: p for p in fila}
    assert por_id[gama]["ultima"] is None
    assert por_id[alfa]["ultima"] == {"data": DATA, "papel": "principal"}
    assert por_id[beta]["ultima"] == {"data": DATA, "papel": "ajudante"}
    # Quem nunca fez vem antes de quem fez; entre as duas de 2999, a
    # ordem alfabética.
    assert por_id[gama]["posicao"] < por_id[alfa]["posicao"] < por_id[beta]["posicao"]


OUTRA_DATA = "2999-03-13"


@pytest.fixture
def tres(tipos: list[int], criadas: list[int]) -> list[int]:
    """Três pessoas de teste que podem ser principal em qualquer parte."""
    novas = []
    for letra in "XYZ":
        pessoa = pessoas.criar(f"Irmã Teste Pares {letra}", False, tipos)
        criadas.append(pessoa.id)
        novas.append(pessoa.id)
    return novas


def _gravar(
    cliente: TestClient, data: str, tipo: int, principal: int, ajudante: int
) -> None:
    resposta = cliente.put(
        f"/api/semanas/{data}",
        json={
            "partes": [
                {
                    "tipo_de_parte_id": tipo,
                    "principal_id": principal,
                    "ajudante_id": ajudante,
                }
            ]
        },
        headers={CABECALHO: cliente.cookies[COOKIE_CSRF]},
    )
    assert resposta.status_code == 200


@pytest.mark.banco
def test_a_semana_em_edicao_fica_de_fora_dos_pares_e_da_fila(
    cliente: TestClient, administrador: None, tipos: list[int], tres: list[int]
) -> None:
    x, y, z = tres
    _gravar(cliente, DATA, tipos[0], x, y)
    _gravar(cliente, OUTRA_DATA, tipos[0], x, z)

    todos = cliente.get("/api/pares")
    sem_a_outra = cliente.get("/api/pares", params={"sem": OUTRA_DATA})
    fila = cliente.get("/api/fila", params={"sem": OUTRA_DATA})

    assert todos.status_code == sem_a_outra.status_code == fila.status_code == 200
    assert todos.headers["Cache-Control"] == "no-store"
    assert {"principal_id": x, "ajudante_id": y} in todos.json()
    assert {"principal_id": x, "ajudante_id": z} in todos.json()
    # Reabrir a semana de OUTRA_DATA para corrigir não pode acusar a dupla
    # dela de repetida: é ela mesma que está sendo refeita.
    assert {"principal_id": x, "ajudante_id": y} in sem_a_outra.json()
    assert {"principal_id": x, "ajudante_id": z} not in sem_a_outra.json()
    # O importado não tem data, e o `sem` não o alcança: se a dupla de
    # OUTRA_DATA também veio do Notion, ela continua valendo.
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO historico_importado_par (principal_id, ajudante_id)"
            " VALUES (%s, %s)",
            (x, z),
        )
    com_importado = cliente.get("/api/pares", params={"sem": OUTRA_DATA})
    assert {"principal_id": x, "ajudante_id": z} in com_importado.json()
    # E a fila conta a última parte de X como a de DATA, não a de OUTRA_DATA.
    por_id = {p["pessoa_id"]: p for p in fila.json()}
    assert por_id[x]["ultima"] == {"data": DATA, "papel": "principal"}
    assert por_id[z]["ultima"] is None


@pytest.mark.banco
def test_data_invalida_em_sem_e_recusada(
    cliente: TestClient, administrador: None
) -> None:
    assert cliente.get("/api/pares", params={"sem": "2026-02-30"}).status_code == 422
    resposta = cliente.get("/api/fila", params={"sem": "ontem"})
    assert resposta.status_code == 422
    # O handler de validação devolve onde e por quê, nunca o valor enviado.
    # Sem ele, o 422 padrão do FastAPI ecoaria a entrada no corpo.
    assert "ontem" not in resposta.text


@pytest.mark.banco
def test_os_pares_exigem_sessao(cliente: TestClient) -> None:
    cliente.cookies.clear()
    assert cliente.get("/api/pares").status_code == 401


@pytest.mark.banco
def test_quem_so_consulta_le_os_pares(cliente: TestClient, consulta: None) -> None:
    assert cliente.get("/api/pares").status_code == 200


# ---------------------------------------------------------------------
# A rota da sugestão (parte 16)
# ---------------------------------------------------------------------
#
# O banco de dev tem as irmãs de verdade, todas no topo da fila: quem a
# sugestão escolhe não dá para prever. Os testes conferem as garantias --
# o que o dono escolheu fica, ninguém se repete, a recusa é ouvida -- e
# nunca imprimem os ids escolhidos.

DATA_DA_SUGESTAO = "2999-03-20"


@pytest.fixture
def seis(tipos: list[int], criadas: list[int]) -> list[int]:
    """Seis pessoas de teste, o bastante para a sugestão fechar as duplas.

    Os testes que conferem uma dupla SUGERIDA não podem contar com as
    irmãs de verdade do banco de dev para completá-la: na esteira, o banco
    só tem o que os testes criam. Foi assim que dois testes passaram aqui
    e falharam lá -- a sugestão voltou `None`, corretamente, por falta de
    gente.
    """
    novas = []
    for letra in "UVWXYZ":
        pessoa = pessoas.criar(f"Irmã Teste Sugestão {letra}", False, tipos)
        criadas.append(pessoa.id)
        novas.append(pessoa.id)
    return novas


def _sugerir(cliente: TestClient, partes: list[dict[str, Any]]) -> Any:
    return cliente.post(
        "/api/sugestao",
        json={"data": DATA_DA_SUGESTAO, "partes": partes},
        headers={CABECALHO: cliente.cookies[COOKIE_CSRF]},
    )


@pytest.mark.banco
def test_a_sugestao_completa_as_partes_e_mantem_as_escolhidas(
    cliente: TestClient, administrador: None, tipos: list[int], seis: list[int]
) -> None:
    x, y, z, *_ = seis
    resposta = _sugerir(
        cliente,
        [
            {"tipo_de_parte_id": tipos[0], "principal_id": x, "ajudante_id": y},
            {"tipo_de_parte_id": tipos[0], "principal_id": z},
            {"tipo_de_parte_id": tipos[0]},
        ],
    )

    assert resposta.status_code == 200
    assert resposta.headers["Cache-Control"] == "no-store"
    completa, com_principal, vazia = resposta.json()["partes"]
    assert completa == {"principal_id": x, "ajudante_id": y, "etiquetas": []}
    assert com_principal["principal_id"] == z
    # Ninguém em duas partes, e ninguém com ela mesma.
    pessoas_da_semana = [x, y, z, com_principal["ajudante_id"]]
    pessoas_da_semana += [vazia["principal_id"], vazia["ajudante_id"]]
    assert len(set(pessoas_da_semana)) == len(pessoas_da_semana)


@pytest.mark.banco
def test_a_sugestao_ouve_a_recusa(
    cliente: TestClient, administrador: None, tipos: list[int], tres: list[int]
) -> None:
    x, _, _ = tres
    primeira = _sugerir(cliente, [{"tipo_de_parte_id": tipos[0], "principal_id": x}])
    recusada = primeira.json()["partes"][0]["ajudante_id"]

    outra = _sugerir(
        cliente,
        [
            {
                "tipo_de_parte_id": tipos[0],
                "principal_id": x,
                "evitar": [{"principal_id": x, "ajudante_id": recusada}],
            }
        ],
    )

    assert outra.status_code == 200
    assert outra.json()["partes"][0]["principal_id"] == x
    assert outra.json()["partes"][0]["ajudante_id"] != recusada


@pytest.mark.banco
def test_sugerir_e_so_para_quem_monta_a_escala(
    cliente: TestClient, consulta: None, tipos: list[int]
) -> None:
    corpo = {"data": DATA_DA_SUGESTAO, "partes": [{"tipo_de_parte_id": tipos[0]}]}
    com_csrf = {CABECALHO: cliente.cookies[COOKIE_CSRF]}

    resposta = cliente.post("/api/sugestao", json=corpo, headers=com_csrf)

    # O motivo, e não só o status: sem CSRF também seria 403, e só o
    # `detail` diz qual defesa agiu.
    assert resposta.status_code == 403
    assert resposta.json()["detail"] == "sem_permissao"


@pytest.mark.banco
def test_sugerir_sem_csrf_ou_sem_sessao_e_recusado(
    cliente: TestClient, administrador: None, tipos: list[int]
) -> None:
    corpo = {"data": DATA_DA_SUGESTAO, "partes": [{"tipo_de_parte_id": tipos[0]}]}

    sem_csrf = cliente.post("/api/sugestao", json=corpo)
    assert sem_csrf.status_code == 403
    assert sem_csrf.json()["detail"] == "csrf_invalido"
    cliente.cookies.clear()
    assert cliente.post("/api/sugestao", json=corpo).status_code == 401


@pytest.mark.banco
def test_pedido_de_sugestao_invalido_e_recusado(
    cliente: TestClient, administrador: None, tipos: list[int], tres: list[int]
) -> None:
    x, y, _ = tres
    inexistente = max(tres) + 1_000_000
    tipo = tipos[0]
    muitas = [{"principal_id": x, "ajudante_id": y}] * 31

    casos: dict[str, list[dict[str, Any]]] = {
        "pessoa_nao_encontrada": [
            {"tipo_de_parte_id": tipo, "principal_id": inexistente}
        ],
        "tipo_nao_encontrado": [{"tipo_de_parte_id": 999_999}],
        "ajudante_igual_a_principal": [
            {"tipo_de_parte_id": tipo, "principal_id": x, "ajudante_id": x}
        ],
        "recusas_demais": [{"tipo_de_parte_id": tipo, "evitar": muitas}],
        "sem_partes": [],
        "tipo_obrigatorio": [{"principal_id": x}],
    }
    for motivo, partes in casos.items():
        resposta = _sugerir(cliente, partes)
        assert resposta.status_code == 422, motivo
        # Os que a rota recusa com código próprio dizem qual foi; os da
        # validação do pydantic vêm como lista de campos.
        if motivo in {"pessoa_nao_encontrada", "tipo_nao_encontrado"}:
            assert resposta.json()["detail"] == motivo


@pytest.mark.banco
def test_o_maior_pedido_de_sugestao_cabe_no_teto_de_corpo(
    cliente: TestClient, administrador: None
) -> None:
    # 20 partes cheias, 30 recusas e 40 ocupadas, com ids de seis dígitos,
    # no formato exato que a tela manda (`sugerirSemana`): as chaves em toda
    # parte, inclusive `"evitar":[]` e `"grupo"` (Parte 22), e compacto, como o
    # `JSON.stringify` do navegador. Medir um formato mais leve que o real
    # daria uma folga que não existe. Se o teto do `main.py` baixar, ou o
    # pedido crescer, este teste é quem avisa.
    grande = 999_999
    partes: list[dict[str, Any]] = [
        {
            "tipo_de_parte_id": grande,
            "principal_id": grande,
            "ajudante_id": grande - 1,
            "evitar": [],
            "grupo": "irmas",
        }
        for _ in range(20)
    ]
    partes[0]["evitar"] = [{"principal_id": grande, "ajudante_id": grande}] * 30
    corpo = json.dumps(
        {"data": DATA_DA_SUGESTAO, "partes": partes, "ocupadas": [grande] * 40},
        separators=(",", ":"),
    )

    assert len(corpo.encode()) < TAMANHO_MAXIMO_DO_CORPO
    resposta = cliente.post(
        "/api/sugestao",
        content=corpo,
        headers={
            CABECALHO: cliente.cookies[COOKIE_CSRF],
            "Content-Type": "application/json",
        },
    )
    # Passa pelo filtro de tamanho e é recusado pelo conteúdo (tipos e ids
    # inexistentes): 422, e não 413.
    assert resposta.status_code == 422


@pytest.mark.banco
def test_a_sugestao_deixa_de_fora_a_semana_em_edicao(
    cliente: TestClient,
    administrador: None,
    tipos: list[int],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Com as irmãs de verdade no topo da fila, o efeito do `sem` não
    # aparece em quem é sugerida. O que se confere é a chamada: a rota
    # carrega o rodízio sem a data do pedido.
    chamadas: list[tuple[datetime.date | None, ...]] = []
    original = rodizio.carregar

    def espiao(
        sem: datetime.date | None = None,
        ausentes_em: datetime.date | None = None,
        mes_em: datetime.date | None = None,
    ) -> Rodizio:
        chamadas.append((sem, ausentes_em, mes_em))
        return original(sem, ausentes_em, mes_em)

    # A rota chama `rodizio.carregar` pelo módulo, e é ali que o espião entra.
    monkeypatch.setattr(rodizio, "carregar", espiao)

    resposta = _sugerir(cliente, [{"tipo_de_parte_id": tipos[0]}])

    assert resposta.status_code == 200
    # A data da reunião serve às três perguntas: o que está gravado nela
    # sai da conta, quem está ausente nela não é sugerida, e o mês dela é
    # o da regra do mês.
    reuniao = datetime.date.fromisoformat(DATA_DA_SUGESTAO)
    assert chamadas == [(reuniao, reuniao, reuniao)]


@pytest.mark.banco
def test_a_parte_completa_nao_precisa_de_tipo_e_as_ocupadas_ficam_de_fora(
    cliente: TestClient, administrador: None, tipos: list[int], seis: list[int]
) -> None:
    x, y, z, *_ = seis
    resposta = cliente.post(
        "/api/sugestao",
        json={
            "data": DATA_DA_SUGESTAO,
            "partes": [
                {"principal_id": x, "ajudante_id": y},
                {"tipo_de_parte_id": tipos[0]},
            ],
            "ocupadas": [z],
        },
        headers={CABECALHO: cliente.cookies[COOKIE_CSRF]},
    )

    assert resposta.status_code == 200
    completa, vazia = resposta.json()["partes"]
    assert completa == {"principal_id": x, "ajudante_id": y, "etiquetas": []}
    assert {vazia["principal_id"], vazia["ajudante_id"]}.isdisjoint({x, y, z})


@pytest.mark.banco
def test_a_rota_repassa_as_ocupadas_ao_motor(
    cliente: TestClient,
    administrador: None,
    tipos: list[int],
    tres: list[int],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Pelo mesmo motivo do `sem`: com as irmãs de verdade no topo da fila,
    # a pessoa de teste ocupada nunca seria a escolhida, e tirar as
    # ocupadas da rota não mudaria a resposta. Confere-se a chamada.
    recebidas: list[list[int]] = []
    original = Rodizio.sugerir_semana

    def espiao(self: Rodizio, partes: Any, ocupadas: Any = ()) -> list[Any]:
        recebidas.append(list(ocupadas))
        return original(self, partes, ocupadas)

    monkeypatch.setattr(Rodizio, "sugerir_semana", espiao)
    _, _, z = tres

    resposta = cliente.post(
        "/api/sugestao",
        json={
            "data": DATA_DA_SUGESTAO,
            "partes": [{"tipo_de_parte_id": tipos[0]}],
            "ocupadas": [z],
        },
        headers={CABECALHO: cliente.cookies[COOKIE_CSRF]},
    )

    assert resposta.status_code == 200
    assert recebidas == [[z]]
