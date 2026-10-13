import { describe, expect, it } from "vitest";
import { dataValida, gradeDoMes } from "./calendario";

describe("a grade do mês", () => {
  it("começa na segunda: outubro de 2026 abre numa quinta, com três casas de setembro", () => {
    const casas = gradeDoMes("2026-10");
    expect(casas.slice(0, 4)).toEqual([
      "2026-09-28",
      "2026-09-29",
      "2026-09-30",
      "2026-10-01",
    ]);
    expect(casas.length % 7).toBe(0);
    expect(casas.filter((c) => c.startsWith("2026-10"))).toHaveLength(31);
  });

  it("um mês que começa na segunda não tem casa vazia antes", () => {
    // Junho de 2026 começa numa segunda.
    expect(gradeDoMes("2026-06")[0]).toBe("2026-06-01");
  });

  it("completa a última semana até o domingo", () => {
    // 31/10/2026 é sábado: o domingo 01/11 fecha a última linha.
    expect(gradeDoMes("2026-10").at(-1)).toBe("2026-11-01");
    expect(gradeDoMes("2026-10").at(-2)).toBe("2026-10-31");
  });
});

describe("a data do endereço", () => {
  it("aceita a que existe e recusa a que não existe", () => {
    expect(dataValida("2026-10-11")).toBe(true);
    expect(dataValida("2028-02-29")).toBe(true);
    expect(dataValida("2026-02-30")).toBe(false);
    expect(dataValida("2026-10-1")).toBe(false);
    expect(dataValida("ontem")).toBe(false);
  });
});
