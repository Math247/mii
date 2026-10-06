import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Rodada } from "./Rodada";

type Pedido = { metodo: string; caminho: string; corpo?: Record<string, unknown> };
let pedidos: Pedido[];
let respostaDoFeito: () => Response;
// Os dias do campo que a API devolve. Por padrão, só a quarta, com um dirigente
// fixo; cada teste troca o que precisar.
let diasDoCampo: {
  dia_da_semana: number;
  ativo: boolean;
  dirigentes: number[];
  preferencias: number[];
}[] = [];
const QUARTA_FIXA = {
  dia_da_semana: 3,
  ativo: true,
  dirigentes: [10],
  preferencias: [],
};
let rodada: unknown;
// O que a API responde ao Preencher: por padrão, o território 2 para o primeiro
// dia pedido, o 1 para o segundo, e nenhum para os outros.
let respostaDasPropostas: (url: URL) => Response;
// Os avisos que a API devolve ao dar um território a um dia.
let avisosDaAtribuicao: (corpo: Record<string, unknown> | undefined) => string[];

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

const SEM_RODADA = {
  campanha: null,
  rodada_id: null,
  inicio: null,
  feitos: [],
  atribuicoes: [],
};
const COM_ATRIBUICAO = {
  campanha: null,
  rodada_id: 1,
  inicio: "2026-10-01",
  feitos: [],
  atribuicoes: [
    {
      id: 1,
      territorio_id: 1,
      dirigente_id: 10,
      dia_da_semana: 3,
      inicio: "2026-10-01",
    },
  ],
};

beforeEach(() => {
  pedidos = [];
  respostaDasPropostas = (url) => {
    const ids = [2, 1];
    const dias = url.searchParams.getAll("dias").map(Number);
    return json({
      propostas: dias.map((dia, i) => ({
        dia_da_semana: dia,
        territorio_id: ids[i] ?? null,
        motivo: "preferido",
      })),
    });
  };
  avisosDaAtribuicao = () => [];
  diasDoCampo = [QUARTA_FIXA];
  rodada = SEM_RODADA;
  respostaDoFeito = () =>
    json({ rodada_encerrada: false, precisam_de_territorio: [] }, 201);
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
      if (caminho === "/api/rodada") return json(rodada);
      if (caminho.startsWith("/api/rodada/propostas"))
        return respostaDasPropostas(new URL(caminho, "http://teste"));
      if (caminho.startsWith("/api/rodada/proposta"))
        return json({ territorio_id: 2, motivo: "preferido" });
      if (caminho === "/api/rodada/feitos") return respostaDoFeito();
      if (caminho === "/api/rodada/atribuicoes") {
        // Como o servidor: dar um território ao dia o põe em mãos, no lugar do
        // que havia, e a tela o vê ao recarregar a rodada.
        const atual = rodada as {
          rodada_id: number | null;
          atribuicoes: { dia_da_semana: number }[];
        };
        const dia = corpo?.dia_da_semana;
        rodada = {
          ...atual,
          rodada_id: atual.rodada_id ?? 1,
          atribuicoes: [
            ...atual.atribuicoes.filter((a) => a.dia_da_semana !== dia),
            {
              id: 100 + atual.atribuicoes.length,
              territorio_id: corpo?.territorio_id,
              dirigente_id: null,
              dia_da_semana: dia,
              inicio: "2026-10-05",
            },
          ],
        };
        return json({ avisos: avisosDaAtribuicao(corpo) }, 201);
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

function abrir() {
  render(
    <MemoryRouter>
      <Rodada podeAlterar />
    </MemoryRouter>,
  );
}

describe("a rodada", () => {
  it("sem rodada em andamento, explica como ela começa", async () => {
    abrir();
    expect(await screen.findByText(/Nenhuma rodada em andamento/)).toBeInTheDocument();
    // A semana mostra o dia com campo, ainda sem território.
    expect(await screen.findByRole("heading", { name: "Quarta" })).toBeInTheDocument();
    expect(screen.getByText("Sem território em mãos")).toBeInTheDocument();
  });

  it("Terminou registra o feito e deixa o próximo como rascunho, para salvar depois", async () => {
    rodada = COM_ATRIBUICAO;
    respostaDoFeito = () =>
      json(
        {
          rodada_encerrada: false,
          precisam_de_territorio: [{ dirigente_id: null, dia_da_semana: 3 }],
        },
        201,
      );
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));

    const feito = pedidos.find((p) => p.caminho === "/api/rodada/feitos");
    expect(feito?.corpo).toMatchObject({ territorio_id: 1, dirigente_id: 10 });

    // O próximo vem como rascunho no cartão do dia, e nada foi gravado ainda.
    expect(await screen.findByText(/Proposto pelo Mii/)).toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho === "/api/rodada/atribuicoes")).toBe(false);

    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    const atribuicao = pedidos.find((p) => p.caminho === "/api/rodada/atribuicoes");
    expect(atribuicao?.corpo).toMatchObject({ dia_da_semana: 3, territorio_id: 2 });
    // O território é do dia: o dirigente nem viaja no pedido.
    expect(atribuicao?.corpo).not.toHaveProperty("dirigente_id");
  });

  it("a visão geral conta feitos, em andamento e faltam, e mostra um quadrado por território", async () => {
    rodada = {
      campanha: null,
      rodada_id: 1,
      inicio: "2026-10-01",
      feitos: [{ territorio_id: 2, data: "2026-10-02", dirigente_id: 10 }],
      atribuicoes: [
        {
          id: 1,
          territorio_id: 1,
          dirigente_id: 10,
          dia_da_semana: 3,
          inicio: "2026-10-01",
        },
      ],
    };
    abrir();
    const contagens = await screen.findByRole("list", {
      name: "Quantos territórios em cada situação",
    });
    expect(contagens).toHaveTextContent(/1 feitos/);
    expect(contagens).toHaveTextContent(/1 em andamento/);
    expect(contagens).toHaveTextContent(/0 faltam/);
    const mosaico = screen.getByRole("list", { name: "Mapa da rodada" });
    expect(within(mosaico).getByText("Território 3: em andamento")).toBeInTheDocument();
    expect(within(mosaico).getByText("Território 7: feito")).toBeInTheDocument();
  });

  it("a legenda diz com palavras o que cada quadrado do mapa quer dizer", async () => {
    abrir();
    const legenda = await screen.findByRole("list", {
      name: "Legenda do mapa da rodada",
    });
    const itens = within(legenda).getAllByRole("listitem");
    expect(itens.map((i) => i.textContent)).toEqual([
      "Já foi feito nesta rodada",
      "Está com um dirigente agora",
      "Ainda falta",
    ]);
    expect(
      screen.getByText(
        /A faixa colorida embaixo de cada quadrado é a cor do território/,
      ),
    ).toBeInTheDocument();
  });

  it("agrupa o que falta e o que foi feito, com quem e quando", async () => {
    rodada = {
      campanha: null,
      rodada_id: 1,
      inicio: "2026-10-01",
      feitos: [{ territorio_id: 2, data: "2026-10-02", dirigente_id: 10 }],
      atribuicoes: [],
    };
    abrir();
    const feitos = await screen.findByRole("heading", { name: "Feitos" });
    expect(feitos).toBeInTheDocument();
    expect(
      await screen.findByText("Feito em 02/10/2026 por Irmão Alfa"),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Faltam" })).toBeInTheDocument();
    expect(screen.getByText("Ainda não foi feito nesta rodada")).toBeInTheDocument();
  });

  it("com campanha em andamento, avisa e leva à aba Campanha", async () => {
    rodada = {
      ...SEM_RODADA,
      rodada_id: 9,
      inicio: "2026-10-06",
      campanha: {
        nome: "Memorial",
        inicio: "2026-10-06",
        fim_previsto: "2026-11-06",
        pausada_desde: "2026-09-01",
        pausada_feitos: 12,
      },
    };
    abrir();
    expect(
      await screen.findByText(/Há uma campanha em andamento \(Memorial\)/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver a campanha" })).toHaveAttribute(
      "href",
      "/campo/campanha",
    );
    // Quem inicia e encerra é a aba Campanha.
    expect(screen.queryByRole("button", { name: "Iniciar campanha" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Encerrar campanha" })).toBeNull();
  });

  it("no sábado, quem terminou o território do dia é dito ao terminar", async () => {
    diasDoCampo = [{ dia_da_semana: 6, ativo: true, dirigentes: [], preferencias: [] }];
    rodada = {
      campanha: null,
      rodada_id: 1,
      inicio: "2026-10-01",
      feitos: [],
      atribuicoes: [
        {
          id: 1,
          territorio_id: 1,
          dirigente_id: null,
          dia_da_semana: 6,
          inicio: "2026-10-01",
        },
      ],
    };
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));
    // Sem dizer quem dirigiu, nada é registrado.
    expect(await screen.findByText("Escolha quem dirigiu.")).toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho === "/api/rodada/feitos")).toBe(false);

    await usuario.selectOptions(screen.getByLabelText(/Quem dirigiu/), "Irmão Beta");
    await usuario.click(screen.getByRole("button", { name: /Terminou/ }));
    const feito = pedidos.find((p) => p.caminho === "/api/rodada/feitos");
    expect(feito?.corpo).toMatchObject({ territorio_id: 1, dirigente_id: 11 });
  });

  it("na quarta, com dirigente fixo, não pergunta quem dirigiu", async () => {
    rodada = {
      campanha: null,
      rodada_id: 1,
      inicio: "2026-10-01",
      feitos: [],
      atribuicoes: [
        {
          id: 1,
          territorio_id: 1,
          dirigente_id: null,
          dia_da_semana: 3,
          inicio: "2026-10-01",
        },
      ],
    };
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));
    expect(screen.queryByLabelText(/Quem dirigiu/)).toBeNull();
    const feito = pedidos.find((p) => p.caminho === "/api/rodada/feitos");
    expect(feito?.corpo).toMatchObject({ territorio_id: 1, dirigente_id: 10 });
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
      return json({ rodada_encerrada: false, precisam_de_territorio: [] }, 201);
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

    const feitos = pedidos.filter((p) => p.caminho === "/api/rodada/feitos");
    expect(feitos).toHaveLength(2);
    expect(feitos[1]?.corpo).toMatchObject({ troca: "outro_fica_com_o_meu" });
  });
});

describe("a semana do campo", () => {
  const SABADO = { dia_da_semana: 6, ativo: true, dirigentes: [], preferencias: [] };
  const DOMINGO = { dia_da_semana: 7, ativo: true, dirigentes: [], preferencias: [] };

  const pedidosDe = (caminho: string) => pedidos.filter((p) => p.caminho === caminho);
  const propostasPedidas = () =>
    pedidos
      .filter((p) => p.caminho.startsWith("/api/rodada/propostas"))
      .map((p) => new URL(p.caminho, "http://teste").searchParams);

  it("tem um cartão por dia com campo, e só dos dias ligados", async () => {
    diasDoCampo = [
      QUARTA_FIXA,
      SABADO,
      { dia_da_semana: 1, ativo: false, dirigentes: [], preferencias: [] },
    ];
    abrir();
    expect(await screen.findByRole("heading", { name: "Quarta" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sábado" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Segunda" })).toBeNull();
    expect(screen.getByText("Dirigentes: Irmão Alfa")).toBeInTheDocument();
    expect(
      screen.getByText("Quem dirigir pega o território do dia"),
    ).toBeInTheDocument();
  });

  it("sem nenhum dia com campo, manda ligar os dias", async () => {
    diasDoCampo = [];
    abrir();
    const link = await screen.findByRole("link", { name: "Dias de campo" });
    expect(link).toHaveAttribute("href", "/campo/dias");
  });

  it("o seletor sinaliza o que o Mii sabe e deixa escolher qualquer um", async () => {
    diasDoCampo = [QUARTA_FIXA, SABADO];
    rodada = {
      campanha: null,
      rodada_id: 1,
      inicio: "2026-10-01",
      feitos: [{ territorio_id: 2, data: "2026-10-02", dirigente_id: 10 }],
      atribuicoes: [
        {
          id: 1,
          territorio_id: 1,
          dirigente_id: null,
          dia_da_semana: 3,
          inicio: "2026-10-01",
        },
      ],
    };
    abrir();
    const usuario = userEvent.setup();
    const sabado = await screen.findByLabelText("Território de sábado");
    expect(
      within(sabado).getByRole("option", {
        name: "Território 7, já feito nesta rodada",
      }),
    ).toBeInTheDocument();
    expect(
      within(sabado).getByRole("option", { name: "Território 3, em mãos na quarta" }),
    ).toBeInTheDocument();
    // Nada bloqueia: o já feito pode ser escolhido, e o cartão diz que foi o dono.
    await usuario.selectOptions(sabado, "Território 7, já feito nesta rodada");
    expect(screen.getByText("Escolhido por você")).toBeInTheDocument();
  });

  it("Preencher propõe só para os dias vazios e não grava nada", async () => {
    diasDoCampo = [QUARTA_FIXA, SABADO, DOMINGO];
    rodada = COM_ATRIBUICAO;
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Preencher" }));

    // A quarta já tem território em mãos: o pedido leva só o sábado e o domingo.
    expect(
      await screen.findByText("Propus território para 2 dias."),
    ).toBeInTheDocument();
    expect(propostasPedidas()).toHaveLength(1);
    expect(propostasPedidas()[0]?.getAll("dias")).toEqual(["6", "7"]);
    expect(screen.getAllByText("Proposto pelo Mii: preferido do dia")).toHaveLength(2);
    expect(pedidosDe("/api/rodada/atribuicoes")).toHaveLength(0);
  });

  it("Preencher mantém o que o dono já escolheu e o reserva", async () => {
    diasDoCampo = [SABADO, DOMINGO];
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Território de sábado"),
      "Território 7",
    );
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));

    await screen.findByText("Propus território para 1 dia.");
    const pedido = propostasPedidas()[0];
    expect(pedido?.getAll("dias")).toEqual(["7"]);
    expect(pedido?.getAll("reservados")).toEqual(["2"]);
    // O do sábado continua sendo o do dono.
    expect(screen.getByText("Escolhido por você")).toBeInTheDocument();
  });

  it("Preencher sem dia vazio avisa e não pede nada ao servidor", async () => {
    rodada = COM_ATRIBUICAO;
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Preencher" }));
    expect(
      await screen.findByText(
        "Nenhum dia vazio: o território fica com o dia até terminar.",
      ),
    ).toBeInTheDocument();
    expect(propostasPedidas()).toHaveLength(0);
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

  it("Salvar semana grava os rascunhos na ordem da semana e mostra os avisos", async () => {
    diasDoCampo = [SABADO, DOMINGO];
    avisosDaAtribuicao = (corpo) => (corpo?.dia_da_semana === 6 ? ["ja_feito"] : []);
    abrir();
    const usuario = userEvent.setup();
    // Escolhidos fora de ordem: o domingo primeiro.
    await usuario.selectOptions(
      await screen.findByLabelText("Território de domingo"),
      "Território 3",
    );
    await usuario.selectOptions(
      screen.getByLabelText("Território de sábado"),
      "Território 7",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));

    expect(await screen.findByText("Semana salva: 2 dias.")).toBeInTheDocument();
    const dias = pedidosDe("/api/rodada/atribuicoes").map(
      (p) => p.corpo?.dia_da_semana,
    );
    expect(dias).toEqual([6, 7]);
    // O servidor avisou do sábado, e o aviso não impediu de gravar.
    expect(
      screen.getByText("Este território já foi feito nesta rodada."),
    ).toBeInTheDocument();
  });

  it("o que o Mii propôs não vem com o aviso de fora da ordem ao salvar", async () => {
    diasDoCampo = [SABADO];
    // O servidor compara com o que o dia sozinho receberia, e diz "fora da ordem".
    avisosDaAtribuicao = () => ["fora_da_ordem"];
    abrir();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Preencher" }));
    await screen.findByText(/Proposto pelo Mii/);
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    await screen.findByText("Semana salva: 1 dia.");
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

  it("o aviso de um salvamento não fica depois que o dia muda", async () => {
    // O dia 3 tem o território 1; o dono o troca pelo 2, e o servidor avisa.
    rodada = COM_ATRIBUICAO;
    avisosDaAtribuicao = () => ["ja_feito"];
    abrir();
    const usuario = userEvent.setup();
    await usuario.selectOptions(
      await screen.findByLabelText("Território de quarta"),
      "Território 7",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(
      await screen.findByText("Este território já foi feito nesta rodada."),
    ).toBeInTheDocument();

    // O dia termina e fica vazio: o aviso do território de antes não é mais verdade.
    respostaDoFeito = () => {
      rodada = { ...(COM_ATRIBUICAO as object), atribuicoes: [] };
      return json(
        {
          rodada_encerrada: false,
          precisam_de_territorio: [{ dirigente_id: null, dia_da_semana: 3 }],
        },
        201,
      );
    };
    await usuario.click(await screen.findByRole("button", { name: /Terminou/ }));
    await screen.findByText(/Proposto pelo Mii/);
    expect(screen.queryByText("Este território já foi feito nesta rodada.")).toBeNull();
  });

  it("sem rascunho, Salvar semana fica sem efeito e diz por quê", async () => {
    diasDoCampo = [SABADO];
    abrir();
    const usuario = userEvent.setup();
    const botao = await screen.findByRole("button", { name: "Salvar semana" });
    expect(botao).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Nada para salvar")).toBeInTheDocument();
    await usuario.click(botao);
    expect(pedidosDe("/api/rodada/atribuicoes")).toHaveLength(0);
  });

  it("voltar ao território que o dia já tem não é uma mudança", async () => {
    rodada = COM_ATRIBUICAO;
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

  it("o Terminou começa na última vez que o dia aconteceu, e não em hoje", async () => {
    // Hoje é quarta (2026-10-07). O território da terça termina na terça: com a
    // data de hoje, o servidor entenderia outro território feito na quarta.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 7, 12, 0, 0));
    try {
      diasDoCampo = [
        { dia_da_semana: 2, ativo: true, dirigentes: [10], preferencias: [] },
        QUARTA_FIXA,
      ];
      rodada = {
        campanha: null,
        rodada_id: 1,
        inicio: "2026-10-01",
        feitos: [],
        atribuicoes: [
          {
            id: 1,
            territorio_id: 1,
            dirigente_id: null,
            dia_da_semana: 2,
            inicio: "2026-10-01",
          },
          {
            id: 2,
            territorio_id: 2,
            dirigente_id: null,
            dia_da_semana: 3,
            inicio: "2026-10-01",
          },
        ],
      };
      abrir();
      expect(
        await screen.findByLabelText(/Data em que terminou: Território 3, terça/),
      ).toHaveValue("2026-10-06");
      expect(
        screen.getByLabelText(/Data em que terminou: Território 7, quarta/),
      ).toHaveValue("2026-10-07");
    } finally {
      vi.useRealTimers();
    }
  });

  it("se a data cai em outro dia da semana, explica em vez do erro genérico", async () => {
    rodada = COM_ATRIBUICAO;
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

  it("um dia com rascunho não mostra o Terminou: o salvo ainda não é o que vale", async () => {
    rodada = COM_ATRIBUICAO;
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
    rodada = COM_ATRIBUICAO;
    render(
      <MemoryRouter>
        <Rodada podeAlterar={false} />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Território 3")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preencher" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Salvar semana" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Terminou/ })).toBeNull();
    expect(screen.queryByLabelText("Território de quarta")).toBeNull();
  });
});

describe("a tela Território, numa tela só", () => {
  it("não tem abas: a semana, a mensagem e o registro ficam na mesma tela", async () => {
    abrir();
    await screen.findByRole("heading", { name: "Semana do campo" });
    expect(screen.queryByRole("navigation", { name: "Território" })).toBeNull();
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
        <Rodada podeAlterar={false} />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole("heading", { name: "Mensagem de segunda" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Registrar território feito")).toBeNull();
  });

  it("registrar um feito pelo formulário avisa para usar o Preencher nos dias vazios", async () => {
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
