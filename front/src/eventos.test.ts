import { describe, expect, it } from "vitest";
import {
  diaDaReuniao,
  quartaDaSemana,
  quartasDoMes,
  somarMeses,
  textoDoEvento,
} from "./eventos";

describe("quartaDaSemana", () => {
  it("acha a quarta da semana de segunda a domingo", () => {
    // 2026-10-07 é quarta-feira.
    expect(quartaDaSemana("2026-10-05")).toBe("2026-10-07"); // segunda
    expect(quartaDaSemana("2026-10-07")).toBe("2026-10-07"); // quarta
    expect(quartaDaSemana("2026-10-11")).toBe("2026-10-07"); // domingo
    expect(quartaDaSemana("2026-10-12")).toBe("2026-10-14"); // segunda seguinte
  });
});

describe("quartasDoMes", () => {
  it("lista só as quartas do mês", () => {
    expect(quartasDoMes("2026-10")).toEqual([
      "2026-10-07",
      "2026-10-14",
      "2026-10-21",
      "2026-10-28",
    ]);
  });
});

describe("somarMeses", () => {
  it("vira o ano nas duas direções", () => {
    expect(somarMeses("2026-12", 1)).toBe("2027-01");
    expect(somarMeses("2026-01", -1)).toBe("2025-12");
  });
});

describe("evento", () => {
  const muda = {
    semana: "2026-10-07",
    tipo: "muda_dia",
    dia: "2026-10-06",
    descricao: null,
  } as const;
  it("diz o dia em que a reunião acontece", () => {
    expect(diaDaReuniao("2026-10-07", muda)).toBe("2026-10-06");
    expect(diaDaReuniao("2026-10-07", undefined)).toBe("2026-10-07");
    expect(textoDoEvento(muda)).toBe("Reunião na terça");
  });
});
