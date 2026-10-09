import { Link } from "react-router";
import { Cabecalho } from "../componentes/Cabecalho";
import lista from "./Irmas.module.css";
import estilo from "./telas.module.css";

type Atalho = { para: string; nome: string; apoio: string };
type Secao = {
  id: string;
  titulo: string;
  atalhos: Atalho[];
  soAdministrador?: boolean;
  soDirigente?: boolean;
  daReuniao?: boolean;
};

/**
 * O que o Mii faz, em atalhos: tudo que não cabe na barra de baixo do
 * celular mora aqui. Na tela larga, a coluna lateral já leva a vários
 * destes lugares, e o Início continua sendo o mapa completo.
 */
const SECOES: Secao[] = [
  {
    id: "meu-campo",
    titulo: "Meu campo",
    soDirigente: true,
    atalhos: [
      {
        para: "/meu-campo",
        nome: "Meu campo",
        apoio: "As saídas que você dirige nesta semana e na seguinte",
      },
    ],
  },
  {
    id: "reuniao",
    titulo: "Reunião",
    daReuniao: true,
    atalhos: [
      {
        para: "/semana",
        nome: "Registrar semana",
        apoio: "Monte as partes de uma reunião; a aba Mês mostra o mês inteiro",
      },
      {
        para: "/eventos",
        nome: "Eventos",
        apoio: "Reunião em outro dia, semana sem reunião, etiquetas",
      },
      {
        para: "/partes",
        nome: "Cadastro de partes",
        apoio: "As partes da reunião e quem pode fazer cada uma",
      },
    ],
  },
  {
    id: "campo",
    titulo: "Campo",
    atalhos: [
      {
        para: "/territorio",
        nome: "Território",
        apoio: "A semana do campo, a fila, o relatório e o calendário",
      },
      {
        // Na tela larga ele está na coluna lateral; no celular, que só tem a
        // barra de baixo, este atalho é o único caminho.
        para: "/campo",
        nome: "Cadastro do campo",
        apoio: "Territórios, dias de campo, saídas, dirigentes fixos e campanha",
      },
    ],
  },
  {
    id: "administracao",
    titulo: "Administração",
    soAdministrador: true,
    atalhos: [
      {
        para: "/usuarios",
        nome: "Usuários",
        apoio:
          "Quem tem acesso ao Mii e com que papel; o convite fica na página da pessoa",
      },
    ],
  },
];

/**
 * O Início: o mapa do Mii. O título cumprimenta pelo nome, e a aba da
 * janela diz só "Início".
 */
export function Inicio({
  nome,
  administrador = false,
  dirigente = false,
  soCampo = false,
}: {
  nome: string;
  administrador?: boolean;
  /** A pessoa da conta dirige o campo: "Meu campo" vem primeiro. */
  dirigente?: boolean;
  /** O papel `territorio`: sem a reunião. */
  soCampo?: boolean;
}) {
  return (
    <>
      <Cabecalho titulo={`Olá, ${nome}.`} aba="Início" />

      {SECOES.filter(
        (s) =>
          (administrador || !s.soAdministrador) &&
          (dirigente || !s.soDirigente) &&
          !(soCampo && s.daReuniao),
      ).map((secao) => (
        <section key={secao.id} className={estilo.secao} aria-labelledby={secao.id}>
          <h2 id={secao.id} className={estilo.tituloDaSecao}>
            {secao.titulo}
          </h2>
          <ul className={lista.lista}>
            {secao.atalhos.map((a) => (
              <li key={a.para}>
                <Link to={a.para} className={lista.linha}>
                  <span className={lista.texto}>
                    <span className={lista.nome}>{a.nome}</span>
                    <span className={lista.papel}>{a.apoio}</span>
                  </span>
                  <span className={lista.seta} aria-hidden="true">
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
