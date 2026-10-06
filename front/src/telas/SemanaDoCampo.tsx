import { useRef, useState } from "react";
import { Link } from "react-router";
import {
  atribuirTerritorio,
  buscarPropostas,
  type DiaDoCampo,
  type Dirigente,
  type EstadoDaRodada,
  FalhaNaApi,
  type Proposta,
  registrarFeito,
  type Territorio,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { IconeDeAtencao, IconeDeLapis } from "../componentes/IconesDaEtiqueta";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { ultimaOcorrenciaDoDia } from "../eventos";
import estilo from "./SemanaDoCampo.module.css";
import telas from "./telas.module.css";
import { AVISOS, DIAS } from "./useRodada";

type Motivo = Proposta["motivo"];

/** O que o dono vê no dia antes de salvar: o que o Mii propôs ou o que ele escolheu. */
type Rascunho = {
  territorioId: number;
  origem: "proposto" | "escolhido";
  motivo?: Motivo;
};

const TEXTO_DO_MOTIVO: Record<Motivo, string> = {
  preferido: "preferido do dia",
  qualquer: "o de menor número",
  todos_em_maos: "",
  rodada_completa: "",
};

type Props = {
  territorios: Territorio[];
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  rodada: EstadoDaRodada | null;
  podeAlterar: boolean;
  /** Recarrega a rodada depois de gravar. */
  recarregar: () => Promise<void>;
  anunciar: (mensagem: string) => void;
  falhar: (mensagem: string) => void;
};

/**
 * A semana do campo: um cartão por dia com campo, com o território que o dia
 * tem em mãos. O Mii **propõe** (Preencher, só nos dias vazios), o dono muda o
 * que quiser, e **nada é gravado até Salvar semana**. O território é do dia, e
 * não de um dirigente: quem dirigir naquele dia fica com ele até terminar.
 *
 * O sistema propõe e sinaliza, e nunca bloqueia: qualquer território pode ser
 * escolhido, e o que o Mii sabe vai como sinal.
 */
export function SemanaDoCampo({
  territorios,
  dirigentes,
  dias,
  rodada,
  podeAlterar,
  recarregar,
  anunciar,
  falhar,
}: Props) {
  const [rascunhos, setRascunhos] = useState<Record<number, Rascunho>>({});
  // O que o servidor disse ao salvar cada dia (ja_feito, com_outro...).
  const [avisos, setAvisos] = useState<Record<number, string[]>>({});
  const [ocupado, setOcupado] = useState(false);
  const titulos = useRef<Record<number, HTMLHeadingElement | null>>({});

  const diasComCampo = dias
    .filter((d) => d.ativo)
    .sort((a, b) => a.dia_da_semana - b.dia_da_semana);
  const atribuicoes = rodada?.atribuicoes ?? [];
  const feitos = new Set((rodada?.feitos ?? []).map((f) => f.territorio_id));
  const nomeDe = (id: number) => dirigentes.find((d) => d.id === id)?.nome ?? "—";
  const numeroDe = (id: number) => territorios.find((t) => t.id === id)?.numero ?? "?";

  const emMaosDoDia = (dia: number) => atribuicoes.find((a) => a.dia_da_semana === dia);
  /** Em que dia (diferente de `dia`) um território está em mãos. */
  const emMaosEmOutroDia = (territorioId: number, dia: number) =>
    atribuicoes.find((a) => a.territorio_id === territorioId && a.dia_da_semana !== dia)
      ?.dia_da_semana;

  const diasVazios = diasComCampo
    .map((d) => d.dia_da_semana)
    .filter((dia) => !emMaosDoDia(dia) && !rascunhos[dia]);
  const reservados = () => Object.values(rascunhos).map((r) => r.territorioId);
  const diasParaSalvar = Object.keys(rascunhos)
    .map(Number)
    .sort((a, b) => a - b);

  function escolher(dia: number, valor: string) {
    setAvisos((a) => ({ ...a, [dia]: [] }));
    setRascunhos((atuais) => {
      const proximos = { ...atuais };
      const id = Number(valor);
      // Voltar ao território que o dia já tem não é uma mudança.
      if (!valor || id === emMaosDoDia(dia)?.territorio_id) {
        delete proximos[dia];
      } else {
        proximos[dia] = { territorioId: id, origem: "escolhido" };
      }
      return proximos;
    });
  }

  async function preencher() {
    if (diasVazios.length === 0) {
      anunciar("Nenhum dia vazio: o território fica com o dia até terminar.");
      return;
    }
    setOcupado(true);
    try {
      const propostas = await buscarPropostas(diasVazios, reservados());
      const novos: Record<number, Rascunho> = {};
      for (const p of propostas) {
        if (p.territorio_id !== null) {
          novos[p.dia_da_semana] = {
            territorioId: p.territorio_id,
            origem: "proposto",
            motivo: p.motivo,
          };
        }
      }
      const preenchidos = Object.keys(novos).length;
      const semLivre = propostas.length - preenchidos;
      setRascunhos((atuais) => ({ ...atuais, ...novos }));
      setAvisos((a) => semOsDias(a, Object.keys(novos).map(Number)));
      anunciar(
        `${
          preenchidos === 0
            ? "Não há território livre para propor."
            : `Propus território para ${preenchidos} ${preenchidos === 1 ? "dia" : "dias"}.`
        }${
          semLivre > 0 && preenchidos > 0
            ? ` Sem território livre para ${semLivre} ${semLivre === 1 ? "dia" : "dias"}.`
            : ""
        }`,
      );
      const primeiro = Object.keys(novos)
        .map(Number)
        .sort((a, b) => a - b)[0];
      if (primeiro !== undefined) {
        // Depois de o React desenhar os rascunhos.
        setTimeout(() => titulos.current[primeiro]?.focus(), 0);
      }
    } catch {
      falhar("Não foi possível propor os territórios.");
    } finally {
      setOcupado(false);
    }
  }

  async function salvar() {
    if (diasParaSalvar.length === 0) return;
    setOcupado(true);
    const salvos: number[] = [];
    const avisosNovos: Record<number, string[]> = {};
    try {
      for (const dia of diasParaSalvar) {
        const r = rascunhos[dia];
        if (!r) continue;
        const resposta = await atribuirTerritorio({
          dia_da_semana: dia,
          territorio_id: r.territorioId,
          data: hojeLocal(),
        });
        // O aviso "fora da ordem" compara com o que aquele dia, sozinho, receberia:
        // serve para sinalizar uma escolha do dono, e não o que o próprio Mii
        // propôs, que saiu da conta do lote inteiro (a preferência de outro dia
        // pode ter ficado com o território que o dia sozinho levaria).
        avisosNovos[dia] = (resposta.avisos ?? []).filter(
          (a) => !(r.origem === "proposto" && a === "fora_da_ordem"),
        );
        salvos.push(dia);
      }
      anunciar(
        `Semana salva: ${salvos.length} ${salvos.length === 1 ? "dia" : "dias"}.`,
      );
    } catch {
      falhar(
        salvos.length > 0
          ? `Não foi possível salvar todos os dias. Salvei ${salvos.length}; o resto continua como rascunho.`
          : "Não foi possível salvar a semana.",
      );
    } finally {
      setRascunhos((atuais) => {
        const resto = { ...atuais };
        for (const dia of salvos) delete resto[dia];
        return resto;
      });
      setAvisos((a) => ({ ...a, ...avisosNovos }));
      await recarregar();
      setOcupado(false);
    }
  }

  async function terminou(dia: number, data: string, escolhido?: number) {
    const atribuicao = emMaosDoDia(dia);
    if (!atribuicao) return;
    // Nos dias com dirigente fixo, registra-se o primeiro deles; nos outros
    // (o sábado e o domingo), quem dirigiu é dito aqui.
    const fixos = diasComCampo.find((d) => d.dia_da_semana === dia)?.dirigentes ?? [];
    const quem = atribuicao.dirigente_id ?? fixos[0] ?? escolhido;
    if (quem === undefined) {
      falhar("Escolha quem dirigiu.");
      return;
    }
    setOcupado(true);
    try {
      const r = await registrarFeito({
        territorio_id: atribuicao.territorio_id,
        data,
        dirigente_id: quem,
      });
      anunciar(
        r.rodada_encerrada
          ? "Registrado. A rodada está completa: a próxima começa no próximo registro."
          : "Registrado.",
      );
      await recarregar();
      // O dia ficou vazio: o próximo vem como rascunho, para o dono revisar e
      // salvar junto com o resto.
      const vazios = r.precisam_de_territorio.map((p) => p.dia_da_semana);
      setAvisos((a) => semOsDias(a, [dia, ...vazios]));
      if (vazios.length > 0) {
        const propostas = await buscarPropostas(vazios, reservados());
        setRascunhos((atuais) => {
          const proximos = { ...atuais };
          for (const p of propostas) {
            if (p.territorio_id !== null) {
              proximos[p.dia_da_semana] = {
                territorioId: p.territorio_id,
                origem: "proposto",
                motivo: p.motivo,
              };
            }
          }
          return proximos;
        });
      }
    } catch (falha) {
      falhar(motivoDeNaoRegistrar(falha, DIAS[dia - 1] ?? ""));
    } finally {
      setOcupado(false);
    }
  }

  if (rodada === null) {
    return <p className={telas.apoio}>Carregando…</p>;
  }

  const semEfeito = diasParaSalvar.length === 0;

  return (
    <section className={telas.cartao} aria-labelledby="semana-do-campo">
      <h2 id="semana-do-campo" className={telas.tituloDoCartao}>
        Semana do campo
      </h2>
      <p className={telas.apoio}>
        O território é do dia: quem dirigir nele fica com o território até terminar.
        {podeAlterar &&
          " Preencher propõe território só para os dias vazios; nada é gravado até Salvar semana."}
      </p>

      {diasComCampo.length === 0 ? (
        <p className={telas.apoio}>
          Nenhum dia tem campo ainda. Ligue os dias em{" "}
          <Link to="/campo/dias">Dias de campo</Link>.
        </p>
      ) : (
        <ul className={estilo.dias}>
          {diasComCampo.map((d) => {
            const dia = d.dia_da_semana;
            const nome = DIAS[dia - 1] ?? "";
            const salvo = emMaosDoDia(dia);
            const rascunho = rascunhos[dia];
            const idDoSelect = `semana-territorio-${dia}`;
            const mostrado = rascunho?.territorioId ?? salvo?.territorio_id;
            return (
              <li key={dia} className={estilo.dia}>
                <h3
                  ref={(el) => {
                    titulos.current[dia] = el;
                  }}
                  tabIndex={-1}
                  className={estilo.tituloDoDia}
                >
                  {nome}
                </h3>
                <p className={telas.apoio}>
                  {d.dirigentes.length > 0
                    ? `Dirigentes: ${d.dirigentes.map(nomeDe).join(" e ")}`
                    : "Quem dirigir pega o território do dia"}
                </p>

                {podeAlterar ? (
                  <div>
                    <label className={campos.rotulo} htmlFor={idDoSelect}>
                      Território de {nome.toLowerCase()}
                    </label>
                    <select
                      id={idDoSelect}
                      className={campos.campo}
                      value={mostrado ?? ""}
                      onChange={(e) => escolher(dia, e.target.value)}
                      disabled={ocupado}
                    >
                      {!salvo && <option value="">Sem território</option>}
                      {territorios.map((t) => {
                        const outro = emMaosEmOutroDia(t.id, dia);
                        const sinal = feitos.has(t.id)
                          ? ", já feito nesta rodada"
                          : outro !== undefined
                            ? `, em mãos ${em(outro)}`
                            : "";
                        return (
                          <option key={t.id} value={t.id}>
                            Território {t.numero}
                            {sinal}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                ) : (
                  <p className={estilo.numeroEmMaos}>
                    {salvo
                      ? `Território ${numeroDe(salvo.territorio_id)}`
                      : "Sem território em mãos"}
                  </p>
                )}

                <ul
                  className={estilo.etiquetas}
                  aria-label={`Situação de ${nome.toLowerCase()}`}
                >
                  {rascunho?.origem === "proposto" && (
                    <li className={`${estilo.etiqueta} ${estilo.proposto}`}>
                      Proposto pelo Mii
                      {rascunho.motivo && TEXTO_DO_MOTIVO[rascunho.motivo]
                        ? `: ${TEXTO_DO_MOTIVO[rascunho.motivo]}`
                        : ""}
                    </li>
                  )}
                  {rascunho?.origem === "escolhido" && (
                    <li className={`${estilo.etiqueta} ${estilo.escolhido}`}>
                      <IconeDeLapis />
                      Escolhido por você
                    </li>
                  )}
                  {!rascunho && salvo && (
                    <li className={`${estilo.etiqueta} ${estilo.emMaos}`}>Em mãos</li>
                  )}
                  {!rascunho && !salvo && (
                    <li className={estilo.etiqueta}>Sem território em mãos</li>
                  )}
                  {/* O aviso é do salvamento que o gerou: some quando o dia muda. */}
                  {(!rascunho && salvo ? (avisos[dia] ?? []) : []).map((a) => (
                    <li key={a} className={`${estilo.etiqueta} ${estilo.aviso}`}>
                      <IconeDeAtencao />
                      {AVISOS[a] ?? a}
                    </li>
                  ))}
                </ul>

                {podeAlterar && salvo && !rascunho && (
                  <Terminou
                    dataInicial={ultimaOcorrenciaDoDia(dia, hojeLocal())}
                    titulo={`Território ${numeroDe(salvo.territorio_id)}, ${nome.toLowerCase()}`}
                    dirigentesParaEscolher={
                      salvo.dirigente_id === null && d.dirigentes.length === 0
                        ? dirigentes
                        : undefined
                    }
                    ocupado={ocupado}
                    aoTerminar={(data, quem) => terminou(dia, data, quem)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {podeAlterar && diasComCampo.length > 0 && (
        <div className={estilo.botoes}>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => void preencher()}
            disabled={ocupado}
          >
            Preencher
          </button>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.primario} ${semEfeito ? estilo.semEfeito : ""}`}
            aria-disabled={semEfeito || ocupado}
            onClick={() => void salvar()}
          >
            Salvar semana
          </button>
          {semEfeito && <span className={telas.apoio}>Nada para salvar</span>}
        </div>
      )}
    </section>
  );
}

/**
 * Por que o servidor não registrou o território como terminado. A recusa mais
 * provável é a data cair em outro dia da semana: o servidor entende que foi
 * feito, naquele dia, o território de outro dia, e pergunta uma troca.
 */
function motivoDeNaoRegistrar(falha: unknown, nomeDoDia: string): string {
  if (falha instanceof FalhaNaApi && falha.detalhe === "ja_feito") {
    return "Este território já foi feito nesta rodada.";
  }
  if (falha instanceof FalhaNaApi && falha.detalhe === "troca_pendente") {
    return `A data cai em outro dia da semana, e o Mii entendeu que foi feito o território de outro dia. Use uma data de ${nomeDoDia.toLowerCase()} ou, se foi mesmo outro território, o "Registrar território feito", abaixo.`;
  }
  return "Não foi possível registrar.";
}

/** Os avisos sem os dos dias que mudaram: um aviso é do salvamento que o gerou. */
function semOsDias(
  avisos: Record<number, string[]>,
  dias: number[],
): Record<number, string[]> {
  const resto = { ...avisos };
  for (const d of dias) delete resto[d];
  return resto;
}

/** "na quinta", "no sábado": o dia em que um território está em mãos. */
function em(dia: number): string {
  const nome = DIAS[dia - 1]?.toLowerCase() ?? "";
  return dia >= 6 ? `no ${nome}` : `na ${nome}`;
}

function Terminou({
  dataInicial,
  titulo,
  dirigentesParaEscolher,
  ocupado,
  aoTerminar,
}: {
  /** A última vez que o dia aconteceu: onde um território do dia costuma terminar. */
  dataInicial: string;
  titulo: string;
  /** Só nos dias sem dirigente fixo: quem dirigiu precisa ser dito aqui. */
  dirigentesParaEscolher?: Dirigente[];
  ocupado: boolean;
  aoTerminar: (data: string, dirigenteId?: number) => Promise<void>;
}) {
  const [data, setData] = useState(dataInicial);
  const [quem, setQuem] = useState("");
  return (
    <div className={estilo.terminou}>
      {dirigentesParaEscolher && (
        <select
          className={campos.campo}
          value={quem}
          onChange={(e) => setQuem(e.target.value)}
          aria-label={`Quem dirigiu: ${titulo}`}
        >
          <option value="">Quem dirigiu</option>
          {dirigentesParaEscolher.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nome}
            </option>
          ))}
        </select>
      )}
      <input
        type="date"
        className={campos.campo}
        value={data}
        onChange={(e) => setData(e.target.value)}
        aria-label={`Data em que terminou: ${titulo}`}
      />
      <button
        type="button"
        className={`${botoes.botao} ${botoes.primario}`}
        disabled={ocupado}
        onClick={() => void aoTerminar(data, quem ? Number(quem) : undefined)}
      >
        Terminou <span className={telas.soLeitor}>{titulo}</span>
      </button>
    </div>
  );
}
