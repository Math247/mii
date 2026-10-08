/**
 * A sugestão de duplas no front: o que se escreve a partir da resposta do
 * servidor. Quem decide as duplas é o backend (`POST /api/sugestao`);
 * aqui mora só como dizer o resultado.
 *
 * Funções puras, testadas sozinhas, para a tela não misturar texto com
 * estado.
 */

import type { Etiqueta, ParFeito } from "./api/cliente";

export type Severidade = "forte" | "preferencia" | "manual";

/** O que a tela mostra de cada etiqueta, na ordem de severidade. */
export const ETIQUETAS: Record<
  Etiqueta | "trocado",
  { texto: string; severidade: Severidade }
> = {
  par_repetido: { texto: "Este par já aconteceu antes", severidade: "forte" },
  dupla_invertida: {
    texto: "As duas já fizeram juntas, com os papéis trocados",
    severidade: "preferencia",
  },
  fora_da_ordem: { texto: "Fora da ordem do rodízio", severidade: "preferencia" },
  repetiu_principal: {
    texto: "Repetiu o papel de principal",
    severidade: "preferencia",
  },
  repetiu_ajudante: { texto: "Repetiu o papel de ajudante", severidade: "preferencia" },
  trocado: { texto: "Trocado por você", severidade: "manual" },
};

const ORDEM: (Etiqueta | "trocado")[] = [
  "par_repetido",
  "dupla_invertida",
  "fora_da_ordem",
  "repetiu_principal",
  "repetiu_ajudante",
  "trocado",
];

/**
 * As etiquetas que a tela conhece, sem repetir, na ordem de severidade.
 *
 * Um código que a tela ainda não conhece -- o backend acrescentou um --
 * não vira etiqueta: "fora_da_ordem" cru na tela seria pior que nada
 * para quem abre o sistema uma vez por mês. Fica registrado no console,
 * para quem mantém o sistema.
 */
export function etiquetasConhecidas(codigos: string[]): (Etiqueta | "trocado")[] {
  for (const codigo of codigos) {
    if (!(codigo in ETIQUETAS)) console.warn(`etiqueta desconhecida: ${codigo}`);
  }
  return ORDEM.filter((codigo) => codigos.includes(codigo));
}

/** "a Parte 2", "as partes 2 e 3", "as partes 1, 2 e 4". */
export function citarPartes(numeros: number[]): string {
  return partes(numeros);
}

function partes(numeros: number[]): string {
  if (numeros.length === 1) return `a Parte ${numeros[0]}`;
  const ultimo = numeros[numeros.length - 1];
  return `as partes ${numeros.slice(0, -1).join(", ")} e ${ultimo}`;
}

/**
 * O resumo depois de Preencher, na região ao lado do botão. É o único
 * anúncio de um Preencher: quatro cartões anunciando juntos seriam a
 * avalanche que a spec da etiqueta proíbe.
 *
 * `resultados` traz, para cada parte que estava para preencher, o número
 * dela e as etiquetas que recebeu -- ou `null`, se ficou sem sugestão.
 */
export function resumoDoPreencher(
  resultados: { numero: number; etiquetas: string[] | null; deIrmao?: boolean }[],
): string {
  const sugeridas = resultados.filter((r) => r.etiquetas !== null);
  const comObservacoes = sugeridas.filter((r) => (r.etiquetas ?? []).length > 0);
  const semSugestao = resultados.filter((r) => r.etiquetas === null);

  const frases: string[] = [];
  if (sugeridas.length === 1) {
    frases.push(`Sugestão para a Parte ${sugeridas[0]?.numero}.`);
  } else if (sugeridas.length > 1) {
    frases.push(`Sugestões para ${partes(sugeridas.map((r) => r.numero))}.`);
  }
  if (comObservacoes.length === 1) {
    frases.push(`A Parte ${comObservacoes[0]?.numero} tem observações.`);
  } else if (comObservacoes.length > 1) {
    const texto = partes(comObservacoes.map((r) => r.numero));
    frases.push(`${texto.charAt(0).toUpperCase()}${texto.slice(1)} têm observações.`);
  }
  // Quem escolher à mão depende de quem faltou: só irmãs, só irmão, ou os dois.
  const aMao = semSugestao.every((r) => r.deIrmao)
    ? "escolha o irmão à mão"
    : semSugestao.some((r) => r.deIrmao)
      ? "escolha os nomes à mão"
      : "escolha as irmãs à mão";
  if (semSugestao.length === 1) {
    frases.push(`A Parte ${semSugestao[0]?.numero} ficou sem sugestão; ${aMao}.`);
  } else if (semSugestao.length > 1) {
    const texto = partes(semSugestao.map((r) => r.numero));
    frases.push(
      `${texto.charAt(0).toUpperCase()}${texto.slice(1)} ficaram sem sugestão; ${aMao}.`,
    );
  }
  return frases.join(" ");
}

/**
 * O que o leitor de tela ouve depois de Outra sugestão. "Sem
 * observações" existe para quem não vê saber que a ausência de etiqueta
 * é resultado, e não silêncio.
 */
export function anuncioDaOutra(
  numero: number,
  principal: string,
  ajudante: string,
  codigos: string[],
): string {
  const etiquetas = etiquetasConhecidas(codigos).map((c) => ETIQUETAS[c].texto);
  // Na parte de irmão, sem ajudante, é uma pessoa só.
  const dupla = ajudante
    ? `Parte ${numero}: ${principal} com ${ajudante}`
    : `Parte ${numero}: ${principal}`;
  return etiquetas.length === 0
    ? `${dupla}, sem observações.`
    : `${dupla}. ${etiquetas.join(". ")}.`;
}

/**
 * As recusas de cada parte, cortadas para o pedido caber no teto.
 *
 * O servidor aceita um número limitado de recusas por pedido (o teto de
 * corpo da API). Ficam as **mais recentes** de cada parte: se alguma
 * tiver de sair, que seja a mais antiga, que o dono viu há mais tempo --
 * voltar a vê-la depois de dezenas de "Outra sugestão" é aceitável.
 */
export function recusasNoTeto(listas: ParFeito[][], maximo: number): ParFeito[][] {
  let sobra = maximo;
  return listas.map((lista) => {
    const cabe = Math.max(0, Math.min(lista.length, sobra));
    sobra -= cabe;
    return cabe === 0 ? [] : lista.slice(-cabe);
  });
}
