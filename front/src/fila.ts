/**
 * A fila do rodízio no front: a ordem das opções e o par já feito.
 *
 * A fila é calculada no servidor (`GET /api/fila`); aqui ela só é usada
 * para ordenar e para escrever. Nada do que decide quem vem primeiro
 * mora no navegador.
 */

import type { ParFeito, PosicaoNaFila } from "./api/cliente";
import { ordenarPorNome } from "./ordenar";

/**
 * As pessoas na ordem da fila, ou em ordem alfabética enquanto a fila
 * não chegou (`null`).
 *
 * Quem não está na fila -- a desativada de uma semana antiga reaberta --
 * vai para o fim, em ordem alfabética. A ordem alfabética vem primeiro e
 * a da fila por cima: o `sort` é estável, então quem empata na fila (ou
 * está fora dela) fica na ordem alfabética que já tinha.
 */
export function ordenarPelaFila<T extends { id: number; nome: string }>(
  pessoas: T[],
  fila: Map<number, PosicaoNaFila> | null,
): T[] {
  const alfabetica = ordenarPorNome(pessoas);
  if (!fila) return alfabetica;
  const posicao = (p: T) => fila.get(p.id)?.posicao ?? Number.POSITIVE_INFINITY;
  // Comparação explícita, e não `posicao(a) - posicao(b)`: com duas fora
  // da fila, a subtração daria `Infinity - Infinity`, que é `NaN`.
  return alfabetica.sort((a, b) =>
    posicao(a) === posicao(b) ? 0 : posicao(a) < posicao(b) ? -1 : 1,
  );
}

/** A chave de um par direcionado: principal primeiro, ajudante depois. */
export function chaveDoPar(
  principal: number | string,
  ajudante: number | string,
): string {
  return `${principal}>${ajudante}`;
}

export function conjuntoDePares(pares: ParFeito[]): Set<string> {
  return new Set(pares.map((p) => chaveDoPar(p.principal_id, p.ajudante_id)));
}
