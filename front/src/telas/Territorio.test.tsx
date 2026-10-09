import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DiasDeCampo } from "./DiasDeCampo";
import { Territorio } from "./Territorio";

let pedidos: {
  metodo: string;
  caminho: string;
  corpo?: unknown;
  tipo?: string | null;
}[];
let fotosExistentes = { geral: false, territorios: [] as number[] };

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status });

beforeEach(() => {
  pedidos = [];
  fotosExistentes = { geral: false, territorios: [] };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      const metodo = opcoes.method ?? "GET";
      const corpo =
        typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
      pedidos.push({
        metodo,
        caminho,
        corpo,
        tipo: new Headers(opcoes.headers).get("Content-Type"),
      });
      if (caminho === "/api/fotos-dos-territorios") return json(fotosExistentes);
      if (caminho.startsWith("/api/mapa-dos-territorios") && metodo === "PUT")
        return new Response(null, { status: 204 });
      if (caminho === "/api/territorios" && metodo === "GET")
        return json([
          { id: 1, numero: 3, cor: "#ff0000", ativo: true, quadras: 1 },
          { id: 2, numero: 7, cor: null, ativo: true, quadras: 3 },
        ]);
      if (caminho === "/api/territorios")
        return json({ id: 9, ...corpo, ativo: true }, 201);
      if (caminho === "/api/dirigentes")
        return json([
          { id: 10, nome: "Irmão Dirigente", dirigente: true },
          { id: 11, nome: "Irmão Comum", dirigente: false },
          { id: 12, nome: "Irmão Segundo", dirigente: true },
        ]);
      if (caminho === "/api/saidas-do-campo") return json([]);
      if (caminho === "/api/dias-do-campo" && metodo === "GET")
        return json(
          [1, 2, 3, 4, 5, 6, 7].map((d) => ({
            dia_da_semana: d,
            ativo: d !== 1,
            dirigentes: [],
          })),
        );
      if (caminho.startsWith("/api/dias-do-campo/"))
        return json({ dia_da_semana: 2, ...corpo });
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function abrir(tela: "territorios" | "dias") {
  render(
    <MemoryRouter>
      {tela === "territorios" ? (
        <Territorio podeAlterar />
      ) : (
        <DiasDeCampo podeAlterar />
      )}
    </MemoryRouter>,
  );
}

describe("os territórios", () => {
  it("lista os territórios, com a cor só quando existe", async () => {
    abrir("territorios");
    expect(await screen.findByText("Território 3")).toBeInTheDocument();
    expect(screen.getByText("Território 7")).toBeInTheDocument();
  });

  it("cadastra com a cor escolhida no seletor, e sem cor por padrão", async () => {
    abrir("territorios");
    await screen.findByText("Território 3");
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText("Número"), "12");
    await usuario.click(screen.getByRole("button", { name: "Cadastrar território" }));

    const criacao = pedidos.find((p) => p.metodo === "POST");
    expect(criacao?.corpo).toEqual({ numero: 12, cor: null, quadras: 1 });
  });
});

describe("as quadras", () => {
  it("a lista diz as quadras de cada território, no singular quando é uma só", async () => {
    abrir("territorios");
    await screen.findByText("Território 3");

    expect(screen.getByText("Quadra: A")).toBeVisible();
    expect(screen.getByText("Quadras: A, B e C")).toBeVisible();
  });

  it("o cadastro diz quantas quadras tem, e explica: 3 é A, B e C", async () => {
    abrir("territorios");
    await screen.findByText("Território 3");
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText("Número"), "12");
    expect(screen.getByText("1 quadra: A.")).toBeVisible();
    await usuario.clear(screen.getByLabelText("Quadras"));
    await usuario.type(screen.getByLabelText("Quadras"), "3");
    expect(screen.getByText("3 quadras: A, B e C.")).toBeVisible();
    await usuario.click(screen.getByRole("button", { name: "Cadastrar território" }));
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({
      numero: 12,
      cor: null,
      quadras: 3,
    });
  });

  it("recusa quadras fora de 1 a 26 sem mandar ao servidor", async () => {
    abrir("territorios");
    await screen.findByText("Território 3");
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText("Número"), "12");
    await usuario.clear(screen.getByLabelText("Quadras"));
    await usuario.type(screen.getByLabelText("Quadras"), "27");
    await usuario.click(screen.getByRole("button", { name: "Cadastrar território" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Informe de 1 a 26 quadras.",
    );
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
  });
});

describe("a cor", () => {
  it("o botão escolhe uma cor, o seletor aparece habilitado e dá para tirá-la", async () => {
    abrir("territorios");
    await screen.findByText("Território 3");
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText("Número"), "12");
    await usuario.click(screen.getByRole("button", { name: "Escolher cor" }));

    expect(screen.getByLabelText("Cor")).toBeEnabled();
    await usuario.click(screen.getByRole("button", { name: "Cadastrar território" }));
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({
      numero: 12,
      cor: "#7c3aed",
      quadras: 1,
    });
  });

  it("Tirar a cor volta ao botão de escolher", async () => {
    abrir("territorios");
    await screen.findByText("Território 3");
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole("button", { name: "Escolher cor" }));
    await usuario.click(screen.getByRole("button", { name: "Tirar a cor" }));
    expect(screen.getByRole("button", { name: "Escolher cor" })).toBeInTheDocument();
  });
});

describe("os dias de campo", () => {
  it("mostra os sete dias, com a segunda desligada", async () => {
    abrir("dias");
    expect(await screen.findByRole("heading", { name: "Segunda" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Domingo" })).toBeInTheDocument();
    const caixas = screen.getAllByLabelText("Tem campo neste dia");
    expect(caixas).toHaveLength(7);
    expect(caixas[0]).not.toBeChecked();
    expect(caixas[1]).toBeChecked();
  });

  it("só oferece os dirigentes, e deixa marcar mais de um no mesmo dia", async () => {
    abrir("dias");
    await screen.findByRole("heading", { name: "Terça" });
    expect(screen.queryByLabelText("Irmão Comum")).toBeNull();
    const usuario = userEvent.setup();
    await usuario.click(screen.getAllByLabelText("Irmão Dirigente")[0] as HTMLElement);
    await usuario.click(screen.getByRole("button", { name: "Salvar terça" }));
    expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toEqual({
      ativo: true,
      dirigentes: [10],
      hora_da_enquete: 12,
      relatorio: null,
    });
  });

  it("cada dia tem a hora da enquete do dirigente, padrão 12h", async () => {
    abrir("dias");
    await screen.findByRole("heading", { name: "Sábado" });
    const usuario = userEvent.setup();
    await usuario.selectOptions(screen.getByLabelText("Enquete às (sábado)"), "20");
    await usuario.click(screen.getByRole("button", { name: "Salvar sábado" }));
    expect(
      pedidos.find((p) => p.metodo === "PUT" && p.caminho.endsWith("/6"))?.corpo,
    ).toEqual({
      ativo: true,
      dirigentes: [],
      hora_da_enquete: 20,
      relatorio: null,
    });
    // Os outros dias seguem no padrão.
    expect(screen.getByLabelText("Enquete às (terça)")).toHaveValue("12");
  });

  it("com dois fixos, escolhe qual vai ao relatório; com um só, a escolha não existe", async () => {
    abrir("dias");
    await screen.findByRole("heading", { name: "Terça" });
    const usuario = userEvent.setup();
    await usuario.click(screen.getAllByLabelText("Irmão Dirigente")[0] as HTMLElement);
    expect(screen.queryByLabelText(/Vai ao relatório/)).toBeNull();

    await usuario.click(screen.getAllByLabelText("Irmão Segundo")[0] as HTMLElement);
    const escolha = screen.getByLabelText("Vai ao relatório (terça)");
    expect(
      within(escolha)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Perguntar ao fechar a semana", "Irmão Dirigente", "Irmão Segundo"]);

    await usuario.selectOptions(escolha, "Irmão Segundo");
    await usuario.click(screen.getByRole("button", { name: "Salvar terça" }));
    expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toEqual({
      ativo: true,
      dirigentes: [10, 12],
      hora_da_enquete: 12,
      relatorio: 12,
    });
  });

  it("diz ao lado do botão que salvou", async () => {
    abrir("dias");
    await screen.findByRole("heading", { name: "Terça" });
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole("button", { name: "Salvar terça" }));
    expect(await screen.findByText("✓ Terça salvo.")).toBeInTheDocument();
  });

  it("não tem mais preferência de territórios: o que cada saída aceita mora nas saídas do dia", async () => {
    abrir("dias");
    await screen.findByRole("heading", { name: "Terça" });
    expect(screen.queryByText(/preferidos/i)).toBeNull();
  });
});

describe("as fotos", () => {
  it("mostra o mapa geral e o atalho para a foto de cada território que a tem", async () => {
    fotosExistentes = { geral: true, territorios: [1] };
    abrir("territorios");
    expect(await screen.findByText("Território 3")).toBeInTheDocument();
    // As fotos chegam depois dos territórios.
    expect(
      await screen.findByAltText(
        "Foto geral, com os números e as cores (abre em tela cheia)",
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("link", { name: "Ver a foto do território 3" }),
    ).toHaveAttribute("href", "/foto/1");
    expect(
      screen.queryByRole("link", { name: "Ver a foto do território 7" }),
    ).toBeNull();
  });

  it("envia a foto com o tipo do próprio arquivo", async () => {
    abrir("territorios");
    await screen.findByText("Território 3");
    const usuario = userEvent.setup({ applyAccept: false });
    const arquivo = new File([new Uint8Array(8)], "mapa.png", { type: "image/png" });
    await usuario.upload(screen.getByLabelText("Enviar foto"), arquivo);

    const envio = pedidos.find(
      (p) => p.metodo === "PUT" && p.caminho.startsWith("/api/mapa-dos-territorios"),
    );
    expect(envio?.tipo).toBe("image/png");
  });

  it("avisa na tela do arquivo que não é uma imagem aceita, sem chamar a API", async () => {
    abrir("territorios");
    await screen.findByText("Território 3");
    const usuario = userEvent.setup({ applyAccept: false });
    const arquivo = new File(["<svg/>"], "mapa.svg", { type: "image/svg+xml" });
    await usuario.upload(screen.getByLabelText("Enviar foto"), arquivo);

    expect(await screen.findByRole("alert")).toHaveTextContent("JPEG, PNG ou WebP");
    expect(pedidos.some((p) => p.metodo === "PUT")).toBe(false);
  });
});
