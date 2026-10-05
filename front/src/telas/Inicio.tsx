import { Link } from "react-router";
import { Cabecalho } from "../componentes/Cabecalho";
import botoes from "../estilos/botoes.module.css";
import lista from "./Irmas.module.css";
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
export function Inicio({
  nome,
  administrador = false,
}: {
  nome: string;
  administrador?: boolean;
}) {
  return (
    <>
      <Cabecalho titulo={`Olá, ${nome}.`} aba="Início" />

      <section className={estilo.cartao} aria-labelledby="por-onde-comecar">
        <h2 id="por-onde-comecar" className={estilo.tituloDoCartao}>
          Por onde começar
        </h2>
        <p className={estilo.apoio}>
          Registre as partes de uma reunião, ou veja as irmãs e os irmãos cadastrados.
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

      {/* O Cadastro de partes mora aqui, e não na barra (decisão do dono):
          é configuração de duas vezes por ano, e um quinto item não caberia
          a 320px. Quem só consulta também vê -- em modo de leitura. */}
      <section className={estilo.secao} aria-labelledby="cadastros">
        <h2 id="cadastros" className={estilo.tituloDaSecao}>
          Cadastros
        </h2>
        {/* A lista do Mii com um item só, e não um elemento novo. */}
        <ul className={lista.lista}>
          <li>
            <Link to="/partes" className={lista.linha}>
              <span className={lista.texto}>
                <span className={lista.nome}>Cadastro de partes</span>
                <span className={lista.papel}>
                  As partes da reunião e quem pode fazer cada uma
                </span>
              </span>
              <span className={lista.seta} aria-hidden="true">
                ›
              </span>
            </Link>
          </li>
          <li>
            <Link to="/mes" className={lista.linha}>
              <span className={lista.texto}>
                <span className={lista.nome}>Visão do mês</span>
                <span className={lista.papel}>As semanas do mês, lado a lado</span>
              </span>
              <span className={lista.seta} aria-hidden="true">
                ›
              </span>
            </Link>
          </li>
          <li>
            <Link to="/eventos" className={lista.linha}>
              <span className={lista.texto}>
                <span className={lista.nome}>Eventos</span>
                <span className={lista.papel}>
                  Reunião em outro dia, semana sem reunião, etiquetas
                </span>
              </span>
              <span className={lista.seta} aria-hidden="true">
                ›
              </span>
            </Link>
          </li>
          <li>
            <Link to="/territorio" className={lista.linha}>
              <span className={lista.texto}>
                <span className={lista.nome}>Território</span>
                <span className={lista.papel}>
                  Territórios, dirigentes e a preferência de cada dia
                </span>
              </span>
              <span className={lista.seta} aria-hidden="true">
                ›
              </span>
            </Link>
          </li>
          {administrador && (
            <li>
              <Link to="/usuarios" className={lista.linha}>
                <span className={lista.texto}>
                  <span className={lista.nome}>Usuários e convites</span>
                  <span className={lista.papel}>
                    Quem tem acesso ao Mii e os links de convite
                  </span>
                </span>
                <span className={lista.seta} aria-hidden="true">
                  ›
                </span>
              </Link>
            </li>
          )}
        </ul>
      </section>
    </>
  );
}
