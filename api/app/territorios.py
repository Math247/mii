"""O cadastro do território: territórios, dirigentes e os dias do campo."""

from collections.abc import Sequence
from dataclasses import dataclass

from psycopg import errors

from .banco import conexao

DIAS_DO_CAMPO = (1, 2, 3, 4, 5, 6, 7)  # ISO: 1 = segunda ... 7 = domingo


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
    nome: str | None
    cor: str | None
    ativo: bool


@dataclass(frozen=True)
class Dirigente:
    id: int
    nome: str
    dirigente: bool


@dataclass(frozen=True)
class Dia:
    dia_da_semana: int
    ativo: bool
    dirigentes: list[int]
    preferencias: list[int]


def _territorio(linha: tuple[object, ...]) -> Territorio:
    return Territorio(
        id=int(linha[0]),  # type: ignore[call-overload]
        numero=int(linha[1]),  # type: ignore[call-overload]
        nome=None if linha[2] is None else str(linha[2]),
        cor=None if linha[3] is None else str(linha[3]),
        ativo=bool(linha[4]),
    )


def listar_territorios() -> list[Territorio]:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT id, numero, nome, cor, ativo FROM territorio ORDER BY numero"
        )
        return [_territorio(linha) for linha in cursor.fetchall()]


def criar_territorio(numero: int, nome: str | None, cor: str | None) -> Territorio:
    try:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                "INSERT INTO territorio (numero, nome, cor) VALUES (%s, %s, %s)"
                " RETURNING id, numero, nome, cor, ativo",
                (numero, nome, cor),
            )
            linha = cursor.fetchone()
    except errors.UniqueViolation as erro:
        raise NumeroRepetido from erro
    if linha is None:  # não acontece com RETURNING, mas o tipo permite
        raise RuntimeError("o banco não devolveu o território criado")
    return _territorio(linha)


def atualizar_territorio(
    territorio_id: int, numero: int, nome: str | None, cor: str | None, ativo: bool
) -> Territorio:
    try:
        with conexao() as conn, conn.cursor() as cursor:
            cursor.execute(
                "UPDATE territorio SET numero = %s, nome = %s, cor = %s, ativo = %s"
                " WHERE id = %s RETURNING id, numero, nome, cor, ativo",
                (numero, nome, cor, ativo, territorio_id),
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
            "SELECT id, nome, dirigente FROM pessoa"
            " WHERE grupo = 'irmao' AND ativa ORDER BY nome, id"
        )
        return [Dirigente(int(f[0]), str(f[1]), bool(f[2])) for f in cursor.fetchall()]


def listar_dias() -> list[Dia]:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT dia_da_semana, ativo FROM dia_do_campo")
        ativos = {int(f[0]): bool(f[1]) for f in cursor.fetchall()}
        cursor.execute(
            "SELECT dia_da_semana, pessoa_id FROM dirigente_do_dia"
            " ORDER BY dia_da_semana, pessoa_id"
        )
        dirigentes: dict[int, list[int]] = {}
        for dia, pessoa_id in cursor.fetchall():
            dirigentes.setdefault(int(dia), []).append(int(pessoa_id))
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
        )
        for dia in DIAS_DO_CAMPO
    ]


def gravar_dia(
    dia: int,
    ativo: bool,
    dirigentes: Sequence[int],
    preferencias: Sequence[int],
) -> Dia:
    """Liga ou desliga o dia e troca os dirigentes e a preferência, de uma vez.

    Mais de um dirigente num dia é normal (dois que se alternam a cada
    semana). Quem alterna é decidido na rodada; aqui só se diz quem dirige.
    """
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
            INSERT INTO dia_do_campo (dia_da_semana, ativo) VALUES (%s, %s)
            ON CONFLICT (dia_da_semana) DO UPDATE SET ativo = EXCLUDED.ativo
            """,
            (dia, ativo),
        )
        cursor.execute("DELETE FROM dirigente_do_dia WHERE dia_da_semana = %s", (dia,))
        for pessoa_id in dirigentes:
            cursor.execute(
                "INSERT INTO dirigente_do_dia (dia_da_semana, pessoa_id)"
                " VALUES (%s, %s)",
                (dia, pessoa_id),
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
    return Dia(dia, ativo, list(dirigentes), list(preferencias))
