import type { Grupo, TipoDeParte } from "./api/cliente";

/**
 * Os textos que mudam entre a aba Irmãs e a aba Irmãos.
 *
 * As telas são as mesmas -- lista, formulário, página --, e o que muda é
 * o plural, o gênero e o endereço. Juntar aqui é o que impede o tropeço
 * mais fácil de cometer ao reaproveitar uma tela com uma troca de rótulo
 * só: "8 ativas" na lista de irmãos, ou "Irmão Alfa cadastrada.".
 */
export type TextosDoGrupo = {
  titulo: string;
  /** O começo dos endereços: "/irmas" ou "/irmaos". */
  base: string;
  /** O endereço do cadastro, que concorda com o grupo: "nova" ou "novo". */
  novo: string;
  /** "Irmã" ou "Irmão", para o que vem antes de um nome ou de um verbo. */
  singular: string;
  ativas: (n: number) => string;
  cadastrar: string;
  buscar: string;
  nenhumaCadastrada: string;
  cadastreAPrimeira: string;
  naoCarregou: string;
  nenhumaEncontrada: string;
  encontradas: (n: number) => string;
  mostrarDesativadas: (n: number) => string;
  desativada: string;
  cadastrada: (nome: string) => string;
  salvas: (nome: string) => string;
  /** "Ela sai da escala…" ou "Ele sai da escala…". */
  sai: string;
  naoExiste: string;
};

export const TEXTOS: Record<Grupo, TextosDoGrupo> = {
  irma: {
    titulo: "Irmãs",
    base: "/irmas",
    novo: "/irmas/nova",
    singular: "Irmã",
    ativas: (n) => `${n} ${n === 1 ? "ativa" : "ativas"}`,
    cadastrar: "Cadastrar irmã",
    buscar: "Buscar irmã",
    nenhumaCadastrada: "Nenhuma irmã cadastrada ainda.",
    cadastreAPrimeira:
      "Cadastre a primeira para começar a registrar semanas. O botão está logo acima.",
    naoCarregou: "Não foi possível carregar as irmãs. Verifique a internet.",
    nenhumaEncontrada: "Nenhuma irmã encontrada.",
    encontradas: (n) =>
      n === 0 ? "Nenhuma encontrada" : `${n} ${n === 1 ? "encontrada" : "encontradas"}`,
    mostrarDesativadas: (n) => `Mostrar desativadas (${n})`,
    desativada: "Desativada",
    cadastrada: (nome) => `${nome} cadastrada.`,
    salvas: (nome) => `Alterações de ${nome} salvas.`,
    sai: "Ela sai da escala. O histórico continua guardado e dá para reativar depois.",
    naoExiste: "Esta irmã não existe mais.",
  },
  irmao: {
    titulo: "Irmãos",
    base: "/irmaos",
    novo: "/irmaos/novo",
    singular: "Irmão",
    ativas: (n) => `${n} ${n === 1 ? "ativo" : "ativos"}`,
    cadastrar: "Cadastrar irmão",
    buscar: "Buscar irmão",
    nenhumaCadastrada: "Nenhum irmão cadastrado ainda.",
    cadastreAPrimeira: "Cadastre o primeiro para que ele possa receber partes.",
    naoCarregou: "Não foi possível carregar os irmãos. Verifique a internet.",
    nenhumaEncontrada: "Nenhum irmão encontrado.",
    encontradas: (n) =>
      n === 0 ? "Nenhum encontrado" : `${n} ${n === 1 ? "encontrado" : "encontrados"}`,
    mostrarDesativadas: (n) => `Mostrar desativados (${n})`,
    desativada: "Desativado",
    cadastrada: (nome) => `${nome} cadastrado.`,
    salvas: (nome) => `Alterações de ${nome} salvas.`,
    sai: "Ele sai da escala. O histórico continua guardado e dá para reativar depois.",
    naoExiste: "Este irmão não existe mais.",
  },
};

/** Se a parte está ativa e é do grupo. */
export function abertaA(tipo: TipoDeParte, grupo: Grupo): boolean {
  return tipo.ativo && (grupo === "irma" ? tipo.para_irmas : tipo.para_irmaos);
}

/** As partes de uma fila dos irmãos, na ordem da lista. */
export type FilaDosIrmaos = { fila: number; partes: TipoDeParte[] };

/**
 * As filas dos irmãos com alguma parte ativa aberta a eles, na ordem da
 * primeira parte de cada uma. É uma caixa do formulário do irmão, e uma
 * linha da página dele: o que se marca junto se lê junto.
 */
export function filasDosIrmaos(tipos: TipoDeParte[]): FilaDosIrmaos[] {
  const filas: FilaDosIrmaos[] = [];
  for (const tipo of tipos) {
    if (!abertaA(tipo, "irmao")) continue;
    const fila = filas.find((f) => f.fila === tipo.fila);
    if (fila) fila.partes.push(tipo);
    else filas.push({ fila: tipo.fila, partes: [tipo] });
  }
  return filas;
}

/** "A", "A e B", "A, B e C": a lista de nomes como se fala. */
export function juntarNomes(nomes: string[]): string {
  if (nomes.length <= 1) return nomes.join("");
  return `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
}
