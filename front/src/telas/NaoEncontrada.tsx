import { Link } from "react-router";
import { Cabecalho } from "../componentes/Cabecalho";
import botoes from "../estilos/botoes.module.css";
import estilo from "./telas.module.css";

/**
 * Endereço que não existe.
 *
 * Com cada tela tendo endereço próprio, alguém vai digitar errado, abrir
 * um favorito antigo ou chegar por um link quebrado. Sem esta rota, a
 * moldura apareceria com o miolo vazio, e a pessoa não saberia se o
 * sistema quebrou.
 */
export function NaoEncontrada() {
  return (
    <>
      <Cabecalho titulo="Página não encontrada" />
      <section className={estilo.cartao}>
        <p className={estilo.apoio}>
          Este endereço não existe no Mii. Pode ter sido digitado errado, ou ser de um
          favorito antigo.
        </p>
        <div className={botoes.acoes}>
          <Link to="/" className={`${botoes.botao} ${botoes.primario}`}>
            Ir para o Início
          </Link>
        </div>
      </section>
    </>
  );
}
