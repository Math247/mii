import { describe, expect, it, vi } from "vitest";
import {
  anuncioDaOutra,
  etiquetasConhecidas,
  recusasNoTeto,
  resumoDoPreencher,
} from "./sugestao";

describe("as etiquetas", () => {
  it("saem na ordem de severidade, sem repetir, com Trocado por você por último", () => {
    expect(
      etiquetasConhecidas([
        "trocado",
        "repetiu_principal",
        "par_repetido",
        "par_repetido",
      ]),
    ).toEqual(["par_repetido", "repetiu_principal", "trocado"]);
  });

  it("a dupla invertida vem logo depois do par repetido", () => {
    expect(
      etiquetasConhecidas(["repetiu_principal", "fora_da_ordem", "dupla_invertida"]),
    ).toEqual(["dupla_invertida", "fora_da_ordem", "repetiu_principal"]);
  });

  it("um código desconhecido não vira etiqueta, e fica registrado", () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(etiquetasConhecidas(["fora_da_ordem", "regra_nova"])).toEqual([
      "fora_da_ordem",
    ]);
    expect(aviso).toHaveBeenCalledWith("etiqueta desconhecida: regra_nova");
    aviso.mockRestore();
  });
});

describe("o resumo do Preencher", () => {
  it("com uma parte", () => {
    expect(resumoDoPreencher([{ numero: 2, etiquetas: [] }])).toBe(
      "Sugestão para a Parte 2.",
    );
  });

  it("diz quem escolher à mão conforme o grupo da parte que ficou sem sugestão", () => {
    expect(resumoDoPreencher([{ numero: 1, etiquetas: null, deIrmao: true }])).toBe(
      "A Parte 1 ficou sem sugestão; escolha o irmão à mão.",
    );
    expect(
      resumoDoPreencher([
        { numero: 1, etiquetas: null, deIrmao: true },
        { numero: 2, etiquetas: null, deIrmao: false },
      ]),
    ).toBe("As partes 1 e 2 ficaram sem sugestão; escolha os nomes à mão.");
  });

  it("com várias, dizendo quais têm observações e quais ficaram sem sugestão", () => {
    expect(
      resumoDoPreencher([
        { numero: 1, etiquetas: [] },
        { numero: 2, etiquetas: ["fora_da_ordem"] },
        { numero: 3, etiquetas: [] },
        { numero: 4, etiquetas: null },
      ]),
    ).toBe(
      "Sugestões para as partes 1, 2 e 3. A Parte 2 tem observações. " +
        "A Parte 4 ficou sem sugestão; escolha as irmãs à mão.",
    );
  });

  it("no plural, também para as observações e para quem ficou sem", () => {
    expect(
      resumoDoPreencher([
        { numero: 1, etiquetas: ["par_repetido"] },
        { numero: 2, etiquetas: ["repetiu_ajudante"] },
        { numero: 3, etiquetas: null },
        { numero: 4, etiquetas: null },
      ]),
    ).toBe(
      "Sugestões para as partes 1 e 2. As partes 1 e 2 têm observações. " +
        "As partes 3 e 4 ficaram sem sugestão; escolha as irmãs à mão.",
    );
  });
});

describe("o anúncio de Outra sugestão", () => {
  it("diz a dupla e as observações", () => {
    expect(anuncioDaOutra(2, "Irmã Charlie", "Irmã Delta", ["fora_da_ordem"])).toBe(
      "Parte 2: Irmã Charlie com Irmã Delta. Fora da ordem do rodízio.",
    );
  });

  it("diz quando não há observação, para o silêncio não parecer falta de resposta", () => {
    expect(anuncioDaOutra(2, "Irmã Charlie", "Irmã Delta", [])).toBe(
      "Parte 2: Irmã Charlie com Irmã Delta, sem observações.",
    );
  });
});

describe("as recusas no teto", () => {
  const par = (n: number) => ({ principal_id: n, ajudante_id: n + 100 });

  it("cabendo, vão todas", () => {
    expect(recusasNoTeto([[par(1)], [par(2), par(3)]], 30)).toEqual([
      [par(1)],
      [par(2), par(3)],
    ]);
  });

  it("não cabendo, ficam as mais recentes de cada parte, até o teto", () => {
    expect(
      recusasNoTeto(
        [
          [par(1), par(2), par(3)],
          [par(4), par(5)],
        ],
        4,
      ),
    ).toEqual([[par(1), par(2), par(3)], [par(5)]]);
    expect(recusasNoTeto([[par(1), par(2), par(3)]], 2)).toEqual([[par(2), par(3)]]);
  });
});
