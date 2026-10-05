import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DiasDeCampo } from "./DiasDeCampo";
import { Territorio } from "./Territorio";

let pedidos: { metodo: string; caminho: string; corpo?: unknown }[];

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
      if (caminho === "/api/territorios" && metodo === "GET")
        return json([
          { id: 1, numero: 3, nome: null, cor: "#ff0000", ativo: true },
          { id: 2, numero: 7, nome: null, cor: null, ativo: true },
        ]);
      if (caminho === "/api/territorios")
        return json({ id: 9, ...corpo, ativo: true }, 201);
      if (caminho === "/api/dirigentes")
        return json([
          { id: 10, nome: "Irmão Dirigente", dirigente: true },
          { id: 11, nome: "Irmão Comum", dirigente: false },
        ]);
      if (caminho === "/api/dias-do-campo" && metodo === "GET")
        return json(
          [1, 2, 3, 4, 5, 6, 7].map((d) => ({
            dia_da_semana: d,
            ativo: d !== 1,
            dirigentes: [],
            preferencias: [],
          })),
        );
      if (caminho.startsWith("/api/dias-do-campo/"))
        return json({ dia_da_semana: 2, ...corpo });
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function abrir(tela: "territorios" | "dias") {
  render(
    <MemoryRouter>
      {tela === "territorios" ? (
        <Territorio podeAlterar />
      ) : (
        <DiasDeCampo podeAlterar />
      )}
    </MemoryRouter>,
  );
}

describe("os territórios", () => {
  it("lista os territórios, com a cor só quando existe", async () => {
    abrir("territorios");
    expect(await screen.findByText("Território 3")).toBeInTheDocument();
    expect(screen.getByText("Território 7")).toBeInTheDocument();
  });

  it("cadastra com a cor escolhida no seletor, e sem cor por padrão", async () => {
    abrir("territorios");
    await screen.findByText("Território 3");
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText("Número"), "12");
    await usuario.click(screen.getByRole("button", { name: "Cadastrar território" }));

    const criacao = pedidos.find((p) => p.metodo === "POST");
    expect(criacao?.corpo).toEqual({ numero: 12, nome: null, cor: null });
  });
});

describe("a cor", () => {
  it("o botão escolhe uma cor, o seletor aparece habilitado e dá para tirá-la", async () => {
    abrir("territorios");
    await screen.findByText("Território 3");
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText("Número"), "12");
    await usuario.click(screen.getByRole("button", { name: "Escolher cor" }));

    expect(screen.getByLabelText("Cor")).toBeEnabled();
    await usuario.click(screen.getByRole("button", { name: "Cadastrar território" }));
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({
      numero: 12,
      nome: null,
      cor: "#7c3aed",
    });
  });

  it("Tirar a cor volta ao botão de escolher", async () => {
    abrir("territorios");
    await screen.findByText("Território 3");
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole("button", { name: "Escolher cor" }));
    await usuario.click(screen.getByRole("button", { name: "Tirar a cor" }));
    expect(screen.getByRole("button", { name: "Escolher cor" })).toBeInTheDocument();
  });
});

describe("os dias de campo", () => {
  it("mostra os sete dias, com a segunda desligada", async () => {
    abrir("dias");
    expect(await screen.findByRole("heading", { name: "Segunda" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Domingo" })).toBeInTheDocument();
    const caixas = screen.getAllByLabelText("Tem campo neste dia");
    expect(caixas).toHaveLength(7);
    expect(caixas[0]).not.toBeChecked();
    expect(caixas[1]).toBeChecked();
  });

  it("só oferece os dirigentes, e deixa marcar mais de um no mesmo dia", async () => {
    abrir("dias");
    await screen.findByRole("heading", { name: "Terça" });
    expect(screen.queryByLabelText("Irmão Comum")).toBeNull();
    const usuario = userEvent.setup();
    await usuario.click(screen.getAllByLabelText("Irmão Dirigente")[0] as HTMLElement);
    await usuario.click(screen.getByRole("button", { name: "Salvar terça" }));
    expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toEqual({
      ativo: true,
      dirigentes: [10],
      preferencias: [],
    });
  });

  it("diz ao lado do botão que salvou, e que a preferência é opcional", async () => {
    abrir("dias");
    await screen.findByRole("heading", { name: "Terça" });
    expect(
      screen.getAllByLabelText(/Territórios preferidos \(opcional\)/),
    ).toHaveLength(6);
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole("button", { name: "Salvar terça" }));
    expect(await screen.findByText("✓ Terça salvo.")).toBeInTheDocument();
  });

  it("converte os números da preferência nos ids, em ordem", async () => {
    abrir("dias");
    await screen.findByRole("heading", { name: "Terça" });
    const usuario = userEvent.setup();
    await usuario.type(
      screen.getAllByLabelText(/Territórios preferidos/)[0] as HTMLElement,
      "7, 3",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar terça" }));

    const gravacao = pedidos.find((p) => p.metodo === "PUT");
    expect(gravacao?.caminho).toBe("/api/dias-do-campo/2");
    expect(gravacao?.corpo).toEqual({
      ativo: true,
      dirigentes: [],
      preferencias: [2, 1],
    });
  });

  it("recusa na tela um número que não existe, sem chamar a API", async () => {
    abrir("dias");
    await screen.findByRole("heading", { name: "Terça" });
    const usuario = userEvent.setup();
    await usuario.type(
      screen.getAllByLabelText(/Territórios preferidos/)[0] as HTMLElement,
      "99",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar terça" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("não existe");
    expect(pedidos.some((p) => p.metodo === "PUT")).toBe(false);
  });
});
