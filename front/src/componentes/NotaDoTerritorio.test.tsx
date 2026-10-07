import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotaDoTerritorio } from "./NotaDoTerritorio";

let pedidos: { metodo: string; caminho: string; corpo?: unknown }[];

beforeEach(() => {
  pedidos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      pedidos.push({
        metodo: opcoes.method ?? "GET",
        caminho,
        corpo: typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined,
      });
      return new Response(null, { status: 204 });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const ANOTADA = {
  nota: "Até a rua das Flores",
  nota_em: "2026-10-12T21:00:00Z",
  nota_por_nome: "Irmão Fictício",
};

describe("a nota do território em mãos", () => {
  it("quem escreve salva a nota na atribuição", async () => {
    render(<NotaDoTerritorio atribuicaoId={40} inicial={{}} podeEditar />);
    const usuario = userEvent.setup();
    const salvar = screen.getByRole("button", { name: "Salvar nota" });
    // Sem mudança, não há o que salvar.
    expect(salvar).toBeDisabled();
    await usuario.type(screen.getByLabelText("Até onde foi feito"), "Metade feita ");
    await usuario.click(salvar);

    expect(pedidos).toEqual([
      {
        metodo: "PUT",
        caminho: "/api/campo/atribuicoes/40/nota",
        corpo: { nota: "Metade feita " },
      },
    ]);
    expect(await screen.findByText("Nota salva.")).toBeVisible();
    expect(screen.getByLabelText("Até onde foi feito")).toHaveValue("Metade feita");
  });

  it("apagar o texto e salvar apaga a nota", async () => {
    render(<NotaDoTerritorio atribuicaoId={40} inicial={ANOTADA} podeEditar />);
    expect(screen.getByText(/Anotado por Irmão Fictício em 12\/10/)).toBeVisible();
    const usuario = userEvent.setup();
    await usuario.clear(screen.getByLabelText("Até onde foi feito"));
    await usuario.click(screen.getByRole("button", { name: "Salvar nota" }));
    expect(pedidos[0]?.corpo).toEqual({ nota: "" });
    expect(await screen.findByText("Nota apagada.")).toBeVisible();
  });

  it("quem só lê vê o texto, sem campo, e nada quando não há nota", () => {
    const { rerender } = render(
      <NotaDoTerritorio atribuicaoId={40} inicial={ANOTADA} podeEditar={false} />,
    );
    expect(screen.getByText(/Até onde foi feito: Até a rua das Flores/)).toBeVisible();
    expect(screen.queryByRole("textbox")).toBeNull();
    // Outra atribuição é outro componente (as telas dão a `key` de cada uma).
    rerender(
      <NotaDoTerritorio key={41} atribuicaoId={41} inicial={{}} podeEditar={false} />,
    );
    expect(screen.queryByText(/Até onde foi feito/)).toBeNull();
  });
});
