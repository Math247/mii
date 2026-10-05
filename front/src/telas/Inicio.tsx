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
};

/**
 * O que o Mii faz, em atalhos: tudo que não cabe na barra de baixo do
 * celular mora aqui. Na tela larga, a coluna lateral já leva a vários
 * destes lugares, e o Início continua sendo o mapa completo.
 */
const SECOES: Secao[] = [
  {
    id: "reuniao",
    titulo: "Reunião",
    atalhos: [
      {
        para: "/semana",
        nome: "Registrar semana",
        apoio: "Monte as partes de uma reunião e grave a semana",
      },
      { para: "/mes", nome: "Visão do mês", apoio: "As semanas do mês, lado a lado" },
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
        apoio: "Territórios, dias de campo, dirigentes e preferências",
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
        nome: "Usuários e convites",
        apoio: "Quem tem acesso ao Mii e os links de convite",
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
}: {
  nome: string;
  administrador?: boolean;
}) {
  return (
    <>
      <Cabecalho titulo={`Olá, ${nome}.`} aba="Início" />

      {SECOES.filter((s) => administrador || !s.soAdministrador).map((secao) => (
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
