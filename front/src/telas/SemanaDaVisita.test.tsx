import { render, screen } from "@testing-library/react";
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
  semanas_fechadas?: string[];
};

let pedidos: Pedido[];
let campo: Estado;
let respostaDoFeito: () => Response;
// As segundas das semanas marcadas como visita em Eventos.
let semanasDeVisita: string[];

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
  // O que está em mãos durante a visita começou nela (a segunda 05/10 em diante).
  inicio: "2026-10-06",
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
  semanasDeVisita = [];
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
      if (caminho.startsWith("/api/campo/escala"))
        return json({
          escala: [],
          sem_saida: [],
          territorios: [],
          semanas_de_visita: semanasDeVisita,
        });
      if (caminho.endsWith("/liberar")) {
        const id = Number(caminho.split("/").slice(-2)[0]);
        campo = { ...campo, atribuicoes: campo.atribuicoes.filter((a) => a.id !== id) };
        return new Response(null, { status: 204 });
      }
      if (caminho.startsWith("/api/campo/semanas-fechadas/"))
        return new Response(null, { status: 204 });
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

describe("a faixa da semana da visita", () => {
  it("sem visita e sem evento, não há faixa nem chave", async () => {
    abrir();
    await screen.findByText("Semana do campo");
    expect(screen.queryByLabelText("Semana da visita")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Ligar a semana da visita/ }),
    ).toBeNull();
  });

  it("quem só consulta vê a faixa quando a visita está ligada", async () => {
    campo = { ...semNada(), visita: VISITA };
    abrir(false);
    expect(
      await screen.findByText(/Superintendente: Irmão Superintendente/),
    ).toBeVisible();
  });

  it("não há chave: a visita liga pelo evento e acaba em Fechar a semana", async () => {
    campo = { ...semNada(), visita: VISITA };
    abrir();
    await screen.findByText(/Superintendente: Irmão Superintendente/);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByText(/A visita acaba em Fechar a semana/)).toBeVisible();
  });

  it("depois do fim da semana da visita, lembra de fechar a semana", async () => {
    // Hoje é 07/10/2026 (quarta): a visita que começou na segunda 28/09 já acabou.
    campo = { ...semNada(), visita: { ...VISITA, inicio: "2026-09-28" } };
    abrir();
    expect(await screen.findByText(/A semana da visita acabou/)).toBeVisible();
    expect(screen.getByText(/Use Fechar a semana/)).toBeVisible();
  });

  it("durante a semana da visita, não lembra de fechar", async () => {
    campo = { ...semNada(), visita: { ...VISITA, inicio: "2026-10-05" } };
    abrir();
    await screen.findByText(/Superintendente: Irmão Superintendente/);
    expect(screen.queryByText(/A semana da visita acabou/)).toBeNull();
  });

  it("semana marcada em Eventos, sem superintendente no cadastro, avisa para marcar", async () => {
    semanasDeVisita = ["2026-10-05"];
    campo = { ...semNada(), superintendente: null };
    abrir();
    expect(
      await screen.findByText(/nenhum irmão está marcado como superintendente/),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Irmãos" })).toHaveAttribute(
      "href",
      "/irmaos",
    );
  });

  it("semana de visita futura diz que liga sozinha na quarta", async () => {
    // Hoje é sexta (02/10): a tela abre na semana do dia 28/09, e a visita marcada é a
    // seguinte, que a seta alcança mesmo sem fechar a de hoje.
    semanasDeVisita = ["2026-10-05"];
    vi.setSystemTime(new Date(2026, 9, 2, 12, 0, 0));
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const proxima = await screen.findByRole("button", { name: "Próxima semana" });
    await vi.waitFor(() => expect(proxima).toBeEnabled());
    await usuario.click(proxima);
    expect(
      await screen.findByText(/Ela liga sozinha na quarta, dia 07\/10\/2026/),
    ).toBeVisible();
  });

  it("na terça da semana da visita ela ainda vem, e não foi encerrada", async () => {
    // A visita só liga na quarta (ADR 0023): na segunda e na terça a tela não pode dizer
    // que ela já acabou.
    semanasDeVisita = ["2026-10-05"];
    vi.setSystemTime(new Date(2026, 9, 6, 12, 0, 0));
    abrir();
    expect(
      await screen.findByText(/Ela liga sozinha na quarta, dia 07\/10\/2026/),
    ).toBeVisible();
    expect(
      screen.queryByText("A visita desta semana já foi encerrada."),
    ).not.toBeInTheDocument();
  });

  it("semana marcada em Eventos e já encerrada diz que foi encerrada", async () => {
    semanasDeVisita = ["2026-10-05"];
    abrir();
    expect(
      await screen.findByText("A visita desta semana já foi encerrada."),
    ).toBeVisible();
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

  it("mostra a faixa, os pausados, e mantém o Preencher para terça", async () => {
    abrir();
    expect(
      await screen.findByText(/Semana da visita desde 05\/10\/2026/),
    ).toBeVisible();
    expect(screen.getByText(/Pausados para a visita: 7 \(sábado\)/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Preencher" })).toBeVisible();
  });

  it("todos os dias perguntam quantos territórios, inclusive o de dirigente fixo", async () => {
    abrir();
    expect(
      await screen.findByLabelText(/Quantos territórios \(quarta\)/),
    ).toBeVisible();
    expect(screen.getByLabelText(/Quantos territórios \(sábado\)/)).toBeVisible();
  });

  it("fechar a semana registra o superintendente, sem perguntar quem dirigiu", async () => {
    campo = { ...campo, atribuicoes: [atribuicao(3, 2, 6, 21)] };
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await usuario.click(await screen.findByRole("button", { name: "Fechar a semana" }));
    expect(screen.queryByLabelText(/Quem dirigiu/)).toBeNull();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    await usuario.click(screen.getByRole("button", { name: "Confirmar o fechamento" }));
    await vi.waitFor(() =>
      expect(pedidosDe("/api/campo/visita/encerrar")).toHaveLength(1),
    );
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      territorio_id: 2,
      dirigente_id: 99,
    });
  });

  it("a data de cada território vem da semana da visita, e não de hoje", async () => {
    // A visita começa na segunda 12/10, depois de hoje (quarta 07/10): a quarta e o
    // sábado dela são 14/10 e 17/10, e a semana mostrada é a dela.
    campo = { ...semNada(), visita: { ...VISITA, inicio: "2026-10-12" } };
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    expect(
      await screen.findByText("Semana do dia 12/10/2026 (a da visita)"),
    ).toBeVisible();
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

describe("fechar a semana da visita", () => {
  beforeEach(() => {
    campo = {
      ...semNada(),
      visita: VISITA,
      atribuicoes: [atribuicao(3, 1, 3, 20), atribuicao(5, 2, 6, 21)],
      pausadas: [atribuicao(4, 1, 6, 21)],
    };
  });

  async function abrirFechamento() {
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await usuario.click(await screen.findByRole("button", { name: "Fechar a semana" }));
    return usuario;
  }
  const confirmar = (usuario: ReturnType<typeof userEvent.setup>) =>
    usuario.click(screen.getByRole("button", { name: "Confirmar o fechamento" }));

  it("na visita não há Continua: o padrão é voltar para a fila, ou dar como feito", async () => {
    const usuario = await abrirFechamento();
    expect(screen.queryByLabelText(/^Continua/)).toBeNull();
    expect(screen.getAllByLabelText(/^Volta para a fila/)).toHaveLength(2);
    for (const r of screen.getAllByLabelText(/^Volta para a fila/)) {
      expect(r).toBeChecked();
    }
    // Terminou do território 3, quarta; o 7 volta para a fila.
    await usuario.click(screen.getByLabelText(/^Terminou \(território 3, quarta\)/));
    await confirmar(usuario);

    await vi.waitFor(() =>
      expect(pedidosDe("/api/campo/visita/encerrar")).toHaveLength(1),
    );
    // Só o que foi feito vira feito, com o superintendente.
    const feitos = pedidosDe("/api/campo/feitos");
    expect(feitos).toHaveLength(1);
    expect(feitos[0]?.corpo).toMatchObject({ territorio_id: 1, dirigente_id: 99 });
    // A visita acaba no fim da semana dela (o domingo), e a semana é marcada.
    expect(pedidosDe("/api/campo/visita/encerrar")[0]?.corpo).toEqual({
      data: "2026-10-11",
    });
    expect(
      pedidos.some((p) => p.caminho === "/api/campo/semanas-fechadas/2026-10-05"),
    ).toBe(true);
    // O pausado voltou, e a visita saiu.
    expect(await screen.findAllByText("Em mãos")).toHaveLength(1);
  });

  it("sem nada em mãos, é só fechar, e a visita é encerrada", async () => {
    campo = { ...campo, atribuicoes: [] };
    const usuario = await abrirFechamento();
    expect(screen.getByText(/Nada em mãos: é só fechar/)).toBeVisible();
    await confirmar(usuario);
    await vi.waitFor(() =>
      expect(pedidosDe("/api/campo/visita/encerrar")).toHaveLength(1),
    );
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(0);
  });

  it("cancelar não encerra a visita", async () => {
    const usuario = await abrirFechamento();
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(pedidosDe("/api/campo/visita/encerrar")).toHaveLength(0);
  });
});

describe("as semanas antes da visita, com ela ligada", () => {
  // Hoje é quarta (07/10): a visita ligou na semana do dia 05/10, e o território 7 do
  // sábado, pego em 29/09, ficou pausado para ela no fechamento da semana do dia 28/09.
  const pausado = { ...atribuicao(4, 2, 6, 21), inicio: "2026-09-29" };
  beforeEach(() => {
    campo = {
      ...semNada(),
      visita: VISITA,
      atribuicoes: [atribuicao(3, 1, 3, 20)],
      pausadas: [pausado],
      semanas_fechadas: ["2026-09-28"],
    };
  });

  async function voltarUmaSemana() {
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await screen.findByText("Semana do dia 05/10/2026 (a da visita)");
    await usuario.click(screen.getByRole("button", { name: "Semana anterior" }));
    await screen.findByText("Semana do dia 28/09/2026");
    return usuario;
  }

  it("a tela abre na semana da visita, e a seta volta para a anterior", async () => {
    await voltarUmaSemana();
    // Fora da semana dela, a visita não aparece, e a seta volta para ela.
    expect(screen.queryByText(/Semana da visita desde/)).toBeNull();
    expect(screen.queryByText(/\(a da visita\)/)).toBeNull();
    expect(screen.getByRole("button", { name: "Próxima semana" })).toBeEnabled();
  });

  it("a semana fechada antes da visita se corrige, sem o superintendente", async () => {
    const usuario = await voltarUmaSemana();
    expect(screen.getByText(/Esta semana já foi fechada/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Fechar a semana" })).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Corrigir o fechamento" }));
    await usuario.click(screen.getByLabelText(/^Terminou \(território 7, sábado\)/));
    // O sábado de uma semana comum não é do superintendente: o Mii não o sugere.
    const quem = screen.getByLabelText(/Quem dirigiu/) as HTMLSelectElement;
    expect(quem.value).not.toBe("99");
  });

  it("fechar uma semana antiga não encerra a visita", async () => {
    // A semana do dia 28/09 ficou aberta, com o território 7 em mãos.
    campo = { ...campo, semanas_fechadas: [], atribuicoes: [pausado], pausadas: [] };
    const usuario = await voltarUmaSemana();
    await usuario.click(screen.getByRole("button", { name: "Fechar a semana" }));
    // Numa semana comum há Continua, e a visita não é anunciada.
    expect(screen.getByLabelText(/^Continua/)).toBeChecked();
    expect(screen.queryByText(/A visita será encerrada/)).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Confirmar o fechamento" }));
    await vi.waitFor(() =>
      expect(
        pedidos.some((p) => p.caminho === "/api/campo/semanas-fechadas/2026-09-28"),
      ).toBe(true),
    );
    expect(pedidosDe("/api/campo/visita/encerrar")).toHaveLength(0);
  });
});
