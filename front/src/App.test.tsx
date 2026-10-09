import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { StrictMode } from "react";
import { MemoryRouter, type NavigateFunction, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

/**
 * Testes da navegação.
 *
 * O App roda dentro de um `MemoryRouter`, que guarda o histórico em
 * memória em vez de usar a barra de endereço. É o que permite abrir o
 * sistema direto em `/irmas` sem mexer no navegador de verdade -- e é o
 * motivo de o `BrowserRouter` morar no `main.tsx`, e não dentro do App.
 *
 * O `fetch` é trocado por um falso que responde como a API responderia:
 * `/api/eu` diz quem está logado, `/api/logout` encerra.
 *
 * E tudo roda dentro do `StrictMode`, como no `main.tsx`. Não é detalhe:
 * o StrictMode roda cada efeito duas vezes na montagem, e é exatamente
 * isso que a lógica de "não mexer no foco na primeira carga" precisa
 * aguentar. Sem ele aqui, um defeito nessa lógica passaria nos testes e
 * apareceria no navegador.
 *
 * O jsdom tem um limite que vale registrar: ele não reproduz o
 * `popstate` que o navegador dispara ao seguir um link com `#`. O teste
 * do fragmento abaixo simula a mesma mudança de endereço pelo roteador;
 * a prova final do atalho é abri-lo num navegador de verdade.
 */

let logado: boolean;
let papel: string;
let dirigente: boolean;
let rolarParaOTopo: ReturnType<typeof vi.fn>;
let usuario: UserEvent;

// Guarda o `navigate` do roteador para os testes poderem voltar no
// histórico ou mudar só o fragmento, coisas que um clique não faz.
let navegar: NavigateFunction;
function CapturaNavegacao() {
  navegar = useNavigate();
  return null;
}

beforeEach(() => {
  logado = true;
  papel = "administrador";
  dirigente = false;
  usuario = userEvent.setup();

  // O jsdom não implementa rolagem. Um espião no lugar dela cala o aviso
  // e ainda deixa conferir que a troca de tela volta ao topo.
  rolarParaOTopo = vi.fn();
  vi.stubGlobal("scrollTo", rolarParaOTopo);

  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string) => {
      if (caminho === "/api/eu") {
        return logado
          ? new Response(JSON.stringify({ nome: "Pessoa de Teste", papel, dirigente }))
          : new Response("{}", { status: 401 });
      }
      // A tela de Irmãs busca a lista ao abrir. Uma lista vazia basta
      // aqui: estes testes são da navegação, não do cadastro.
      if (caminho === "/api/pessoas") {
        return new Response("[]");
      }
      // As telas do campo, só o bastante para abrir.
      if (caminho === "/api/territorios") {
        return new Response("[]");
      }
      if (caminho === "/api/fotos-dos-territorios") {
        return new Response(JSON.stringify({ territorios: [], mapa: false }));
      }
      if (caminho === "/api/meu-campo") {
        return new Response(JSON.stringify({ segunda: "2026-10-05", saidas: [] }));
      }
      if (caminho === "/api/logout") {
        logado = false;
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 404 });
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
        <CapturaNavegacao />
      </MemoryRouter>
    </StrictMode>,
  );
  // O App começa perguntando ao servidor quem está logado; só depois
  // disso a moldura aparece. Devolve as buscas restritas ao menu, porque
  // o Início também tem um link "Registrar semana", no cartão.
  return within(await screen.findByRole("navigation", { name: "Seções" }));
}

describe("o menu", () => {
  it("mostra as três seções pelo nome", async () => {
    const menu = await abrirEm("/");

    expect(menu.getByRole("link", { name: "Início" })).toBeInTheDocument();
    expect(menu.getByRole("link", { name: "Irmãs" })).toBeInTheDocument();
    expect(menu.getByRole("link", { name: "Registrar semana" })).toBeInTheDocument();
  });

  it("marca a seção atual para o leitor de tela, e só ela", async () => {
    // O `aria-current` é o sinal que sobrevive à ausência de tela. Os
    // outros três (cor, peso, ícone cheio) se penduram nele no CSS.
    const menu = await abrirEm("/semana");

    expect(menu.getByRole("link", { name: "Registrar semana" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(menu.getByRole("link", { name: "Início" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(menu.getByRole("link", { name: "Irmãs" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("mantém Irmãs aceso nas subtelas de Irmãs", async () => {
    // A página de uma irmã vai morar em /irmas/<id>. Ela pertence à
    // seção Irmãs, e o menu precisa dizer isso.
    const menu = await abrirEm("/irmas/12");

    expect(menu.getByRole("link", { name: "Irmãs" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(menu.getByRole("link", { name: "Início" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});

describe("a troca de tela", () => {
  it("mostra a tela nova, muda o título da aba e leva o foco ao título", async () => {
    const menu = await abrirEm("/");

    await usuario.click(menu.getByRole("link", { name: "Irmãs" }));

    const titulo = screen.getByRole("heading", { level: 1, name: "Irmãs" });
    expect(titulo).toHaveFocus();
    expect(document.title).toBe("Irmãs · Mii");
    expect(rolarParaOTopo).toHaveBeenCalledWith(0, 0);
  });

  it("não mexe no foco na primeira carga", async () => {
    // Na primeira carga o navegador já anuncia a página. Roubar o foco
    // para o título aqui só atrapalharia.
    await abrirEm("/irmas");

    expect(screen.getByRole("heading", { level: 1, name: "Irmãs" })).not.toHaveFocus();
    expect(rolarParaOTopo).not.toHaveBeenCalled();
    // O título é trocado num efeito, depois de a moldura aparecer.
    await waitFor(() => expect(document.title).toBe("Irmãs · Mii"));
  });

  it("não trata mudança só de fragmento como troca de tela", async () => {
    // É o que acontece quando o atalho "Pular para o conteúdo" é seguido:
    // o endereço ganha `#conteudo`, mas a tela é a mesma. Se isso contasse
    // como troca, o foco seria arrancado do <main> e devolvido ao <h1>.
    await abrirEm("/irmas");

    await act(() => navegar("#conteudo"));

    expect(screen.getByRole("heading", { level: 1, name: "Irmãs" })).not.toHaveFocus();
    expect(rolarParaOTopo).not.toHaveBeenCalled();
  });

  it("no voltar do navegador, leva o foco mas não rola ao topo", async () => {
    // No voltar, quem sabe onde a pessoa estava é o navegador, que
    // restaura a rolagem sozinho. Rolar ao topo desfaria isso -- e voltar
    // da página de uma irmã para uma lista longa cairia no começo dela.
    const menu = await abrirEm("/");
    await usuario.click(menu.getByRole("link", { name: "Irmãs" }));
    rolarParaOTopo.mockClear();

    await act(() => navegar(-1));

    expect(
      screen.getByRole("heading", { level: 1, name: "Olá, Pessoa de Teste." }),
    ).toHaveFocus();
    expect(rolarParaOTopo).not.toHaveBeenCalled();
  });

  it("identifica o Início na aba, mesmo com o título cumprimentando", async () => {
    await abrirEm("/");

    expect(
      screen.getByRole("heading", { level: 1, name: "Olá, Pessoa de Teste." }),
    ).toBeInTheDocument();
    // O título é trocado num efeito, depois de a moldura aparecer.
    await waitFor(() => expect(document.title).toBe("Início · Mii"));
  });
});

describe("o atalho para o conteúdo", () => {
  it("é o primeiro elemento focável e aponta para o conteúdo", async () => {
    // O atalho é um link comum: quem move o foco é o próprio navegador,
    // ao seguir o `#conteudo`. O que dá para garantir aqui é a estrutura
    // de que ele depende -- que ele venha antes do menu, e que o alvo
    // exista e aceite foco.
    await abrirEm("/");

    await usuario.tab();

    const atalho = screen.getByRole("link", { name: "Pular para o conteúdo" });
    expect(atalho).toHaveFocus();
    expect(atalho).toHaveAttribute("href", "#conteudo");
    expect(screen.getByRole("main")).toHaveAttribute("id", "conteudo");
    expect(screen.getByRole("main")).toHaveAttribute("tabindex", "-1");
  });
});

describe("endereço que não existe", () => {
  it("diz que a página não existe e oferece o caminho de volta", async () => {
    await abrirEm("/nao-existe");

    expect(
      screen.getByRole("heading", { level: 1, name: "Página não encontrada" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir para o Início" })).toBeInTheDocument();
  });
});

describe("sair", () => {
  it("encerra a sessão e volta para o login", async () => {
    await abrirEm("/irmas");

    await usuario.click(screen.getByRole("button", { name: "Sair" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Entrar" })).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("navigation", { name: "Seções" }),
    ).not.toBeInTheDocument();
    // A aba não pode continuar dizendo "Irmãs · Mii" na tela de login. O
    // título é trocado num efeito, depois do desenho: é preciso esperá-lo.
    await waitFor(() => expect(document.title).toBe("Entrar · Mii"));
  });
});

describe("o papel de território", () => {
  it("vê e altera só o campo: a reunião e os usuários não existem para ele", async () => {
    papel = "territorio";

    // O campo: o formulário de cadastro aparece.
    const menu = await abrirEm("/campo/territorios");
    expect(
      await screen.findByRole("button", { name: "Cadastrar território" }),
    ).toBeInTheDocument();
    for (const nome of ["Usuários", "Irmãs", "Irmãos", "Registrar semana", "Eventos"]) {
      expect(menu.queryByRole("link", { name: nome })).not.toBeInTheDocument();
    }
  });

  it("um endereço da reunião leva ao campo", async () => {
    papel = "territorio";
    await abrirEm("/semana");

    // O Campo é o que abre: a reunião não tem tela para ele.
    expect(
      await screen.findByRole("heading", { level: 1, name: "Território" }),
    ).toBeInTheDocument();
  });

  it("o administrador altera os dois lados", async () => {
    // O controle: o mesmo caminho do teste acima, com o outro papel, tem de
    // mostrar o que lá some. Sem ele, um seletor errado faria o teste de cima
    // passar sem provar nada.
    const menu = await abrirEm("/campo/territorios");
    expect(
      await screen.findByRole("button", { name: "Cadastrar território" }),
    ).toBeInTheDocument();
    expect(menu.getByRole("link", { name: "Usuários" })).toBeInTheDocument();

    await usuario.click(menu.getByRole("link", { name: "Irmãs" }));
    await screen.findByRole("heading", { name: "Irmãs" });
    expect(screen.getByRole("link", { name: /Cadastrar/ })).toBeInTheDocument();
  });
});

describe("o dirigente (ADR 0018)", () => {
  it("com o papel de dirigente, só tem Meu campo, em qualquer endereço", async () => {
    papel = "dirigente";
    dirigente = true;
    const menu = await abrirEm("/irmas");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Meu campo" }),
    ).toBeInTheDocument();
    expect(menu.getAllByRole("link").map((l) => l.textContent)).toEqual(["Meu campo"]);
  });

  it("o administrador que dirige vê tudo e ganha Meu campo", async () => {
    dirigente = true;
    const menu = await abrirEm("/");

    expect(menu.getByRole("link", { name: "Meu campo" })).toBeInTheDocument();
    expect(menu.getByRole("link", { name: "Irmãs" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Meu campo", level: 2 }),
    ).toBeInTheDocument();
  });

  it("quem não dirige não vê Meu campo", async () => {
    const menu = await abrirEm("/");

    expect(menu.queryByRole("link", { name: "Meu campo" })).toBeNull();
  });
});

describe("o Início", () => {
  it("leva a toda tela que não cabe na barra de baixo do celular", async () => {
    await abrirEm("/");
    const inicio = within(screen.getByRole("main"));
    // Os itens do menu marcados "só na lateral": no celular, o Início é o
    // único caminho até eles.
    for (const nome of [
      "Cadastro de partes",
      "Cadastro do campo",
      "Eventos",
      "Usuários",
    ]) {
      expect(
        inicio.getByRole("link", { name: new RegExp(`^${nome}`) }),
      ).toBeInTheDocument();
    }
  });
});
