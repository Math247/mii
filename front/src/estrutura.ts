/**
 * Contar as partes da semana: a lógica de montar os cartões.
 *
 * O dono diz quais partes a semana tem e quantas de cada, e o Mii cria os
 * cartões que faltam. Aqui mora só a conta e o texto -- funções puras, sem
 * estado de tela --, para a tela não misturar regra com desenho.
 *
 * **O número é o total da semana, e não quantos acrescentar.** Por isso
 * montar duas vezes não duplica nada. E o Mii só acrescenta: nunca remove,
 * troca nem move um cartão que já existe.
 */

import type { TipoDeParte } from "./api/cliente";
import { juntarNomes } from "./grupos";

export type GrupoDaLinha = "irmas" | "irmao";

/** Uma linha de contador: uma parte, e o grupo que ela monta. */
export type Linha = {
  /** A chave do contador: o id da parte, e o grupo nas partes dos dois. */
  chave: string;
  tipo: TipoDeParte;
  grupo: GrupoDaLinha;
  /** Verdadeiro nas partes abertas aos dois grupos: duas sublinhas. */
  dosDois: boolean;
};

/** O que a montagem precisa saber de um cartão que já está na tela. */
export type CartaoNaTela = {
  /** O id da parte escolhida, ou vazio. */
  tipo: string;
  grupo: GrupoDaLinha | "";
  /** Nada escolhido: sem parte, sem nomes, sem nomes guardados. */
  emBranco: boolean;
};

/**
 * As linhas dos contadores: a Leitura da Bíblia primeiro, depois as partes
 * ativas na ordem do cadastro; nas partes dos dois grupos, "Irmãs, em
 * dupla" antes de "Irmão, sozinho".
 */
export function linhasDaEstrutura(tipos: TipoDeParte[]): Linha[] {
  const ativas = tipos.filter((t) => t.ativo);
  // `sort` é estável: fora a primeira, a ordem do cadastro fica.
  const ordenadas = [...ativas].sort((a, b) => Number(b.primeira) - Number(a.primeira));
  return ordenadas.flatMap((tipo): Linha[] => {
    if (tipo.para_irmas && tipo.para_irmaos) {
      return (["irmas", "irmao"] as const).map((grupo) => ({
        chave: `${tipo.id}:${grupo}`,
        tipo,
        grupo,
        dosDois: true,
      }));
    }
    return [
      {
        chave: String(tipo.id),
        tipo,
        grupo: tipo.para_irmaos ? "irmao" : "irmas",
        dosDois: false,
      },
    ];
  });
}

/**
 * Quanto cada contador começa: a Leitura em 1, todas as outras em 0. A
 * Leitura é a única parte que existe em toda reunião; se estiver
 * desativada, ou não for mais de irmãos, é uma linha como as outras.
 */
export function contagensIniciais(tipos: TipoDeParte[]): Record<string, number> {
  const contagens: Record<string, number> = {};
  for (const linha of linhasDaEstrutura(tipos)) {
    const leitura = linha.tipo.primeira && linha.tipo.para_irmaos;
    contagens[linha.chave] = leitura ? 1 : 0;
  }
  return contagens;
}

/** O que montar: onde usar um cartão em branco, e o que acrescentar no fim. */
export type Plano = {
  /** Cartões em branco que passam a ser a parte da linha. */
  usar: { indice: number; linha: Linha }[];
  /** Cartões novos, no fim, na ordem das linhas. */
  acrescentar: Linha[];
  /** Linhas em que a tela tem mais cartões do que o número contado. */
  sobrou: { linha: Linha; tem: number; contou: number }[];
  /** Cartões de parte dos dois grupos sem grupo escolhido: ficam de fora. */
  semGrupo: number[];
};

/**
 * Compara os contadores com os cartões e diz o que acrescentar.
 *
 * Conta os cartões que já têm aquela parte (e, nas sublinhas, aquele
 * grupo), com nomes ou sem. Os que faltam usam primeiro os cartões em
 * branco, na ordem da tela, e só depois vão para o fim: sem isso, a Parte 2
 * em branco da semana nova sobraria logo no primeiro uso. Um cartão de
 * parte dos dois grupos sem grupo não conta para nenhuma sublinha, e o Mii
 * não escolhe o grupo no lugar do dono.
 */
export function planejar(
  linhas: Linha[],
  contagens: Record<string, number>,
  cartoes: CartaoNaTela[],
): Plano {
  const plano: Plano = { usar: [], acrescentar: [], sobrou: [], semGrupo: [] };
  const emBranco = cartoes.flatMap((c, i) => (c.emBranco ? [i] : []));
  const dosDois = new Set(
    linhas.filter((l) => l.dosDois).map((l) => String(l.tipo.id)),
  );

  cartoes.forEach((c, i) => {
    if (dosDois.has(c.tipo) && c.grupo === "") plano.semGrupo.push(i);
  });

  for (const linha of linhas) {
    const contou = contagens[linha.chave] ?? 0;
    const tem = cartoes.filter(
      (c) =>
        c.tipo === String(linha.tipo.id) && (!linha.dosDois || c.grupo === linha.grupo),
    ).length;
    if (tem > contou) plano.sobrou.push({ linha, tem, contou });
    for (let falta = contou - tem; falta > 0; falta--) {
      const indice = emBranco.shift();
      if (indice === undefined) plano.acrescentar.push(linha);
      else plano.usar.push({ indice, linha });
    }
  }
  return plano;
}

/** O rótulo curto de uma linha: o nome da parte, ou o do grupo numa sublinha. */
export function rotuloDaLinha(linha: Linha): string {
  if (!linha.dosDois) return linha.tipo.nome;
  return linha.grupo === "irmas" ? "Irmãs, em dupla" : "Irmão, sozinho";
}

/** "Explicando suas crenças, irmãs, em dupla" -- o nome acessível de uma linha. */
export function nomeDaLinha(linha: Linha): string {
  if (!linha.dosDois) return linha.tipo.nome;
  return `${linha.tipo.nome}, ${rotuloDaLinha(linha).toLowerCase()}`;
}

/**
 * O resumo depois de Montar, para a região visível ao lado do botão.
 *
 * `montadas` traz, por linha, quantos cartões foram montados e em que
 * número de parte (1, 2...) cada um ficou. As frases se juntam na ordem:
 * o que foi montado (ou "nada a montar"), o que sobrou, e o que ficou fora
 * da conta.
 */
export function resumoDaMontagem(
  montadas: { linha: Linha; partes: number[] }[],
  plano: Pick<Plano, "sobrou" | "semGrupo">,
  todasEmZero: boolean,
): string {
  const frases: string[] = [];
  const numeros = montadas.flatMap((m) => m.partes).sort((a, b) => a - b);

  if (numeros.length > 0) {
    const varios = numeros.length > 1;
    const itens = montadas.map(({ linha, partes }) => {
      const nome = linha.tipo.nome;
      const de = linha.dosDois
        ? linha.grupo === "irmas"
          ? ", de irmãs"
          : ", de irmão"
        : "";
      return varios ? `${partes.length} ${nome}${de}` : `${nome}${de}`;
    });
    const quais = varios
      ? `Partes ${juntarNomes(numeros.map(String))} montadas`
      : `Parte ${numeros[0]} montada`;
    frases.push(`${quais}: ${juntarNomes(itens)}. Agora, Preencher sugere os nomes.`);
  } else if (todasEmZero) {
    frases.push("Nada a montar: todas as contagens estão em zero.");
  } else {
    frases.push("Nada a montar: a semana já tem todas essas partes.");
  }

  const { sobrou } = plano;
  const [primeira, ...outras] = sobrou;
  if (primeira && outras.length === 0) {
    frases.push(
      `A semana tem ${primeira.tem} ${nomeDaLinha(primeira.linha)}, e você contou ${primeira.contou}. O Mii não tira partes: se sobrou, use Remover no cartão.`,
    );
  } else if (primeira) {
    const nomes = juntarNomes(sobrou.map((s) => nomeDaLinha(s.linha)));
    frases.push(
      `Há mais partes na tela do que você contou em ${nomes}. O Mii não tira partes: se sobrou, use Remover no cartão.`,
    );
  }

  return frases.join(" ");
}

/** A frase dos cartões de parte dos dois grupos que ficaram sem grupo. */
export function fraseSemGrupo(numeros: number[], nomes: string[]): string {
  const parte = juntarNomes([...new Set(nomes)]);
  if (numeros.length === 1) {
    return `A Parte ${numeros[0]}, ${parte}, ainda não diz se é de irmãs ou de irmão, e ficou fora da conta.`;
  }
  return `As partes ${juntarNomes(numeros.map(String))}, ${parte}, ainda não dizem se são de irmãs ou de irmão, e ficaram fora da conta.`;
}
