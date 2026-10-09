"""O cadastro do território: territórios, dirigentes e os dias do campo."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

import psycopg
from psycopg import errors

from .banco import conexao

DIAS_DO_CAMPO = (1, 2, 3, 4, 5, 6, 7)  # ISO: 1 = segunda ... 7 = domingo
HORA_PADRAO_DA_ENQUETE = 12


class NumeroRepetido(Exception):
    """Já existe um território com este número."""


class NaoEncontrado(Exception):
    """O território, ou a pessoa, não existe."""


class NaoEDirigente(Exception):
    """A pessoa escolhida não está marcada como dirigente."""


class TerritorioInvalido(Exception):
    """Preferência com território que não existe, está fora de uso ou repete."""


@dataclass(frozen=True)
class Territorio:
    id: int
    numero: int
    cor: str | None
    ativo: bool
    # Quantas quadras tem: 1 é a A, 2 é a A e a B, e assim por diante.
    quadras: int = 1


@dataclass(frozen=True)
class Dirigente:
    id: int
    nome: str
    dirigente: bool
    superintendente: bool = False


MODOS = ("todos_menos", "somente")


class SaidaRepetida(Exception):
    """Já existe uma saída com este dia, posição e nome."""


@dataclass(frozen=True)
class Saida:
    """Uma saída do campo e os territórios que ela aceita, como dado.

    `modo` diz como ler `territorios`: `todos_menos` (todos os ativos, menos os da
    lista) ou `somente` (só os da lista). Saídas no mesmo dia e posição são
    variantes (a casa do domingo, por exemplo), e o dono escolhe uma por semana.
    """

    id: int
    dia_da_semana: int
    posicao: int
    nome: str
    modo: str
    ativa: bool
    territorios: list[int]
    # Escolhida no Calendário, esta saída é a única do dia: as outras posições
    # ficam sem saída (a casa do domingo que não tem o Domingo 1).
    unica_do_dia: bool = False


@dataclass(frozen=True)
class Dia:
    dia_da_semana: int
    ativo: bool
    dirigentes: list[int]
    preferencias: list[int]
    # A hora (0 a 23, em São Paulo) em que o Mii pergunta ao dirigente do dia
    # como foi o campo.
    hora_da_enquete: int = 12
    # Dos fixos, o que vai ao relatório quando há mais de um (o Fechar a semana
    # não precisa perguntar). `None` quando ninguém foi marcado.
    relatorio: int | None = None


def _territorio(linha: tuple[object, ...]) -> Territorio:
    return Territorio(
        id=int(linha[0]),  # type: ignore[call-overload]
        numero=int(linha[1]),  # type: ignore[call-overload]
        cor=None if linha[2] is None else str(linha[2]),
        ativo=bool(linha[3]),
        quadras=int(linha[4]),  # type: ignore[call-overload]
    )


def listar_territorios() -> list[Territorio]:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT id, numero, cor, ativo, quadras FROM territorio ORDER BY numero"
        )
        return [_territorio(linha) for linha in cursor.fetchall()]


def criar_territorio(numero: int, cor: str | None, quadras: int = 1) -> Territorio:
    try:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                "INSERT INTO territorio (numero, cor, quadras) VALUES (%s, %s, %s)"
                " RETURNING id, numero, cor, ativo, quadras",
                (numero, cor, quadras),
            )
            linha = cursor.fetchone()
    except errors.UniqueViolation as erro:
        raise NumeroRepetido from erro
    if linha is None:  # não acontece com RETURNING, mas o tipo permite
        raise RuntimeError("o banco não devolveu o território criado")
    return _territorio(linha)


def atualizar_territorio(
    territorio_id: int, numero: int, cor: str | None, ativo: bool, quadras: int = 1
) -> Territorio:
    try:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                "UPDATE territorio SET numero = %s, cor = %s, ativo = %s,"
                " quadras = %s WHERE id = %s"
                " RETURNING id, numero, cor, ativo, quadras",
                (numero, cor, ativo, quadras, territorio_id),
            )
            linha = cursor.fetchone()
    except errors.UniqueViolation as erro:
        raise NumeroRepetido from erro
    if linha is None:
        raise NaoEncontrado
    return _territorio(linha)


def listar_irmaos() -> list[Dirigente]:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT id, nome, dirigente, superintendente FROM pessoa"
            " WHERE grupo = 'irmao' AND ativa ORDER BY nome, id"
        )
        return [
            Dirigente(int(f[0]), str(f[1]), bool(f[2]), bool(f[3]))
            for f in cursor.fetchall()
        ]


def listar_dias() -> list[Dia]:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT dia_da_semana, ativo, hora_da_enquete FROM dia_do_campo")
        linhas_dos_dias = cursor.fetchall()
        ativos = {int(f[0]): bool(f[1]) for f in linhas_dos_dias}
        horas = {int(f[0]): int(f[2]) for f in linhas_dos_dias}
        cursor.execute(
            "SELECT dia_da_semana, pessoa_id, vai_ao_relatorio"
            " FROM dirigente_do_dia ORDER BY dia_da_semana, pessoa_id"
        )
        dirigentes: dict[int, list[int]] = {}
        relatorios: dict[int, int] = {}
        for dia, pessoa_id, no_relatorio in cursor.fetchall():
            dirigentes.setdefault(int(dia), []).append(int(pessoa_id))
            if no_relatorio:
                relatorios[int(dia)] = int(pessoa_id)
        cursor.execute(
            "SELECT dia_da_semana, territorio_id FROM preferencia_do_dia"
            " ORDER BY dia_da_semana, posicao"
        )
        preferencias: dict[int, list[int]] = {}
        for dia, territorio_id in cursor.fetchall():
            preferencias.setdefault(int(dia), []).append(int(territorio_id))
    # Dia sem linha é dia sem campo.
    return [
        Dia(
            dia,
            ativos.get(dia, False),
            dirigentes.get(dia, []),
            preferencias.get(dia, []),
            horas.get(dia, HORA_PADRAO_DA_ENQUETE),
            relatorios.get(dia),
        )
        for dia in DIAS_DO_CAMPO
    ]


def gravar_dia(
    dia: int,
    ativo: bool,
    dirigentes: Sequence[int],
    preferencias: Sequence[int],
    hora_da_enquete: int = HORA_PADRAO_DA_ENQUETE,
    relatorio: int | None = None,
) -> Dia:
    """Liga ou desliga o dia e troca os dirigentes e a preferência, de uma vez.

    Mais de um dirigente num dia é normal (dois que se alternam a cada
    semana). Quem dirige em cada semana é decisão de quem monta o campo; aqui só
    se diz quem dirige, e qual deles vai ao relatório. Essa marca só faz sentido
    com dois ou mais fixos: com um só, o relatório já sabe quem é.
    """
    if relatorio is not None and relatorio not in dirigentes:
        raise NaoEDirigente
    if len(dirigentes) < 2:
        relatorio = None
    if len(set(preferencias)) != len(preferencias):
        raise TerritorioInvalido
    if len(set(dirigentes)) != len(dirigentes):
        raise NaoEDirigente
    with conexao() as conn, conn.cursor() as cursor:
        if dirigentes:
            cursor.execute(
                "SELECT count(*) FROM pessoa"
                " WHERE ativa AND dirigente AND id = ANY(%s)",
                (list(dirigentes),),
            )
            contagem = cursor.fetchone()
            if contagem is None or int(contagem[0]) != len(dirigentes):
                raise NaoEDirigente
        if preferencias:
            cursor.execute(
                "SELECT count(*) FROM territorio WHERE ativo AND id = ANY(%s)",
                (list(preferencias),),
            )
            contagem = cursor.fetchone()
            if contagem is None or int(contagem[0]) != len(preferencias):
                raise TerritorioInvalido
        cursor.execute(
            """
            INSERT INTO dia_do_campo (dia_da_semana, ativo, hora_da_enquete)
            VALUES (%s, %s, %s)
            ON CONFLICT (dia_da_semana) DO UPDATE
            SET ativo = EXCLUDED.ativo, hora_da_enquete = EXCLUDED.hora_da_enquete
            """,
            (dia, ativo, hora_da_enquete),
        )
        cursor.execute("DELETE FROM dirigente_do_dia WHERE dia_da_semana = %s", (dia,))
        for pessoa_id in dirigentes:
            cursor.execute(
                "INSERT INTO dirigente_do_dia"
                " (dia_da_semana, pessoa_id, vai_ao_relatorio) VALUES (%s, %s, %s)",
                (dia, pessoa_id, pessoa_id == relatorio),
            )
        cursor.execute(
            "DELETE FROM preferencia_do_dia WHERE dia_da_semana = %s", (dia,)
        )
        for posicao, territorio_id in enumerate(preferencias, start=1):
            cursor.execute(
                "INSERT INTO preferencia_do_dia (dia_da_semana, posicao, territorio_id)"
                " VALUES (%s, %s, %s)",
                (dia, posicao, territorio_id),
            )
    return Dia(
        dia, ativo, list(dirigentes), list(preferencias), hora_da_enquete, relatorio
    )


def _saidas(
    cursor: psycopg.Cursor[Any], ids: Sequence[int] | None = None
) -> list[Saida]:
    """As saídas do campo, na ordem da semana, com a lista de cada uma."""
    cursor.execute(
        "SELECT id, dia_da_semana, posicao, nome, modo, ativa, unica_do_dia"
        " FROM saida_de_campo"
        " WHERE %s::bigint[] IS NULL OR id = ANY(%s)"
        " ORDER BY dia_da_semana, posicao, nome, id",
        (None if ids is None else list(ids),) * 2,
    )
    linhas = cursor.fetchall()
    cursor.execute(
        "SELECT saida_id, territorio_id FROM saida_territorio ORDER BY territorio_id"
    )
    listas: dict[int, list[int]] = {}
    for saida_id, territorio_id in cursor.fetchall():
        listas.setdefault(int(saida_id), []).append(int(territorio_id))
    return [
        Saida(
            int(f[0]),
            int(f[1]),
            int(f[2]),
            str(f[3]),
            str(f[4]),
            bool(f[5]),
            listas.get(int(f[0]), []),
            bool(f[6]),
        )
        for f in linhas
    ]


def listar_saidas() -> list[Saida]:
    with conexao() as conn, conn.cursor() as cursor:
        return _saidas(cursor)


def _conferir_lista(cursor: psycopg.Cursor[Any], lista: Sequence[int]) -> None:
    """A lista só tem territórios que existem, sem repetir."""
    if len(set(lista)) != len(lista):
        raise TerritorioInvalido
    if lista:
        cursor.execute(
            "SELECT count(*) FROM territorio WHERE id = ANY(%s)", (list(lista),)
        )
        contagem = cursor.fetchone()
        if contagem is None or int(contagem[0]) != len(lista):
            raise TerritorioInvalido


def _gravar_lista(
    cursor: psycopg.Cursor[Any], saida_id: int, lista: Sequence[int]
) -> None:
    cursor.execute("DELETE FROM saida_territorio WHERE saida_id = %s", (saida_id,))
    for territorio_id in lista:
        cursor.execute(
            "INSERT INTO saida_territorio (saida_id, territorio_id) VALUES (%s, %s)",
            (saida_id, territorio_id),
        )


def criar_saida(
    dia: int,
    posicao: int,
    nome: str,
    modo: str,
    lista: Sequence[int],
    unica_do_dia: bool = False,
) -> Saida:
    try:
        with conexao() as conn, conn.cursor() as cursor:
            _conferir_lista(cursor, lista)
            cursor.execute(
                "INSERT INTO saida_de_campo"
                " (dia_da_semana, posicao, nome, modo, unica_do_dia)"
                " VALUES (%s, %s, %s, %s, %s) RETURNING id",
                (dia, posicao, nome, modo, unica_do_dia),
            )
            linha = cursor.fetchone()
            if linha is None:  # não acontece com RETURNING, mas o tipo permite
                raise RuntimeError("o banco não devolveu a saída criada")
            _gravar_lista(cursor, int(linha[0]), lista)
            return _saidas(cursor, [int(linha[0])])[0]
    except errors.UniqueViolation as erro:
        raise SaidaRepetida from erro


def atualizar_saida(
    saida_id: int,
    dia: int,
    posicao: int,
    nome: str,
    modo: str,
    ativa: bool,
    lista: Sequence[int],
    unica_do_dia: bool = False,
) -> Saida:
    try:
        with conexao() as conn, conn.cursor() as cursor:
            _conferir_lista(cursor, lista)
            cursor.execute(
                "UPDATE saida_de_campo SET dia_da_semana = %s, posicao = %s,"
                " nome = %s, modo = %s, ativa = %s, unica_do_dia = %s"
                " WHERE id = %s RETURNING id",
                (dia, posicao, nome, modo, ativa, unica_do_dia, saida_id),
            )
            if cursor.fetchone() is None:
                raise NaoEncontrado
            _gravar_lista(cursor, saida_id, lista)
            return _saidas(cursor, [saida_id])[0]
    except errors.UniqueViolation as erro:
        raise SaidaRepetida from erro
