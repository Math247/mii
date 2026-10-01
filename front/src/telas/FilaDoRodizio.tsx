import { useEffect, useId, useRef } from "react";
import type { Pessoa, PosicaoNaFila } from "../api/cliente";
import { IconeDeAlerta } from "../componentes/IconeDeAlerta";
import { dataDaFila } from "../datas";
import botoes from "../estilos/botoes.module.css";
import estilo from "./FilaDoRodizio.module.css";

/**
 * O que se sabe da fila neste momento.
 *
 * `atualizando` é a fila que já está na tela enquanto a nova não chega --
 * depois de salvar, ou de trocar a data. Ela fica visível, sem esqueleto:
 * trocar 44 linhas por esqueleto e de volta por uma fração de segundo
 * seria um pisca que não informa nada.
 */
export type EstadoDaFila =
  | { nome: "carregando" }
  | { nome: "erro"; ao: "carregar" | "atualizar" }
  | { nome: "pronta"; fila: PosicaoNaFila[]; atualizando: boolean };

const APOIO =
  "Quem nunca fez vem primeiro; depois, quem fez há mais tempo. No empate, ordem alfabética.";
// A data começa vazia em toda visita. Sem esta frase, quem abre a fila
// antes da data concluiria que ninguém está ausente.
const SEM_DATA = " Com a data escolhida, a fila mostra também quem está ausente nela.";
const EMPATE =
  " Ainda não há semana registrada, então todas estão empatadas. A fila se ordena conforme as semanas forem salvas.";

/**
 * A fila do rodízio, dentro de Registrar semana.
 *
 * A informação fica onde a decisão é tomada: o dono escolhe as duplas
 * olhando a fila. Na tela larga ela é um painel ao lado do formulário;
 * no celular, um `<details>` recolhido antes das partes -- aberta, uma
 * lista de 44 linhas empurraria a Parte 1 para três telas abaixo.
 *
 * É **uma** lista, desenhada num lugar ou no outro, e não duas com uma
 * escondida: o leitor de tela a leria duas vezes.
 *
 * A fila é apoio, não condição. Se ela falhar, o formulário continua
 * funcionando, e o erro não rouba o foco de quem está no meio da Parte 2.
 */
export function FilaDoRodizio({
  estado,
  porId,
  larga,
  comData,
  anoAtual,
  aoTentarDeNovo,
}: {
  estado: EstadoDaFila;
  porId: Map<number, Pessoa>;
  larga: boolean;
  /** Se há data da reunião: sem ela, a fila não sabe quem está ausente. */
  comData: boolean;
  anoAtual: number;
  aoTentarDeNovo: () => void;
}) {
  const idTitulo = useId();
  const lista = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const tentou = useRef(false);

  // "Tentar de novo" troca o bloco de erro pelo esqueleto, e o botão que
  // tinha o foco deixa de existir -- foco perdido volta ao topo da
  // página. Quando a resposta chega, o foco vai para o que a substituiu:
  // a lista, se deu certo; o botão novo, se falhou outra vez.
  //
  // A marca da tentativa se apaga nos dois casos. Se ficasse ligada
  // depois de uma falha, a próxima vez que a fila chegasse -- numa troca
  // de data, por exemplo -- roubaria o foco de quem está preenchendo.
  useEffect(() => {
    if (!tentou.current) return;
    if (estado.nome === "pronta") {
      tentou.current = false;
      lista.current?.focus();
    } else if (estado.nome === "erro") {
      tentou.current = false;
      botao.current?.focus();
    }
  }, [estado.nome]);

  function tentarDeNovo() {
    tentou.current = true;
    aoTentarDeNovo();
  }

  const empatadas =
    estado.nome === "pronta" &&
    estado.fila.length > 0 &&
    estado.fila.every((p) => p.ultima === null);

  const apoio = (
    <p className={estilo.apoio}>
      {APOIO}
      {empatadas && EMPATE}
      {!comData && SEM_DATA}
    </p>
  );

  const corpo = (
    <div
      ref={lista}
      className={larga ? estilo.rolagem : estilo.corpo}
      // Na tela larga a lista rola dentro do painel, e quem não usa
      // mouse precisa poder focá-la para rolar pelo teclado. No celular
      // ela não rola; o -1 só serve para receber o foco depois de
      // "Tentar de novo".
      tabIndex={larga ? 0 : -1}
      aria-busy={
        estado.nome === "carregando" || (estado.nome === "pronta" && estado.atualizando)
          ? true
          : undefined
      }
    >
      {estado.nome === "carregando" && <Esqueleto />}

      {estado.nome === "erro" && (
        // Sem role="alert": a fila é apoio, e interromper o leitor de
        // tela no meio de uma parte por causa dela seria desproporcional.
        <div className={estilo.erro}>
          <p className={estilo.textoDoErro}>
            <IconeDeAlerta className={estilo.iconeDoErro} />
            {estado.ao === "carregar"
              ? "Não foi possível carregar a fila."
              : "Não foi possível atualizar a fila."}{" "}
            Você pode registrar a semana mesmo assim.
          </p>
          <button
            ref={botao}
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={tentarDeNovo}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {estado.nome === "pronta" && (
        // O `role` explícito porque o Safari tira a semântica de lista de
        // quem tem `list-style: none`.
        // biome-ignore lint/a11y/noRedundantRoles: o Safari precisa dele
        <ol role="list" className={estilo.lista}>
          {estado.fila.map((posicao) => {
            const pessoa = porId.get(posicao.pessoa_id);
            if (!pessoa) return null;
            return (
              <Linha
                key={posicao.pessoa_id}
                posicao={posicao}
                pessoa={pessoa}
                anoAtual={anoAtual}
                comData={comData}
              />
            );
          })}
        </ol>
      )}
    </div>
  );

  if (larga) {
    return (
      <aside className={estilo.painel} aria-labelledby={idTitulo}>
        {/* "das irmãs": com partes de irmão na mesma tela, "Fila do rodízio"
            prometeria todo mundo, e o dono procuraria um irmão nela. */}
        <h2 id={idTitulo} className={estilo.titulo}>
          Fila das irmãs
        </h2>
        {apoio}
        {corpo}
      </aside>
    );
  }

  return (
    <details className={estilo.recolhida}>
      {/* O texto não muda ao abrir: o leitor de tela já anuncia
          "recolhido" e "expandido" sozinho. */}
      <summary>
        Ver a fila das irmãs{estado.nome === "erro" && " (não carregou)"}
      </summary>
      {apoio}
      {corpo}
    </details>
  );
}

function Linha({
  posicao,
  pessoa,
  anoAtual,
  comData,
}: {
  posicao: PosicaoNaFila;
  pessoa: Pessoa;
  anoAtual: number;
  comData: boolean;
}) {
  const { ultima } = posicao;
  return (
    <li className={estilo.linha}>
      <span className={estilo.posicao}>{posicao.posicao}º</span>
      <span className={estilo.texto}>
        <span className={estilo.nome}>{pessoa.nome}</span>
        {/* Neutra, e antes de "Só ajudante", na mesma ordem da seleção. A
            linha não esmaece: ela pode ser escolhida, e a etiqueta diz
            tudo. */}
        {comData && posicao.ausente_ate && (
          <span className={estilo.etiqueta}>
            Ausente até {dataDaFila(posicao.ausente_ate, anoAtual)}
          </span>
        )}
        {pessoa.so_ajudante && <span className={estilo.etiqueta}>Só ajudante</span>}
        {/* O que se vê é "07/10 · principal"; o que se ouve é "última
            parte em 07/10, como principal". Fora do contexto visual,
            "07/10 principal" é um enigma. */}
        <span className={estilo.ultima}>
          {ultima ? (
            <>
              <span className={estilo.soLeitor}>última parte em </span>
              {dataDaFila(ultima.data, anoAtual)}
              <span aria-hidden="true"> · </span>
              <span className={estilo.soLeitor}>, como </span>
              {ultima.papel}
            </>
          ) : (
            "nunca fez"
          )}
        </span>
      </span>
    </li>
  );
}

/** Seis linhas no formato das reais, para a lista não pular quando chegar. */
function Esqueleto() {
  return (
    <>
      <p className={estilo.soLeitor}>Carregando a fila…</p>
      <ul className={estilo.lista} aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: linhas fixas e idênticas
          <li key={i} className={`${estilo.linha} ${estilo.esqueleto}`}>
            <span className={estilo.barra} style={{ width: "2ch" }} />
            <span className={estilo.barra} style={{ width: "55%" }} />
          </li>
        ))}
      </ul>
    </>
  );
}
