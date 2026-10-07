import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Campo } from "./Campo";

type Pedido = { metodo: string; caminho: string; corpo?: Record<string, unknown> };
type Atribuicao = {
  id: number;
  territorio_id: number;
  dirigente_id: number | null;
  dia_da_semana: number;
  posicao: number;
  saida_id: number | null;
  inicio: string;
};
type Estado = {
  campanha: null;
  visita: {
    id: number;
    superintendente_id: number;
    superintendente_nome: string;
    inicio: string;
  } | null;
  superintendente: { id: number; nome: string } | null;
  atribuicoes: Atribuicao[];
  pausadas: Atribuicao[];
  fila: {
    territorio_id: number;
    ultima_vez: string | null;
    em_maos_no_dia: number | null;
  }[];
  sem_saida: { data: string; posicao: number }[];
};

let pedidos: Pedido[];
let campo: Estado;
let respostaDoFeito: () => Response;

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

const atribuicao = (
  id: number,
  territorio: number,
  dia: number,
  saida: number,
): Atribuicao => ({
  id,
  territorio_id: territorio,
  dirigente_id: null,
  dia_da_semana: dia,
  posicao: 1,
  saida_id: saida,
  inicio: "2026-10-01",
});

const saida = (id: number, dia: number, nome: string) => ({
  id,
  dia_da_semana: dia,
  posicao: 1,
  nome,
  modo: "todos_menos",
  ativa: true,
  territorios: [],
});

// Hoje é quarta (2026-10-07). A quarta tem dirigente fixo (10); o sábado, não.
// O superintendente é um irmão marcado no cadastro (o 99), que não é "dirigente do
// campo": não está na lista de dirigentes.
const SUPERINTENDENTE = { id: 99, nome: "Irmão Superintendente" };
const VISITA = {
  id: 1,
  superintendente_id: 99,
  superintendente_nome: "Irmão Superintendente",
  inicio: "2026-10-05",
};

function semNada(): Estado {
  return {
    campanha: null,
    visita: null,
    superintendente: SUPERINTENDENTE,
    atribuicoes: [],
    pausadas: [],
    fila: [
      { territorio_id: 1, ultima_vez: null, em_maos_no_dia: null },
      { territorio_id: 2, ultima_vez: null, em_maos_no_dia: null },
    ],
    sem_saida: [],
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  window.localStorage.clear();
  pedidos = [];
  campo = semNada();
  respostaDoFeito = () => json({ precisam_de_territorio: [] }, 201);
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
        ]);
      if (caminho === "/api/dirigentes")
        return json([
          { id: 10, nome: "Irmão Alfa", dirigente: true },
          { id: 11, nome: "Irmão Beta", dirigente: true },
          { id: 12, nome: "Irmão Gama", dirigente: true },
        ]);
      if (caminho === "/api/dias-do-campo")
        return json([
          { dia_da_semana: 3, ativo: true, dirigentes: [10] },
          { dia_da_semana: 6, ativo: true, dirigentes: [] },
        ]);
      if (caminho === "/api/saidas-do-campo")
        return json([saida(20, 3, "Quarta"), saida(21, 6, "Sábado")]);
      if (caminho === "/api/campo") return json(campo);
      if (caminho === "/api/campo/feitos") return respostaDoFeito();
      if (caminho === "/api/campo/atribuicoes") return json({ id: 1, avisos: [] }, 201);
      if (caminho === "/api/campo/visita") {
        campo = {
          ...campo,
          visita: { ...VISITA, inicio: corpo?.inicio as string },
          pausadas: corpo?.pausar ? campo.atribuicoes : [],
          atribuicoes: corpo?.pausar ? [] : campo.atribuicoes,
        };
        return json({}, 201);
      }
      if (caminho === "/api/campo/visita/encerrar") {
        campo = { ...campo, visita: null, atribuicoes: campo.pausadas, pausadas: [] };
        return new Response(null, { status: 204 });
      }
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function abrir(podeAlterar = true) {
  render(
    <MemoryRouter>
      <Campo podeAlterar={podeAlterar} />
    </MemoryRouter>,
  );
}

const pedidosDe = (caminho: string) => pedidos.filter((p) => p.caminho === caminho);
const chave = () => screen.findByRole("switch", { name: "Semana da visita" });

describe("a chave da semana da visita", () => {
  it("começa desligada, e quem só consulta não a vê", async () => {
    abrir();
    expect(await chave()).toHaveAttribute("aria-checked", "false");
  });

  it("quem só consulta não vê a chave", async () => {
    abrir(false);
    await screen.findByText("Semana do campo");
    expect(screen.queryByRole("switch", { name: "Semana da visita" })).toBeNull();
  });

  it("quem só consulta vê a faixa quando a visita está ligada", async () => {
    campo = { ...semNada(), visita: VISITA };
    abrir(false);
    expect(
      await screen.findByText(/Superintendente: Irmão Superintendente/),
    ).toBeVisible();
    expect(screen.queryByRole("switch", { name: "Semana da visita" })).toBeNull();
  });
});

describe("ligar a semana da visita", () => {
  async function ligarForm() {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await usuario.click(await chave());
    return usuario;
  }

  it("sem nada em mãos, liga com o superintendente e o dia de início", async () => {
    abrir();
    const usuario = await ligarForm();
    await usuario.click(
      screen.getByRole("button", { name: "Ligar a semana da visita" }),
    );
    expect(pedidosDe("/api/campo/visita")[0]?.corpo).toEqual({
      inicio: "2026-10-07",
      pausar: true,
    });
    expect(
      await screen.findByText(/Superintendente: Irmão Superintendente/),
    ).toBeVisible();
  });

  it("sem superintendente marcado no cadastro, avisa e não deixa ligar", async () => {
    campo = { ...semNada(), superintendente: null };
    abrir();
    await ligarForm();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Nenhum irmão está marcado como superintendente de circuito",
    );
    expect(screen.getByRole("link", { name: "Irmãos" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Ligar a semana da visita" }),
    ).toBeDisabled();
    expect(pedidosDe("/api/campo/visita")).toHaveLength(0);
  });

  it("o interruptor mostra para onde vai assim que se clica, e volta ao cancelar", async () => {
    abrir();
    const usuario = await ligarForm();
    const interruptor = await chave();
    // O estado de verdade segue desligado; o desenho já foi para ligado, tracejado.
    expect(interruptor).toHaveAttribute("aria-checked", "false");
    expect(interruptor).toHaveAttribute("data-ligada", "true");
    expect(interruptor).toHaveAttribute("data-pendente", "true");
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(interruptor).toHaveAttribute("data-ligada", "false");
    expect(interruptor).toHaveAttribute("data-pendente", "false");
  });

  it("com território em mãos, o padrão é pausar e retomar depois", async () => {
    campo = { ...semNada(), atribuicoes: [atribuicao(1, 1, 3, 20)] };
    abrir();
    const usuario = await ligarForm();
    expect(screen.getByLabelText("Pausar e retomar depois da visita")).toBeChecked();
    await usuario.click(
      screen.getByRole("button", { name: "Ligar a semana da visita" }),
    );
    expect(pedidosDe("/api/campo/visita")[0]?.corpo).toMatchObject({ pausar: true });
    // Pausado, o território sai das mãos e vai para a lista dos pausados.
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(0);
    expect(
      await screen.findByText(/Pausados para a visita: 3 \(quarta\)/),
    ).toBeVisible();
  });

  it("terminar todos registra cada feito (o fixo do dia, ou quem dirigiu) e só então liga", async () => {
    campo = {
      ...semNada(),
      atribuicoes: [atribuicao(1, 1, 3, 20), atribuicao(2, 2, 6, 21)],
    };
    abrir();
    const usuario = await ligarForm();
    await usuario.click(screen.getByLabelText("Terminar todos agora"));
    // O sábado não tem dirigente fixo: sem dizer quem dirigiu, nada acontece.
    await usuario.click(
      screen.getByRole("button", { name: "Ligar a semana da visita" }),
    );
    expect(
      await screen.findByText(/Escolha quem dirigiu o território 7/),
    ).toBeVisible();
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(0);
    expect(pedidosDe("/api/campo/visita")).toHaveLength(0);

    await usuario.selectOptions(
      screen.getByLabelText(/Quem dirigiu \(território 7, sábado\)/),
      "Irmão Beta",
    );
    await usuario.click(
      screen.getByRole("button", { name: "Ligar a semana da visita" }),
    );
    const feitos = pedidosDe("/api/campo/feitos");
    expect(feitos).toHaveLength(2);
    expect(feitos[0]?.corpo).toMatchObject({ territorio_id: 1, dirigente_id: 10 });
    expect(feitos[1]?.corpo).toMatchObject({ territorio_id: 2, dirigente_id: 11 });
    expect(pedidosDe("/api/campo/visita")[0]?.corpo).toMatchObject({ pausar: false });
    // Os feitos vêm antes de a visita ligar.
    const ordem = pedidos.map((p) => p.caminho);
    expect(ordem.lastIndexOf("/api/campo/feitos")).toBeLessThan(
      ordem.indexOf("/api/campo/visita"),
    );
  });

  it("se terminar um território falhar, a visita não liga", async () => {
    campo = { ...semNada(), atribuicoes: [atribuicao(1, 1, 3, 20)] };
    respostaDoFeito = () => json({ detail: "ja_feito" }, 409);
    abrir();
    const usuario = await ligarForm();
    await usuario.click(screen.getByLabelText("Terminar todos agora"));
    await usuario.click(
      screen.getByRole("button", { name: "Ligar a semana da visita" }),
    );
    expect(await screen.findByText(/já foi registrado nessa data/)).toBeVisible();
    expect(pedidosDe("/api/campo/visita")).toHaveLength(0);
  });
});

describe("durante a visita", () => {
  beforeEach(() => {
    campo = {
      ...semNada(),
      visita: VISITA,
      atribuicoes: [atribuicao(3, 1, 3, 20)],
      pausadas: [atribuicao(4, 2, 6, 21)],
    };
  });

  it("mostra a faixa, os pausados, e tira o Preencher", async () => {
    abrir();
    expect(
      await screen.findByText(/Semana da visita desde 05\/10\/2026/),
    ).toBeVisible();
    expect(screen.getByText(/Pausados para a visita: 7 \(sábado\)/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Preencher" })).toBeNull();
    expect(await chave()).toHaveAttribute("aria-checked", "true");
  });

  it("todos os dias perguntam quantos territórios, inclusive o de dirigente fixo", async () => {
    abrir();
    expect(
      await screen.findByLabelText(/Quantos territórios \(quarta\)/),
    ).toBeVisible();
    expect(screen.getByLabelText(/Quantos territórios \(sábado\)/)).toBeVisible();
  });

  it("o Terminou registra o superintendente, sem perguntar quem dirigiu", async () => {
    campo = { ...campo, atribuicoes: [atribuicao(3, 2, 6, 21)] };
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    expect(screen.queryByLabelText(/Quem dirigiu: /)).toBeNull();
    await usuario.click(await screen.findByRole("button", { name: /^Terminou/ }));
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      territorio_id: 2,
      dirigente_id: 99,
    });
    // Não há proposta da fila na visita.
    expect(pedidos.some((p) => p.caminho.startsWith("/api/campo/propostas"))).toBe(
      false,
    );
  });

  it("a data de cada território vem da semana da visita, e não de hoje", async () => {
    // A visita começa na segunda 12/10, depois de hoje (quarta 07/10): a quarta e o
    // sábado dela são 14/10 e 17/10, e a semana mostrada é a dela.
    campo = { ...semNada(), visita: { ...VISITA, inicio: "2026-10-12" } };
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    expect(await screen.findByText("Semana do dia 12/10/2026 (a da visita)")).toBeVisible();
    expect(screen.getByRole("button", { name: "Próxima semana" })).toBeDisabled();
    await usuario.selectOptions(
      await screen.findByLabelText("Território de quarta"),
      "Território 3",
    );
    await usuario.selectOptions(
      screen.getByLabelText("Território de sábado"),
      "Território 7",
    );
    expect(screen.queryByLabelText(/Pegou em/)).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    await vi.waitFor(() =>
      expect(
        pedidosDe("/api/campo/atribuicoes")
          .map((p) => (p.corpo as { data: string }).data)
          .sort(),
      ).toEqual(["2026-10-14", "2026-10-17"]),
    );
  });

  it("a mensagem de segunda marca o superintendente em todas as linhas", async () => {
    abrir();
    await screen.findByLabelText("Mensagem");
    const texto = (screen.getByLabelText("Mensagem") as HTMLTextAreaElement).value;
    expect(texto).toContain("- Quarta (@Irmão Superintendente) - 3");
    expect(texto).toContain("- Sábado (@Irmão Superintendente)");
  });
});

describe("desligar a semana da visita", () => {
  beforeEach(() => {
    campo = {
      ...semNada(),
      visita: VISITA,
      atribuicoes: [atribuicao(3, 1, 3, 20), atribuicao(5, 2, 6, 21)],
      pausadas: [atribuicao(4, 1, 6, 21)],
    };
  });

  async function abrirDesligar() {
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await usuario.click(await chave());
    return usuario;
  }

  it("pergunta, para cada um que ficou em mãos, se foi feito ou volta para a fila", async () => {
    const usuario = await abrirDesligar();
    expect(
      screen.getByLabelText(/Foi feito em \(território 3, quarta\)/),
    ).toBeVisible();
    await usuario.click(
      screen.getByLabelText("Volta para a fila (território 7, sábado)"),
    );
    await usuario.click(
      screen.getByRole("button", { name: "Desligar a semana da visita" }),
    );
    // Só o que foi feito vira feito, com o superintendente.
    const feitos = pedidosDe("/api/campo/feitos");
    expect(feitos).toHaveLength(1);
    expect(feitos[0]?.corpo).toMatchObject({ territorio_id: 1, dirigente_id: 99 });
    expect(pedidosDe("/api/campo/visita/encerrar")[0]?.corpo).toEqual({
      data: "2026-10-07",
    });
    // O pausado voltou.
    expect(await screen.findAllByText("Em mãos")).toHaveLength(1);
  });

  it("sem nada em mãos, é só desligar", async () => {
    campo = { ...campo, atribuicoes: [] };
    const usuario = await abrirDesligar();
    expect(screen.getByText("Nada em mãos: é só desligar.")).toBeVisible();
    await usuario.click(
      screen.getByRole("button", { name: "Desligar a semana da visita" }),
    );
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(0);
    expect(pedidosDe("/api/campo/visita/encerrar")).toHaveLength(1);
  });

  it("cancelar não desliga", async () => {
    const usuario = await abrirDesligar();
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(pedidosDe("/api/campo/visita/encerrar")).toHaveLength(0);
    expect(
      within(document.body).queryByRole("button", {
        name: "Desligar a semana da visita",
      }),
    ).toBeNull();
  });
});
