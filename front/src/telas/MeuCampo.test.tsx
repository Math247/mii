import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MeuCampo as Dados } from "../api/cliente";
import { MeuCampo } from "./MeuCampo";

function servidor(dados: Dados) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(dados), { status: 200 })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Meu campo", () => {
  it("separa esta semana da seguinte e mostra o território de cada saída", async () => {
    servidor({
      segunda: "2026-10-05",
      hoje: "2026-10-08",
      saidas: [
        {
          data: "2026-10-10",
          posicao: 1,
          varios_no_dia: false,
          casa: null,
          territorios: [
            {
              id: 5,
              numero: 21,
              cor: "#7a4fd1",
              tem_foto: true,
              atribuicao_id: 40,
              nota: "Até a rua das Flores",
            },
          ],
        },
        {
          data: "2026-10-18",
          posicao: 2,
          varios_no_dia: true,
          casa: "Casa Fictícia",
          territorios: [],
        },
      ],
    });
    render(
      <MemoryRouter>
        <MeuCampo />
      </MemoryRouter>,
    );

    const esta = within(await screen.findByRole("region", { name: "Esta semana" }));
    expect(esta.getByText("sábado, 10/10/2026")).toBeInTheDocument();
    expect(esta.getByText(/Território 21/)).toBeInTheDocument();
    // Até onde foi feito: o dirigente lê, e o lápis abre só a observação.
    expect(esta.getByText(/Até onde foi feito: Até a rua das Flores/)).toBeVisible();
    expect(esta.queryByRole("textbox")).toBeNull();
    expect(esta.getByRole("button", { name: "Editar a observação" })).toBeVisible();
    // E a saída é de sábado, que ainda não chegou: não há enquete.
    expect(esta.queryByRole("button", { name: "Enviar resposta" })).toBeNull();
    // A foto aparece na própria tela, e o link a abre em tamanho cheio.
    expect(esta.getByRole("img", { name: "Mapa do território 21" })).toHaveAttribute(
      "src",
      "/api/territorios/5/foto?v=0",
    );
    // O link abre a foto dentro do Mii: a outra aba, no aplicativo instalado, não
    // tem a sessão e respondia "não autenticado".
    expect(esta.getByRole("link", { name: "Ver a foto" })).toHaveAttribute(
      "href",
      "/foto/5",
    );

    const proxima = within(screen.getByRole("region", { name: "Próxima semana" }));
    expect(
      proxima.getByText("domingo, 18/10/2026 · saída 2 · Casa Fictícia"),
    ).toBeInTheDocument();
    expect(proxima.getByText("Território ainda não definido.")).toBeInTheDocument();
  });

  it("diz quando não há saída na semana", async () => {
    servidor({ segunda: "2026-10-05", hoje: "2026-10-08", saidas: [] });
    render(
      <MemoryRouter>
        <MeuCampo />
      </MemoryRouter>,
    );

    expect(await screen.findAllByText("Você não dirige nesta semana.")).toHaveLength(2);
  });
});

describe("a enquete do dia", () => {
  const territorio = {
    id: 5,
    numero: 21,
    cor: null,
    tem_foto: false,
    atribuicao_id: 40,
    quadras: 3,
    quadras_feitas: [0],
    quadras_em_parte: [],
  };
  const comTerritorio = (t: object, data = "2026-10-07"): Dados => ({
    segunda: "2026-10-05",
    hoje: "2026-10-08",
    saidas: [
      {
        data,
        posicao: 1,
        varios_no_dia: false,
        casa: null,
        territorios: [t as never],
      },
    ],
  });

  /** O servidor: devolve `antes` até alguém responder, e `depois` a partir daí. */
  function servidorDaEnquete(antes: Dados, depois: Dados, status = 204) {
    const posts: unknown[] = [];
    let respondido = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_caminho: string, opcoes: RequestInit = {}) => {
        if (opcoes.method === "POST") {
          posts.push(JSON.parse(String(opcoes.body)));
          respondido = status === 204 || status === 409;
          return status === 204
            ? new Response(null, { status })
            : new Response(JSON.stringify({ detail: "ja_respondido" }), { status });
        }
        return new Response(JSON.stringify(respondido ? depois : antes), {
          status: 200,
        });
      }),
    );
    return posts;
  }

  it("quem terminou responde e a tela passa a mostrar a resposta", async () => {
    const depois = comTerritorio({
      ...territorio,
      relato: {
        resposta: "terminou",
        quadras_feitas: [],
        quadras_em_parte: [],
        pessoa_nome: null,
      },
    });
    const posts = servidorDaEnquete(comTerritorio(territorio), depois);
    render(
      <MemoryRouter>
        <MeuCampo />
      </MemoryRouter>,
    );
    const usuario = userEvent.setup();

    const enviar = await screen.findByRole("button", { name: "Enviar resposta" });
    expect(enviar).toBeDisabled();
    await usuario.click(screen.getByLabelText("Terminei o território"));
    await usuario.click(enviar);

    expect(posts).toEqual([
      {
        atribuicao_id: 40,
        data: "2026-10-07",
        resposta: "terminou",
        quadras_feitas: [],
        quadras_em_parte: [],
      },
    ]);
    expect(
      await screen.findByText(/Resposta registrada: terminou o território\. Errou\?/),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Enviar resposta" })).toBeNull();
  });

  it("quem continua marca as quadras novas; as já feitas vêm travadas", async () => {
    const posts = servidorDaEnquete(
      comTerritorio(territorio),
      comTerritorio({
        ...territorio,
        quadras_feitas: [0, 1],
        relato: {
          resposta: "continua",
          quadras_feitas: [1],
          quadras_em_parte: [2],
          pessoa_nome: null,
        },
      }),
    );
    render(
      <MemoryRouter>
        <MeuCampo />
      </MemoryRouter>,
    );
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByLabelText("Vou continuar"));
    // A A já estava feita: sem controle, só o aviso.
    expect(screen.getByText("Já estava feita")).toBeVisible();
    expect(screen.queryByLabelText("Quadra A", { selector: "select" })).toBeNull();
    // A pendente pode ir a "em parte" ou "feita".
    expect(
      within(screen.getByLabelText("Quadra B"))
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Pendente", "Em parte", "Feita"]);
    await usuario.selectOptions(screen.getByLabelText("Quadra B"), "feita");
    await usuario.selectOptions(screen.getByLabelText("Quadra C"), "em_parte");
    await usuario.click(screen.getByRole("button", { name: "Enviar resposta" }));

    // Só o que mudou hoje: a A, que já estava feita, não é mandada de novo.
    expect(posts).toEqual([
      {
        atribuicao_id: 40,
        data: "2026-10-07",
        resposta: "continua",
        quadras_feitas: [1],
        quadras_em_parte: [2],
      },
    ]);
    expect(await screen.findByText(/vai continuar\. Errou/)).toBeVisible();
  });

  it("continuar com todas as quadras feitas vai como Terminei, e a tela avisa antes", async () => {
    const posts = servidorDaEnquete(
      comTerritorio(territorio),
      comTerritorio({
        ...territorio,
        relato: {
          resposta: "terminou",
          quadras_feitas: [],
          quadras_em_parte: [],
          pessoa_nome: null,
        },
      }),
    );
    render(
      <MemoryRouter>
        <MeuCampo />
      </MemoryRouter>,
    );
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByLabelText("Vou continuar"));
    await usuario.selectOptions(screen.getByLabelText("Quadra B"), "feita");
    // Ainda falta a C: nada de aviso.
    expect(screen.queryByText(/a resposta vai como/)).toBeNull();
    await usuario.selectOptions(screen.getByLabelText("Quadra C"), "feita");
    expect(
      screen.getByText(
        /Todas as quadras feitas: a resposta vai como “Terminei o território”/,
      ),
    ).toBeVisible();
    await usuario.click(screen.getByRole("button", { name: "Enviar resposta" }));

    expect(posts).toEqual([
      {
        atribuicao_id: 40,
        data: "2026-10-07",
        resposta: "terminou",
        quadras_feitas: [],
        quadras_em_parte: [],
      },
    ]);
  });

  it("a quadra que estava em parte só pode subir para feita", async () => {
    servidorDaEnquete(
      comTerritorio({ ...territorio, quadras_feitas: [], quadras_em_parte: [0] }),
      comTerritorio(territorio),
    );
    render(
      <MemoryRouter>
        <MeuCampo />
      </MemoryRouter>,
    );
    await userEvent.setup().click(await screen.findByLabelText("Vou continuar"));
    expect(
      within(screen.getByLabelText("Quadra A"))
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Em parte", "Feita"]);
  });

  it("não há enquete antes do dia, e quem já respondeu só vê a resposta", async () => {
    servidor(comTerritorio(territorio, "2026-10-10"));
    const { unmount } = render(
      <MemoryRouter>
        <MeuCampo />
      </MemoryRouter>,
    );
    await screen.findByText(/Território 21/);
    expect(screen.queryByLabelText("Vou continuar")).toBeNull();
    unmount();

    servidor(
      comTerritorio({
        ...territorio,
        relato: {
          resposta: "sem_campo",
          quadras_feitas: [],
          quadras_em_parte: [],
          pessoa_nome: "Irmão Fictício",
        },
      }),
    );
    render(
      <MemoryRouter>
        <MeuCampo />
      </MemoryRouter>,
    );
    expect(
      await screen.findByText(
        /Resposta registrada por Irmão Fictício: não houve campo\. Errou\? Avise o administrador\./,
      ),
    ).toBeVisible();
    expect(screen.queryByLabelText("Vou continuar")).toBeNull();
  });

  it("se outra pessoa respondeu antes, a tela só se atualiza", async () => {
    const depois = comTerritorio({
      ...territorio,
      relato: {
        resposta: "terminou",
        quadras_feitas: [],
        quadras_em_parte: [],
        pessoa_nome: "Outro Dirigente",
      },
    });
    servidorDaEnquete(comTerritorio(territorio), depois, 409);
    render(
      <MemoryRouter>
        <MeuCampo />
      </MemoryRouter>,
    );
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByLabelText("Não houve campo"));
    await usuario.click(screen.getByRole("button", { name: "Enviar resposta" }));
    expect(
      await screen.findByText(/Resposta registrada por Outro Dirigente/),
    ).toBeVisible();
  });
});
