import type { Saida } from "./api/cliente";

/**
 * Um lugar da semana: um dia e uma posição nele (terça; domingo 1; domingo 2).
 * As saídas do mesmo lugar são variantes (as casas do domingo): o dono escolhe
 * uma por semana, e o território é do lugar.
 */
export type Lugar = {
  dia: number;
  posicao: number;
  variantes: Saida[];
};

export const chaveDoLugar = (dia: number, posicao: number) => `${dia}-${posicao}`;

/**
 * Os lugares de um dia, na ordem das posições, só com as saídas em uso. Um dia
 * sem nenhuma saída cadastrada não tem lugar: não há o que dar a ninguém.
 */
export function lugaresDoDia(saidas: Saida[], dia: number): Lugar[] {
  const porPosicao = new Map<number, Saida[]>();
  for (const s of saidas) {
    if (s.dia_da_semana !== dia || !s.ativa) continue;
    porPosicao.set(s.posicao, [...(porPosicao.get(s.posicao) ?? []), s]);
  }
  return [...porPosicao.entries()]
    .sort(([a], [b]) => a - b)
    .map(([posicao, variantes]) => ({
      dia,
      posicao,
      variantes: [...variantes].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    }));
}

/** A saída aceita o território? Quem escolhe fora do que ela aceita só recebe um aviso. */
export function aceita(saida: Saida, territorioId: number): boolean {
  const naLista = saida.territorios.includes(territorioId);
  return saida.modo === "somente" ? naLista : !naLista;
}

/** "Terça", ou "Domingo 2" quando o dia tem mais de um lugar. */
export function nomeDoLugar(nomeDoDia: string, lugar: Lugar, lugaresDoDia: number) {
  return lugaresDoDia > 1 ? `${nomeDoDia} ${lugar.posicao}` : nomeDoDia;
}
