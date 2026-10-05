import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Territorio } from "./Territorio";

let fetchEspiao: ReturnType<typeof vi.fn>;
let pedidos: { metodo: string; caminho: string; corpo?: unknown }[];

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

beforeEach(() => {
  pedidos = [];
  fetchEspiao = vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
    const metodo = opcoes.method ?? "GET";
    const corpo = typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
    pedidos.push({ metodo, caminho, corpo });
    if (caminho === "/api/territorios" && metodo === "GET")
      return json([
        { id: 1, numero: 3, nome: null, cor: null, ativo: true },
        { id: 2, numero: 7, nome: null, cor: null, ativo: true },
      ]);
    if (caminho === "/api/dirigentes")
      return json([{ id: 10, nome: "Irmão Teste", dirigente: true }]);
    if (caminho === "/api/dias-do-campo" && metodo === "GET")
      return json(
        [1, 2, 3, 4, 5].map((d) => ({
          dia_da_semana: d,
          dirigente_id: null,
          preferencias: [],
        })),
      );
    if (caminho.startsWith("/api/dias-do-campo/"))
      return json({
        dia_da_semana: 1,
        dirigente_id: 10,
        preferencias: corpo.preferencias,
      });
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchEspiao);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function abrir() {
  render(
    <MemoryRouter>
      <Territorio podeAlterar />
    </MemoryRouter>,
  );
}

describe("o cadastro do território", () => {
  it("lista os territórios e os dirigentes", async () => {
    abrir();
    expect(await screen.findByText("Território 3")).toBeInTheDocument();
    expect(screen.getByText("Território 7")).toBeInTheDocument();
    expect(await screen.findByLabelText("Irmão Teste")).toBeChecked();
  });

  it("converte os números da preferência nos ids do território, em ordem", async () => {
    abrir();
    await screen.findByText("Território 3");
    const usuario = userEvent.setup();
    await usuario.type(
      screen.getAllByLabelText("Territórios preferidos")[0] as HTMLElement,
      "7, 3",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar segunda" }));

    const gravacao = pedidos.find((p) => p.metodo === "PUT");
    expect(gravacao?.caminho).toBe("/api/dias-do-campo/1");
    expect(gravacao?.corpo).toEqual({ dirigente_id: null, preferencias: [2, 1] });
  });

  it("recusa na tela um número que não existe, sem chamar a API", async () => {
    abrir();
    await screen.findByText("Território 3");
    const usuario = userEvent.setup();
    await usuario.type(
      screen.getAllByLabelText("Territórios preferidos")[0] as HTMLElement,
      "99",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar segunda" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("não existe");
    expect(pedidos.some((p) => p.metodo === "PUT")).toBe(false);
  });
});
