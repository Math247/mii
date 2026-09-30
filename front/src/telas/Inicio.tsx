import { Link } from "react-router";
import { Cabecalho } from "../componentes/Cabecalho";
import botoes from "../estilos/botoes.module.css";
import estilo from "./telas.module.css";

/**
 * O Início.
 *
 * O conteúdo do painel ainda não foi decidido, e ele não inventa métricas
 * para se encher. O que tem é o cartão "Por onde começar", que repete em
 * frases os destinos que o menu já mostra: o menu diz que Registrar
 * semana existe; o cartão diz que é por ali que se começa. Quando o
 * painel de verdade existir, o cartão sai.
 *
 * O título da aba é "Início", mas o `<h1>` cumprimenta pelo nome. Os dois
 * não precisam ser iguais: a aba identifica o lugar, o título fala com
 * quem chegou.
 */
export function Inicio({ nome }: { nome: string }) {
  return (
    <>
      <Cabecalho titulo={`Olá, ${nome}.`} aba="Início" />

      <section className={estilo.cartao} aria-labelledby="por-onde-comecar">
        <h2 id="por-onde-comecar" className={estilo.tituloDoCartao}>
          Por onde começar
        </h2>
        <p className={estilo.apoio}>
          Registre as partes de uma reunião, ou veja as irmãs cadastradas.
        </p>
        <div className={botoes.acoes}>
          <Link to="/semana" className={`${botoes.botao} ${botoes.primario}`}>
            Registrar semana
          </Link>
          <Link to="/irmas" className={`${botoes.botao} ${botoes.secundario}`}>
            Ver irmãs
          </Link>
        </div>
      </section>
    </>
  );
}
