import {
  PAPEL_ADMINISTRADOR,
  PAPEL_DIRIGENTE,
  PAPEL_TERRITORIO,
  type Pessoa,
} from "./api/cliente";

/** O que cada papel quer dizer, nas palavras das telas. */
export const ROTULO_DO_PAPEL: Record<string, string> = {
  administrador: "Acesso a tudo",
  territorio: "Território: altera o campo, vê o resto",
  consulta: "Só consulta",
  dirigente: "Dirigente: só vê o próprio campo",
};

/** Os papéis, na ordem em que aparecem nas listas de escolha. */
export const PAPEIS = [
  PAPEL_ADMINISTRADOR,
  PAPEL_TERRITORIO,
  "consulta",
  PAPEL_DIRIGENTE,
];

/**
 * Os papéis que se podem dar a uma pessoa. O de dirigente só a quem dirige o
 * campo (ou é o superintendente): a conta não veria nada. O servidor recusa
 * do mesmo jeito; aqui é para não oferecer o que termina em erro.
 */
export function papeisPara(pessoa: Pessoa | undefined): string[] {
  const dirige = pessoa?.dirigente === true || pessoa?.superintendente === true;
  return PAPEIS.filter((p) => p !== PAPEL_DIRIGENTE || dirige);
}
