import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotaDoTerritorio } from "./NotaDoTerritorio";

let pedidos: { metodo: string; caminho: string; corpo?: unknown }[];

beforeEach(() => {
  pedidos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      pedidos.push({
        metodo: opcoes.method ?? "GET",
        caminho,
        corpo: typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined,
      });
      return new Response(null, { status: 204 });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const ANOTADA = {
  nota: "Até a rua das Flores",
  nota_em: "2026-10-12T21:00:00Z",
  nota_por_nome: "Irmão Fictício",
};

describe("até onde o território em mãos foi feito", () => {
  it("mostra as quadras pendentes e o texto, com quem anotou", () => {
    render(
      <NotaDoTerritorio
        atribuicaoId={40}
        inicial={{ ...ANOTADA, quadras: 3, quadras_feitas: [0], quadras_em_parte: [] }}
        podeEditar={false}
      />,
    );
    expect(
      screen.getByText("Quadras que faltam: Quadras B e C pendentes"),
    ).toBeVisible();
    expect(
      screen.getByText(/Observação: Até a rua das Flores Anotado por Irmão Fictício/),
    ).toBeVisible();
    // Para quem só lê não há lápis nem campo.
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("quem só lê não vê nada quando não há o que dizer", () => {
    const { container } = render(
      <NotaDoTerritorio
        atribuicaoId={41}
        inicial={{ quadras: 1, quadras_feitas: [], quadras_em_parte: [] }}
        podeEditar={false}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("o lápis abre a edição: quem altera o campo corrige as quadras e o texto", async () => {
    render(
      <NotaDoTerritorio
        atribuicaoId={40}
        inicial={{ quadras: 3, quadras_feitas: [0], quadras_em_parte: [] }}
        podeEditar
      />,
    );
    const usuario = userEvent.setup();
    await usuario.click(
      screen.getByRole("button", { name: "Editar até onde foi feito" }),
    );
    await usuario.selectOptions(screen.getByLabelText("Quadra B"), "em_parte");
    await usuario.selectOptions(screen.getByLabelText("Quadra A"), "pendente");
    await usuario.type(screen.getByLabelText("Observação"), "Parou na rua 3");
    await usuario.click(screen.getByRole("button", { name: "Salvar nota" }));

    expect(pedidos).toEqual([
      {
        metodo: "PUT",
        caminho: "/api/campo/atribuicoes/40/nota",
        corpo: {
          nota: "Parou na rua 3",
          quadras_feitas: [],
          quadras_em_parte: [1],
        },
      },
    ]);
    // Voltou ao resumo, já com o que foi salvo.
    expect(
      await screen.findByText(
        "Quadras que faltam: Quadra B em parte · Quadras A e C pendentes",
      ),
    ).toBeVisible();
    expect(screen.getByText(/Observação: Parou na rua 3/)).toBeVisible();
  });

  it("sem saber as quadras (dado antigo) só edita o texto e não manda quadras", async () => {
    render(<NotaDoTerritorio atribuicaoId={40} inicial={{}} podeEditar />);
    // Nada anotado: nenhuma linha, só o lápis.
    expect(screen.queryByText(/Até onde foi feito/)).toBeNull();
    const usuario = userEvent.setup();
    await usuario.click(
      screen.getByRole("button", { name: "Editar até onde foi feito" }),
    );
    expect(screen.queryByLabelText("Quadra A")).toBeNull();
    await usuario.type(screen.getByLabelText("Observação"), "Metade feita");
    await usuario.click(screen.getByRole("button", { name: "Salvar nota" }));
    expect(pedidos[0]?.corpo).toEqual({ nota: "Metade feita" });
  });

  it("o dirigente edita só a observação, pela rota do Meu campo", async () => {
    render(
      <NotaDoTerritorio
        atribuicaoId={40}
        inicial={{ ...ANOTADA, quadras: 3, quadras_feitas: [0], quadras_em_parte: [] }}
        podeEditar
        soObservacao
      />,
    );
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole("button", { name: "Editar a observação" }));
    // As quadras ele dá na enquete: aqui não há como mexer nelas.
    expect(screen.queryByLabelText("Quadra A")).toBeNull();
    const campo = screen.getByLabelText("Observação");
    expect(campo).toHaveValue("Até a rua das Flores");
    await usuario.clear(campo);
    await usuario.type(campo, "Fizemos um L na B");
    await usuario.click(screen.getByRole("button", { name: "Salvar observação" }));

    expect(pedidos).toEqual([
      {
        metodo: "PUT",
        caminho: "/api/meu-campo/atribuicoes/40/nota",
        corpo: { nota: "Fizemos um L na B" },
      },
    ]);
    expect(await screen.findByText(/Observação: Fizemos um L na B/)).toBeVisible();
    expect(screen.getByText("Observação salva.")).toBeInTheDocument();
  });

  it("avisa a tela depois de gravar, para o fechamento ler o estado novo", async () => {
    const aoSalvar = vi.fn();
    render(
      <NotaDoTerritorio
        atribuicaoId={40}
        inicial={{ quadras: 2, quadras_feitas: [0, 1], quadras_em_parte: [] }}
        podeEditar
        aoSalvar={aoSalvar}
      />,
    );
    const usuario = userEvent.setup();
    await usuario.click(
      screen.getByRole("button", { name: "Editar até onde foi feito" }),
    );
    await usuario.selectOptions(screen.getByLabelText("Quadra A"), "pendente");
    await usuario.click(screen.getByRole("button", { name: "Salvar nota" }));
    expect(aoSalvar).toHaveBeenCalledTimes(1);
  });

  it("cancelar volta sem gravar", async () => {
    render(<NotaDoTerritorio atribuicaoId={40} inicial={ANOTADA} podeEditar />);
    const usuario = userEvent.setup();
    await usuario.click(
      screen.getByRole("button", { name: "Editar até onde foi feito" }),
    );
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(pedidos).toEqual([]);
    expect(screen.getByText(/Até onde foi feito: Até a rua das Flores/)).toBeVisible();
  });
});
