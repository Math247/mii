import { render, screen, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import type { Pessoa, TipoDeParte } from "../api/cliente";
import { hojeLocal } from "../ausencias";

/**
 * Testes do Cadastro de partes e dos irmãos (Parte 20).
 *
 * A API falsa guarda as partes e as pessoas e responde como o servidor:
 * a lista de partes com a Leitura primeiro, a contagem de marcadas, o 409
 * do nome repetido. As regras de verdade -- as marcas guardadas, a fila
 * que anda junta -- são do backend, e são testadas lá; aqui se testa o
 * que a tela faz com elas.
 *
 * Os nomes são inventados, pela regra de dados pessoais do projeto.
 */

const LEITURA = 21;
const INICIANDO = 11;
const EXPLICANDO = 13;
const DISCURSO = 22;
const ANTIGA = 15;

function parte(
  dados: Partial<TipoDeParte> & { id: number; nome: string },
): TipoDeParte {
  return {
    ativo: true,
    para_irmas: true,
    para_irmaos: false,
    fila: dados.id,
    primeira: false,
    ...dados,
  };
}

let tipos: TipoDeParte[];
let pessoas: Pessoa[];
let marcadas: Map<number, { irmas: number; irmaos: number }>;
let ausentes: { pessoa_id: number; ate: string }[];
let papel: string;
let pedidos: { metodo: string; caminho: string; corpo: unknown }[];
let usuario: UserEvent;

function json(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status });
}

beforeEach(() => {
  tipos = [
    parte({
      id: LEITURA,
      nome: "Leitura da Bíblia",
      para_irmas: false,
      para_irmaos: true,
      primeira: true,
    }),
    parte({ id: INICIANDO, nome: "Iniciando conversas" }),
    parte({
      id: EXPLICANDO,
      nome: "Explicando suas crenças",
      para_irmaos: true,
      fila: DISCURSO,
    }),
    parte({ id: DISCURSO, nome: "Discurso", para_irmas: false, para_irmaos: true }),
    parte({ id: ANTIGA, nome: "Parte Antiga", ativo: false }),
  ];
  pessoas = [
    {
      id: 1,
      nome: "Irmã Alfa",
      so_ajudante: false,
      ativa: true,
      partes: [INICIANDO],
      grupo: "irma",
    },
    {
      id: 2,
      nome: "Irmão Bravo",
      so_ajudante: false,
      ativa: true,
      partes: [EXPLICANDO, DISCURSO],
      grupo: "irmao",
    },
    {
      id: 3,
      nome: "Irmão Charlie",
      so_ajudante: false,
      ativa: true,
      partes: [LEITURA],
      grupo: "irmao",
    },
  ];
  marcadas = new Map();
  ausentes = [];
  papel = "administrador";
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
      const endereco = new URL(caminho, "https://mii.teste");

      if (caminho === "/api/eu") return json({ nome: "Pessoa de Teste", papel });
      if (endereco.pathname === "/api/ausentes") return json(ausentes);
      if (endereco.pathname === "/api/fila") return json([]);
      if (endereco.pathname === "/api/pares") return json([]);

      if (endereco.pathname === "/api/tipos-de-parte") {
        if (metodo === "POST") {
          const repetida = tipos.find(
            (t) => t.nome.toLowerCase() === String(corpo.nome).toLowerCase(),
          );
          if (repetida) {
            return json(
              {
                detail: repetida.ativo ? "nome_repetido" : "nome_repetido_desativada",
              },
              409,
            );
          }
          const nova = parte({ id: 100 + tipos.length, ...corpo });
          tipos.push(nova);
          return json(nova, 201);
        }
        const todas = endereco.searchParams.get("todas") === "true";
        return json(todas ? tipos : tipos.filter((t) => t.ativo));
      }
      const tipo = endereco.pathname.match(/^\/api\/tipos-de-parte\/(\d+)$/);
      if (tipo) {
        const indice = tipos.findIndex((t) => t.id === Number(tipo[1]));
        if (indice === -1) return json({ detail: "parte_nao_encontrada" }, 404);
        if (metodo === "PUT") {
          tipos[indice] = { ...(tipos[indice] as TipoDeParte), ...corpo };
        }
        const atual = tipos[indice] as TipoDeParte;
        return json({
          ...atual,
          marcadas: marcadas.get(atual.id) ?? { irmas: 0, irmaos: 0 },
        });
      }

      if (caminho === "/api/pessoas" && metodo === "GET") return json(pessoas);
      if (caminho === "/api/pessoas" && metodo === "POST") {
        const nova = { id: 100 + pessoas.length, ativa: true, ...corpo } as Pessoa;
        pessoas.push(nova);
        return json(nova, 201);
      }
      if (caminho.match(/^\/api\/pessoas\/\d+\/historico$/)) {
        return json({
          contagem: [],
          ultima: null,
          ajudantes: [],
          ultima_substituicao: null,
          substituicoes_depois: 0,
        });
      }
      if (caminho.match(/^\/api\/pessoas\/\d+\/ausencias$/)) return json([]);
      const porId = caminho.match(/^\/api\/pessoas\/(\d+)$/);
      if (porId) {
        const pessoa = pessoas.find((p) => p.id === Number(porId[1]));
        return pessoa ? json(pessoa) : json({ detail: "pessoa_nao_encontrada" }, 404);
      }
      if (caminho.startsWith("/api/semanas/")) return json({ partes: [] });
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
  return screen.findByRole("navigation", { name: "Seções" });
}

function ultimoPedido(metodo: string) {
  return pedidos.filter((p) => p.metodo === metodo).at(-1);
}

describe("a navegação", () => {
  it("tem o Cadastro de partes na coluna lateral e acende nele, e não no Início", async () => {
    const menu = await abrirEm("/");

    expect(
      within(menu)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual([
      "Início",
      "Irmãs",
      "Irmãos",
      "Registrar semana",
      "Território",
      "Cadastro de partes",
      "Cadastro do campo",
      "Eventos",
      "Usuários",
    ]);
    await usuario.click(within(menu).getByRole("link", { name: "Cadastro de partes" }));

    expect(
      await screen.findByRole("heading", { name: "Cadastro de partes", level: 1 }),
    ).toBeInTheDocument();
    // Tem item próprio no menu: é ele que acende.
    expect(
      within(menu).getByRole("link", { name: "Cadastro de partes" }),
    ).toHaveAttribute("aria-current", "page");
    expect(within(menu).getByRole("link", { name: "Início" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});

describe("o Cadastro de partes", () => {
  it("lista a Leitura primeiro, diz para quem e com quem anda junto", async () => {
    await abrirEm("/partes");

    const leitura = await screen.findByRole("link", {
      name: "Leitura da Bíblia, irmãos, sozinho, editar parte",
    });
    const links = screen
      .getAllByRole("link")
      .filter((l) => l.getAttribute("href")?.endsWith("/editar"));
    expect(links[0]).toBe(leitura);
    expect(
      screen.getByRole("link", {
        name: "Explicando suas crenças, irmãs, em dupla, e irmãos, sozinho, para irmãos anda junto com discurso, editar parte",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Para irmãos, anda junto com Explicando suas crenças."),
    ).toBeInTheDocument();
    // A desativada fica recolhida, ao alcance.
    expect(screen.getByText("Mostrar desativadas (1)")).toBeInTheDocument();
  });

  it("quem só consulta vê a lista, sem botão e sem links", async () => {
    papel = "consulta";
    await abrirEm("/partes");

    expect(await screen.findByText("Leitura da Bíblia")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Cadastrar parte" })).toBeNull();
    expect(screen.queryByRole("link", { name: /editar parte/ })).toBeNull();
  });

  it("cadastrar recusa sem nome e sem quem pode fazer, levando o foco ao que falta", async () => {
    await abrirEm("/partes/nova");
    const salvar = await screen.findByRole("button", { name: "Salvar parte" });

    await usuario.click(salvar);
    expect(screen.getByText("Informe o nome.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveFocus();

    await usuario.type(screen.getByLabelText("Nome"), "Parte Nova");
    await usuario.click(salvar);
    expect(screen.getByText("Escolha quem pode fazer esta parte.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Irmãs" })).toHaveFocus();
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
  });

  it("cadastrar grava e diz o próximo passo", async () => {
    await abrirEm("/partes/nova");
    await usuario.type(await screen.findByLabelText("Nome"), "Parte Nova");
    await usuario.click(screen.getByRole("radio", { name: "Irmãos" }));
    // O apoio diz como a parte é feita.
    expect(screen.getByRole("radio", { name: "Irmãos" })).toHaveAccessibleDescription(
      "Sozinho.",
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar parte" }));

    expect(
      await screen.findByText(
        "Parte cadastrada: Parte Nova. Para alguém poder fazê-la, marque-a no cadastro de cada irmão.",
      ),
    ).toBeInTheDocument();
    expect(ultimoPedido("POST")?.corpo).toEqual({
      nome: "Parte Nova",
      para_irmas: false,
      para_irmaos: true,
    });
  });

  it("nome repetido é erro no campo, e a desativada pede para reativar", async () => {
    await abrirEm("/partes/nova");
    const nome = await screen.findByLabelText("Nome");
    await usuario.type(nome, "discurso");
    await usuario.click(screen.getByRole("radio", { name: "Irmãos" }));
    await usuario.click(screen.getByRole("button", { name: "Salvar parte" }));

    expect(
      await screen.findByText("Já existe uma parte com este nome."),
    ).toBeInTheDocument();
    expect(nome).toHaveFocus();

    await usuario.clear(nome);
    await usuario.type(nome, "Parte Antiga");
    await usuario.click(screen.getByRole("button", { name: "Salvar parte" }));
    expect(
      await screen.findByText(
        "Já existe uma parte desativada com este nome. Para usá-la de novo, reative-a em Mostrar desativadas.",
      ),
    ).toBeInTheDocument();
  });

  it("tirar as irmãs de uma parte em uso diz quantas perdem, e salva sem perguntar", async () => {
    marcadas.set(INICIANDO, { irmas: 14, irmaos: 0 });
    tipos.push(parte({ id: 16, nome: "Outra de irmãs" }));
    await abrirEm(`/partes/${INICIANDO}/editar`);
    await usuario.click(await screen.findByRole("radio", { name: "Irmãos" }));

    const efeito = screen.getByText(/Hoje, 14 irmãs estão marcadas para esta parte/);
    expect(efeito).toHaveTextContent(
      "Hoje, 14 irmãs estão marcadas para esta parte. Sem as irmãs, elas deixam de poder fazê-la. As marcas ficam guardadas e voltam se as irmãs forem incluídas de novo. As semanas já registradas não mudam.",
    );
    expect(efeito).toHaveAttribute("role", "status");

    await usuario.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(
      await screen.findByText(
        "Alterações salvas. Iniciando conversas agora é só de irmãos; as marcas das irmãs ficaram guardadas.",
      ),
    ).toBeInTheDocument();
    expect(ultimoPedido("PUT")?.corpo).toEqual({
      nome: "Iniciando conversas",
      para_irmas: false,
      para_irmaos: true,
      ativo: true,
    });
  });

  it("sem outra parte de irmãs, avisa que nenhuma poderá ser principal", async () => {
    marcadas.set(INICIANDO, { irmas: 0, irmaos: 0 });
    // Explicando também é de irmãs: tirá-la dos dois, só para o caso.
    tipos = tipos.map((t) => (t.id === EXPLICANDO ? { ...t, para_irmas: false } : t));
    await abrirEm(`/partes/${INICIANDO}/editar`);
    await usuario.click(await screen.findByRole("radio", { name: "Irmãos" }));

    expect(
      screen.getByText(
        "Nenhuma outra parte ativa é de irmãs: sem esta, nenhuma irmã poderá ser principal.",
      ),
    ).toBeInTheDocument();
  });

  it("devolver os irmãos a Explicando diz quem passa a fazê-la, pela fila", async () => {
    tipos = tipos.map((t) => (t.id === EXPLICANDO ? { ...t, para_irmaos: false } : t));
    marcadas.set(EXPLICANDO, { irmas: 3, irmaos: 6 });
    await abrirEm(`/partes/${EXPLICANDO}/editar`);

    expect(
      await screen.findByText(
        "Para irmãos, esta parte anda junto com Discurso: quem faz uma faz a outra.",
      ),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole("radio", { name: "Irmãs e irmãos" }));

    expect(
      screen.getByText(
        "Para irmãos, esta parte anda junto com Discurso. Os 6 irmãos que fazem Discurso passam a poder fazer esta também.",
      ),
    ).toBeInTheDocument();
  });

  it("a Leitura não se desativa nem sai dos irmãos, mas se renomeia", async () => {
    await abrirEm(`/partes/${LEITURA}/editar`);

    expect(await screen.findByLabelText("Nome")).toHaveValue("Leitura da Bíblia");
    expect(
      screen.getByRole("group", { name: "Quem pode fazer" }),
    ).toHaveAccessibleDescription(
      "É a primeira parte de toda semana, e é sempre de irmãos.",
    );
    expect(screen.queryByRole("radio", { name: "Irmãs" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Irmãos" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Irmãs e irmãos" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Desativar/ })).toBeNull();
  });

  it("acrescentar um grupo, sem fila em comum, não diz nada", async () => {
    marcadas.set(INICIANDO, { irmas: 14, irmaos: 0 });
    await abrirEm(`/partes/${INICIANDO}/editar`);
    await usuario.click(await screen.findByRole("radio", { name: "Irmãs e irmãos" }));

    expect(screen.queryByText(/Hoje,/)).toBeNull();
  });
});

describe("os irmãos", () => {
  it("a lista mostra só irmãos, com as partes pelo nome e a ausência", async () => {
    const hoje = hojeLocal();
    ausentes = [{ pessoa_id: 2, ate: "2999-10-12" }];
    await abrirEm("/irmaos");

    expect(
      await screen.findByRole("link", {
        name: "Irmão Bravo, explicando suas crenças e discurso, ausente até 12/10/2999, abrir página",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Irmão Charlie, leitura da bíblia, abrir página",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Irmã Alfa")).toBeNull();
    expect(screen.getByText("2 ativos")).toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho === `/api/ausentes?em=${hoje}`)).toBe(true);
  });

  it("sem parte de irmãos, a lista avisa e o botão de cadastrar continua", async () => {
    tipos = tipos.map((t) => ({ ...t, para_irmaos: false, para_irmas: true }));
    await abrirEm("/irmaos");

    expect(
      await screen.findByRole("heading", { name: "Ainda não há partes para irmãos." }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Abrir o Cadastro de partes" }),
    ).toHaveAttribute("href", "/partes");
    expect(screen.getByRole("link", { name: "Cadastrar irmão" })).toBeInTheDocument();
  });

  it("o formulário tem uma caixa por fila, e marcar a dupla manda as duas partes", async () => {
    await abrirEm("/irmaos/novo");

    const dupla = await screen.findByRole("checkbox", {
      name: "Explicando suas crenças e Discurso",
    });
    expect(dupla).toHaveAccessibleDescription(
      "As duas andam juntas: quem faz uma faz a outra.",
    );
    expect(
      screen.getByRole("checkbox", { name: "Leitura da Bíblia" }),
    ).toBeInTheDocument();
    // Nada de dupla para quem faz sozinho, e nenhuma parte só de irmãs.
    expect(screen.queryByRole("checkbox", { name: "Só ajudante" })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: "Iniciando conversas" })).toBeNull();
    expect(
      screen.getByRole("group", { name: "Partes que pode fazer" }),
    ).toBeInTheDocument();

    await usuario.type(screen.getByLabelText("Nome"), "Irmão Delta");
    await usuario.click(dupla);
    await usuario.click(screen.getByRole("button", { name: "Salvar irmão" }));

    expect(await screen.findByText("Irmão Delta cadastrado.")).toBeInTheDocument();
    expect(ultimoPedido("POST")?.corpo).toEqual({
      nome: "Irmão Delta",
      so_ajudante: false,
      partes: [EXPLICANDO, DISCURSO],
      dirigente: false,
      superintendente: false,
      anciao: false,
      grupo: "irmao",
    });
  });

  it("cadastrar irmão já como desativado tira as partes da tela e salva sem partes", async () => {
    await abrirEm("/irmaos/novo");

    expect(
      await screen.findByRole("group", { name: "Partes que pode fazer" }),
    ).toBeInTheDocument();

    await usuario.type(screen.getByLabelText("Nome"), "Irmão Inativo");
    await usuario.click(screen.getByLabelText("Cadastrar como desativado"));

    expect(
      screen.queryByRole("group", { name: "Partes que pode fazer" }),
    ).not.toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Salvar irmão" }));

    expect(
      await screen.findByText("Irmão Inativo cadastrado fora da escala."),
    ).toBeInTheDocument();
    expect(ultimoPedido("POST")?.corpo).toEqual({
      nome: "Irmão Inativo",
      so_ajudante: false,
      partes: [],
      dirigente: false,
      superintendente: false,
      anciao: false,
      grupo: "irmao",
      ativa: false,
    });
  });

  it("sem parte marcada, recusa sem falar em Só ajudante", async () => {
    await abrirEm("/irmaos/novo");
    await usuario.type(await screen.findByLabelText("Nome"), "Irmão Eco");
    await usuario.click(screen.getByRole("button", { name: "Salvar irmão" }));

    expect(
      screen.getByText(
        "Marque pelo menos uma parte, ou marque Dirigente do campo, Superintendente de circuito ou Ancião.",
      ),
    ).toBeInTheDocument();
  });

  it("o irmão pode ser superintendente de circuito sem nenhuma parte, e a irmã não tem essa caixa", async () => {
    await abrirEm("/irmaos/novo");
    await usuario.type(await screen.findByLabelText("Nome"), "Irmão Circuito");
    const caixa = screen.getByRole("checkbox", { name: "Superintendente de circuito" });
    expect(caixa).toHaveAccessibleDescription(
      /Só um irmão é o superintendente: marcar este tira a marca do atual/,
    );
    await usuario.click(caixa);
    await usuario.click(screen.getByRole("button", { name: "Salvar irmão" }));
    expect(await screen.findByText("Irmão Circuito cadastrado.")).toBeInTheDocument();
    expect(ultimoPedido("POST")?.corpo).toMatchObject({
      nome: "Irmão Circuito",
      partes: [],
      superintendente: true,
    });
  });

  it("o irmão pode ser salvo só como ancião, sem nenhuma parte, e a irmã não tem essa caixa", async () => {
    await abrirEm("/irmaos/novo");
    await usuario.type(await screen.findByLabelText("Nome"), "Irmão Ancião");
    const caixa = screen.getByRole("checkbox", { name: "Ancião" });
    expect(caixa).toHaveAccessibleDescription(/pode haver vários/);
    await usuario.click(caixa);
    await usuario.click(screen.getByRole("button", { name: "Salvar irmão" }));
    expect(await screen.findByText("Irmão Ancião cadastrado.")).toBeInTheDocument();
    expect(ultimoPedido("POST")?.corpo).toMatchObject({
      nome: "Irmão Ancião",
      partes: [],
      anciao: true,
      dirigente: false,
      superintendente: false,
    });

    await abrirEm("/irmas/nova");
    await screen.findByLabelText("Nome");
    expect(screen.queryByRole("checkbox", { name: "Ancião" })).toBeNull();
  });

  it("a irmã não tem a caixa de superintendente de circuito", async () => {
    await abrirEm("/irmas/nova");
    await screen.findByLabelText("Nome");
    expect(
      screen.queryByRole("checkbox", { name: "Superintendente de circuito" }),
    ).toBeNull();
  });

  it("o formulário da irmã não mostra as partes só de irmãos", async () => {
    await abrirEm("/irmas/nova");

    expect(
      await screen.findByRole("checkbox", { name: "Iniciando conversas" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Explicando suas crenças" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Leitura da Bíblia" })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: "Discurso" })).toBeNull();
  });

  it("a página do irmão tem uma linha por fila e as ausências, e nada de dupla", async () => {
    await abrirEm("/irmaos/3");

    const partes = await screen.findByRole("region", { name: "Partes que pode fazer" });
    // Uma linha por fila; a de duas partes traz as sublinhas dentro dela.
    const filas = [...(partes.querySelector("ul")?.children ?? [])];
    expect(filas).toHaveLength(2);
    expect(filas[0]).toHaveTextContent(/^Leitura da Bíblia/);
    expect(filas[1]).toHaveTextContent(
      /^Explicando suas crenças e DiscursoNão faz esta parte/,
    );
    expect(screen.queryByRole("heading", { name: "Ajudantes" })).toBeNull();
    // A última parte diz a parte, e não o papel (Parte 21).
    expect(screen.getByRole("heading", { name: "Última parte" })).toBeInTheDocument();
    // "Não o sugere" só vale na Parte 22; até lá, o efeito que existe.
    expect(
      await screen.findByText(
        "Marque aqui os dias em que ele não pode fazer parte. Nesses dias, o Mii não o sugere.",
      ),
    ).toBeInTheDocument();
  });

  it("o formulário de ausência do irmão promete o que o Mii faz: não o sugere", async () => {
    await abrirEm("/irmaos/3");

    await usuario.click(
      await screen.findByRole("button", { name: "Acrescentar ausência" }),
    );

    expect(
      screen.getByText(
        "Os dois dias contam. Nesse período, o Mii não o sugere. Não é preciso dizer o motivo.",
      ),
    ).toBeInTheDocument();
  });

  it("o irmão aberto pelo endereço de irmã vai para o dele, e o menu acompanha", async () => {
    const menu = await abrirEm("/irmas/3");

    expect(
      await screen.findByRole("heading", { name: "Partes que pode fazer" }),
    ).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: "Irmãos" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
