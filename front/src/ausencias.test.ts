import { describe, expect, it } from "vitest";
import type { Ausencia } from "./api/cliente";
import {
  ausenteAte,
  emAndamento,
  hojeLocal,
  periodo,
  separarAusencias,
  sobreposta,
  textoDeAusente,
} from "./ausencias";

const a = (id: number, inicio: string, fim: string): Ausencia => ({ id, inicio, fim });

describe("hoje", () => {
  it("é o dia do aparelho, e não o de UTC", () => {
    // 21h de 07/10 em São Paulo já é 08/10 em UTC. Os testes rodam com o
    // fuso de São Paulo (script `teste` do package.json).
    const noite = new Date(2026, 9, 7, 21, 30);
    expect(hojeLocal(noite)).toBe("2026-10-07");
    expect(noite.toISOString().slice(0, 10)).toBe("2026-10-08");
  });
});

describe("ausente até", () => {
  it("os dois extremos contam; o dia antes e o depois, não", () => {
    const lista = [a(1, "2026-10-05", "2026-10-12")];
    expect(ausenteAte(lista, "2026-10-04")).toBeNull();
    expect(ausenteAte(lista, "2026-10-05")).toBe("2026-10-12");
    expect(ausenteAte(lista, "2026-10-12")).toBe("2026-10-12");
    expect(ausenteAte(lista, "2026-10-13")).toBeNull();
  });

  it("coladas ou sobrepostas são um período só; um dia livre separa", () => {
    const coladas = [
      a(1, "2026-10-05", "2026-10-12"),
      a(2, "2026-10-13", "2026-10-20"),
    ];
    const sobrepostas = [
      a(1, "2026-10-05", "2026-10-12"),
      a(2, "2026-10-10", "2026-10-20"),
    ];
    const separadas = [
      a(1, "2026-10-05", "2026-10-12"),
      a(2, "2026-10-14", "2026-10-20"),
    ];
    expect(ausenteAte(coladas, "2026-10-06")).toBe("2026-10-20");
    expect(ausenteAte(sobrepostas, "2026-10-06")).toBe("2026-10-20");
    expect(ausenteAte(separadas, "2026-10-06")).toBe("2026-10-12");
  });

  it("colar atravessa a virada do mês", () => {
    const lista = [a(1, "2026-10-25", "2026-10-31"), a(2, "2026-11-01", "2026-11-03")];
    expect(ausenteAte(lista, "2026-10-26")).toBe("2026-11-03");
  });
});

describe("a lista da página", () => {
  it("separa as que valem das passadas, em ordem de início", () => {
    const lista = [
      a(1, "2026-10-20", "2026-10-25"),
      a(2, "2026-09-01", "2026-09-03"),
      a(3, "2026-10-05", "2026-10-12"),
    ];
    const { vigentes, passadas } = separarAusencias(lista, "2026-10-07");
    expect(vigentes.map((x) => x.id)).toEqual([3, 1]);
    expect(passadas.map((x) => x.id)).toEqual([2]);
    expect(emAndamento(vigentes[0] as Ausencia, "2026-10-07")).toBe(true);
    expect(emAndamento(vigentes[1] as Ausencia, "2026-10-07")).toBe(false);
  });

  it("escreve o período, e só o dia quando é um dia", () => {
    expect(periodo(a(1, "2026-10-05", "2026-10-12"), 2026)).toBe("05/10 a 12/10");
    expect(periodo(a(1, "2026-10-07", "2026-10-07"), 2026)).toBe("07/10");
    expect(periodo(a(1, "2026-12-28", "2027-01-04"), 2026)).toBe("28/12 a 04/01/2027");
  });

  it("acha a ausência que se sobrepõe à nova", () => {
    const lista = [a(1, "2026-10-05", "2026-10-12")];
    expect(sobreposta(lista, "2026-10-12", "2026-10-15")?.id).toBe(1);
    expect(sobreposta(lista, "2026-10-13", "2026-10-15")).toBeNull();
  });
});

describe("a etiqueta de ausente", () => {
  it("diz até quando, e 'hoje' quando é o último dia", () => {
    expect(textoDeAusente("2026-10-12", "2026-10-07", 2026)).toBe("Ausente até 12/10");
    expect(textoDeAusente("2026-10-07", "2026-10-07", 2026)).toBe("Ausente hoje");
  });
});
