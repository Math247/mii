import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pessoa } from "../api/cliente";
import { AcessoAoMii } from "./AcessoAoMii";

let pedidos: { metodo: string; caminho: string; corpo?: Record<string, unknown> }[];
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

const PESSOA: Pessoa = {
  id: 7,
  nome: "Irmão Fictício",
  so_ajudante: false,
  ativa: true,
  partes: [],
  grupo: "irmao",
  dirigente: true,
};

function servidor(usuarios: unknown[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      const metodo = opcoes.method ?? "GET";
      const corpo =
        typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
      pedidos.push({ metodo, caminho, corpo });
      if (caminho === "/api/usuarios") return json(usuarios);
      if (caminho === "/api/convites")
        return json(
          { token: "abc", papel: corpo?.papel, expira_em: "2026-10-17T00:00:00Z" },
          201,
        );
      return json({}, 404);
    }),
  );
}

function abrir(pessoa: Pessoa = PESSOA) {
  render(
    <MemoryRouter>
      <AcessoAoMii pessoa={pessoa} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  pedidos = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("o acesso ao Mii, na página da pessoa", () => {
  it("convida a pessoa, por padrão só para consulta", async () => {
    servidor([]);
    abrir();
    const usuario = userEvent.setup();
    expect(await screen.findByLabelText("Acesso")).toHaveValue("consulta");
    await usuario.click(screen.getByRole("button", { name: "Gerar convite" }));
    expect(pedidos.find((p) => p.caminho === "/api/convites")?.corpo).toEqual({
      papel: "consulta",
      pessoa_id: 7,
    });
    expect(await screen.findByLabelText("Link do convite")).toHaveValue(
      `${window.location.origin}/convite/abc`,
    );
  });

  it("dá para convidar para cuidar do território", async () => {
    servidor([]);
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Acesso"),
      "Território: altera o campo, vê o resto",
    );
    await usuario.click(screen.getByRole("button", { name: "Gerar convite" }));
    expect(pedidos.find((p) => p.caminho === "/api/convites")?.corpo).toEqual({
      papel: "territorio",
      pessoa_id: 7,
    });
  });

  it("mostra a conta de quem já tem, e não convida de novo", async () => {
    servidor([
      {
        id: 3,
        nome: "Irmão Fictício",
        email: "ficticio@exemplo.com",
        papel: "territorio",
        ativo: true,
        pessoa_id: 7,
      },
    ]);
    abrir();
    expect(
      await screen.findByText(
        "ficticio@exemplo.com · Território: altera o campo, vê o resto",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Gerar convite" })).toBeNull();
  });

  it("não convida quem está desativado", async () => {
    servidor([]);
    abrir({ ...PESSOA, ativa: false });
    expect(
      await screen.findByText(/Ative o cadastro para convidar/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Gerar convite" })).toBeNull();
  });
});
