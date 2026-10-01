/**
 * Ordenação de nomes como o português ordena.
 *
 * O `sort()` sem argumento compara códigos de caractere, e aí "Érica" vai
 * para depois de "Zilda", porque o `É` tem código maior que qualquer
 * letra sem acento. O `Intl.Collator` sabe que `É` é um `E`.
 *
 * `sensitivity: "base"` também ignora maiúsculas e acentos na comparação
 * de igualdade -- é o que o aviso de nome repetido usa para achar "Irmã
 * Alfa" quando alguém digita "irma alfa".
 */
const COMPARADOR = new Intl.Collator("pt-BR", { sensitivity: "base" });

export function ordenarPorNome<T extends { nome: string }>(lista: T[]): T[] {
  return [...lista].sort((a, b) => COMPARADOR.compare(a.nome, b.nome));
}

/**
 * O mesmo nome, quase como o servidor o grava: os espaços do meio contam
 * como um só (o `\s` do JavaScript inclui o espaço não separável), e o
 * acento escrito de outro jeito o `Intl.Collator` já trata como igual. Os
 * casos exóticos em que o `\s` e o `split()` do Python discordam só mudam
 * um aviso, e não o que é gravado.
 */
export function mesmoNome(a: string, b: string): boolean {
  const limpo = (nome: string) => nome.trim().replace(/\s+/g, " ");
  return COMPARADOR.compare(limpo(a), limpo(b)) === 0;
}
