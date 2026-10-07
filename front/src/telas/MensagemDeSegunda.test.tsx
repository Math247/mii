import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Campo } from "./Campo";

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

type Atribuicao = {
  id: number;
  territorio_id: number;
  dirigente_id: number | null;
  dia_da_semana: number;
  posicao: number;
  saida_id: number | null;
  inicio: string;
};
let atribuicoes: Atribuicao[];
let domingoLigado: boolean;
let semSaida: { data: string; posicao: number }[];

const saida = (
  id: number,
  dia: number,
  posicao: number,
  nome: string,
  territorios: number[] = [],
) => ({
  id,
  dia_da_semana: dia,
  posicao,
  nome,
  modo: "todos_menos",
  ativa: true,
  territorios,
});

beforeEach(() => {
  window.localStorage.clear();
  domingoLigado = false;
  semSaida = [];
  atribuicoes = [
    {
      id: 1,
      territorio_id: 1,
      dirigente_id: null,
      dia_da_semana: 2,
      posicao: 1,
      saida_id: 30,
      inicio: "2026-09-29",
    },
    {
      id: 2,
      territorio_id: 2,
      dirigente_id: 12,
      dia_da_semana: 6,
      posicao: 1,
      saida_id: 31,
      inicio: "2026-10-03",
    },
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      if (caminho === "/api/territorios")
        return json([
          { id: 1, numero: 24, cor: null, ativo: true },
          { id: 2, numero: 21, cor: null, ativo: true },
        ]);
      if (caminho === "/api/dirigentes")
        return json([
          { id: 10, nome: "Irmão Alfa", dirigente: true },
          { id: 11, nome: "Irmão Beta", dirigente: true },
          { id: 12, nome: "Irmão Gama", dirigente: true },
        ]);
      if (caminho === "/api/dias-do-campo")
        return json([
          { dia_da_semana: 1, ativo: false, dirigentes: [] },
          { dia_da_semana: 2, ativo: true, dirigentes: [10, 11] },
          { dia_da_semana: 6, ativo: true, dirigentes: [] },
          { dia_da_semana: 7, ativo: domingoLigado, dirigentes: [] },
        ]);
      if (caminho === "/api/saidas-do-campo")
        return json([
          saida(30, 2, 1, "Terça"),
          saida(31, 6, 1, "Sábado"),
          saida(32, 7, 1, "Domingo 1", [1]),
          saida(33, 7, 2, "Casa Clarice", [1]),
          saida(34, 7, 2, "Casa Sadi", [2]),
        ]);
      if (caminho === "/api/fotos-dos-territorios")
        return json({ geral: false, territorios: [] });
      if (caminho === "/api/campo")
        return json({ campanha: null, atribuicoes, fila: [], sem_saida: semSaida });
      if (caminho === "/api/campo/atribuicoes") {
        // Salvar a semana troca o território da saída no servidor.
        const corpo = JSON.parse(String(opcoes.body)) as {
          saida_id: number;
          territorio_id: number;
        };
        atribuicoes = atribuicoes.map((a) =>
          a.saida_id === corpo.saida_id
            ? { ...a, territorio_id: corpo.territorio_id }
            : a,
        );
        return json({ avisos: [] }, 201);
      }
      return json({});
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// Hoje é quarta (2026-10-07), então a tela abre na semana do dia 5.
function abrir() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  render(
    <MemoryRouter>
      <Campo podeAlterar />
    </MemoryRouter>,
  );
}

/** A semana do dia 28/09: uma seta para trás a partir da semana de hoje. */
async function paraASemanaDe28() {
  fireEvent.click(await screen.findByRole("button", { name: "Semana anterior" }));
}

async function texto(): Promise<string> {
  const area = (await screen.findByLabelText("Mensagem")) as HTMLTextAreaElement;
  return area.value;
}

describe("a mensagem de segunda", () => {
  it("monta o texto com o território do dia e marca só os dirigentes fixos", async () => {
    abrir();
    const usuario = userEvent.setup();
    await paraASemanaDe28();
    await screen.findByLabelText("Quem dirige no sábado");
    await usuario.selectOptions(
      screen.getByLabelText("Quem dirige no sábado"),
      "Irmão Gama",
    );

    const m = await texto();
    expect(m).toContain("Os territórios da semana 28/09:");
    expect(m).toContain("- Terça (@Irmão Alfa) - 24"); // território do dia
    expect(m).toContain("- Sábado (@Irmão Gama) - 21"); // com @ em todos os dias
    expect(m).not.toContain("Segunda"); // dia sem campo não entra
  });

  it("nos dois dirigentes da terça, alterna a partir da última mensagem copiada", async () => {
    window.localStorage.setItem("mii.mensagem.ultimo.2", "10");
    abrir();
    await screen.findByLabelText("Quem dirige na terça");
    // O último foi o Alfa, então esta semana é do Beta.
    expect(screen.getByLabelText("Quem dirige na terça")).toHaveValue("11");
    expect(await texto()).toContain("(@Irmão Beta)");
  });

  it("copia a mensagem e lembra quem dirigiu na terça", async () => {
    abrir();
    const usuario = userEvent.setup();
    // Depois do `setup`, que instala a sua própria área de transferência.
    const escrever = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await screen.findByLabelText("Quem dirige na terça");
    await usuario.click(screen.getByRole("button", { name: "Copiar mensagem" }));

    expect(escrever).toHaveBeenCalledOnce();
    expect(
      await screen.findByText("Mensagem copiada. É só colar no grupo."),
    ).toBeInTheDocument();
    expect(window.localStorage.getItem("mii.mensagem.ultimo.2")).toBe("10");
    // Copiar não faz o seletor girar para o outro dirigente: a alternância só
    // vale na próxima vez que a mensagem é aberta.
    expect(screen.getByLabelText("Quem dirige na terça")).toHaveValue("10");
  });

  it("usa o que foi salvo, e não o rascunho da semana", async () => {
    abrir();
    const usuario = userEvent.setup();
    expect(await texto()).toContain("- Terça (@Irmão Alfa) - 24");
    // O dono escolhe outro território na terça, sem salvar: a mensagem não muda.
    await usuario.selectOptions(
      await screen.findByLabelText("Território de terça"),
      "Território 21, em mãos no sábado",
    );
    expect(await texto()).toContain("- Terça (@Irmão Alfa) - 24");
    expect(await texto()).not.toContain("- Terça (@Irmão Alfa) - 21");
  });

  it("depois de Salvar semana, a mensagem passa a usar o território novo", async () => {
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Território de terça"),
      "Território 21, em mãos no sábado",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    await screen.findByText(/Semana salva: terça\./);
    expect(await texto()).toContain("- Terça (@Irmão Alfa) - 21");
  });

  it("o domingo tem uma linha por saída: a casa pelo nome, a outra pelo dirigente", async () => {
    domingoLigado = true;
    atribuicoes = [
      ...atribuicoes,
      {
        id: 3,
        territorio_id: 2,
        dirigente_id: null,
        dia_da_semana: 7,
        posicao: 1,
        saida_id: 32,
        inicio: "2026-10-04",
      },
      {
        id: 4,
        territorio_id: 1,
        dirigente_id: null,
        dia_da_semana: 7,
        posicao: 2,
        saida_id: 33,
        inicio: "2026-10-04",
      },
    ];
    abrir();
    const usuario = userEvent.setup();
    await paraASemanaDe28();
    // Cada saída do domingo tem o seu "Quem dirige".
    await usuario.selectOptions(
      await screen.findByLabelText("Quem dirige no domingo 1"),
      "Irmão Alfa",
    );
    // Sem dirigente na saída 2, a linha leva só o nome da casa.
    expect(await texto()).toContain("- Domingo (Casa Clarice) - 24");
    await usuario.selectOptions(
      screen.getByLabelText("Quem dirige no domingo 2"),
      "Irmão Beta",
    );
    const m = await texto();
    expect(m).toContain("- Domingo (@Irmão Alfa) - 21");
    expect(m).toContain("- Domingo (Casa Clarice, @Irmão Beta) - 24");
    // Domingo 1 vem antes do domingo 2.
    expect(m.indexOf("@Irmão Alfa) - 21")).toBeLessThan(m.indexOf("Casa Clarice"));
  });

  it("a saída com mais de um território leva os números juntos, na mesma linha", async () => {
    atribuicoes = [
      ...atribuicoes,
      {
        id: 5,
        territorio_id: 1,
        dirigente_id: 12,
        dia_da_semana: 6,
        posicao: 1,
        saida_id: 31,
        inicio: "2026-10-03",
      },
    ];
    abrir();
    const usuario = userEvent.setup();
    await paraASemanaDe28();
    await usuario.selectOptions(
      await screen.findByLabelText("Quem dirige no sábado"),
      "Irmão Gama",
    );
    expect(await texto()).toContain("- Sábado (@Irmão Gama) - 21 e 24");
  });

  it("a saída marcada como sem saída nesta semana não entra na mensagem", async () => {
    domingoLigado = true;
    semSaida = [{ data: "2026-10-04", posicao: 1 }];
    abrir();
    await paraASemanaDe28();
    const m = await texto();
    // O domingo 1 (a posição 1) não acontece; o domingo 2 (as casas), sim.
    expect(m).toContain("Terça");
    expect(m.split("Domingo").length - 1).toBe(1);
  });
});
