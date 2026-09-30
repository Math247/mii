import type { ReactNode } from "react";
import estilo from "../estilos/formulario.module.css";

/**
 * Uma caixa de seleção com rótulo.
 *
 * O `<input type="checkbox">` nativo continua sendo o controle: é ele que
 * recebe o foco, o espaço do teclado e o toque, e é ele que o leitor de
 * tela anuncia. A caixa desenhada só acompanha. Trocar o nativo por uma
 * `<div>` clicável exigiria refazer à mão tudo isso -- e o que se esquece
 * de refazer é justamente o que alguém precisava.
 */
export function Caixa({
  marcada,
  aoMudar,
  children,
  descritaPor,
}: {
  marcada: boolean;
  aoMudar: (marcada: boolean) => void;
  children: ReactNode;
  descritaPor?: string;
}) {
  return (
    <label className={estilo.opcao}>
      <input
        type="checkbox"
        checked={marcada}
        onChange={(evento) => aoMudar(evento.target.checked)}
        aria-describedby={descritaPor}
      />
      <span className={estilo.caixa}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      {children}
    </label>
  );
}
