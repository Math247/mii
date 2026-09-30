/**
 * Os ícones das outras duas severidades da etiqueta (docs/design-system.md,
 * "As três severidades"). O círculo da regra forte é o `IconeDeAlerta`.
 *
 * A forma muda junto com a cor para a informação sobreviver a quem não
 * distingue as cores e ao print em preto e branco. Quem informa continua
 * sendo o texto ao lado: os ícones ficam fora da árvore de acessibilidade.
 */

// O `aria-hidden` fica escrito em cada `<svg>`, e não aqui: espalhado,
// ele valeria do mesmo jeito, mas a verificação do Biome não o enxerga e
// acusa um ícone sem texto alternativo.
const comum = {
  viewBox: "0 0 16 16",
  width: "16",
  height: "16",
  focusable: false,
  style: { flex: "none" },
} as const;

/** Triângulo com "!": "Preferência cedeu". */
export function IconeDeAtencao() {
  return (
    <svg {...comum} aria-hidden="true">
      <path
        d="M8 1.75 14.75 13.5H1.25Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M8 6v3.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="8" cy="11.5" r="0.9" fill="currentColor" />
    </svg>
  );
}

/** Lápis: "Escolha manual". */
export function IconeDeLapis() {
  return (
    <svg {...comum} aria-hidden="true">
      <path
        d="M10.75 2.25 13.75 5.25 5.5 13.5H2.5V10.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M9.25 3.75 12.25 6.75" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
