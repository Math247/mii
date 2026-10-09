import type { ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router";
import estilo from "./Menu.module.css";

/**
 * O menu das seções.
 *
 * **É um só `<nav>`, e não dois.** No celular ele é a barra inferior; a
 * partir de 64rem, a coluna da esquerda. Quem decide é o CSS. Dois menus
 * -- um escondido em cada largura -- seriam dois lugares para esquecer de
 * atualizar o item ativo.
 *
 * O item ativo é marcado pelo `NavLink`, que põe `aria-current="page"` no
 * link sozinho. O CSS pendura os outros três sinais nesse atributo (cor,
 * peso e ícone preenchido), e isso é de propósito: o estilo não tem como
 * dizer "ativo" sem que o leitor de tela também diga.
 *
 * As subtelas pertencem à seção de onde vieram. `/irmas/12` mantém
 * **Irmãs** aceso porque o `NavLink` casa o começo do endereço; só o
 * Início precisa de `end`, senão casaria com tudo. O Cadastro de partes
 * (`/partes`) tem item só na coluna lateral (a barra de baixo comporta
 * cinco), e a visão do mês (`/mes`) acende Registrar semana, de que é aba.
 *
 * Irmãs e Irmãos são dois itens, lado a lado (decisão do dono). Os ícones
 * contam o que separa os dois grupos no Mii: duas pessoas, porque a irmã
 * faz em dupla; uma, porque o irmão faz sozinho.
 *
 * **Meu campo** (ADR 0018) aparece para quem dirige, seja qual for o papel:
 * na coluna lateral para quem vê o resto (no celular, pelo Início), e sozinho,
 * na barra, para o papel `dirigente`, que só tem essa tela.
 */

type Item = {
  para: string;
  rotulo: string;
  icone: ReactNode;
  /** Só na coluna lateral (tela larga): na barra de baixo não cabe. */
  soNaLateral?: boolean;
  /** Só para quem administra. */
  soAdministrador?: boolean;
  /** Só para quem dirige o campo. */
  soDirigente?: boolean;
  /** Da reunião: o papel `territorio` não a vê. */
  daReuniao?: boolean;
};

/*
 * Os ícones têm uma parte com a classe `preenche`, que o CSS pinta
 * quando o item está ativo. É o sinal que sobrevive à escala de cinza: a
 * forma muda de contorno para cheia.
 */
const ITENS: Item[] = [
  {
    para: "/",
    rotulo: "Início",
    icone: (
      <path
        className={estilo.preenche}
        d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"
      />
    ),
  },
  {
    para: "/irmas",
    daReuniao: true,
    rotulo: "Irmãs",
    icone: (
      <>
        <circle className={estilo.preenche} cx="9" cy="8" r="3.5" />
        <path
          className={estilo.preenche}
          d="M2.5 20c0-3.8 2.9-6.2 6.5-6.2s6.5 2.4 6.5 6.2z"
        />
        <circle cx="17" cy="8.5" r="2.5" />
        <path d="M17.5 13.9c2.4.4 4 2.4 4 5.6" />
      </>
    ),
  },
  {
    para: "/irmaos",
    daReuniao: true,
    rotulo: "Irmãos",
    icone: (
      <>
        <circle className={estilo.preenche} cx="12" cy="8" r="3.5" />
        <path
          className={estilo.preenche}
          d="M5.5 20c0-3.8 2.9-6.2 6.5-6.2s6.5 2.4 6.5 6.2z"
        />
      </>
    ),
  },
  {
    para: "/semana",
    daReuniao: true,
    rotulo: "Registrar semana",
    icone: (
      <>
        <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
        <path
          className={estilo.preenche}
          d="M3.5 7a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v3h-17z"
        />
        <path d="M8 3v4M16 3v4M12 12.5v5M9.5 15h5" />
      </>
    ),
  },
  {
    para: "/territorio",
    rotulo: "Território",
    icone: (
      <>
        <path
          className={estilo.preenche}
          d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"
        />
        <circle cx="12" cy="10" r="2.3" />
      </>
    ),
  },
  {
    para: "/meu-campo",
    rotulo: "Meu campo",
    soNaLateral: true,
    soDirigente: true,
    icone: (
      <>
        <path d="M6 21V3.5" />
        <path className={estilo.preenche} d="M6 4h11.5l-2.5 4 2.5 4H6z" />
      </>
    ),
  },
  {
    para: "/partes",
    daReuniao: true,
    rotulo: "Cadastro de partes",
    soNaLateral: true,
    icone: (
      <>
        <rect x="4" y="3.5" width="16" height="17" rx="2" />
        <path d="M8 8.5h8M8 12h8M8 15.5h5" />
      </>
    ),
  },
  {
    para: "/campo",
    rotulo: "Cadastro do campo",
    soNaLateral: true,
    icone: (
      <>
        <path d="M3.5 6.5 9 4l6 2.5 5.5-2.5v13L15 20l-6-2.5L3.5 20z" />
        <path d="M9 4v13.5M15 6.5V20" />
      </>
    ),
  },
  {
    para: "/eventos",
    daReuniao: true,
    rotulo: "Eventos",
    soNaLateral: true,
    icone: (
      <>
        <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
        <path d="M8 3v4M16 3v4M3.5 10h17" />
        <path
          className={estilo.preenche}
          d="m12 12.5 1.1 2.2 2.4.3-1.8 1.7.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.7 2.4-.3z"
        />
      </>
    ),
  },
  {
    para: "/usuarios",
    rotulo: "Usuários",
    soNaLateral: true,
    soAdministrador: true,
    icone: (
      <>
        <circle className={estilo.preenche} cx="9" cy="8" r="3.5" />
        <path
          className={estilo.preenche}
          d="M2.5 20c0-3.8 2.9-6.2 6.5-6.2s6.5 2.4 6.5 6.2z"
        />
        <path d="M18 8v6M15 11h6" />
      </>
    ),
  },
];

export function Menu({
  administrador = false,
  dirigente = false,
  soMeuCampo = false,
  soCampo = false,
}: {
  administrador?: boolean;
  /** A pessoa da conta dirige o campo. */
  dirigente?: boolean;
  /** O papel `dirigente`: o menu é só "Meu campo". */
  soMeuCampo?: boolean;
  /** O papel `territorio`: o menu não leva à reunião. */
  soCampo?: boolean;
}) {
  const itens = soMeuCampo
    ? ITENS.filter((item) => item.para === "/meu-campo").map((item) => ({
        ...item,
        soNaLateral: false,
      }))
    : ITENS.filter(
        (item) =>
          (administrador || !item.soAdministrador) &&
          (dirigente || !item.soDirigente) &&
          !(soCampo && item.daReuniao),
      );
  const { pathname } = useLocation();
  // A visão do mês é uma aba de Registrar semana: acende o mesmo item.
  const noMes = pathname === "/mes";
  return (
    <nav className={estilo.menu} aria-label="Seções">
      <ul className={estilo.itens}>
        {itens.map((item) => {
          const conteudo = (
            <>
              <span className={estilo.icone}>
                {/* Decorativo: o rótulo ao lado já diz tudo, e o leitor de
                    tela leria o ícone como "imagem" sem nome. */}
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  {item.icone}
                </svg>
              </span>
              <span>{item.rotulo}</span>
            </>
          );
          return (
            <li
              key={item.para}
              className={item.soNaLateral ? estilo.soLateral : undefined}
            >
              {item.para === "/semana" && noMes ? (
                <Link to="/semana" className={estilo.item} aria-current="page">
                  {conteudo}
                </Link>
              ) : (
                <NavLink to={item.para} end={item.para === "/"} className={estilo.item}>
                  {conteudo}
                </NavLink>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
