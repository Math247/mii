/**
 * As quadras de um território: a A, a B, a C... (o índice 0 é a A).
 *
 * Cada quadra está em um de três estados: **pendente** (não está em nenhuma
 * lista), **em parte** (o dirigente fez metade, por exemplo) ou **feita**. É o
 * que "Até onde foi feito" mostra, e o que a enquete do dirigente pergunta.
 */

export type EstadoDaQuadra = "pendente" | "em_parte" | "feita";

export function letraDaQuadra(indice: number): string {
  return String.fromCharCode(65 + indice);
}

/** O estado de cada quadra, na ordem. */
export function estadosDasQuadras(
  quadras: number,
  feitas: readonly number[],
  emParte: readonly number[],
): EstadoDaQuadra[] {
  return Array.from({ length: quadras }, (_, i) =>
    feitas.includes(i) ? "feita" : emParte.includes(i) ? "em_parte" : "pendente",
  );
}

/** As quadras de cada estado, como as duas listas que o servidor guarda. */
export function listasDeEstados(estados: readonly EstadoDaQuadra[]): {
  feitas: number[];
  emParte: number[];
} {
  const indices = (alvo: EstadoDaQuadra) =>
    estados.flatMap((e, i) => (e === alvo ? [i] : []));
  return { feitas: indices("feita"), emParte: indices("em_parte") };
}

/** "B", "B e C", "A, B e C". */
function juntar(letras: string[]): string {
  if (letras.length <= 1) return letras.join("");
  return `${letras.slice(0, -1).join(", ")} e ${letras[letras.length - 1]}`;
}

/**
 * Faltam quadras de verdade: alguma está em parte, ou algumas estão pendentes e
 * outras não. "Nenhuma feita" e "todas feitas" não contam: o primeiro ainda não
 * começou, e o segundo não tem o que faltar.
 */
export function faltamQuadras(
  quadras: number | undefined,
  feitas: readonly number[] = [],
  emParte: readonly number[] = [],
): boolean {
  if (quadras === undefined) return false;
  const estados = estadosDasQuadras(quadras, feitas, emParte);
  const pendentes = estados.filter((e) => e === "pendente").length;
  return estados.includes("em_parte") || (pendentes > 0 && pendentes < quadras);
}

/**
 * O resumo de "Até onde foi feito": "Quadra A em parte · Quadras B e C pendentes", ou
 * "Todas as quadras feitas". Vazio quando não há o que dizer: não se sabe
 * quantas quadras o território tem, ou ele tem uma só e nada foi feito dela.
 */
export function resumoDasQuadras(
  quadras: number | undefined,
  feitas: readonly number[] = [],
  emParte: readonly number[] = [],
): string | null {
  if (quadras === undefined) return null;
  const estados = estadosDasQuadras(quadras, feitas, emParte);
  const letras = (alvo: EstadoDaQuadra) =>
    estados.flatMap((e, i) => (e === alvo ? [letraDaQuadra(i)] : []));
  const parte = letras("em_parte");
  const pendentes = letras("pendente");
  if (parte.length === 0 && pendentes.length === 0) return "Todas as quadras feitas";
  // Nada feito não informa nada: a tela não mostra linha nenhuma.
  if (parte.length === 0 && pendentes.length === quadras) return null;
  const quadra = (alvo: string[], estado: string) =>
    `${alvo.length === 1 ? "Quadra" : "Quadras"} ${juntar(alvo)} ${estado}`;
  return [
    parte.length > 0 ? quadra(parte, "em parte") : null,
    pendentes.length > 0
      ? quadra(pendentes, pendentes.length === 1 ? "pendente" : "pendentes")
      : null,
  ]
    .filter((x): x is string => x !== null)
    .join(" · ");
}

/** Todas as quadras do território feitas: ele terminou, e não continua. */
export function todasAsQuadrasFeitas(
  quadras: number | undefined,
  feitas: readonly number[] = [],
): boolean {
  return (
    quadras !== undefined &&
    quadras > 0 &&
    estadosDasQuadras(quadras, feitas, []).every((e) => e === "feita")
  );
}
