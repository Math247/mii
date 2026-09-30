/**
 * A busca por nome da lista de irmãs.
 *
 * O `Intl.Collator` do `ordenar.ts` sabe comparar "Inês" com "ines", mas
 * só compara o texto inteiro -- não diz se um pedaço está dentro do
 * outro. Para a busca, o caminho é outro: reduzir os dois lados à mesma
 * forma e procurar um dentro do outro.
 *
 * A redução decompõe cada letra acentuada em letra mais acento (a forma
 * NFD do Unicode: "ê" vira "e" seguido do circunflexo) e joga os acentos
 * fora. É por isso que "irma" encontra "Irmã" e "conceicao" encontra
 * "Conceição" -- quem digita no celular raramente acentua.
 */
function reduzir(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/\s+/g, " ")
    .trim();
}

/** Diz se o nome contém o termo buscado. Termo vazio encontra todos. */
export function nomeContem(nome: string, termo: string): boolean {
  return reduzir(nome).includes(reduzir(termo));
}
