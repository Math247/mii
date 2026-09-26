import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { entrar, FalhaNaApi, quemSouEu, sair } from "./cliente";

/**
 * Testes do cliente da API.
 *
 * Aqui o `fetch` é substituído por um espião, então nada de rede
 * acontece. O que se verifica é o que **seria enviado** — e é aí que
 * mora a proteção: um token de CSRF que não sai no cabeçalho é uma
 * defesa que existe só no servidor, e toda requisição que muda estado
 * passaria a ser recusada.
 */

function respostaDe(status: number, corpo?: unknown, cabecalhos?: HeadersInit) {
  return new Response(corpo === undefined ? null : JSON.stringify(corpo), {
    status,
    headers: cabecalhos,
  });
}

let fetchEspiao: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchEspiao = vi.fn();
  vi.stubGlobal("fetch", fetchEspiao);
  // O `Secure` e o `Path=/` são obrigatórios aqui, e não é detalhe de
  // teste: o prefixo `__Host-` impõe as mesmas exigências a quem define
  // o cookie via JavaScript. Sem eles o navegador recusa em silêncio, e
  // `document.cookie` continua vazio -- que foi exatamente como este
  // teste falhou da primeira vez.
  // A regra noDocumentCookie prefere a CookieStore API, que o jsdom não
  // implementa -- e aqui o objetivo é justamente simular o que o
  // navegador faria ao receber o Set-Cookie do servidor.
  // biome-ignore lint/suspicious/noDocumentCookie: o jsdom não tem CookieStore
  document.cookie = "__Host-csrf=token-de-teste; Secure; Path=/";
});

afterEach(() => {
  vi.unstubAllGlobals();
  // biome-ignore lint/suspicious/noDocumentCookie: mesma razão
  document.cookie = "__Host-csrf=; Max-Age=0; Secure; Path=/";
});

describe("o token de CSRF", () => {
  it("vai no cabeçalho quando a requisição muda estado", async () => {
    fetchEspiao.mockResolvedValue(respostaDe(204));

    await entrar("pessoa@exemplo.com", "uma senha comprida");

    const [, opcoes] = fetchEspiao.mock.calls[0] as [string, RequestInit];
    const cabecalhos = new Headers(opcoes.headers);

    expect(cabecalhos.get("X-CSRF-Token")).toBe("token-de-teste");
  });

  it("não vai num GET", async () => {
    // Um `GET` não deveria mudar nada, e exigir o token nele quebraria a
    // navegação normal sem trazer proteção. A regra "GET não altera" é o
    // que sustenta isso — e é por isso que ela é levada a sério.
    fetchEspiao.mockResolvedValue(respostaDe(200, { nome: "Ana", papel: "consulta" }));

    await quemSouEu();

    const [, opcoes] = fetchEspiao.mock.calls[0] as [string, RequestInit];
    expect(new Headers(opcoes.headers).get("X-CSRF-Token")).toBeNull();
  });
});

describe("os cookies", () => {
  it("são sempre de mesma origem", async () => {
    // Trocar isto por "include" seria o primeiro passo para quebrar a
    // premissa de origem única do ADR 0002 — e o cookie passaria a ser
    // enviado para outras origens.
    fetchEspiao.mockResolvedValue(respostaDe(204));

    await entrar("pessoa@exemplo.com", "uma senha comprida");

    const [, opcoes] = fetchEspiao.mock.calls[0] as [string, RequestInit];
    expect(opcoes.credentials).toBe("same-origin");
  });
});

describe("o logout", () => {
  it("manda um corpo, mesmo que vazio", async () => {
    // O middleware de tamanho da API exige `Content-Length`. Uma
    // requisição sem corpo nenhum levaria 411 — e o logout falharia por
    // um motivo que nada na tela explicaria.
    fetchEspiao.mockResolvedValue(respostaDe(204));

    await sair();

    const [, opcoes] = fetchEspiao.mock.calls[0] as [string, RequestInit];
    expect(opcoes.body).toBeTruthy();
  });
});

describe("os fracassos", () => {
  it("traduz 401 em credencial inválida", async () => {
    fetchEspiao.mockResolvedValue(respostaDe(401, { detail: "credenciais_invalidas" }));

    await expect(entrar("a@exemplo.com", "senha comprida")).rejects.toMatchObject({
      motivo: "credenciais_invalidas",
    });
  });

  it("traduz 429 e guarda quanto esperar", async () => {
    fetchEspiao.mockResolvedValue(
      respostaDe(429, { detail: "tentativas_demais" }, { "Retry-After": "300" }),
    );

    await expect(entrar("a@exemplo.com", "senha comprida")).rejects.toMatchObject({
      motivo: "tentativas_demais",
      segundosParaTentar: 300,
    });
  });

  it("distingue servidor fora do ar de resposta de erro", async () => {
    // `fetch` só rejeita quando a requisição nem chegou. Um 500 é uma
    // promessa **resolvida** com `ok: false` — confundir os dois faz a
    // tela dizer "sem conexão" quando a conexão está perfeita.
    fetchEspiao.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(entrar("a@exemplo.com", "senha comprida")).rejects.toMatchObject({
      motivo: "rede",
    });
  });
});

describe("quemSouEu", () => {
  it("devolve null quando não há ninguém logado, sem levantar erro", async () => {
    // Abrir o sistema deslogado é o caso mais comum que existe. Tratar
    // isso como exceção faria toda abertura de página passar por um
    // caminho de erro.
    fetchEspiao.mockResolvedValue(respostaDe(401, { detail: "nao_autenticado" }));

    await expect(quemSouEu()).resolves.toBeNull();
  });

  it("levanta quando o fracasso é de verdade", async () => {
    fetchEspiao.mockResolvedValue(respostaDe(503, { detail: "tente_novamente" }));

    await expect(quemSouEu()).rejects.toBeInstanceOf(FalhaNaApi);
  });
});
