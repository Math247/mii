import { useEffect, useId, useRef } from "react";
import type { FilaDosIrmaos, Pessoa, PosicaoNaFila, TipoDeParte } from "../api/cliente";
import { IconeDeAlerta } from "../componentes/IconeDeAlerta";
import { dataDaFila, partesNoMes } from "../datas";
import botoes from "../estilos/botoes.module.css";
import { juntarNomes } from "../grupos";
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

/** As filas dos irmãos: as mesmas três situações da das irmãs. */
export type EstadoDasFilasDosIrmaos =
  | { nome: "carregando" }
  | { nome: "erro" }
  // `atualizando`: as filas da data anterior ficam na tela, marcadas, até as
  // da nova chegarem -- as posições e as ausências são da data.
  | { nome: "pronta"; filas: FilaDosIrmaos[]; atualizando: boolean };

const APOIO =
  "Quem nunca fez vem primeiro; depois, quem fez há mais tempo. No empate, ordem alfabética.";
// A data começa vazia em toda visita. Sem esta frase, quem abre a fila
// antes da data concluiria que ninguém está ausente.
const SEM_DATA =
  " Com a data escolhida, a fila mostra também quem está ausente nela e quem já tem parte no mesmo mês.";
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
  irmaos = null,
  noMes,
}: {
  estado: EstadoDaFila;
  /**
   * As filas dos irmãos, quando há parte ativa aberta a irmãos. Sem elas, o
   * painel é só o das irmãs: uma seção "Filas dos irmãos" vazia, numa
   * congregação sem parte de irmão, seria uma promessa sem conteúdo.
   */
  irmaos?: { estado: EstadoDasFilasDosIrmaos; tipos: TipoDeParte[] } | null;
  /** Quem já tem parte em outro dia do mês da reunião, com os dias. */
  noMes?: Map<number, string[]>;
  porId: Map<number, Pessoa>;
  larga: boolean;
  /** Se há data da reunião: sem ela, a fila não sabe quem está ausente. */
  comData: boolean;
  anoAtual: number;
  aoTentarDeNovo: () => void;
}) {
  const idTitulo = useId();
  // O mesmo `name` faz das duas seções um acordeão exclusivo, nativo: abrir
  // uma fecha a outra, sem JavaScript. Num navegador que não o conheça, as
  // duas funcionam soltas, e nada some.
  const grupo = useId();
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
                noMes={noMes?.get(posicao.pessoa_id)}
              />
            );
          })}
        </ol>
      )}
    </div>
  );

  // Sem filas de irmãos, o painel é o da Parte 21, igual.
  if (!irmaos) {
    if (larga) {
      return (
        <aside className={estilo.painel} aria-labelledby={idTitulo}>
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

  const falhou = irmaos.estado.nome === "erro";
  const secaoDosIrmaos = (
    <FilasDosIrmaos
      estado={irmaos.estado}
      tipos={irmaos.tipos}
      porId={porId}
      larga={larga}
      comData={comData}
      anoAtual={anoAtual}
      noMes={noMes}
      aoTentarDeNovo={aoTentarDeNovo}
    />
  );

  // Na tela larga as duas filas ficam lado a lado, as duas à vista; só as
  // linhas rolam. Se o painel não tiver largura para duas colunas, elas se
  // empilham (o CSS decide). No celular, continuam duas dobras.
  if (larga) {
    return (
      <aside
        className={`${estilo.painel} ${estilo.comIrmaos}`}
        aria-labelledby={idTitulo}
      >
        <h2 id={idTitulo} className={estilo.titulo}>
          Filas do rodízio
        </h2>
        <div className={estilo.lado}>
          <section className={estilo.colunaDaFila}>
            <h3 className={estilo.subtitulo}>Fila das irmãs</h3>
            {apoio}
            {corpo}
          </section>
          <section className={estilo.colunaDaFila}>
            <h3 className={estilo.subtitulo}>
              Filas dos irmãos{falhou && " (não carregou)"}
            </h3>
            {secaoDosIrmaos}
          </section>
        </div>
      </aside>
    );
  }

  return (
    <div className={estilo.cartaoDasFilas}>
      <details name={grupo} className={estilo.dobra}>
        <summary>
          Ver a fila das irmãs{estado.nome === "erro" && " (não carregou)"}
        </summary>
        {apoio}
        {corpo}
      </details>
      <details name={grupo} className={estilo.dobra}>
        <summary>Ver as filas dos irmãos{falhou && " (não carregou)"}</summary>
        {secaoDosIrmaos}
      </details>
    </div>
  );
}

/** Quando o dia da reunião cai num mês em que a pessoa já tem parte. */
function MarcaDoMes({ dias, anoAtual }: { dias: string[]; anoAtual: number }) {
  return <span className={estilo.etiqueta}>Já tem {partesNoMes(dias, anoAtual)}</span>;
}

/**
 * As filas dos irmãos, uma por fila do cadastro, com o nome das partes dela.
 * Cada irmão aparece só nas filas que faz, com a última parte **daquela
 * fila**: o Irmão Alfa pode ter feito o Discurso semana passada e ser "1º,
 * nunca fez" na da Leitura -- as filas não se misturam.
 */
function FilasDosIrmaos({
  estado,
  tipos,
  porId,
  larga,
  comData,
  anoAtual,
  noMes,
  aoTentarDeNovo,
}: {
  estado: EstadoDasFilasDosIrmaos;
  tipos: TipoDeParte[];
  porId: Map<number, Pessoa>;
  larga: boolean;
  comData: boolean;
  anoAtual: number;
  noMes?: Map<number, string[]>;
  aoTentarDeNovo: () => void;
}) {
  const idBase = useId();
  const area = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const tentou = useRef(false);

  // O mesmo cuidado da fila das irmãs: "Tentar de novo" desmonta o bloco de
  // erro, e o foco que estava no botão iria para o topo da página. Quando a
  // resposta chega, vai para o que o substituiu.
  useEffect(() => {
    if (!tentou.current) return;
    if (estado.nome === "pronta") {
      tentou.current = false;
      area.current?.focus();
    } else if (estado.nome === "erro") {
      tentou.current = false;
      botao.current?.focus();
    }
  }, [estado.nome]);

  const nomeDe = (id: number) => tipos.find((t) => t.id === id)?.nome ?? "";
  // "Discurso" é o nome atual da parte que não é a primeira: se for
  // renomeada, a frase acompanha.
  const discurso = tipos.find((t) => t.para_irmaos && !t.primeira && t.ativo)?.nome;
  const haIrmaoAtivo = [...porId.values()].some((p) => p.grupo === "irmao" && p.ativa);
  const apoio = (
    <p className={estilo.apoio}>
      Cada fila anda sozinha: uma parte numa não muda o lugar na outra. Quem nunca fez
      vem primeiro; depois, quem fez há mais tempo. No empate, ordem alfabética. Ninguém
      faz duas partes no mesmo mês
      {discurso
        ? `, e o ${discurso} vem antes: quem está no topo das duas fica com ele`
        : ""}
      .{!comData && SEM_DATA}
    </p>
  );
  return (
    <>
      {apoio}
      <div
        ref={area}
        className={larga ? estilo.rolagem : estilo.corpo}
        // Na tela larga a lista rola, e quem não usa mouse precisa poder
        // focá-la; no celular o -1 só serve para receber o foco depois de
        // "Tentar de novo".
        tabIndex={larga ? 0 : -1}
        aria-busy={
          estado.nome === "carregando" ||
          (estado.nome === "pronta" && estado.atualizando)
            ? true
            : undefined
        }
      >
        {estado.nome === "carregando" && (
          <Esqueleto texto="Carregando as filas dos irmãos…" linhas={3} />
        )}
        {estado.nome === "erro" && (
          <div className={estilo.erro}>
            <p className={estilo.textoDoErro}>
              <IconeDeAlerta className={estilo.iconeDoErro} />
              Não foi possível carregar as filas dos irmãos. Você pode registrar a
              semana mesmo assim.
            </p>
            <button
              ref={botao}
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => {
                tentou.current = true;
                aoTentarDeNovo();
              }}
            >
              Tentar de novo
            </button>
          </div>
        )}
        {estado.nome === "pronta" && !haIrmaoAtivo && (
          <p className={estilo.apoio}>
            Nenhum irmão ativo. Os irmãos se cadastram em Irmãos.
          </p>
        )}
        {estado.nome === "pronta" &&
          haIrmaoAtivo &&
          estado.filas.map((fila) => {
            const so = fila.tipos.length === 1;
            const idTitulo = `${idBase}-fila-${fila.fila}`;
            const empatados =
              fila.pessoas.length > 0 && fila.pessoas.every((p) => p.ultima === null);
            const titulo = juntarNomes(fila.tipos.map(nomeDe));
            return (
              <section key={fila.fila} className={estilo.filaDeIrmaos}>
                {/* Título de nível 3 só na tela larga, onde há um <h2> acima.
                    No celular não há, e o <h4> pularia um nível: texto comum,
                    com a lista apontando para ele. */}
                {larga ? (
                  <h4 id={idTitulo} className={estilo.tituloDaFila}>
                    {titulo}
                  </h4>
                ) : (
                  <p id={idTitulo} className={estilo.tituloDaFila}>
                    {titulo}
                  </p>
                )}
                {fila.pessoas.length === 0 && (
                  <p className={estilo.apoio}>
                    Nenhum irmão faz esta parte ainda. As partes de cada irmão se marcam
                    em Irmãos.
                  </p>
                )}
                {empatados && (
                  <p className={estilo.apoio}>
                    Ainda não há parte registrada nesta fila, então todos estão
                    empatados. Ela se ordena conforme as semanas forem salvas.
                  </p>
                )}
                {fila.pessoas.length > 0 && (
                  // biome-ignore lint/a11y/noRedundantRoles: o Safari precisa dele
                  <ol role="list" aria-labelledby={idTitulo} className={estilo.lista}>
                    {fila.pessoas.map((posicao) => {
                      const pessoa = porId.get(posicao.pessoa_id);
                      if (!pessoa) return null;
                      const { ultima } = posicao;
                      const dias = comData ? noMes?.get(pessoa.id) : undefined;
                      return (
                        <li key={pessoa.id} className={estilo.linha}>
                          <span className={estilo.posicao}>{posicao.posicao}º</span>
                          <span className={estilo.texto}>
                            <span className={estilo.nome}>{pessoa.nome}</span>
                            {comData && posicao.ausente_ate && (
                              <span className={estilo.etiqueta}>
                                Ausente até {dataDaFila(posicao.ausente_ate, anoAtual)}
                              </span>
                            )}
                            {dias && dias.length > 0 && (
                              <MarcaDoMes dias={dias} anoAtual={anoAtual} />
                            )}
                            <span className={estilo.ultima}>
                              {ultima ? (
                                <>
                                  <span className={estilo.soLeitor}>
                                    última parte nesta fila em{" "}
                                  </span>
                                  {dataDaFila(ultima.data, anoAtual)}
                                  {/* Numa fila de uma parte só, repetir o nome
                                      que está no título seria ruído. */}
                                  {!so && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className={estilo.soLeitor}>, </span>
                                      {nomeDe(ultima.tipo_de_parte_id)}
                                    </>
                                  )}
                                </>
                              ) : (
                                "nunca fez"
                              )}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>
            );
          })}
      </div>
    </>
  );
}

function Linha({
  posicao,
  pessoa,
  anoAtual,
  comData,
  noMes,
}: {
  posicao: PosicaoNaFila;
  pessoa: Pessoa;
  anoAtual: number;
  comData: boolean;
  noMes?: string[];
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
        {comData && noMes && noMes.length > 0 && (
          <MarcaDoMes dias={noMes} anoAtual={anoAtual} />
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

/** Linhas no formato das reais, para a lista não pular quando chegar. */
function Esqueleto({
  texto = "Carregando a fila…",
  linhas = 6,
}: {
  texto?: string;
  linhas?: number;
}) {
  return (
    <>
      <p className={estilo.soLeitor}>{texto}</p>
      <ul className={estilo.lista} aria-hidden="true">
        {Array.from({ length: linhas }, (_, i) => (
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
