import { useEffect, useState } from "react";

/**
 * Se a tela tem pelo menos 64rem, o ponto em que o menu vira lateral.
 *
 * Existe para quem precisa desenhar **uma coisa ou outra**, e não as duas
 * escondendo uma por CSS -- como a fila do rodízio, que é painel ao lado
 * na tela larga e `<details>` no celular. Desenhar as duas faria o leitor
 * de tela ler a fila duas vezes.
 *
 * Sem `matchMedia` (o ambiente de teste não tem), a resposta é "não": o
 * celular é o ponto de partida do desenho.
 */
// O mesmo ponto do `@media (min-width: 64rem)` de Estrutura.module.css,
// onde o menu vira lateral e a coluna se alarga. Os dois andam juntos: se
// um mudar sozinho, a fila vira painel numa coluna estreita demais.
const CONSULTA = "(min-width: 64rem)";

export function useTelaLarga(): boolean {
  const [larga, setLarga] = useState(
    () =>
      typeof window.matchMedia === "function" && window.matchMedia(CONSULTA).matches,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const consulta = window.matchMedia(CONSULTA);
    const mudou = () => setLarga(consulta.matches);
    consulta.addEventListener("change", mudou);
    mudou();
    return () => consulta.removeEventListener("change", mudou);
  }, []);

  return larga;
}
