import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Lancamentos } from "./Lancamentos";
import { Rodada } from "./Rodada";

type Pedido = { metodo: string; caminho: string; corpo?: Record<string, unknown> };
let pedidos: Pedido[];
let respostaDoFeito: () => Response;
// Os dias do campo que a API devolve. Por padrão, só a quarta, com um dirigente
// fixo; cada teste troca o que precisar.
let diasDoCampo: {
  dia_da_semana: number;
  ativo: boolean;
  dirigentes: number[];
  preferencias: number[];
}[] = [];
const QUARTA_FIXA = {
  dia_da_semana: 3,
  ativo: true,
  dirigentes: [10],
  preferencias: [],
};
let rodada: unknown;

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

const SEM_RODADA = {
  campanha: null,
  rodada_id: null,
  inicio: null,
  feitos: [],
  atribuicoes: [],
};
const COM_ATRIBUICAO = {
  campanha: null,
  rodada_id: 1,
  inicio: "2026-10-01",
  feitos: [],
  atribuicoes: [
    {
      id: 1,
      territorio_id: 1,
      dirigente_id: 10,
      dia_da_semana: 3,
      inicio: "2026-10-01",
    },
  ],
};

beforeEach(() => {
  pedidos = [];
  diasDoCampo = [QUARTA_FIXA];
  rodada = SEM_RODADA;
  respostaDoFeito = () =>
    json({ rodada_encerrada: false, precisam_de_territorio: [] }, 201);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      const metodo = opcoes.method ?? "GET";
      const corpo =
        typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
      pedidos.push({ metodo, caminho, corpo });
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
      if (caminho === "/api/dias-do-campo") return json(diasDoCampo);
      if (caminho === "/api/rodada") return json(rodada);
      if (caminho.startsWith("/api/rodada/proposta"))
        return json({ territorio_id: 2, motivo: "preferido" });
      if (caminho === "/api/rodada/feitos") return respostaDoFeito();
      if (caminho === "/api/rodada/atribuicoes") return json({ avisos: [] }, 201);
      if (caminho === "/api/campanha") return json({}, 201);
      if (caminho === "/api/campanha/encerrar")
        return new Response(null, { status: 204 });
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
      <Rodada podeAlterar />
    </MemoryRouter>,
  );
}

function abrirLancamentos() {
  render(
    <MemoryRouter>
      <Lancamentos podeAlterar />
    </MemoryRouter>,
  );
}

describe("a rodada", () => {
  it("sem rodada em andamento, explica como ela começa", async () => {
    abrir();
    expect(await screen.findByText(/Nenhuma rodada em andamento/)).toBeInTheDocument();
    expect(
      screen.getByText("Nenhum dirigente com território em mãos."),
    ).toBeInTheDocument();
  });

  it("Terminou registra o feito e propõe o próximo para quem ficou sem", async () => {
    rodada = COM_ATRIBUICAO;
    respostaDoFeito = () =>
      json(
        {
          rodada_encerrada: false,
          precisam_de_territorio: [{ dirigente_id: 10, dia_da_semana: 3 }],
        },
        201,
      );
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));

    const feito = pedidos.find((p) => p.caminho === "/api/rodada/feitos");
    expect(feito?.corpo).toMatchObject({ territorio_id: 1, dirigente_id: 10 });

    expect(await screen.findByText(/Proposta: território 7/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Dar este território" }));
    const atribuicao = pedidos.find((p) => p.caminho === "/api/rodada/atribuicoes");
    expect(atribuicao?.corpo).toMatchObject({ dia_da_semana: 3, territorio_id: 2 });
    // O território é do dia: o dirigente nem viaja no pedido.
    expect(atribuicao?.corpo).not.toHaveProperty("dirigente_id");
  });

  it("a visão geral conta feitos, em andamento e faltam, e mostra um quadrado por território", async () => {
    rodada = {
      campanha: null,
      rodada_id: 1,
      inicio: "2026-10-01",
      feitos: [{ territorio_id: 2, data: "2026-10-02", dirigente_id: 10 }],
      atribuicoes: [
        {
          id: 1,
          territorio_id: 1,
          dirigente_id: 10,
          dia_da_semana: 3,
          inicio: "2026-10-01",
        },
      ],
    };
    abrir();
    const contagens = await screen.findByRole("list", {
      name: "Quantos territórios em cada situação",
    });
    expect(contagens).toHaveTextContent(/1 feitos/);
    expect(contagens).toHaveTextContent(/1 em andamento/);
    expect(contagens).toHaveTextContent(/0 faltam/);
    const mosaico = screen.getByRole("list", { name: "Mapa da rodada" });
    expect(within(mosaico).getByText("Território 3: em andamento")).toBeInTheDocument();
    expect(within(mosaico).getByText("Território 7: feito")).toBeInTheDocument();
  });

  it("a legenda diz com palavras o que cada quadrado do mapa quer dizer", async () => {
    abrir();
    const legenda = await screen.findByRole("list", {
      name: "Legenda do mapa da rodada",
    });
    const itens = within(legenda).getAllByRole("listitem");
    expect(itens.map((i) => i.textContent)).toEqual([
      "Já foi feito nesta rodada",
      "Está com um dirigente agora",
      "Ainda falta",
    ]);
    expect(
      screen.getByText(
        /A faixa colorida embaixo de cada quadrado é a cor do território/,
      ),
    ).toBeInTheDocument();
  });

  it("agrupa o que falta e o que foi feito, com quem e quando", async () => {
    rodada = {
      campanha: null,
      rodada_id: 1,
      inicio: "2026-10-01",
      feitos: [{ territorio_id: 2, data: "2026-10-02", dirigente_id: 10 }],
      atribuicoes: [],
    };
    abrir();
    const feitos = await screen.findByRole("heading", { name: "Feitos" });
    expect(feitos).toBeInTheDocument();
    expect(
      await screen.findByText("Feito em 02/10/2026 por Irmão Alfa"),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Faltam" })).toBeInTheDocument();
    expect(screen.getByText("Ainda não foi feito nesta rodada")).toBeInTheDocument();
  });

  it("com campanha em andamento, avisa e leva à aba Campanha", async () => {
    rodada = {
      ...SEM_RODADA,
      rodada_id: 9,
      inicio: "2026-10-06",
      campanha: {
        nome: "Memorial",
        inicio: "2026-10-06",
        fim_previsto: "2026-11-06",
        pausada_desde: "2026-09-01",
        pausada_feitos: 12,
      },
    };
    abrir();
    expect(
      await screen.findByText(/Há uma campanha em andamento \(Memorial\)/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver a campanha" })).toHaveAttribute(
      "href",
      "/territorio/campanha",
    );
    // Quem inicia e encerra é a aba Campanha.
    expect(screen.queryByRole("button", { name: "Iniciar campanha" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Encerrar campanha" })).toBeNull();
  });

  it("o território é do dia: o formulário não pede dirigente em dia nenhum", async () => {
    diasDoCampo = [
      QUARTA_FIXA,
      { dia_da_semana: 6, ativo: true, dirigentes: [], preferencias: [] },
    ];
    abrirLancamentos();
    const usuario = userEvent.setup();
    await screen.findByRole("heading", { name: "Dar um território" });
    expect(screen.queryByLabelText("Dirigente")).toBeNull();
    for (const [dia, numero] of [
      ["Quarta", 3],
      ["Sábado", 6],
    ] as const) {
      await usuario.selectOptions(screen.getByLabelText("Dia"), dia);
      expect(screen.queryByLabelText("Dirigente")).toBeNull();
      await usuario.selectOptions(
        screen.getByLabelText("Território", { selector: "#dar-territorio" }),
        "Território 7",
      );
      await usuario.click(screen.getByRole("button", { name: "Dar território" }));
      const dados = pedidos
        .filter((p) => p.caminho === "/api/rodada/atribuicoes")
        .at(-1)?.corpo;
      expect(dados).toMatchObject({ dia_da_semana: numero, territorio_id: 2 });
      expect(dados).not.toHaveProperty("dirigente_id");
    }
  });

  it("só oferece os dias em que há campo", async () => {
    diasDoCampo = [
      QUARTA_FIXA,
      { dia_da_semana: 1, ativo: false, dirigentes: [], preferencias: [] },
    ];
    abrirLancamentos();
    await screen.findByRole("heading", { name: "Dar um território" });
    const dia = screen.getByLabelText("Dia");
    expect(within(dia).getByRole("option", { name: "Quarta" })).toBeInTheDocument();
    expect(within(dia).queryByRole("option", { name: "Segunda" })).toBeNull();
  });

  it("no sábado, quem terminou o território do dia é dito ao terminar", async () => {
    diasDoCampo = [{ dia_da_semana: 6, ativo: true, dirigentes: [], preferencias: [] }];
    rodada = {
      campanha: null,
      rodada_id: 1,
      inicio: "2026-10-01",
      feitos: [],
      atribuicoes: [
        {
          id: 1,
          territorio_id: 1,
          dirigente_id: null,
          dia_da_semana: 6,
          inicio: "2026-10-01",
        },
      ],
    };
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));
    // Sem dizer quem dirigiu, nada é registrado.
    expect(await screen.findByText("Escolha quem dirigiu.")).toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho === "/api/rodada/feitos")).toBe(false);

    await usuario.selectOptions(screen.getByLabelText(/Quem dirigiu/), "Irmão Beta");
    await usuario.click(screen.getByRole("button", { name: /Terminou/ }));
    const feito = pedidos.find((p) => p.caminho === "/api/rodada/feitos");
    expect(feito?.corpo).toMatchObject({ territorio_id: 1, dirigente_id: 11 });
  });

  it("na quarta, com dirigente fixo, não pergunta quem dirigiu", async () => {
    rodada = {
      campanha: null,
      rodada_id: 1,
      inicio: "2026-10-01",
      feitos: [],
      atribuicoes: [
        {
          id: 1,
          territorio_id: 1,
          dirigente_id: null,
          dia_da_semana: 3,
          inicio: "2026-10-01",
        },
      ],
    };
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));
    expect(screen.queryByLabelText(/Quem dirigiu/)).toBeNull();
    const feito = pedidos.find((p) => p.caminho === "/api/rodada/feitos");
    expect(feito?.corpo).toMatchObject({ territorio_id: 1, dirigente_id: 10 });
  });

  it("fez o de outro: pergunta a troca e repete o pedido com a escolha", async () => {
    let primeira = true;
    respostaDoFeito = () => {
      if (primeira) {
        primeira = false;
        return json(
          {
            detail: {
              codigo: "troca_pendente",
              com_dirigente: 11,
              com_dia: 4,
              deixou: 1,
            },
          },
          409,
        );
      }
      return json({ rodada_encerrada: false, precisam_de_territorio: [] }, 201);
    };
    abrirLancamentos();
    const usuario = userEvent.setup();
    await screen.findByRole("heading", { name: "Dar um território" });
    await usuario.selectOptions(
      screen.getByLabelText("Território", { selector: "#feito-territorio" }),
      "Território 7",
    );
    await usuario.selectOptions(screen.getByLabelText("Quem fez"), "Irmão Alfa");
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    const alerta = await screen.findByRole("alert");
    expect(within(alerta).getByText(/Vamos trocar\?/)).toBeInTheDocument();
    await usuario.click(
      within(alerta).getByRole("button", { name: "Irmão Beta fica com o 3" }),
    );

    const feitos = pedidos.filter((p) => p.caminho === "/api/rodada/feitos");
    expect(feitos).toHaveLength(2);
    expect(feitos[1]?.corpo).toMatchObject({ troca: "outro_fica_com_o_meu" });
  });
});
