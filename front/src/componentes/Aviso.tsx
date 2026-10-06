import estilo from "./Aviso.module.css";

/**
 * O aviso de sucesso: "Irmã Gama cadastrada."
 *
 * **Fica** até a pessoa sair da tela, em vez de sumir em cinco segundos
 * como um *toast*. O usuário mensal pode ter desviado o olho para o
 * Hourglass justo nos cinco segundos em que o aviso existiu; um aviso que
 * espera é um aviso que é lido.
 *
 * `role="status"` anuncia sem interromper. O `data-foco-inicial` diz à
 * `Estrutura` que, nesta tela, o foco vai para o aviso e não para o
 * título: quem acabou de salvar quer saber se deu certo, e o leitor de
 * tela lê o aviso primeiro.
 */
export function Aviso({
  texto,
  ref,
  tipo = "sucesso",
  aoFechar,
}: {
  texto: string;
  ref?: React.Ref<HTMLDivElement>;
  /** `erro` vira `role="alert"` (interrompe) e leva a faixa vermelha. */
  tipo?: "sucesso" | "erro";
  /** Com isto, o aviso ganha um botão Fechar: serve às telas longas, em que o
   * aviso acompanha a rolagem e precisa poder sair da frente. */
  aoFechar?: () => void;
}) {
  // `ref` como propriedade comum, sem `forwardRef`: é assim desde o
  // React 19. Serve às telas em que o aviso aparece sem troca de tela --
  // Registrar semana, depois de salvar --, onde é a própria tela que
  // precisa levar o foco até ele.
  const erro = tipo === "erro";
  return (
    <div
      className={`${estilo.aviso} ${erro ? estilo.erro : ""}`}
      role={erro ? "alert" : "status"}
      tabIndex={-1}
      data-foco-inicial
      ref={ref}
    >
      <span className={estilo.visto} aria-hidden="true">
        {erro ? "!" : "✓"}
      </span>
      <p className={estilo.texto}>{texto}</p>
      {aoFechar && (
        <button type="button" className={estilo.fechar} onClick={aoFechar}>
          Fechar
        </button>
      )}
    </div>
  );
}
