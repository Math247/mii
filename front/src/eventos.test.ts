import { describe, expect, it } from "vitest";
import {
  diaDaReuniao,
  quartaDaSemana,
  quartasDoMes,
  somarMeses,
  somarMesesAData,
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
    visita: false,
  } as const;
  it("diz o dia em que a reunião acontece", () => {
    expect(diaDaReuniao("2026-10-07", muda)).toBe("2026-10-06");
    expect(diaDaReuniao("2026-10-07", undefined)).toBe("2026-10-07");
    expect(textoDoEvento(muda)).toBe("Reunião na terça");
  });

  it("acrescenta a descrição, quando há, aos dois tipos", () => {
    expect(textoDoEvento({ ...muda, descricao: "Visita do superintendente" })).toBe(
      "Reunião na terça — Visita do superintendente",
    );
    expect(
      textoDoEvento({
        semana: "2026-10-07",
        tipo: "sem_reuniao",
        dia: null,
        descricao: "Assembleia",
        visita: false,
      }),
    ).toBe("Sem reunião — Assembleia");
    expect(
      textoDoEvento({
        semana: "2026-10-07",
        tipo: "sem_reuniao",
        dia: null,
        descricao: null,
        visita: false,
      }),
    ).toBe("Sem reunião");
  });

  it("diz que a semana é a da visita do superintendente", () => {
    expect(textoDoEvento({ ...muda, visita: true })).toBe(
      "Reunião na terça · visita do superintendente",
    );
    expect(textoDoEvento({ ...muda, descricao: "Visita", visita: true })).toBe(
      "Reunião na terça — Visita · visita do superintendente",
    );
  });
});

describe("somarMesesAData", () => {
  it("soma meses e cai no último dia quando o dia não existe", () => {
    expect(somarMesesAData("2026-10-06", 1)).toBe("2026-11-06");
    expect(somarMesesAData("2026-10-06", 2)).toBe("2026-12-06");
    expect(somarMesesAData("2026-01-31", 1)).toBe("2026-02-28");
    expect(somarMesesAData("2026-12-15", 2)).toBe("2027-02-15");
  });
});
