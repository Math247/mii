import { useEffect } from "react";
import estilo from "./Cabecalho.module.css";

/**
 * O título de cada tela.
 *
 * Toda tela começa por ele, e ele cuida de duas coisas que nenhuma tela
 * deveria ter que lembrar sozinha:
 *
 * - **O `<h1>` é focável por código** (`tabIndex={-1}`), sem entrar na
 *   ordem do Tab. É para ele que a `Estrutura` leva o foco a cada troca
 *   de tela.
 * - **O título da aba acompanha a tela**: "Irmãs · Mii". É o que aparece
 *   na lista de abas e no histórico, e o que o leitor de tela lê
 *   primeiro. Quase sempre é o próprio `titulo`; `aba` existe para quando
 *   o `<h1>` fala com a pessoa ("Olá, Fulana.") e a aba precisa dizer o
 *   lugar ("Início").
 */
export function Cabecalho({
  titulo,
  apoio,
  aba = titulo,
}: {
  titulo: string;
  apoio?: string;
  aba?: string;
}) {
  useEffect(() => {
    document.title = `${aba} · Mii`;
  }, [aba]);

  return (
    <div className={estilo.cabeca}>
      <h1 className={estilo.titulo} tabIndex={-1}>
        {titulo}
      </h1>
      {apoio && <p className={estilo.apoio}>{apoio}</p>}
    </div>
  );
}
