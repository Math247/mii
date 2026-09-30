import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import type { Parte, Pessoa } from "../api/cliente";

/**
 * Testes de Registrar semana e da página da irmã.
 *
 * A API falsa aqui guarda as semanas e **calcula o histórico a partir
 * delas**, do mesmo jeito que o servidor. É o que permite testar a
 * promessa central do sistema: registrar a semana e ver a página da irmã
 * mudar sozinha, sem que ninguém tenha marcado caixa nenhuma.
 *
 * Os nomes são inventados, pela regra de dados pessoais do projeto.
 */

const INICIANDO = 11;
const CULTIVANDO = 12;
const EXPLICANDO = 13;
const FAZENDO = 14;
const TIPOS = [
  { id: INICIANDO, nome: "Iniciando conversas" },
  { id: CULTIVANDO, nome: "Cultivando o interesse" },
  { id: EXPLICANDO, nome: "Explicando suas crenças" },
  { id: FAZENDO, nome: "Fazendo discípulos" },
];

let pessoas: Pessoa[];
let semanas: Map<string, Parte[]>;
let papel: string;
let falhasDaSemana: number;
let falharFila: boolean;
let falharPares: boolean;
// Enquanto for uma promessa pendente, a resposta dos pares espera por ela.
// É o que deixa o teste olhar a tela no instante entre o pedido e a
// resposta, que é onde mora a etiqueta errada.
let segurarPares: Promise<void> | null;
let pedidos: { metodo: string; caminho: string; corpo: unknown }[];
let usuario: UserEvent;

function json(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status });
}

function historico(pessoaId: number) {
  const todas = [...semanas.entries()].flatMap(([data, partes]) =>
    partes.map((p) => ({ data, ...p })),
  );
  const contagem = new Map<number, number>();
  for (const d of todas.filter((d) => d.principal_id === pessoaId)) {
    contagem.set(d.tipo_de_parte_id, (contagem.get(d.tipo_de_parte_id) ?? 0) + 1);
  }
  const dela = todas
    .filter((d) => d.principal_id === pessoaId || d.ajudante_id === pessoaId)
    .sort((a, b) => b.data.localeCompare(a.data));
  const ultima = dela[0];
  return {
    contagem: [...contagem].map(([tipo_de_parte_id, quantidade]) => ({
      tipo_de_parte_id,
      quantidade,
    })),
    ultima: ultima
      ? {
          data: ultima.data,
          papel: ultima.principal_id === pessoaId ? "principal" : "ajudante",
        }
      : null,
    ajudantes: [
      ...new Set(
        todas.filter((d) => d.principal_id === pessoaId).map((d) => d.ajudante_id),
      ),
    ],
  };
}

/** As designações de todas as semanas, menos a da data `sem`. */
function designacoes(sem: string | null) {
  return [...semanas.entries()]
    .filter(([data]) => data !== sem)
    .flatMap(([data, partes]) => partes.map((p) => ({ data, ...p })));
}

/**
 * A fila como o servidor a calcula: as ativas, de quem fez parte há mais
 * tempo para a mais recente, quem nunca fez primeiro e o empate pelo
 * nome.
 */
function fila(sem: string | null) {
  const ultima = new Map<number, { data: string; papel: string }>();
  for (const d of designacoes(sem).sort((a, b) => a.data.localeCompare(b.data))) {
    ultima.set(d.principal_id, { data: d.data, papel: "principal" });
    ultima.set(d.ajudante_id, { data: d.data, papel: "ajudante" });
  }
  return pessoas
    .filter((p) => p.ativa)
    .sort(
      (a, b) =>
        (ultima.get(a.id)?.data ?? "").localeCompare(ultima.get(b.id)?.data ?? "") ||
        a.nome.localeCompare(b.nome, "pt-BR"),
    )
    .map((p, i) => ({
      pessoa_id: p.id,
      posicao: i + 1,
      ultima: ultima.get(p.id) ?? null,
    }));
}

function pares(sem: string | null) {
  const vistos = new Set<string>();
  return designacoes(sem)
    .map((d) => ({ principal_id: d.principal_id, ajudante_id: d.ajudante_id }))
    .filter((p) => {
      const chave = `${p.principal_id}>${p.ajudante_id}`;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    });
}

beforeEach(() => {
  pessoas = [
    {
      id: 1,
      nome: "Irmã Alfa",
      so_ajudante: false,
      ativa: true,
      partes: [INICIANDO, CULTIVANDO],
    },
    { id: 2, nome: "Irmã Beta", so_ajudante: true, ativa: true, partes: [] },
    { id: 3, nome: "Irmã Gama", so_ajudante: false, ativa: true, partes: [INICIANDO] },
    {
      id: 4,
      nome: "Irmã Delta",
      so_ajudante: false,
      ativa: true,
      partes: [INICIANDO, FAZENDO],
    },
    {
      id: 5,
      nome: "Irmã Ômicron",
      so_ajudante: false,
      ativa: false,
      partes: [INICIANDO],
    },
  ];
  semanas = new Map();
  papel = "administrador";
  falhasDaSemana = 0;
  falharFila = false;
  falharPares = false;
  segurarPares = null;
  pedidos = [];
  usuario = userEvent.setup();
  vi.stubGlobal("scrollTo", vi.fn());

  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      const metodo = opcoes.method ?? "GET";
      const corpo =
        typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
      pedidos.push({ metodo, caminho, corpo });

      if (caminho === "/api/eu") return json({ nome: "Pessoa de Teste", papel });
      if (caminho === "/api/tipos-de-parte") return json(TIPOS);
      if (caminho === "/api/pessoas") return json(pessoas);

      const endereco = new URL(caminho, "https://mii.teste");
      const sem = endereco.searchParams.get("sem");
      if (endereco.pathname === "/api/fila") {
        return falharFila ? json({ detail: "erro" }, 500) : json(fila(sem));
      }
      if (endereco.pathname === "/api/pares") {
        if (sem && segurarPares) await segurarPares;
        return falharPares ? json({ detail: "erro" }, 500) : json(pares(sem));
      }

      const semana = caminho.match(/^\/api\/semanas\/([\d-]+)$/);
      if (semana) {
        const data = semana[1] as string;
        if (metodo === "GET" && falhasDaSemana > 0) {
          falhasDaSemana--;
          throw new TypeError("sem rede");
        }
        if (metodo === "PUT") {
          const partes = (corpo as { partes: Parte[] }).partes;
          if (partes.length) semanas.set(data, partes);
          else semanas.delete(data);
        }
        return json({ data, partes: semanas.get(data) ?? [] });
      }

      const hist = caminho.match(/^\/api\/pessoas\/(\d+)\/historico$/);
      if (hist) return json(historico(Number(hist[1])));

      const porId = caminho.match(/^\/api\/pessoas\/(\d+)$/);
      if (porId) {
        const pessoa = pessoas.find((p) => p.id === Number(porId[1]));
        return pessoa ? json(pessoa) : json({ detail: "pessoa_nao_encontrada" }, 404);
      }
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function abrirEm(endereco: string) {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[endereco]}>
        <App />
      </MemoryRouter>
    </StrictMode>,
  );
  await screen.findByRole("navigation", { name: "Seções" });
}

/** Escolhe, numa seleção, a opção cujo nome começa com `inicio`. */
async function escolher(select: HTMLElement, inicio: string) {
  const opcao = within(select).getByRole("option", {
    name: (nome) => nome === inicio || nome.startsWith(`${inicio} · `),
  });
  await usuario.selectOptions(select, opcao);
}

/** Preenche a parte `n` (1, 2...) escolhendo pelos rótulos visíveis. */
async function preencher(n: number, tipo: string, principal: string, ajudante: string) {
  const parte = screen.getByRole("region", { name: `Parte ${n}` });
  await usuario.selectOptions(within(parte).getByLabelText("Qual parte"), tipo);
  await escolher(within(parte).getByLabelText("Principal"), principal);
  await escolher(within(parte).getByLabelText("Ajudante"), ajudante);
}

/**
 * O aviso de sucesso, achado pelo que ele diz. Há duas regiões de status
 * na tela -- o aviso e a situação da data --, e procurar só pelo papel
 * acharia as duas.
 */
async function avisoDeSucesso(texto: RegExp): Promise<HTMLElement> {
  const trecho = await screen.findByText(texto);
  return trecho.closest("[role='status']") as HTMLElement;
}

/**
 * Abre Registrar semana e espera a fila chegar. Sem essa espera, o texto
 * das opções mudaria no meio do teste -- de "Irmã Alfa" para "Irmã Alfa ·
 * 1º na fila · nunca fez" -- e o teste passaria ou falharia por sorte.
 */
async function abrirSemana({ esperarFila = true } = {}) {
  await abrirEm("/semana");
  const data = await screen.findByLabelText("Data da reunião");
  if (esperarFila) await screen.findByText("1º");
  return data;
}

/** Os textos das linhas da fila, na ordem em que aparecem. */
function linhasDaFila(): string[] {
  const fila = screen
    .getByText("Ver a fila do rodízio")
    .closest("details") as HTMLElement;
  return within(fila)
    .getAllByRole("listitem")
    .map((li) => li.textContent ?? "");
}

describe("registrar semana", () => {
  it("grava a semana, anuncia e deixa o formulário pronto para a próxima", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");

    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));

    const aviso = await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/);
    expect(aviso).toHaveTextContent(
      "Semana de 23/09/2026 registrada, com 1 parte. As páginas das irmãs já foram atualizadas.",
    );
    await waitFor(() => expect(aviso).toHaveFocus());
    expect(screen.getByLabelText("Data da reunião")).toHaveValue("");
    expect(pedidos.find((p) => p.metodo === "PUT")).toMatchObject({
      caminho: "/api/semanas/2026-09-23",
      corpo: {
        partes: [{ tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 2 }],
      },
    });
  });

  it("sem data, recusa e leva o foco ao campo", async () => {
    await abrirSemana();

    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));

    expect(screen.getByText("Informe a data da reunião.")).toBeInTheDocument();
    expect(screen.getByLabelText("Data da reunião")).toHaveFocus();
    expect(pedidos.some((p) => p.metodo === "PUT")).toBe(false);
  });

  it("ninguém faz duas partes na mesma reunião: o erro vai na parte que colide", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");
    await usuario.click(screen.getByRole("button", { name: /Acrescentar parte/ }));
    // Na Parte 2, a Beta aparece com o aviso de que já está na Parte 1 --
    // o nome não some da lista, para a pessoa não achar que o cadastro
    // está errado.
    const parte2Antes = screen.getByRole("region", { name: "Parte 2" });
    expect(
      within(within(parte2Antes).getByLabelText("Ajudante")).getByRole("option", {
        name: "Irmã Beta · já na Parte 1 · 2º na fila · nunca fez",
      }),
    ).toBeInTheDocument();
    await preencher(2, "Cultivando o interesse", "Irmã Gama", "Irmã Beta");

    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));

    const parte2 = screen.getByRole("region", { name: "Parte 2" });
    expect(within(parte2).getByLabelText("Ajudante")).toHaveFocus();
    expect(
      within(parte2).getByText(
        "Irmã Beta já está na Parte 1. Ninguém faz duas partes na mesma reunião.",
      ),
    ).toBeInTheDocument();
    expect(pedidos.some((p) => p.metodo === "PUT")).toBe(false);
  });

  it("mostra quem está fora do cadastro num grupo à parte, e aceita a escolha", async () => {
    // O sistema sinaliza e nunca bloqueia: a Gama não faz "Fazendo
    // discípulos", e a Beta é só ajudante, mas as duas podem ser
    // escolhidas como principal.
    await abrirSemana();
    const parte = screen.getByRole("region", { name: "Parte 1" });
    await usuario.selectOptions(
      within(parte).getByLabelText("Qual parte"),
      "Fazendo discípulos",
    );

    const fora = within(parte).getByRole("group", { name: "Fora do cadastro" });
    expect(
      within(fora).getByRole("option", {
        name: "Irmã Gama · não faz esta parte · 4º na fila · nunca fez",
      }),
    ).toBeInTheDocument();
    expect(
      within(fora).getByRole("option", {
        name: "Irmã Beta · só ajudante · 2º na fila · nunca fez",
      }),
    ).toBeInTheDocument();
    const pelo = within(parte).getByRole("group", { name: "Pelo cadastro" });
    expect(
      within(pelo).getByRole("option", { name: "Irmã Delta · 3º na fila · nunca fez" }),
    ).toBeInTheDocument();
    // Desativadas ficam fora das duas listas.
    expect(
      within(parte).queryByRole("option", { name: /Ômicron/ }),
    ).not.toBeInTheDocument();
  });

  it("uma data já registrada reabre a semana, e salvar a corrige", async () => {
    semanas.set("2026-09-23", [
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 2 },
    ]);
    const data = await abrirSemana();

    await usuario.type(data, "2026-09-23");

    expect(
      await screen.findByText(/Esta semana já está registrada, com 1 parte/),
    ).toBeInTheDocument();
    const parte = screen.getByRole("region", { name: "Parte 1" });
    expect(within(parte).getByLabelText("Principal")).toHaveDisplayValue(
      /^Irmã Alfa( · |$)/,
    );

    await escolher(within(parte).getByLabelText("Ajudante"), "Irmã Gama");
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));

    expect(
      await avisoDeSucesso(/Semana de 23\/09\/2026 corrigida/),
    ).toBeInTheDocument();
    expect(semanas.get("2026-09-23")).toEqual([
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 3 },
    ]);
  });

  it("trocar de uma semana registrada para uma data vazia tira as partes da tela", async () => {
    // As partes carregadas pertencem à semana de onde vieram. Se ficassem,
    // "Salvar" as gravaria na outra data sem ninguém perceber.
    semanas.set("2026-09-23", [
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 2 },
    ]);
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText(/Esta semana já está registrada/);

    await usuario.clear(data);
    await usuario.type(data, "2026-09-30");

    const parte = screen.getByRole("region", { name: "Parte 1" });
    await waitFor(() =>
      expect(within(parte).getByLabelText("Principal")).toHaveDisplayValue(
        "Escolha a principal",
      ),
    );
    expect(
      screen.queryByText(/Esta semana já está registrada/),
    ).not.toBeInTheDocument();
  });

  it("o que foi preenchido do zero continua ao trocar para outra data vazia", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");

    await usuario.clear(data);
    await usuario.type(data, "2026-09-30");

    const parte = screen.getByRole("region", { name: "Parte 1" });
    expect(within(parte).getByLabelText("Principal")).toHaveDisplayValue(
      /^Irmã Alfa( · |$)/,
    );
  });

  it("se não der para conferir a data, avisa e não deixa salvar até conferir", async () => {
    // Sem saber se a data já tem registro, salvar poderia apagar uma
    // semana gravada sem ninguém perceber.
    falhasDaSemana = 1;
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");

    expect(
      await screen.findByText(
        "Não foi possível conferir se esta data já tem registro.",
      ),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Tentar de novo/);
    expect(pedidos.some((p) => p.metodo === "PUT")).toBe(false);

    await usuario.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() =>
      expect(screen.queryByText(/Não foi possível conferir/)).not.toBeInTheDocument(),
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    await waitFor(() => expect(pedidos.some((p) => p.metodo === "PUT")).toBe(true));
  });

  it("acrescentar, remover e acrescentar de novo leva o foco à parte nova todas as vezes", async () => {
    await abrirSemana();
    const acrescentar = screen.getByRole("button", { name: /Acrescentar parte/ });

    await usuario.click(acrescentar);
    const parte2 = screen.getByRole("region", { name: "Parte 2" });
    expect(within(parte2).getByLabelText("Qual parte")).toHaveFocus();

    // Remover a última leva o foco para "Acrescentar parte".
    await usuario.click(
      within(parte2).getByRole("button", { name: "Remover a Parte 2" }),
    );
    expect(acrescentar).toHaveFocus();

    await usuario.click(acrescentar);
    expect(
      within(screen.getByRole("region", { name: "Parte 2" })).getByLabelText(
        "Qual parte",
      ),
    ).toHaveFocus();
  });

  it("o foco vai ao primeiro campo com problema, também dentro das partes", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");

    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));

    const parte = screen.getByRole("region", { name: "Parte 1" });
    expect(within(parte).getByLabelText("Qual parte")).toHaveFocus();
    expect(within(parte).getByLabelText("Qual parte")).toHaveAccessibleDescription(
      "Escolha qual é a parte.",
    );
  });

  it("na ajudante, a principal da mesma parte vem marcada", async () => {
    await abrirSemana();
    const parte = screen.getByRole("region", { name: "Parte 1" });
    await escolher(within(parte).getByLabelText("Principal"), "Irmã Alfa");

    expect(
      within(within(parte).getByLabelText("Ajudante")).getByRole("option", {
        name: "Irmã Alfa · principal desta parte · 1º na fila · nunca fez",
      }),
    ).toBeInTheDocument();
  });

  it("apagar o registro pede confirmação, porque não se desfaz", async () => {
    semanas.set("2026-09-23", [
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 2 },
    ]);
    const confirmar = vi.fn(() => false);
    vi.stubGlobal("confirm", confirmar);
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    const apagar = await screen.findByRole("button", {
      name: "Apagar a semana de 23/09/2026",
    });

    await usuario.click(apagar);
    expect(confirmar).toHaveBeenCalled();
    expect(semanas.has("2026-09-23")).toBe(true);

    confirmar.mockReturnValue(true);
    await usuario.click(apagar);
    expect(
      await avisoDeSucesso(/Registro da semana de 23\/09\/2026 apagado\./),
    ).toBeInTheDocument();
    expect(semanas.has("2026-09-23")).toBe(false);
  });

  it("a parte acrescentada recebe o foco no primeiro campo", async () => {
    await abrirSemana();

    await usuario.click(screen.getByRole("button", { name: /Acrescentar parte/ }));

    const parte2 = screen.getByRole("region", { name: "Parte 2" });
    expect(within(parte2).getByLabelText("Qual parte")).toHaveFocus();
  });

  it("para quem só consulta, explica em vez de oferecer o formulário", async () => {
    papel = "consulta";
    await abrirEm("/semana");

    expect(
      await screen.findByText(/registrar semanas é para quem monta a escala/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Data da reunião")).not.toBeInTheDocument();
  });

  it("com menos de duas irmãs ativas, manda cadastrar primeiro", async () => {
    pessoas = pessoas.slice(0, 1);
    await abrirEm("/semana");

    expect(
      await screen.findByText("Para registrar uma semana, cadastre as irmãs primeiro."),
    ).toBeInTheDocument();
  });
});

describe("a fila do rodízio e o par repetido", () => {
  const JA_ACONTECEU = "Este par já aconteceu antes";

  function umaSemanaAntes() {
    // Alfa foi principal com Beta. Delta e Gama nunca fizeram parte.
    semanas.set("2026-09-16", [
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 2 },
    ]);
  }

  it("fica recolhida antes das partes, na ordem do rodízio, com a última parte", async () => {
    umaSemanaAntes();
    await abrirSemana();

    const detalhes = screen.getByText("Ver a fila do rodízio").closest("details");
    const parte1 = screen.getByRole("region", { name: "Parte 1" });
    // Antes das partes: é lida antes de escolher.
    expect(
      detalhes?.compareDocumentPosition(parte1) === Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(true);

    const linhas = linhasDaFila();
    expect(linhas).toHaveLength(4);
    expect(linhas[0]).toMatch(/^1º.*Irmã Delta.*nunca fez$/);
    expect(linhas[1]).toMatch(/^2º.*Irmã Gama.*nunca fez$/);
    expect(linhas[2]).toMatch(/^3º.*Irmã Alfa.*16\/09.*principal$/);
    expect(linhas[3]).toMatch(/^4º.*Irmã Beta.*Só ajudante.*16\/09.*ajudante$/);
    expect(screen.queryByText(/todas estão empatadas/)).not.toBeInTheDocument();
  });

  it("as opções seguem a fila e dizem a posição e o papel da última vez", async () => {
    umaSemanaAntes();
    await abrirSemana();

    const parte = screen.getByRole("region", { name: "Parte 1" });
    const pelo = within(parte).getByRole("group", { name: "Pelo cadastro" });
    expect(
      within(pelo)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual([
      "Irmã Delta · 1º na fila · nunca fez",
      "Irmã Gama · 2º na fila · nunca fez",
      "Irmã Alfa · 3º na fila · foi principal",
    ]);
  });

  it("com todas empatadas, explica por que a ordem é a do alfabeto", async () => {
    await abrirSemana();

    expect(screen.getByText(/todas estão empatadas/)).toBeInTheDocument();
  });

  it("avisa quando o par já aconteceu nesta direção, e não bloqueia", async () => {
    umaSemanaAntes();
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText("1º");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");

    const parte = screen.getByRole("region", { name: "Parte 1" });
    expect(await within(parte).findByText(JA_ACONTECEU)).toBeInTheDocument();
    const ajudante = within(parte).getByLabelText("Ajudante");
    expect(ajudante).toHaveAccessibleDescription(JA_ACONTECEU);
    expect(within(parte).getByLabelText("Principal")).toHaveAccessibleDescription(
      JA_ACONTECEU,
    );
    // É informação, não erro.
    expect(ajudante).not.toHaveAttribute("aria-invalid");

    // Trocar um dos nomes desfaz o par, e a etiqueta sai.
    await escolher(within(parte).getByLabelText("Principal"), "Irmã Delta");
    expect(within(parte).queryByText(JA_ACONTECEU)).not.toBeInTheDocument();

    // A outra direção é um par novo.
    await escolher(within(parte).getByLabelText("Principal"), "Irmã Beta");
    await escolher(ajudante, "Irmã Alfa");
    expect(within(parte).queryByText(JA_ACONTECEU)).not.toBeInTheDocument();

    // E repetir o par é aceito: o sistema sinaliza, nunca bloqueia.
    await escolher(within(parte).getByLabelText("Principal"), "Irmã Alfa");
    await escolher(ajudante, "Irmã Beta");
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/)).toBeTruthy();
  });

  it("a semana reaberta não acusa a própria dupla de repetida", async () => {
    // O único registro do par é o da própria semana que está sendo
    // corrigida. Salvar vai substituí-lo: ele não é "antes".
    semanas.set("2026-09-23", [
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 2 },
    ]);
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText(/Esta semana já está registrada/);

    await waitFor(() =>
      expect(pedidos.some((p) => p.caminho === "/api/pares?sem=2026-09-23")).toBe(true),
    );
    await waitFor(() =>
      expect(pedidos.some((p) => p.caminho === "/api/fila?sem=2026-09-23")).toBe(true),
    );
    // Espera a fila da data chegar: Alfa volta a "nunca fez".
    await waitFor(() => expect(linhasDaFila()[0]).toMatch(/Irmã Alfa.*nunca fez/));
    expect(screen.queryByText(JA_ACONTECEU)).not.toBeInTheDocument();
  });

  it("enquanto os pares da data nova não chegam, os da anterior não valem", async () => {
    // Sem data, o par da semana de 23/09 conta como feito. Ao abrir essa
    // mesma semana, ele deixa de contar -- mas só quando a resposta nova
    // chega. Até lá, os pares antigos acenderiam a etiqueta em cima da
    // própria dupla que está sendo corrigida.
    semanas.set("2026-09-23", [
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 2 },
    ]);
    let soltar = () => {};
    segurarPares = new Promise((resolver) => {
      soltar = resolver;
    });
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText(/Esta semana já está registrada/);

    expect(screen.queryByText(JA_ACONTECEU)).not.toBeInTheDocument();

    soltar();
    await waitFor(() =>
      expect(pedidos.some((p) => p.caminho === "/api/pares?sem=2026-09-23")).toBe(true),
    );
    expect(screen.queryByText(JA_ACONTECEU)).not.toBeInTheDocument();
  });

  it("quando não dá para conferir os pares, diz isso em vez de calar", async () => {
    falharPares = true;
    await abrirSemana();
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");

    expect(
      await screen.findByText("Não foi possível conferir se este par já aconteceu."),
    ).toBeInTheDocument();
  });

  it("depois de os pares falharem, trocar um nome confere de novo", async () => {
    umaSemanaAntes();
    falharPares = true;
    await abrirSemana();
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");
    const parte = screen.getByRole("region", { name: "Parte 1" });
    expect(
      await within(parte).findByText(
        "Não foi possível conferir se este par já aconteceu.",
      ),
    ).toBeInTheDocument();
    const pedidosDaFila = pedidos.filter((p) =>
      p.caminho.startsWith("/api/fila"),
    ).length;

    falharPares = false;
    await escolher(within(parte).getByLabelText("Ajudante"), "Irmã Gama");
    await escolher(within(parte).getByLabelText("Ajudante"), "Irmã Beta");

    expect(await within(parte).findByText(JA_ACONTECEU)).toBeInTheDocument();
    expect(
      within(parte).queryByText("Não foi possível conferir se este par já aconteceu."),
    ).not.toBeInTheDocument();
    // Conferir os pares de novo não pede a fila: ela não tinha falhado.
    expect(pedidos.filter((p) => p.caminho.startsWith("/api/fila"))).toHaveLength(
      pedidosDaFila,
    );
  });

  it("se tentar de novo falha outra vez, o foco volta ao botão", async () => {
    falharFila = true;
    await abrirSemana({ esperarFila: false });
    await usuario.click(await screen.findByRole("button", { name: "Tentar de novo" }));

    // O botão foi desmontado e montado de novo; o foco vai para o novo.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Tentar de novo" })).toHaveFocus(),
    );

    // E a tentativa não fica "pendurada": quando a fila chegar por outro
    // motivo, ela não rouba o foco de quem está preenchendo.
    falharFila = false;
    const data = screen.getByLabelText("Data da reunião");
    await usuario.type(data, "2026-09-23");
    await screen.findByText("1º");
    expect(data).toHaveFocus();
  });

  it("sem a fila, o formulário funciona em ordem alfabética, e dá para tentar de novo", async () => {
    falharFila = true;
    const data = await abrirSemana({ esperarFila: false });

    expect(
      await screen.findByText(/Não foi possível carregar a fila\. Você pode registrar/),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Ver a fila do rodízio (não carregou)"),
    ).toBeInTheDocument();
    const parte = screen.getByRole("region", { name: "Parte 1" });
    const pelo = within(parte).getByRole("group", { name: "Pelo cadastro" });
    expect(
      within(pelo)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Irmã Alfa", "Irmã Delta", "Irmã Gama"]);
    // O erro da fila não rouba o foco de quem está preenchendo.
    expect(screen.getByText(/Não foi possível carregar a fila/)).not.toHaveFocus();

    await usuario.type(data, "2026-09-23");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/)).toBeTruthy();

    falharFila = false;
    await usuario.click(screen.getByRole("button", { name: "Tentar de novo" }));
    const primeira = await screen.findByText("1º");
    // O botão sumiu; o foco vai para a lista que chegou.
    expect(primeira.closest("ol")?.parentElement).toHaveFocus();
  });

  it("depois de salvar, a fila é pedida de novo e muda", async () => {
    const data = await abrirSemana();
    expect(linhasDaFila()[0]).toMatch(/Irmã Alfa/);

    await usuario.type(data, "2026-09-23");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/);

    // Alfa e Beta acabaram de fazer parte: vão para o fim.
    await waitFor(() => expect(linhasDaFila()[0]).toMatch(/Irmã Delta/));
    expect(linhasDaFila()[2]).toMatch(/Irmã Alfa.*23\/09.*principal/);
  });

  it("se a fila não atualiza, a antiga sai: fila errada é pior que nenhuma", async () => {
    umaSemanaAntes();
    const data = await abrirSemana();
    expect(linhasDaFila()[0]).toMatch(/Irmã Delta/);

    falharFila = true;
    await usuario.type(data, "2026-09-23");

    expect(
      await screen.findByText(
        /Não foi possível atualizar a fila\. Você pode registrar/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("1º")).not.toBeInTheDocument();
  });

  it("na tela larga, é um painel ao lado, e não um <details>", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    await abrirSemana();

    const painel = screen.getByRole("complementary", { name: "Fila do rodízio" });
    expect(within(painel).getByText("1º")).toBeInTheDocument();
    expect(screen.queryByText("Ver a fila do rodízio")).not.toBeInTheDocument();
    // Uma lista só: o leitor de tela não a lê duas vezes.
    expect(screen.getAllByText("1º")).toHaveLength(1);
  });
});

describe("a página da irmã", () => {
  it("mostra todas as partes, com o zero e o que ela não faz", async () => {
    await abrirEm("/irmas/1");

    const lista = await screen.findByRole("region", { name: "Partes como principal" });
    const itens = within(lista).getAllByRole("listitem");
    expect(itens.map((i) => i.textContent)).toEqual([
      "Iniciando conversas0",
      "Cultivando o interesse0",
      "Explicando suas crençasNão faz esta parte0",
      "Fazendo discípulosNão faz esta parte0",
    ]);
    expect(
      screen.getByText(
        /Nenhuma parte com data ainda\. Ela aparece aqui quando você registrar/,
      ),
    ).toBeInTheDocument();
  });

  it("separa quem ainda não foi ajudante dela de quem já foi", async () => {
    semanas.set("2026-09-16", [
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 5 },
    ]);
    await abrirEm("/irmas/1");

    const ainda = await screen.findByText("Ainda não foi ajudante dela (3)");
    expect(ainda).toBeInTheDocument();
    const ja = screen.getByText("Já foi ajudante dela (1)")
      .parentElement as HTMLElement;
    // A desativada aparece em "já foi" -- o histórico é um fato -- com a
    // etiqueta, e não aparece em "ainda não".
    expect(within(ja).getByText("Irmã Ômicron")).toBeInTheDocument();
    expect(within(ja).getByText("Desativada")).toBeInTheDocument();
    expect(within(ja).getByText("já foi ajudante dela")).toBeInTheDocument();
  });

  it("depois de registrar a semana, a página muda sozinha", async () => {
    // A promessa central: ninguém marca caixa nenhuma. O histórico é a
    // única fonte, e a página é calculada dele.
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await preencher(1, "Cultivando o interesse", "Irmã Alfa", "Irmã Gama");
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    await avisoDeSucesso(/registrada/);

    const menu = screen.getByRole("navigation", { name: "Seções" });
    await usuario.click(within(menu).getByRole("link", { name: "Irmãs" }));
    await usuario.click(
      await screen.findByRole("link", { name: /^Irmã Alfa, .*abrir página/ }),
    );

    expect(
      await screen.findByText("quarta-feira, 23/09/2026 — como principal"),
    ).toBeInTheDocument();
    const lista = screen.getByRole("region", { name: "Partes como principal" });
    expect(within(lista).getAllByRole("listitem")[1]).toHaveTextContent(
      "Cultivando o interesse1",
    );
    const ja = screen.getByText("Já foi ajudante dela (1)")
      .parentElement as HTMLElement;
    expect(within(ja).getByText("Irmã Gama")).toBeInTheDocument();
  });

  it("quem é só ajudante não tem página: o endereço leva à edição", async () => {
    await abrirEm("/irmas/2");

    expect(await screen.findByLabelText("Nome")).toHaveValue("Irmã Beta");
  });
});
