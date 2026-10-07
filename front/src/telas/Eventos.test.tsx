import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Eventos } from "./Eventos";

let pedidos: { metodo: string; caminho: string; corpo?: Record<string, unknown> }[];
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

beforeEach(() => {
  pedidos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      const metodo = opcoes.method ?? "GET";
      const corpo =
        typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
      pedidos.push({ metodo, caminho, corpo });
      if (metodo === "GET") return json([]);
      return json({ semana: "2026-10-07", ...corpo });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("os eventos", () => {
  it("não oferece mais a etiqueta: só mudar de dia ou não ter reunião", async () => {
    render(
      <MemoryRouter>
        <Eventos podeAlterar />
      </MemoryRouter>,
    );
    const tipo = await screen.findByLabelText("O que acontece");
    expect(tipo).toHaveTextContent("A reunião muda de dia");
    expect(tipo).toHaveTextContent("Não há reunião");
    expect(tipo).not.toHaveTextContent("etiqueta");
  });

  it("a descrição é opcional e acompanha o evento de mudar de dia", async () => {
    render(
      <MemoryRouter>
        <Eventos podeAlterar />
      </MemoryRouter>,
    );
    const usuario = userEvent.setup();
    const data = await screen.findByLabelText("Uma data da semana");
    await usuario.type(data, "2026-10-07");
    await usuario.selectOptions(
      screen.getByLabelText("Dia da reunião"),
      "terça, 06/10/2026",
    );
    await usuario.type(
      screen.getByLabelText("Descrição (opcional)"),
      "Visita do superintendente",
    );
    await usuario.click(screen.getByRole("button", { name: "Gravar evento" }));

    const gravacao = pedidos.find((p) => p.metodo === "PUT");
    expect(gravacao?.caminho).toBe("/api/eventos/2026-10-07");
    expect(gravacao?.corpo).toEqual({
      tipo: "muda_dia",
      dia: "2026-10-06",
      descricao: "Visita do superintendente",
      visita: false,
    });
  });

  it("sem descrição, grava sem ela", async () => {
    render(
      <MemoryRouter>
        <Eventos podeAlterar />
      </MemoryRouter>,
    );
    const usuario = userEvent.setup();
    await usuario.type(
      await screen.findByLabelText("Uma data da semana"),
      "2026-10-07",
    );
    await usuario.selectOptions(
      screen.getByLabelText("O que acontece"),
      "Não há reunião",
    );
    await usuario.click(screen.getByRole("button", { name: "Gravar evento" }));
    expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toEqual({
      tipo: "sem_reuniao",
      dia: null,
      descricao: null,
      visita: false,
    });
  });

  it("a caixa 'É a visita do superintendente' grava a marca e some depois de gravar", async () => {
    render(
      <MemoryRouter>
        <Eventos podeAlterar />
      </MemoryRouter>,
    );
    const usuario = userEvent.setup();
    await usuario.type(
      await screen.findByLabelText("Uma data da semana"),
      "2026-10-07",
    );
    await usuario.selectOptions(
      screen.getByLabelText("O que acontece"),
      "Não há reunião",
    );
    const caixa = screen.getByLabelText("É a visita do superintendente");
    expect(caixa).not.toBeChecked();
    await usuario.click(caixa);
    await usuario.click(screen.getByRole("button", { name: "Gravar evento" }));
    expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toEqual({
      tipo: "sem_reuniao",
      dia: null,
      descricao: null,
      visita: true,
    });
    // O formulário volta ao começo: a próxima semana não herda a marca.
    await screen.findByText(/Evento gravado/);
    expect(screen.getByLabelText("É a visita do superintendente")).not.toBeChecked();
  });
});
