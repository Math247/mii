import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";

/**
 * A reorganização das abas do campo: a tela Território é uma tela só (sem
 * abas), e o que se mexe de vez em quando (os territórios, os dias de campo e a
 * campanha) mora no Cadastro do campo, um item da coluna lateral. Os endereços
 * de antes continuam levando a quem os guardou.
 */

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string) => {
      if (caminho === "/api/eu")
        return json({ nome: "Pessoa de Teste", papel: "administrador" });
      if (caminho === "/api/territorios")
        return json([{ id: 1, numero: 3, cor: null, ativo: true }]);
      if (caminho === "/api/dirigentes") return json([]);
      if (caminho === "/api/dias-do-campo") return json([]);
      if (caminho === "/api/fotos-dos-territorios")
        return json({ geral: false, territorios: [] });
      if (caminho === "/api/saidas-do-campo") return json([]);
      if (caminho === "/api/campo")
        return json({ campanha: null, atribuicoes: [], fila: [] });
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function abrirEm(endereco: string) {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[endereco]}>
        <App />
      </MemoryRouter>
    </StrictMode>,
  );
  return screen.findByRole("navigation", { name: "Seções" });
}

describe("o Cadastro do campo", () => {
  it("é um item só da coluna lateral, depois do Cadastro de partes", async () => {
    const menu = await abrirEm("/");
    const itens = within(menu)
      .getAllByRole("link")
      .map((l) => l.textContent);
    expect(itens).toContain("Cadastro do campo");
    expect(itens.indexOf("Cadastro do campo")).toBe(
      itens.indexOf("Cadastro de partes") + 1,
    );
    // A barra de baixo tem cinco itens e não comporta mais um: este só aparece
    // na lateral (a classe é a que o CSS usa para escondê-lo na barra).
    const li = (nome: string) =>
      within(menu).getByRole("link", { name: nome }).closest("li");
    expect(li("Cadastro do campo")?.className).toMatch(/soLateral/);
    expect(li("Território")?.className ?? "").not.toMatch(/soLateral/);
  });

  it("tem três abas, e o menu acende nele em qualquer uma delas, e não em Território", async () => {
    const menu = await abrirEm("/campo/dias");
    expect(
      await screen.findByRole("heading", { name: "Cadastro do campo", level: 1 }),
    ).toBeInTheDocument();

    const abas = screen.getByRole("navigation", { name: "Cadastro do campo" });
    expect(
      within(abas)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual(["Territórios", "Dias de campo", "Campanha"]);
    expect(within(abas).getByRole("link", { name: "Dias de campo" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    expect(
      within(menu).getByRole("link", { name: "Cadastro do campo" }),
    ).toHaveAttribute("aria-current", "page");
    expect(within(menu).getByRole("link", { name: "Território" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("o item da lateral leva às abas, começando pelos Territórios", async () => {
    const menu = await abrirEm("/");
    await userEvent
      .setup()
      .click(within(menu).getByRole("link", { name: "Cadastro do campo" }));
    const abas = await screen.findByRole("navigation", { name: "Cadastro do campo" });
    expect(within(abas).getByRole("link", { name: "Territórios" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("a tela Território", () => {
  it("tem as abas Fila, Relatório e Calendário, e o menu acende nela", async () => {
    const menu = await abrirEm("/territorio");
    expect(
      await screen.findByRole("heading", { name: "Território", level: 1 }),
    ).toBeInTheDocument();
    const abas = within(screen.getByRole("navigation", { name: "Território" }));
    expect(abas.getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Fila",
      "Relatório",
      "Calendário",
    ]);
    expect(within(menu).getByRole("link", { name: "Território" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("os endereços de antes da reorganização", () => {
  it.each([
    ["/territorio/cadastro", "Territórios"],
    ["/territorio/dias", "Dias de campo"],
    ["/territorio/campanha", "Campanha"],
  ])("%s leva à aba %s do Cadastro do campo", async (antigo, aba) => {
    await abrirEm(antigo);
    const abas = await screen.findByRole("navigation", { name: "Cadastro do campo" });
    expect(within(abas).getByRole("link", { name: aba })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("/campo/saidas leva a Dias de campo, onde as saídas moram", async () => {
    await abrirEm("/campo/saidas");
    const abas = await screen.findByRole("navigation", { name: "Cadastro do campo" });
    expect(within(abas).getByRole("link", { name: "Dias de campo" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it.each(["/territorio/lancamentos", "/territorio/mensagem"])(
    "%s leva à tela Território",
    async (antigo) => {
      await abrirEm(antigo);
      expect(
        await screen.findByRole("heading", { name: "Território", level: 1 }),
      ).toBeInTheDocument();
      expect(
        await screen.findByRole("heading", { name: "Mensagem de segunda" }),
      ).toBeInTheDocument();
    },
  );
});
