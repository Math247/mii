import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RelatorioDoCampo } from "./RelatorioDoCampo";

type Pedido = { metodo: string; caminho: string; corpo?: Record<string, unknown> };
type DoRelatorio = {
  territorio_id: number;
  feitos: {
    id: number;
    dirigente_id: number;
    pegou: string | null;
    entregou: string;
  }[];
  em_maos_desde: string | null;
  em_espera_desde?: string | null;
  ultima_vez: string | null;
  abertas?: Record<string, unknown>[];
};

let pedidos: Pedido[];
let relatorio: DoRelatorio[];
let falha: boolean;
let respostaDaAlteracao: () => Response;

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-07T12:00:00-03:00"));
  pedidos = [];
  falha = false;
  respostaDaAlteracao = () => new Response(null, { status: 204 });
  relatorio = [
    {
      territorio_id: 1,
      feitos: [
        { id: 501, dirigente_id: 10, pegou: "2026-10-01", entregou: "2026-10-07" },
        { id: 502, dirigente_id: 11, pegou: null, entregou: "2026-10-03" },
      ],
      em_maos_desde: null,
      ultima_vez: "2026-10-07",
    },
    {
      territorio_id: 2,
      feitos: [],
      em_maos_desde: "2026-10-06",
      ultima_vez: null,
      abertas: [
        {
          id: 800,
          territorio_id: 2,
          dirigente_id: null,
          dia_da_semana: 3,
          posicao: 1,
          saida_id: 5,
          inicio: "2026-10-06",
          pausada: false,
        },
      ],
    },
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      const metodo = opcoes.method ?? "GET";
      const corpo =
        typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
      pedidos.push({ metodo, caminho, corpo });
      if (
        caminho.startsWith("/api/campo/feitos/") ||
        caminho.startsWith("/api/campo/atribuicoes/")
      )
        return respostaDaAlteracao();
      if (caminho.startsWith("/api/campo/relatorio"))
        return falha ? json({ detail: "erro" }, 500) : json({ territorios: relatorio });
      if (caminho === "/api/territorios")
        return json([
          { id: 1, numero: 3, cor: "#ff0000", ativo: true },
          { id: 2, numero: 7, cor: null, ativo: true },
        ]);
      if (caminho === "/api/dirigentes")
        return json([
          { id: 10, nome: "Irmão Alfa", dirigente: true },
          { id: 11, nome: "Irmão Beta", dirigente: true },
        ]);
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function abrir(podeAlterar = true) {
  return render(
    <MemoryRouter>
      <RelatorioDoCampo podeAlterar={podeAlterar} />
    </MemoryRouter>,
  );
}

const pedidoDoRelatorio = () =>
  pedidos.filter((p) => p.caminho.startsWith("/api/campo/relatorio")).at(-1)?.caminho;

describe("o relatório do território", () => {
  it("abre no mês corrente, pedindo do dia 1 ao último dia", async () => {
    abrir();
    await screen.findByText("Feito 2 vezes");
    expect(pedidoDoRelatorio()).toBe(
      "/api/campo/relatorio?inicio=2026-10-01&fim=2026-10-31",
    );
    expect(screen.getByRole("heading", { name: /outubro de 2026/i })).toBeVisible();
  });

  it("mostra, por território, quem fez, quando pegou e quando entregou", async () => {
    abrir();
    const cartoes = await screen.findAllByRole("listitem", { name: "" });
    const feito = cartoes.find((c) => within(c).queryByText("Feito 2 vezes"));
    expect(feito).toBeDefined();
    const dele = within(feito as HTMLElement);
    expect(dele.getByText("3")).toBeVisible();
    expect(dele.getByText("Irmão Alfa")).toBeVisible();
    expect(
      dele.getByText(/Pegou em 01\/10\/2026, entregou em 07\/10\/2026/),
    ).toBeVisible();
    expect(dele.getByText("Irmão Beta")).toBeVisible();
    expect(
      dele.getByText(/Pegou: não registrado, entregou em 03\/10\/2026/),
    ).toBeVisible();
  });

  it("diz quando o território não foi feito e quando está em mãos", async () => {
    abrir();
    await screen.findByText("Feito 2 vezes");
    expect(screen.getByText("Não foi feito")).toBeVisible();
    expect(screen.getByText("Em mãos desde 06/10/2026")).toBeVisible();
    // Em mãos não é "em espera": a mensagem da visita só existe enquanto pausado.
    expect(screen.queryByText(/Em espera para a visita/)).toBeNull();
  });

  it("diz que o território pausado espera pela visita, sem dizer que está em mãos", async () => {
    relatorio = [
      {
        territorio_id: 2,
        feitos: [],
        em_maos_desde: null,
        em_espera_desde: "2026-10-08",
        ultima_vez: null,
        abertas: [
          {
            id: 801,
            territorio_id: 2,
            dirigente_id: null,
            dia_da_semana: 3,
            posicao: 1,
            saida_id: 5,
            inicio: "2026-10-08",
            pausada: true,
          },
        ],
      },
    ];
    abrir();
    expect(
      await screen.findByText("Em espera para a visita desde 08/10/2026"),
    ).toBeVisible();
    expect(screen.queryByText(/Em mãos desde/)).toBeNull();
    expect(screen.getByText("Não foi feito")).toBeVisible();
  });

  it("os 6 meses terminam no mês escolhido", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await screen.findByText("Feito 2 vezes");
    await usuario.click(screen.getByRole("button", { name: "6 meses" }));
    await screen.findByText("Feito 2 vezes");
    expect(pedidoDoRelatorio()).toBe(
      "/api/campo/relatorio?inicio=2026-05-01&fim=2026-10-31",
    );
  });

  it("as setas andam um mês, nas duas visões", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await screen.findByText("Feito 2 vezes");
    await usuario.click(screen.getByRole("button", { name: "Anterior" }));
    await screen.findByText("Feito 2 vezes");
    expect(pedidoDoRelatorio()).toBe(
      "/api/campo/relatorio?inicio=2026-09-01&fim=2026-09-30",
    );
    await usuario.click(screen.getByRole("button", { name: "6 meses" }));
    await usuario.click(screen.getByRole("button", { name: "Anterior" }));
    await screen.findByText("Feito 2 vezes");
    expect(pedidoDoRelatorio()).toBe(
      "/api/campo/relatorio?inicio=2026-03-01&fim=2026-08-31",
    );
  });

  it("não há futuro: Próximo e o atalho para o mês atual ficam desativados no mês corrente", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await screen.findByText("Feito 2 vezes");
    expect(screen.getByRole("button", { name: "Próximo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Voltar ao mês atual" })).toBeDisabled();
    await usuario.click(screen.getByRole("button", { name: "Anterior" }));
    expect(screen.getByRole("button", { name: "Próximo" })).toBeEnabled();
    await usuario.click(screen.getByRole("button", { name: "Voltar ao mês atual" }));
    await screen.findByText("Feito 2 vezes");
    expect(pedidoDoRelatorio()).toBe(
      "/api/campo/relatorio?inicio=2026-10-01&fim=2026-10-31",
    );
  });

  it("avisa quando não consegue carregar", async () => {
    falha = true;
    abrir();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar o relatório",
    );
  });

  it("quem só consulta lê o relatório, sem Editar nem Apagar", async () => {
    abrir(false);
    await screen.findByText("Feito 2 vezes");
    expect(screen.queryByRole("button", { name: /Editar/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Apagar/ })).toBeNull();
  });

  it("corrige quem fez e as duas datas, e lê o relatório de novo", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await usuario.click(
      await screen.findByRole("button", {
        name: /Editar território 3, entregue em 07\/10\/2026/,
      }),
    );
    await usuario.selectOptions(screen.getByLabelText(/Quem fez/), "11");
    fireEvent.change(screen.getByLabelText(/Dia em que pegou/), {
      target: { value: "2026-10-02" },
    });
    fireEvent.change(screen.getByLabelText(/Dia em que entregou/), {
      target: { value: "2026-10-08" },
    });
    await usuario.click(screen.getByRole("button", { name: /Salvar correção/ }));

    const pedido = pedidos.find((p) => p.metodo === "PUT");
    expect(pedido?.caminho).toBe("/api/campo/feitos/501");
    expect(pedido?.corpo).toEqual({
      data: "2026-10-08",
      dirigente_id: 11,
      pegou: "2026-10-02",
    });
    // Voltou a pedir o relatório.
    await screen.findByText("Feito 2 vezes");
    expect(
      pedidos.filter((p) => p.caminho.startsWith("/api/campo/relatorio")).length,
    ).toBeGreaterThan(1);
  });

  it("esvaziar o dia em que pegou manda vazio: não se sabe quando pegou", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await usuario.click(
      await screen.findByRole("button", {
        name: /Editar território 3, entregue em 07/,
      }),
    );
    fireEvent.change(screen.getByLabelText(/Dia em que pegou/), {
      target: { value: "" },
    });
    await usuario.click(screen.getByRole("button", { name: /Salvar correção/ }));
    expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toMatchObject({
      pegou: null,
    });
  });

  it("não deixa pegar depois de entregar, e nada é enviado", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await usuario.click(
      await screen.findByRole("button", {
        name: /Editar território 3, entregue em 07/,
      }),
    );
    fireEvent.change(screen.getByLabelText(/Dia em que pegou/), {
      target: { value: "2026-10-09" },
    });
    await usuario.click(screen.getByRole("button", { name: /Salvar correção/ }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "não pode vir depois do dia em que entregou",
    );
    expect(pedidos.some((p) => p.metodo === "PUT")).toBe(false);
  });

  it("apagar pede confirmação, e só então apaga", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await usuario.click(
      await screen.findByRole("button", {
        name: /^Apagar território 3, entregue em 07/,
      }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Apagar este registro?");
    expect(pedidos.some((p) => p.metodo === "DELETE")).toBe(false);
    await usuario.click(screen.getByRole("button", { name: /Apagar de vez/ }));
    expect(pedidos.find((p) => p.metodo === "DELETE")?.caminho).toBe(
      "/api/campo/feitos/501",
    );
  });

  it("cancelar a confirmação não apaga nada", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await usuario.click(
      await screen.findByRole("button", {
        name: /^Apagar território 3, entregue em 07/,
      }),
    );
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(pedidos.some((p) => p.metodo === "DELETE")).toBe(false);
  });

  it("explica quando a data da correção já tem outro registro", async () => {
    respostaDaAlteracao = () => json({ detail: "ja_feito" }, 409);
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await usuario.click(
      await screen.findByRole("button", {
        name: /Editar território 3, entregue em 07/,
      }),
    );
    await usuario.click(screen.getByRole("button", { name: /Salvar correção/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "já foi registrado nesse dia",
    );
  });
});

describe("o relatório corrige o que está em mãos ou pausado", () => {
  const pausado = {
    territorio_id: 2,
    feitos: [],
    em_maos_desde: null,
    em_espera_desde: "2026-10-01",
    ultima_vez: null,
    abertas: [
      {
        id: 900,
        territorio_id: 2,
        dirigente_id: null,
        dia_da_semana: 3,
        posicao: 1,
        saida_id: 5,
        inicio: "2026-10-01",
        quadras: 3,
        quadras_feitas: [0],
        quadras_em_parte: [],
        pausada: true,
      },
    ],
  };

  beforeEach(() => {
    relatorio = [pausado];
  });

  async function corrigir(usuario: ReturnType<typeof userEvent.setup>) {
    await usuario.click(
      await screen.findByRole("button", {
        name: /^Corrigir território 7, pego em 01\/10\/2026/,
      }),
    );
  }

  it("fechado, é uma linha só: a etiqueta e o Corrigir, sem as quadras nem as ações", async () => {
    abrir();
    expect(
      await screen.findByText("Em espera para a visita desde 01/10/2026"),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /^Corrigir território 7/ }),
    ).toBeVisible();
    expect(screen.queryByText(/Quadras B e C pendentes/)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Terminou/ })).toBeNull();
  });

  it("registra que terminou, com o dia e quem dirigiu, e lê o relatório de novo", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await corrigir(usuario);
    await usuario.click(
      await screen.findByRole("button", {
        name: /^Terminou território 7, pego em 01\/10\/2026/,
      }),
    );
    // Sem quem dirigiu, nada é enviado.
    await usuario.click(screen.getByRole("button", { name: /Registrar que terminou/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha quem dirigiu");
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);

    fireEvent.change(screen.getByLabelText(/Dia em que terminou/), {
      target: { value: "2026-10-04" },
    });
    await usuario.selectOptions(screen.getByLabelText(/Quem dirigiu/), "11");
    await usuario.click(screen.getByRole("button", { name: /Registrar que terminou/ }));

    const pedido = pedidos.find((p) => p.metodo === "POST");
    expect(pedido?.caminho).toBe("/api/campo/atribuicoes/900/terminar");
    expect(pedido?.corpo).toEqual({ data: "2026-10-04", dirigente_id: 11 });
    await screen.findByText("Não foi feito");
    expect(
      pedidos.filter((p) => p.caminho.startsWith("/api/campo/relatorio")).length,
    ).toBeGreaterThan(1);
  });

  it("não deixa terminar antes do dia em que pegou", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await corrigir(usuario);
    await usuario.click(
      await screen.findByRole("button", { name: /^Terminou território 7/ }),
    );
    fireEvent.change(screen.getByLabelText(/Dia em que terminou/), {
      target: { value: "2026-09-30" },
    });
    await usuario.selectOptions(screen.getByLabelText(/Quem dirigiu/), "10");
    await usuario.click(screen.getByRole("button", { name: /Registrar que terminou/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("não pode vir antes de 01/10");
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
  });

  it("voltar para a fila pede confirmação, e só então devolve", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await corrigir(usuario);
    await usuario.click(
      await screen.findByRole("button", { name: /^Voltar para a fila território 7/ }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("sem contar como feito");
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
    await usuario.click(
      screen.getByRole("button", { name: /Voltar para a fila de vez/ }),
    );
    const pedido = pedidos.find((p) => p.metodo === "POST");
    expect(pedido?.caminho).toBe("/api/campo/atribuicoes/900/devolver");
    expect(pedido?.corpo).toEqual({ data: "2026-10-07" });
  });

  it("Corrigir mostra as quadras do pausado e deixa corrigir até onde foi feito", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await corrigir(usuario);
    expect(screen.getByText(/Quadras B e C pendentes/)).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Editar até onde foi feito" }),
    ).toBeVisible();
  });

  it("quem só consulta vê a etiqueta, sem o Corrigir", async () => {
    abrir(false);
    expect(
      await screen.findByText("Em espera para a visita desde 01/10/2026"),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /Corrigir/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Terminou/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Voltar para a fila/ })).toBeNull();
  });

  it("noutro mês, nada do que está em mãos aparece", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    abrir();
    await screen.findByRole("button", { name: /^Corrigir território 7/ });
    await usuario.click(screen.getByRole("button", { name: "Anterior" }));
    await screen.findByText("Não foi feito");
    expect(screen.queryByRole("button", { name: /Corrigir/ })).toBeNull();
    expect(screen.queryByText(/Em espera para a visita/)).toBeNull();
  });
});
