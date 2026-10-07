import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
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
            pessoa_id: 10,
          },
          {
            id: 2,
            nome: "Conta Solta",
            email: "solta@exemplo.com",
            papel: "consulta",
            ativo: true,
            pessoa_id: null,
          },
        ]);
      if (caminho === "/api/pessoas")
        return json([
          { id: 10, nome: "Pessoa Um", ativa: true, grupo: "irmao" },
          { id: 11, nome: "Irmã Livre Fictícia", ativa: true, grupo: "irma" },
          { id: 12, nome: "Irmã Desativada Fictícia", ativa: false, grupo: "irma" },
        ]);
      if (caminho === "/api/usuarios/1" && metodo === "PUT")
        return json({
          id: 1,
          nome: "Pessoa Um",
          email: "um@exemplo.com",
          papel: corpo?.papel,
          ativo: true,
          pessoa_id: 10,
        });
      if (caminho === "/api/usuarios/2" && metodo === "PUT")
        return json({ detail: "pessoa_ja_tem_conta" }, 409);
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function abrir() {
  render(
    <MemoryRouter>
      <Usuarios podeAlterar />
    </MemoryRouter>,
  );
}

describe("os usuários", () => {
  it("não convida mais por aqui: aponta para a página da pessoa", async () => {
    abrir();
    await screen.findByText("um@exemplo.com · Acesso a tudo");
    expect(screen.queryByRole("button", { name: "Gerar convite" })).toBeNull();
    expect(screen.getByText(/Para convidar alguém/)).toBeInTheDocument();
  });

  it("troca o acesso de quem já tem conta, pela lista", async () => {
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Acesso de Pessoa Um"),
      "Território: altera o campo, vê o resto",
    );
    const troca = pedidos.find((p) => p.metodo === "PUT");
    expect(troca?.corpo).toEqual({ papel: "territorio", ativo: true });
  });

  it("liga a conta solta a uma pessoa ativa e sem conta", async () => {
    abrir();
    const usuario = userEvent.setup();
    const ligar = await screen.findByLabelText("Quem é Conta Solta no cadastro");
    // Só quem pode: nem quem já tem conta, nem quem está desativada.
    expect(screen.queryByLabelText("Quem é Pessoa Um no cadastro")).toBeNull();
    expect(
      Array.from(ligar.querySelectorAll("option")).map((o) => o.textContent),
    ).toEqual(["Ligar a quem?", "Irmã Livre Fictícia"]);
    await usuario.selectOptions(ligar, "Irmã Livre Fictícia");
    const troca = pedidos.find((p) => p.caminho === "/api/usuarios/2");
    expect(troca?.corpo).toEqual({ papel: "consulta", ativo: true, pessoa_id: 11 });
    expect(await screen.findByRole("alert")).toHaveTextContent("já tem conta");
  });
});
