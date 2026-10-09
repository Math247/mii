import { describe, expect, it } from "vitest";
import { estadosDasQuadras, listasDeEstados, resumoDasQuadras } from "./quadras";

describe("o resumo das quadras", () => {
  it("diz as pendentes, no plural e no singular", () => {
    expect(resumoDasQuadras(3, [0], [])).toBe("Pendentes: B e C");
    expect(resumoDasQuadras(3, [0, 1], [])).toBe("Pendente: C");
    expect(resumoDasQuadras(4, [0], [])).toBe("Pendentes: B, C e D");
  });

  it("separa o que foi feito em parte", () => {
    expect(resumoDasQuadras(3, [], [0])).toBe("Em parte: A · Pendentes: B e C");
    expect(resumoDasQuadras(3, [1], [0, 2])).toBe("Em parte: A e C");
  });

  it("diz quando tudo foi feito e quando nada foi", () => {
    expect(resumoDasQuadras(2, [0, 1], [])).toBe("Todas as quadras feitas");
    expect(resumoDasQuadras(3, [], [])).toBe("Nenhuma quadra feita");
  });

  it("não diz nada do que não tem o que dizer", () => {
    // Não se sabe as quadras (dado antigo), ou tem uma só e nada foi feito.
    expect(resumoDasQuadras(undefined, [0], [])).toBeNull();
    expect(resumoDasQuadras(1, [], [])).toBeNull();
    expect(resumoDasQuadras(1, [], [0])).toBe("Em parte: A");
    expect(resumoDasQuadras(1, [0], [])).toBe("Todas as quadras feitas");
  });
});

describe("os estados das quadras", () => {
  it("vão e voltam das duas listas", () => {
    const estados = estadosDasQuadras(4, [0], [2]);
    expect(estados).toEqual(["feita", "pendente", "em_parte", "pendente"]);
    expect(listasDeEstados(estados)).toEqual({ feitas: [0], emParte: [2] });
  });
});
