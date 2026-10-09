"""As exigências que uma rota pode declarar.

No FastAPI, uma *dependência* é uma função que roda antes do endpoint e
pode interrompê-lo. É o lugar certo para "esta rota exige sessão válida"
e "esta rota exige token de CSRF": escrito uma vez, declarado em cada
rota que precisa.

A alternativa seria repetir a verificação dentro de cada endpoint — e o
problema disso não é a repetição, é o **esquecimento**. Uma rota nova que
esqueça a verificação fica aberta, sem que nada acuse. Declarando a
exigência, o esquecimento fica visível na assinatura da função.
"""

from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from psycopg_pool import PoolTimeout

from . import csrf, sessoes
from .respostas import sobrecarregado
from .sessoes import COOKIE_CSRF, COOKIE_SESSAO, Autenticado


def qualquer_sessao(request: Request) -> Autenticado:
    """Exige uma sessão válida, de **qualquer** papel, e devolve o dono dela.

    Quase nenhuma rota deve usar esta: ela deixa passar o `dirigente`, que só
    vê o próprio campo. Use `usuario_atual` (ou, no campo, `leitura_do_campo`),
    que o recusam. Esta fica para as
    poucas rotas que o dirigente precisa (quem sou eu, Meu campo, a foto do
    território dele), e o teste estrutural lista exatamente quais são.

    Devolve **401** tanto para "não mandou cookie" quanto para "mandou um
    que não vale". Isso é deliberado: distinguir os dois casos diria ao
    atacante se um token que ele tem é um token que existiu, o que já é
    informação.

    Note que toda a validação — existe, não revogada, não expirada,
    usuário ativo, sessão mais nova que a última troca de senha — mora no
    `sessoes.validar`, numa consulta só. Aqui só se decide o que fazer
    com o resultado.
    """
    token = request.cookies.get(COOKIE_SESSAO)

    if not token:
        raise _nao_autenticado()

    try:
        autenticado = sessoes.validar(token)
    except PoolTimeout as erro:
        # Sem conexão livre no pool. O login já tratava isto; as rotas de
        # sessão o reintroduziram, e elas são as que vão carregar **toda**
        # requisição do sistema daqui para frente — não só o login.
        #
        # Falhar aqui já falha fechado (sem banco, ninguém entra), que é
        # o lado certo. O que faltava era dizer a verdade no status:
        # ocupado é 503, não 500.
        raise sobrecarregado() from erro

    if autenticado is None:
        raise _nao_autenticado()

    return autenticado


PAPEL_DIRIGENTE = "dirigente"
PAPEL_ADMINISTRADOR = "administrador"
PAPEL_TERRITORIO = "territorio"


def leitura_do_campo(
    usuario: Annotated[Autenticado, Depends(qualquer_sessao)],
) -> Autenticado:
    """Exige uma sessão válida de quem pode **ler o campo inteiro**.

    É a exigência das rotas de leitura do território. O `dirigente` é recusado
    (403): ele vê só as saídas que dirige (ADR 0018), por `qualquer_sessao`.
    O `territorio` passa: o campo é o trabalho dele.
    """
    if usuario.papel == PAPEL_DIRIGENTE:
        raise _sem_permissao()
    return usuario


def usuario_atual(
    usuario: Annotated[Autenticado, Depends(leitura_do_campo)],
) -> Autenticado:
    """Exige uma sessão válida de quem pode **ler** a congregação.

    É a exigência de toda rota de leitura que não é do campo. Além do
    `dirigente` (recusado em `leitura_do_campo`), recusa o `territorio` (403):
    ele vê e altera só o campo, e não a reunião nem o cadastro das pessoas.

    A recusa mora aqui, e não numa dependência nova pendurada em cada rota, de
    propósito: uma rota de leitura escrita amanhã já nasce fechada para os
    dois. Abri-la é escolher `leitura_do_campo` ou `qualquer_sessao`, e os
    testes estruturais reprovam a escolha que não estiver na lista.
    """
    if usuario.papel == PAPEL_TERRITORIO:
        raise _sem_permissao()
    return usuario


def exigir_csrf(request: Request) -> None:
    """Exige que o token de CSRF do cabeçalho bata com o do cookie.

    Só faz sentido em métodos que **mudam estado**. Um `GET` não deveria
    mudar nada, e exigir o token nele quebraria a navegação normal sem
    trazer proteção — a regra "GET não altera" é o que sustenta isso, e
    é por isso que ela é levada a sério.

    Devolve **403**, e não 401: a pessoa está autenticada (o cookie de
    sessão está lá e é válido), o que falta é a prova de que **ela**
    quis esta requisição. São recusas diferentes e merecem códigos
    diferentes.
    """
    if not csrf.confere_na_requisicao(request, COOKIE_CSRF):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="csrf_invalido",
            headers={"Cache-Control": "no-store"},
        )


# Quem pode ALTERAR o campo: o administrador e os irmãos do território.
# Uma lista do que pode, e não do que não pode, pelo mesmo motivo do
# `exigir_administrador`: um papel novo nasce sem poder nenhum.
PAPEIS_QUE_ALTERAM_O_TERRITORIO = frozenset({PAPEL_ADMINISTRADOR, PAPEL_TERRITORIO})


def exigir_administrador(
    usuario: Annotated[Autenticado, Depends(usuario_atual)],
) -> Autenticado:
    """Exige que quem está logado possa **alterar** dados.

    É a primeira vez que o papel é conferido, e ele existe desde a tabela
    de usuários justamente para este momento: o ADR 0005 previu contas
    que só consultam a escala. Ler é para qualquer sessão válida; gravar,
    só para administrador.

    A comparação é contra o papel que **pode**, e não contra o que não
    pode (`papel != "consulta"`). Parece a mesma coisa e não é: se um dia
    surgir um terceiro papel, a versão negativa o deixaria gravar sem que
    ninguém tivesse decidido isso. Falhar fechado de novo.

    **403**, não 401: a sessão é válida, o que falta é permissão.
    """
    if usuario.papel != PAPEL_ADMINISTRADOR:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="sem_permissao",
            headers={"Cache-Control": "no-store"},
        )
    return usuario


def exigir_escrita_do_territorio(
    usuario: Annotated[Autenticado, Depends(leitura_do_campo)],
) -> Autenticado:
    """Exige que quem está logado possa alterar **o território**.

    O papel `territorio` existe para os irmãos que cuidam do campo: gravam
    nas telas de território, e não alcançam as da reunião, que continuam
    atrás de `exigir_administrador`. As duas exigências são separadas de
    propósito, e cada rota que grava declara qual delas vale -- uma rota
    esquecida não fica aberta, porque o teste estrutural reprova a que não
    declara nenhuma.
    """
    if usuario.papel not in PAPEIS_QUE_ALTERAM_O_TERRITORIO:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="sem_permissao",
            headers={"Cache-Control": "no-store"},
        )
    return usuario


def _sem_permissao() -> HTTPException:
    """A recusa de quem tem sessão válida, mas não o papel que a rota pede."""
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="sem_permissao",
        headers={"Cache-Control": "no-store"},
    )


def _nao_autenticado() -> HTTPException:
    """A recusa padrão de quem não tem sessão válida.

    Sem `WWW-Authenticate` de propósito: esse cabeçalho faz o navegador
    abrir o diálogo nativo de autenticação, que atropelaria a tela de
    login do sistema.
    """
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="nao_autenticado",
        headers={"Cache-Control": "no-store"},
    )


# Atalhos para declarar a exigência na assinatura da rota, o que deixa a
# dependência visível em vez de escondida num decorador.
QualquerSessao = Annotated[Autenticado, Depends(qualquer_sessao)]
LeituraDoCampo = Annotated[Autenticado, Depends(leitura_do_campo)]
UsuarioAtual = Annotated[Autenticado, Depends(usuario_atual)]
ExigeCsrf = Annotated[None, Depends(exigir_csrf)]
ExigeAdministrador = Annotated[Autenticado, Depends(exigir_administrador)]
ExigeEscritaDoTerritorio = Annotated[Autenticado, Depends(exigir_escrita_do_territorio)]
