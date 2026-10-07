import { afterEach, describe, expect, it, vi } from "vitest";
import { esquecerEsteAparelho } from "./avisos";

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("esquecer este aparelho, ao sair", () => {
  it("cancela a inscrição no Mii e no navegador", async () => {
    const desinscrever = vi.fn(async () => true);
    const espiao = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", espiao);
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        getRegistration: async () => ({
          pushManager: {
            getSubscription: async () => ({
              endpoint: "https://fcm.googleapis.com/fcm/send/aparelho",
              unsubscribe: desinscrever,
            }),
          },
        }),
      },
    });
    await esquecerEsteAparelho();
    const [caminho, opcoes] = espiao.mock.calls[0] as unknown as [string, RequestInit];
    expect(caminho).toBe("/api/avisos/inscricao");
    expect(opcoes.method).toBe("DELETE");
    expect(desinscrever).toHaveBeenCalledOnce();
  });

  it("sem service worker, não faz nada e não falha", async () => {
    await expect(esquecerEsteAparelho()).resolves.toBeUndefined();
  });
});
