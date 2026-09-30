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

export function mesmoNome(a: string, b: string): boolean {
  return COMPARADOR.compare(a.trim(), b.trim()) === 0;
}
