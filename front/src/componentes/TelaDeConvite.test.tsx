import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TelaDeConvite } from "./TelaDeConvite";

let fetchEspiao: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchEspiao = vi.fn();
  vi.stubGlobal("fetch", fetchEspiao);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function abrir() {
  render(
    <MemoryRouter initialEntries={["/convite/abc123"]}>
      <Routes>
        <Route path="convite/:token" element={<TelaDeConvite />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function preencherEEnviar() {
  const usuario = userEvent.setup();
  await usuario.type(screen.getByLabelText("Nome"), "Convidada Teste");
  await usuario.type(screen.getByLabelText("E-mail"), "convidada@exemplo.com");
  await usuario.type(screen.getByLabelText(/^Senha/), "uma frase-senha de teste");
  await usuario.click(screen.getByRole("button", { name: "Criar conta" }));
}

describe("a tela de convite", () => {
  it("envia o token da URL com os dados e mostra que a conta foi criada", async () => {
    fetchEspiao.mockResolvedValue(new Response(null, { status: 204 }));
    abrir();
    await preencherEEnviar();

    expect(
      await screen.findByRole("heading", { name: "Conta criada" }),
    ).toBeInTheDocument();
    const corpo = JSON.parse(fetchEspiao.mock.calls[0]?.[1]?.body as string);
    expect(corpo).toMatchObject({
      token: "abc123",
      nome: "Convidada Teste",
      email: "convidada@exemplo.com",
    });
  });

  it("diz que o convite não vale mais quando o servidor responde 404", async () => {
    fetchEspiao.mockResolvedValue(new Response("{}", { status: 404 }));
    abrir();
    await preencherEEnviar();

    expect(await screen.findByRole("alert")).toHaveTextContent("não vale mais");
  });

  it("avisa quando o e-mail já tem conta", async () => {
    fetchEspiao.mockResolvedValue(
      new Response(JSON.stringify({ detail: "email_em_uso" }), { status: 409 }),
    );
    abrir();
    await preencherEEnviar();

    expect(await screen.findByRole("alert")).toHaveTextContent("Já existe uma conta");
  });
});
