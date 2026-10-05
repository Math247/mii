import { useId } from "react";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import estilo from "./MultiSelecao.module.css";

export type Opcao = { valor: number; rotulo: string };

/**
 * Escolha de várias opções numa lista que abre e fecha, com o que foi
 * escolhido à vista, em etiquetas que se tiram uma a uma.
 *
 * É um `<details>` com caixas de seleção dentro: funciona sem JavaScript
 * para abrir, tem teclado e leitor de tela de graça, e não esconde as
 * caixas atrás de um controle inventado.
 *
 * Com `ordenado`, a ordem em que se marca é a ordem do resultado, e as
 * etiquetas ganham número: serve à preferência ("o primeiro é o mais
 * preferido"). Para reordenar, tira-se e marca-se de novo.
 */
export function MultiSelecao({
  rotulo,
  opcoes,
  selecionados,
  aoMudar,
  ordenado = false,
  desabilitado = false,
  vazio,
  apoio,
}: {
  rotulo: string;
  opcoes: Opcao[];
  selecionados: number[];
  aoMudar: (valores: number[]) => void;
  ordenado?: boolean;
  desabilitado?: boolean;
  vazio: string;
  apoio?: string;
}) {
  const id = useId();
  const porValor = new Map(opcoes.map((o) => [o.valor, o.rotulo]));

  function alternar(valor: number, marcado: boolean) {
    aoMudar(
      marcado ? [...selecionados, valor] : selecionados.filter((v) => v !== valor),
    );
  }

  return (
    <div className={campos.grupo}>
      <span className={campos.rotulo} id={`${id}-rotulo`}>
        {rotulo}
      </span>

      {selecionados.length === 0 ? (
        <p className={campos.apoio}>{vazio}</p>
      ) : (
        <ul className={estilo.etiquetas} aria-labelledby={`${id}-rotulo`}>
          {selecionados.map((valor, posicao) => {
            const nome = porValor.get(valor) ?? "?";
            return (
              <li key={valor} className={estilo.etiqueta}>
                <span>
                  {ordenado && <span className={estilo.numero}>{posicao + 1}º </span>}
                  {nome}
                </span>
                {!desabilitado && (
                  <button
                    type="button"
                    className={estilo.tirar}
                    onClick={() => alternar(valor, false)}
                  >
                    <span aria-hidden="true">×</span>
                    <span className={estilo.soLeitor}>Tirar {nome}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!desabilitado && (
        <details className={estilo.lista}>
          <summary className={`${botoes.botao} ${botoes.secundario}`}>
            Escolher
            <span className={estilo.soLeitor}> — {rotulo}</span>
          </summary>
          <fieldset className={estilo.opcoes}>
            <legend className={estilo.soLeitor}>{rotulo}</legend>
            {opcoes.map((o) => (
              <label key={o.valor} className={estilo.opcao}>
                <input
                  type="checkbox"
                  checked={selecionados.includes(o.valor)}
                  onChange={(e) => alternar(o.valor, e.target.checked)}
                />{" "}
                {o.rotulo}
              </label>
            ))}
            {opcoes.length === 0 && (
              <p className={campos.apoio}>Nada para escolher ainda.</p>
            )}
          </fieldset>
        </details>
      )}

      {apoio && <p className={campos.apoio}>{apoio}</p>}
    </div>
  );
}
