import { describe, expect, it } from "vitest";
import { nomeContem } from "./busca";

describe("a busca por nome", () => {
  it("ignora acentos e cedilha, dos dois lados", () => {
    expect(nomeContem("Irmã Inês", "irma ines")).toBe(true);
    expect(nomeContem("Irmã Conceição", "conceicao")).toBe(true);
    expect(nomeContem("Irmã Alfa", "IRMÃ")).toBe(true);
  });

  it("encontra um pedaço do meio do nome", () => {
    expect(nomeContem("Irmã Alfa Beta", "fa be")).toBe(true);
  });

  it("não encontra o que não está lá", () => {
    expect(nomeContem("Irmã Alfa", "gama")).toBe(false);
  });

  it("não se atrapalha com espaço sobrando no que se digita", () => {
    expect(nomeContem("Irmã Alfa", "  irma   alfa ")).toBe(true);
  });

  it("termo vazio encontra todas", () => {
    expect(nomeContem("Irmã Alfa", "")).toBe(true);
    expect(nomeContem("Irmã Alfa", "   ")).toBe(true);
  });
});
