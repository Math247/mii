import { describe, expect, it } from "vitest";
import { dataCurta, dataLonga, proximaQuartaLivre } from "./datas";

/**
 * O fuso importa, e o ambiente de teste esconderia isso.
 *
 * O container dos testes roda em UTC. Em UTC, `new Date("2026-09-23")` é
 * o dia 23 mesmo, e o erro de ler a data como instante nunca aparece. No
 * Brasil (UTC-3), a mesma linha dá dia 22 às nove da noite, e a tela
 * mostraria "terça-feira, 22/09" para uma reunião de quarta.
 *
 * **O fuso vem do script de teste** (`TZ=America/Sao_Paulo vitest run`,
 * no package.json), e não de dentro deste arquivo. A primeira versão
 * trocava o fuso num `beforeEach` -- e passava mesmo com o código
 * errado: o formatador de datas é criado quando o módulo é importado,
 * antes de qualquer `beforeEach`, e nascia em UTC. O `Date` obedecia ao
 * fuso novo; o formatador, não. Com o fuso definido para o processo
 * inteiro, antes de qualquer importação, os dois nascem em São Paulo.
 */
describe("as datas de reunião", () => {
  it("rodam no fuso do Brasil -- senão os testes abaixo não provariam nada", () => {
    // A guarda do próprio teste: se o fuso não pegou, a leitura ingênua
    // daria dia 23, e este teste falha em vez de os outros passarem por
    // acaso.
    expect(new Date("2026-09-23").getDate()).toBe(22);
  });

  it("mostram o dia certo no fuso do Brasil", () => {
    expect(dataLonga("2026-09-23")).toBe("quarta-feira, 23/09/2026");
  });

  it("a forma curta não passa por Date nenhum", () => {
    expect(dataCurta("2026-09-23")).toBe("23/09/2026");
  });
});

describe("a próxima quarta sem reunião", () => {
  it("é a quarta seguinte quando hoje não é quarta", () => {
    // 02/10/2026 é uma sexta-feira.
    expect(proximaQuartaLivre("2026-10-02", [])).toBe("2026-10-07");
  });

  it("é hoje, se hoje é quarta e não tem reunião", () => {
    expect(proximaQuartaLivre("2026-10-07", [])).toBe("2026-10-07");
  });

  it("pula as quartas já registradas, mesmo as que não são seguidas", () => {
    expect(proximaQuartaLivre("2026-10-02", ["2026-10-07", "2026-10-14"])).toBe(
      "2026-10-21",
    );
  });

  it("ignora datas de outros dias, como uma terça com reunião", () => {
    expect(proximaQuartaLivre("2026-10-02", ["2026-10-06"])).toBe("2026-10-07");
  });

  it("vira o mês e o ano", () => {
    expect(proximaQuartaLivre("2026-12-29", [])).toBe("2026-12-30");
    expect(proximaQuartaLivre("2026-12-31", [])).toBe("2027-01-06");
  });
});
