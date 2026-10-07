"""o aviso da vespera: as inscricoes de Web Push e os avisos ja mandados

ID da revisao: b7e3c1f5a842
Revisa: a4d2e8c6f913
Criada em: 2026-10-10 13:00:00.000000+00:00

`inscricao_aviso` guarda, por aparelho, o que o navegador entrega ao aceitar
as notificacoes (ADR 0019): o endereco no servico de push e as duas chaves com
que a mensagem e cifrada para ele. E da CONTA, e nao da pessoa: quem sai da
conta (ou a tem desativada) para de receber. CASCADE, porque sem a conta a
inscricao nao tem para quem ir. O endereco e UNIQUE: o mesmo aparelho que
entra com outra conta passa a ser dela.

`aviso_enviado` e a trava contra mandar duas vezes: o timer pode rodar de novo
(o notebook ligou tarde, alguem rodou a mao), e o dirigente nao pode receber o
mesmo aviso duas vezes. Uma linha por pessoa e por data de campo.
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

revision: str = "b7e3c1f5a842"
down_revision: str | None = "a4d2e8c6f913"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        text(
            """
            CREATE TABLE inscricao_aviso (
                id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                usuario_id bigint NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
                endpoint text NOT NULL UNIQUE
                    CHECK (char_length(endpoint) <= 2048
                           AND starts_with(endpoint, 'https://')),
                p256dh text NOT NULL CHECK (char_length(p256dh) <= 128),
                auth text NOT NULL CHECK (char_length(auth) <= 64),
                criada_em timestamptz NOT NULL DEFAULT now()
            )
            """
        )
    )
    op.execute(
        text(
            """
            CREATE TABLE aviso_enviado (
                pessoa_id bigint NOT NULL REFERENCES pessoa (id) ON DELETE CASCADE,
                data date NOT NULL,
                enviado_em timestamptz NOT NULL DEFAULT now(),
                PRIMARY KEY (pessoa_id, data)
            )
            """
        )
    )


def downgrade() -> None:
    op.execute(text("DROP TABLE aviso_enviado"))
    op.execute(text("DROP TABLE inscricao_aviso"))
