import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { AvisoNaVespera } from "./AvisoNaVespera";

/**
 * O jsdom não tem service worker, push nem notificação: o teste monta um
 * navegador falso com o mínimo que o componente usa, e anota o que foi pedido
 * ao servidor.
 */

const CHAVE =
  "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
const INSCRICAO = {
  endpoint: "https://fcm.googleapis.com/fcm/send/aparelho",
  keys: { p256dh: "chave-do-navegador", auth: "segredo" },
};

let pedidos: { metodo: string; caminho: string; corpo?: unknown }[];
let chaveDoServidor: string | null;
let permissao: NotificationPermission;
type Inscrito = {
  endpoint: string;
  toJSON: () => unknown;
  unsubscribe: () => Promise<boolean>;
};
let atual: Inscrito | null;
let inscrever: Mock<(opcoes?: PushSubscriptionOptionsInit) => Promise<Inscrito>>;
let desinscrever: Mock<() => Promise<boolean>>;

beforeEach(() => {
  pedidos = [];
  chaveDoServidor = CHAVE;
  permissao = "default";
  atual = null;
  desinscrever = vi.fn(async () => true);
  inscrever = vi.fn(async () => {
    const novo = { ...INSCRICAO, toJSON: () => INSCRICAO, unsubscribe: desinscrever };
    atual = novo;
    return novo;
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      const metodo = opcoes.method ?? "GET";
      const corpo =
        typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
      pedidos.push({ metodo, caminho, corpo });
      if (caminho === "/api/avisos/chave")
        return new Response(JSON.stringify({ chave_publica: chaveDoServidor }));
      return new Response(null, { status: 204 });
    }),
  );
  const registro = {
    pushManager: { getSubscription: async () => atual, subscribe: inscrever },
  };
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { ready: Promise.resolve(registro) },
  });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", {
    get permission() {
      return permissao;
    },
    requestPermission: vi.fn(async () => {
      permissao = "granted";
      return permissao;
    }),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("o aviso na véspera", () => {
  it("pede a permissão no toque, inscreve o aparelho e manda ao Mii", async () => {
    render(<AvisoNaVespera />);
    const usuario = userEvent.setup();
    await usuario.click(
      await screen.findByRole("button", { name: "Receber aviso na véspera" }),
    );

    expect(Notification.requestPermission).toHaveBeenCalledOnce();
    const opcoes = inscrever.mock.calls[0]?.[0];
    expect(opcoes?.userVisibleOnly).toBe(true);
    // A chave vai em bytes: 65, a chave pública sem compressão.
    const bytes = opcoes?.applicationServerKey as Uint8Array;
    expect(bytes).toHaveLength(65);
    expect(bytes[0]).toBe(4);
    expect(pedidos.find((p) => p.metodo === "POST")).toEqual({
      metodo: "POST",
      caminho: "/api/avisos/inscricao",
      corpo: INSCRICAO,
    });
    expect(
      await screen.findByRole("button", { name: "Parar de avisar" }),
    ).toBeVisible();
  });

  it("não pede a permissão ao abrir a tela", async () => {
    render(<AvisoNaVespera />);
    await screen.findByRole("button", { name: "Receber aviso na véspera" });
    expect(Notification.requestPermission).not.toHaveBeenCalled();
  });

  it("para de avisar: cancela no Mii e no navegador", async () => {
    await inscrever();
    render(<AvisoNaVespera />);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Parar de avisar" }));

    expect(pedidos.find((p) => p.metodo === "DELETE")?.corpo).toEqual({
      endpoint: INSCRICAO.endpoint,
    });
    expect(desinscrever).toHaveBeenCalledOnce();
    expect(
      await screen.findByRole("button", { name: "Receber aviso na véspera" }),
    ).toBeVisible();
  });

  it("o aparelho já inscrito manda a inscrição de novo ao abrir", async () => {
    await inscrever();
    render(<AvisoNaVespera />);
    await screen.findByRole("button", { name: "Parar de avisar" });
    expect(pedidos.filter((p) => p.metodo === "POST")).toHaveLength(1);
  });

  it("diz quando a permissão foi negada", async () => {
    permissao = "denied";
    render(<AvisoNaVespera />);
    expect(await screen.findByText(/estão bloqueadas neste aparelho/)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("diz quando o aviso está desligado no servidor", async () => {
    chaveDoServidor = null;
    render(<AvisoNaVespera />);
    expect(
      await screen.findByText("O aviso ainda não foi ligado no Mii."),
    ).toBeVisible();
  });

  it("no iPhone sem o Mii na Tela de Início, ensina o caminho", async () => {
    Reflect.deleteProperty(navigator, "serviceWorker");
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
    );
    render(<AvisoNaVespera />);
    expect(await screen.findByText(/Adicionar à Tela de Início/)).toBeVisible();
  });
});
