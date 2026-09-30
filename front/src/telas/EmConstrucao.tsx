import { Cabecalho } from "../componentes/Cabecalho";
import estilo from "./telas.module.css";

/**
 * As seções que já têm lugar no menu mas ainda não têm conteúdo.
 *
 * Irmãs e Registrar semana dependem das tabelas de irmãs e designações,
 * que ainda não existem. Esta tela marca o lugar delas sem fingir: não há
 * lista de exemplo nem formulário que não salva. Um formulário que parece
 * funcionar e não grava nada é pior que tela nenhuma.
 */
export function EmConstrucao({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <>
      <Cabecalho titulo={titulo} />
      <section className={estilo.cartao}>
        <p className={estilo.apoio}>{texto}</p>
      </section>
    </>
  );
}
