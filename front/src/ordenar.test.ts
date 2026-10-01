import { describe, expect, it } from "vitest";
import { mesmoNome } from "./ordenar";

/**
 * O aviso de nome repetido compara como o servidor grava: o mesmo nome em
 * bytes diferentes é o mesmo nome. Os nomes são inventados.
 */
describe("mesmoNome", () => {
  it("ignora caixa, acento e espaço nas pontas", () => {
    expect(mesmoNome(" irma alfa ", "Irmã Alfa")).toBe(true);
  });

  it("conta os espaços do meio como um só, também o não separável", () => {
    expect(mesmoNome("Irmã  Alfa", "Irmã Alfa")).toBe(true);
    expect(mesmoNome("Irmã\u00a0Alfa", "Irmã Alfa")).toBe(true);
  });

  it("o acento combinante é o mesmo acento", () => {
    expect(mesmoNome("Irma\u0303 Alfa", "Irm\u00e3 Alfa")).toBe(true);
  });

  it("nomes diferentes continuam diferentes", () => {
    expect(mesmoNome("Irmã Alfa", "Irmã Alfa Bravo")).toBe(false);
  });
});
