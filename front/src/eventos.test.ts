import { describe, expect, it } from "vitest";
import {
  diaDaReuniao,
  proximaOcorrenciaDoDia,
  quartaDaSemana,
  quartasDoMes,
  somarMeses,
  somarMesesAData,
  textoDoEvento,
  ultimaOcorrenciaDoDia,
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
      }),
    ).toBe("Sem reunião — Assembleia");
    expect(
      textoDoEvento({
        semana: "2026-10-07",
        tipo: "sem_reuniao",
        dia: null,
        descricao: null,
      }),
    ).toBe("Sem reunião");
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

describe("ultimaOcorrenciaDoDia", () => {
  // 2097-03-06 é uma quarta-feira.
  it("no próprio dia da semana, é hoje", () => {
    expect(ultimaOcorrenciaDoDia(3, "2097-03-06")).toBe("2097-03-06");
  });

  it("nos outros, é a vez mais recente, para trás", () => {
    expect(ultimaOcorrenciaDoDia(2, "2097-03-06")).toBe("2097-03-05"); // terça
    expect(ultimaOcorrenciaDoDia(1, "2097-03-06")).toBe("2097-03-04"); // segunda
    expect(ultimaOcorrenciaDoDia(7, "2097-03-06")).toBe("2097-03-03"); // domingo
    expect(ultimaOcorrenciaDoDia(4, "2097-03-06")).toBe("2097-02-28"); // quinta passada
  });

  it("atravessa o mês e o ano", () => {
    // 2026-01-01 é uma quinta-feira.
    expect(ultimaOcorrenciaDoDia(3, "2026-01-01")).toBe("2025-12-31");
    expect(ultimaOcorrenciaDoDia(5, "2026-01-01")).toBe("2025-12-26");
  });
});

describe("proximaOcorrenciaDoDia", () => {
  // 2097-03-06 é uma quarta-feira.
  it("no próprio dia da semana, é hoje", () => {
    expect(proximaOcorrenciaDoDia(3, "2097-03-06")).toBe("2097-03-06");
  });

  it("nos outros, é a próxima vez, para a frente", () => {
    expect(proximaOcorrenciaDoDia(4, "2097-03-06")).toBe("2097-03-07"); // quinta
    expect(proximaOcorrenciaDoDia(7, "2097-03-06")).toBe("2097-03-10"); // domingo
    expect(proximaOcorrenciaDoDia(2, "2097-03-06")).toBe("2097-03-12"); // terça
  });

  it("atravessa o mês e o ano", () => {
    // 2025-12-31 é uma quarta-feira.
    expect(proximaOcorrenciaDoDia(5, "2025-12-31")).toBe("2026-01-02");
  });
});
