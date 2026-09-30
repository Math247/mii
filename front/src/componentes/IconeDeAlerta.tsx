/**
 * O círculo com "!": a forma da severidade "Regra forte cedeu" e dos
 * blocos de erro (docs/design-system.md). A forma muda junto com a cor
 * para a informação sobreviver a quem não distingue vermelho de âmbar;
 * mesmo assim, quem informa é o texto ao lado, e o ícone fica fora da
 * árvore de acessibilidade.
 */
export function IconeDeAlerta({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
      focusable="false"
      style={{ flex: "none" }}
    >
      <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M8 4.5v4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="8" cy="11.5" r="0.9" fill="currentColor" />
    </svg>
  );
}
