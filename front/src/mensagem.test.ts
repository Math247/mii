import { describe, expect, it } from "vitest";
import { mensagemDeSegunda, segundaDaSemana } from "./mensagem";

describe("segundaDaSemana", () => {
  it("acha a segunda da semana de segunda a domingo", () => {
    expect(segundaDaSemana("2026-09-28")).toBe("2026-09-28"); // segunda
    expect(segundaDaSemana("2026-10-01")).toBe("2026-09-28"); // quinta
    expect(segundaDaSemana("2026-10-04")).toBe("2026-09-28"); // domingo
    expect(segundaDaSemana("2026-10-05")).toBe("2026-10-05");
  });
});

describe("mensagemDeSegunda", () => {
  it("segue o modelo do dono: o dirigente marcado com @ em todos os dias", () => {
    const texto = mensagemDeSegunda("2026-09-28", [
      { data: "2026-09-29", dirigentes: ["Irmão A"], territorios: [24] },
      { data: "2026-09-30", dirigentes: ["Irmão B"], territorios: [25] },
      { data: "2026-10-03", dirigentes: ["Irmão C"], territorios: [21] },
      { data: "2026-10-04", dirigentes: ["Irmão D"], territorios: [22] },
    ]);
    expect(texto).toBe(
      [
        "Os territórios da semana 28/09:",
        "",
        "- Terça (@Irmão A) - 24",
        "- Quarta (@Irmão B) - 25",
        "- Sábado (@Irmão C) - 21",
        "- Domingo (@Irmão D) - 22",
      ].join("\n"),
    );
  });

  it("sem dirigente some o parêntese, e sem território vai um traço", () => {
    const texto = mensagemDeSegunda("2026-09-28", [
      { data: "2026-10-03", dirigentes: [], territorios: [21] },
      { data: "2026-10-01", dirigentes: ["Irmão A"], territorios: [] },
    ]);
    expect(texto).toContain("- Sábado - 21");
    expect(texto).toContain("- Quinta (@Irmão A) - —");
  });

  it("na saída com casa, a casa vem antes do dirigente", () => {
    const texto = mensagemDeSegunda("2026-09-28", [
      {
        data: "2026-10-04",
        dirigentes: ["Irmão A"],
        casa: "Casa B",
        territorios: [22],
      },
      { data: "2026-10-04", dirigentes: [], casa: "Casa B", territorios: [23] },
    ]);
    expect(texto).toContain("- Domingo (Casa B, @Irmão A) - 22");
    expect(texto).toContain("- Domingo (Casa B) - 23");
  });

  it("sem nenhum dia, só o cabeçalho", () => {
    expect(mensagemDeSegunda("2026-09-28", [])).toBe(
      "Os territórios da semana 28/09:\n",
    );
  });

  it('junta os territórios da mesma saída com vírgula e um "e" no último', () => {
    const texto = mensagemDeSegunda("2026-09-28", [
      { data: "2026-10-03", dirigentes: ["Irmão C"], territorios: [21, 23] },
      { data: "2026-10-04", dirigentes: ["Irmão D"], territorios: [22, 23, 30] },
    ]);
    expect(texto).toContain("- Sábado (@Irmão C) - 21 e 23");
    expect(texto).toContain("- Domingo (@Irmão D) - 22, 23 e 30");
  });

  it("dois dirigentes na mesma saída vêm juntos, cada um com @", () => {
    const texto = mensagemDeSegunda("2026-09-28", [
      { data: "2026-09-29", dirigentes: ["Irmão A", "Irmão B"], territorios: [24] },
      {
        data: "2026-10-04",
        dirigentes: ["Irmão A", "Irmão B"],
        casa: "Casa B",
        territorios: [22],
      },
    ]);
    expect(texto).toContain("- Terça (@Irmão A e @Irmão B) - 24");
    expect(texto).toContain("- Domingo (Casa B, @Irmão A e @Irmão B) - 22");
  });
});
