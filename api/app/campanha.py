"""A campanha: pausa a rodada comum e abre uma própria.

Quando começa, a rodada em andamento **pausa** e os territórios que os
dirigentes tinham em mãos são **interrompidos** (voltam a ser pendentes da
rodada que pausou). Uma rodada nova, do tipo campanha, começa do zero, com
a mesma regra de dia e de preferência. Quando a campanha acaba, a rodada
dela se encerra e a pausada **volta de onde parou**; o que foi feito nela
antes continua feito.

Se havia também uma rodada **concluindo** (a anterior, que só esperava os
últimos territórios), as duas pausam e as duas voltam como estavam: a campanha
não sobrepõe rodadas, e a sobreposição é só da rodada comum.

O dono encerra a campanha. Se a data prevista passa, a tela avisa, mas
nada acontece sozinho: encerrar mexe em dados, e uma leitura não deve
fazê-lo.
"""

import datetime
from dataclasses import dataclass

from .banco import conexao
from .campo import _abertas, _fechar, _feitos


class CampanhaEmAndamento(Exception):
    """Já há uma campanha em andamento."""


class SemCampanha(Exception):
    """Não há campanha em andamento."""


@dataclass(frozen=True)
class Campanha:
    id: int
    nome: str | None
    inicio: datetime.date
    fim_previsto: datetime.date
    # A rodada comum que ficou pausada, e quantos territórios ela já tinha.
    pausada_desde: datetime.date | None
    pausada_feitos: int | None


def atual() -> Campanha | None:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT c.id, c.nome, c.inicio, c.fim_previsto, c.rodada_pausada_id,"
            " r.inicio FROM campanha c LEFT JOIN rodada r ON r.id = c.rodada_pausada_id"
            " WHERE c.estado = 'ativa'"
        )
        linha = cursor.fetchone()
        if linha is None:
            return None
        feitos = None if linha[4] is None else len(_feitos(cursor, int(linha[4])))
        return Campanha(int(linha[0]), linha[1], linha[2], linha[3], linha[5], feitos)


def iniciar(
    inicio: datetime.date, fim_previsto: datetime.date, nome: str | None
) -> None:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1 FROM campanha WHERE estado = 'ativa' FOR UPDATE")
        if cursor.fetchone() is not None:
            raise CampanhaEmAndamento
        cursor.execute(
            "SELECT id, estado FROM rodada WHERE estado IN ('ativa', 'concluindo')"
            " FOR UPDATE"
        )
        pausada: int | None = None
        for id_, estado_ in cursor.fetchall():
            for a in _abertas(cursor, int(id_)):
                _fechar(cursor, a.id, inicio, "interrompida")
            # Lembra como estava, para voltar assim.
            cursor.execute(
                "UPDATE rodada SET estado = 'pausada', pausada_como = %s WHERE id = %s",
                (estado_, int(id_)),
            )
            if estado_ == "ativa":
                pausada = int(id_)
        cursor.execute(
            "INSERT INTO campanha (nome, inicio, fim_previsto, rodada_pausada_id)"
            " VALUES (%s, %s, %s, %s)",
            (nome, inicio, fim_previsto, pausada),
        )
        cursor.execute(
            "INSERT INTO rodada (inicio, tipo) VALUES (%s, 'campanha')", (inicio,)
        )


def encerrar(data: datetime.date) -> None:
    with conexao() as conn, conn.cursor() as cursor:
        cursor.execute(
            "SELECT id, rodada_pausada_id FROM campanha"
            " WHERE estado = 'ativa' FOR UPDATE"
        )
        linha = cursor.fetchone()
        if linha is None:
            raise SemCampanha
        cursor.execute("SELECT id FROM rodada WHERE estado = 'ativa' FOR UPDATE")
        da_campanha = cursor.fetchone()
        if da_campanha is not None:
            for a in _abertas(cursor, int(da_campanha[0])):
                _fechar(cursor, a.id, data, "interrompida")
            cursor.execute(
                "UPDATE rodada SET estado = 'encerrada', fim = GREATEST(%s, inicio)"
                " WHERE id = %s",
                (data, int(da_campanha[0])),
            )
        # Cada uma volta como estava: a que estava ativa, ativa; a que estava
        # concluindo, concluindo. A da campanha já saiu de `ativa` acima.
        cursor.execute(
            "UPDATE rodada SET estado = pausada_como, pausada_como = NULL"
            " WHERE estado = 'pausada'"
        )
        cursor.execute(
            "UPDATE campanha SET estado = 'encerrada', fim = GREATEST(%s, inicio)"
            " WHERE id = %s",
            (data, int(linha[0])),
        )
