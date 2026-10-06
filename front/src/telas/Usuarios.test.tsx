import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Usuarios } from "./Usuarios";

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
      if (caminho === "/api/usuarios" && metodo === "GET")
        return json([
          {
            id: 1,
            nome: "Pessoa Um",
            email: "um@exemplo.com",
            papel: "administrador",
            ativo: true,
          },
        ]);
      if (caminho === "/api/usuarios/1" && metodo === "PUT")
        return json({
          id: 1,
          nome: "Pessoa Um",
          email: "um@exemplo.com",
          papel: corpo?.papel,
          ativo: true,
        });
      if (caminho === "/api/convites")
        return json(
          { token: "abc", papel: corpo?.papel, expira_em: "2026-10-13T00:00:00Z" },
          201,
        );
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("os usuários", () => {
  it("convida, por padrão, com acesso a tudo", async () => {
    render(<Usuarios podeAlterar />);
    const acesso = await screen.findByLabelText("Acesso");
    expect(acesso).toHaveValue("administrador");
    expect(screen.getByText(/vale por 7 dias/)).toBeInTheDocument();

    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole("button", { name: "Gerar convite" }));
    expect(pedidos.find((p) => p.caminho === "/api/convites")?.corpo).toEqual({
      papel: "administrador",
    });
  });

  it("dá para convidar só para consulta", async () => {
    render(<Usuarios podeAlterar />);
    const usuario = userEvent.setup();
    await usuario.selectOptions(await screen.findByLabelText("Acesso"), "Só consulta");
    await usuario.click(screen.getByRole("button", { name: "Gerar convite" }));
    expect(pedidos.find((p) => p.caminho === "/api/convites")?.corpo).toEqual({
      papel: "consulta",
    });
  });

  it("dá para convidar para cuidar do território", async () => {
    render(<Usuarios podeAlterar />);
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Acesso"),
      "Território: altera o campo, vê o resto",
    );
    await usuario.click(screen.getByRole("button", { name: "Gerar convite" }));
    expect(pedidos.find((p) => p.caminho === "/api/convites")?.corpo).toEqual({
      papel: "territorio",
    });
  });

  it("troca o acesso de quem já tem conta, pela lista", async () => {
    render(<Usuarios podeAlterar />);
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Acesso de Pessoa Um"),
      "Território: altera o campo, vê o resto",
    );
    const troca = pedidos.find((p) => p.metodo === "PUT");
    expect(troca?.corpo).toEqual({ papel: "territorio", ativo: true });
  });
});
