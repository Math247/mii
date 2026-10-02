import { describe, expect, it } from "vitest";
import type { TipoDeParte } from "./api/cliente";
import {
  type CartaoNaTela,
  contagensIniciais,
  fraseSemGrupo,
  linhasDaEstrutura,
  planejar,
  resumoDaMontagem,
} from "./estrutura";

/**
 * A conta de "Contar as partes da semana": o que acrescentar, o que sobra e
 * o que se diz. Nomes de partes do cadastro, inventados só nos ids.
 */

function tipo(id: number, nome: string, resto: Partial<TipoDeParte> = {}): TipoDeParte {
  return {
    id,
    nome,
    ativo: true,
    para_irmas: true,
    para_irmaos: false,
    fila: id,
    primeira: false,
    ...resto,
  };
}

const LEITURA = tipo(1, "Leitura da Bíblia", {
  para_irmas: false,
  para_irmaos: true,
  primeira: true,
});
const INICIANDO = tipo(2, "Iniciando conversas");
const EXPLICANDO = tipo(3, "Explicando suas crenças", { para_irmaos: true });
const DISCURSO = tipo(4, "Discurso", { para_irmas: false, para_irmaos: true });
const TIPOS = [INICIANDO, EXPLICANDO, LEITURA, DISCURSO];

function cartao(c: Partial<CartaoNaTela> = {}): CartaoNaTela {
  return { tipo: "", grupo: "", emBranco: true, ...c };
}

describe("as linhas", () => {
  it("põem a Leitura primeiro, e dividem a parte dos dois grupos em duas sublinhas", () => {
    expect(linhasDaEstrutura(TIPOS).map((l) => l.chave)).toEqual([
      "1",
      "2",
      "3:irmas",
      "3:irmao",
      "4",
    ]);
  });

  it("não têm linha para parte desativada", () => {
    const sem = linhasDaEstrutura([INICIANDO, tipo(9, "Antiga", { ativo: false })]);

    expect(sem.map((l) => l.chave)).toEqual(["2"]);
  });

  it("começam com a Leitura em 1 e o resto em 0", () => {
    expect(contagensIniciais(TIPOS)).toEqual({
      "1": 1,
      "2": 0,
      "3:irmas": 0,
      "3:irmao": 0,
      "4": 0,
    });
  });

  it("tratam a Leitura como as outras se ela não for mais de irmãos", () => {
    const sem = contagensIniciais([
      INICIANDO,
      { ...LEITURA, para_irmaos: false, para_irmas: true },
    ]);

    expect(sem["1"]).toBe(0);
  });
});

describe("planejar", () => {
  const linhas = linhasDaEstrutura(TIPOS);
  const contagens = (c: Record<string, number>) => ({
    ...contagensIniciais(TIPOS),
    "1": 0,
    ...c,
  });

  it("acrescenta no fim o que falta", () => {
    const plano = planejar(linhas, contagens({ "2": 2 }), [
      cartao({ tipo: "1", grupo: "irmao", emBranco: false }),
    ]);

    expect(plano.acrescentar.map((l) => l.chave)).toEqual(["2", "2"]);
    expect(plano.usar).toEqual([]);
  });

  it("usa primeiro os cartões em branco, na ordem da tela", () => {
    const plano = planejar(linhas, contagens({ "2": 2 }), [
      cartao({ tipo: "1", grupo: "irmao", emBranco: false }),
      cartao(),
      cartao(),
    ]);

    expect(plano.usar.map((u) => u.indice)).toEqual([1, 2]);
    expect(plano.acrescentar).toEqual([]);
  });

  it("deixa em branco o que não for usado", () => {
    const plano = planejar(linhas, contagens({ "2": 1 }), [cartao(), cartao()]);

    expect(plano.usar.map((u) => u.indice)).toEqual([0]);
  });

  it("é o total da semana: montar de novo, com os mesmos números, não acha nada", () => {
    const cartoes = [
      cartao({ tipo: "2", emBranco: false }),
      cartao({ tipo: "2", emBranco: false }),
    ];

    const plano = planejar(linhas, contagens({ "2": 2 }), cartoes);

    expect(plano.usar).toEqual([]);
    expect(plano.acrescentar).toEqual([]);
    expect(plano.sobrou).toEqual([]);
  });

  it("conta o grupo nas sublinhas: dois cartões de irmãs não satisfazem o irmão", () => {
    const plano = planejar(linhas, contagens({ "3:irmas": 2, "3:irmao": 1 }), [
      cartao({ tipo: "3", grupo: "irmas", emBranco: false }),
      cartao({ tipo: "3", grupo: "irmas", emBranco: false }),
    ]);

    expect(plano.acrescentar.map((l) => l.chave)).toEqual(["3:irmao"]);
  });

  it("não tira cartão: diz o que sobrou", () => {
    const plano = planejar(linhas, contagens({ "2": 1 }), [
      cartao({ tipo: "2", emBranco: false }),
      cartao({ tipo: "2", emBranco: false }),
    ]);

    expect(plano.sobrou).toHaveLength(1);
    expect(plano.sobrou[0]).toMatchObject({ tem: 2, contou: 1 });
    expect(plano.acrescentar).toEqual([]);
  });

  it("não toca no Explicando sem grupo, e não o conta em nenhuma sublinha", () => {
    const plano = planejar(linhas, contagens({ "3:irmas": 1 }), [
      cartao({ tipo: "3", grupo: "", emBranco: false }),
    ]);

    expect(plano.semGrupo).toEqual([0]);
    // O cartão sem grupo não satisfaz a sublinha: o Mii acrescenta o dela.
    expect(plano.acrescentar.map((l) => l.chave)).toEqual(["3:irmas"]);
  });

  it("monta a Leitura primeiro, e as sublinhas na ordem irmãs, irmão", () => {
    const plano = planejar(
      linhas,
      { "1": 1, "2": 0, "3:irmas": 1, "3:irmao": 1, "4": 0 },
      [],
    );

    expect(plano.acrescentar.map((l) => l.chave)).toEqual(["1", "3:irmas", "3:irmao"]);
  });
});

describe("o resumo", () => {
  const linhas = linhasDaEstrutura(TIPOS);
  const linha = (chave: string) => {
    const achada = linhas.find((l) => l.chave === chave);
    if (!achada) throw new Error(chave);
    return achada;
  };
  const vazio = { sobrou: [], semGrupo: [] };

  it("diz as partes montadas e o próximo passo", () => {
    expect(
      resumoDaMontagem(
        [
          { linha: linha("2"), partes: [2, 3] },
          { linha: linha("3:irmas"), partes: [4] },
        ],
        vazio,
        false,
      ),
    ).toBe(
      "Partes 2, 3 e 4 montadas: 2 Iniciando conversas e 1 Explicando suas crenças, de irmãs. Agora, Preencher sugere os nomes.",
    );
  });

  it("com uma só, diz o nome sem contar", () => {
    expect(resumoDaMontagem([{ linha: linha("4"), partes: [3] }], vazio, false)).toBe(
      "Parte 3 montada: Discurso. Agora, Preencher sugere os nomes.",
    );
  });

  it("diz quando não há nada a montar, e quando tudo está em zero", () => {
    expect(resumoDaMontagem([], vazio, false)).toBe(
      "Nada a montar: a semana já tem todas essas partes.",
    );
    expect(resumoDaMontagem([], vazio, true)).toBe(
      "Nada a montar: todas as contagens estão em zero.",
    );
  });

  it("avisa que o Mii não tira partes, no singular e no plural", () => {
    const um = resumoDaMontagem(
      [],
      { sobrou: [{ linha: linha("2"), tem: 2, contou: 1 }], semGrupo: [] },
      false,
    );
    const varios = resumoDaMontagem(
      [],
      {
        sobrou: [
          { linha: linha("2"), tem: 2, contou: 1 },
          { linha: linha("1"), tem: 1, contou: 0 },
        ],
        semGrupo: [],
      },
      false,
    );

    expect(um).toContain(
      "A semana tem 2 Iniciando conversas, e você contou 1. O Mii não tira partes: se sobrou, use Remover no cartão.",
    );
    expect(varios).toContain(
      "Há mais partes na tela do que você contou em Iniciando conversas e Leitura da Bíblia.",
    );
  });

  it("diz qual cartão de Explicando ficou sem grupo", () => {
    expect(fraseSemGrupo([3], ["Explicando suas crenças"])).toBe(
      "A Parte 3, Explicando suas crenças, ainda não diz se é de irmãs ou de irmão, e ficou fora da conta.",
    );
    expect(fraseSemGrupo([3, 4], ["Explicando suas crenças"])).toContain(
      "As partes 3 e 4",
    );
  });
});
