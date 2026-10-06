"""a rodada que se sobrepoe: o estado concluindo

ID da revisao: b7d2e9a31c54
Revisa: a5c1d6f8e940
Criada em: 2026-10-06 14:00:00.000000+00:00

Quando os territorios que faltam numa rodada estao todos em maos de alguem, os
dias que ficam vazios nao esperam: a rodada seguinte ja comeca. A anterior
fica **concluindo**: ninguem recebe mais territorio dela, mas o que esta em
maos continua, cada "terminou" conta nela, e ela fecha sozinha quando o ultimo
pendente for feito.

- `rodada.estado` ganha `concluindo`. Ha no maximo uma por vez (o indice
  unico), do mesmo jeito que ha no maximo uma `ativa`;
- `rodada.pausada_como`: quando uma campanha pausa a rodada, lembra se ela
  estava `ativa` ou `concluindo`, para voltar como estava. Pausar so uma e
  o que a campanha ja fazia; agora podem ser duas.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "b7d2e9a31c54"
down_revision: str | None = "a5c1d6f8e940"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for comando in (
        "ALTER TABLE rodada DROP CONSTRAINT rodada_estado_check",
        "ALTER TABLE rodada ADD CONSTRAINT rodada_estado_check"
        " CHECK (estado IN ('ativa', 'concluindo', 'pausada', 'encerrada'))",
        "ALTER TABLE rodada ADD COLUMN pausada_como text"
        " CHECK (pausada_como IN ('ativa', 'concluindo'))",
        # As pausadas de antes eram, todas, a que estava ativa.
        "UPDATE rodada SET pausada_como = 'ativa' WHERE estado = 'pausada'",
        "ALTER TABLE rodada ADD CONSTRAINT rodada_pausada_como_coerente"
        " CHECK ((estado = 'pausada') = (pausada_como IS NOT NULL))",
        "CREATE UNIQUE INDEX rodada_uma_concluindo ON rodada ((true))"
        " WHERE estado = 'concluindo'",
    ):
        op.execute(text(comando))


def downgrade() -> None:
    # O modelo antigo so conhece uma rodada aberta. A que estava concluindo (ou
    # pausada nesse estado) ja estava a um passo de fechar: passa a encerrada.
    for comando in (
        "ALTER TABLE rodada DROP CONSTRAINT rodada_pausada_como_coerente",
        "UPDATE rodada SET estado = 'encerrada', fim = COALESCE(fim, inicio),"
        " pausada_como = NULL WHERE estado = 'concluindo' OR pausada_como = 'concluindo'",
        "UPDATE rodada SET pausada_como = NULL",
        "DROP INDEX rodada_uma_concluindo",
        "ALTER TABLE rodada DROP COLUMN pausada_como",
        "ALTER TABLE rodada DROP CONSTRAINT rodada_estado_check",
        "ALTER TABLE rodada ADD CONSTRAINT rodada_estado_check"
        " CHECK (estado IN ('ativa', 'pausada', 'encerrada'))",
    ):
        op.execute(text(comando))
