import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import type { Parte, Pessoa } from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { dataDaFila } from "../datas";
import { dataInicialDaReuniao } from "../reuniao";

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
].map((t) => ({
  ...t,
  ativo: true,
  para_irmas: true,
  para_irmaos: false,
  fila: t.id,
  primeira: false,
}));

// As partes que a API falsa devolve. Os testes da parte de irmão
// acrescentam a Leitura e o Discurso, e abrem Explicando aos irmãos.
let tipos: typeof TIPOS;
let pessoas: Pessoa[];
let semanas: Map<string, Parte[]>;
let papel: string;
let falhasDaSemana: number;
let falharFila: boolean;
/** Os eventos da semana que a API devolve (reunião em outro dia, sem reunião). */
let eventosDaApi: unknown[];
let falharPares: boolean;
// Enquanto for uma promessa pendente, a resposta dos pares espera por ela.
// É o que deixa o teste olhar a tela no instante entre o pedido e a
// resposta, que é onde mora a etiqueta errada.
let segurarPares: Promise<void> | null;
// A sugestão falsa: previsível de propósito. Estas variáveis a fazem
// falhar, segurar a resposta, não achar dupla, ou dar etiquetas.
let falharSugestao: boolean;
let segurarSugestao: Promise<void> | null;
let semSugestao: boolean;
let etiquetasDaSugestao: string[];
// As ausências de cada pessoa, como o servidor as guardaria.
let ausencias: Map<number, { id: number; inicio: string; fim: string }[]>;
let proximaAusencia: number;
// Segura a resposta da fila para uma data, para o teste olhar o instante
// em que a fila da data anterior ainda está na tela.
let segurarFila: { data: string; ate: Promise<void> } | null;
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
  // Como no servidor: a parte em que ela só cobriu outra irmã conta no par
  // e na contagem, mas não é a "última" -- nem aqui, nem na fila.
  const cobriu = (d: (typeof todas)[number]) =>
    (d.principal_id === pessoaId && d.principal_substituta) ||
    (d.ajudante_id === pessoaId && d.ajudante_substituta);
  const dela = todas
    .filter((d) => d.principal_id === pessoaId || d.ajudante_id === pessoaId)
    .sort((a, b) => b.data.localeCompare(a.data));
  const ultima = dela.find((d) => !cobriu(d));
  const cobertas = dela.filter(cobriu);
  const substituicao = cobertas[0];
  return {
    ultima_substituicao: substituicao
      ? {
          data: substituicao.data,
          papel: substituicao.principal_id === pessoaId ? "principal" : "ajudante",
          tipo_de_parte_id: substituicao.tipo_de_parte_id,
        }
      : null,
    substituicoes_depois: cobertas.filter((d) => !ultima || d.data > ultima.data)
      .length,
    contagem: [...contagem].map(([tipo_de_parte_id, quantidade]) => ({
      tipo_de_parte_id,
      quantidade,
    })),
    ultima: ultima
      ? {
          data: ultima.data,
          papel: ultima.principal_id === pessoaId ? "principal" : "ajudante",
          tipo_de_parte_id: ultima.tipo_de_parte_id,
        }
      : null,
    ajudantes: [
      ...new Set(
        todas
          .filter((d) => d.principal_id === pessoaId && d.ajudante_id !== null)
          .map((d) => d.ajudante_id),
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
  // Como no servidor: a fila é das irmãs, e a parte de irmão (sem ajudante)
  // fica de fora.
  const deDupla = designacoes(sem).filter((d) => d.ajudante_id !== null);
  for (const d of deDupla.sort((a, b) => a.data.localeCompare(b.data))) {
    if (!d.principal_substituta) {
      ultima.set(d.principal_id, { data: d.data, papel: "principal" });
    }
    if (d.ajudante_id !== null && !d.ajudante_substituta) {
      ultima.set(d.ajudante_id, { data: d.data, papel: "ajudante" });
    }
  }
  return pessoas
    .filter((p) => p.ativa && p.grupo === "irma")
    .sort(
      (a, b) =>
        (ultima.get(a.id)?.data ?? "").localeCompare(ultima.get(b.id)?.data ?? "") ||
        a.nome.localeCompare(b.nome, "pt-BR"),
    )
    .map((p, i) => ({
      pessoa_id: p.id,
      posicao: i + 1,
      ultima: ultima.get(p.id) ?? null,
      ausente_ate: null as string | null,
    }));
}

/** A ausência que cobre a data, com o maior fim. (Os testes não colam períodos.) */
function ausenteEm(pessoaId: number, data: string | null): string | null {
  if (!data) return null;
  const fins = (ausencias.get(pessoaId) ?? [])
    .filter((a) => a.inicio <= data && a.fim >= data)
    .map((a) => a.fim)
    .sort();
  return fins.at(-1) ?? null;
}

function pares(sem: string | null) {
  const vistos = new Set<string>();
  return designacoes(sem)
    .filter((d) => d.ajudante_id !== null)
    .map((d) => ({ principal_id: d.principal_id, ajudante_id: d.ajudante_id }))
    .filter((p) => {
      const chave = `${p.principal_id}>${p.ajudante_id}`;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    });
}

/**
 * As filas dos irmãos como o servidor as calcula: uma por fila do cadastro,
 * só com os irmãos ativos que a fazem, por quem fez há mais tempo na fila
 * (a última parte **daquela fila**, sem as de quem só cobriu).
 */
function filasDosIrmaos(sem: string | null, em: string | null) {
  const porFila = new Map<number, typeof tipos>();
  for (const t of tipos.filter((t) => t.ativo && t.para_irmaos)) {
    porFila.set(t.fila, [...(porFila.get(t.fila) ?? []), t]);
  }
  return [...porFila].map(([fila, doGrupo]) => {
    const ids = doGrupo.map((t) => t.id);
    const ultima = new Map<number, { data: string; tipo_de_parte_id: number }>();
    for (const d of designacoes(sem).sort((a, b) => a.data.localeCompare(b.data))) {
      if (ids.includes(d.tipo_de_parte_id) && d.ajudante_id === null) {
        if (!d.principal_substituta) {
          ultima.set(d.principal_id, {
            data: d.data,
            tipo_de_parte_id: d.tipo_de_parte_id,
          });
        }
      }
    }
    const membros = pessoas
      .filter(
        (p) => p.ativa && p.grupo === "irmao" && p.partes.some((i) => ids.includes(i)),
      )
      .sort(
        (a, b) =>
          (ultima.get(a.id)?.data ?? "").localeCompare(ultima.get(b.id)?.data ?? "") ||
          a.nome.localeCompare(b.nome, "pt-BR"),
      );
    return {
      fila,
      tipos: ids,
      pessoas: membros.map((p, i) => ({
        pessoa_id: p.id,
        posicao: i + 1,
        ultima: ultima.get(p.id) ?? null,
        ausente_ate: ausenteEm(p.id, em),
      })),
    };
  });
}

/** Quem tem parte em outra data do mês de `em`, como o servidor responde. */
function noMesFalso(em: string) {
  const mapa = new Map<number, string[]>();
  for (const d of designacoes(em)) {
    if (!d.data.startsWith(em.slice(0, 7))) continue;
    for (const id of [d.principal_id, d.ajudante_id]) {
      if (id !== null) mapa.set(id, [...(mapa.get(id) ?? []), d.data]);
    }
  }
  return [...mapa].map(([pessoa_id, dias]) => ({ pessoa_id, dias: dias.sort() }));
}

type PedidoDeSugestao = {
  data: string;
  partes: {
    tipo_de_parte_id: number | null;
    principal_id: number | null;
    ajudante_id: number | null;
    evitar: { principal_id: number; ajudante_id: number }[];
    grupo?: string;
    evitar_irmaos?: number[];
  }[];
  ocupadas: number[];
};

/**
 * Uma sugestão simples, para os testes preverem o resultado: a primeira da
 * fila que pode ser principal naquela parte, com a primeira da fila que
 * sobra como ajudante, sem repetir quem já está na semana nem as duplas
 * recusadas. As regras de verdade são do backend, e são testadas lá.
 */
function sugerir(pedido: PedidoDeSugestao) {
  const ordem = fila(pedido.data).flatMap((f) =>
    pessoas.filter((p) => p.id === f.pessoa_id),
  );
  const naSemana = new Set(pedido.ocupadas);
  for (const parte of pedido.partes) {
    if (parte.principal_id) naSemana.add(parte.principal_id);
    if (parte.ajudante_id) naSemana.add(parte.ajudante_id);
  }
  return pedido.partes.map((parte) => {
    if (parte.grupo === "irmao") {
      // Uma pessoa só. O que o dono escolheu volta como está; senão, o
      // primeiro da fila da parte, deixando para depois quem tem parte no mês.
      if (parte.principal_id) {
        return { principal_id: parte.principal_id, ajudante_id: null, etiquetas: [] };
      }
      if (semSugestao) return null;
      const daFila = filasDosIrmaos(pedido.data, pedido.data).find((f) =>
        f.tipos.includes(parte.tipo_de_parte_id ?? 0),
      );
      const recusados = new Set(parte.evitar_irmaos ?? []);
      const livres = (daFila?.pessoas ?? []).filter(
        (p) =>
          !naSemana.has(p.pessoa_id) && !recusados.has(p.pessoa_id) && !p.ausente_ate,
      );
      const comMes = new Set(noMesFalso(pedido.data).map((m) => m.pessoa_id));
      const escolhido = livres.find((p) => !comMes.has(p.pessoa_id)) ?? livres[0];
      if (!escolhido) return null;
      naSemana.add(escolhido.pessoa_id);
      return { principal_id: escolhido.pessoa_id, ajudante_id: null, etiquetas: [] };
    }
    if (parte.principal_id && parte.ajudante_id) {
      return {
        principal_id: parte.principal_id,
        ajudante_id: parte.ajudante_id,
        etiquetas: [],
      };
    }
    if (semSugestao) return null;
    const recusadas = new Set(
      parte.evitar.map((e) => `${e.principal_id}>${e.ajudante_id}`),
    );
    const principais = parte.principal_id
      ? [parte.principal_id]
      : ordem
          .filter(
            (p) =>
              !naSemana.has(p.id) &&
              !p.so_ajudante &&
              p.partes.includes(parte.tipo_de_parte_id ?? 0),
          )
          .map((p) => p.id);
    for (const principal of principais) {
      const ajudantes = parte.ajudante_id
        ? [parte.ajudante_id]
        : ordem
            .filter((p) => !naSemana.has(p.id) && p.id !== principal)
            .map((p) => p.id);
      for (const ajudante of ajudantes) {
        if (recusadas.has(`${principal}>${ajudante}`)) continue;
        naSemana.add(principal);
        naSemana.add(ajudante);
        return {
          principal_id: principal,
          ajudante_id: ajudante,
          etiquetas: etiquetasDaSugestao,
        };
      }
    }
    return null;
  });
}

beforeEach(() => {
  pessoas = [
    {
      id: 1,
      nome: "Irmã Alfa",
      so_ajudante: false,
      ativa: true,
      grupo: "irma",
      partes: [INICIANDO, CULTIVANDO],
    },
    {
      id: 2,
      nome: "Irmã Beta",
      so_ajudante: true,
      ativa: true,
      grupo: "irma",
      partes: [],
    },
    {
      id: 3,
      nome: "Irmã Gama",
      so_ajudante: false,
      ativa: true,
      grupo: "irma",
      partes: [INICIANDO],
    },
    {
      id: 4,
      nome: "Irmã Delta",
      so_ajudante: false,
      ativa: true,
      grupo: "irma",
      partes: [INICIANDO, FAZENDO],
    },
    {
      id: 5,
      nome: "Irmã Ômicron",
      so_ajudante: false,
      ativa: false,
      grupo: "irma",
      partes: [INICIANDO],
    },
  ];
  tipos = TIPOS;
  semanas = new Map();
  papel = "administrador";
  falhasDaSemana = 0;
  falharFila = false;
  eventosDaApi = [];
  falharPares = false;
  segurarPares = null;
  falharSugestao = false;
  segurarSugestao = null;
  semSugestao = false;
  etiquetasDaSugestao = [];
  ausencias = new Map();
  proximaAusencia = 1;
  segurarFila = null;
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
      if (caminho.startsWith("/api/tipos-de-parte")) return json(tipos);
      if (caminho === "/api/pessoas") return json(pessoas);

      const endereco = new URL(caminho, "https://mii.teste");
      const sem = endereco.searchParams.get("sem");
      if (endereco.pathname === "/api/filas-dos-irmaos") {
        return json(filasDosIrmaos(sem, endereco.searchParams.get("em")));
      }
      if (endereco.pathname === "/api/no-mes") {
        return json(noMesFalso(endereco.searchParams.get("em") ?? ""));
      }
      if (endereco.pathname === "/api/eventos") return json(eventosDaApi);
      if (endereco.pathname === "/api/ausentes") {
        const em = endereco.searchParams.get("em");
        return json(
          pessoas.flatMap((p) => {
            const ate = ausenteEm(p.id, em);
            return ate ? [{ pessoa_id: p.id, ate }] : [];
          }),
        );
      }
      if (endereco.pathname === "/api/fila") {
        const em = endereco.searchParams.get("em");
        if (segurarFila && (em ?? "") === segurarFila.data) await segurarFila.ate;
        return falharFila
          ? json({ detail: "erro" }, 500)
          : json(
              fila(sem).map((p) => ({ ...p, ausente_ate: ausenteEm(p.pessoa_id, em) })),
            );
      }
      const daPessoa = endereco.pathname.match(
        /^\/api\/pessoas\/(\d+)\/ausencias(?:\/(\d+))?$/,
      );
      if (daPessoa) {
        const pessoaId = Number(daPessoa[1]);
        const lista = ausencias.get(pessoaId) ?? [];
        if (metodo === "POST") {
          const nova = {
            id: proximaAusencia++,
            ...(corpo as { inicio: string; fim: string }),
          };
          ausencias.set(pessoaId, [...lista, nova]);
          return json(nova, 201);
        }
        if (metodo === "DELETE") {
          const alvo = Number(daPessoa[2]);
          if (!lista.some((a) => a.id === alvo)) {
            return json({ detail: "ausencia_nao_encontrada" }, 404);
          }
          ausencias.set(
            pessoaId,
            lista.filter((a) => a.id !== alvo),
          );
          return new Response(null, { status: 204 });
        }
        return json(lista);
      }
      if (endereco.pathname === "/api/sugestao" && metodo === "POST") {
        if (segurarSugestao) await segurarSugestao;
        if (falharSugestao) return json({ detail: "erro" }, 500);
        return json({ partes: sugerir(corpo as PedidoDeSugestao) });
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
  const parte = screen.getByRole("region", { name: new RegExp(`^Parte ${n}\\b`) });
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
  if (esperarFila) await screen.findAllByText("1º");
  return data;
}

/** Os textos das linhas da fila, na ordem em que aparecem. */
function linhasDaFila(): string[] {
  const fila = screen
    .getByText("Ver a fila das irmãs")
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
    // Depois de salvar, a data segue para a reunião da semana seguinte.
    expect(screen.getByLabelText("Data da reunião")).toHaveValue("2026-09-30");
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
    const parte2Antes = screen.getByRole("region", { name: /^Parte 2\b/ });
    // Os campos de pessoa aparecem com a parte escolhida.
    await usuario.selectOptions(
      within(parte2Antes).getByLabelText("Qual parte"),
      "Cultivando o interesse",
    );
    expect(
      within(within(parte2Antes).getByLabelText("Ajudante")).getByRole("option", {
        name: "Irmã Beta · já na Parte 1 · 2º na fila · nunca fez",
      }),
    ).toBeInTheDocument();
    await preencher(2, "Cultivando o interesse", "Irmã Gama", "Irmã Beta");

    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));

    const parte2 = screen.getByRole("region", { name: /^Parte 2\b/ });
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
    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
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
    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    expect(within(parte).getByLabelText("Principal")).toHaveDisplayValue(
      /^Irmã Alfa( · |$)/,
    );

    await escolher(within(parte).getByLabelText("Ajudante"), "Irmã Gama");
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));

    expect(
      await avisoDeSucesso(/Semana de 23\/09\/2026 corrigida/),
    ).toBeInTheDocument();
    expect(semanas.get("2026-09-23")).toEqual([
      {
        tipo_de_parte_id: INICIANDO,
        principal_id: 1,
        ajudante_id: 3,
        principal_substituta: false,
        ajudante_substituta: false,
      },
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

    // O formulário recomeça: a parte em branco, sem campo de pessoa.
    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    await waitFor(() =>
      expect(within(parte).getByLabelText("Qual parte")).toHaveDisplayValue(
        "Escolha a parte",
      ),
    );
    expect(within(parte).queryByLabelText("Principal")).not.toBeInTheDocument();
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

    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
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
    const parte2 = screen.getByRole("region", { name: /^Parte 2\b/ });
    expect(within(parte2).getByLabelText("Qual parte")).toHaveFocus();

    // Remover a última leva o foco para "Acrescentar parte".
    await usuario.click(
      within(parte2).getByRole("button", { name: "Remover a Parte 2" }),
    );
    expect(acrescentar).toHaveFocus();

    await usuario.click(acrescentar);
    expect(
      within(screen.getByRole("region", { name: /^Parte 2\b/ })).getByLabelText(
        "Qual parte",
      ),
    ).toHaveFocus();
  });

  it("o foco vai ao primeiro campo com problema, também dentro das partes", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");

    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));

    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    expect(within(parte).getByLabelText("Qual parte")).toHaveFocus();
    expect(within(parte).getByLabelText("Qual parte")).toHaveAccessibleDescription(
      "Escolha qual é a parte.",
    );
  });

  it("na ajudante, a principal da mesma parte vem marcada", async () => {
    await abrirSemana();
    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    await usuario.selectOptions(
      within(parte).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );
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

    const parte2 = screen.getByRole("region", { name: /^Parte 2\b/ });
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

    const detalhes = screen.getByText("Ver a fila das irmãs").closest("details");
    const parte1 = screen.getByRole("region", { name: /^Parte 1\b/ });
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

    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    await usuario.selectOptions(
      within(parte).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );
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

    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    expect(await within(parte).findByText(JA_ACONTECEU)).toBeInTheDocument();
    const ajudante = within(parte).getByLabelText("Ajudante");
    // A regra do mês fala das mesmas irmãs (as duas têm parte em setembro), e o
    // par repetido vem junto na descrição.
    expect(ajudante).toHaveAccessibleDescription(expect.stringContaining(JA_ACONTECEU));
    expect(within(parte).getByLabelText("Principal")).toHaveAccessibleDescription(
      expect.stringContaining(JA_ACONTECEU),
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
    // A fila não leva `sem`: ela é a do histórico inteiro, e não muda
    // conforme a semana que a tela mostra. A data vai só como `em`.
    await waitFor(() =>
      expect(
        pedidos.some((p) => p.caminho.startsWith("/api/fila?em=2026-09-23")),
      ).toBe(true),
    );
    expect(pedidos.some((p) => /\/api\/fila[^s]*[?&]sem=/.test(p.caminho))).toBe(false);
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
    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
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
    // O roubo viria de um efeito, depois de a fila aparecer: sem o `act`
    // vazio, o foco seria conferido antes de ele ter a chance de rodar.
    await act(async () => {});
    expect(data).toHaveFocus();
  });

  it("sem a fila, o formulário funciona em ordem alfabética, e dá para tentar de novo", async () => {
    falharFila = true;
    const data = await abrirSemana({ esperarFila: false });

    expect(
      await screen.findByText(/Não foi possível carregar a fila\. Você pode registrar/),
    ).toBeInTheDocument();
    expect(screen.getByText("Ver a fila das irmãs (não carregou)")).toBeInTheDocument();
    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    await usuario.selectOptions(
      within(parte).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );
    const pelo = within(parte).getByRole("group", { name: "Pelo cadastro" });
    expect(
      within(pelo)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Irmã Alfa", "Irmã Delta", "Irmã Gama"]);
    // O erro da fila não rouba o foco de quem está preenchendo. O roubo
    // iria para o botão, e viria de um efeito: o `act` vazio deixa os
    // efeitos pendentes rodarem antes de conferir, ou a afirmação passaria
    // no vazio.
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Tentar de novo" })).not.toHaveFocus();

    await usuario.type(data, "2026-09-23");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");
    // Salvar pede a fila de novo (a data vai para a semana seguinte), e ela falha outra
    // vez. Sem segurar essa resposta, o teste não sabe quando ela chega: se
    // ligasse a fila e clicasse antes, a recarga traria a fila sozinha, o
    // botão sairia da tela no meio do clique, e o foco ficaria onde estava.
    let soltar = () => {};
    segurarFila = {
      data: "2026-09-30",
      ate: new Promise((resolver) => {
        soltar = resolver;
      }),
    };
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/)).toBeTruthy();
    expect(await screen.findByText("Carregando a fila…")).toBeInTheDocument();
    soltar();
    expect(
      await screen.findByText(/Não foi possível carregar a fila/),
    ).toBeInTheDocument();

    falharFila = false;
    await usuario.click(screen.getByRole("button", { name: "Tentar de novo" }));
    const primeira = await screen.findByText("1º");
    // O botão sumiu; o foco vai para a lista que chegou -- num efeito,
    // depois de ela aparecer, e por isso a espera.
    await waitFor(() => expect(primeira.closest("ol")?.parentElement).toHaveFocus());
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

    const painel = screen.getByRole("complementary", { name: "Fila das irmãs" });
    expect(within(painel).getByText("1º")).toBeInTheDocument();
    expect(screen.queryByText("Ver a fila das irmãs")).not.toBeInTheDocument();
    // Uma lista só: o leitor de tela não a lê duas vezes.
    expect(screen.getAllByText("1º")).toHaveLength(1);
  });
});

describe("a sugestão de duplas", () => {
  const FORA_DA_ORDEM = "Fora da ordem do rodízio";
  const TROCADO = "Trocado por você";

  function parte(n: number) {
    return screen.getByRole("region", { name: new RegExp(`^Parte ${n}\\b`) });
  }

  async function tipo(n: number, nome = "Iniciando conversas") {
    await usuario.selectOptions(within(parte(n)).getByLabelText("Qual parte"), nome);
  }

  function valor(n: number, campo: "Principal" | "Ajudante") {
    return within(parte(n)).getByLabelText(campo);
  }

  const nomeDe = (nome: string) => new RegExp(`^${nome}( · |$)`);

  function pedidosDeSugestao() {
    return pedidos.filter((p) => p.caminho === "/api/sugestao");
  }

  async function prontaParaPreencher() {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText("1º");
    return data;
  }

  it("completa o que está em branco, mantém o que foi escolhido e leva o foco à primeira sugerida", async () => {
    await prontaParaPreencher();
    await tipo(1);
    await escolher(valor(1, "Principal"), "Irmã Gama");
    await usuario.click(screen.getByRole("button", { name: /Acrescentar parte/ }));
    await tipo(2);

    await usuario.click(screen.getByRole("button", { name: "Preencher" }));

    // A Gama, escolhida à mão, ficou. O resto veio da fila, sem repetir
    // ninguém: Alfa é a 1ª, Beta só ajuda, Delta vem depois.
    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Alfa")),
    );
    expect(valor(1, "Principal")).toHaveDisplayValue(nomeDe("Irmã Gama"));
    expect(valor(2, "Principal")).toHaveDisplayValue(nomeDe("Irmã Delta"));
    expect(valor(2, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Beta"));
    // O foco e o destaque vêm de efeitos, que o React roda numa tarefa
    // depois de desenhar os valores: ver o valor não garante nenhum dos
    // dois. Os efeitos de um mesmo desenho rodam juntos, então esperar o
    // foco basta para o destaque também.
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /^Parte 1\b/ })).toHaveFocus(),
    );

    // Só o que a sugestão preencheu se acende; a Gama, escolhida à mão, não.
    const acesa = (campo: HTMLElement) => campo.className.includes("destacado");
    expect(acesa(valor(1, "Principal"))).toBe(false);
    expect(acesa(valor(1, "Ajudante"))).toBe(true);
    expect(acesa(valor(2, "Principal"))).toBe(true);

    expect(screen.getByText("Sugestões para as partes 1 e 2.")).toBeInTheDocument();
    const [pedido] = pedidosDeSugestao();
    expect(pedido?.corpo).toMatchObject({
      data: "2026-09-23",
      partes: [{ principal_id: 3, ajudante_id: null }, { principal_id: null }],
    });
    // Sugerir não grava.
    expect(pedidos.some((p) => p.metodo === "PUT")).toBe(false);
  });

  it("sem data ou sem tipo, não sugere nada e leva o foco ao que falta", async () => {
    await abrirSemana();
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));

    const data = screen.getByLabelText("Data da reunião");
    expect(data).toHaveFocus();
    expect(data).toHaveAccessibleDescription(
      /Informe a data da reunião\. A sugestão depende dela\./,
    );

    await usuario.type(data, "2026-09-23");
    await screen.findByText("1º");
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));

    const qualParte = within(parte(1)).getByLabelText("Qual parte");
    expect(qualParte).toHaveFocus();
    expect(qualParte).toHaveAccessibleDescription(
      "Escolha qual é a parte. A sugestão depende dela.",
    );
    expect(pedidosDeSugestao()).toHaveLength(0);
  });

  it("com tudo escolhido, diz que não há o que preencher", async () => {
    await prontaParaPreencher();
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");

    await usuario.click(screen.getByRole("button", { name: "Preencher" }));

    expect(
      screen.getByText(/Nada a preencher: todas as partes já estão completas/),
    ).toBeInTheDocument();
    expect(pedidosDeSugestao()).toHaveLength(0);
  });

  it("as etiquetas valem para a dupla sugerida; trocar vira Trocado por você, e voltar as devolve", async () => {
    etiquetasDaSugestao = ["fora_da_ordem"];
    await prontaParaPreencher();
    await tipo(1);
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    expect(await within(parte(1)).findByText(FORA_DA_ORDEM)).toBeInTheDocument();
    expect(valor(1, "Ajudante")).toHaveAccessibleDescription(FORA_DA_ORDEM);

    await escolher(valor(1, "Ajudante"), "Irmã Delta");
    expect(within(parte(1)).queryByText(FORA_DA_ORDEM)).not.toBeInTheDocument();
    expect(within(parte(1)).getByText(TROCADO)).toBeInTheDocument();

    await escolher(valor(1, "Ajudante"), "Irmã Beta");
    expect(within(parte(1)).getByText(FORA_DA_ORDEM)).toBeInTheDocument();
    expect(within(parte(1)).queryByText(TROCADO)).not.toBeInTheDocument();
  });

  it("o par repetido da sugestão aparece uma vez só", async () => {
    // A sugestão diz que o par se repete, e a conferência de pares também
    // sabe disso. A tela mostra uma etiqueta, não duas.
    // Duas partes em 16/09, para as quatro ficarem empatadas na fila e
    // a sugestão falsa escolher Beta como ajudante da Alfa.
    semanas.set("2026-09-16", [
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 2 },
      { tipo_de_parte_id: INICIANDO, principal_id: 3, ajudante_id: 4 },
    ]);
    etiquetasDaSugestao = ["par_repetido"];
    await prontaParaPreencher();
    await tipo(1);
    await escolher(valor(1, "Principal"), "Irmã Alfa");
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));

    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Beta")),
    );
    expect(within(parte(1)).getAllByText("Este par já aconteceu antes")).toHaveLength(
      1,
    );
  });

  it("Outra sugestão troca a dupla, evita a recusada e deixa o foco no botão", async () => {
    await prontaParaPreencher();
    await tipo(1);
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Beta")),
    );

    const outra = within(parte(1)).getByRole("button", {
      name: "Outra sugestão para a Parte 1",
    });
    await usuario.click(outra);

    // Alfa com Beta foi recusada; a próxima é Alfa com Delta.
    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Delta")),
    );
    expect(valor(1, "Principal")).toHaveDisplayValue(nomeDe("Irmã Alfa"));
    expect(outra).toHaveFocus();
    expect(pedidosDeSugestao().at(-1)?.corpo).toMatchObject({
      partes: [{ evitar: [{ principal_id: 1, ajudante_id: 2 }] }],
    });
    // Quem não vê ouve a dupla nova, e que ela veio sem observações.
    // O anúncio é escrito no desenho seguinte ao da dupla nova.
    expect(
      await within(parte(1)).findByText(
        "Parte 1: Irmã Alfa com Irmã Delta, sem observações.",
      ),
    ).toBeInTheDocument();
  });

  it("Outra sugestão respeita quem está nas outras partes, mesmo pela metade", async () => {
    await prontaParaPreencher();
    await tipo(1);
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Beta")),
    );
    // A Parte 2 tem só a Delta, sem ajudante. (Sem a parte escolhida, não
    // haveria campo de pessoa para ela estar.)
    await usuario.click(screen.getByRole("button", { name: /Acrescentar parte/ }));
    await tipo(2);
    await escolher(valor(2, "Principal"), "Irmã Delta");

    await usuario.click(
      within(parte(1)).getByRole("button", { name: "Outra sugestão para a Parte 1" }),
    );

    // Sem a Delta ocupada, a próxima seria ela; com, é a Gama.
    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Gama")),
    );
    expect(pedidosDeSugestao().at(-1)?.corpo).toMatchObject({ ocupadas: [4] });
  });

  it("trocar o tipo esquece as duplas recusadas: eram para outra parte", async () => {
    await prontaParaPreencher();
    await tipo(1);
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Beta")),
    );
    const outra = () =>
      within(parte(1)).getByRole("button", { name: "Outra sugestão para a Parte 1" });
    await usuario.click(outra());
    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Delta")),
    );

    await tipo(1, "Cultivando o interesse");
    await usuario.click(outra());

    // Só a dupla que estava na tela; a recusada antes da troca de tipo, não.
    await waitFor(() => expect(pedidosDeSugestao()).toHaveLength(3));
    expect(pedidosDeSugestao().at(-1)?.corpo).toMatchObject({
      partes: [{ evitar: [{ principal_id: 1, ajudante_id: 4 }] }],
    });
  });

  function falaDaParte(n: number) {
    return parte(n).querySelector("[role='status']") as HTMLElement;
  }

  it("recarregar os pares ao trocar a data não faz os cartões anunciarem de novo", async () => {
    semanas.set("2026-09-16", [
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 2 },
    ]);
    const data = await prontaParaPreencher();
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");
    // A fala também traz a frase do mês (as duas têm parte em setembro).
    const anuncio = await within(falaDaParte(1)).findByText(
      /Este par já aconteceu antes\./,
    );

    await usuario.clear(data);
    await usuario.type(data, "2026-09-30");
    await waitFor(() =>
      expect(pedidos.some((p) => p.caminho === "/api/pares?sem=2026-09-30")).toBe(true),
    );
    await within(parte(1)).findByText("Este par já aconteceu antes");

    // O mesmo nó: nada foi anunciado de novo. Um nó novo seria o leitor
    // de tela repetindo o aviso em cada cartão ao mesmo tempo.
    expect(within(falaDaParte(1)).getByText(/Este par já aconteceu antes\./)).toBe(
      anuncio,
    );
  });

  it("o anúncio de uma parte sai na próxima mudança dela", async () => {
    await prontaParaPreencher();
    await tipo(1);
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Beta")),
    );
    await usuario.click(
      within(parte(1)).getByRole("button", { name: "Outra sugestão para a Parte 1" }),
    );
    const texto = "Parte 1: Irmã Alfa com Irmã Delta, sem observações.";
    await within(falaDaParte(1)).findByText(texto);

    await usuario.selectOptions(valor(1, "Ajudante"), "");

    await waitFor(() => expect(within(falaDaParte(1)).queryByText(texto)).toBeNull());
  });

  it("tocar de novo depois de não haver outra dupla não repete a recusa", async () => {
    await prontaParaPreencher();
    await tipo(1);
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Beta")),
    );
    semSugestao = true;
    const outra = within(parte(1)).getByRole("button", {
      name: "Outra sugestão para a Parte 1",
    });

    await usuario.click(outra);
    await waitFor(() => expect(pedidosDeSugestao()).toHaveLength(2));
    await within(parte(1)).findAllByText(/Não há outra dupla possível/);
    await usuario.click(outra);
    await waitFor(() => expect(pedidosDeSugestao()).toHaveLength(3));

    expect(pedidosDeSugestao().at(-1)?.corpo).toMatchObject({
      partes: [{ evitar: [{ principal_id: 1, ajudante_id: 2 }] }],
    });
    const corpo = pedidosDeSugestao().at(-1)?.corpo as PedidoDeSugestao | undefined;
    expect(corpo?.partes[0]?.evitar).toHaveLength(1);
  });

  it("salvar com uma sugestão no ar descarta a resposta em silêncio", async () => {
    let soltar = () => {};
    segurarSugestao = new Promise((resolver) => {
      soltar = resolver;
    });
    await prontaParaPreencher();
    await tipo(1);
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await screen.findByRole("button", { name: "Preenchendo…" });

    await escolher(valor(1, "Principal"), "Irmã Alfa");
    await escolher(valor(1, "Ajudante"), "Irmã Beta");
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/);
    soltar();

    await screen.findByRole("button", { name: "Preencher" });
    expect(screen.queryByText(/A semana mudou enquanto o Mii sugeria/)).toBeNull();
  });

  it("o destaque da sugestão não tira o foco de quem está no campo", async () => {
    await prontaParaPreencher();
    await tipo(1);
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Beta")),
    );
    let soltar = () => {};
    segurarSugestao = new Promise((resolver) => {
      soltar = resolver;
    });
    await usuario.click(
      within(parte(1)).getByRole("button", { name: "Outra sugestão para a Parte 1" }),
    );
    // Enquanto o Mii sugere, o dono passa para o campo, sem mudar nada.
    valor(1, "Principal").focus();

    soltar();

    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Delta")),
    );
    expect(valor(1, "Principal")).toHaveFocus();
  });

  it("quando não há outra dupla, a que estava fica e a parte diz por quê", async () => {
    await prontaParaPreencher();
    await tipo(1);
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await waitFor(() =>
      expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Beta")),
    );

    semSugestao = true;
    await usuario.click(
      within(parte(1)).getByRole("button", { name: "Outra sugestão para a Parte 1" }),
    );

    expect(
      await within(parte(1)).findAllByText(
        /Não há outra dupla possível para esta parte/,
      ),
    ).not.toHaveLength(0);
    expect(valor(1, "Ajudante")).toHaveDisplayValue(nomeDe("Irmã Beta"));
  });

  it("se a sugestão falha, diz isso e o formulário segue à mão", async () => {
    falharSugestao = true;
    await prontaParaPreencher();
    await tipo(1);
    const botao = screen.getByRole("button", { name: "Preencher" });
    await usuario.click(botao);

    expect(
      await screen.findByText(
        "Algo deu errado ao sugerir. Tente de novo, ou escolha os nomes à mão.",
      ),
    ).toBeInTheDocument();
    // O foco não se move: o botão continua ali.
    expect(botao).toHaveFocus();

    await escolher(valor(1, "Principal"), "Irmã Alfa");
    await escolher(valor(1, "Ajudante"), "Irmã Beta");
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/)).toBeTruthy();
  });

  it("um pedido por vez, e a resposta que chega depois de uma mudança é descartada", async () => {
    let soltar = () => {};
    segurarSugestao = new Promise((resolver) => {
      soltar = resolver;
    });
    await prontaParaPreencher();
    await tipo(1);
    const botao = screen.getByRole("button", { name: "Preencher" });
    await usuario.click(botao);

    const ocupado = await screen.findByRole("button", { name: "Preenchendo…" });
    expect(ocupado).toHaveAttribute("aria-disabled", "true");
    await usuario.click(ocupado);
    expect(pedidosDeSugestao()).toHaveLength(1);

    // O dono mexe na semana enquanto o Mii sugere.
    await escolher(valor(1, "Principal"), "Irmã Delta");
    soltar();

    expect(
      await screen.findByText(
        "A semana mudou enquanto o Mii sugeria. Toque de novo para sugerir.",
      ),
    ).toBeInTheDocument();
    expect(valor(1, "Ajudante")).toHaveDisplayValue("Escolha a ajudante");
  });

  it("trocar a data depois de sugerir tira as etiquetas e diz que a sugestão era de outra data", async () => {
    etiquetasDaSugestao = ["fora_da_ordem"];
    const data = await prontaParaPreencher();
    await tipo(1);
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    expect(await within(parte(1)).findByText(FORA_DA_ORDEM)).toBeInTheDocument();

    await usuario.clear(data);
    await usuario.type(data, "2026-09-30");

    expect(
      await within(parte(1)).findByText(
        "Sugerida para outra data. Peça Outra sugestão para conferir.",
      ),
    ).toBeInTheDocument();
    expect(within(parte(1)).queryByText(FORA_DA_ORDEM)).not.toBeInTheDocument();
    expect(within(parte(1)).queryByText(TROCADO)).not.toBeInTheDocument();
  });
});

describe("as ausências", () => {
  const hoje = hojeLocal();
  const anoAtual = new Date().getFullYear();

  /** Uma data a `n` dias de hoje, em ISO. */
  function daquiA(n: number): string {
    const [ano = 0, mes = 1, dia = 1] = hoje.split("-").map(Number);
    return new Date(Date.UTC(ano, mes - 1, dia + n)).toISOString().slice(0, 10);
  }

  const curta = (iso: string) => dataDaFila(iso, anoAtual);

  async function abrirPagina(id = 1) {
    await abrirEm(`/irmas/${id}`);
    return screen.findByRole("heading", { name: "Ausências" });
  }

  it("acrescenta uma ausência, que aparece na lista e no cabeçalho", async () => {
    await abrirPagina();
    expect(await screen.findByText("Nenhuma ausência marcada.")).toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Acrescentar ausência" }));
    const primeiro = screen.getByLabelText("Primeiro dia");
    expect(primeiro).toHaveFocus();
    await usuario.type(primeiro, hoje);
    await usuario.type(screen.getByLabelText("Último dia"), daquiA(5));
    await usuario.click(screen.getByRole("button", { name: "Salvar ausência" }));

    const periodo = `${curta(hoje)} a ${curta(daquiA(5))}`;
    expect(
      await screen.findByText(`Ausência de ${periodo} acrescentada.`),
    ).toBeInTheDocument();
    expect(screen.getByText("Em andamento")).toBeInTheDocument();
    expect(screen.getByText(`Ausente até ${curta(daquiA(5))}`)).toBeInTheDocument();
    // Marcar duas viagens seguidas custa um toque. O foco vem de um efeito,
    // depois do texto: é preciso esperá-lo.
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Acrescentar ausência" }),
      ).toHaveFocus(),
    );
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({
      inicio: hoje,
      fim: daquiA(5),
    });
  });

  it("recusa um período que termina antes de começar, sem gravar", async () => {
    await abrirPagina();
    await usuario.click(
      await screen.findByRole("button", { name: "Acrescentar ausência" }),
    );

    await usuario.click(screen.getByRole("button", { name: "Salvar ausência" }));
    expect(screen.getByLabelText("Primeiro dia")).toHaveFocus();
    expect(screen.getByText("Informe o primeiro dia.")).toBeInTheDocument();

    await usuario.type(screen.getByLabelText("Primeiro dia"), daquiA(5));
    await usuario.type(screen.getByLabelText("Último dia"), daquiA(2));
    await usuario.click(screen.getByRole("button", { name: "Salvar ausência" }));

    const ultimo = screen.getByLabelText("Último dia");
    expect(ultimo).toHaveFocus();
    expect(ultimo).toHaveAccessibleDescription(
      /O último dia não pode vir antes do primeiro\./,
    );
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
  });

  it("avisa quando a nova cobre parte de uma que já existe, e deixa salvar", async () => {
    ausencias.set(1, [{ id: 90, inicio: daquiA(10), fim: daquiA(15) }]);
    await abrirPagina();
    await usuario.click(
      await screen.findByRole("button", { name: "Acrescentar ausência" }),
    );

    await usuario.type(screen.getByLabelText("Primeiro dia"), daquiA(14));
    await usuario.type(screen.getByLabelText("Último dia"), daquiA(20));

    expect(
      screen.getByText(/que cobre parte destes dias\. Dá para salvar assim mesmo\./),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Salvar ausência" }));
    expect(await screen.findByText(/acrescentada\./)).toBeInTheDocument();
  });

  it("remove sem pedir confirmação, e o foco vai para o título", async () => {
    ausencias.set(1, [{ id: 91, inicio: daquiA(10), fim: daquiA(12) }]);
    await abrirPagina();
    const periodo = `${curta(daquiA(10))} a ${curta(daquiA(12))}`;

    await usuario.click(
      await screen.findByRole("button", { name: `Remover a ausência de ${periodo}` }),
    );

    expect(
      await screen.findByText(`Ausência de ${periodo} removida.`),
    ).toBeInTheDocument();
    // O foco vem de um efeito, depois do texto: é preciso esperá-lo.
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Ausências" })).toHaveFocus(),
    );
    expect(screen.getByText("Nenhuma ausência marcada.")).toBeInTheDocument();
  });

  it("as passadas ficam recolhidas, ao alcance", async () => {
    ausencias.set(1, [{ id: 92, inicio: daquiA(-20), fim: daquiA(-15) }]);
    await abrirPagina();

    const passadas = await screen.findByText("Ausências passadas (1)");
    expect(passadas.closest("details")).not.toHaveAttribute("open");
    expect(screen.getByText("Nenhuma ausência marcada.")).toBeInTheDocument();
  });

  it("no Registrar semana, a opção e o cartão avisam, e salvar grava mesmo assim", async () => {
    ausencias.set(1, [{ id: 93, inicio: "2026-09-20", fim: "2026-09-27" }]);
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText(/Ausente até 27\/09/);

    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    await usuario.selectOptions(
      within(parte).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );
    const pelo = within(parte).getByRole("group", { name: "Pelo cadastro" });
    expect(
      within(pelo).getByRole("option", { name: /^Irmã Alfa · ausente até 27\/09 · / }),
    ).toBeInTheDocument();

    await escolher(within(parte).getByLabelText("Principal"), "Irmã Alfa");
    await escolher(within(parte).getByLabelText("Ajudante"), "Irmã Beta");
    expect(
      within(parte).getByText("Irmã Alfa está ausente nesta data"),
    ).toBeInTheDocument();
    expect(within(parte).getByLabelText("Principal")).toHaveAccessibleDescription(
      /Irmã Alfa está ausente nesta data/,
    );

    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/)).toBeTruthy();
  });

  it("enquanto a fila da data nova não chega, a ausência da anterior não vale", async () => {
    // Alfa está ausente em 23/09, e não em 30/09. Ao trocar a data, a fila
    // de 23/09 continua na tela até a de 30/09 chegar -- e o cartão não
    // pode dizer, nesse instante, que ela está ausente em 30/09.
    ausencias.set(1, [{ id: 95, inicio: "2026-09-20", fim: "2026-09-27" }]);
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    await usuario.selectOptions(
      within(parte).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );
    await escolher(within(parte).getByLabelText("Principal"), "Irmã Alfa");
    expect(
      await within(parte).findByText("Irmã Alfa está ausente nesta data"),
    ).toBeInTheDocument();

    let soltar = () => {};
    segurarFila = {
      data: "2026-09-30",
      ate: new Promise((resolver) => {
        soltar = resolver;
      }),
    };
    // De uma data para a outra de uma vez, como o seletor do navegador faz.
    // Apagar e digitar passaria pelo campo vazio, a fila sem data chegaria
    // no meio, e o teste não veria o instante que importa.
    fireEvent.change(data, { target: { value: "2026-09-30" } });

    expect(within(parte).queryByText("Irmã Alfa está ausente nesta data")).toBeNull();
    soltar();
    await waitFor(() =>
      expect(pedidos.some((p) => p.caminho.includes("em=2026-09-30"))).toBe(true),
    );
    expect(within(parte).queryByText("Irmã Alfa está ausente nesta data")).toBeNull();
  });

  it("a mesma irmã nos dois campos vira uma etiqueta só", async () => {
    ausencias.set(1, [{ id: 96, inicio: "2026-09-20", fim: "2026-09-27" }]);
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText(/Ausente até 27\/09/);
    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    await usuario.selectOptions(
      within(parte).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );

    await escolher(within(parte).getByLabelText("Principal"), "Irmã Alfa");
    await escolher(within(parte).getByLabelText("Ajudante"), "Irmã Alfa");

    expect(
      within(parte).getAllByText("Irmã Alfa está ausente nesta data"),
    ).toHaveLength(1);
  });

  it("ao apagar a data, as marcas somem na hora, mesmo com a fila antiga na tela", async () => {
    ausencias.set(1, [{ id: 97, inicio: "2026-09-20", fim: "2026-09-27" }]);
    const data = await abrirSemana();
    fireEvent.change(data, { target: { value: "2026-09-23" } });
    await screen.findByText(/Ausente até 27\/09/);
    await usuario.selectOptions(
      within(screen.getByRole("region", { name: /^Parte 1\b/ })).getByLabelText(
        "Qual parte",
      ),
      "Iniciando conversas",
    );
    // A fila sem data não chega enquanto o teste olha: fica a da data antiga.
    segurarFila = { data: "", ate: new Promise(() => {}) };

    fireEvent.change(data, { target: { value: "" } });

    expect(screen.queryByText(/Ausente até/)).toBeNull();
    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    const opcoes = within(within(parte).getByLabelText("Principal")).getAllByRole(
      "option",
    );
    expect(opcoes.some((o) => o.textContent?.includes("ausente até"))).toBe(false);
  });

  it("sem data, a fila não marca ninguém e diz por quê", async () => {
    ausencias.set(1, [{ id: 94, inicio: daquiA(-1), fim: daquiA(5) }]);
    await abrirSemana();

    expect(
      screen.getByText(
        /Com a data escolhida, a fila mostra também quem está ausente nela e quem já tem parte no mesmo mês\./,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Ausente até/)).toBeNull();
  });

  it("se a fila falha, o cartão diz que não conferiu as ausências", async () => {
    falharFila = true;
    const data = await abrirSemana({ esperarFila: false });
    await usuario.type(data, "2026-09-23");
    const parte = screen.getByRole("region", { name: /^Parte 1\b/ });
    await usuario.selectOptions(
      within(parte).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );
    await escolher(within(parte).getByLabelText("Principal"), "Irmã Alfa");

    expect(
      await within(parte).findByText(
        "Não foi possível conferir se as irmãs escolhidas estão ausentes nesta data.",
      ),
    ).toBeInTheDocument();
  });
});

describe("a substituição", () => {
  const MARCAR = "Marcar substituição na Parte 1";

  function parte(n: number) {
    return screen.getByRole("region", { name: new RegExp(`^Parte ${n}\\b`) });
  }

  function grupo() {
    return within(parte(1)).getByRole("group", {
      name: "Quem fez a parte no lugar de outra irmã?",
    });
  }

  it("só aparece com a dupla completa, e o foco vai para a primeira caixa", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    const cartao = parte(1);
    await usuario.selectOptions(
      within(cartao).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );
    await escolher(within(cartao).getByLabelText("Principal"), "Irmã Alfa");
    expect(within(cartao).queryByRole("button", { name: MARCAR })).toBeNull();

    await escolher(within(cartao).getByLabelText("Ajudante"), "Irmã Gama");
    await usuario.click(within(cartao).getByRole("button", { name: MARCAR }));

    expect(within(grupo()).getByLabelText("Irmã Alfa, como principal")).toHaveFocus();
    expect(grupo()).toHaveAccessibleDescription(
      "Quem for marcada continua no mesmo lugar da fila. O par e a contagem de partes contam normalmente.",
    );
    expect(within(cartao).queryByRole("button", { name: MARCAR })).toBeNull();
  });

  it("salvar grava a marca, e o aviso diz que a substituta não sai do lugar", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Gama");
    await usuario.click(within(parte(1)).getByRole("button", { name: MARCAR }));
    await usuario.click(within(grupo()).getByLabelText("Irmã Gama, como ajudante"));
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));

    expect(
      await avisoDeSucesso(/A substituta continua no mesmo lugar da fila\./),
    ).toBeInTheDocument();
    expect(semanas.get("2026-09-23")).toEqual([
      {
        tipo_de_parte_id: INICIANDO,
        principal_id: 1,
        ajudante_id: 3,
        principal_substituta: false,
        ajudante_substituta: true,
      },
    ]);
    // O formulário recomeça, e o grupo com ele.
    expect(
      within(parte(1)).queryByRole("group", {
        name: "Quem fez a parte no lugar de outra irmã?",
      }),
    ).toBeNull();
  });

  it("com duas marcadas, o aviso vai para o plural; sem nenhuma, não diz nada", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Gama");
    await usuario.click(within(parte(1)).getByRole("button", { name: MARCAR }));
    await usuario.click(within(grupo()).getByLabelText("Irmã Alfa, como principal"));
    await usuario.click(within(grupo()).getByLabelText("Irmã Gama, como ajudante"));
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    expect(
      await avisoDeSucesso(/As substitutas continuam no mesmo lugar da fila\./),
    ).toBeInTheDocument();

    await usuario.clear(data);
    await usuario.type(data, "2026-09-30");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Gama");
    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    const aviso = await avisoDeSucesso(/Semana de 30\/09\/2026 registrada/);
    expect(aviso).not.toHaveTextContent(/substitut/);
  });

  it("marcar não é trocar: as etiquetas da sugestão ficam", async () => {
    etiquetasDaSugestao = ["fora_da_ordem"];
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText("1º");
    await usuario.selectOptions(
      within(parte(1)).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    expect(
      await within(parte(1)).findByText("Fora da ordem do rodízio"),
    ).toBeInTheDocument();

    await usuario.click(within(parte(1)).getByRole("button", { name: MARCAR }));
    await usuario.click(within(grupo()).getByLabelText(/, como ajudante$/));

    expect(within(parte(1)).getByText("Fora da ordem do rodízio")).toBeInTheDocument();
    expect(within(parte(1)).queryByText("Trocado por você")).toBeNull();
  });

  it("a semana reaberta chega com o grupo aberto, e trocar o nome tira só aquela marca", async () => {
    semanas.set("2026-09-23", [
      {
        tipo_de_parte_id: INICIANDO,
        principal_id: 1,
        ajudante_id: 3,
        principal_substituta: true,
        ajudante_substituta: true,
      },
    ]);
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");

    const caixa = await within(parte(1)).findByLabelText("Irmã Gama, como ajudante");
    expect(caixa).toBeChecked();

    await escolher(within(parte(1)).getByLabelText("Ajudante"), "Irmã Delta");

    expect(
      within(grupo()).getByLabelText("Irmã Delta, como ajudante"),
    ).not.toBeChecked();
    expect(within(grupo()).getByLabelText("Irmã Alfa, como principal")).toBeChecked();
    expect(
      within(grupo()).getByText("A marca da ajudante saiu, porque o nome mudou."),
    ).toBeInTheDocument();
    // E quem não vê ouve a mesma frase, com a parte de que ela fala.
    expect(within(parte(1)).getByRole("status")).toHaveTextContent(
      "Parte 1: A marca da ajudante saiu, porque o nome mudou.",
    );

    await usuario.click(screen.getByRole("button", { name: "Salvar semana" }));
    await avisoDeSucesso(/corrigida/);
    expect(semanas.get("2026-09-23")?.[0]).toMatchObject({
      ajudante_id: 4,
      principal_substituta: true,
      ajudante_substituta: false,
    });
  });

  it("esvaziar um papel tira a caixa dele, e o grupo continua aberto", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Gama");
    await usuario.click(within(parte(1)).getByRole("button", { name: MARCAR }));
    await usuario.click(within(grupo()).getByLabelText("Irmã Gama, como ajudante"));

    await usuario.selectOptions(within(parte(1)).getByLabelText("Ajudante"), "");

    expect(within(grupo()).queryByLabelText(/como ajudante$/)).toBeNull();
    expect(
      within(grupo()).getByLabelText("Irmã Alfa, como principal"),
    ).toBeInTheDocument();

    await escolher(within(parte(1)).getByLabelText("Ajudante"), "Irmã Gama");
    expect(
      within(grupo()).getByLabelText("Irmã Gama, como ajudante"),
    ).not.toBeChecked();
  });

  it("Outra sugestão troca a dupla, e a marca de quem saiu vai junto", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText("1º");
    await usuario.selectOptions(
      within(parte(1)).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await waitFor(() =>
      expect(within(parte(1)).getByLabelText("Ajudante")).toHaveDisplayValue(
        /^Irmã Beta( · |$)/,
      ),
    );
    await usuario.click(within(parte(1)).getByRole("button", { name: MARCAR }));
    await usuario.click(within(grupo()).getByLabelText("Irmã Alfa, como principal"));
    await usuario.click(within(grupo()).getByLabelText("Irmã Beta, como ajudante"));

    await usuario.click(
      within(parte(1)).getByRole("button", { name: "Outra sugestão para a Parte 1" }),
    );

    // A principal continuou a mesma, e a marca dela fica; a da ajudante sai.
    await waitFor(() =>
      expect(
        within(grupo()).getByLabelText("Irmã Delta, como ajudante"),
      ).not.toBeChecked(),
    );
    expect(within(grupo()).getByLabelText("Irmã Alfa, como principal")).toBeChecked();
    expect(
      within(grupo()).getByText("A marca da ajudante saiu, porque o nome mudou."),
    ).toBeInTheDocument();
    expect(
      await within(parte(1)).findByText(
        "Parte 1: Irmã Alfa com Irmã Delta, sem observações. A marca da ajudante saiu, porque o nome mudou.",
      ),
    ).toBeInTheDocument();
  });

  it("marcar com uma sugestão no ar não a descarta: a resposta não depende da marca", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText("1º");
    await usuario.selectOptions(
      within(parte(1)).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await waitFor(() =>
      expect(within(parte(1)).getByLabelText("Ajudante")).toHaveDisplayValue(
        /^Irmã Beta( · |$)/,
      ),
    );
    await usuario.click(within(parte(1)).getByRole("button", { name: MARCAR }));

    let soltar = () => {};
    segurarSugestao = new Promise((resolver) => {
      soltar = resolver;
    });
    await usuario.click(
      within(parte(1)).getByRole("button", { name: "Outra sugestão para a Parte 1" }),
    );
    await within(parte(1)).findByRole("button", { name: /^Sugerindo…/ });
    await usuario.click(within(grupo()).getByLabelText("Irmã Alfa, como principal"));
    soltar();

    await waitFor(() =>
      expect(within(parte(1)).getByLabelText("Ajudante")).toHaveDisplayValue(
        /^Irmã Delta( · |$)/,
      ),
    );
    expect(screen.queryByText(/A semana mudou enquanto o Mii sugeria/)).toBeNull();
    // A principal ficou a mesma, e a marca dela, também.
    expect(within(grupo()).getByLabelText("Irmã Alfa, como principal")).toBeChecked();
  });

  it("marcar com o Preencher no ar não se perde quando a resposta chega", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await preencher(1, "Iniciando conversas", "Irmã Alfa", "Irmã Gama");
    await usuario.click(screen.getByRole("button", { name: /Acrescentar parte/ }));
    await usuario.selectOptions(
      within(parte(2)).getByLabelText("Qual parte"),
      "Iniciando conversas",
    );

    let soltar = () => {};
    segurarSugestao = new Promise((resolver) => {
      soltar = resolver;
    });
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await screen.findByRole("button", { name: "Preenchendo…" });
    await usuario.click(within(parte(1)).getByRole("button", { name: MARCAR }));
    await usuario.click(within(grupo()).getByLabelText("Irmã Gama, como ajudante"));
    soltar();

    await screen.findByRole("button", { name: "Preencher" });
    await waitFor(() =>
      expect(within(parte(2)).getByLabelText("Ajudante")).not.toHaveDisplayValue(
        "Escolha a ajudante",
      ),
    );
    // A resposta preencheu a Parte 2 e não desfez o que se fez na Parte 1.
    expect(within(grupo()).getByLabelText("Irmã Gama, como ajudante")).toBeChecked();
  });

  it("a fila não muda de lugar quem só cobriu", async () => {
    semanas.set("2026-09-16", [
      {
        tipo_de_parte_id: INICIANDO,
        principal_id: 1,
        ajudante_id: 3,
        principal_substituta: true,
      },
    ]);
    await abrirSemana();

    // Alfa cobriu e Gama fez de verdade: Alfa continua como quem nunca fez.
    expect(linhasDaFila()[0]).toMatch(/Irmã Alfa/);
    expect(linhasDaFila().at(-1)).toMatch(/Irmã Gama/);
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

  it("depois da última parte que conta, diz a substituição mais recente", async () => {
    semanas.set("2026-09-09", [
      { tipo_de_parte_id: INICIANDO, principal_id: 3, ajudante_id: 1 },
    ]);
    semanas.set("2026-09-16", [
      {
        tipo_de_parte_id: INICIANDO,
        principal_id: 4,
        ajudante_id: 1,
        ajudante_substituta: true,
      },
    ]);
    await abrirEm("/irmas/1");

    expect(
      await screen.findByText("quarta-feira, 09/09/2026 — como ajudante"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Depois, cobriu uma parte em 16/09/2026, como ajudante. Substituição não mexe no lugar dela na fila.",
      ),
    ).toBeInTheDocument();
  });

  it("se ela só cobriu, não diz que não há parte nenhuma", async () => {
    for (const data of ["2026-09-09", "2026-09-16"]) {
      semanas.set(data, [
        {
          tipo_de_parte_id: INICIANDO,
          principal_id: 1,
          ajudante_id: 3,
          principal_substituta: true,
        },
      ]);
    }
    await abrirEm("/irmas/1");

    expect(
      await screen.findByText("Nenhuma parte que conte para a fila ainda."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Cobriu 2 partes, a mais recente em 16/09/2026, como principal. Substituição não mexe no lugar dela na fila.",
      ),
    ).toBeInTheDocument();
    // A contagem conta: ela fez as duas.
    const lista = screen.getByRole("region", { name: "Partes como principal" });
    expect(within(lista).getAllByRole("listitem")[0]).toHaveTextContent(
      "Iniciando conversas2",
    );
  });

  it("quem é só ajudante tem uma página mínima: só as ausências", async () => {
    // Antes, o endereço levava à edição. Desde as ausências (decisão do
    // dono, 30/09/2026), ela tem página, com uma seção só: nada do
    // histórico de principal se aplica a ela.
    await abrirEm("/irmas/2");

    expect(
      await screen.findByRole("heading", { name: "Irmã Beta", level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText("Só ajudante")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Ausências" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Partes como principal" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Ajudantes" })).toBeNull();
  });
});

describe("a parte de irmão", () => {
  const LEITURA = 21;
  const DISCURSO = 22;
  const ANTIGA = 23;
  const SALVAR = { name: "Salvar semana" };

  beforeEach(() => {
    // A Leitura vem primeiro na lista, como o servidor a devolve. Explicando
    // passa a ser dos dois grupos, na fila do Discurso.
    tipos = [
      {
        id: LEITURA,
        nome: "Leitura da Bíblia",
        ativo: true,
        para_irmas: false,
        para_irmaos: true,
        fila: LEITURA,
        primeira: true,
      },
      ...TIPOS.map((t) =>
        t.id === EXPLICANDO ? { ...t, para_irmaos: true, fila: DISCURSO } : t,
      ),
      {
        id: DISCURSO,
        nome: "Discurso",
        ativo: true,
        para_irmas: false,
        para_irmaos: true,
        fila: DISCURSO,
        primeira: false,
      },
      {
        id: ANTIGA,
        nome: "Parte Antiga",
        ativo: false,
        para_irmas: false,
        para_irmaos: true,
        fila: ANTIGA,
        primeira: false,
      },
    ];
    const irmao = (id: number, nome: string, partes: number[], ativa = true) => ({
      id,
      nome,
      so_ajudante: false,
      ativa,
      grupo: "irmao" as const,
      partes,
    });
    pessoas.push(
      irmao(31, "Irmão Charlie", [LEITURA]),
      irmao(32, "Irmão Alfa", [EXPLICANDO, DISCURSO]),
      irmao(33, "Irmão Bravo", [LEITURA, EXPLICANDO, DISCURSO]),
      irmao(34, "Irmão Zulu", [LEITURA], false),
    );
  });

  function parte(n: number) {
    return screen.getByRole("region", { name: new RegExp(`^Parte ${n}\\b`) });
  }

  async function qualParte(n: number, nome: string) {
    await usuario.selectOptions(within(parte(n)).getByLabelText("Qual parte"), nome);
  }

  function grupo(n: number) {
    return within(parte(n)).getByRole("group", { name: "Quem faz esta parte" });
  }

  function opcao(n: number, nome: "Irmãs, em dupla" | "Irmão, sozinho") {
    return within(grupo(n)).getByRole("radio", { name: nome });
  }

  function textos(campo: HTMLElement) {
    return within(campo)
      .getAllByRole("option")
      .map((o) => o.textContent);
  }

  const nomeDe = (nome: string) => new RegExp(`^${nome}( · |$)`);

  function pedidosDeSugestao() {
    return pedidos.filter((p) => p.caminho === "/api/sugestao");
  }

  async function comData() {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findAllByText("1º");
    return data;
  }

  it("a semana nova começa com a Leitura, num campo só, e uma parte em branco", async () => {
    await abrirSemana();

    expect(within(parte(1)).getByLabelText("Qual parte")).toHaveDisplayValue(
      "Leitura da Bíblia",
    );
    expect(within(parte(1)).getByLabelText("Irmão")).toHaveDisplayValue(
      "Escolha o irmão",
    );
    expect(within(parte(1)).queryByLabelText("Principal")).toBeNull();
    expect(within(parte(1)).queryByLabelText("Ajudante")).toBeNull();
    // A parte em branco não mostra campo de pessoa: eles mentiriam.
    expect(within(parte(2)).getByLabelText("Qual parte")).toHaveDisplayValue(
      "Escolha a parte",
    );
    expect(
      within(parte(2)).getByText(
        "Escolha a parte primeiro: ela diz se é uma dupla de irmãs ou um irmão sozinho.",
      ),
    ).toBeInTheDocument();
    expect(within(parte(2)).queryByLabelText("Principal")).toBeNull();
  });

  it("o campo do irmão tem só irmãos ativos, e quem não faz a parte fica fora da fila", async () => {
    await abrirSemana();
    const campo = within(parte(1)).getByLabelText("Irmão");

    expect(textos(within(campo).getByRole("group", { name: "Pelo cadastro" }))).toEqual(
      [
        "Irmão Bravo · 1º na fila · nunca fez",
        "Irmão Charlie · 2º na fila · nunca fez",
      ],
    );
    expect(
      textos(within(campo).getByRole("group", { name: "Fora do cadastro" })),
    ).toEqual(["Irmão Alfa · não faz esta parte"]);
    // Nem irmãs, nem o desativado, nem posição na fila.
    expect(textos(campo).some((t) => t?.startsWith("Irmã "))).toBe(false);
    expect(textos(campo).some((t) => t?.includes("Zulu"))).toBe(false);
    // Quem não faz a Leitura não tem posição na fila dela.
    expect(
      textos(within(campo).getByRole("group", { name: "Fora do cadastro" })).some((t) =>
        t?.includes("na fila"),
      ),
    ).toBe(false);
  });

  it("grava a parte de irmão sem ajudante, e o aviso fala dos dois grupos", async () => {
    await comData();
    await escolher(within(parte(1)).getByLabelText("Irmão"), "Irmão Bravo");
    // Com o irmão escolhido, o cartão dele também tem Outra sugestão.
    expect(
      within(parte(1)).getByRole("button", { name: "Outra sugestão para a Parte 1" }),
    ).toBeInTheDocument();
    await preencher(2, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");

    await usuario.click(screen.getByRole("button", SALVAR));

    const aviso = await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/);
    expect(aviso).toHaveTextContent(
      "com 2 partes. As páginas das irmãs e dos irmãos já foram atualizadas.",
    );
    expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toEqual({
      partes: [
        {
          tipo_de_parte_id: LEITURA,
          principal_id: 33,
          ajudante_id: null,
          principal_substituta: false,
          ajudante_substituta: false,
        },
        {
          tipo_de_parte_id: INICIANDO,
          principal_id: 1,
          ajudante_id: 2,
          principal_substituta: false,
          ajudante_substituta: false,
        },
      ],
    });
    // E o formulário recomeça pela Leitura.
    expect(within(parte(1)).getByLabelText("Qual parte")).toHaveDisplayValue(
      "Leitura da Bíblia",
    );
  });

  it("sem irmão, recusa no campo; o mesmo irmão em duas partes, na de depois", async () => {
    await comData();
    await qualParte(2, "Discurso");
    await escolher(within(parte(2)).getByLabelText("Irmão"), "Irmão Bravo");

    await usuario.click(screen.getByRole("button", SALVAR));

    const campo = within(parte(1)).getByLabelText("Irmão");
    expect(campo).toHaveFocus();
    expect(campo).toHaveAccessibleDescription(/Escolha o irmão\./);

    await escolher(campo, "Irmão Bravo");
    await usuario.click(screen.getByRole("button", SALVAR));

    expect(
      within(parte(2)).getByText(
        "Irmão Bravo já está na Parte 1. Ninguém faz duas partes na mesma reunião.",
      ),
    ).toBeInTheDocument();
    expect(pedidos.some((p) => p.metodo === "PUT")).toBe(false);
  });

  it("em Explicando, nenhum grupo vem marcado, e salvar pede a escolha", async () => {
    await comData();
    await escolher(within(parte(1)).getByLabelText("Irmão"), "Irmão Charlie");
    await qualParte(2, "Explicando suas crenças");

    expect(opcao(2, "Irmãs, em dupla")).not.toBeChecked();
    expect(opcao(2, "Irmão, sozinho")).not.toBeChecked();
    expect(grupo(2)).toHaveAccessibleDescription(/Escolha como está no Hourglass\./);
    expect(within(parte(2)).queryByLabelText("Principal")).toBeNull();
    expect(within(parte(2)).queryByLabelText("Irmão")).toBeNull();

    await usuario.click(screen.getByRole("button", SALVAR));

    expect(opcao(2, "Irmãs, em dupla")).toHaveFocus();
    expect(grupo(2)).toHaveAccessibleDescription(
      /Escolha se esta parte é de irmãs ou de irmão\./,
    );
    expect(pedidos.some((p) => p.metodo === "PUT")).toBe(false);

    await usuario.click(opcao(2, "Irmão, sozinho"));
    expect(within(parte(2)).getByLabelText("Irmão")).toBeInTheDocument();
    await usuario.click(opcao(2, "Irmãs, em dupla"));
    expect(within(parte(2)).getByLabelText("Principal")).toBeInTheDocument();
    expect(within(parte(2)).getByLabelText("Ajudante")).toBeInTheDocument();
  });

  it("trocar de grupo guarda os nomes, diz quem saiu, e voltar os devolve", async () => {
    await comData();
    await escolher(within(parte(1)).getByLabelText("Irmão"), "Irmão Charlie");
    await qualParte(2, "Explicando suas crenças");
    await usuario.click(opcao(2, "Irmãs, em dupla"));
    await escolher(within(parte(2)).getByLabelText("Principal"), "Irmã Alfa");
    await escolher(within(parte(2)).getByLabelText("Ajudante"), "Irmã Gama");

    await usuario.click(opcao(2, "Irmão, sozinho"));

    expect(grupo(2)).toHaveAccessibleDescription(
      /Irmã Alfa e Irmã Gama saíram desta parte\. Se ela voltar a ser de irmãs, as duas voltam\./,
    );
    // O que está guardado não ocupa ninguém.
    await usuario.click(screen.getByRole("button", { name: /Acrescentar parte/ }));
    await qualParte(3, "Iniciando conversas");
    expect(
      textos(within(parte(3)).getByLabelText("Principal")).some((t) =>
        t?.includes("já na Parte 2"),
      ),
    ).toBe(false);
    await usuario.click(
      within(parte(3)).getByRole("button", { name: "Remover a Parte 3" }),
    );

    await escolher(within(parte(2)).getByLabelText("Irmão"), "Irmão Alfa");
    // A linha de quem saiu vale até a próxima mudança na parte.
    expect(grupo(2)).not.toHaveAccessibleDescription(/saíram desta parte/);
    await usuario.click(opcao(2, "Irmãs, em dupla"));

    expect(within(parte(2)).getByLabelText("Principal")).toHaveDisplayValue(
      nomeDe("Irmã Alfa"),
    );
    expect(within(parte(2)).getByLabelText("Ajudante")).toHaveDisplayValue(
      nomeDe("Irmã Gama"),
    );
    expect(grupo(2)).toHaveAccessibleDescription(
      /Irmão Alfa saiu desta parte\. Se ela voltar a ser de irmão, ele volta\./,
    );

    // Salvar grava só o grupo à vista.
    await usuario.click(screen.getByRole("button", SALVAR));
    await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/);
    expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toMatchObject({
      partes: [
        { tipo_de_parte_id: LEITURA, principal_id: 31, ajudante_id: null },
        { tipo_de_parte_id: EXPLICANDO, principal_id: 1, ajudante_id: 3 },
      ],
    });
  });

  it("trocar a parte por uma de outro grupo também guarda a dupla", async () => {
    await comData();
    await preencher(2, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");

    await qualParte(2, "Discurso");

    expect(within(parte(2)).getByLabelText("Irmão")).toBeInTheDocument();
    expect(within(parte(2)).getByLabelText("Qual parte")).toHaveAccessibleDescription(
      /Irmã Alfa e Irmã Beta saíram desta parte\./,
    );

    // Outra parte do mesmo grupo: nada sai, e a linha antiga também não fica.
    await qualParte(2, "Leitura da Bíblia");
    expect(within(parte(2)).queryByText(/saíram desta parte/)).toBeNull();

    await qualParte(2, "Cultivando o interesse");

    expect(within(parte(2)).getByLabelText("Principal")).toHaveDisplayValue(
      nomeDe("Irmã Alfa"),
    );
    expect(within(parte(2)).getByLabelText("Ajudante")).toHaveDisplayValue(
      nomeDe("Irmã Beta"),
    );
  });

  it("a Leitura fora do primeiro lugar avisa que vai para o começo ao salvar", async () => {
    await comData();
    await qualParte(1, "Iniciando conversas");
    await qualParte(2, "Leitura da Bíblia");

    expect(within(parte(2)).getByLabelText("Qual parte")).toHaveAccessibleDescription(
      "A Leitura da Bíblia é sempre a primeira parte da semana. Ao salvar, ela vai para o começo.",
    );
    expect(within(parte(1)).queryByText(/sempre a primeira parte/)).toBeNull();
  });

  it("Preencher sugere o irmão da Leitura e a dupla, e o pedido leva as duas partes", async () => {
    await comData();
    await qualParte(2, "Iniciando conversas");

    await usuario.click(screen.getByRole("button", { name: "Preencher" }));

    // O topo da fila da Leitura: o Bravo e o Charlie fazem; o Alfa, não.
    await waitFor(() =>
      expect(within(parte(1)).getByLabelText("Irmão")).toHaveDisplayValue(
        nomeDe("Irmão Bravo"),
      ),
    );
    expect(within(parte(2)).getByLabelText("Principal")).toHaveDisplayValue(
      nomeDe("Irmã Alfa"),
    );
    expect(screen.getByText("Sugestões para as partes 1 e 2.")).toBeInTheDocument();
    expect(screen.queryByText(/ainda não sugere irmãos/)).toBeNull();
    expect(pedidosDeSugestao()[0]?.corpo).toMatchObject({
      partes: [
        { tipo_de_parte_id: LEITURA, grupo: "irmao", ajudante_id: null },
        { tipo_de_parte_id: INICIANDO, grupo: "irmas" },
      ],
    });
  });

  it("sem irmão possível, a parte fica em branco e a linha diz por quê", async () => {
    semSugestao = true;
    await comData();
    await usuario.click(screen.getByRole("button", { name: "Remover a Parte 2" }));

    await usuario.click(screen.getByRole("button", { name: "Preencher" }));

    expect(
      await within(parte(1)).findByText(
        "O Mii não encontrou irmão para esta parte. Escolha o irmão à mão.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("A Parte 1 ficou sem sugestão; escolha o irmão à mão."),
    ).toBeInTheDocument();
  });

  it("as opções do campo do irmão seguem a fila da parte, com o mês e a última vez", async () => {
    // O Bravo fez a Leitura em 09/09: vai para o fim da fila da Leitura, e
    // tem parte no mês da reunião de 23/09.
    semanas.set("2026-09-09", [
      { tipo_de_parte_id: LEITURA, principal_id: 33, ajudante_id: null },
    ]);
    await comData();

    const campo = within(parte(1)).getByLabelText("Irmão");
    const pelo = within(campo).getByRole("group", { name: "Pelo cadastro" });
    expect(textos(pelo)).toEqual([
      "Irmão Charlie · 1º na fila · nunca fez",
      "Irmão Bravo · já tem parte em 09/09 · 2º na fila · fez em 09/09",
    ]);
    // Fora do cadastro: quem não faz a parte não está na fila dela.
    expect(
      textos(within(campo).getByRole("group", { name: "Fora do cadastro" })),
    ).toEqual(["Irmão Alfa · não faz esta parte"]);
  });

  it("a fila do Discurso é outra: quem fez a Leitura continua na frente dela", async () => {
    semanas.set("2026-09-09", [
      { tipo_de_parte_id: LEITURA, principal_id: 33, ajudante_id: null },
    ]);
    await comData();
    await qualParte(2, "Discurso");

    const pelo = within(within(parte(2)).getByLabelText("Irmão")).getByRole("group", {
      name: "Pelo cadastro",
    });

    // O Alfa e o Bravo fazem o Discurso, e nenhum fez nesta fila: pelo nome.
    expect(textos(pelo)[0]).toBe("Irmão Alfa · 1º na fila · nunca fez");
    expect(textos(pelo)[1]).toMatch(
      /^Irmão Bravo · já tem parte em 09\/09 · 2º na fila · nunca fez$/,
    );
  });

  it("a regra do mês avisa na escolha à mão, para irmão e para irmã, e deixa salvar", async () => {
    semanas.set("2026-09-09", [
      { tipo_de_parte_id: LEITURA, principal_id: 33, ajudante_id: null },
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 2 },
    ]);
    // O Bravo tem parte em dois dias do mês: a etiqueta diz os dois.
    semanas.set("2026-09-16", [
      { tipo_de_parte_id: DISCURSO, principal_id: 33, ajudante_id: null },
    ]);
    await comData();
    await escolher(within(parte(1)).getByLabelText("Irmão"), "Irmão Bravo");
    await preencher(2, "Cultivando o interesse", "Irmã Alfa", "Irmã Gama");

    expect(
      within(parte(1)).getByText(
        "Irmão Bravo já tem parte em setembro, nos dias 9 e 16",
      ),
    ).toBeInTheDocument();
    expect(
      within(parte(2)).getByText("Irmã Alfa já tem parte em setembro, no dia 9"),
    ).toBeInTheDocument();
    // Quem não tem parte no mês não leva etiqueta.
    expect(within(parte(2)).queryByText(/Irmã Gama já tem parte/)).toBeNull();

    // É aviso, e não trava.
    await usuario.click(screen.getByRole("button", SALVAR));
    expect(await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/)).toBeTruthy();
  });

  it("o mês é o do calendário: 28/09 e 04/10 não se tocam", async () => {
    semanas.set("2026-09-28", [
      { tipo_de_parte_id: LEITURA, principal_id: 33, ajudante_id: null },
    ]);
    const data = await abrirSemana();
    await usuario.type(data, "2026-10-07");
    await screen.findAllByText("1º");
    await escolher(within(parte(1)).getByLabelText("Irmão"), "Irmão Bravo");

    expect(within(parte(1)).queryByText(/já tem parte em/)).toBeNull();
  });

  it("Outra sugestão no cartão do irmão troca o irmão, evita o recusado e diz quando acabam", async () => {
    await comData();
    await usuario.click(screen.getByRole("button", { name: "Remover a Parte 2" }));
    await usuario.click(screen.getByRole("button", { name: "Preencher" }));
    await waitFor(() =>
      expect(within(parte(1)).getByLabelText("Irmão")).toHaveDisplayValue(
        nomeDe("Irmão Bravo"),
      ),
    );
    const outra = () =>
      within(parte(1)).getByRole("button", { name: "Outra sugestão para a Parte 1" });

    await usuario.click(outra());

    await waitFor(() =>
      expect(within(parte(1)).getByLabelText("Irmão")).toHaveDisplayValue(
        nomeDe("Irmão Charlie"),
      ),
    );
    expect(pedidosDeSugestao().at(-1)?.corpo).toMatchObject({
      partes: [{ grupo: "irmao", evitar_irmaos: [33] }],
    });

    await usuario.click(outra());

    expect(
      await within(parte(1)).findByText(
        "Não há outro irmão possível para esta parte. Este continua; você pode trocar o nome à mão.",
      ),
    ).toBeInTheDocument();
    expect(within(parte(1)).getByLabelText("Irmão")).toHaveDisplayValue(
      nomeDe("Irmão Charlie"),
    );
  });

  it("no celular, as filas dos irmãos ficam numa dobra ao lado da das irmãs", async () => {
    semanas.set("2026-09-09", [
      { tipo_de_parte_id: DISCURSO, principal_id: 32, ajudante_id: null },
    ]);
    await abrirSemana();

    expect(screen.getByText("Ver a fila das irmãs")).toBeInTheDocument();
    const dobra = screen.getByText("Ver as filas dos irmãos").closest("details");
    expect(dobra).not.toBeNull();
    const nela = within(dobra as HTMLElement);
    expect(nela.getByText("Leitura da Bíblia")).toBeInTheDocument();
    expect(nela.getByText("Explicando suas crenças e Discurso")).toBeInTheDocument();
    // Sem <h2> acima, um <h3> pularia um nível: texto comum, com a lista
    // apontando para ele.
    expect(nela.queryByRole("heading")).toBeNull();
    expect(nela.getAllByRole("list")[0]).toHaveAccessibleName("Leitura da Bíblia");
    expect(nela.getByText(/Cada fila anda sozinha/)).toBeInTheDocument();
    // A última vez de cada fila: o Alfa fez o Discurso, e a fila diz qual parte.
    expect(nela.getByText("09/09", { exact: false })).toBeInTheDocument();
    expect(nela.getByText(/Discurso$/, { selector: "span" })).toBeInTheDocument();
  });

  it("nas filas dos irmãos, a marca do mês e a última vez de cada fila", async () => {
    semanas.set("2026-09-02", [
      { tipo_de_parte_id: DISCURSO, principal_id: 32, ajudante_id: null },
    ]);
    semanas.set("2026-09-09", [
      { tipo_de_parte_id: LEITURA, principal_id: 33, ajudante_id: null },
    ]);
    await comData();

    const dobra = screen.getByText("Ver as filas dos irmãos").closest("details");
    const nela = within(dobra as HTMLElement);
    // No celular o título é texto comum (não há <h2> acima dele).
    const fila = (titulo: string) =>
      nela.getByText(titulo).closest("section") as HTMLElement;
    // Numa fila de uma parte só, a última é a data: o nome está no título.
    const leitura = within(fila("Leitura da Bíblia")).getAllByRole("listitem");
    const bravo = leitura.find((li) => li.textContent?.includes("Irmão Bravo"));
    expect(bravo).toHaveTextContent("Já tem parte em 09/09");
    expect(bravo).toHaveTextContent("09/09");
    expect(bravo?.textContent).not.toMatch(/Leitura da Bíblia/);
    // Numa de duas partes, a data e qual parte foi.
    const discurso = within(fila("Explicando suas crenças e Discurso")).getAllByRole(
      "listitem",
    );
    const alfa = discurso.find((li) => li.textContent?.includes("Irmão Alfa"));
    expect(alfa).toHaveTextContent("Já tem parte em 02/09");
    expect(alfa).toHaveTextContent(/02\/09.*Discurso/);
  });

  it("a regra do mês: com duas partes, a opção e a fila dizem quantas, e não as datas", async () => {
    semanas.set("2026-09-02", [
      { tipo_de_parte_id: LEITURA, principal_id: 33, ajudante_id: null },
    ]);
    semanas.set("2026-09-09", [
      { tipo_de_parte_id: DISCURSO, principal_id: 33, ajudante_id: null },
    ]);
    await comData();

    const campo = within(parte(1)).getByLabelText("Irmão");
    expect(textos(campo).some((t) => t?.includes("já tem 2 partes em setembro"))).toBe(
      true,
    );
    const dobra = screen.getByText("Ver as filas dos irmãos").closest("details");
    expect(
      within(dobra as HTMLElement).getAllByText("Já tem 2 partes em setembro").length,
    ).toBeGreaterThan(0);
  });

  it("se o mês não chega, o cartão diz que não conferiu, em vez de calar", async () => {
    const original = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (caminho: string, opcoes?: RequestInit) =>
        String(caminho).startsWith("/api/no-mes")
          ? new Response("{}", { status: 500 })
          : original(caminho, opcoes),
      ),
    );
    await comData();
    await escolher(within(parte(1)).getByLabelText("Irmão"), "Irmão Bravo");

    expect(
      await within(parte(1)).findByText(
        "Não foi possível conferir se o irmão escolhido já tem parte em setembro.",
      ),
    ).toBeInTheDocument();
  });

  it("sem irmão ativo, a seção explica em vez de mostrar lista vazia", async () => {
    pessoas = pessoas.map((p) => (p.grupo === "irmao" ? { ...p, ativa: false } : p));
    await abrirSemana();

    const dobra = screen.getByText("Ver as filas dos irmãos").closest("details");
    expect(
      within(dobra as HTMLElement).getByText(
        "Nenhum irmão ativo. Os irmãos se cadastram em Irmãos.",
      ),
    ).toBeInTheDocument();
    expect(within(dobra as HTMLElement).queryByRole("list")).toBeNull();
  });

  it("uma fila sem ninguém que a faça diz isso, e a empatada também", async () => {
    pessoas = pessoas.map((p) =>
      p.grupo === "irmao" ? { ...p, partes: p.partes.filter((i) => i !== LEITURA) } : p,
    );
    await abrirSemana();

    const dobra = within(
      screen.getByText("Ver as filas dos irmãos").closest("details") as HTMLElement,
    );
    expect(
      dobra.getByText(
        "Nenhum irmão faz esta parte ainda. As partes de cada irmão se marcam em Irmãos.",
      ),
    ).toBeInTheDocument();
    expect(
      dobra.getByText(/Ainda não há parte registrada nesta fila, então todos estão/),
    ).toBeInTheDocument();
  });

  it("Tentar de novo nas filas dos irmãos devolve o foco ao que o substituiu", async () => {
    const original = globalThis.fetch;
    let falhar = true;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (caminho: string, opcoes?: RequestInit) =>
        falhar && String(caminho).startsWith("/api/filas-dos-irmaos")
          ? new Response("{}", { status: 500 })
          : original(caminho, opcoes),
      ),
    );
    await abrirSemana({ esperarFila: false });
    const dobra = (await screen.findByText(/Ver as filas dos irmãos/)).closest(
      "details",
    ) as HTMLElement;
    const nela = within(dobra);
    const tentar = await nela.findByRole("button", { name: "Tentar de novo" });
    expect(
      screen.getByText("Ver as filas dos irmãos (não carregou)"),
    ).toBeInTheDocument();

    falhar = false;
    await usuario.click(tentar);

    await waitFor(() =>
      expect(nela.getAllByText("Irmão Bravo").length).toBeGreaterThan(0),
    );
    // O botão sumiu: o foco vai para a área da lista, e não para o topo.
    await waitFor(() =>
      expect(document.activeElement).toBe(dobra.querySelector("[tabindex='-1']")),
    );
  });

  it("se Tentar de novo nas filas dos irmãos falha outra vez, o foco volta ao botão", async () => {
    const original = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (caminho: string, opcoes?: RequestInit) =>
        String(caminho).startsWith("/api/filas-dos-irmaos")
          ? new Response("{}", { status: 500 })
          : original(caminho, opcoes),
      ),
    );
    await abrirSemana({ esperarFila: false });
    const dobra = (await screen.findByText(/Ver as filas dos irmãos/)).closest(
      "details",
    ) as HTMLElement;
    const nela = within(dobra);

    await usuario.click(await nela.findByRole("button", { name: "Tentar de novo" }));

    await waitFor(() =>
      expect(nela.getByRole("button", { name: "Tentar de novo" })).toHaveFocus(),
    );
  });

  it("diz de uma vez, para o leitor de tela, quais partes têm alguém com parte no mês", async () => {
    semanas.set("2026-09-09", [
      { tipo_de_parte_id: LEITURA, principal_id: 33, ajudante_id: null },
      { tipo_de_parte_id: INICIANDO, principal_id: 1, ajudante_id: 2 },
    ]);
    await comData();
    await escolher(within(parte(1)).getByLabelText("Irmão"), "Irmão Bravo");
    await preencher(2, "Cultivando o interesse", "Irmã Alfa", "Irmã Gama");

    expect(
      await screen.findByText(
        "Com esta data, há quem já tenha parte em setembro: veja as partes 1 e 2.",
      ),
    ).toBeInTheDocument();
  });

  it("a troca de nome que cai em quem já tem parte no mês é anunciada no cartão", async () => {
    semanas.set("2026-09-09", [
      { tipo_de_parte_id: LEITURA, principal_id: 33, ajudante_id: null },
    ]);
    await comData();

    await escolher(within(parte(1)).getByLabelText("Irmão"), "Irmão Bravo");

    const anuncio = within(parte(1))
      .getAllByRole("status")
      .map((r) => r.textContent);
    expect(anuncio).toContain("Irmão Bravo já tem parte em setembro, no dia 9.");
  });

  it("ao trocar de data, as filas dos irmãos da data anterior ficam marcadas como ocupadas", async () => {
    const original = globalThis.fetch;
    let soltar: () => void = () => {};
    let segurar = false;
    const gate = new Promise<void>((resolver) => {
      soltar = resolver;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (caminho: string, opcoes?: RequestInit) => {
        if (segurar && String(caminho).startsWith("/api/filas-dos-irmaos")) await gate;
        return original(caminho, opcoes);
      }),
    );
    const data = await comData();
    const dobra = screen.getByText("Ver as filas dos irmãos").closest("details");
    const ocupada = () => (dobra as HTMLElement).querySelector("[aria-busy='true']");
    expect(ocupada()).toBeNull();

    segurar = true;
    fireEvent.change(data, { target: { value: "2026-09-30" } });

    await waitFor(() => expect(ocupada()).not.toBeNull());
    // As opções do campo não seguem uma ordem de outra data.
    expect(
      textos(within(parte(1)).getByLabelText("Irmão")).some((t) =>
        t?.includes("na fila"),
      ),
    ).toBe(false);
    soltar();
    await waitFor(() => expect(ocupada()).toBeNull());
  });

  // ----- Contar as partes da semana -----

  const bloco = () =>
    screen.getByText("Contar as partes da semana").closest("details") as HTMLElement;
  const mais = (nome: string) =>
    within(bloco()).getByRole("button", { name: `Mais ${nome}` });
  const menos = (nome: string) =>
    within(bloco()).getByRole("button", { name: `Menos ${nome}` });
  const montar = () =>
    usuario.click(within(bloco()).getByRole("button", { name: "Montar os cartões" }));
  const resumo = () => within(bloco()).getAllByRole("status")[0] as HTMLElement;
  const numeroDe = (nome: string) =>
    within(within(bloco()).getByRole("group", { name: nome })).getByText(/^\d+$/);

  it("os contadores começam com a Leitura em 1 e o resto em 0, com sublinhas no Explicando", async () => {
    await abrirSemana();

    expect(bloco()).toHaveAttribute("open");
    expect(numeroDe("Leitura da Bíblia")).toHaveTextContent("1");
    expect(numeroDe("Iniciando conversas")).toHaveTextContent("0");
    expect(numeroDe("Explicando suas crenças, irmãs, em dupla")).toHaveTextContent("0");
    expect(numeroDe("Explicando suas crenças, irmão, sozinho")).toHaveTextContent("0");
    expect(within(bloco()).queryByText("Parte Antiga")).toBeNull();
  });

  it("o menos no zero fica indisponível mas focável, e não faz nada", async () => {
    await abrirSemana();
    const botao = menos("Iniciando conversas");

    expect(botao).toHaveAttribute("aria-disabled", "true");
    botao.focus();
    expect(botao).toHaveFocus();
    await usuario.click(botao);
    expect(numeroDe("Iniciando conversas")).toHaveTextContent("0");
  });

  it("o toque no mais anuncia o número novo", async () => {
    await abrirSemana();

    await usuario.click(mais("Iniciando conversas"));
    await usuario.click(mais("Iniciando conversas"));

    expect(numeroDe("Iniciando conversas")).toHaveTextContent("2");
    expect(
      within(bloco())
        .getAllByRole("status")
        .map((r) => r.textContent),
    ).toContain("Iniciando conversas: 2.");
  });

  it("monta os cartões que faltam, usa o em branco primeiro, e leva o foco à primeira parte montada", async () => {
    await abrirSemana();
    await usuario.click(mais("Iniciando conversas"));
    await usuario.click(mais("Iniciando conversas"));
    await usuario.click(mais("Explicando suas crenças, irmãs, em dupla"));

    await montar();

    // A Parte 2 já existia em branco: o Mii a usa, em vez de pular para a 3.
    expect(within(parte(1)).getByLabelText("Qual parte")).toHaveDisplayValue(
      "Leitura da Bíblia",
    );
    expect(within(parte(2)).getByLabelText("Qual parte")).toHaveDisplayValue(
      "Iniciando conversas",
    );
    expect(within(parte(3)).getByLabelText("Qual parte")).toHaveDisplayValue(
      "Iniciando conversas",
    );
    expect(within(parte(4)).getByLabelText("Qual parte")).toHaveDisplayValue(
      "Explicando suas crenças",
    );
    // O grupo já vem marcado: depois, só falta o Preencher.
    expect(opcao(4, "Irmãs, em dupla")).toBeChecked();
    expect(screen.queryByRole("region", { name: /^Parte 5\b/ })).toBeNull();
    expect(resumo()).toHaveTextContent(
      "Partes 2, 3 e 4 montadas: 2 Iniciando conversas e 1 Explicando suas crenças, de irmãs. Agora, Preencher sugere os nomes.",
    );
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /^Parte 2\b/ })).toHaveFocus(),
    );
    // Montar não fecha o bloco: um bloco que some ao ser usado esconderia os números.
    expect(bloco()).toHaveAttribute("open");
  });

  it("o resumo de Montar sai quando os cartões mudam, porque já não seria verdade", async () => {
    await abrirSemana();
    await usuario.click(mais("Iniciando conversas"));
    await montar();
    expect(resumo()).toHaveTextContent("Parte 2 montada: Iniciando conversas.");

    await usuario.click(screen.getByRole("button", { name: "Remover a Parte 2" }));

    expect(resumo()).toBeEmptyDOMElement();
  });

  it("todos os cartões montados entram com a animação, e não só o primeiro", async () => {
    await abrirSemana();
    await usuario.click(mais("Iniciando conversas"));
    await usuario.click(mais("Iniciando conversas"));
    await usuario.click(mais("Iniciando conversas"));

    await montar();

    // A Parte 2 já existia em branco; as partes 3 e 4 chegaram agora.
    expect(parte(3).className).toMatch(/entra/);
    expect(parte(4).className).toMatch(/entra/);
    expect(parte(2).className).not.toMatch(/entra/);
  });

  it("montar de novo, com os mesmos números, não duplica nada", async () => {
    await abrirSemana();
    await usuario.click(mais("Iniciando conversas"));
    await montar();

    await montar();

    expect(resumo()).toHaveTextContent(
      "Nada a montar: a semana já tem todas essas partes.",
    );
    expect(screen.queryByRole("region", { name: /^Parte 3\b/ })).toBeNull();
  });

  it("não tira cartão: diz que sobrou, e o cartão continua", async () => {
    await abrirSemana();
    await usuario.click(menos("Leitura da Bíblia"));

    await montar();

    expect(resumo()).toHaveTextContent(
      "A semana tem 1 Leitura da Bíblia, e você contou 0. O Mii não tira partes: se sobrou, use Remover no cartão.",
    );
    expect(within(parte(1)).getByLabelText("Qual parte")).toHaveDisplayValue(
      "Leitura da Bíblia",
    );
  });

  it("com tudo em zero, diz isso", async () => {
    await abrirSemana();
    await usuario.click(menos("Leitura da Bíblia"));
    await usuario.click(screen.getByRole("button", { name: "Remover a Parte 1" }));

    await montar();

    expect(resumo()).toHaveTextContent(
      "Nada a montar: todas as contagens estão em zero.",
    );
  });

  it("não escolhe o grupo de um Explicando sem grupo, e diz que ele ficou de fora", async () => {
    await abrirSemana();
    await qualParte(2, "Explicando suas crenças");
    await usuario.click(mais("Explicando suas crenças, irmãs, em dupla"));

    await montar();

    expect(resumo()).toHaveTextContent(
      "A Parte 2, Explicando suas crenças, ainda não diz se é de irmãs ou de irmão, e ficou fora da conta.",
    );
    // O cartão sem grupo continua sem grupo; o montado é outro.
    expect(opcao(2, "Irmãs, em dupla")).not.toBeChecked();
    expect(opcao(2, "Irmão, sozinho")).not.toBeChecked();
    expect(opcao(3, "Irmãs, em dupla")).toBeChecked();
  });

  it("depois de salvar, os contadores voltam ao início e o bloco abre", async () => {
    await comData();
    await usuario.click(mais("Iniciando conversas"));
    await montar();
    await escolher(within(parte(1)).getByLabelText("Irmão"), "Irmão Bravo");
    await preencher(2, "Iniciando conversas", "Irmã Alfa", "Irmã Beta");
    bloco().removeAttribute("open");

    await usuario.click(screen.getByRole("button", SALVAR));
    await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/);

    expect(bloco()).toHaveAttribute("open");
    expect(numeroDe("Iniciando conversas")).toHaveTextContent("0");
    expect(numeroDe("Leitura da Bíblia")).toHaveTextContent("1");
    expect(resumo()).toBeEmptyDOMElement();
  });

  it("uma semana gravada que reabre fecha o bloco", async () => {
    semanas.set("2026-09-23", [
      { tipo_de_parte_id: DISCURSO, principal_id: 32, ajudante_id: null },
    ]);
    const data = await abrirSemana();
    expect(bloco()).toHaveAttribute("open");

    await usuario.type(data, "2026-09-23");
    await screen.findByText(/Esta semana já está registrada/);

    await waitFor(() => expect(bloco()).not.toHaveAttribute("open"));
  });

  it("enquanto a data é conferida, montar espera, como Preencher", async () => {
    const original = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (caminho: string, opcoes?: RequestInit) =>
        String(caminho).startsWith("/api/semanas/")
          ? new Promise<Response>(() => {})
          : original(caminho, opcoes),
      ),
    );
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await usuario.click(mais("Iniciando conversas"));

    await montar();

    expect(resumo()).toHaveTextContent(
      "Ainda conferindo se esta data já tem registro. Tente de novo em instantes.",
    );
    expect(screen.queryByRole("region", { name: /^Parte 3\b/ })).toBeNull();
  });

  it("na tela larga, o painel mostra as duas filas lado a lado, sem acordeão", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    await abrirSemana();

    const painel = screen.getByRole("complementary", { name: "Filas do rodízio" });
    expect(painel.querySelectorAll("details")).toHaveLength(0);
    // Um <h2> acima, as duas filas como <h3> e as filas dos irmãos como <h4>.
    expect(
      within(painel).getByRole("heading", { level: 3, name: "Fila das irmãs" }),
    ).toBeInTheDocument();
    expect(
      within(painel).getByRole("heading", { level: 3, name: "Filas dos irmãos" }),
    ).toBeInTheDocument();
    expect(
      within(painel).getByRole("heading", { level: 4, name: "Leitura da Bíblia" }),
    ).toBeInTheDocument();
  });

  it("Preencher com Explicando sem grupo leva o foco à escolha", async () => {
    await comData();
    await qualParte(2, "Explicando suas crenças");

    await usuario.click(screen.getByRole("button", { name: "Preencher" }));

    expect(opcao(2, "Irmãs, em dupla")).toHaveFocus();
    expect(grupo(2)).toHaveAccessibleDescription(/A sugestão depende disso\./);
    expect(pedidosDeSugestao()).toHaveLength(0);
  });

  it("a semana reaberta volta como foi gravada, sem Leitura a mais", async () => {
    semanas.set("2026-09-23", [
      { tipo_de_parte_id: EXPLICANDO, principal_id: 32, ajudante_id: null },
    ]);
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText(/Esta semana já está registrada/);

    expect(screen.queryByRole("region", { name: /^Parte 2\b/ })).toBeNull();
    expect(opcao(1, "Irmão, sozinho")).toBeChecked();
    expect(within(parte(1)).getByLabelText("Irmão")).toHaveDisplayValue(
      nomeDe("Irmão Alfa"),
    );
  });

  it("a parte desativada de uma semana antiga aparece pelo nome, num grupo à parte", async () => {
    semanas.set("2026-09-23", [
      { tipo_de_parte_id: ANTIGA, principal_id: 31, ajudante_id: null },
    ]);
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await screen.findByText(/Esta semana já está registrada/);

    const qual = within(parte(1)).getByLabelText("Qual parte");
    expect(qual).toHaveDisplayValue("Parte Antiga · desativada");
    expect(
      within(qual).getByRole("group", { name: "Desativadas" }),
    ).toBeInTheDocument();
    expect(within(parte(1)).getByLabelText("Irmão")).toHaveDisplayValue(
      nomeDe("Irmão Charlie"),
    );
  });

  it("o irmão ausente na data é avisado na opção e no cartão", async () => {
    ausencias.set(33, [{ id: 99, inicio: "2026-09-20", fim: "2026-09-27" }]);
    await comData();
    const campo = within(parte(1)).getByLabelText("Irmão");

    expect(
      await within(campo).findByRole("option", {
        name: /^Irmão Bravo · ausente até 27\/09/,
      }),
    ).toBeInTheDocument();
    await escolher(campo, "Irmão Bravo");

    expect(
      within(parte(1)).getByText("Irmão Bravo está ausente nesta data"),
    ).toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho === "/api/ausentes?em=2026-09-23")).toBe(true);
  });

  it("a substituição do irmão tem uma caixa só, e trocar o irmão tira a marca", async () => {
    await comData();
    await usuario.click(screen.getByRole("button", { name: "Remover a Parte 2" }));
    await escolher(within(parte(1)).getByLabelText("Irmão"), "Irmão Bravo");
    await usuario.click(
      within(parte(1)).getByRole("button", { name: "Marcar substituição na Parte 1" }),
    );

    const marca = within(parte(1)).getByRole("group", { name: "Substituição" });
    expect(within(marca).getAllByRole("checkbox")).toHaveLength(1);
    expect(marca).toHaveAccessibleDescription(
      "Marcado, ele continua no mesmo lugar da fila e a parte conta no mês.",
    );
    await usuario.click(
      within(marca).getByRole("checkbox", { name: "Fez no lugar de outro irmão" }),
    );

    await escolher(within(parte(1)).getByLabelText("Irmão"), "Irmão Charlie");

    expect(
      within(marca).getByText("A marca saiu, porque o nome mudou."),
    ).toBeInTheDocument();
    const caixa = within(marca).getByRole("checkbox", {
      name: "Fez no lugar de outro irmão",
    });
    expect(caixa).not.toBeChecked();

    await usuario.click(caixa);
    await usuario.click(screen.getByRole("button", SALVAR));
    // Quem só cobriu, irmã ou irmão, continua no mesmo lugar da fila.
    expect(await avisoDeSucesso(/Semana de 23\/09\/2026 registrada/)).toHaveTextContent(
      "Quem só cobriu continua no mesmo lugar da fila.",
    );
    expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toEqual({
      partes: [
        {
          tipo_de_parte_id: LEITURA,
          principal_id: 31,
          ajudante_id: null,
          principal_substituta: true,
          ajudante_substituta: false,
        },
      ],
    });
  });

  it("a página do irmão diz a última parte pelo nome, e conta cada parte", async () => {
    semanas.set("2026-10-14", [
      { tipo_de_parte_id: LEITURA, principal_id: 33, ajudante_id: null },
    ]);
    semanas.set("2026-10-21", [
      { tipo_de_parte_id: DISCURSO, principal_id: 33, ajudante_id: null },
    ]);
    semanas.set("2026-10-28", [
      {
        tipo_de_parte_id: LEITURA,
        principal_id: 33,
        ajudante_id: null,
        principal_substituta: true,
      },
    ]);
    await abrirEm("/irmaos/33");

    const ultima = await screen.findByRole("region", { name: "Última parte" });
    expect(
      await within(ultima).findByText("quarta-feira, 21/10/2026 — Discurso"),
    ).toBeInTheDocument();
    expect(
      within(ultima).getByText(
        "Depois, cobriu a parte Leitura da Bíblia em 28/10/2026. Substituição não mexe no lugar dele na fila.",
      ),
    ).toBeInTheDocument();

    // A Leitura, sozinha na fila: o número na própria linha. Explicando e
    // Discurso: uma sublinha cada, com o zero. A unidade é para o leitor.
    const partes = screen.getByRole("region", { name: "Partes que pode fazer" });
    const linha = (nome: string) =>
      within(partes).getByText(nome).closest("li") as HTMLElement;
    expect(within(linha("Leitura da Bíblia")).getByText("2 vezes")).toBeInTheDocument();
    expect(within(linha("Discurso")).getByText("1 vez")).toBeInTheDocument();
    expect(
      within(linha("Explicando suas crenças")).getByText("nenhuma vez"),
    ).toBeInTheDocument();
  });
});

describe("a abertura da tela", () => {
  it("abre já na data da reunião da semana, e a semana com evento leva ao dia dele", async () => {
    vi.mocked(dataInicialDaReuniao).mockReturnValue("2026-09-23");
    try {
      const data = (await abrirSemana()) as HTMLInputElement;
      expect(data).toHaveValue("2026-09-23");
    } finally {
      vi.mocked(dataInicialDaReuniao).mockReturnValue("");
    }
  });

  it("com a reunião da semana em outro dia, abre nesse dia", async () => {
    vi.mocked(dataInicialDaReuniao).mockReturnValue("2026-09-23");
    eventosDaApi = [
      { semana: "2026-09-23", tipo: "muda_dia", dia: "2026-09-22", descricao: null },
    ];
    try {
      const data = (await abrirSemana()) as HTMLInputElement;
      await waitFor(() => expect(data).toHaveValue("2026-09-22"));
    } finally {
      vi.mocked(dataInicialDaReuniao).mockReturnValue("");
    }
  });
});

describe("a data é sempre uma quarta-feira", () => {
  const usuario = userEvent.setup();

  it("uma data de outro dia vai para a quarta da semana e diz por quê", async () => {
    const data = (await abrirSemana()) as HTMLInputElement;
    fireEvent.change(data, { target: { value: "2026-09-22" } }); // terça
    expect(data).toHaveValue("2026-09-23");
    expect(
      await screen.findByText(/A reunião é na quarta-feira, então a data foi para/),
    ).toBeInTheDocument();
  });

  it("uma quarta não leva aviso nenhum", async () => {
    const data = (await abrirSemana()) as HTMLInputElement;
    fireEvent.change(data, { target: { value: "2026-09-23" } });
    expect(data).toHaveValue("2026-09-23");
    expect(screen.queryByText(/então a data foi para/)).toBeNull();
  });

  it("uma semana com a reunião em outro dia leva a data a esse dia", async () => {
    eventosDaApi = [
      { semana: "2026-09-23", tipo: "muda_dia", dia: "2026-09-22", descricao: null },
    ];
    const data = (await abrirSemana()) as HTMLInputElement;
    fireEvent.change(data, { target: { value: "2026-09-23" } });
    await waitFor(() => expect(data).toHaveValue("2026-09-22"));
    expect(screen.queryByText(/então a data foi para/)).toBeNull();
  });

  it("a semana sem reunião continua na quarta, com o aviso do evento", async () => {
    eventosDaApi = [
      { semana: "2026-09-23", tipo: "sem_reuniao", dia: null, descricao: "Assembleia" },
    ];
    const data = (await abrirSemana()) as HTMLInputElement;
    fireEvent.change(data, { target: { value: "2026-09-25" } });
    expect(data).toHaveValue("2026-09-23");
    expect(await screen.findByText(/Sem reunião — Assembleia/)).toBeInTheDocument();
  });

  it("as setas andam de quarta em quarta, mesmo saindo do dia de um evento", async () => {
    eventosDaApi = [
      { semana: "2026-09-23", tipo: "muda_dia", dia: "2026-09-22", descricao: null },
    ];
    const data = (await abrirSemana()) as HTMLInputElement;
    fireEvent.change(data, { target: { value: "2026-09-23" } });
    await waitFor(() => expect(data).toHaveValue("2026-09-22"));
    eventosDaApi = [];
    await usuario.click(screen.getByRole("button", { name: "Próxima semana" }));
    expect(data).toHaveValue("2026-09-30");
  });
});

describe("as setas de semana", () => {
  const usuario = userEvent.setup();

  it("andam sete dias para a frente e para trás a partir da data", async () => {
    const data = await abrirSemana();
    await usuario.type(data, "2026-09-23");
    await usuario.click(screen.getByRole("button", { name: "Próxima semana" }));
    expect(data).toHaveValue("2026-09-30");
    await usuario.click(screen.getByRole("button", { name: "Semana anterior" }));
    await usuario.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(data).toHaveValue("2026-09-16");
  });

  it("sem data, a primeira seta leva à quarta-feira desta semana", async () => {
    const data = await abrirSemana();
    await usuario.click(screen.getByRole("button", { name: "Próxima semana" }));
    expect((data as HTMLInputElement).value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // A quarta-feira da semana de hoje.
    expect(new Date(`${(data as HTMLInputElement).value}T00:00:00Z`).getUTCDay()).toBe(
      3,
    );
  });

  it("a aba Mês leva à visão do mês", async () => {
    await abrirSemana();
    const abas = screen.getByRole("navigation", { name: "Reunião" });
    expect(within(abas).getByRole("link", { name: "Semana" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(abas).getByRole("link", { name: "Mês" })).toHaveAttribute(
      "href",
      "/mes",
    );
  });
});
