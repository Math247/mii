import { describe, expect, it } from "vitest";
import type { Saida } from "./api/cliente";
import { aceita, lugaresDoDia, nomeDoLugar } from "./saidas";

const saida = (parcial: Partial<Saida> & { id: number }): Saida => ({
  dia_da_semana: 7,
  posicao: 1,
  nome: "Saída",
  modo: "todos_menos",
  ativa: true,
  territorios: [],
  ...parcial,
});

describe("lugaresDoDia", () => {
  it("agrupa as variantes da mesma posição e ordena as posições", () => {
    const lugares = lugaresDoDia(
      [
        saida({ id: 1, posicao: 2, nome: "Casa B" }),
        saida({ id: 2, posicao: 1, nome: "Primeira" }),
        saida({ id: 3, posicao: 2, nome: "Casa A" }),
        saida({ id: 4, dia_da_semana: 3, nome: "Quarta" }),
      ],
      7,
    );
    expect(lugares.map((l) => l.posicao)).toEqual([1, 2]);
    expect(lugares[1]?.variantes.map((v) => v.nome)).toEqual(["Casa A", "Casa B"]);
  });

  it("ignora as saídas fora de uso, e o dia sem saída não tem lugar", () => {
    expect(lugaresDoDia([saida({ id: 1, ativa: false })], 7)).toEqual([]);
    expect(lugaresDoDia([], 7)).toEqual([]);
  });
});

describe("aceita", () => {
  it("todos_menos recusa os da lista e aceita o resto", () => {
    const s = saida({ id: 1, modo: "todos_menos", territorios: [5] });
    expect(aceita(s, 5)).toBe(false);
    expect(aceita(s, 6)).toBe(true);
  });

  it("somente aceita só os da lista", () => {
    const s = saida({ id: 1, modo: "somente", territorios: [5] });
    expect(aceita(s, 5)).toBe(true);
    expect(aceita(s, 6)).toBe(false);
  });
});

describe("nomeDoLugar", () => {
  it("numera só quando o dia tem mais de um lugar", () => {
    const lugar = { dia: 7, posicao: 2, variantes: [] };
    expect(nomeDoLugar("Domingo", lugar, 2)).toBe("Domingo 2");
    expect(nomeDoLugar("Terça", { ...lugar, dia: 2, posicao: 1 }, 1)).toBe("Terça");
  });
});
