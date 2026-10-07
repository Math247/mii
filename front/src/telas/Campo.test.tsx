import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Campo } from "./Campo";

type Pedido = { metodo: string; caminho: string; corpo?: Record<string, unknown> };
type Dia = { dia_da_semana: number; ativo: boolean; dirigentes: number[] };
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

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

const QUARTA_FIXA: Dia = { dia_da_semana: 3, ativo: true, dirigentes: [10] };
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
      if (caminho === "/api/campo") return json(campo);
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

describe("terminar um território", () => {
  it("registra o feito e deixa o próximo como rascunho, sem devolver o entregue", async () => {
    campo = COM_ATRIBUICAO;
    respostaDoFeito = () => {
      campo = { ...campo, atribuicoes: [] };
      return json(
        { precisam_de_territorio: [{ dirigente_id: null, dia_da_semana: 3 }] },
        201,
      );
    };
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));

    const feito = pedidosDe("/api/campo/feitos")[0];
    expect(feito?.corpo).toMatchObject({
      territorio_id: 1,
      dirigente_id: 10,
      saida_id: 20,
    });

    // O próximo vem como rascunho, e nada foi gravado ainda.
    expect(await screen.findByText(/Proposto pelo Mii/)).toBeInTheDocument();
    expect(pedidosDe("/api/campo/atribuicoes")).toHaveLength(0);
    // O território entregue vai como excluído da proposta.
    const pedida = propostasPedidas()[0];
    expect(pedida?.getAll("saidas")).toEqual(["20"]);
    expect(pedida?.getAll("excluidos")).toEqual(["1"]);

    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    const gravado = pedidosDe("/api/campo/atribuicoes")[0];
    expect(gravado?.corpo).toMatchObject({ saida_id: 20, territorio_id: 2 });
    // O território é da saída: o dirigente nem viaja no pedido.
    expect(gravado?.corpo).not.toHaveProperty("dirigente_id");
  });

  it("no sábado, quem terminou o território é dito ao terminar", async () => {
    diasDoCampo = [SABADO];
    campo = { ...SEM_NADA, atribuicoes: [atribuicao(1, 6, 1, 21)] };
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));
    // Sem dizer quem dirigiu, nada é registrado.
    expect(await screen.findByText("Escolha quem dirigiu.")).toBeInTheDocument();
    expect(pedidosDe("/api/campo/feitos")).toHaveLength(0);

    await usuario.selectOptions(screen.getByLabelText(/Quem dirigiu/), "Irmão Beta");
    await usuario.click(screen.getByRole("button", { name: /Terminou/ }));
    const feito = pedidosDe("/api/campo/feitos")[0];
    expect(feito?.corpo).toMatchObject({ territorio_id: 1, dirigente_id: 11 });
  });

  it("na quarta, com dirigente fixo, não pergunta quem dirigiu", async () => {
    campo = COM_ATRIBUICAO;
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));
    expect(screen.queryByLabelText(/Quem dirigiu/)).toBeNull();
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      territorio_id: 1,
      dirigente_id: 10,
    });
  });

  it("no domingo, termina a saída certa e só ela fica para propor", async () => {
    diasDoCampo = [DOMINGO];
    campo = {
      ...SEM_NADA,
      atribuicoes: [atribuicao(2, 7, 1, 22), atribuicao(1, 7, 2, 23)],
    };
    respostaDoFeito = () => {
      campo = { ...campo, atribuicoes: [atribuicao(2, 7, 1, 22)] };
      return json(
        { precisam_de_territorio: [{ dirigente_id: null, dia_da_semana: 7 }] },
        201,
      );
    };
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText(/Quem dirigiu: Território 3, domingo 2/),
      "Irmão Beta",
    );
    await usuario.click(
      screen.getByRole("button", { name: /Terminou Território 3, domingo 2/ }),
    );
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      territorio_id: 1,
      saida_id: 23,
    });
    await screen.findByText(/Proposto pelo Mii/);
    // Só a saída 2 ficou vazia: é a única que se pede.
    expect(propostasPedidas()[0]?.getAll("saidas")).toEqual(["23"]);
  });

  it("no domingo, terminar a saída 1 não propõe nada para a saída 2, que já estava vazia", async () => {
    diasDoCampo = [DOMINGO];
    campo = { ...SEM_NADA, atribuicoes: [atribuicao(2, 7, 1, 22)] };
    respostaDoFeito = () => {
      campo = { ...campo, atribuicoes: [] };
      return json(
        { precisam_de_territorio: [{ dirigente_id: null, dia_da_semana: 7 }] },
        201,
      );
    };
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText(/Quem dirigiu: Território 7, domingo 1/),
      "Irmão Beta",
    );
    await usuario.click(
      screen.getByRole("button", { name: /Terminou Território 7, domingo 1/ }),
    );
    await screen.findByText(/Proposto pelo Mii/);
    // Só a saída 1 foi pedida, e só ela tem proposta: a saída 2 fica como estava.
    expect(propostasPedidas()[0]?.getAll("saidas")).toEqual(["22"]);
    expect(screen.getAllByText(/Proposto pelo Mii/)).toHaveLength(1);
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

  it("o Terminou começa no dia do lugar na semana mostrada, e não em hoje", async () => {
    // Hoje é quarta (2026-10-07), e a semana é a do dia 5. O território da terça
    // começa em terça 6; o da quarta, em quarta 7.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
    try {
      diasDoCampo = [{ dia_da_semana: 2, ativo: true, dirigentes: [10] }, QUARTA_FIXA];
      saidas = [saida(19, 2, 1, "Terça", "todos_menos", []), ...SAIDAS];
      campo = {
        ...SEM_NADA,
        atribuicoes: [atribuicao(1, 2, 1, 19), atribuicao(2, 3, 1, 20)],
      };
      abrir();
      expect(
        await screen.findByLabelText(/Dia em que terminou: Território 3, terça/),
      ).toHaveValue("2026-10-06");
      expect(
        screen.getByLabelText(/Dia em que terminou: Território 7, quarta/),
      ).toHaveValue("2026-10-07");
    } finally {
      vi.useRealTimers();
    }
  });

  it("se a data cai em outro dia da semana, explica em vez do erro genérico", async () => {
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
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));
    expect(
      await screen.findByText(/A data cai em outro dia da semana/),
    ).toBeInTheDocument();
    expect(screen.queryByText("Não foi possível registrar.")).toBeNull();
  });

  it("um território já registrado na data é recusado com a palavra certa", async () => {
    campo = COM_ATRIBUICAO;
    respostaDoFeito = () => json({ detail: "ja_feito" }, 409);
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));
    expect(
      await screen.findByText("Este território já foi registrado nesta data."),
    ).toBeInTheDocument();
  });
});

describe("a semana do campo", () => {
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

  it("o domingo tem dois cartões, e a saída 2 deixa escolher a casa", async () => {
    diasDoCampo = [DOMINGO];
    abrir();
    expect(
      await screen.findByRole("heading", { name: "Domingo 1" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Domingo 2" })).toBeInTheDocument();
    // Só a saída 2 tem mais de uma opção.
    const casa = screen.getByLabelText("Saída de domingo 2");
    expect(
      within(casa)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Casa A", "Casa B"]);
    expect(screen.queryByLabelText("Saída de domingo 1")).toBeNull();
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

  it("Preencher usa a casa que o dono escolheu para o domingo 2", async () => {
    diasDoCampo = [DOMINGO];
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Saída de domingo 2"),
      "Casa B",
    );
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await screen.findByText(/Preenchi domingo 1 e domingo 2/);
    expect(propostasPedidas()[0]?.getAll("saidas")).toEqual(["22", "24"]);
  });

  it("trocar a casa de uma proposta do Mii propõe de novo para a casa escolhida", async () => {
    diasDoCampo = [DOMINGO];
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Preencher" }));
    await screen.findByText(/Preenchi domingo 1 e domingo 2/);
    // A proposta saiu para a Casa A (a primeira). Trocar para a Casa B refaz.
    await usuario.selectOptions(screen.getByLabelText("Saída de domingo 2"), "Casa B");
    await vi.waitFor(() => expect(propostasPedidas()).toHaveLength(2));
    expect(propostasPedidas()[1]?.getAll("saidas")).toEqual(["24"]);
    // A nova proposta é do Mii, e não uma escolha do dono nem um território de fora.
    expect(screen.getAllByText(/Proposto pelo Mii/)).toHaveLength(2);
    // O território novo é o que a Casa B usa (o 7), e não o da Casa A (o 3).
    expect(screen.getByLabelText("Território de domingo 2")).toHaveValue("2");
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

    // A saída termina e fica vazia: o aviso do território de antes não é mais verdade.
    respostaDoFeito = () => {
      campo = { ...campo, atribuicoes: [] };
      return json(
        { precisam_de_territorio: [{ dirigente_id: null, dia_da_semana: 3 }] },
        201,
      );
    };
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));
    await screen.findByText(/Proposto pelo Mii/);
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

  it("trocar a casa com território em mãos vira rascunho e grava a outra saída", async () => {
    diasDoCampo = [DOMINGO];
    campo = { ...SEM_NADA, atribuicoes: [atribuicao(1, 7, 2, 23)] };
    abrir();
    const usuario = userEvent.setup();
    const casa = await screen.findByLabelText("Saída de domingo 2");
    expect(casa).toHaveValue("23");
    await usuario.selectOptions(casa, "Casa B");
    expect(screen.getByText("Escolhido por você")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    await screen.findByText(/Semana salva: domingo 2\./);
    expect(pedidosDe("/api/campo/atribuicoes")[0]?.corpo).toMatchObject({
      saida_id: 24,
      territorio_id: 1,
    });
  });

  it("um cartão com rascunho não mostra o Terminou: o salvo ainda não é o que vale", async () => {
    campo = COM_ATRIBUICAO;
    abrir();
    const usuario = userEvent.setup();
    expect(await screen.findByRole("button", { name: /Terminou/ })).toBeInTheDocument();
    await usuario.selectOptions(
      screen.getByLabelText("Território de quarta"),
      "Território 7",
    );
    expect(screen.queryByRole("button", { name: /Terminou/ })).toBeNull();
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
  it("a fila, a semana, a mensagem e o registro ficam na mesma tela; só o relatório é outra aba", async () => {
    abrir();
    await screen.findByRole("heading", { name: "Semana do campo" });
    const abas = within(screen.getByRole("navigation", { name: "Território" }));
    expect(abas.getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Fila",
      "Relatório",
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

  it("o próximo território, proposto depois do Terminou, sai no mesmo dia da semana seguinte", async () => {
    // Terminar a quarta 7: o novo território sai na quarta 14, e não nessa mesma.
    campo = COM_ATRIBUICAO;
    respostaDoFeito = () => {
      campo = { ...campo, atribuicoes: [] };
      return json({ precisam_de_territorio: [] }, 201);
    };
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));
    await usuario.click(await screen.findByRole("button", { name: "Salvar semana" }));
    expect(pedidosDe("/api/campo/atribuicoes")[0]?.corpo).toMatchObject({
      data: "2026-10-14",
    });
  });

  it("o Terminou manda a atribuição e o dia escolhido na semana", async () => {
    campo = COM_ATRIBUICAO; // pego em 2026-10-01, a quarta
    abrir();
    const usuario = userEvent.setup();
    const dia = await screen.findByLabelText(/Dia em que terminou/);
    await usuario.selectOptions(dia, "2026-10-08");
    await usuario.click(screen.getByRole("button", { name: /Terminou/ }));
    const corpo = pedidosDe("/api/campo/feitos")[0]?.corpo;
    expect(corpo).toMatchObject({ data: "2026-10-08" });
    expect(corpo).toHaveProperty("atribuicao_id");
  });

  it("o Terminou só oferece os dias da semana a partir de quando o território foi pego", async () => {
    // Pego numa quinta (2026-10-08): segunda a quarta da semana não servem.
    campo = {
      ...COM_ATRIBUICAO,
      atribuicoes: (COM_ATRIBUICAO.atribuicoes ?? []).map((a) => ({
        ...a,
        inicio: "2026-10-08",
      })),
    };
    abrir();
    const dia = await screen.findByLabelText(/Dia em que terminou/);
    const valores = within(dia)
      .getAllByRole("option")
      .map((o) => (o as HTMLOptionElement).value);
    expect(valores).toEqual(["2026-10-08", "2026-10-09", "2026-10-10", "2026-10-11"]);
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

  it("cada território em mãos tem o seu Terminou, e terminar um deixa o outro", async () => {
    campo = {
      ...SEM_NADA,
      atribuicoes: [atribuicao(1, 6, 1, 21, 701), atribuicao(2, 6, 1, 21, 702)],
    };
    respostaDoFeito = () => {
      campo = { ...campo, atribuicoes: campo.atribuicoes.filter((a) => a.id !== 701) };
      return json({ precisam_de_territorio: [] }, 201);
    };
    abrir();
    const usuario = userEvent.setup();
    const botoes = await screen.findAllByRole("button", { name: /^Terminou/ });
    expect(botoes).toHaveLength(2);
    await usuario.selectOptions(
      screen.getAllByLabelText(/Quem dirigiu/)[0] as HTMLElement,
      "10",
    );
    await usuario.click(botoes[0] as HTMLElement);
    expect(pedidosDe("/api/campo/feitos")[0]?.corpo).toMatchObject({
      territorio_id: 1,
    });
    // O outro continua em mãos, e o que terminou vira uma vaga a preencher.
    expect(await screen.findByText(/Propus o território/)).toBeInTheDocument();
    expect(screen.getAllByText("Em mãos")).toHaveLength(1);
  });

  it("marcar a saída como sem saída chama o servidor e tira o Preencher dela", async () => {
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(
      await screen.findByRole("button", { name: /Sem saída nesta semana \(sábado\)/ }),
    );
    const marca = pedidos.find((p) => p.caminho.startsWith("/api/campo/sem-saida/"));
    expect(marca).toMatchObject({
      metodo: "PUT",
      caminho: "/api/campo/sem-saida/2026-10-10/1",
    });
    expect(await screen.findByText("Sem saída em 10/10/2026")).toBeVisible();
    expect(screen.queryByLabelText(/Território de sábado/)).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    // Só a quarta, que tem saída, entrou no pedido.
    const pedido = propostasPedidas().at(-1);
    expect(pedido?.getAll("saidas")).toEqual(["20"]);
  });

  it("desmarcar volta a pedir território para a saída", async () => {
    campo = { ...SEM_NADA, sem_saida: [{ data: "2026-10-10", posicao: 1 }] };
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(
      await screen.findByRole("button", { name: /Vai ter saída \(sábado\)/ }),
    );
    expect(
      pedidos.find((p) => p.caminho === "/api/campo/sem-saida/2026-10-10/1")?.metodo,
    ).toBe("DELETE");
    expect(await screen.findByLabelText(/Território de sábado/)).toBeVisible();
  });

  it("o que estava em mãos continua em mãos numa saída marcada, e pode terminar", async () => {
    campo = {
      ...SEM_NADA,
      atribuicoes: [atribuicao(1, 6, 1, 21, 701)],
      sem_saida: [{ data: "2026-10-10", posicao: 1 }],
    };
    abrir();
    expect(await screen.findByText("Sem saída em 10/10/2026")).toBeVisible();
    expect(screen.getByText("Território 3", { selector: "p" })).toBeVisible();
    expect(screen.getByRole("button", { name: /^Terminou/ })).toBeVisible();
  });

  it("quem só consulta não vê o quantos nem o botão de sem saída", async () => {
    abrir(false);
    await screen.findByText("Semana do campo");
    expect(screen.queryByLabelText(/Quantos territórios \(/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Sem saída nesta semana/ })).toBeNull();
  });
});
