import { PAPEL_ADMINISTRADOR, PAPEL_TERRITORIO } from "./api/cliente";

/** O que cada papel quer dizer, nas palavras das telas. */
export const ROTULO_DO_PAPEL: Record<string, string> = {
  administrador: "Acesso a tudo",
  territorio: "Território: altera o campo, vê o resto",
  consulta: "Só consulta",
};

/** Os papéis, na ordem em que aparecem nas listas de escolha. */
export const PAPEIS = [PAPEL_ADMINISTRADOR, PAPEL_TERRITORIO, "consulta"];
