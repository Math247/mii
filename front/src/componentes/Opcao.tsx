import type { ReactNode } from "react";
import estilo from "../estilos/formulario.module.css";

/**
 * Um botão de opção com rótulo, no desenho da `Caixa`.
 *
 * O `<input type="radio">` nativo continua sendo o controle, pelo mesmo
 * motivo da caixa: é ele que recebe o foco e responde às setas do teclado
 * dentro do grupo -- comportamento nativo, que não se refaz à mão.
 */
export function Opcao({
  nome,
  marcada,
  aoMarcar,
  children,
  descritaPor,
  id,
}: {
  /** O `name` do grupo: é ele que faz as setas andarem entre as opções. */
  nome: string;
  marcada: boolean;
  aoMarcar: () => void;
  children: ReactNode;
  descritaPor?: string;
  /** Para o foco chegar a esta opção pelo id, como chega aos campos. */
  id?: string;
}) {
  return (
    <label className={estilo.opcao}>
      <input
        type="radio"
        id={id}
        name={nome}
        checked={marcada}
        onChange={aoMarcar}
        aria-describedby={descritaPor}
      />
      <span className={estilo.bolinha} />
      {children}
    </label>
  );
}
