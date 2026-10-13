import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Campo } from "./Campo";

type Pedido = { metodo: string; caminho: string; corpo?: Record<string, unknown> };
type Dia = {
  dia_da_semana: number;
  ativo: boolean;
  dirigentes: number[];
  relatorio?: number | null;
};
type Saida = {
  id: number;
  dia_da_semana: number;
  posicao: number;
  nome: string;
  modo: "todos_menos" | "somente";
  ativa: boolean;
  territorios: number[];
};
type Atribuicao = {
  id: number;
  territorio_id: number;
  dirigente_id: number | null;
  dia_da_semana: number;
  posicao: number;
  saida_id: number | null;
  inicio: string;
  nota?: string | null;
  nota_por_nome?: string | null;
  quadras?: number;
  quadras_feitas?: number[];
};
type EstadoDeTeste = {
  campanha: unknown;
  visita: {
    id: number;
    superintendente_id: number;
    superintendente_nome: string;
    inicio: string;
  } | null;
  superintendente: { id: number; nome: string } | null;
  pausadas: Atribuicao[];
  atribuicoes: Atribuicao[];
  fila: {
    territorio_id: number;
    ultima_vez: string | null;
    em_maos_no_dia: number | null;
  }[];
  sem_saida: { data: string; posicao: number }[];
  relatos?: {
    atribuicao_id: number;
    data: string;
    resposta: string;
    quadras_feitas: number[];
    quadras_em_parte: number[];
    pessoa_nome: string | null;
  }[];
};

let pedidos: Pedido[];
let respostaDoFeito: () => Response;
// Os dias do campo que a API devolve. Por padrão, só a quarta, com um dirigente
// fixo; cada teste troca o que precisar.
let diasDoCampo: Dia[] = [];
let saidas: Saida[];
let campo: EstadoDeTeste;
// O que a API responde ao Preencher: por padrão, o território 2 para a primeira
// saída pedida, o 1 para a segunda, e nenhum para as outras.
let respostaDasPropostas: (url: URL) => Response;
// Os avisos que a API devolve ao dar um território a uma saída.
let avisosDaAtribuicao: (corpo: Record<string, unknown> | undefined) => string[];
// O id da próxima atribuição que o servidor de mentira cria.
let proximoId: number;
// As semanas que o dono fechou (segundas).
let fechadas: string[];
// As segundas das semanas marcadas como visita em Eventos.
let semanasDeVisita: string[];
// A escala do Calendário: quem dirige e a casa de cada lugar, por data.
let escala: {
  data: string;
  posicao: number;
  dirigente_id: number | null;
  saida_id: number | null;
}[];

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

const QUARTA_FIXA: Dia = { dia_da_semana: 3, ativo: true, dirigentes: [10] };
const TERCA_FIXA: Dia = { dia_da_semana: 2, ativo: true, dirigentes: [10, 11] };
const SABADO: Dia = { dia_da_semana: 6, ativo: true, dirigentes: [] };
const DOMINGO: Dia = { dia_da_semana: 7, ativo: true, dirigentes: [] };

const SAIDAS: Saida[] = [
  saida(20, 3, 1, "Quarta", "todos_menos", []),
  saida(21, 6, 1, "Sábado", "todos_menos", []),
  // O domingo 1 só aceita o território 1; o domingo 2 tem duas casas.
  saida(22, 7, 1, "Domingo 1", "somente", [1]),
  saida(23, 7, 2, "Casa A", "somente", [1]),
  saida(24, 7, 2, "Casa B", "somente", [2]),
];

function saida(
  id: number,
  dia: number,
  posicao: number,
  nome: string,
  modo: Saida["modo"],
  territorios: number[],
): Saida {
  return {
    id,
    dia_da_semana: dia,
    posicao,
    nome,
    modo,
    ativa: true,
    territorios,
  };
}

function atribuicao(
  territorio: number,
  dia: number,
  posicao = 1,
  saidaId: number | null = null,
  id: number = 1000 + dia * 10 + posicao,
): Atribuicao {
  return {
    id,
    territorio_id: territorio,
    dirigente_id: null,
    dia_da_semana: dia,
    posicao,
    saida_id: saidaId,
    inicio: "2026-10-01",
  };
}

const FILA_PADRAO = [
  { territorio_id: 2, ultima_vez: null, em_maos_no_dia: null },
  { territorio_id: 1, ultima_vez: "2026-10-02", em_maos_no_dia: null },
];
const SEM_NADA: EstadoDeTeste = {
  campanha: null,
  visita: null,
  superintendente: null,
  pausadas: [],
  atribuicoes: [],
  fila: FILA_PADRAO,
  sem_saida: [],
};
const COM_ATRIBUICAO: EstadoDeTeste = {
  campanha: null,
  visita: null,
  superintendente: null,
  pausadas: [],
  atribuicoes: [atribuicao(1, 3, 1, 20)],
  fila: FILA_PADRAO,
  sem_saida: [],
};

beforeEach(() => {
  pedidos = [];
  saidas = SAIDAS;
  respostaDasPropostas = (url) => {
    const ids = [2, 1];
    const pedidas = url.searchParams.getAll("saidas").map(Number);
    return json({
      propostas: pedidas.map((id, i) => ({
        saida_id: id,
        territorio_id: ids[i] ?? null,
        motivo: "fila",
      })),
    });
  };
  avisosDaAtribuicao = () => [];
  proximoId = 5000;
  fechadas = [];
  semanasDeVisita = [];
  escala = [];
  diasDoCampo = [QUARTA_FIXA];
  campo = SEM_NADA;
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
          { id: 1, numero: 3, cor: "#ff0000", ativo: true },
          { id: 2, numero: 7, cor: null, ativo: true },
        ]);
      if (caminho === "/api/dirigentes")
        return json([
          { id: 10, nome: "Irmão Alfa", dirigente: true },
          { id: 11, nome: "Irmão Beta", dirigente: true },
        ]);
      if (caminho === "/api/dias-do-campo") return json(diasDoCampo);
      if (caminho === "/api/saidas-do-campo") return json(saidas);
      if (caminho === "/api/campo")
        return json({ ...campo, semanas_fechadas: fechadas });
      if (caminho.startsWith("/api/campo/escala"))
        return json({
          escala,
          sem_saida: campo.sem_saida,
          territorios: [],
          semanas_de_visita: semanasDeVisita,
        });
      if (caminho.startsWith("/api/campo/propostas"))
        return respostaDasPropostas(new URL(caminho, "http://teste"));
      if (caminho === "/api/campo/feitos") return respostaDoFeito();
      if (caminho === "/api/campo/atribuicoes") {
        // Como o servidor: dar um território à saída o põe em mãos. Sem `no_lugar_de`
        // nem `acrescentar`, no lugar do que o dia e a posição tinham; com
        // `no_lugar_de`, só no lugar daquela; com `acrescentar`, ao lado das outras.
        // A tela o vê ao recarregar o campo.
        const destino = saidas.find((s) => s.id === corpo?.saida_id);
        const doLugar = (a: Atribuicao) =>
          a.dia_da_semana === destino?.dia_da_semana && a.posicao === destino?.posicao;
        const sai = (a: Atribuicao) =>
          corpo?.no_lugar_de !== undefined
            ? a.id === corpo.no_lugar_de
            : corpo?.acrescentar === true
              ? false
              : doLugar(a);
        const id = proximoId++;
        campo = {
          ...campo,
          atribuicoes: [
            ...campo.atribuicoes.filter((a) => !sai(a)),
            atribuicao(
              Number(corpo?.territorio_id),
              destino?.dia_da_semana ?? 0,
              destino?.posicao ?? 1,
              destino?.id ?? null,
              id,
            ),
          ],
        };
        return json({ id, avisos: avisosDaAtribuicao(corpo) }, 201);
      }
      if (caminho.startsWith("/api/campo/sem-saida/")) {
        const [data, posicao] = caminho.split("/").slice(-2) as [string, string];
        const outras = campo.sem_saida.filter(
          (m) => !(m.data === data && m.posicao === Number(posicao)),
        );
        campo = {
          ...campo,
          sem_saida:
            metodo === "PUT" ? [...outras, { data, posicao: Number(posicao) }] : outras,
        };
        return new Response(null, { status: 204 });
      }
      if (caminho.endsWith("/pausar")) {
        const id = Number(caminho.split("/").slice(-2)[0]);
        const alvo = campo.atribuicoes.find((a) => a.id === id);
        campo = {
          ...campo,
          atribuicoes: campo.atribuicoes.filter((a) => a.id !== id),
          pausadas: [...(campo.pausadas ?? []), ...(alvo ? [alvo] : [])],
        };
        return new Response(null, { status: 204 });
      }
      if (caminho === "/api/campo/pausadas/retomar") {
        campo = {
          ...campo,
          atribuicoes: [...campo.atribuicoes, ...(campo.pausadas ?? [])],
          pausadas: [],
        };
        return new Response(null, { status: 204 });
      }
      if (caminho.endsWith("/liberar")) {
        const id = Number(caminho.split("/").slice(-2)[0]);
        campo = { ...campo, atribuicoes: campo.atribuicoes.filter((a) => a.id !== id) };
        return new Response(null, { status: 204 });
      }
      if (caminho.startsWith("/api/campo/semanas-fechadas/")) {
        fechadas = [...fechadas, caminho.split("/").slice(-1)[0] as string];
        return new Response(null, { status: 204 });
      }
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

function abrir(podeAlterar = true) {
  render(
    <MemoryRouter>
      <Campo podeAlterar={podeAlterar} />
    </MemoryRouter>,
  );
}

const pedidosDe = (caminho: string) => pedidos.filter((p) => p.caminho === caminho);
const propostasPedidas = () =>
  pedidos
    .filter((p) => p.caminho.startsWith("/api/campo/propostas"))
    .map((p) => new URL(p.caminho, "http://teste").searchParams);

describe("a fila dos territórios", () => {
  it("lista do feito há mais tempo ao feito há menos, com a última vez e onde está", async () => {
    campo = {
      campanha: null,
      visita: null,
      superintendente: null,
      pausadas: [],
      atribuicoes: [atribuicao(1, 3, 1, 20)],
      fila: [
        { territorio_id: 2, ultima_vez: null, em_maos_no_dia: null },
        { territorio_id: 1, ultima_vez: "2026-10-02", em_maos_no_dia: 3 },
      ],
      sem_saida: [],
    };
    abrir();
    // A lista com as datas fica recolhida, e abre ao clicar.
    const resumo = await screen.findByText("Ver a lista com as datas");
    expect(resumo.closest("details")).not.toHaveAttribute("open");
    await userEvent.setup().click(resumo);
    const fila = await screen.findByRole("list", { name: "Fila dos territórios" });
    const itens = within(fila).getAllByRole("listitem");
    expect(itens[0]).toHaveTextContent("Território 7");
    expect(itens[0]).toHaveTextContent("Nunca foi feito");
    expect(itens[1]).toHaveTextContent("Território 3");
    expect(itens[1]).toHaveTextContent("Feito em 02/10/2026 · em mãos na quarta");
  });

  it("o mosaico tem um quadrado por território, na ordem da fila, com o estado dito em palavras", async () => {
    campo = {
      campanha: null,
      visita: null,
      superintendente: null,
      pausadas: [],
      atribuicoes: [atribuicao(1, 3, 1, 20)],
      fila: [
        { territorio_id: 2, ultima_vez: null, em_maos_no_dia: null },
        { territorio_id: 1, ultima_vez: "2026-10-02", em_maos_no_dia: 3 },
      ],
      sem_saida: [],
    };
    abrir();
    const mosaico = await screen.findByRole("list", { name: "Mapa da fila" });
    const quadrados = within(mosaico).getAllByRole("listitem");
    // O primeiro quadrado é o próximo da fila.
    expect(quadrados[0]).toHaveTextContent("Território 7: livre");
    expect(quadrados[1]).toHaveTextContent("Território 3: em mãos agora");
    const contagens = screen.getByRole("list", {
      name: "Quantos territórios em cada situação",
    });
    expect(contagens).toHaveTextContent(/1 em mãos/);
    expect(contagens).toHaveTextContent(/1 livres/);
  });

  it("não há estado de já feito: um território feito e fora das mãos é só livre", async () => {
    abrir();
    const mosaico = await screen.findByRole("list", { name: "Mapa da fila" });
    expect(within(mosaico).getByText("Território 3: livre")).toBeInTheDocument();
    expect(within(mosaico).queryByText(/já foi feito/)).toBeNull();
  });

  it("a legenda diz com palavras o que cada quadrado quer dizer", async () => {
    abrir();
    const legenda = await screen.findByRole("list", {
      name: "Legenda do mapa da fila",
    });
    expect(
      within(legenda)
        .getAllByRole("listitem")
        .map((i) => i.textContent),
    ).toEqual(["Está em mãos de uma saída agora", "Livre"]);
  });

  it("não fala mais de rodada", async () => {
    abrir();
    await screen.findByRole("heading", { name: "Fila dos territórios" });
    expect(screen.queryByText(/rodada/i)).toBeNull();
  });

  it("com campanha em andamento, conta os já cobertos e leva à aba Campanha", async () => {
    campo = {
      ...SEM_NADA,
      campanha: { nome: "Memorial", inicio: "2026-10-06", fim_previsto: "2026-11-06" },
      fila: [
        { territorio_id: 2, ultima_vez: null, em_maos_no_dia: null },
        { territorio_id: 1, ultima_vez: "2026-10-07", em_maos_no_dia: null },
      ],
    };
    abrir();
    expect(
      await screen.findByText(/Há uma campanha em andamento \(Memorial\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/1 de 2 territórios já cobertos/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver a campanha" })).toHaveAttribute(
      "href",
      "/campo/campanha",
    );
    // Quem inicia e encerra é a aba Campanha.
    expect(screen.queryByRole("button", { name: "Iniciar campanha" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Encerrar campanha" })).toBeNull();
  });
});

describe("registrar um território feito, avulso", () => {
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
      return json({ precisam_de_territorio: [] }, 201);
    };
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByText("Registrar território feito"));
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

    const feitos = pedidosDe("/api/campo/feitos");
    expect(feitos).toHaveLength(2);
    expect(feitos[1]?.corpo).toMatchObject({ troca: "outro_fica_com_o_meu" });
  });
});

describe("fechar a semana", () => {
  // Hoje é quarta (2026-10-07): a semana é a do dia 5, e a seguinte, a do dia 12.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function abrirOFechamento() {
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Fechar a semana" }));
    return usuario;
  }
  const confirmar = (usuario: ReturnType<typeof userEvent.setup>) =>
    usuario.click(screen.getByRole("button", { name: "Confirmar o fechamento" }));
  const marcadas = () =>
    pedidos.filter((p) => p.caminho.includes("/semanas-fechadas/"));
  const liberacoes = () => pedidos.filter((p) => p.caminho.endsWith("/liberar"));

  it("o padrão é Continua: fechar sem mexer não registra nada, só marca a semana e avança", async () => {
    campo = COM_ATRIBUICAO;
    const usuario = await abrirOFechamento();
    expect(screen.getByLabelText(/^Continua/)).toBeChecked();
    await confirmar(usuario);

    expect(await screen.findByText("Semana do dia 12/10/2026")).toBeInTheDocument();
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(0);
    expect(liberacoes()).toHaveLength(0);
    expect(marcadas().map((p) => [p.metodo, p.caminho])).toEqual([
      ["PUT", "/api/campo/semanas-fechadas/2026-10-05"],
    ]);
    expect(
      await screen.findByText("Semana de 05/10/2026 fechada: 1 continua."),
    ).toBeInTheDocument();
  });

  it("o que o dirigente respondeu na enquete vem como ponto de partida, e o administrador confirma", async () => {
    campo = {
      ...COM_ATRIBUICAO,
      relatos: [
        {
          atribuicao_id: 1031,
          data: "2026-10-07",
          resposta: "terminou",
          quadras_feitas: [],
          quadras_em_parte: [],
          pessoa_nome: "Irmão Alfa",
        },
      ],
    };
    const usuario = await abrirOFechamento();
    // No cartão da semana e no fechamento.
    expect(
      screen.getAllByText(
        "Irmão Alfa informou em quarta-feira, 07/10/2026: terminou o território.",
      ),
    ).toHaveLength(2);
    // Quem terminou já vem como "Terminou", no dia que ele respondeu.
    expect(screen.getByLabelText(/^Terminou/)).toBeChecked();
    expect(screen.getByLabelText(/Dia em que terminou/)).toHaveValue("2026-10-07");
    // E o administrador ainda pode discordar: é ele quem fecha.
    await usuario.click(screen.getByLabelText(/^Continua/));
    expect(screen.getByLabelText(/^Continua/)).toBeChecked();
  });

  it("com todas as quadras feitas, o território já vem como Terminou, no dia da última resposta", async () => {
    const [emMaos] = COM_ATRIBUICAO.atribuicoes;
    campo = {
      ...COM_ATRIBUICAO,
      atribuicoes: [{ ...(emMaos as Atribuicao), quadras: 2, quadras_feitas: [0, 1] }],
      relatos: [
        {
          atribuicao_id: 1031,
          data: "2026-10-08",
          resposta: "continua",
          quadras_feitas: [1],
          quadras_em_parte: [],
          pessoa_nome: null,
        },
      ],
    };
    await abrirOFechamento();
    expect(screen.getByLabelText(/^Terminou/)).toBeChecked();
    expect(screen.getByLabelText(/Dia em que terminou/)).toHaveValue("2026-10-08");
  });

  it("o cartão da semana mostra o que o dirigente respondeu, sem abrir o fechamento", async () => {
    campo = {
      ...COM_ATRIBUICAO,
      relatos: [
        {
          atribuicao_id: 1031,
          data: "2026-10-07",
          resposta: "terminou",
          quadras_feitas: [],
          quadras_em_parte: [],
          pessoa_nome: "Irmão Alfa",
        },
        // A resposta de outra semana não aparece nesta.
        {
          atribuicao_id: 1031,
          data: "2026-09-30",
          resposta: "continua",
          quadras_feitas: [],
          quadras_em_parte: [],
          pessoa_nome: "Irmão Alfa",
        },
      ],
    };
    abrir();
    expect(
      await screen.findByText(
        "Irmão Alfa informou em quarta-feira, 07/10/2026: terminou o território.",
      ),
    ).toBeVisible();
    expect(screen.queryByText(/30\/09\/2026/)).toBeNull();
  });

  it("quem disse que vai continuar, ou que não houve campo, deixa o padrão em Continua", async () => {
    campo = {
      ...COM_ATRIBUICAO,
      relatos: [
        {
          atribuicao_id: 1031,
          data: "2026-10-07",
          resposta: "continua",
          quadras_feitas: [1],
          quadras_em_parte: [2],
          pessoa_nome: null,
        },
      ],
    };
    await abrirOFechamento();
    expect(
      screen.getAllByText(
        "O dirigente informou em quarta-feira, 07/10/2026: vai continuar.",
      ),
    ).toHaveLength(2);
    expect(screen.getByLabelText(/^Continua/)).toBeChecked();
  });

  it("sem nada em mãos, é só fechar", async () => {
    const usuario = await abrirOFechamento();
    expect(screen.getByText(/Nada em mãos: é só fechar/)).toBeVisible();
    await confirmar(usuario);
    expect(await screen.findByText("Semana do dia 12/10/2026")).toBeInTheDocument();
    expect(marcadas()).toHaveLength(1);
  });

  it("Terminou registra o feito com a atribuição e o dia escolhido, e a semana seguinte propõe o próximo", async () => {
    campo = COM_ATRIBUICAO; // pego em 2026-10-01, a quarta
    respostaDoFeito = () => {
      campo = { ...campo, atribuicoes: [] };
      return json({ precisam_de_territorio: [] }, 201);
    };
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    await usuario.selectOptions(
      screen.getByLabelText(/Dia em que terminou/),
      "2026-10-08",
    );
    await confirmar(usuario);

    const feito = pedidosDe("/api/campo/feitos")[0]?.corpo;
    expect(feito).toMatchObject({
      territorio_id: 1,
      dirigente_id: 10,
      saida_id: 20,
      data: "2026-10-08",
      atribuicao_id: 1031,
    });
    // A semana seguinte já vem com a proposta, como rascunho: nada foi gravado.
    expect(await screen.findByText("Semana do dia 12/10/2026")).toBeInTheDocument();
    expect(await screen.findByText(/Proposto pelo Mii/)).toBeInTheDocument();
    expect(pedidosDe("/api/campo/atribuicoes")).toHaveLength(0);
    expect(propostasPedidas()[0]?.getAll("saidas")).toEqual(["20"]);
    // O resumo do fechamento vai junto com o aviso do Preencher.
    expect(
      await screen.findByText(
        /Semana de 05\/10\/2026 fechada: 1 terminou\. Preenchi quarta/,
      ),
    ).toBeInTheDocument();

    // O novo território sai na quarta da semana seguinte, e não na mesma.
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(pedidosDe("/api/campo/atribuicoes")[0]?.corpo).toMatchObject({
      saida_id: 20,
      territorio_id: 2,
      data: "2026-10-14",
    });
  });

  it("Volta para a fila não conta como feito, e o território não é proposto de volta", async () => {
    campo = COM_ATRIBUICAO;
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Volta para a fila/));
    await confirmar(usuario);

    await screen.findByText("Semana do dia 12/10/2026");
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(0);
    expect(liberacoes().map((p) => [p.caminho, p.corpo])).toEqual([
      ["/api/campo/atribuicoes/1031/liberar", { data: "2026-10-11" }],
    ]);
    await screen.findByText(/Proposto pelo Mii/);
    expect(propostasPedidas()[0]?.getAll("excluidos")).toEqual(["1"]);
  });

  it("o fechamento começa no dia do lugar na semana, e só oferece dias a partir de quando foi pego", async () => {
    diasDoCampo = [{ dia_da_semana: 2, ativo: true, dirigentes: [10] }, QUARTA_FIXA];
    saidas = [saida(19, 2, 1, "Terça", "todos_menos", []), ...SAIDAS];
    campo = {
      ...SEM_NADA,
      atribuicoes: [
        atribuicao(1, 2, 1, 19),
        // Pego numa quinta (2026-10-08): segunda a quarta da semana não servem.
        { ...atribuicao(2, 3, 1, 20), inicio: "2026-10-08" },
      ],
    };
    const usuario = await abrirOFechamento();
    const radios = screen.getAllByLabelText(/^Terminou/);
    await usuario.click(radios[0] as HTMLElement);
    await usuario.click(radios[1] as HTMLElement);
    expect(
      screen.getByLabelText(/Dia em que terminou \(território 3, terça\)/),
    ).toHaveValue("2026-10-06");
    const quarta = screen.getByLabelText(
      /Dia em que terminou \(território 7, quarta\)/,
    );
    expect(
      within(quarta)
        .getAllByRole("option")
        .map((o) => (o as HTMLOptionElement).value),
    ).toEqual(["2026-10-08", "2026-10-09", "2026-10-10", "2026-10-11"]);
  });

  it("no sábado, sem escala nem fixo, pergunta quem dirigiu e não registra sem resposta", async () => {
    diasDoCampo = [SABADO];
    campo = { ...SEM_NADA, atribuicoes: [atribuicao(1, 6, 1, 21)] };
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    await confirmar(usuario);
    expect(
      await screen.findByText("Escolha quem dirigiu o território 3, sábado."),
    ).toBeInTheDocument();
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(0);
    expect(marcadas()).toHaveLength(0);

    await usuario.selectOptions(screen.getByLabelText(/Quem dirigiu/), "Irmão Beta");
    await confirmar(usuario);
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      territorio_id: 1,
      dirigente_id: 11,
    });
  });

  it("na quarta, com um dirigente fixo, não pergunta quem dirigiu", async () => {
    campo = COM_ATRIBUICAO;
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    expect(screen.queryByLabelText(/Quem dirigiu/)).toBeNull();
    await confirmar(usuario);
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      dirigente_id: 10,
    });
  });

  it("a escala do Calendário diz quem dirigiu, e o fechamento não pergunta", async () => {
    diasDoCampo = [SABADO];
    escala = [{ data: "2026-10-10", posicao: 1, dirigente_id: 11, saida_id: null }];
    campo = { ...SEM_NADA, atribuicoes: [atribuicao(1, 6, 1, 21)] };
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    expect(screen.queryByLabelText(/Quem dirigiu/)).toBeNull();
    await confirmar(usuario);
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      territorio_id: 1,
      dirigente_id: 11,
    });
  });

  it("com dois dirigentes fixos e sem escala, pergunta só entre os fixos", async () => {
    diasDoCampo = [{ dia_da_semana: 3, ativo: true, dirigentes: [10, 11] }];
    campo = COM_ATRIBUICAO;
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    const quem = screen.getByLabelText(/Quem dirigiu/);
    expect(
      within(quem)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Escolha", "Irmão Alfa", "Irmão Beta"]);
    // Gravar o primeiro fixo seria gravar quem pode não ter dirigido.
    await confirmar(usuario);
    expect(
      await screen.findByText("Escolha quem dirigiu o território 3, quarta."),
    ).toBeInTheDocument();
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(0);
  });

  it("com dois fixos e um marcado para o relatório, não pergunta e grava o marcado", async () => {
    diasDoCampo = [
      { dia_da_semana: 3, ativo: true, dirigentes: [10, 11], relatorio: 11 },
    ];
    campo = COM_ATRIBUICAO;
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    expect(screen.queryByLabelText(/Quem dirigiu/)).toBeNull();
    await confirmar(usuario);
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      dirigente_id: 11,
    });
  });

  it("a escala de um dirigente vale mais que o marcado para o relatório", async () => {
    diasDoCampo = [
      { dia_da_semana: 3, ativo: true, dirigentes: [10, 11], relatorio: 11 },
    ];
    escala = [{ data: "2026-10-07", posicao: 1, dirigente_id: 10, saida_id: null }];
    campo = COM_ATRIBUICAO;
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    await confirmar(usuario);
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      dirigente_id: 10,
    });
  });

  it("com dois fixos e a escala dizendo quem dirige, não pergunta", async () => {
    diasDoCampo = [{ dia_da_semana: 3, ativo: true, dirigentes: [10, 11] }];
    escala = [{ data: "2026-10-07", posicao: 1, dirigente_id: 11, saida_id: null }];
    campo = COM_ATRIBUICAO;
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    expect(screen.queryByLabelText(/Quem dirigiu/)).toBeNull();
    await confirmar(usuario);
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      dirigente_id: 11,
    });
  });

  it("no domingo, termina a saída certa, a outra continua e só a vazia recebe proposta", async () => {
    diasDoCampo = [DOMINGO];
    campo = {
      ...SEM_NADA,
      atribuicoes: [atribuicao(2, 7, 1, 22), atribuicao(1, 7, 2, 23)],
    };
    respostaDoFeito = () => {
      campo = { ...campo, atribuicoes: [atribuicao(2, 7, 1, 22)] };
      return json({ precisam_de_territorio: [] }, 201);
    };
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou \(território 3, domingo\)/));
    await usuario.selectOptions(screen.getByLabelText(/Quem dirigiu/), "Irmão Beta");
    await confirmar(usuario);

    const feitos = pedidosDe("/api/campo/feitos");
    expect(feitos).toHaveLength(1);
    expect(feitos[0]?.corpo).toMatchObject({ territorio_id: 1, saida_id: 23 });
    await screen.findByText(/Proposto pelo Mii/);
    // Só a saída 2 ficou vazia: é a única que se pede.
    expect(propostasPedidas()[0]?.getAll("saidas")).toEqual(["23"]);
    expect(screen.getAllByText(/Proposto pelo Mii/)).toHaveLength(1);
  });

  it("dois territórios na mesma saída: um termina e o outro continua", async () => {
    diasDoCampo = [SABADO];
    campo = {
      ...SEM_NADA,
      atribuicoes: [atribuicao(1, 6, 1, 21, 701), atribuicao(2, 6, 1, 21, 702)],
    };
    respostaDoFeito = () => {
      campo = { ...campo, atribuicoes: campo.atribuicoes.filter((a) => a.id !== 701) };
      return json({ precisam_de_territorio: [] }, 201);
    };
    const usuario = await abrirOFechamento();
    expect(screen.getAllByLabelText(/^Continua/)).toHaveLength(2);
    await usuario.click(screen.getAllByLabelText(/^Terminou/)[0] as HTMLElement);
    await usuario.selectOptions(screen.getByLabelText(/Quem dirigiu/), "Irmão Alfa");
    await confirmar(usuario);
    const feitos = pedidosDe("/api/campo/feitos");
    expect(feitos).toHaveLength(1);
    expect(feitos[0]?.corpo).toMatchObject({ territorio_id: 1, atribuicao_id: 701 });
    expect(
      await screen.findByText(/Semana de 05\/10\/2026 fechada: 1 terminou, 1 continua/),
    ).toBeInTheDocument();
  });

  it("uma saída marcada como sem saída pode ter o que estava em mãos terminado", async () => {
    diasDoCampo = [SABADO];
    campo = {
      ...SEM_NADA,
      atribuicoes: [atribuicao(1, 6, 1, 21, 701)],
      sem_saida: [{ data: "2026-10-10", posicao: 1 }],
    };
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    await usuario.selectOptions(screen.getByLabelText(/Quem dirigiu/), "Irmão Alfa");
    await confirmar(usuario);
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(1);
  });

  it("se a data cai em outro dia da semana, explica e não marca a semana como fechada", async () => {
    campo = COM_ATRIBUICAO;
    respostaDoFeito = () =>
      json(
        {
          detail: {
            codigo: "troca_pendente",
            com_dirigente: null,
            com_dia: 4,
            deixou: 1,
          },
        },
        409,
      );
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    await confirmar(usuario);
    expect(
      await screen.findByText(/A data cai em outro dia da semana/),
    ).toBeInTheDocument();
    expect(marcadas()).toHaveLength(0);
    expect(screen.getByText("Semana do dia 05/10/2026")).toBeInTheDocument();
  });

  it("um território já registrado na data é recusado com a palavra certa", async () => {
    campo = COM_ATRIBUICAO;
    respostaDoFeito = () => json({ detail: "ja_feito" }, 409);
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    await confirmar(usuario);
    expect(
      await screen.findByText("Um dos territórios já foi registrado nessa data."),
    ).toBeInTheDocument();
  });

  it("cancelar não grava nada", async () => {
    campo = COM_ATRIBUICAO;
    const usuario = await abrirOFechamento();
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(marcadas()).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Fechar a semana" })).toBeVisible();
  });

  it("quem só consulta não vê o fechamento", async () => {
    campo = COM_ATRIBUICAO;
    abrir(false);
    await screen.findByText("Semana do campo");
    expect(screen.queryByRole("button", { name: "Fechar a semana" })).toBeNull();
  });
});

describe("o aviso de semana anterior em aberto", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("avisa quando a semana anterior passou sem fechar e há território em mãos", async () => {
    campo = COM_ATRIBUICAO;
    abrir();
    const usuario = userEvent.setup();
    expect(
      await screen.findByText(
        /A semana do dia 28\/09\/2026 ainda não foi fechada, e há 1 território em mãos/,
      ),
    ).toBeInTheDocument();
    await usuario.click(
      screen.getByRole("button", { name: "Ir para a semana do dia 28/09/2026" }),
    );
    expect(screen.getByText("Semana do dia 28/09/2026")).toBeInTheDocument();
  });

  it("some quando a semana anterior já foi fechada", async () => {
    campo = COM_ATRIBUICAO;
    fechadas = ["2026-09-28"];
    abrir();
    await screen.findByText("Semana do campo");
    expect(screen.queryByText(/ainda não foi fechada/)).toBeNull();
  });

  it("não avisa sem nada em mãos, nem para quem só consulta", async () => {
    abrir();
    await screen.findByText("Semana do campo");
    expect(screen.queryByText(/ainda não foi fechada/)).toBeNull();
    cleanup();
    campo = COM_ATRIBUICAO;
    abrir(false);
    await screen.findByText("Semana do campo");
    expect(screen.queryByText(/ainda não foi fechada/)).toBeNull();
  });

  it("não avisa sobre uma semana que ainda não passou", async () => {
    campo = COM_ATRIBUICAO;
    // Para chegar à semana seguinte, a de hoje precisa estar fechada.
    fechadas = ["2026-10-05"];
    abrir();
    const usuario = userEvent.setup();
    await screen.findByText("Semana do campo");
    // A semana do dia 5 está em andamento: para quem olha a do dia 12, a anterior
    // é a atual, que ainda não acabou.
    await usuario.click(screen.getByRole("button", { name: "Próxima semana" }));
    expect(screen.getByText("Semana do dia 12/10/2026")).toBeInTheDocument();
    expect(screen.queryByText(/A semana do dia 05\/10\/2026 ainda não/)).toBeNull();
  });
});

describe("o território pego depois da semana", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const pegoNaSemana = (
    territorio: number,
    dia: number,
    saidaId: number,
    inicio: string,
  ) => ({
    ...atribuicao(territorio, dia, 1, saidaId),
    inicio,
  });

  it("o aviso da semana anterior só conta o que já estava em mãos nela", async () => {
    campo = {
      ...COM_ATRIBUICAO,
      atribuicoes: [
        pegoNaSemana(1, 3, 20, "2026-10-01"),
        pegoNaSemana(2, 6, 21, "2026-10-06"),
      ],
    };
    abrir();
    expect(
      await screen.findByText(/ainda não foi fechada, e há 1 território em mãos/),
    ).toBeInTheDocument();
  });

  it("o aviso some quando tudo em mãos foi pego depois da semana anterior", async () => {
    campo = {
      ...COM_ATRIBUICAO,
      atribuicoes: [pegoNaSemana(1, 3, 20, "2026-10-06")],
    };
    abrir();
    await screen.findByText("Semana do campo");
    expect(screen.queryByText(/ainda não foi fechada/)).toBeNull();
  });

  it("a semana anterior não mostra o território que só foi pego depois dela", async () => {
    campo = {
      ...COM_ATRIBUICAO,
      atribuicoes: [pegoNaSemana(1, 3, 20, "2026-10-06")],
    };
    abrir();
    const usuario = userEvent.setup();
    expect(await screen.findByLabelText("Território de quarta")).toHaveValue("1");
    await usuario.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(screen.getByText("Semana do dia 28/09/2026")).toBeInTheDocument();
    expect(screen.getByLabelText("Território de quarta")).toHaveValue("");
  });
});

describe("a semana do campo", () => {
  // Hoje é quarta (2026-10-07): a semana mostrada é a do dia 5, a das datas da escala.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("o cartão mostra até onde o território em mãos foi feito", async () => {
    diasDoCampo = [QUARTA_FIXA];
    campo = {
      ...COM_ATRIBUICAO,
      atribuicoes: [
        {
          ...atribuicao(1, 3, 1, 20),
          nota: "Até a rua das Flores",
          nota_por_nome: "Irmão Alfa",
        },
      ],
    };
    abrir(false);
    expect(
      await screen.findByText(/Até onde foi feito: Até a rua das Flores/),
    ).toBeInTheDocument();
  });

  it("a semana fechada antes da visita mostra o que ficou em espera, e não um cartão vazio", async () => {
    diasDoCampo = [QUARTA_FIXA];
    campo = {
      ...COM_ATRIBUICAO,
      atribuicoes: [],
      pausadas: [atribuicao(1, 3, 1, 20)],
    };
    fechadas = ["2026-10-05"];
    abrir();
    const situacao = await screen.findByRole("list", { name: "Situação de quarta" });
    expect(within(situacao).getByText("Em espera para a visita")).toBeInTheDocument();
    expect(within(situacao).queryByText("Sem território em mãos")).toBeNull();
  });

  it("tem um cartão por saída do dia, e só dos dias ligados", async () => {
    diasDoCampo = [
      QUARTA_FIXA,
      SABADO,
      { dia_da_semana: 1, ativo: false, dirigentes: [] },
    ];
    abrir();
    expect(await screen.findByRole("heading", { name: "Quarta" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sábado" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Segunda" })).toBeNull();
    expect(screen.getByText("Dirigentes: Irmão Alfa")).toBeInTheDocument();
    expect(screen.getByText("Quem dirigir pega o território")).toBeInTheDocument();
  });

  it("o domingo tem dois cartões, e a saída 2 mostra a casa que o Calendário escolheu", async () => {
    diasDoCampo = [DOMINGO];
    escala = [{ data: "2026-10-11", posicao: 2, dirigente_id: null, saida_id: 24 }];
    abrir();
    expect(
      await screen.findByRole("heading", { name: "Domingo 1" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Domingo 2" })).toBeInTheDocument();
    // Só a saída 2 tem mais de uma opção, e a casa não se escolhe aqui.
    expect(await screen.findByText("Saída: Casa B")).toBeInTheDocument();
    expect(screen.queryByLabelText("Saída de domingo 2")).toBeNull();
    expect(screen.getAllByText(/^Saída: /)).toHaveLength(1);
  });

  it("sem casa no Calendário, a saída 2 fica com a primeira", async () => {
    diasDoCampo = [DOMINGO];
    abrir();
    expect(await screen.findByText("Saída: Casa A")).toBeInTheDocument();
  });

  it("um dia ligado sem saída cadastrada manda cadastrar", async () => {
    diasDoCampo = [{ dia_da_semana: 5, ativo: true, dirigentes: [] }];
    abrir();
    expect(await screen.findByRole("heading", { name: "Sexta" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dias de campo" })).toHaveAttribute(
      "href",
      "/campo/dias",
    );
    expect(screen.queryByRole("button", { name: "Preencher" })).toBeNull();
  });

  it("sem nenhum dia com campo, manda ligar os dias", async () => {
    diasDoCampo = [];
    abrir();
    const link = await screen.findByRole("link", { name: "Dias de campo" });
    expect(link).toHaveAttribute("href", "/campo/dias");
  });

  it("o seletor sinaliza o que o Mii sabe e deixa escolher qualquer um", async () => {
    diasDoCampo = [QUARTA_FIXA, DOMINGO];
    campo = COM_ATRIBUICAO;
    abrir();
    const usuario = userEvent.setup();
    const domingo1 = await screen.findByLabelText("Território de domingo 1");
    // O domingo 1 só aceita o território 3, e o 3 está em mãos na quarta.
    expect(
      within(domingo1).getByRole("option", {
        name: "Território 3, em mãos na quarta",
      }),
    ).toBeInTheDocument();
    expect(
      within(domingo1).getByRole("option", {
        name: "Território 7, fora do que esta saída usa",
      }),
    ).toBeInTheDocument();
    // Nada bloqueia: o de fora do grupo pode ser escolhido, e o cartão diz que foi o dono.
    await usuario.selectOptions(domingo1, "Território 7, fora do que esta saída usa");
    expect(screen.getByText("Escolhido por você")).toBeInTheDocument();
  });

  it("Preencher propõe só para as saídas vazias e não grava nada", async () => {
    diasDoCampo = [QUARTA_FIXA, SABADO, DOMINGO];
    campo = COM_ATRIBUICAO;
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Preencher" }));

    // A quarta já tem território em mãos: o pedido leva as outras três, com a
    // primeira casa do domingo 2. A resposta de teste só tem dois territórios.
    expect(
      await screen.findByText(
        "Preenchi sábado e domingo 1. Revise e use Salvar semana. Sem território livre para domingo 2.",
      ),
    ).toBeInTheDocument();
    expect(propostasPedidas()).toHaveLength(1);
    expect(propostasPedidas()[0]?.getAll("saidas")).toEqual(["21", "22", "23"]);
    expect(
      screen.getAllByText(/Proposto pelo Mii: o feito há mais tempo/),
    ).toHaveLength(2);
    expect(pedidosDe("/api/campo/atribuicoes")).toHaveLength(0);
  });

  it("Preencher usa a casa que o Calendário escolheu para o domingo 2", async () => {
    diasDoCampo = [DOMINGO];
    escala = [{ data: "2026-10-11", posicao: 2, dirigente_id: null, saida_id: 24 }];
    abrir();
    const usuario = userEvent.setup();
    await screen.findByText("Saída: Casa B");
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await screen.findByText(/Preenchi domingo 1 e domingo 2/);
    expect(propostasPedidas()[0]?.getAll("saidas")).toEqual(["22", "24"]);
  });

  it("Preencher refaz as propostas do Mii e só reserva o que o dono escolheu", async () => {
    diasDoCampo = [SABADO, DOMINGO];
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Território de sábado"),
      "Território 7",
    );
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await screen.findByText(/Preenchi domingo 1 e domingo 2/);
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await vi.waitFor(() => expect(propostasPedidas()).toHaveLength(2));
    const segunda = propostasPedidas()[1];
    // As propostas do primeiro Preencher voltam a ser pedidas; só o do dono fica.
    expect(segunda?.getAll("saidas")).toEqual(["22", "23"]);
    expect(segunda?.getAll("reservados")).toEqual(["2"]);
  });

  it("Preencher mantém o que o dono já escolheu e o reserva", async () => {
    diasDoCampo = [SABADO, QUARTA_FIXA];
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Território de sábado"),
      "Território 7",
    );
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));

    await screen.findByText(/Preenchi quarta\./);
    const pedido = propostasPedidas()[0];
    expect(pedido?.getAll("saidas")).toEqual(["20"]);
    expect(pedido?.getAll("reservados")).toEqual(["2"]);
    // O do sábado continua sendo o do dono.
    expect(screen.getByText("Escolhido por você")).toBeInTheDocument();
  });

  it("Preencher sem saída vazia avisa e não pede nada ao servidor", async () => {
    campo = COM_ATRIBUICAO;
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Preencher" }));
    expect(
      await screen.findByText(
        "Nenhuma saída vazia: o território fica com a saída até terminar.",
      ),
    ).toBeInTheDocument();
    expect(propostasPedidas()).toHaveLength(0);
  });

  it("Preencher sem território livre diz para quais saídas faltou", async () => {
    diasDoCampo = [QUARTA_FIXA, SABADO];
    respostaDasPropostas = (url) =>
      json({
        propostas: url.searchParams.getAll("saidas").map((id, i) => ({
          saida_id: Number(id),
          territorio_id: i === 0 ? 2 : null,
          motivo: i === 0 ? "fila" : "sem_livre",
        })),
      });
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Preencher" }));
    expect(
      await screen.findByText(/Sem território livre para sábado\./),
    ).toBeInTheDocument();
  });

  it("Preencher que falha mostra o erro", async () => {
    diasDoCampo = [SABADO];
    respostaDasPropostas = () => json({ detail: "x" }, 500);
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Preencher" }));
    expect(
      await screen.findByText("Não foi possível propor os territórios."),
    ).toBeInTheDocument();
  });

  it("Salvar semana grava os rascunhos na ordem da semana, com a saída, e mostra os avisos", async () => {
    diasDoCampo = [SABADO, DOMINGO];
    avisosDaAtribuicao = (corpo) => (corpo?.saida_id === 21 ? ["com_outro"] : []);
    abrir();
    const usuario = userEvent.setup();
    // Escolhidos fora de ordem: o domingo 2 primeiro.
    await usuario.selectOptions(
      await screen.findByLabelText("Território de domingo 2"),
      "Território 3",
    );
    await usuario.selectOptions(
      screen.getByLabelText("Território de sábado"),
      "Território 7",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));

    expect(
      await screen.findByText(/Semana salva: sábado e domingo 2\./),
    ).toBeInTheDocument();
    const saidasGravadas = pedidosDe("/api/campo/atribuicoes").map(
      (p) => p.corpo?.saida_id,
    );
    expect(saidasGravadas).toEqual([21, 23]);
    // O servidor avisou do sábado, e o aviso não impediu de gravar.
    expect(
      screen.getByText("Este território está em mãos em outra saída."),
    ).toBeInTheDocument();
    expect(screen.getByText("Tudo salvo")).toBeInTheDocument();
  });

  it("o que o Mii propôs não vem com o aviso de fora da ordem ao salvar", async () => {
    diasDoCampo = [SABADO];
    // O servidor compara com o que a saída sozinha receberia, e diz "fora da ordem".
    avisosDaAtribuicao = () => ["fora_da_ordem"];
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Preencher" }));
    await screen.findByText(/Proposto pelo Mii/);
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    await screen.findByText(/Semana salva: sábado\./);
    expect(screen.queryByText(/O Mii proporia outro território/)).toBeNull();
  });

  it("o que o dono escolheu na mão continua levando o aviso de fora da ordem", async () => {
    diasDoCampo = [SABADO];
    avisosDaAtribuicao = () => ["fora_da_ordem"];
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Território de sábado"),
      "Território 7",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(
      await screen.findByText(/O Mii proporia outro território/),
    ).toBeInTheDocument();
  });

  it("o aviso de um salvamento não fica depois que a saída muda", async () => {
    // A quarta tem o território 1; o dono o troca pelo 2, e o servidor avisa.
    campo = COM_ATRIBUICAO;
    avisosDaAtribuicao = () => ["com_outro"];
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Território de quarta"),
      "Território 7",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(
      await screen.findByText("Este território está em mãos em outra saída."),
    ).toBeInTheDocument();

    // A saída volta para a fila no fechamento e fica vazia: o aviso do território de
    // antes não é mais verdade.
    await usuario.click(await screen.findByRole("button", { name: "Fechar a semana" }));
    await usuario.click(screen.getByLabelText(/^Volta para a fila/));
    await usuario.click(screen.getByRole("button", { name: "Confirmar o fechamento" }));
    await screen.findByText(/Semana de .* fechada/);
    expect(
      screen.queryByText("Este território está em mãos em outra saída."),
    ).toBeNull();
  });

  it("sem rascunho, Salvar semana fica sem efeito e diz por quê", async () => {
    diasDoCampo = [SABADO];
    abrir();
    const usuario = userEvent.setup();
    const botao = await screen.findByRole("button", { name: "Salvar semana" });
    expect(botao).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Nada para salvar")).toBeInTheDocument();
    await usuario.click(botao);
    expect(pedidosDe("/api/campo/atribuicoes")).toHaveLength(0);
  });

  it("voltar ao território que a saída já tem não é uma mudança", async () => {
    campo = COM_ATRIBUICAO;
    abrir();
    const usuario = userEvent.setup();
    const quarta = await screen.findByLabelText("Território de quarta");
    await usuario.selectOptions(quarta, "Território 7");
    expect(screen.getByText("Escolhido por você")).toBeInTheDocument();
    expect(screen.queryByText("Nada para salvar")).toBeNull();

    await usuario.selectOptions(quarta, "Território 3");
    expect(screen.queryByText("Escolhido por você")).toBeNull();
    expect(screen.getByText("Em mãos")).toBeInTheDocument();
    expect(screen.getByText("Nada para salvar")).toBeInTheDocument();
  });

  it("quem só consulta vê a semana e nenhum controle", async () => {
    campo = COM_ATRIBUICAO;
    render(
      <MemoryRouter>
        <Campo podeAlterar={false} />
      </MemoryRouter>,
    );
    expect(
      await screen.findByText("Território 3", { selector: "p" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preencher" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Salvar semana" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Terminou/ })).toBeNull();
    expect(screen.queryByLabelText("Território de quarta")).toBeNull();
  });
});

describe("a tela Território, numa tela só", () => {
  it("a fila, a semana, a mensagem e o registro ficam na mesma tela; o relatório e o calendário são outras abas", async () => {
    abrir();
    await screen.findByRole("heading", { name: "Semana do campo" });
    const abas = within(screen.getByRole("navigation", { name: "Território" }));
    expect(abas.getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Fila",
      "Relatório",
      "Calendário",
    ]);
    expect(
      screen.getByRole("heading", { name: "Mensagem de segunda" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Registrar território feito")).toBeInTheDocument();
  });

  it("o registro de um território feito começa recolhido", async () => {
    abrir();
    await screen.findByRole("heading", { name: "Semana do campo" });
    const resumo = screen.getByText("Registrar território feito");
    expect(resumo.closest("details")).not.toHaveAttribute("open");
    await userEvent.setup().click(resumo);
    expect(resumo.closest("details")).toHaveAttribute("open");
    expect(screen.getByLabelText("Quem fez")).toBeVisible();
  });

  it("quem só consulta não vê o registro de um território feito, mas vê a mensagem", async () => {
    render(
      <MemoryRouter>
        <Campo podeAlterar={false} />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole("heading", { name: "Mensagem de segunda" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Registrar território feito")).toBeNull();
  });

  it("registrar um feito pelo formulário avisa para usar o Preencher nas saídas vazias", async () => {
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByText("Registrar território feito"));
    await usuario.selectOptions(
      screen.getByLabelText("Território", { selector: "#feito-territorio" }),
      "Território 7",
    );
    await usuario.selectOptions(screen.getByLabelText("Quem fez"), "Irmão Alfa");
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));
    expect(
      await screen.findByText(/Use Preencher na semana do campo/),
    ).toBeInTheDocument();
  });
});

describe("o dia em que o dirigente pega o território", () => {
  // Hoje é quarta (2026-10-07): o sábado seguinte é 2026-10-10.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ao salvar, o dia é o do lugar na semana mostrada, sem campo para mudar", async () => {
    // A semana é a do dia 5: o sábado dela é 2026-10-10.
    diasDoCampo = [SABADO];
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Preencher" }));
    expect(screen.queryByLabelText(/Pegou em/)).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(pedidosDe("/api/campo/atribuicoes")[0]?.corpo).toMatchObject({
      saida_id: 21,
      data: "2026-10-10",
    });
  });

  it("a tela abre na semana de hoje, e as setas andam de sete em sete dias", async () => {
    diasDoCampo = [SABADO];
    // A semana seguinte só se mostra com a de hoje fechada.
    fechadas = ["2026-10-05"];
    abrir();
    const usuario = userEvent.setup();
    expect(await screen.findByText("Semana do dia 05/10/2026")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Próxima semana" }));
    expect(screen.getByText("Semana do dia 12/10/2026")).toBeInTheDocument();
    await usuario.click(await screen.findByRole("button", { name: "Preencher" }));
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(pedidosDe("/api/campo/atribuicoes")[0]?.corpo).toMatchObject({
      data: "2026-10-17",
    });
    await usuario.click(screen.getByRole("button", { name: "Semana anterior" }));
    await usuario.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(screen.getByText("Semana do dia 28/09/2026")).toBeInTheDocument();
  });

  it("o formulário de território feito manda o dia em que pegou e o dia em que entregou", async () => {
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByText("Registrar território feito"));
    await usuario.selectOptions(
      screen.getByLabelText("Território", { selector: "#feito-territorio" }),
      "2",
    );
    await usuario.selectOptions(screen.getByLabelText("Quem fez"), "10");
    fireEvent.change(screen.getByLabelText(/Dia em que pegou/), {
      target: { value: "2026-10-02" },
    });
    fireEvent.change(screen.getByLabelText("Dia em que entregou"), {
      target: { value: "2026-10-05" },
    });
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      territorio_id: 2,
      dirigente_id: 10,
      pegou: "2026-10-02",
      data: "2026-10-05",
    });
  });

  it("o formulário não envia quando pegou depois de entregar", async () => {
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByText("Registrar território feito"));
    await usuario.selectOptions(
      screen.getByLabelText("Território", { selector: "#feito-territorio" }),
      "2",
    );
    await usuario.selectOptions(screen.getByLabelText("Quem fez"), "10");
    fireEvent.change(screen.getByLabelText(/Dia em que pegou/), {
      target: { value: "2026-10-09" },
    });
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(0);
    expect(await screen.findByText(/não pode vir depois/)).toBeInTheDocument();
  });
});

describe("o fim de semana com mais de um território, e a saída que não acontece", () => {
  // Hoje é quarta (2026-10-07): o sábado seguinte é 2026-10-10 e o domingo, 2026-10-11.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
    diasDoCampo = [QUARTA_FIXA, SABADO];
    // Mais territórios para propor ao sábado.
    respostaDasPropostas = (url) => {
      const ids = [2, 1];
      const pedidas = url.searchParams.getAll("saidas").map(Number);
      return json({
        propostas: pedidas.map((id, i) => ({
          saida_id: id,
          territorio_id: ids[i] ?? null,
          motivo: "fila",
        })),
      });
    };
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('"Quantos territórios" só aparece nos dias sem dirigente fixo', async () => {
    abrir();
    expect(
      await screen.findByLabelText(/Quantos territórios \(sábado\)/),
    ).toBeVisible();
    expect(screen.queryByLabelText(/Quantos territórios \(quarta\)/)).toBeNull();
  });

  it("digitar a quantidade substitui o valor inicial e os botões ajustam o total", async () => {
    diasDoCampo = [SABADO];
    abrir();
    const usuario = userEvent.setup();
    const quantos = await screen.findByLabelText(/Quantos territórios \(sábado\)/);
    await usuario.click(quantos);
    await usuario.keyboard("2");
    expect(quantos).toHaveValue("2");
    expect(screen.getByLabelText("Território 2 de sábado")).toBeVisible();

    await usuario.click(
      screen.getByRole("button", {
        name: "Aumentar quantidade de territórios de sábado",
      }),
    );
    expect(quantos).toHaveValue("3");
    expect(screen.getByLabelText("Território 3 de sábado")).toBeVisible();
  });

  it("com quantos = 2, o sábado mostra duas vagas e o Preencher pede a saída duas vezes", async () => {
    diasDoCampo = [SABADO];
    abrir();
    const usuario = userEvent.setup();
    const quantos = await screen.findByLabelText(/Quantos territórios \(sábado\)/);
    fireEvent.change(quantos, { target: { value: "2" } });
    expect(screen.getByLabelText("Território 1 de sábado")).toBeVisible();
    expect(screen.getByLabelText("Território 2 de sábado")).toBeVisible();
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await screen.findAllByText(/Proposto pelo Mii/);
    expect(propostasPedidas().at(-1)?.getAll("saidas")).toEqual(["21", "21"]);
    expect(screen.getByLabelText("Território 1 de sábado")).toHaveValue("2");
    expect(screen.getByLabelText("Território 2 de sábado")).toHaveValue("1");
  });

  it("salvar manda acrescentar nas vagas novas, na data do sábado", async () => {
    diasDoCampo = [SABADO];
    abrir();
    const usuario = userEvent.setup();
    fireEvent.change(await screen.findByLabelText(/Quantos territórios \(sábado\)/), {
      target: { value: "2" },
    });
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await screen.findAllByText(/Proposto pelo Mii/);
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    const sabado = pedidosDe("/api/campo/atribuicoes").filter(
      (p) => p.corpo?.saida_id === 21,
    );
    expect(sabado).toHaveLength(2);
    expect(sabado.every((p) => p.corpo?.acrescentar === true)).toBe(true);
    expect(sabado.every((p) => p.corpo?.data === "2026-10-10")).toBe(true);
    // Salvos, os dois estão em mãos.
    expect(await screen.findAllByText("Em mãos")).toHaveLength(2);
  });

  it("trocar o território de uma vaga em mãos manda no_lugar_de, só dela", async () => {
    diasDoCampo = [SABADO];
    campo = {
      ...SEM_NADA,
      atribuicoes: [atribuicao(1, 6, 1, 21, 701), atribuicao(2, 6, 1, 21, 702)],
    };
    abrir();
    const usuario = userEvent.setup();
    // O 7 (id 2) está em mãos na vaga 2; trocá-lo pelo 3 (id 1) muda só ela.
    await usuario.selectOptions(
      await screen.findByLabelText("Território 2 de sábado"),
      "Território 3",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    const gravados = pedidosDe("/api/campo/atribuicoes");
    expect(gravados).toHaveLength(1);
    expect(gravados[0]?.corpo).toMatchObject({ no_lugar_de: 702, territorio_id: 1 });
    expect(gravados[0]?.corpo).not.toHaveProperty("acrescentar");
  });

  it("a saída marcada como sem saída no Calendário fica de fora do Preencher", async () => {
    campo = { ...SEM_NADA, sem_saida: [{ data: "2026-10-10", posicao: 1 }] };
    abrir();
    const usuario = userEvent.setup();
    expect(await screen.findByText("Sem saída em 10/10/2026")).toBeVisible();
    expect(screen.queryByLabelText(/Território de sábado/)).toBeNull();
    // A marca não se muda aqui: o cartão manda para o Calendário.
    expect(screen.queryByRole("button", { name: /saída nesta semana/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Vai ter saída/ })).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    // Só a quarta, que tem saída, entrou no pedido.
    const pedido = propostasPedidas().at(-1);
    expect(pedido?.getAll("saidas")).toEqual(["20"]);
  });

  it("quem só consulta não vê o quantos", async () => {
    abrir(false);
    await screen.findByText("Semana do campo");
    expect(screen.queryByLabelText(/Quantos territórios \(/)).toBeNull();
  });
});

describe("a semana seguinte só depois de fechar a atual", () => {
  // Hoje é quarta (2026-10-07): a semana de hoje é a do dia 5.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("a seta da próxima semana fica parada até a semana de hoje ser fechada", async () => {
    abrir();
    const proxima = await screen.findByRole("button", { name: "Próxima semana" });
    expect(proxima).toBeDisabled();
    expect(
      screen.getByText(/A semana seguinte só aparece depois de fechar esta/),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Semana anterior" })).toBeEnabled();
  });

  it("fechada a semana de hoje, a seguinte se mostra", async () => {
    fechadas = ["2026-10-05"];
    abrir();
    const usuario = userEvent.setup();
    const proxima = await screen.findByRole("button", { name: "Próxima semana" });
    await vi.waitFor(() => expect(proxima).toBeEnabled());
    expect(screen.queryByText(/só aparece depois de fechar esta/)).toBeNull();
    await usuario.click(proxima);
    expect(screen.getByText("Semana do dia 12/10/2026")).toBeInTheDocument();
    // E a seguinte a essa, sem fechar a do dia 12, volta a ficar parada.
    expect(screen.getByRole("button", { name: "Próxima semana" })).toBeDisabled();
  });

  it("as semanas que já passaram andam livremente, mesmo sem terem sido fechadas", async () => {
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Semana anterior" }));
    await usuario.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(screen.getByText("Semana do dia 21/09/2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Próxima semana" })).toBeEnabled();
    await usuario.click(screen.getByRole("button", { name: "Próxima semana" }));
    await usuario.click(screen.getByRole("button", { name: "Próxima semana" }));
    expect(screen.getByText("Semana do dia 05/10/2026")).toBeInTheDocument();
  });

  it("a semana de visita passa livre, mesmo sem fechar a atual", async () => {
    semanasDeVisita = ["2026-10-12"];
    abrir();
    const proxima = await screen.findByRole("button", { name: "Próxima semana" });
    await vi.waitFor(() => expect(proxima).toBeEnabled());
    expect(screen.queryByText(/só aparece depois de fechar esta/)).toBeNull();
  });

  it("uma visita só na outra semana não libera a seguinte à visita", async () => {
    semanasDeVisita = ["2026-10-19"];
    abrir();
    await screen.findByRole("button", { name: "Próxima semana" });
    await vi.waitFor(() =>
      expect(screen.getByRole("button", { name: "Próxima semana" })).toBeDisabled(),
    );
  });
});

describe("a semana da visita, desde o evento (antes de a visita ligar)", () => {
  // Hoje é quarta (2026-10-07): a semana da visita é a do dia 12, marcada em Eventos.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
    semanasDeVisita = ["2026-10-12"];
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function paraAVisita() {
    abrir();
    const usuario = userEvent.setup();
    const proxima = await screen.findByRole("button", { name: "Próxima semana" });
    await vi.waitFor(() => expect(proxima).toBeEnabled());
    await usuario.click(proxima);
    await screen.findByText("Semana do dia 12/10/2026");
    return usuario;
  }

  it("terça segue normal e a visita deixa quarta a domingo para escolha manual", async () => {
    diasDoCampo = [TERCA_FIXA, QUARTA_FIXA, SABADO, DOMINGO];
    saidas = [saida(19, 2, 1, "Terça", "todos_menos", []), ...SAIDAS];
    campo = {
      ...SEM_NADA,
      superintendente: { id: 99, nome: "Irmão Superintendente" },
    };
    await paraAVisita();
    expect(
      await screen.findByLabelText(/Quantos territórios \(quarta\)/),
    ).toBeVisible();
    expect(screen.getByLabelText(/Quantos territórios \(sábado\)/)).toBeVisible();
    expect(screen.getByText("Dirigentes: Irmão Alfa e Irmão Beta")).toBeVisible();
    expect(
      screen.getAllByText("Dirigente: Irmão Superintendente").length,
    ).toBeGreaterThan(0);
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await vi.waitFor(() => expect(propostasPedidas()).toHaveLength(1));
    expect(propostasPedidas()[0]?.getAll("saidas")).toEqual(["19"]);
  });

  it("fechar a semana antes dela não propõe território novo, e a semana seguinte é a da visita", async () => {
    campo = COM_ATRIBUICAO;
    respostaDoFeito = () => {
      campo = { ...campo, atribuicoes: [] };
      return json({ precisam_de_territorio: [] }, 201);
    };
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Fechar a semana" }));
    expect(screen.getByText(/Na semana seguinte, terça segue normal/)).toBeVisible();
    await usuario.click(screen.getByLabelText(/^Terminou/));
    await usuario.selectOptions(
      screen.getByLabelText(/Dia em que terminou/),
      "2026-10-07",
    );
    await usuario.click(screen.getByRole("button", { name: "Confirmar o fechamento" }));

    expect(await screen.findByText("Semana do dia 12/10/2026")).toBeInTheDocument();
    expect(
      await screen.findByText("Semana de 05/10/2026 fechada: 1 terminou."),
    ).toBeInTheDocument();
    // Nada foi proposto, e nenhum rascunho apareceu.
    expect(propostasPedidas()).toHaveLength(0);
    expect(screen.queryByText(/Proposto pelo Mii/)).toBeNull();
  });

  it("fechar a semana da visita antes de a visita ligar: sem Continua, só terminou ou volta para a fila", async () => {
    // A semana do dia 12 é a da visita (Eventos), mas a visita só liga na segunda.
    campo = {
      ...SEM_NADA,
      superintendente: { id: 99, nome: "Irmão Superintendente" },
      atribuicoes: [
        { ...atribuicao(1, 6, 1, 21, 701), inicio: "2026-10-12" },
        { ...atribuicao(2, 7, 1, 22, 702), inicio: "2026-10-12" },
      ],
    };
    diasDoCampo = [SABADO, DOMINGO];
    const usuario = await paraAVisita();
    await usuario.click(screen.getByRole("button", { name: "Fechar a semana" }));
    expect(screen.queryByLabelText(/^Continua/)).toBeNull();
    expect(screen.getByText(/visita acaba com a semana/)).toBeVisible();
    for (const r of screen.getAllByLabelText(/^Volta para a fila/)) {
      expect(r).toBeChecked();
    }
    // Terminou do primeiro: dirige o superintendente, sem perguntar; o outro volta.
    await usuario.click(screen.getAllByLabelText(/^Terminou/)[0] as HTMLElement);
    expect(screen.queryByLabelText(/Quem dirigiu/)).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Confirmar o fechamento" }));

    await screen.findByText("Semana do dia 19/10/2026");
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      territorio_id: 1,
      dirigente_id: 99,
      atribuicao_id: 701,
    });
    expect(
      pedidos.filter((p) => p.caminho.endsWith("/liberar")).map((p) => p.caminho),
    ).toEqual(["/api/campo/atribuicoes/702/liberar"]);
    // A visita ainda não ligou: não há o que encerrar, mas o que esperava por ela volta.
    expect(pedidosDe("/api/campo/visita/encerrar")).toHaveLength(0);
    expect(pedidosDe("/api/campo/pausadas/retomar")).toHaveLength(1);
    expect(
      pedidos.some((p) => p.caminho === "/api/campo/semanas-fechadas/2026-10-12"),
    ).toBe(true);
  });

  it("antes da visita, Continua diz que o território volta depois dela", async () => {
    campo = COM_ATRIBUICAO;
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Fechar a semana" }));
    expect(screen.getByLabelText(/^Continua \(depois da visita\)/)).toBeChecked();
    expect(
      screen.getByText(
        /terça segue em mãos normalmente; de quarta a domingo fica pausado durante a visita/,
      ),
    ).toBeVisible();
    await usuario.click(screen.getByRole("button", { name: "Confirmar o fechamento" }));
    await screen.findByText("Semana do dia 12/10/2026");
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(0);
    expect(propostasPedidas()).toHaveLength(0);
    // O que continua sai da semana da visita já: fica pausado, e volta depois dela.
    expect(
      pedidos.filter((p) => p.caminho.endsWith("/pausar")).map((p) => p.caminho),
    ).toEqual(["/api/campo/atribuicoes/1031/pausar"]);
  });

  it("a semana da visita não mostra o que já estava em mãos antes dela", async () => {
    diasDoCampo = [QUARTA_FIXA, SABADO];
    campo = {
      ...SEM_NADA,
      atribuicoes: [
        // Veio da semana anterior: espera pela visita, e volta na semana depois dela.
        atribuicao(1, 3, 1, 20),
        // Já é da visita.
        { ...atribuicao(2, 6, 1, 21), inicio: "2026-10-12" },
      ],
    };
    await paraAVisita();
    expect(await screen.findByLabelText("Território de sábado")).toHaveValue("2");
    expect(screen.getByLabelText("Território de quarta")).toHaveValue("");
    expect(screen.getAllByText("Em mãos")).toHaveLength(1);
  });
});

describe("o que cada resposta do fechamento quer dizer", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("explica que Volta para a fila é o que não foi feito, e onde registrar outro território", async () => {
    campo = COM_ATRIBUICAO;
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Fechar a semana" }));
    expect(screen.getByLabelText(/^Volta para a fila \(não foi feito\)/)).toBeVisible();
    expect(
      screen.getByText(
        /não foi feito \(por exemplo, a saída trabalhou outro território\)/,
      ),
    ).toBeVisible();
    expect(
      screen.getByText(/Registrar território feito/, { selector: "li" }),
    ).toBeVisible();
    expect(
      screen.getByText(/não aparece no Relatório e a posição dele na fila não muda/),
    ).toBeVisible();
  });

  it("o que só começa depois da semana (a visita preenchida antes) não entra no fechamento", async () => {
    diasDoCampo = [QUARTA_FIXA, SABADO];
    campo = {
      ...SEM_NADA,
      atribuicoes: [
        atribuicao(1, 3, 1, 20),
        { ...atribuicao(2, 6, 1, 21), inicio: "2026-10-13" },
      ],
    };
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Fechar a semana" }));
    expect(screen.getAllByLabelText(/^Continua/)).toHaveLength(1);
    expect(screen.getByLabelText(/^Continua/)).toBeVisible();
    expect(screen.queryByText(/Território 7, sábado/)).toBeNull();
  });
});

describe("o aviso de semana já fechada", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("uma semana fechada traz o aviso, com o caminho para corrigir um feito", async () => {
    fechadas = ["2026-10-05"];
    abrir();
    expect(await screen.findByText("Esta semana já foi fechada.")).toBeVisible();
    const cartao = screen.getByLabelText("Semana fechada");
    expect(within(cartao).getByRole("link", { name: "Relatório" })).toHaveAttribute(
      "href",
      "/territorio/relatorio",
    );
  });

  it("na semana fechada não há como salvar, preencher nem fechar de novo", async () => {
    fechadas = ["2026-10-05"];
    abrir();
    await screen.findByText("Esta semana já foi fechada.");

    expect(screen.queryByRole("button", { name: "Salvar semana" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Preencher" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Fechar a semana" })).toBeNull();
  });

  it("com território da semana ainda em mãos, o aviso da semana fechada traz o Corrigir o fechamento", async () => {
    fechadas = ["2026-10-05"];
    campo = COM_ATRIBUICAO;
    abrir();
    await screen.findByText("Esta semana já foi fechada.");
    // Um cartão só: o aviso e a correção juntos.
    const cartao = screen.getByLabelText("Semana fechada");
    expect(
      within(cartao).getByRole("button", { name: "Corrigir o fechamento" }),
    ).toBeVisible();
  });

  it("a semana aberta continua com os três (o controle do teste de cima)", async () => {
    abrir();
    await screen.findByText("Semana do campo");

    expect(
      await screen.findByRole("heading", { name: "Fechar a semana" }),
    ).toBeVisible();
  });

  it("uma semana ainda aberta não traz o aviso", async () => {
    abrir();
    await screen.findByText("Semana do campo");
    expect(screen.queryByText("Esta semana já foi fechada.")).toBeNull();
  });

  it("o aviso é da semana mostrada: vale na fechada, e some na seguinte", async () => {
    fechadas = ["2026-10-05"];
    abrir();
    const usuario = userEvent.setup();
    await screen.findByText("Esta semana já foi fechada.");
    const proxima = screen.getByRole("button", { name: "Próxima semana" });
    await vi.waitFor(() => expect(proxima).toBeEnabled());
    await usuario.click(proxima);
    await screen.findByText("Semana do dia 12/10/2026");
    expect(screen.queryByText("Esta semana já foi fechada.")).toBeNull();
  });

  it("quem só consulta também vê o aviso", async () => {
    fechadas = ["2026-10-05"];
    campo = COM_ATRIBUICAO;
    abrir(false);
    expect(await screen.findByText("Esta semana já foi fechada.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Corrigir o fechamento" })).toBeNull();
  });
});
