import { cancelarAviso } from "./api/cliente";

/**
 * Tira este aparelho do aviso da véspera (ADR 0019), no Mii e no navegador.
 *
 * É chamado ao sair: num celular compartilhado, sem isto, quem entrasse depois
 * continuaria recebendo o aviso da conta anterior, com a data e o território.
 * `getRegistration`, e não `ready`: o `ready` espera para sempre onde não há
 * service worker. Nunca falha: sair não pode depender disto.
 */
export async function esquecerEsteAparelho(): Promise<void> {
  try {
    if (!("serviceWorker" in navigator)) return;
    const registro = await navigator.serviceWorker.getRegistration();
    const atual = await registro?.pushManager?.getSubscription();
    if (!atual) return;
    await cancelarAviso(atual.endpoint).catch(() => undefined);
    await atual.unsubscribe();
  } catch {
    // Sem permissão, sem worker, sem rede: segue para o logout.
  }
}
