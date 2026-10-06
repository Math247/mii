import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Campanha } from "./Campanha";

type Pedido = { metodo: string; caminho: string; corpo?: Record<string, unknown> };
let pedidos: Pedido[];
let rodada: unknown;

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

const SEM_CAMPANHA = {
  campanha: null,
  rodada_id: null,
  inicio: null,
  feitos: [],
  atribuicoes: [],
};

beforeEach(() => {
  pedidos = [];
  rodada = SEM_CAMPANHA;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      const metodo = opcoes.method ?? "GET";
      const corpo =
        typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
      pedidos.push({ metodo, caminho, corpo });
      if (caminho === "/api/rodada") return json(rodada);
      if (caminho === "/api/campanha") return json({}, 201);
      if (caminho === "/api/campanha/encerrar")
        return new Response(null, { status: 204 });
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function abrir(podeAlterar = true) {
  render(
    <MemoryRouter>
      <Campanha podeAlterar={podeAlterar} />
    </MemoryRouter>,
  );
}

describe("a campanha", () => {
  it("iniciar uma campanha pede confirmação e manda o fim pela duração", async () => {
    abrir();
    const usuario = userEvent.setup();
    await screen.findByText(/A rodada em andamento fica em pausa/);
    await usuario.clear(screen.getByLabelText("Início"));
    await usuario.type(screen.getByLabelText("Início"), "2026-10-06");
    await usuario.selectOptions(screen.getByLabelText("Duração"), "Dois meses");
    await usuario.click(screen.getByRole("button", { name: "Iniciar campanha" }));
    // Ainda não chamou a API: falta a confirmação.
    expect(pedidos.some((p) => p.caminho === "/api/campanha")).toBe(false);
    await usuario.click(
      screen.getByRole("button", { name: "Sim, iniciar a campanha" }),
    );
    const criacao = pedidos.find((p) => p.caminho === "/api/campanha");
    expect(criacao?.corpo).toEqual({
      inicio: "2026-10-06",
      fim_previsto: "2026-12-06",
      nome: null,
    });
  });

  it("com campanha em andamento mostra a rodada pausada e permite encerrar", async () => {
    rodada = {
      ...SEM_CAMPANHA,
      rodada_id: 9,
      inicio: "2026-10-06",
      campanha: {
        nome: "Memorial",
        inicio: "2026-10-06",
        fim_previsto: "2026-11-06",
        pausada_desde: "2026-09-01",
        pausada_feitos: 12,
      },
    };
    abrir();
    expect(
      await screen.findByRole("heading", { name: "Campanha: Memorial" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/12 territórios feitos/)).toBeInTheDocument();
    // Com campanha em andamento, não se inicia outra.
    expect(screen.queryByRole("button", { name: "Iniciar campanha" })).toBeNull();
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole("button", { name: "Encerrar campanha" }));
    expect(pedidos.some((p) => p.caminho === "/api/campanha/encerrar")).toBe(true);
  });

  it("quem só consulta vê a campanha, mas não mexe nela", async () => {
    abrir(false);
    expect(
      await screen.findByText("Não há campanha em andamento."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Iniciar campanha" })).toBeNull();
  });
});
