import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TelaDeLogin } from "./TelaDeLogin";

/**
 * Testes da tela de login.
 *
 * Repare em como os elementos são procurados: por **papel e nome
 * acessível** (`getByLabelText`, `getByRole`), e não por classe CSS ou
 * por id. Não é preciosismo — é o que faz o teste falhar quando a tela
 * deixa de ser usável por quem navega por teclado ou leitor de tela.
 *
 * Um teste que procura `.campo-email` continua passando depois de alguém
 * remover o `<label>`. Um que procura pelo rótulo "E-mail" quebra na
 * hora, que é o comportamento desejado.
 */

let fetchEspiao: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchEspiao = vi.fn();
  vi.stubGlobal("fetch", fetchEspiao);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function falhaDeCredencial() {
  return new Response(JSON.stringify({ detail: "credenciais_invalidas" }), {
    status: 401,
  });
}

describe("a tela", () => {
  it("tem campos alcançáveis pelo rótulo", () => {
    render(<TelaDeLogin aoEntrar={() => {}} />);

    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
    expect(screen.getByLabelText("Senha")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
  });

  it("declara o autocomplete que o gerenciador de senhas reconhece", () => {
    // Não é conveniência: é o que torna viável usar uma senha longa e
    // aleatória, que é o que o backend recomenda. Uma senha que a pessoa
    // precisa digitar à mão toda vez acaba sendo uma senha curta.
    render(<TelaDeLogin aoEntrar={() => {}} />);

    expect(screen.getByLabelText("E-mail")).toHaveAttribute("autocomplete", "username");
    expect(screen.getByLabelText("Senha")).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
  });

  it("não rouba o foco ao abrir", () => {
    // `autofocus` parece útil e atrapalha no celular: o teclado sobe por
    // cima da tela antes de a pessoa ter visto onde está.
    render(<TelaDeLogin aoEntrar={() => {}} />);

    expect(screen.getByLabelText("E-mail")).not.toHaveFocus();
  });
});

describe("o botão de mostrar a senha", () => {
  it("não envia o formulário", async () => {
    // Dentro de um <form>, o padrão de um <button> é `submit`. Sem
    // `type="button"`, clicar em "Mostrar" enviaria o formulário — um
    // bug clássico, e silencioso, porque a tela parece só piscar.
    const usuario = userEvent.setup();
    render(<TelaDeLogin aoEntrar={() => {}} />);

    await usuario.click(screen.getByRole("button", { name: "Mostrar" }));

    expect(fetchEspiao).not.toHaveBeenCalled();
  });

  it("alterna o tipo do campo e anuncia o estado", async () => {
    const usuario = userEvent.setup();
    render(<TelaDeLogin aoEntrar={() => {}} />);

    const campo = screen.getByLabelText("Senha");
    expect(campo).toHaveAttribute("type", "password");

    await usuario.click(screen.getByRole("button", { name: "Mostrar" }));

    expect(campo).toHaveAttribute("type", "text");
    // `aria-pressed` é o que faz um leitor de tela dizer "pressionado".
    // Sem ele, quem não vê a tela não sabe se a senha está à mostra.
    expect(screen.getByRole("button", { name: "Ocultar" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

describe("o erro de credencial", () => {
  it("mostra sempre a mesma mensagem, sem dizer qual campo errou", async () => {
    const usuario = userEvent.setup();
    fetchEspiao.mockResolvedValue(falhaDeCredencial());

    render(<TelaDeLogin aoEntrar={() => {}} />);

    await usuario.type(screen.getByLabelText("E-mail"), "pessoa@exemplo.com");
    await usuario.type(screen.getByLabelText("Senha"), "uma senha comprida");
    await usuario.click(screen.getByRole("button", { name: "Entrar" }));

    const aviso = await screen.findByRole("alert");

    expect(aviso).toHaveTextContent("E-mail ou senha incorretos.");
    // Nada de "senha incorreta", "conta desativada" ou "e-mail não
    // cadastrado": qualquer uma dessas confirmaria que aquele e-mail
    // existe no sistema.
    expect(aviso).not.toHaveTextContent(/senha incorreta|não cadastrad|desativad/i);
  });

  it("não marca nenhum campo como inválido", async () => {
    // Esta é a parte contraintuitiva, e é segurança disfarçada de
    // detalhe visual. A mensagem genérica existe para não revelar se o
    // e-mail tem conta; marcar **só** o campo da senha entregaria
    // exatamente o que ela escondeu — e o `aria-invalid` diria o mesmo a
    // quem usa leitor de tela.
    const usuario = userEvent.setup();
    fetchEspiao.mockResolvedValue(falhaDeCredencial());

    render(<TelaDeLogin aoEntrar={() => {}} />);

    await usuario.type(screen.getByLabelText("E-mail"), "pessoa@exemplo.com");
    await usuario.type(screen.getByLabelText("Senha"), "uma senha comprida");
    await usuario.click(screen.getByRole("button", { name: "Entrar" }));

    await screen.findByRole("alert");

    expect(screen.getByLabelText("E-mail")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Senha")).not.toHaveAttribute("aria-invalid");
  });

  it("anuncia o erro para leitor de tela assim que ele aparece", async () => {
    // `role="alert"` faz o leitor anunciar sem esperar a pessoa navegar
    // até lá. Sem isso, quem não vê a tela só descobriria o erro
    // tateando de volta pelo formulário.
    const usuario = userEvent.setup();
    fetchEspiao.mockResolvedValue(falhaDeCredencial());

    render(<TelaDeLogin aoEntrar={() => {}} />);

    await usuario.type(screen.getByLabelText("E-mail"), "pessoa@exemplo.com");
    await usuario.type(screen.getByLabelText("Senha"), "uma senha comprida");
    await usuario.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toBeVisible();
  });
});

describe("o limite de tentativas", () => {
  it("pode ser específico, porque não revela se a conta existe", async () => {
    // O limite é por endereço de rede e vale igual para e-mail que
    // existe e para e-mail que não existe. Dizer "tentativas demais" não
    // conta nada sobre haver conta com aquele endereço — por isso aqui a
    // mensagem pode ajudar de verdade.
    const usuario = userEvent.setup();
    fetchEspiao.mockResolvedValue(
      new Response(JSON.stringify({ detail: "tentativas_demais" }), {
        status: 429,
        headers: { "Retry-After": "600" },
      }),
    );

    render(<TelaDeLogin aoEntrar={() => {}} />);

    await usuario.type(screen.getByLabelText("E-mail"), "pessoa@exemplo.com");
    await usuario.type(screen.getByLabelText("Senha"), "uma senha comprida");
    await usuario.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("10 min");
  });
});

describe("o sucesso", () => {
  it("avisa quem o chamou, sem guardar sessão nenhuma", async () => {
    const usuario = userEvent.setup();
    const aoEntrar = vi.fn();
    fetchEspiao.mockResolvedValue(new Response(null, { status: 204 }));

    render(<TelaDeLogin aoEntrar={aoEntrar} />);

    await usuario.type(screen.getByLabelText("E-mail"), "pessoa@exemplo.com");
    await usuario.type(screen.getByLabelText("Senha"), "uma senha comprida");
    await usuario.click(screen.getByRole("button", { name: "Entrar" }));

    expect(aoEntrar).toHaveBeenCalledOnce();
  });
});
