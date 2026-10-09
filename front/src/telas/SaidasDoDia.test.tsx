import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DiasDeCampo } from "./DiasDeCampo";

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
      if (caminho === "/api/dirigentes") return json([]);
      if (caminho === "/api/dias-do-campo" && metodo === "GET")
        return json(
          [1, 2, 3, 4, 5, 6, 7].map((d) => ({
            dia_da_semana: d,
            ativo: true,
            dirigentes: [],
          })),
        );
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
      <DiasDeCampo podeAlterar={podeAlterar} />
    </MemoryRouter>,
  );
}

const gravacoes = () => pedidos.filter((p) => p.metodo !== "GET");

/** As saídas de um dia da semana, que moram dentro do cadastro do dia. */
async function doDia(nome: string): Promise<HTMLElement> {
  return screen.findByRole("region", { name: `Saídas de ${nome.toLowerCase()}` });
}

describe("as saídas, dentro dos dias de campo", () => {
  it("mostra, em cada dia, as suas saídas e as opções de cada uma", async () => {
    abrir();
    const domingo = await doDia("Domingo");
    expect(
      within(domingo).getByRole("heading", { name: "Saída 2" }),
    ).toBeInTheDocument();
    expect(
      within(domingo).getByRole("heading", { name: "Casa Clarice" }),
    ).toBeInTheDocument();
    const terca = await doDia("Terça");
    expect(within(terca).getByRole("heading", { name: "Saída 1" })).toBeInTheDocument();
    // Um dia sem saída diz isso, e não mostra número nenhum para escolher.
    expect(
      within(await doDia("Segunda")).getByText("Nenhuma saída cadastrada neste dia."),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Posição no dia")).toBeNull();
  });

  it("só oferece os territórios em uso", async () => {
    abrir();
    await doDia("Domingo");
    expect(screen.queryByLabelText("Território 9")).toBeNull();
    expect(screen.getAllByLabelText("Território 3").length).toBeGreaterThan(0);
  });

  it("acrescentar a primeira saída de um dia cadastra a saída 1, só com os marcados", async () => {
    abrir();
    const usuario = userEvent.setup();
    const segunda = await doDia("Segunda");
    await usuario.click(
      within(segunda).getByRole("button", { name: "Acrescentar saída em segunda" }),
    );
    expect(
      within(segunda).getByRole("heading", { name: "Saída 1" }),
    ).toBeInTheDocument();
    await usuario.type(within(segunda).getByLabelText("Nome"), "Segunda de teste");
    await usuario.click(within(segunda).getByLabelText("Só os que eu marcar"));
    await usuario.click(within(segunda).getByLabelText("Território 7"));
    await usuario.click(within(segunda).getByRole("button", { name: "Cadastrar" }));

    expect(gravacoes()[0]).toMatchObject({
      metodo: "POST",
      caminho: "/api/saidas-do-campo",
      corpo: {
        dia_da_semana: 1,
        posicao: 1,
        nome: "Segunda de teste",
        modo: "somente",
        territorios: [2],
      },
    });
  });

  it("acrescentar outra saída num dia que já tem uma usa a posição seguinte", async () => {
    abrir();
    const usuario = userEvent.setup();
    const terca = await doDia("Terça");
    await usuario.click(
      within(terca).getByRole("button", { name: "Acrescentar saída em terça" }),
    );
    expect(within(terca).getByRole("heading", { name: "Saída 2" })).toBeInTheDocument();
    await usuario.type(
      within(terca).getByLabelText("Nome", { selector: "#saida-nova-2-1-nome" }),
      "Segunda saída",
    );
    await usuario.click(within(terca).getByRole("button", { name: "Cadastrar" }));
    expect(gravacoes()[0]?.corpo).toMatchObject({ dia_da_semana: 2, posicao: 2 });
  });

  it("outra opção de uma saída fica na mesma saída, como a casa do domingo", async () => {
    abrir();
    const usuario = userEvent.setup();
    const domingo = await doDia("Domingo");
    await usuario.click(
      within(domingo).getByRole("button", {
        name: "Outra opção para a saída 2 de domingo",
      }),
    );
    expect(
      within(domingo).getByText(/Esta saída tem mais de uma opção/),
    ).toBeInTheDocument();
    await usuario.type(
      within(domingo).getByLabelText("Nome", { selector: "#saida-nova-7-1-nome" }),
      "Casa Sadi",
    );
    await usuario.click(
      within(domingo).getByLabelText("Só os que eu marcar", {
        selector: "[name='saida-nova-7-1-modo']",
      }),
    );
    await usuario.click(
      within(domingo).getAllByLabelText("Território 7")[1] as HTMLElement,
    );
    await usuario.click(within(domingo).getByRole("button", { name: "Cadastrar" }));
    expect(gravacoes()[0]?.corpo).toMatchObject({
      dia_da_semana: 7,
      posicao: 2,
      nome: "Casa Sadi",
      modo: "somente",
      territorios: [2],
      unica_do_dia: false,
    });
  });

  it("a opção que é a única saída do dia leva a marca ao servidor", async () => {
    abrir();
    const usuario = userEvent.setup();
    const domingo = await doDia("Domingo");
    await usuario.click(
      within(domingo).getByRole("button", {
        name: "Outra opção para a saída 2 de domingo",
      }),
    );
    await usuario.type(
      within(domingo).getByLabelText("Nome", { selector: "#saida-nova-7-1-nome" }),
      "Casa Sadi",
    );
    const marcas = within(domingo).getAllByLabelText(
      "Com esta opção, é a única saída do dia",
    );
    // A opção nova é a última do dia.
    await usuario.click(marcas[marcas.length - 1] as HTMLElement);
    await usuario.click(within(domingo).getByRole("button", { name: "Cadastrar" }));
    expect(gravacoes()[0]?.corpo).toMatchObject({
      nome: "Casa Sadi",
      unica_do_dia: true,
    });
  });

  it("uma saída nova pode ser cancelada sem gravar nada", async () => {
    abrir();
    const usuario = userEvent.setup();
    const segunda = await doDia("Segunda");
    await usuario.click(
      within(segunda).getByRole("button", { name: "Acrescentar saída em segunda" }),
    );
    await usuario.click(within(segunda).getByRole("button", { name: "Cancelar" }));
    expect(within(segunda).queryByRole("heading", { name: "Saída 1" })).toBeNull();
    expect(gravacoes()).toHaveLength(0);
  });

  it("sem nome, não cadastra", async () => {
    abrir();
    const usuario = userEvent.setup();
    const segunda = await doDia("Segunda");
    await usuario.click(
      within(segunda).getByRole("button", { name: "Acrescentar saída em segunda" }),
    );
    await usuario.click(within(segunda).getByRole("button", { name: "Cadastrar" }));
    expect(gravacoes()).toHaveLength(0);
  });

  it("editar uma saída manda a lista nova e se ela está em uso, no mesmo dia e posição", async () => {
    abrir();
    const usuario = userEvent.setup();
    const casa = (await screen.findByRole("heading", { name: "Casa Clarice" })).closest(
      "form",
    ) as HTMLElement;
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
    expect(await within(casa).findByText("✓ Salvo.")).toBeInTheDocument();
  });

  it("uma opção repetida mostra o motivo", async () => {
    respostaDaGravacao = () => json({ detail: "saida_repetida" }, 409);
    abrir();
    const usuario = userEvent.setup();
    const segunda = await doDia("Segunda");
    await usuario.click(
      within(segunda).getByRole("button", { name: "Acrescentar saída em segunda" }),
    );
    await usuario.type(within(segunda).getByLabelText("Nome"), "Repetida");
    await usuario.click(within(segunda).getByRole("button", { name: "Cadastrar" }));
    expect(
      await screen.findByText("Já existe uma opção com este nome nesta saída."),
    ).toBeInTheDocument();
  });

  it("quem só consulta vê as saídas e nenhum controle", async () => {
    abrir(false);
    await screen.findByRole("heading", { name: "Casa Clarice" });
    expect(
      screen.queryByRole("button", { name: /Salvar|Cadastrar|Acrescentar|Outra/ }),
    ).toBeNull();
  });
});
