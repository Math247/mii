"""parte de irmao: designacao sem ajudante

ID da revisao: 5e21c0d7b4a9
Revisa: a8987cccc9f5
Criada em: 2026-10-01 14:00:00.000000+00:00

Ate a Parte 20, toda designacao era uma dupla: principal e ajudante. A
Leitura da Biblia, o Discurso e o Explicando feito por irmao sao de uma
pessoa so, e a coluna da ajudante passa a aceitar vazio.

O que o banco garante, e o que fica para a API:

- **O banco:** a marca de substituta da ajudante so existe quando ha
  ajudante. E uma regra de uma linha so, e por isso cabe num CHECK. O
  CHECK antigo, `principal_id <> ajudante_id`, continua valendo: com a
  ajudante vazia, a comparacao da "desconhecido", e o CHECK so recusa o
  que da falso.
- **A API:** irmao vai sozinho; irma vai com ajudante, e a ajudante e
  irma. A regra cruza a tabela `pessoa` (o grupo de cada um), e um CHECK
  nao enxerga outra tabela. A semana e gravada sempre inteira, por um
  caminho so, e a conferencia mora nele -- a mesma excecao consciente de
  "ninguem faz duas partes na mesma reuniao", explicada na migracao que
  criou a tabela.

Nada muda nas linhas que ja existem: todas tem ajudante.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "5e21c0d7b4a9"
down_revision: str | None = "a8987cccc9f5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """A ajudante passa a ser opcional, e a marca dela depende dela."""
    op.execute("ALTER TABLE designacao ALTER COLUMN ajudante_id DROP NOT NULL")
    op.execute("""
        ALTER TABLE designacao
            ADD CONSTRAINT designacao_substituta_tem_ajudante
            CHECK (ajudante_id IS NOT NULL OR NOT ajudante_substituta)
    """)


def downgrade() -> None:
    """Volta a exigir a ajudante, se nenhuma parte de irmao foi gravada.

    Com uma parte sem ajudante no banco, o `SET NOT NULL` falharia com o
    erro cru do PostgreSQL. Aqui ele para antes, dizendo quantas sao. Nao
    apaga nada: apagar seria perder historico para desfazer uma migracao,
    e essa decisao e do dono, nao do downgrade.
    """
    sem_ajudante = (
        op.get_bind()
        .execute(text("SELECT count(*) FROM designacao WHERE ajudante_id IS NULL"))
        .scalar_one()
    )
    if sem_ajudante:
        raise RuntimeError(
            f"ha {sem_ajudante} parte(s) de irmao gravada(s), sem ajudante; "
            "o downgrade so roda depois de elas sairem do registro"
        )
    op.execute(
        "ALTER TABLE designacao DROP CONSTRAINT designacao_substituta_tem_ajudante"
    )
    op.execute("ALTER TABLE designacao ALTER COLUMN ajudante_id SET NOT NULL")
