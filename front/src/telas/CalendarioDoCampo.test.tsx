import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarioDoCampo } from "./CalendarioDoCampo";
import { DiaDoCalendario } from "./DiaDoCalendario";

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

// Hoje é quarta (2026-10-07): o calendário abre em outubro. Sem `matchMedia` (o
// jsdom não tem), a tela é a do celular, e tocar no dia leva à tela do dia.
function abrirEm(caminho: string, podeAlterar = true) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route
          path="/territorio/calendario"
          element={<CalendarioDoCampo podeAlterar={podeAlterar} />}
        />
        <Route
          path="/territorio/calendario/:data"
          element={<DiaDoCalendario podeAlterar={podeAlterar} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

const abrir = (podeAlterar = true) => abrirEm("/territorio/calendario", podeAlterar);
const abrirDia = (data: string, podeAlterar = true) =>
  abrirEm(`/territorio/calendario/${data}`, podeAlterar);

/** A tela larga: `matchMedia` diz que sim, e o dia abre num popup. */
function telaLarga() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

/** O botão de um dia na grade, pelo começo do nome ("Terça, 06/10/2026"). */
const botaoDoDia = (inicio: string) =>
  screen.findByRole("button", {
    name: new RegExp(`^${inicio.replaceAll("/", "\\/")}`),
  });

const gravacoes = () =>
  pedidos.filter((p) => p.metodo === "PUT" || p.metodo === "DELETE");

describe("a grade do mês", () => {
  it("tem um botão por data com campo, e só elas; o pedido leva o mês inteiro", async () => {
    abrir();
    expect(await botaoDoDia("Terça, 06/10/2026")).toBeInTheDocument();
    expect(await botaoDoDia("Terça, 27/10/2026")).toBeInTheDocument();
    expect(await botaoDoDia("Domingo, 11/10/2026")).toBeInTheDocument();
    // Segunda não tem campo, nem a quarta: o número aparece, mas não é botão.
    expect(screen.queryByRole("button", { name: /^Segunda/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Quarta/ })).toBeNull();
    // Outubro de 2026: 4 terças e 4 domingos.
    expect(
      within(screen.getByRole("list", { name: "Dias com campo" })).getAllByRole(
        "button",
      ),
    ).toHaveLength(8);
    expect(
      pedidos.some(
        (p) => p.caminho === "/api/campo/escala?de=2026-10-01&ate=2026-10-31",
      ),
    ).toBe(true);
  });

  it("o nome do botão resume o dia: quem dirige, os territórios e o sem saída", async () => {
    escala = [{ data: "2026-10-06", posicao: 1, dirigente_id: 11, saida_id: null }];
    semSaida = [{ data: "2026-10-11", posicao: 2 }];
    abrir();
    expect(await botaoDoDia("Terça, 06/10/2026")).toHaveAccessibleName(
      "Terça, 06/10/2026; dirige Irmão Beta, território 24",
    );
    expect(await botaoDoDia("Terça, 13/10/2026")).toHaveAccessibleName(
      "Terça, 13/10/2026; fixos: Irmão Alfa e Irmão Beta",
    );
    expect(await botaoDoDia("Domingo, 11/10/2026")).toHaveAccessibleName(
      "Domingo, 11/10/2026; saída 1, sem dirigente; saída 2, sem saída",
    );
  });

  it("a semana fechada e a da visita aparecem no resumo", async () => {
    fechadas = ["2026-10-05"];
    semanasDeVisita = ["2026-10-12"];
    abrir();
    expect((await botaoDoDia("Terça, 06/10/2026")).getAttribute("aria-label")).toMatch(
      /semana fechada$/,
    );
    // A terça da visita segue normal; o domingo é do superintendente.
    expect(
      (await botaoDoDia("Terça, 13/10/2026")).getAttribute("aria-label"),
    ).not.toMatch(/visita/);
    expect(await botaoDoDia("Domingo, 18/10/2026")).toHaveAccessibleName(
      "Domingo, 18/10/2026; semana da visita; saída 1, dirige o superintendente; saída 2, dirige o superintendente",
    );
  });

  it("muda de mês pelas setas e relê o calendário", async () => {
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await botaoDoDia("Terça, 06/10/2026");
    await usuario.click(screen.getByRole("button", { name: "Próximo mês" }));
    expect(await botaoDoDia("Terça, 03/11/2026")).toBeInTheDocument();
    expect(
      pedidos.some(
        (p) => p.caminho === "/api/campo/escala?de=2026-11-01&ate=2026-11-30",
      ),
    ).toBe(true);
  });

  it("o mês vem do endereço, para o voltar da tela do dia cair nele", async () => {
    abrirEm("/territorio/calendario?mes=2026-11");
    expect(await botaoDoDia("Terça, 03/11/2026")).toBeInTheDocument();
    expect(screen.getByText("novembro de 2026")).toBeInTheDocument();
  });

  it("no celular, tocar no dia abre a tela dele, com o caminho de volta ao mês", async () => {
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await usuario.click(await botaoDoDia("Terça, 06/10/2026"));
    expect(
      await screen.findByRole("heading", { name: "Terça, 06/10/2026" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByLabelText("Quem dirige: terça 06/10/2026"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Voltar a outubro/ })).toHaveAttribute(
      "href",
      "/territorio/calendario?mes=2026-10",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("na tela larga, tocar no dia abre um popup que grava e fecha", async () => {
    telaLarga();
    abrir();
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await usuario.click(await botaoDoDia("Terça, 06/10/2026"));
    const popup = screen.getByRole("dialog", { name: "Terça, 06/10/2026" });
    await usuario.selectOptions(
      within(popup).getByLabelText("Quem dirige: terça 06/10/2026"),
      "Irmão Beta",
    );
    expect(gravacoes()).toContainEqual({
      metodo: "PUT",
      caminho: "/api/campo/escala/2026-10-06/1",
      corpo: { dirigente_id: 11, saida_id: null },
    });
    // A grade, atrás do popup, já mostra o que foi gravado.
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /^Terça, 06\/10\/2026; dirige Irmão Beta/ }),
      ).toBeInTheDocument(),
    );
    await usuario.click(within(popup).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("a tela do dia", () => {
  it("o domingo tem um bloco por saída, e só a saída com casas pergunta a casa", async () => {
    abrirDia("2026-10-11");
    expect(
      await screen.findByLabelText("Quem dirige: domingo 1 11/10/2026"),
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
    // Com duas saídas, cada bloco é "Saída 1", "Saída 2", sem repetir o dia.
    expect([...document.querySelectorAll("legend")].map((l) => l.textContent)).toEqual([
      "Saída 1",
      "Saída 2",
    ]);
    // Sem fixos no domingo, o seletor diz Ninguém.
    expect(
      within(screen.getByLabelText("Quem dirige: domingo 1 11/10/2026")).getAllByRole(
        "option",
      )[0],
    ).toHaveTextContent("Ninguém");
  });

  it("uma saída só no dia: sem legenda, e o seletor lembra os fixos", async () => {
    abrirDia("2026-10-06");
    const terca = await screen.findByLabelText("Quem dirige: terça 06/10/2026");
    expect(document.querySelector("legend")).toBeNull();
    expect(screen.getByText("Quem dirige", { selector: "label" })).toBeVisible();
    expect(within(terca).getAllByRole("option")[0]).toHaveTextContent(
      "Fixos: Irmão Alfa e Irmão Beta",
    );
    expect(screen.getByText("Território 24")).toBeInTheDocument();
  });

  it("escolher quem dirige grava na hora e mostra o que foi gravado", async () => {
    abrirDia("2026-10-06");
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
    // A tela do dia relê só a própria data.
    expect(
      pedidos.some(
        (p) => p.caminho === "/api/campo/escala?de=2026-10-06&ate=2026-10-06",
      ),
    ).toBe(true);
    await waitFor(() =>
      expect(screen.getByLabelText("Quem dirige: terça 06/10/2026")).toHaveValue("11"),
    );
  });

  it("escolher a casa mantém quem dirige", async () => {
    escala = [{ data: "2026-10-11", posicao: 2, dirigente_id: 10, saida_id: null }];
    abrirDia("2026-10-11");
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
    abrirDia("2026-10-06");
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
    abrirDia("2026-10-11");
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
    abrirDia("2026-10-11");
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
    abrirDia("2026-10-11");
    // 11/10 é o domingo da semana fechada.
    const quem = await screen.findByLabelText("Quem dirige: domingo 1 11/10/2026");
    await waitFor(() => expect(quem).toBeDisabled());
    expect(screen.getByLabelText("Casa: domingo 2 11/10/2026")).toBeDisabled();
    expect(screen.getByLabelText("Sem saída em domingo 2 11/10/2026")).toBeDisabled();
  });

  it("não repete territórios do mesmo lugar quando o dado vem duplicado", async () => {
    territorios = [8, 9, 8, 10].map((territorio_id, i) => ({
      atribuicao_id: i + 1,
      territorio_id,
      data: "2026-10-11",
      posicao: 2,
      saida_id: 33,
      em_maos: true,
    }));
    abrirDia("2026-10-11");
    expect(await screen.findByText("Territórios 8, 9, 10")).toBeInTheDocument();
  });

  it("quem só consulta vê o dia e nenhum controle ligado", async () => {
    escala = [{ data: "2026-10-11", posicao: 1, dirigente_id: 11, saida_id: null }];
    abrirDia("2026-10-11", false);
    const quem = await screen.findByLabelText("Quem dirige: domingo 1 11/10/2026");
    await waitFor(() => expect(quem).toHaveValue("11"));
    expect(quem).toBeDisabled();
    expect(screen.getByLabelText("Casa: domingo 2 11/10/2026")).toBeDisabled();
    expect(screen.getByLabelText("Sem saída em domingo 2 11/10/2026")).toBeDisabled();
  });

  it("na semana da visita ligada, terça segue normal e o domingo é do super", async () => {
    visita = { inicio: "2026-10-05" };
    abrirDia("2026-10-11");
    expect(
      await screen.findAllByText("Na semana da visita, dirige Irmão Gama."),
    ).toHaveLength(2);
    expect(screen.queryByLabelText("Quem dirige: domingo 1 11/10/2026")).toBeNull();
  });

  it("a terça da semana da visita segue com escala e fixos", async () => {
    semanasDeVisita = ["2026-10-12"];
    superintendente = { id: 12, nome: "Irmão Gama" };
    abrirDia("2026-10-13");
    expect(await screen.findByLabelText("Quem dirige: terça 13/10/2026")).toBeEnabled();
    expect(screen.queryByText(/Na semana da visita/)).toBeNull();
  });

  it("na semana da visita a casa do domingo ainda se escolhe, e quem dirige não", async () => {
    semanasDeVisita = ["2026-10-12"];
    superintendente = { id: 12, nome: "Irmão Gama" };
    abrirDia("2026-10-18");
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const casa = await screen.findByLabelText("Casa: domingo 2 18/10/2026");
    expect(screen.queryByLabelText("Quem dirige: domingo 2 18/10/2026")).toBeNull();
    expect(screen.getAllByText("Na semana da visita, dirige Irmão Gama.")).toHaveLength(
      2,
    );
    await waitFor(() => expect(casa).toBeEnabled());
    await usuario.selectOptions(casa, "Casa Sadi");
    expect(gravacoes()).toContainEqual({
      metodo: "PUT",
      caminho: "/api/campo/escala/2026-10-18/2",
      corpo: { dirigente_id: null, saida_id: 34 },
    });
  });

  it("sem superintendente marcado no cadastro, a semana da visita avisa", async () => {
    semanasDeVisita = ["2026-10-12"];
    abrirDia("2026-10-18");
    expect(
      (
        await screen.findAllByText(
          /dirige o superintendente: marque o irmão no cadastro/,
        )
      ).length,
    ).toBeGreaterThan(0);
  });

  it("um dia sem campo diz que não tem campo", async () => {
    abrirDia("2026-10-05");
    expect(await screen.findByText("Este dia não tem campo.")).toBeInTheDocument();
  });

  it("uma data que não existe não vai ao servidor", async () => {
    abrirDia("2026-02-30");
    expect(await screen.findByText("Esta data não existe.")).toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho.startsWith("/api/campo/escala"))).toBe(false);
    expect(screen.getByRole("link", { name: /Voltar ao calendário/ })).toHaveAttribute(
      "href",
      "/territorio/calendario",
    );
  });
});
