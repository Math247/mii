import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
// Os ids dos territórios que têm foto.
let comFoto: number[];
// A escala do Calendário: quem dirige e a casa de cada lugar, por data.
let semanasDeVisita: string[];
let escala: {
  data: string;
  posicao: number;
  dirigente_id: number | null;
  saida_id: number | null;
}[];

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
  comFoto = [];
  semanasDeVisita = [];
  escala = [];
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
        return json({ geral: false, territorios: comFoto });
      if (caminho === "/api/territorios/2/foto?baixar=1")
        return new Response(new Blob(["jpeg"], { type: "image/jpeg" }), {
          headers: {
            "Content-Type": "image/jpeg",
            "Content-Disposition": 'attachment; filename="territorio-21.jpg"',
          },
        });
      if (caminho === "/api/campo")
        return json({
          campanha: null,
          visita: null,
          superintendente: { id: 12, nome: "Irmão Gama" },
          atribuicoes,
          fila: [],
          sem_saida: semSaida,
          pausadas: [],
        });
      if (caminho.startsWith("/api/campo/escala"))
        return json({
          escala,
          sem_saida: semSaida,
          territorios: [],
          semanas_de_visita: semanasDeVisita,
        });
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
  // O compartilhar que um teste pôs no navegador não vaza para o seguinte.
  Reflect.deleteProperty(navigator, "canShare");
  Reflect.deleteProperty(navigator, "share");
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
  it("monta o texto com o território do dia e quem a escala diz que dirige", async () => {
    escala = [{ data: "2026-10-03", posicao: 1, dirigente_id: 12, saida_id: null }];
    abrir();
    await paraASemanaDe28();

    const m = await texto();
    expect(m).toContain("Os territórios da semana 28/09:");
    expect(m).toContain("- Terça (@Irmão Alfa e @Irmão Beta) - 24"); // sem escala: os dois fixos
    expect(m).toContain("- Sábado (@Irmão Gama) - 21"); // com @ em todos os dias
    expect(m).not.toContain("Segunda"); // dia sem campo não entra
  });

  it("não há mais seletor de quem dirige: isso se diz no Calendário", async () => {
    abrir();
    await texto();
    expect(screen.queryByLabelText(/Quem dirige/)).toBeNull();
  });

  it("na terça, a escala vale mais que os dois dirigentes fixos", async () => {
    escala = [{ data: "2026-09-29", posicao: 1, dirigente_id: 11, saida_id: null }];
    abrir();
    await paraASemanaDe28();
    const m = await texto();
    expect(m).toContain("- Terça (@Irmão Beta) - 24");
    expect(m).not.toContain("@Irmão Alfa");
  });

  it("sem escala nem fixo, a linha sai sem o @ e o aviso leva ao Calendário", async () => {
    abrir();
    await paraASemanaDe28();
    expect(await texto()).toContain("- Sábado - 21");
    expect(await screen.findByText(/Sem dirigente em sábado/)).toBeInTheDocument();
    const cartao = screen
      .getByRole("heading", { name: "Mensagem de segunda" })
      .closest("section") as HTMLElement;
    expect(within(cartao).getByRole("link", { name: "Calendário" })).toHaveAttribute(
      "href",
      "/territorio/calendario",
    );
  });

  it("copia a mensagem", async () => {
    abrir();
    const usuario = userEvent.setup();
    // Depois do `setup`, que instala a sua própria área de transferência.
    const escrever = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await texto();
    await usuario.click(screen.getByRole("button", { name: "Copiar mensagem" }));

    expect(escrever).toHaveBeenCalledOnce();
    expect(
      await screen.findByText("Mensagem copiada. É só colar no grupo."),
    ).toBeInTheDocument();
  });

  it("usa o que foi salvo, e não o rascunho da semana", async () => {
    abrir();
    const usuario = userEvent.setup();
    expect(await texto()).toContain("- Terça (@Irmão Alfa e @Irmão Beta) - 24");
    // O dono escolhe outro território na terça, sem salvar: a mensagem não muda.
    await usuario.selectOptions(
      await screen.findByLabelText("Território de terça"),
      "Território 21, em mãos no sábado",
    );
    expect(await texto()).toContain("- Terça (@Irmão Alfa e @Irmão Beta) - 24");
    expect(await texto()).not.toContain("- Terça (@Irmão Alfa e @Irmão Beta) - 21");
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
    expect(await texto()).toContain("- Terça (@Irmão Alfa e @Irmão Beta) - 21");
  });

  it("o domingo tem uma linha por saída: a casa e o dirigente vêm da escala", async () => {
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
    await paraASemanaDe28();
    // Sem dirigente na saída 2, a linha leva só o nome da casa.
    expect(await texto()).toContain("- Domingo (Casa Clarice) - 24");
    escala = [
      { data: "2026-10-04", posicao: 1, dirigente_id: 10, saida_id: null },
      { data: "2026-10-04", posicao: 2, dirigente_id: 11, saida_id: 33 },
    ];
    // A escala chega ao trocar de semana e voltar.
    fireEvent.click(screen.getByRole("button", { name: "Próxima semana" }));
    fireEvent.click(screen.getByRole("button", { name: "Semana anterior" }));
    await vi.waitFor(async () => {
      const m = await texto();
      expect(m).toContain("- Domingo (@Irmão Alfa) - 21");
      expect(m).toContain("- Domingo (Casa Clarice, @Irmão Beta) - 24");
    });
    const m = await texto();
    // Domingo 1 vem antes do domingo 2.
    expect(m.indexOf("@Irmão Alfa) - 21")).toBeLessThan(m.indexOf("Casa Clarice"));
  });

  it("a casa da escala vale mais que a do território em mãos", async () => {
    domingoLigado = true;
    atribuicoes = [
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
    escala = [{ data: "2026-10-04", posicao: 2, dirigente_id: null, saida_id: 34 }];
    abrir();
    await paraASemanaDe28();
    expect(await texto()).toContain("- Domingo (Casa Sadi) - 24");
  });

  it("a saída com mais de um território leva os números juntos, na mesma linha", async () => {
    escala = [{ data: "2026-10-03", posicao: 1, dirigente_id: 12, saida_id: null }];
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
    await paraASemanaDe28();
    expect(await texto()).toContain("- Sábado (@Irmão Gama) - 21 e 24");
  });

  it("na semana marcada como visita em Eventos, o superintendente dirige tudo, mesmo antes de ligar", async () => {
    semanasDeVisita = ["2026-09-28"];
    escala = [{ data: "2026-10-03", posicao: 1, dirigente_id: 11, saida_id: null }];
    abrir();
    await paraASemanaDe28();
    const m = await texto();
    expect(m).toContain("- Terça (@Irmão Gama) - 24");
    expect(m).toContain("- Sábado (@Irmão Gama) - 21");
    expect(m).not.toContain("@Irmão Alfa");
    expect(m).not.toContain("@Irmão Beta");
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

describe("as fotos da semana", () => {
  /** O bloco das fotos, dentro da Mensagem de segunda. */
  async function blocoDasFotos(): Promise<HTMLElement> {
    const titulo = await screen.findByRole("heading", { name: "Fotos da semana" });
    return titulo.closest("section") as HTMLElement;
  }

  it("mostra para baixar só a foto dos territórios da mensagem", async () => {
    comFoto = [2, 99]; // o 21 está na semana; o 99 tem foto, mas não está
    abrir();
    await paraASemanaDe28();

    const bloco = await blocoDasFotos();
    const links = within(bloco).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName("Baixar o território 21");
    expect(links[0]).toHaveAttribute("href", "/api/territorios/2/foto?baixar=1");
    expect(links[0]).toHaveAttribute("download");
  });

  it("sem foto de nenhum território da semana, o bloco não aparece", async () => {
    abrir();
    await paraASemanaDe28();
    await texto();
    expect(screen.queryByRole("heading", { name: "Fotos da semana" })).toBeNull();
  });

  it("a saída sem saída nesta semana não traz a foto do território", async () => {
    comFoto = [1, 2];
    semSaida = [{ data: "2026-10-03", posicao: 1 }];
    abrir();
    await paraASemanaDe28();

    const bloco = await blocoDasFotos();
    expect(within(bloco).getByRole("link")).toHaveAccessibleName(
      "Baixar o território 24",
    );
  });

  it("onde o navegador não compartilha arquivos, não há o botão", async () => {
    comFoto = [2];
    abrir();
    await paraASemanaDe28();
    const bloco = await blocoDasFotos();
    expect(within(bloco).queryByRole("button")).toBeNull();
  });

  it("compartilha a mensagem com as fotos, com o nome que o servidor deu", async () => {
    comFoto = [2];
    const compartilhar = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: compartilhar,
    });
    abrir();
    await paraASemanaDe28();

    const bloco = await blocoDasFotos();
    fireEvent.click(
      within(bloco).getByRole("button", { name: "Compartilhar mensagem e fotos" }),
    );

    await waitFor(() => expect(compartilhar).toHaveBeenCalledOnce());
    const pedido = compartilhar.mock.calls[0]?.[0] as
      | { files: File[]; text: string }
      | undefined;
    const files = pedido?.files ?? [];
    const text = pedido?.text ?? "";
    expect(files.map((f) => f.name)).toEqual(["territorio-21.jpg"]);
    expect(files[0]?.type).toBe("image/jpeg");
    expect(text).toContain("- Sábado - 21");
    // Terminado, o botão volta a valer.
    expect(
      await within(bloco).findByRole("button", {
        name: "Compartilhar mensagem e fotos",
      }),
    ).toBeEnabled();
  });
});
