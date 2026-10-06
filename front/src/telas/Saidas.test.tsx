import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Saidas } from "./Saidas";

type Pedido = { metodo: string; caminho: string; corpo?: Record<string, unknown> };
let pedidos: Pedido[];
let respostaDaGravacao: () => Response;

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

const CADASTRADAS = [
  {
    id: 1,
    dia_da_semana: 7,
    posicao: 2,
    nome: "Casa Clarice",
    modo: "somente",
    ativa: true,
    territorios: [1],
  },
  {
    id: 2,
    dia_da_semana: 2,
    posicao: 1,
    nome: "Terça",
    modo: "todos_menos",
    ativa: true,
    territorios: [2],
  },
];

beforeEach(() => {
  pedidos = [];
  respostaDaGravacao = () => json({}, 201);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      const metodo = opcoes.method ?? "GET";
      const corpo =
        typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
      pedidos.push({ metodo, caminho, corpo });
      if (caminho === "/api/territorios")
        return json([
          { id: 1, numero: 3, cor: null, ativo: true },
          { id: 2, numero: 7, cor: null, ativo: true },
          { id: 3, numero: 9, cor: null, ativo: false },
        ]);
      if (caminho === "/api/saidas-do-campo" && metodo === "GET")
        return json(CADASTRADAS);
      if (caminho.startsWith("/api/saidas-do-campo")) return respostaDaGravacao();
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function abrir(podeAlterar = true) {
  render(
    <MemoryRouter>
      <Saidas podeAlterar={podeAlterar} />
    </MemoryRouter>,
  );
}

const gravacoes = () => pedidos.filter((p) => p.metodo !== "GET");

describe("o cadastro das saídas", () => {
  it("lista cada saída com o dia, a posição e o que ela aceita", async () => {
    abrir();
    expect(
      await screen.findByRole("heading", { name: "Domingo 2: Casa Clarice" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Terça 1: Terça" })).toBeInTheDocument();
    // A casa só aceita o território 3; a terça aceita todos, menos o 7.
    // O rótulo muda com o modo, e cada um aparece tantas vezes quanto o
    // componente o repete (rótulo e botão que abre a lista).
    const usa = screen.getAllByText("Territórios que esta saída usa");
    const naoUsa = screen.getAllByText("Territórios que esta saída não usa");
    // A casa é "só"; a terça e o formulário de uma saída nova são "todos, menos".
    expect(naoUsa).toHaveLength(usa.length * 2);
  });

  it("só oferece os territórios em uso", async () => {
    abrir();
    await screen.findByRole("heading", { name: "Domingo 2: Casa Clarice" });
    expect(screen.queryByLabelText("Território 9")).toBeNull();
    expect(screen.getAllByLabelText("Território 3").length).toBeGreaterThan(0);
  });

  it("cadastra uma saída que só pode usar os territórios marcados", async () => {
    abrir();
    const usuario = userEvent.setup();
    const nova = (await screen.findByRole("heading", { name: "Nova saída" })).closest(
      "section",
    ) as HTMLElement;
    await usuario.selectOptions(
      within(nova).getByLabelText("Dia da semana"),
      "Domingo",
    );
    await usuario.selectOptions(within(nova).getByLabelText("Posição no dia"), "2");
    await usuario.type(within(nova).getByLabelText("Nome"), "Casa Sadi");
    await usuario.click(within(nova).getByLabelText("Só os que eu marcar"));
    await usuario.click(within(nova).getByLabelText("Território 7"));
    await usuario.click(within(nova).getByRole("button", { name: "Cadastrar saída" }));

    expect(gravacoes()[0]).toMatchObject({
      metodo: "POST",
      caminho: "/api/saidas-do-campo",
      corpo: {
        dia_da_semana: 7,
        posicao: 2,
        nome: "Casa Sadi",
        modo: "somente",
        territorios: [2],
      },
    });
    expect(await within(nova).findByText("✓ Salvo.")).toBeInTheDocument();
  });

  it("cadastra uma saída que não pode usar os territórios marcados", async () => {
    abrir();
    const usuario = userEvent.setup();
    const nova = (await screen.findByRole("heading", { name: "Nova saída" })).closest(
      "section",
    ) as HTMLElement;
    await usuario.type(within(nova).getByLabelText("Nome"), "Quarta a sexta");
    await usuario.click(within(nova).getByLabelText("Território 3"));
    await usuario.click(within(nova).getByRole("button", { name: "Cadastrar saída" }));
    expect(gravacoes()[0]?.corpo).toMatchObject({
      modo: "todos_menos",
      territorios: [1],
    });
  });

  it("sem nome, não cadastra", async () => {
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Cadastrar saída" }));
    expect(gravacoes()).toHaveLength(0);
  });

  it("editar uma saída manda a lista nova e se ela está em uso", async () => {
    abrir();
    const usuario = userEvent.setup();
    const casa = (
      await screen.findByRole("heading", { name: "Domingo 2: Casa Clarice" })
    ).closest("form") as HTMLElement;
    await usuario.click(within(casa).getByLabelText("Território 7"));
    await usuario.click(within(casa).getByLabelText("Em uso"));
    await usuario.click(
      within(casa).getByRole("button", { name: "Salvar Casa Clarice" }),
    );
    expect(gravacoes()[0]).toMatchObject({
      metodo: "PUT",
      caminho: "/api/saidas-do-campo/1",
      corpo: {
        dia_da_semana: 7,
        posicao: 2,
        nome: "Casa Clarice",
        modo: "somente",
        territorios: [1, 2],
        ativa: false,
      },
    });
  });

  it("uma saída repetida mostra o motivo", async () => {
    respostaDaGravacao = () => json({ detail: "saida_repetida" }, 409);
    abrir();
    const usuario = userEvent.setup();
    const nova = (await screen.findByRole("heading", { name: "Nova saída" })).closest(
      "section",
    ) as HTMLElement;
    await usuario.type(within(nova).getByLabelText("Nome"), "Casa Clarice");
    await usuario.click(within(nova).getByRole("button", { name: "Cadastrar saída" }));
    expect(
      await screen.findByText("Já existe uma saída com este dia, posição e nome."),
    ).toBeInTheDocument();
  });

  it("quem só consulta vê as saídas e nenhum controle", async () => {
    abrir(false);
    await screen.findByRole("heading", { name: "Domingo 2: Casa Clarice" });
    expect(screen.queryByRole("button", { name: /Salvar|Cadastrar/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Nova saída" })).toBeNull();
  });
});
