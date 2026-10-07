import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RelatorioDoCampo } from "./RelatorioDoCampo";

type Pedido = { caminho: string };
type DoRelatorio = {
  territorio_id: number;
  feitos: { dirigente_id: number; pegou: string | null; entregou: string }[];
  em_maos_desde: string | null;
  ultima_vez: string | null;
};

let pedidos: Pedido[];
let relatorio: DoRelatorio[];
let falha: boolean;

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-07T12:00:00-03:00"));
  pedidos = [];
  falha = false;
  relatorio = [
    {
      territorio_id: 1,
      feitos: [
        { dirigente_id: 10, pegou: "2026-10-01", entregou: "2026-10-07" },
        { dirigente_id: 11, pegou: null, entregou: "2026-10-03" },
      ],
      em_maos_desde: null,
      ultima_vez: "2026-10-07",
    },
    { territorio_id: 2, feitos: [], em_maos_desde: "2026-10-06", ultima_vez: null },
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string) => {
      pedidos.push({ caminho });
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

function abrir() {
  return render(
    <MemoryRouter>
      <RelatorioDoCampo />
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
});
