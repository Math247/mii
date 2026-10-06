import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import type { Pessoa } from "../api/cliente";
import { hojeLocal } from "../ausencias";

/**
 * Testes da lista, do cadastro e da edição de irmãs.
 *
 * O `fetch` é trocado por uma API falsa **com estado**: ela guarda as
 * pessoas numa lista em memória, e o POST e o PUT mudam essa lista. É o
 * que deixa testar o caminho inteiro -- preencher, salvar, voltar para a
 * lista e ver a irmã lá -- sem servidor.
 *
 * Os nomes são inventados, pela regra de dados pessoais do projeto.
 */

const TIPOS = [
  { id: 11, nome: "Iniciando conversas" },
  { id: 12, nome: "Cultivando o interesse" },
  { id: 13, nome: "Explicando suas crenças" },
  { id: 14, nome: "Fazendo discípulos" },
].map((t) => ({
  ...t,
  ativo: true,
  para_irmas: true,
  para_irmaos: false,
  fila: t.id,
  primeira: false,
}));

let pessoas: Pessoa[];
let papel: string;
let falharLista: boolean;
// Segura a resposta do primeiro pedido da lista, para o teste escolher a
// ordem em que as respostas chegam.
let segurarPrimeiroPedido: Promise<void> | null;
let pedidosDaLista: number;
// Quem está ausente na data `em` da fila, e até quando; ou a fila falha.
let ausentesNaFila: Map<number, string>;
let falharFila: boolean;
let recusarGravacao: boolean;
let pedidos: { metodo: string; caminho: string; corpo: unknown }[];
let usuario: UserEvent;

// O que a API diz que vai junto ao apagar; cada teste troca o que precisar.
let impacto: {
  partes: number;
  ausencias: number;
  territorios_feitos: number;
  dias_de_campo: number;
};

function json(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status });
}

beforeEach(() => {
  impacto = { partes: 0, ausencias: 0, territorios_feitos: 0, dias_de_campo: 0 };
  pessoas = [];
  papel = "administrador";
  falharLista = false;
  segurarPrimeiroPedido = null;
  pedidosDaLista = 0;
  ausentesNaFila = new Map();
  falharFila = false;
  recusarGravacao = false;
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
      if (caminho.startsWith("/api/tipos-de-parte")) return json(TIPOS);
      if (caminho.startsWith("/api/ausentes")) {
        if (falharFila) return json({ detail: "erro" }, 500);
        return json(
          [...ausentesNaFila].map(([pessoa_id, ate]) => ({ pessoa_id, ate })),
        );
      }
      if (caminho.startsWith("/api/fila")) {
        if (falharFila) return json({ detail: "erro" }, 500);
        return json(
          pessoas
            .filter((p) => p.ativa)
            .map((p, i) => ({
              pessoa_id: p.id,
              posicao: i + 1,
              ultima: null,
              ausente_ate: ausentesNaFila.get(p.id) ?? null,
            })),
        );
      }

      if (caminho === "/api/pessoas" && metodo === "GET") {
        // A falha é decidida quando o pedido chega, e não quando a
        // resposta sai: é o que um servidor de verdade faria.
        const falhar = falharLista;
        if (++pedidosDaLista === 1 && segurarPrimeiroPedido)
          await segurarPrimeiroPedido;
        return falhar ? json({ detail: "erro" }, 500) : json(pessoas);
      }
      if (recusarGravacao && (metodo === "POST" || metodo === "PUT")) {
        return json({ detail: "sem_permissao" }, 403);
      }
      if (caminho === "/api/pessoas" && metodo === "POST") {
        const nova = { id: 100 + pessoas.length, ativa: true, ...corpo } as Pessoa;
        pessoas.push(nova);
        return json(nova, 201);
      }

      if (caminho.match(/^\/api\/pessoas\/\d+\/historico$/)) {
        return json({ contagem: [], ultima: null, ajudantes: [] });
      }
      if (caminho.startsWith("/api/semanas/")) return json({ partes: [] });

      if (caminho.match(/^\/api\/pessoas\/\d+\/impacto$/)) return json(impacto);

      const porId = caminho.match(/^\/api\/pessoas\/(\d+)$/);
      if (porId) {
        const indice = pessoas.findIndex((p) => p.id === Number(porId[1]));
        if (indice === -1) return json({ detail: "pessoa_nao_encontrada" }, 404);
        if (metodo === "DELETE") {
          pessoas.splice(indice, 1);
          return new Response(null, { status: 204 });
        }
        if (metodo === "PUT") {
          pessoas[indice] = { ...pessoas[indice], ...corpo } as Pessoa;
        }
        return json(pessoas[indice]);
      }

      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function irma(dados: Partial<Pessoa> & { id: number; nome: string }): Pessoa {
  return { so_ajudante: false, ativa: true, partes: [11], grupo: "irma", ...dados };
}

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

describe("a lista", () => {
  it("põe as ativas em ordem alfabética do português", async () => {
    // "Érica" vai entre "Elisa" e "Fabiana". Com o sort() comum, ela iria
    // para depois de tudo, porque o É tem código maior que qualquer letra
    // sem acento.
    pessoas = [
      irma({ id: 1, nome: "Irmã Fabiana" }),
      irma({ id: 2, nome: "Irmã Érica" }),
      irma({ id: 3, nome: "Irmã Elisa" }),
    ];

    await abrirEm("/irmas");

    const linhas = await screen.findAllByRole("link", { name: /abrir página/ });
    expect(linhas.map((l) => l.textContent)).toEqual([
      expect.stringContaining("Irmã Elisa"),
      expect.stringContaining("Irmã Érica"),
      expect.stringContaining("Irmã Fabiana"),
    ]);
    expect(screen.getByText("3 ativas")).toBeInTheDocument();
  });

  it("guarda as desativadas num grupo à parte, fora da contagem", async () => {
    pessoas = [
      irma({ id: 1, nome: "Irmã Alfa" }),
      irma({ id: 2, nome: "Irmã Beta", ativa: false }),
    ];

    await abrirEm("/irmas");

    expect(await screen.findByText("1 ativa")).toBeInTheDocument();
    const grupo = screen.getByText("Mostrar desativadas (1)").closest("details");
    expect(grupo).not.toBeNull();
    expect(within(grupo as HTMLElement).getByText("Irmã Beta")).toBeInTheDocument();
    expect(within(grupo as HTMLElement).getByText("Desativada")).toBeInTheDocument();
  });

  it("diz em palavras quem é só ajudante, também para o leitor de tela", async () => {
    pessoas = [irma({ id: 1, nome: "Irmã Gama", so_ajudante: true, partes: [] })];

    await abrirEm("/irmas");

    expect(
      await screen.findByRole("link", {
        name: "Irmã Gama, só ajudante, abrir página",
      }),
    ).toBeInTheDocument();
  });

  it("sem ninguém cadastrado, explica o que fazer", async () => {
    await abrirEm("/irmas");

    expect(
      await screen.findByText("Nenhuma irmã cadastrada ainda."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cadastrar irmã" })).toBeInTheDocument();
  });

  it("quando a lista não carrega, avisa e deixa tentar de novo", async () => {
    falharLista = true;
    await abrirEm("/irmas");

    const erro = await screen.findByRole("alert");
    expect(erro).toHaveTextContent("Não foi possível carregar as irmãs");
    // O foco vem de um efeito, depois do aviso aparecer: é preciso esperá-lo.
    await waitFor(() => expect(erro).toHaveFocus());

    falharLista = false;
    pessoas = [irma({ id: 1, nome: "Irmã Alfa" })];
    await usuario.click(screen.getByRole("button", { name: "Tentar de novo" }));

    expect(await screen.findByText("Irmã Alfa")).toBeInTheDocument();
  });

  it("um erro atrasado de um pedido antigo não apaga a lista que já chegou", async () => {
    // Em modo estrito, a abertura pede a lista duas vezes. O primeiro
    // pedido fica preso; o segundo falha e mostra o erro. "Tentar de
    // novo" traz a lista. Só então o primeiro responde -- com erro.
    let soltar = () => {};
    segurarPrimeiroPedido = new Promise((resolver) => {
      soltar = resolver;
    });
    falharLista = true;
    await abrirEm("/irmas");
    await screen.findByRole("alert");

    falharLista = false;
    pessoas = [irma({ id: 1, nome: "Irmã Alfa" })];
    await usuario.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Irmã Alfa")).toBeInTheDocument();

    soltar();
    await waitFor(() => expect(pedidosDaLista).toBe(3));
    // A resposta velha chegou e foi ignorada.
    await new Promise((resolver) => setTimeout(resolver, 50));
    expect(screen.getByText("Irmã Alfa")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("marca quem está ausente hoje, e pergunta a fila pela data do aparelho", async () => {
    const hoje = hojeLocal();
    pessoas = [irma({ id: 1, nome: "Irmã Alfa" }), irma({ id: 2, nome: "Irmã Bravo" })];
    ausentesNaFila = new Map([
      [1, "2999-12-31"],
      [2, hoje],
    ]);

    await abrirEm("/irmas");

    expect(
      await screen.findByRole("link", {
        name: "Irmã Alfa, principal e ajudante, ausente até 31/12/2999, abrir página",
      }),
    ).toBeInTheDocument();
    // "Ausente até hoje" soaria como "esteve ausente até agora".
    expect(screen.getByText("Ausente hoje")).toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho === `/api/ausentes?em=${hoje}`)).toBe(true);
  });

  it("se não dá para conferir as ausências, diz isso em vez de calar", async () => {
    falharFila = true;
    pessoas = [irma({ id: 1, nome: "Irmã Alfa" })];

    await abrirEm("/irmas");

    expect(
      await screen.findByText("Não foi possível conferir quem está ausente hoje."),
    ).toBeInTheDocument();
  });

  it("para quem só consulta, não oferece cadastrar nem editar", async () => {
    // O servidor recusaria a gravação de qualquer jeito. Esconder aqui é
    // para não oferecer um caminho que termina em erro.
    papel = "consulta";
    pessoas = [irma({ id: 1, nome: "Irmã Alfa" })];

    await abrirEm("/irmas");

    expect(await screen.findByText("Irmã Alfa")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Cadastrar irmã" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /editar cadastro/ }),
    ).not.toBeInTheDocument();
  });
});

describe("a busca", () => {
  it("filtra enquanto se digita, sem exigir acento, e diz quantas achou", async () => {
    pessoas = [
      irma({ id: 1, nome: "Irmã Inês" }),
      irma({ id: 2, nome: "Irmã Beta" }),
      irma({ id: 3, nome: "Irmã Inara" }),
    ];

    await abrirEm("/irmas");
    await usuario.type(await screen.findByLabelText("Buscar irmã"), "ines");

    expect(screen.getByText("Irmã Inês")).toBeInTheDocument();
    expect(screen.queryByText("Irmã Beta")).not.toBeInTheDocument();
    expect(screen.queryByText("Irmã Inara")).not.toBeInTheDocument();
    expect(screen.getByText("1 encontrada")).toBeInTheDocument();
    // A contagem do cabeçalho é do cadastro, não da busca.
    expect(screen.getByText("3 ativas")).toBeInTheDocument();
  });

  it("procura também entre as desativadas", async () => {
    pessoas = [
      irma({ id: 1, nome: "Irmã Alfa" }),
      irma({ id: 2, nome: "Irmã Gama", ativa: false }),
      irma({ id: 3, nome: "Irmã Delta", ativa: false }),
    ];

    await abrirEm("/irmas");
    await usuario.type(await screen.findByLabelText("Buscar irmã"), "gama");

    expect(screen.queryByText("Irmã Alfa")).not.toBeInTheDocument();
    expect(screen.getByText("Mostrar desativadas (1)")).toBeInTheDocument();
  });

  it("quando nada bate, oferece limpar e devolve a lista e o foco ao campo", async () => {
    pessoas = [irma({ id: 1, nome: "Irmã Alfa" })];

    await abrirEm("/irmas");
    const campo = await screen.findByLabelText("Buscar irmã");
    await usuario.type(campo, "zeta");

    expect(screen.getByText("Nenhuma irmã encontrada.")).toBeInTheDocument();
    // O zero é anunciado pela região viva, e não só desenhado no cartão.
    expect(screen.getByText("Nenhuma encontrada")).toHaveAttribute(
      "aria-live",
      "polite",
    );
    // Não é o estado de cadastro vazio: a saída é limpar, não cadastrar.
    expect(
      screen.queryByText("Nenhuma irmã cadastrada ainda."),
    ).not.toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Limpar busca" }));

    expect(screen.getByText("Irmã Alfa")).toBeInTheDocument();
    expect(campo).toHaveValue("");
    expect(campo).toHaveFocus();
  });

  it("sem ninguém cadastrado, não há o que buscar", async () => {
    await abrirEm("/irmas");

    await screen.findByText("Nenhuma irmã cadastrada ainda.");
    expect(screen.queryByLabelText("Buscar irmã")).not.toBeInTheDocument();
  });
});

describe("o cadastro", () => {
  it("recusa nome vazio e leva o foco ao campo", async () => {
    await abrirEm("/irmas/nova");
    await screen.findByRole("group", { name: "Partes que pode fazer como principal" });

    await usuario.click(screen.getByRole("button", { name: "Salvar irmã" }));

    expect(screen.getByText("Informe o nome.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveFocus();
    expect(screen.getByLabelText("Nome")).toHaveAttribute("aria-invalid", "true");
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
  });

  it("recusa principal sem parte nenhuma, oferecendo as duas saídas", async () => {
    await abrirEm("/irmas/nova");
    await usuario.type(await screen.findByLabelText("Nome"), "Irmã Delta");

    await usuario.click(screen.getByRole("button", { name: "Salvar irmã" }));

    expect(
      screen.getByText("Marque pelo menos uma parte, ou marque Só ajudante."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Iniciando conversas")).toHaveFocus();
  });

  it("só ajudante tira as partes da tela, e desmarcar as devolve como estavam", async () => {
    await abrirEm("/irmas/nova");
    await usuario.click(await screen.findByLabelText("Cultivando o interesse"));

    await usuario.click(screen.getByLabelText("Só ajudante"));
    expect(
      screen.queryByRole("group", { name: "Partes que pode fazer como principal" }),
    ).not.toBeInTheDocument();

    await usuario.click(screen.getByLabelText("Só ajudante"));
    expect(screen.getByLabelText("Cultivando o interesse")).toBeChecked();
  });

  it("salva, volta para a lista e anuncia o que aconteceu", async () => {
    await abrirEm("/irmas/nova");
    await usuario.type(await screen.findByLabelText("Nome"), "  Irmã Épsilon ");
    await usuario.click(screen.getByLabelText("Fazendo discípulos"));
    await usuario.click(screen.getByLabelText("Iniciando conversas"));

    await usuario.click(screen.getByRole("button", { name: "Salvar irmã" }));

    const aviso = await screen.findByRole("status");
    expect(aviso).toHaveTextContent("Irmã Épsilon cadastrada.");
    // O foco vai para o aviso, e não para o título: quem acabou de salvar
    // quer saber se deu certo. Vem de um efeito, e por isso a espera.
    await waitFor(() => expect(aviso).toHaveFocus());
    expect(await screen.findByText("Irmã Épsilon")).toBeInTheDocument();

    const post = pedidos.find((p) => p.metodo === "POST");
    const corpo = post?.corpo as {
      nome: string;
      so_ajudante: boolean;
      partes: number[];
    };
    expect(corpo.nome).toBe("Irmã Épsilon");
    expect(corpo.so_ajudante).toBe(false);
    // A ordem das partes no corpo não é promessa de ninguém: o servidor
    // ordena. O que importa é quais foram.
    expect([...corpo.partes].sort()).toEqual([11, 14]);
  });

  it("avisa que o nome já existe, mas deixa salvar", async () => {
    // Duas irmãs podem ter o mesmo nome: o sistema sinaliza, não bloqueia.
    pessoas = [irma({ id: 1, nome: "Irmã Zeta" })];
    await abrirEm("/irmas/nova");

    await usuario.type(await screen.findByLabelText("Nome"), "irma zeta");

    expect(screen.getByText(/Já existe uma irmã com este nome/)).toBeInTheDocument();

    await usuario.click(screen.getByLabelText("Iniciando conversas"));
    await usuario.click(screen.getByRole("button", { name: "Salvar irmã" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "irma zeta cadastrada.",
    );
  });

  it("cadastrar já como desativada tira as partes da tela e salva sem partes", async () => {
    await abrirEm("/irmas/nova");
    await usuario.type(await screen.findByLabelText("Nome"), "Irmã Inativa");

    expect(
      screen.getByRole("group", { name: "Partes que pode fazer como principal" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Só ajudante")).toBeInTheDocument();

    await usuario.click(screen.getByLabelText("Cadastrar como desativada"));

    expect(
      screen.queryByRole("group", { name: "Partes que pode fazer como principal" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Só ajudante")).not.toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Salvar irmã" }));

    const aviso = await screen.findByRole("status");
    expect(aviso).toHaveTextContent("Irmã Inativa cadastrada fora da escala.");

    const post = pedidos.find((p) => p.metodo === "POST");
    const corpo = post?.corpo as {
      nome: string;
      so_ajudante: boolean;
      partes: number[];
      ativa?: boolean;
    };
    expect(corpo.nome).toBe("Irmã Inativa");
    expect(corpo.ativa).toBe(false);
    expect(corpo.partes).toEqual([]);
  });
});

describe("o foco e as falhas", () => {
  it("vindo da lista, o foco fica no título mesmo depois de os dados chegarem", async () => {
    // O título existe desde o "Carregando…" e é o mesmo elemento no
    // formulário pronto. Se cada estado desenhasse o seu, o título que
    // recebeu o foco seria desmontado e o foco cairia no nada.
    await abrirEm("/irmas");
    await usuario.click(await screen.findByRole("link", { name: "Cadastrar irmã" }));

    await screen.findByLabelText("Nome");
    expect(
      screen.getByRole("heading", { level: 1, name: "Cadastrar irmã" }),
    ).toHaveFocus();
  });

  it("quando o servidor recusa, diz o que houve e leva o foco à mensagem", async () => {
    recusarGravacao = true;
    await abrirEm("/irmas/nova");
    await usuario.type(await screen.findByLabelText("Nome"), "Irmã Iota");
    await usuario.click(screen.getByLabelText("Iniciando conversas"));

    await usuario.click(screen.getByRole("button", { name: "Salvar irmã" }));

    const erro = await screen.findByRole("alert");
    expect(erro).toHaveTextContent("Não foi possível salvar com esta sessão");
    await waitFor(() => expect(erro).toHaveFocus());
    // Continua no formulário, com o que foi digitado: nada se perde.
    expect(screen.getByLabelText("Nome")).toHaveValue("Irmã Iota");
    expect(screen.getByRole("button", { name: "Salvar irmã" })).not.toHaveAttribute(
      "aria-busy",
    );
  });

  it("descreve o erro das partes no checkbox que recebe o foco", async () => {
    // O `<fieldset>` não aceita `aria-invalid`, e muitos leitores de tela
    // não leem a descrição do grupo ao entrar num checkbox dele. A
    // mensagem precisa estar ligada ao controle focado.
    await abrirEm("/irmas/nova");
    await usuario.type(await screen.findByLabelText("Nome"), "Irmã Capa");

    await usuario.click(screen.getByRole("button", { name: "Salvar irmã" }));

    const primeira = screen.getByLabelText("Iniciando conversas");
    expect(primeira).toHaveFocus();
    expect(primeira).toHaveAccessibleDescription(
      "Marque pelo menos uma parte, ou marque Só ajudante.",
    );
    expect(
      screen.getByRole("group", { name: "Partes que pode fazer como principal" }),
    ).not.toHaveAttribute("aria-invalid");
  });

  it("endereço sem número diz que a irmã não existe, sem perguntar à API", async () => {
    await abrirEm("/irmas/abc/editar");

    expect(await screen.findByText(/Esta irmã não existe/)).toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho.includes("NaN"))).toBe(false);
  });
});

describe("a edição", () => {
  it("abre preenchida e salva com PUT", async () => {
    pessoas = [irma({ id: 7, nome: "Irmã Eta", partes: [12] })];
    await abrirEm("/irmas/7/editar");

    const nome = await screen.findByLabelText("Nome");
    expect(nome).toHaveValue("Irmã Eta");
    expect(screen.getByLabelText("Cultivando o interesse")).toBeChecked();
    expect(document.title).toBe("Editar irmã · Mii");

    await usuario.click(screen.getByLabelText("Explicando suas crenças"));
    await usuario.click(screen.getByRole("button", { name: "Salvar alterações" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Alterações salvas.");
    const put = pedidos.find((p) => p.metodo === "PUT");
    expect(put?.caminho).toBe("/api/pessoas/7");
    const corpo = put?.corpo as { partes: number[]; ativa: boolean; nome: string };
    expect(corpo.nome).toBe("Irmã Eta");
    expect(corpo.ativa).toBe(true);
    expect([...corpo.partes].sort()).toEqual([12, 13]);
  });

  it("desativa sem pedir confirmação, e a irmã vai para as desativadas", async () => {
    // Sem "tem certeza?": desativar se desfaz com um toque.
    pessoas = [irma({ id: 8, nome: "Irmã Teta" })];
    await abrirEm("/irmas/8/editar");

    await usuario.click(
      await screen.findByRole("button", { name: "Desativar Irmã Teta" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Irmã Teta desativada. Ela saiu da escala; o histórico continua guardado.",
    );
    await waitFor(() => {
      expect(screen.getByText("Mostrar desativadas (1)")).toBeInTheDocument();
    });
  });

  it("apagar mostra o que vai junto, pede confirmação e só então apaga", async () => {
    pessoas = [irma({ id: 8, nome: "Irmã Teta" })];
    impacto = { partes: 3, ausencias: 1, territorios_feitos: 0, dias_de_campo: 0 };
    await abrirEm("/irmas/8/editar");

    await usuario.click(
      await screen.findByRole("button", { name: "Apagar Irmã Teta" }),
    );

    const confirmacao = await screen.findByRole("alertdialog");
    expect(confirmacao).toHaveTextContent("Apagar Irmã Teta de vez?");
    expect(confirmacao).toHaveTextContent(
      "Vão junto: 3 partes do histórico (a parte inteira sai, inclusive a da dupla); 1 ausência.",
    );
    expect(confirmacao).toHaveTextContent("Não dá para desfazer.");
    // Nada foi apagado enquanto não confirma.
    expect(pedidos.some((p) => p.metodo === "DELETE")).toBe(false);

    await usuario.click(
      within(confirmacao).getByRole("button", { name: "Sim, apagar Irmã Teta" }),
    );

    expect(
      pedidos.find((p) => p.metodo === "DELETE" && p.caminho === "/api/pessoas/8"),
    ).toBeDefined();
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Irmã Teta apagada, com tudo o que era dela.",
    );
    expect(screen.queryByText("Irmã Teta", { selector: "a, span" })).toBeNull();
  });

  it("cancelar a confirmação não apaga nada", async () => {
    pessoas = [irma({ id: 8, nome: "Irmã Teta" })];
    await abrirEm("/irmas/8/editar");
    await usuario.click(
      await screen.findByRole("button", { name: "Apagar Irmã Teta" }),
    );
    const confirmacao = await screen.findByRole("alertdialog");
    await usuario.click(within(confirmacao).getByRole("button", { name: "Cancelar" }));

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(pedidos.some((p) => p.metodo === "DELETE")).toBe(false);
    expect(
      screen.getByRole("button", { name: "Apagar Irmã Teta" }),
    ).toBeInTheDocument();
  });

  it("sem histórico, a confirmação diz que não há nada ligado ao cadastro", async () => {
    pessoas = [irma({ id: 8, nome: "Irmã Teta" })];
    await abrirEm("/irmas/8/editar");
    await usuario.click(
      await screen.findByRole("button", { name: "Apagar Irmã Teta" }),
    );
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(
      "Não há histórico, ausência nem campo ligados ao cadastro.",
    );
  });

  it("reativa uma desativada, e ela volta para a lista de ativas", async () => {
    pessoas = [irma({ id: 9, nome: "Irmã Lambda", ativa: false })];
    await abrirEm("/irmas/9/editar");

    await usuario.click(
      await screen.findByRole("button", { name: "Reativar Irmã Lambda" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Irmã Lambda reativada.",
    );
    expect(await screen.findByText("1 ativa")).toBeInTheDocument();
    expect(screen.queryByText(/Mostrar desativadas/)).not.toBeInTheDocument();
  });

  it("reativar uma irmã sem partes exige marcar ao menos uma parte", async () => {
    pessoas = [irma({ id: 9, nome: "Irmã Lambda", ativa: false, partes: [] })];
    await abrirEm("/irmas/9/editar");

    await usuario.click(
      await screen.findByRole("button", { name: "Reativar Irmã Lambda" }),
    );

    expect(
      screen.getByText(
        "Marque pelo menos uma parte, ou marque Só ajudante, para reativar.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Iniciando conversas")).toHaveFocus();

    await usuario.click(screen.getByLabelText("Iniciando conversas"));
    await usuario.click(screen.getByRole("button", { name: "Reativar Irmã Lambda" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Irmã Lambda reativada.",
    );
    const put = pedidos.find((p) => p.metodo === "PUT");
    const corpo = put?.corpo as { partes: number[]; ativa: boolean };
    expect(corpo.ativa).toBe(true);
    expect(corpo.partes).toEqual([11]);
  });

  it("diz ao leitor de tela que a irmã está desativada", async () => {
    pessoas = [irma({ id: 10, nome: "Irmã Ômicron", ativa: false })];

    await abrirEm("/irmas");

    expect(
      await screen.findByRole("link", {
        name: "Irmã Ômicron, principal e ajudante, desativada, abrir página",
      }),
    ).toBeInTheDocument();
  });

  it("diz quando a irmã não existe", async () => {
    await abrirEm("/irmas/999/editar");

    expect(await screen.findByText(/Esta irmã não existe/)).toBeInTheDocument();
  });
});
