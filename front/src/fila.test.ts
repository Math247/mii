import { describe, expect, it } from "vitest";
import type { PosicaoNaFila } from "./api/cliente";
import { dataDaFila } from "./datas";
import { chaveDoPar, conjuntoDePares, ordenarPelaFila } from "./fila";

const pessoa = (id: number, nome: string) => ({ id, nome });

function fila(...ids: number[]): Map<number, PosicaoNaFila> {
  return new Map(
    ids.map((id, i) => [
      id,
      { pessoa_id: id, posicao: i + 1, ultima: null, ausente_ate: null },
    ]),
  );
}

describe("a ordem das opções", () => {
  const todas = [
    pessoa(1, "Irmã Alfa"),
    pessoa(2, "Irmã Bravo"),
    pessoa(3, "Irmã Charlie"),
  ];

  it("segue a fila quando ela chegou", () => {
    expect(ordenarPelaFila(todas, fila(3, 1, 2)).map((p) => p.id)).toEqual([3, 1, 2]);
  });

  it("é alfabética enquanto a fila não chega", () => {
    const embaralhadas = [todas[2], todas[0], todas[1]] as typeof todas;
    expect(ordenarPelaFila(embaralhadas, null).map((p) => p.id)).toEqual([1, 2, 3]);
  });

  it("põe quem está fora da fila no fim, em ordem alfabética", () => {
    const desativadas = [pessoa(9, "Irmã Zulu"), pessoa(8, "Irmã Yankee")];
    const resultado = ordenarPelaFila([...desativadas, ...todas], fila(2, 1, 3));
    expect(resultado.map((p) => p.id)).toEqual([2, 1, 3, 8, 9]);
  });
});

describe("o par", () => {
  it("é direcionado", () => {
    const pares = conjuntoDePares([{ principal_id: 1, ajudante_id: 2 }]);
    expect(pares.has(chaveDoPar(1, 2))).toBe(true);
    expect(pares.has(chaveDoPar(2, 1))).toBe(false);
    // A tela guarda ids como texto; a chave é a mesma.
    expect(pares.has(chaveDoPar("1", "2"))).toBe(true);
  });
});

describe("a data na fila", () => {
  it("omite o ano corrente e mostra os outros", () => {
    expect(dataDaFila("2026-10-07", 2026)).toBe("07/10");
    expect(dataDaFila("2025-10-07", 2026)).toBe("07/10/2025");
  });
});
