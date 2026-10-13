import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Atribuicao, EstadoDoCampo } from "../api/cliente";
import { CorrigirOFechamento } from "./CorrigirOFechamento";

type Pedido = { metodo: string; caminho: string; corpo?: Record<string, unknown> };

let pedidos: Pedido[];
let resposta: () => Response;

const SEGUNDA = "2026-10-05";

function atribuicao(parte: Partial<Atribuicao>): Atribuicao {
  return {
    id: 1,
    territorio_id: 1,
    dirigente_id: null,
    dia_da_semana: 2,
    posicao: 1,
    saida_id: 5,
    inicio: "2026-09-29",
    quadras: 3,
    quadras_feitas: [],
    quadras_em_parte: [],
    ...parte,
  };
}

function campo(parte: Partial<EstadoDoCampo> = {}): EstadoDoCampo {
  return {
    campanha: null,
    visita: null,
    superintendente: null,
    // A terça, em mãos, com o fixo único; a quarta, pausada para a visita.
    atribuicoes: [atribuicao({ id: 900, territorio_id: 1, dia_da_semana: 2 })],
    fila: [],
    sem_saida: [],
    pausadas: [
      atribuicao({ id: 901, territorio_id: 2, dia_da_semana: 3, inicio: "2026-10-07" }),
    ],
    semanas_fechadas: [SEGUNDA],
    relatos: [],
    ...parte,
  };
}

beforeEach(() => {
  pedidos = [];
  resposta = () => new Response(null, { status: 204 });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      pedidos.push({
        metodo: opcoes.method ?? "GET",
        caminho,
        corpo: typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined,
      });
      return resposta();
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function abrir(estado: EstadoDoCampo = campo()) {
  const recarregar = vi.fn(async () => {});
  const falhar = vi.fn();
  const anunciar = vi.fn();
  render(
    <CorrigirOFechamento
      segunda={SEGUNDA}
      territorios={[
        { id: 1, numero: 3, cor: null, ativo: true, quadras: 3 },
        { id: 2, numero: 7, cor: null, ativo: true, quadras: 3 },
      ]}
      dirigentes={[
        { id: 10, nome: "Irmão Alfa", dirigente: true },
        { id: 11, nome: "Irmão Beta", dirigente: true },
      ]}
      dias={[
        { dia_da_semana: 2, ativo: true, dirigentes: [10] },
        { dia_da_semana: 3, ativo: true, dirigentes: [] },
      ]}
      campo={estado}
      escala={[]}
      semanaDeVisita={false}
      recarregar={recarregar}
      falhar={falhar}
      anunciar={anunciar}
    />,
  );
  return { recarregar, falhar, anunciar };
}

const posts = () => pedidos.filter((p) => p.metodo === "POST");

describe("corrigir o fechamento", () => {
  it("fechado, é um botão só; aberto, lista o em mãos e o pausado, todos em Continua", async () => {
    const usuario = userEvent.setup();
    abrir();
    expect(screen.queryByText(/Território 3/)).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Corrigir o fechamento" }));
    expect(screen.getByText("Território 3, terça")).toBeVisible();
    expect(
      screen.getByText("Território 7, quarta (em espera para a visita)"),
    ).toBeVisible();
    expect(
      screen.getByRole("radio", { name: /Continua \(território 3/ }),
    ).toBeChecked();
    expect(
      screen.getByRole("radio", { name: /Continua \(território 7/ }),
    ).toBeChecked();
    // No Continua, as quadras se corrigem pelo lápis.
    expect(
      screen.getAllByRole("button", { name: "Editar até onde foi feito" }),
    ).toHaveLength(2);
  });

  it("não mostra o que só foi pego depois da semana, e some sem nada da semana", () => {
    abrir(
      campo({
        atribuicoes: [atribuicao({ id: 902, inicio: "2026-10-13" })],
        pausadas: [],
      }),
    );
    expect(screen.queryByRole("button", { name: "Corrigir o fechamento" })).toBeNull();
  });

  it("salvar sem mudar nada não grava nada", async () => {
    const usuario = userEvent.setup();
    const { anunciar } = abrir();
    await usuario.click(screen.getByRole("button", { name: "Corrigir o fechamento" }));
    await usuario.click(screen.getByRole("button", { name: "Salvar a correção" }));
    expect(posts()).toEqual([]);
    expect(anunciar).toHaveBeenCalledWith("Nada mudou: todos continuam.");
  });

  it("Terminou sugere o fixo e grava o dia; Volta para a fila devolve no domingo", async () => {
    const usuario = userEvent.setup();
    const { recarregar, anunciar } = abrir();
    await usuario.click(screen.getByRole("button", { name: "Corrigir o fechamento" }));
    await usuario.click(screen.getByRole("radio", { name: /Terminou \(território 3/ }));
    // O fixo único da terça já vem escolhido.
    expect(screen.getByLabelText(/Quem dirigiu \(território 3/)).toHaveValue("10");
    await usuario.selectOptions(
      screen.getByLabelText(/Dia em que terminou \(território 3/),
      "2026-10-06",
    );
    await usuario.click(
      screen.getByRole("radio", { name: /Volta para a fila .*território 7/ }),
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar a correção" }));

    expect(posts()).toEqual([
      {
        metodo: "POST",
        caminho: "/api/campo/atribuicoes/900/terminar",
        corpo: { data: "2026-10-06", dirigente_id: 10 },
      },
      {
        metodo: "POST",
        caminho: "/api/campo/atribuicoes/901/devolver",
        corpo: { data: "2026-10-11" },
      },
    ]);
    expect(recarregar).toHaveBeenCalled();
    expect(anunciar).toHaveBeenCalledWith(
      "Fechamento de 05/10/2026 corrigido: 1 terminou, 1 voltou para a fila.",
    );
  });

  it("sem quem dirigiu, avisa e não grava nada", async () => {
    const usuario = userEvent.setup();
    const { falhar } = abrir();
    await usuario.click(screen.getByRole("button", { name: "Corrigir o fechamento" }));
    // A quarta não tem fixo: ninguém vem sugerido.
    await usuario.click(screen.getByRole("radio", { name: /Terminou \(território 7/ }));
    expect(screen.getByLabelText(/Quem dirigiu \(território 7/)).toHaveValue("");
    await usuario.click(screen.getByRole("button", { name: "Salvar a correção" }));
    expect(falhar).toHaveBeenCalledWith("Escolha quem dirigiu o território 7, quarta.");
    expect(posts()).toEqual([]);
  });

  it("o pausado só pode terminar a partir do dia em que foi pego", async () => {
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(screen.getByRole("button", { name: "Corrigir o fechamento" }));
    await usuario.click(screen.getByRole("radio", { name: /Terminou \(território 7/ }));
    const dias = Array.from(
      (screen.getByLabelText(/Dia em que terminou \(território 7/) as HTMLSelectElement)
        .options,
    ).map((o) => o.value);
    expect(dias[0]).toBe("2026-10-07");
    expect(dias.at(-1)).toBe("2026-10-11");
  });

  it("explica quando o território já foi registrado no dia", async () => {
    resposta = () =>
      new Response(JSON.stringify({ detail: "ja_feito" }), { status: 409 });
    const usuario = userEvent.setup();
    const { falhar } = abrir();
    await usuario.click(screen.getByRole("button", { name: "Corrigir o fechamento" }));
    await usuario.click(screen.getByRole("radio", { name: /Terminou \(território 3/ }));
    await usuario.click(screen.getByRole("button", { name: "Salvar a correção" }));
    expect(falhar).toHaveBeenCalledWith(
      "Um dos territórios já foi registrado nessa data.",
    );
  });

  it("quem informou na enquete que terminou já vem como Terminou, no dia da resposta", async () => {
    const usuario = userEvent.setup();
    abrir(
      campo({
        relatos: [
          {
            atribuicao_id: 900,
            data: "2026-10-06",
            resposta: "terminou",
            quadras_feitas: [],
            quadras_em_parte: [],
            pessoa_nome: "Irmão Alfa",
          },
        ],
      }),
    );
    await usuario.click(screen.getByRole("button", { name: "Corrigir o fechamento" }));
    expect(
      screen.getByRole("radio", { name: /Terminou \(território 3/ }),
    ).toBeChecked();
    expect(screen.getByLabelText(/Dia em que terminou \(território 3/)).toHaveValue(
      "2026-10-06",
    );
    // O outro, sem resposta nem quadras, continua.
    expect(
      screen.getByRole("radio", { name: /Continua \(território 7/ }),
    ).toBeChecked();
  });

  it("com todas as quadras feitas, já vem como Terminou", async () => {
    const usuario = userEvent.setup();
    abrir(
      campo({
        atribuicoes: [atribuicao({ id: 900, quadras: 2, quadras_feitas: [0, 1] })],
      }),
    );
    await usuario.click(screen.getByRole("button", { name: "Corrigir o fechamento" }));
    expect(
      screen.getByRole("radio", { name: /Terminou \(território 3/ }),
    ).toBeChecked();
  });

  it("marcar todas as quadras feitas pelo lápis passa o Continua para Terminou", async () => {
    const usuario = userEvent.setup();
    let estado = campo();
    const { rerender } = render(<></>);
    const montar = () =>
      rerender(
        <CorrigirOFechamento
          segunda={SEGUNDA}
          territorios={[
            { id: 1, numero: 3, cor: null, ativo: true, quadras: 3 },
            { id: 2, numero: 7, cor: null, ativo: true, quadras: 3 },
          ]}
          dirigentes={[{ id: 10, nome: "Irmão Alfa", dirigente: true }]}
          dias={[{ dia_da_semana: 2, ativo: true, dirigentes: [10] }]}
          campo={estado}
          escala={[]}
          semanaDeVisita={false}
          recarregar={async () => {
            // O servidor devolve as quadras que o lápis gravou.
            estado = campo({
              atribuicoes: [atribuicao({ id: 900, quadras_feitas: [0, 1, 2] })],
            });
            montar();
          }}
          falhar={vi.fn()}
          anunciar={vi.fn()}
        />,
      );
    montar();
    await usuario.click(screen.getByRole("button", { name: "Corrigir o fechamento" }));
    // Escolhe Continua de propósito (passando pelo Terminou, para a escolha ficar
    // gravada): ainda assim, as quadras todas feitas mandam.
    await usuario.click(screen.getByRole("radio", { name: /Terminou \(território 3/ }));
    await usuario.click(screen.getByRole("radio", { name: /Continua \(território 3/ }));
    const [lapis] = screen.getAllByRole("button", {
      name: "Editar até onde foi feito",
    });
    await usuario.click(lapis as HTMLElement);
    for (const quadra of ["A", "B", "C"])
      await usuario.selectOptions(screen.getByLabelText(`Quadra ${quadra}`), "feita");
    await usuario.click(screen.getByRole("button", { name: "Salvar nota" }));
    expect(
      await screen.findByRole("radio", { name: /Terminou \(território 3/ }),
    ).toBeChecked();
  });
});
