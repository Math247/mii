import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MeuCampo as Dados } from "../api/cliente";
import { MeuCampo } from "./MeuCampo";

function servidor(dados: Dados) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(dados), { status: 200 })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Meu campo", () => {
  it("separa esta semana da seguinte e mostra o território de cada saída", async () => {
    servidor({
      segunda: "2026-10-05",
      saidas: [
        {
          data: "2026-10-10",
          posicao: 1,
          varios_no_dia: false,
          casa: null,
          territorios: [
            {
              id: 5,
              numero: 21,
              cor: "#7a4fd1",
              tem_foto: true,
              atribuicao_id: 40,
              nota: "Até a rua das Flores",
            },
          ],
        },
        {
          data: "2026-10-18",
          posicao: 2,
          varios_no_dia: true,
          casa: "Casa Fictícia",
          territorios: [],
        },
      ],
    });
    render(<MeuCampo />);

    const esta = within(await screen.findByRole("region", { name: "Esta semana" }));
    expect(esta.getByText("sábado, 10/10/2026")).toBeInTheDocument();
    expect(esta.getByText(/Território 21/)).toBeInTheDocument();
    // A nota vem preenchida, para quem dirige continuar de onde parou.
    expect(esta.getByLabelText("Até onde foi feito")).toHaveValue(
      "Até a rua das Flores",
    );
    // A foto aparece na própria tela, e o link a abre em tamanho cheio.
    expect(esta.getByRole("img", { name: "Mapa do território 21" })).toHaveAttribute(
      "src",
      "/api/territorios/5/foto?v=0",
    );
    expect(esta.getByRole("link", { name: "Ver a foto" })).toHaveAttribute(
      "href",
      "/api/territorios/5/foto?v=0",
    );

    const proxima = within(screen.getByRole("region", { name: "Próxima semana" }));
    expect(
      proxima.getByText("domingo, 18/10/2026 · saída 2 · Casa Fictícia"),
    ).toBeInTheDocument();
    expect(proxima.getByText("Território ainda não definido.")).toBeInTheDocument();
  });

  it("diz quando não há saída na semana", async () => {
    servidor({ segunda: "2026-10-05", saidas: [] });
    render(<MeuCampo />);

    expect(await screen.findAllByText("Você não dirige nesta semana.")).toHaveLength(2);
  });
});
