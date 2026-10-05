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

const SEM_RODADA = { rodada_id: null, inicio: null, feitos: [], atribuicoes: [] };
const COM_ATRIBUICAO = {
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
