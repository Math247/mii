import botoes from "../estilos/botoes.module.css";
import estilo from "./BotaoOcupavel.module.css";

/**
 * Um botão que fica ocupado enquanto o pedido dele está no ar.
 *
 * Inerte com `aria-disabled`, e não `disabled`: com `disabled`, o botão
 * que tem o foco o perderia no instante do toque, e o foco cairia no topo
 * da página. Os dois rótulos ocupam o mesmo lugar, e o botão fica na
 * largura do maior, para não crescer ao mudar.
 */
export function BotaoOcupavel({
  rotulo,
  paraLeitor,
  rotuloOcupado,
  ocupado,
  inerte,
  aoTocar,
  descricao,
  className = `${botoes.botao} ${botoes.secundario}`,
}: {
  rotulo: string;
  /** Texto só para leitor de tela, depois do rótulo visível. */
  paraLeitor?: string;
  rotuloOcupado: string;
  ocupado: boolean;
  inerte: boolean;
  aoTocar: () => void;
  descricao?: string;
  /** O visual do botão; por padrão, o secundário. */
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`${className} ${estilo.ocupavel}`}
      aria-disabled={inerte || undefined}
      aria-busy={ocupado || undefined}
      aria-describedby={descricao}
      onClick={() => {
        if (!inerte) aoTocar();
      }}
    >
      <span className={estilo.rotulos}>
        <span className={ocupado ? estilo.escondido : undefined} aria-hidden={ocupado}>
          {rotulo}
          {/* O espaço fica fora do trecho escondido: o cálculo do nome
              acessível apara o texto de cada elemento, e um espaço no
              começo do trecho sumiria, colando "sugestãopara". */}
          {paraLeitor && (
            <>
              {" "}
              <span className={estilo.soLeitor}>{paraLeitor}</span>
            </>
          )}
        </span>
        <span className={ocupado ? undefined : estilo.escondido} aria-hidden={!ocupado}>
          {rotuloOcupado}
          {paraLeitor && (
            <>
              {" "}
              <span className={estilo.soLeitor}>{paraLeitor}</span>
            </>
          )}
        </span>
      </span>
    </button>
  );
}
