import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Mensagem } from "./Mensagem";

const json = (corpo: unknown) => new Response(JSON.stringify(corpo), { status: 200 });

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string) => {
      if (caminho === "/api/territorios")
        return json([
          { id: 1, numero: 24, cor: null, ativo: true },
          { id: 2, numero: 21, cor: null, ativo: true },
        ]);
      if (caminho === "/api/dirigentes")
        return json([
          { id: 10, nome: "Irmão Alfa", dirigente: true },
          { id: 11, nome: "Irmão Beta", dirigente: true },
          { id: 12, nome: "Irmão Gama", dirigente: true },
        ]);
      if (caminho === "/api/dias-do-campo")
        return json([
          { dia_da_semana: 1, ativo: false, dirigentes: [], preferencias: [] },
          { dia_da_semana: 2, ativo: true, dirigentes: [10, 11], preferencias: [] },
          { dia_da_semana: 6, ativo: true, dirigentes: [], preferencias: [] },
        ]);
      if (caminho === "/api/rodada")
        return json({
          campanha: null,
          rodada_id: 1,
          inicio: "2026-09-01",
          feitos: [],
          atribuicoes: [
            {
              id: 1,
              territorio_id: 1,
              dirigente_id: null,
              dia_da_semana: 2,
              inicio: "2026-09-29",
            },
            {
              id: 2,
              territorio_id: 2,
              dirigente_id: 12,
              dia_da_semana: 6,
              inicio: "2026-10-03",
            },
          ],
        });
      return json({});
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function abrir() {
  render(
    <MemoryRouter>
      <Mensagem />
    </MemoryRouter>,
  );
}

async function texto(): Promise<string> {
  const area = (await screen.findByLabelText("Mensagem")) as HTMLTextAreaElement;
  return area.value;
}

describe("a mensagem de segunda", () => {
  it("monta o texto com o território do dia e marca só os dirigentes fixos", async () => {
    abrir();
    const usuario = userEvent.setup();
    fireEvent.change(await screen.findByLabelText("Uma data da semana"), {
      target: { value: "2026-09-28" },
    });
    await screen.findByLabelText("Quem dirige no sábado");
    await usuario.selectOptions(
      screen.getByLabelText("Quem dirige no sábado"),
      "Irmão Gama",
    );

    const m = await texto();
    expect(m).toContain("Os territórios da semana 28/09:");
    expect(m).toContain("- Terça (@Irmão Alfa) - 24"); // território do dia
    expect(m).toContain("- Sábado(Irmão Gama) - 21"); // por dirigente, sem @
    expect(m).not.toContain("Segunda"); // dia sem campo não entra
  });

  it("nos dois dirigentes da terça, alterna a partir da última mensagem copiada", async () => {
    window.localStorage.setItem("mii.mensagem.ultimo.2", "10");
    abrir();
    await screen.findByLabelText("Quem dirige na terça");
    // O último foi o Alfa, então esta semana é do Beta.
    expect(screen.getByLabelText("Quem dirige na terça")).toHaveValue("11");
    expect(await texto()).toContain("(@Irmão Beta)");
  });

  it("copia a mensagem e lembra quem dirigiu na terça", async () => {
    abrir();
    const usuario = userEvent.setup();
    // Depois do `setup`, que instala a sua própria área de transferência.
    const escrever = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await screen.findByLabelText("Quem dirige na terça");
    await usuario.click(screen.getByRole("button", { name: "Copiar mensagem" }));

    expect(escrever).toHaveBeenCalledOnce();
    expect(await screen.findByText("✓ Copiada.")).toBeInTheDocument();
    expect(window.localStorage.getItem("mii.mensagem.ultimo.2")).toBe("10");
  });
});
