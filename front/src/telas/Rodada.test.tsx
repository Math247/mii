import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Rodada } from "./Rodada";

type Pedido = { metodo: string; caminho: string; corpo?: Record<string, unknown> };
let pedidos: Pedido[];
let respostaDoFeito: () => Response;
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
      if (caminho === "/api/dias-do-campo")
        return json([
          { dia_da_semana: 3, ativo: true, dirigentes: [10], preferencias: [] },
        ]);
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
    expect(atribuicao?.corpo).toMatchObject({
      dirigente_id: 10,
      dia_da_semana: 3,
      territorio_id: 2,
    });
  });

  it("iniciar uma campanha pede confirmação e manda o fim pela duração", async () => {
    abrir();
    const usuario = userEvent.setup();
    await screen.findByText(/Nenhuma rodada/);
    await usuario.clear(screen.getByLabelText("Início"));
    await usuario.type(screen.getByLabelText("Início"), "2026-10-06");
    await usuario.selectOptions(screen.getByLabelText("Duração"), "Dois meses");
    await usuario.click(screen.getByRole("button", { name: "Iniciar campanha" }));
    // Ainda não chamou a API: falta a confirmação.
    expect(pedidos.some((p) => p.caminho === "/api/campanha")).toBe(false);
    await usuario.click(
      screen.getByRole("button", { name: "Sim, iniciar a campanha" }),
    );
    const criacao = pedidos.find((p) => p.caminho === "/api/campanha");
    expect(criacao?.corpo).toEqual({
      inicio: "2026-10-06",
      fim_previsto: "2026-12-06",
      nome: null,
    });
  });

  it("com campanha em andamento mostra o aviso e a rodada pausada, e permite encerrar", async () => {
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
      await screen.findByRole("heading", { name: "Campanha: Memorial" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/12 territórios feitos/)).toBeInTheDocument();
    // Com campanha em andamento, não se inicia outra.
    expect(screen.queryByRole("button", { name: "Iniciar campanha" })).toBeNull();
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole("button", { name: "Encerrar campanha" }));
    expect(pedidos.some((p) => p.caminho === "/api/campanha/encerrar")).toBe(true);
  });

  it("na terça, o território é do dia: não pede dirigente", async () => {
    abrir();
    const usuario = userEvent.setup();
    await screen.findByText(/Nenhuma rodada/);
    await usuario.selectOptions(screen.getByLabelText("Dia"), "Quarta");
    expect(screen.queryByLabelText("Dirigente")).toBeNull();
    expect(screen.getByText(/O território é do dia/)).toBeInTheDocument();
    await usuario.selectOptions(
      screen.getByLabelText("Território", { selector: "#dar-territorio" }),
      "Território 7",
    );
    await usuario.click(screen.getByRole("button", { name: "Dar território" }));
    const atribuicao = pedidos.find((p) => p.caminho === "/api/rodada/atribuicoes");
    expect(atribuicao?.corpo).toMatchObject({ dia_da_semana: 3, territorio_id: 2 });
    expect(atribuicao?.corpo?.dirigente_id ?? null).toBeNull();
  });

  it("fora de um dia com dirigente fixo, pede quem recebe", async () => {
    abrir();
    const usuario = userEvent.setup();
    await screen.findByText(/Nenhuma rodada/);
    await usuario.selectOptions(screen.getByLabelText("Dia"), "Sábado");
    expect(screen.getByLabelText("Dirigente")).toBeInTheDocument();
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
    abrir();
    const usuario = userEvent.setup();
    await screen.findByText(/Nenhuma rodada/);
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
