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
  it("segue o modelo do dono: @ nos dias fixos, colado e sem @ no fim de semana", () => {
    const texto = mensagemDeSegunda("2026-09-28", [
      { data: "2026-09-29", dirigente: "Irmão A", marcar: true, territorio: 24 },
      { data: "2026-09-30", dirigente: "Irmão B", marcar: true, territorio: 25 },
      { data: "2026-10-03", dirigente: "Irmão C", marcar: false, territorio: 21 },
      { data: "2026-10-04", dirigente: "Irmão D", marcar: false, territorio: 22 },
    ]);
    expect(texto).toBe(
      [
        "Os territórios da semana 28/09:",
        "",
        "- Terça (@Irmão A) - 24",
        "- Quarta (@Irmão B) - 25",
        "- Sábado(Irmão C) - 21",
        "- Domingo(Irmão D) - 22",
      ].join("\n"),
    );
  });

  it("sem dirigente some o parêntese, e sem território vai um traço", () => {
    const texto = mensagemDeSegunda("2026-09-28", [
      { data: "2026-10-03", dirigente: null, marcar: false, territorio: 21 },
      { data: "2026-10-01", dirigente: "Irmão A", marcar: true, territorio: null },
    ]);
    expect(texto).toContain("- Sábado - 21");
    expect(texto).toContain("- Quinta (@Irmão A) - —");
  });

  it("sem nenhum dia, só o cabeçalho", () => {
    expect(mensagemDeSegunda("2026-09-28", [])).toBe(
      "Os territórios da semana 28/09:\n",
    );
  });
});
