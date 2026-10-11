import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarioDoCampo } from "./CalendarioDoCampo";

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

type Escala = {
  data: string;
  posicao: number;
  dirigente_id: number | null;
  saida_id: number | null;
};
type Pedido = { metodo: string; caminho: string; corpo?: Record<string, unknown> };

let escala: Escala[];
let fechadas: string[];
let semSaida: { data: string; posicao: number; pela_casa?: number }[];
let territorios: {
  atribuicao_id: number;
  territorio_id: number;
  data: string;
  posicao: number;
  saida_id: number | null;
  em_maos: boolean;
}[];
let territoriosCadastrados: {
  id: number;
  numero: number;
  cor: string | null;
  ativo: boolean;
}[];
let visita: { inicio: string } | null;
let semanasDeVisita: string[];
let superintendente: { id: number; nome: string } | null;
let pedidos: Pedido[];

const saida = (id: number, dia: number, posicao: number, nome: string) => ({
  id,
  dia_da_semana: dia,
  posicao,
  nome,
  modo: "todos_menos",
  ativa: true,
  territorios: [],
});

beforeEach(() => {
  escala = [];
  semSaida = [];
  territoriosCadastrados = [
    { id: 1, numero: 24, cor: null, ativo: true },
    { id: 2, numero: 21, cor: null, ativo: true },
    { id: 8, numero: 8, cor: null, ativo: true },
    { id: 9, numero: 9, cor: null, ativo: true },
    { id: 10, numero: 10, cor: null, ativo: true },
  ];
  territorios = [
    {
      atribuicao_id: 1,
      territorio_id: 1,
      data: "2026-10-06",
      posicao: 1,
      saida_id: 30,
      em_maos: true,
    },
  ];
  fechadas = [];
  visita = null;
  semanasDeVisita = [];
  superintendente = null;
  pedidos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      const metodo = opcoes.method ?? "GET";
      const corpo =
        typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
      pedidos.push({ metodo, caminho, corpo });
      if (caminho === "/api/territorios") return json(territoriosCadastrados);
      if (caminho === "/api/dirigentes")
        return json([
          { id: 10, nome: "Irmão Alfa", dirigente: true },
          { id: 11, nome: "Irmão Beta", dirigente: true },
        ]);
      if (caminho === "/api/dias-do-campo")
        return json([
          { dia_da_semana: 1, ativo: false, dirigentes: [] },
          { dia_da_semana: 2, ativo: true, dirigentes: [10, 11] },
          { dia_da_semana: 7, ativo: true, dirigentes: [] },
        ]);
      if (caminho === "/api/saidas-do-campo")
        return json([
          saida(30, 2, 1, "Terça"),
          saida(32, 7, 1, "Domingo 1"),
          saida(33, 7, 2, "Casa Clarice"),
          saida(34, 7, 2, "Casa Sadi"),
        ]);
      if (caminho === "/api/fotos-dos-territorios")
        return json({ geral: false, territorios: [] });
      if (caminho === "/api/campo")
        return json({
          campanha: null,
          visita: visita
            ? {
                id: 1,
                superintendente_id: 12,
                superintendente_nome: "Irmão Gama",
                ...visita,
              }
            : null,
          superintendente,
          atribuicoes: [],
          fila: [],
          sem_saida: semSaida,
          pausadas: [],
          semanas_fechadas: fechadas,
        });
      if (caminho.startsWith("/api/campo/escala?"))
        return json({
          escala,
          sem_saida: semSaida,
          semanas_de_visita: semanasDeVisita,
          territorios,
        });
      if (caminho.startsWith("/api/campo/escala/")) {
        const [data, posicao] = caminho.split("/").slice(-2) as [string, string];
        escala = escala.filter(
          (e) => !(e.data === data && e.posicao === Number(posicao)),
        );
        if (
          metodo === "PUT" &&
          (corpo?.dirigente_id != null || corpo?.saida_id != null)
        ) {
          escala.push({
            data,
            posicao: Number(posicao),
            dirigente_id: (corpo?.dirigente_id as number | null) ?? null,
            saida_id: (corpo?.saida_id as number | null) ?? null,
          });
        }
        return new Response(null, { status: 204 });
      }
      if (caminho.startsWith("/api/campo/sem-saida/")) {
        const [data, posicao] = caminho.split("/").slice(-2) as [string, string];
        semSaida = semSaida.filter(
          (m) => !(m.data === data && m.posicao === Number(posicao)),
        );
        if (metodo === "PUT") semSaida.push({ data, posicao: Number(posicao) });
        return new Response(null, { status: 204 });
      }
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// Hoje é quarta (2026-10-07): o calendário abre em outubro.
function abrir(podeAlterar = true) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  render(
    <MemoryRouter>
      <CalendarioDoCampo podeAlterar={podeAlterar} />
    </MemoryRouter>,
  );
}

const gravacoes = () =>
  pedidos.filter((p) => p.metodo === "PUT" || p.metodo === "DELETE");

describe("o calendário do campo", () => {
  it("mostra um cartão por data do mês, só dos dias com campo", async () => {
    abrir();
    expect(
      await screen.findByRole("heading", { name: "Terça, 06/10/2026" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Terça, 27/10/2026" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Domingo, 11/10/2026" }),
    ).toBeInTheDocument();
    // Segunda não tem campo; o título é o de cada semana.
    expect(screen.queryByRole("heading", { name: /^Segunda/ })).toBeNull();
    expect(screen.getByText("Semana do dia 05/10/2026")).toBeInTheDocument();
    // O pedido leva o mês inteiro.
    expect(
      pedidos.some(
        (p) => p.caminho === "/api/campo/escala?de=2026-10-01&ate=2026-10-31",
      ),
    ).toBe(true);
  });

  it("o domingo tem um bloco por saída, e só a saída com casas pergunta a casa", async () => {
    abrir();
    await screen.findByRole("heading", { name: "Domingo, 11/10/2026" });
    expect(
      screen.getByLabelText("Quem dirige: domingo 1 11/10/2026"),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Quem dirige: domingo 2 11/10/2026"),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Casa: domingo 1 11/10/2026")).toBeNull();
    const casa = screen.getByLabelText("Casa: domingo 2 11/10/2026");
    expect(
      within(casa)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Sem casa escolhida", "Casa Clarice", "Casa Sadi"]);
  });

  it("a data aparece uma vez, no topo do cartão: os controles não a repetem à vista", async () => {
    abrir();
    const terca = (
      await screen.findByRole("heading", { name: "Terça, 06/10/2026" })
    ).closest("li") as HTMLElement;
    // Uma saída só no dia: sem legenda. O contexto de cada controle fica para o leitor de tela.
    expect(terca.querySelector("legend")).toBeNull();
    expect(within(terca).getByText("Quem dirige", { selector: "label" })).toBeVisible();
    // Com duas saídas (o domingo), cada bloco é "Saída 1", "Saída 2", sem repetir o dia.
    const domingo = screen
      .getByRole("heading", { name: "Domingo, 11/10/2026" })
      .closest("li") as HTMLElement;
    expect([...domingo.querySelectorAll("legend")].map((l) => l.textContent)).toEqual([
      "Saída 1",
      "Saída 2",
    ]);
    // O nome acessível segue completo, para quem usa leitor de tela.
    expect(screen.getByLabelText("Quem dirige: terça 06/10/2026")).toBeInTheDocument();
  });

  it("sem escala, o seletor lembra os fixos do dia; sem fixos, diz Ninguém", async () => {
    abrir();
    const terca = await screen.findByLabelText("Quem dirige: terça 06/10/2026");
    expect(within(terca).getAllByRole("option")[0]).toHaveTextContent(
      "Fixos: Irmão Alfa e Irmão Beta",
    );
    const domingo = screen.getByLabelText("Quem dirige: domingo 1 11/10/2026");
    expect(within(domingo).getAllByRole("option")[0]).toHaveTextContent("Ninguém");
  });

  it("escolher quem dirige grava na hora e mostra o que foi gravado", async () => {
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await usuario.selectOptions(
      await screen.findByLabelText("Quem dirige: terça 06/10/2026"),
      "Irmão Beta",
    );
    expect(gravacoes()).toContainEqual({
      metodo: "PUT",
      caminho: "/api/campo/escala/2026-10-06/1",
      corpo: { dirigente_id: 11, saida_id: null },
    });
    await waitFor(() =>
      expect(screen.getByLabelText("Quem dirige: terça 06/10/2026")).toHaveValue("11"),
    );
  });

  it("escolher a casa mantém quem dirige", async () => {
    escala = [{ data: "2026-10-11", posicao: 2, dirigente_id: 10, saida_id: null }];
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await usuario.selectOptions(
      await screen.findByLabelText("Casa: domingo 2 11/10/2026"),
      "Casa Sadi",
    );
    expect(gravacoes()).toContainEqual({
      metodo: "PUT",
      caminho: "/api/campo/escala/2026-10-11/2",
      corpo: { dirigente_id: 10, saida_id: 34 },
    });
  });

  it("voltar ao padrão grava os dois vazios, que apagam a escala", async () => {
    escala = [{ data: "2026-10-06", posicao: 1, dirigente_id: 11, saida_id: null }];
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const terca = await screen.findByLabelText("Quem dirige: terça 06/10/2026");
    await waitFor(() => expect(terca).toHaveValue("11"));
    await usuario.selectOptions(terca, "");
    expect(gravacoes()).toContainEqual({
      metodo: "PUT",
      caminho: "/api/campo/escala/2026-10-06/1",
      corpo: { dirigente_id: null, saida_id: null },
    });
  });

  it("marcar sem saída usa a marca que já existe, por data e posição", async () => {
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await usuario.click(
      await screen.findByLabelText("Sem saída em domingo 2 11/10/2026"),
    );
    expect(gravacoes()).toContainEqual({
      metodo: "PUT",
      caminho: "/api/campo/sem-saida/2026-10-11/2",
      corpo: undefined,
    });
    await waitFor(() =>
      expect(screen.getByLabelText("Sem saída em domingo 2 11/10/2026")).toBeChecked(),
    );
    // Sem saída, quem dirige e a casa não se escolhem.
    expect(screen.getByLabelText("Quem dirige: domingo 2 11/10/2026")).toBeDisabled();
    await usuario.click(screen.getByLabelText("Sem saída em domingo 2 11/10/2026"));
    expect(gravacoes().at(-1)).toMatchObject({
      metodo: "DELETE",
      caminho: "/api/campo/sem-saida/2026-10-11/2",
    });
  });

  it("o domingo 1 vem sem saída, travado, quando a casa escolhida é a única do dia", async () => {
    escala = [{ data: "2026-10-11", posicao: 2, dirigente_id: null, saida_id: 34 }];
    semSaida = [{ data: "2026-10-11", posicao: 1, pela_casa: 34 }];
    abrir();
    const caixa = await screen.findByLabelText(/Sem saída em domingo 1 11\/10\/2026/);

    expect(caixa).toBeChecked();
    // Só se desfaz trocando a casa: a caixa não é o caminho.
    expect(caixa).toBeDisabled();
    expect(screen.getByText(/\(com a casa Casa Sadi\)/)).toBeInTheDocument();
    // A saída da própria casa continua acontecendo.
    expect(
      screen.getByLabelText("Sem saída em domingo 2 11/10/2026"),
    ).not.toBeChecked();
  });

  it("a semana fechada não deixa mudar quem dirige, a casa nem o sem saída", async () => {
    fechadas = ["2026-10-05"];
    abrir();
    // 06/10 é terça da semana fechada; 11/10 é o domingo dela.
    const quem = await screen.findByLabelText("Quem dirige: terça 06/10/2026");
    await waitFor(() => expect(quem).toBeDisabled());
    expect(screen.getByLabelText("Casa: domingo 2 11/10/2026")).toBeDisabled();
    expect(screen.getByLabelText("Sem saída em domingo 2 11/10/2026")).toBeDisabled();
  });

  it("mostra os territórios que a saída tem naquela data", async () => {
    abrir();
    const terca = (
      await screen.findByRole("heading", { name: "Terça, 06/10/2026" })
    ).closest("li") as HTMLElement;
    expect(within(terca).getByText("Território 24")).toBeInTheDocument();
  });

  it("não repete territórios do mesmo lugar quando o dado vem duplicado", async () => {
    territorios = [
      {
        atribuicao_id: 1,
        territorio_id: 8,
        data: "2026-10-11",
        posicao: 2,
        saida_id: 33,
        em_maos: true,
      },
      {
        atribuicao_id: 2,
        territorio_id: 9,
        data: "2026-10-11",
        posicao: 2,
        saida_id: 33,
        em_maos: true,
      },
      {
        atribuicao_id: 3,
        territorio_id: 8,
        data: "2026-10-11",
        posicao: 2,
        saida_id: 33,
        em_maos: true,
      },
      {
        atribuicao_id: 4,
        territorio_id: 10,
        data: "2026-10-11",
        posicao: 2,
        saida_id: 33,
        em_maos: true,
      },
    ];
    abrir();
    const domingo = (
      await screen.findByRole("heading", { name: "Domingo, 11/10/2026" })
    ).closest("li") as HTMLElement;
    expect(within(domingo).getByText("Territórios 8, 9, 10")).toBeInTheDocument();
  });

  it("quem só consulta vê o calendário e nenhum controle ligado", async () => {
    escala = [{ data: "2026-10-06", posicao: 1, dirigente_id: 11, saida_id: null }];
    abrir(false);
    const terca = await screen.findByLabelText("Quem dirige: terça 06/10/2026");
    await waitFor(() => expect(terca).toHaveValue("11"));
    expect(terca).toBeDisabled();
    expect(screen.getByLabelText("Casa: domingo 2 11/10/2026")).toBeDisabled();
    expect(screen.getByLabelText("Sem saída em domingo 2 11/10/2026")).toBeDisabled();
  });

  it("na semana da visita, terça segue normal e de quarta a domingo dirige o super", async () => {
    visita = { inicio: "2026-10-05" };
    abrir();
    await screen.findByText("Semana do dia 05/10/2026 (a da visita)");
    expect(screen.getByLabelText("Quem dirige: terça 06/10/2026")).toBeEnabled();
    expect(
      screen.getAllByText("Na semana da visita, dirige Irmão Gama.").length,
    ).toBeGreaterThan(0);
    // O domingo da outra semana segue como sempre.
    expect(screen.getByLabelText("Quem dirige: domingo 1 18/10/2026")).toBeEnabled();
  });

  it("a semana marcada como visita em Eventos já mostra o superintendente, sem ligar nada", async () => {
    semanasDeVisita = ["2026-10-12"];
    superintendente = { id: 12, nome: "Irmão Gama" };
    abrir();
    await screen.findByText("Semana do dia 12/10/2026 (a da visita)");
    // A terça 13 segue com escala/fixos; as duas saídas do domingo são da visita.
    expect(screen.getAllByText("Na semana da visita, dirige Irmão Gama.")).toHaveLength(
      2,
    );
    expect(screen.getByLabelText("Quem dirige: terça 13/10/2026")).toBeEnabled();
    // As outras semanas seguem como sempre.
    expect(screen.getByLabelText("Quem dirige: terça 06/10/2026")).toBeEnabled();
  });

  it("na semana da visita a casa do domingo ainda se escolhe, e quem dirige não", async () => {
    semanasDeVisita = ["2026-10-12"];
    superintendente = { id: 12, nome: "Irmão Gama" };
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await screen.findByText("Semana do dia 12/10/2026 (a da visita)");
    expect(screen.queryByLabelText("Quem dirige: domingo 2 18/10/2026")).toBeNull();
    const casa = screen.getByLabelText("Casa: domingo 2 18/10/2026");
    expect(casa).toBeEnabled();
    await usuario.selectOptions(casa, "Casa Sadi");
    expect(gravacoes()).toContainEqual({
      metodo: "PUT",
      caminho: "/api/campo/escala/2026-10-18/2",
      corpo: { dirigente_id: null, saida_id: 34 },
    });
  });

  it("sem superintendente marcado no cadastro, a semana da visita avisa", async () => {
    semanasDeVisita = ["2026-10-12"];
    abrir();
    await screen.findByText("Semana do dia 12/10/2026 (a da visita)");
    expect(
      screen.getAllByText(/dirige o superintendente: marque o irmão no cadastro/)
        .length,
    ).toBeGreaterThan(0);
  });

  it("muda de mês pelas setas e relê o calendário", async () => {
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await screen.findByRole("heading", { name: "Terça, 06/10/2026" });
    await usuario.click(screen.getByRole("button", { name: "Próximo mês" }));
    expect(
      await screen.findByRole("heading", { name: "Terça, 03/11/2026" }),
    ).toBeInTheDocument();
    expect(
      pedidos.some(
        (p) => p.caminho === "/api/campo/escala?de=2026-11-01&ate=2026-11-30",
      ),
    ).toBe(true);
  });
});
