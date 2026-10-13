import { useState } from "react";
import {
  type Atribuicao,
  type DaEscala,
  type DiaDoCampo,
  type Dirigente,
  type EstadoDoCampo,
  encerrarVisita,
  FalhaNaApi,
  fecharSemana,
  liberarTerritorio,
  pausarTerritorio,
  registrarFeito,
  retomarPausadas,
  type Territorio,
} from "../api/cliente";
import { fraseDoRelato } from "../componentes/EnqueteDoDia";
import { NotaDoTerritorio } from "../componentes/NotaDoTerritorio";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { diaDaSemana, somarDias } from "../eventos";
import { todasAsQuadrasFeitas } from "../quadras";
import estilo from "./FecharASemana.module.css";
import telas from "./telas.module.css";
import { DIAS } from "./useCampo";
import { daEscala } from "./useEscala";

type Destino = "continua" | "terminou" | "fila";

type Decisao = { destino: Destino; data: string; quem: string };

type Props = {
  /** A segunda-feira da semana que se fecha. */
  segunda: string;
  territorios: Territorio[];
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  campo: EstadoDoCampo | null;
  escala: DaEscala[];
  /** A semana seguinte é a da visita (Eventos): quarta a domingo esperam. */
  proximaDeVisita: boolean;
  /** Esta semana é a da visita (Eventos), mesmo que a visita ainda não tenha ligado. */
  semanaDeVisita: boolean;
  /** Recarrega o campo depois de gravar. */
  recarregar: () => Promise<void>;
  falhar: (mensagem: string) => void;
  /**
   * A semana foi fechada: a tela vai para a seguinte e propõe, menos o que voltou para
   * a fila. O resumo é a frase do que aconteceu, que a tela mostra junto com a
   * proposta.
   */
  aoFechar: (voltaramParaAFila: number[], resumo: string) => void;
};

/** Os dias da semana em que um território pego em `inicio` pode ter terminado. */
export function diasParaTerminar(segunda: string, inicio: string): string[] {
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(segunda, i)).filter(
    (d) => d >= inicio,
  );
  return dias.length > 0 ? dias : [inicio];
}

/** "Terça (13/10/2026)": o dia da semana e a data. */
export function rotuloDoDia(data: string): string {
  const nome = diaDaSemana(data);
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} (${dataCurta(data)})`;
}

function motivoDaFalha(falha: unknown): string {
  if (falha instanceof FalhaNaApi) {
    if (falha.detalhe === "ja_feito")
      return "Um dos territórios já foi registrado nessa data.";
    if (falha.detalhe === "troca_pendente")
      return "A data cai em outro dia da semana e o Mii entendeu que foi feito o território de outra saída. Escolha o dia da própria saída.";
    if (falha.detalhe === "semana_fechada")
      return "Esta semana já foi fechada e não se altera mais.";
    if (falha.detalhe === "atribuicao_invalida")
      return "Um dos territórios já não está em mãos. A tela foi atualizada: confira e feche de novo.";
  }
  return "Não foi possível fechar a semana.";
}

/**
 * Fechar a semana (ADR 0016): o passo em que o dono diz, de **cada território em
 * mãos**, se continua, se terminou (e em que dia da semana) ou se volta para a
 * fila. Ele substitui o "Terminou" de cada cartão e o encerrar da visita.
 *
 * O padrão é **Continua**: um clique sem querer não registra um feito falso. Quem
 * dirigiu vem do Calendário (a escala) ou do dirigente fixo, e só é perguntado
 * quando nada resolve. Ao fechar, a semana é marcada como fechada e a tela vai para
 * a seguinte, já propondo o território de quem terminou.
 *
 * De quarta a domingo na semana da visita não há "Continua": o que ficou em mãos volta
 * para a fila (a menos que tenha sido feito) e o que estava pausado volta para as saídas.
 * Terça segue normal, e o superintendente dirige os dias da visita.
 */
export function FecharASemana({
  segunda,
  territorios,
  dirigentes,
  dias,
  campo,
  escala,
  proximaDeVisita,
  semanaDeVisita,
  recarregar,
  falhar,
  aoFechar,
}: Props) {
  const [aberto, setAberto] = useState(false);
  const [decisoes, setDecisoes] = useState<Record<number, Decisao>>({});
  const [ocupado, setOcupado] = useState(false);
  if (campo === null) return null;

  const visita = campo.visita;
  // A visita, marcada em Eventos, só altera as saídas de quarta a domingo.
  const modoVisita = visita !== null || semanaDeVisita;
  const superintendente = visita?.superintendente_id ?? campo.superintendente?.id;
  const modoVisitaNoDia = (dia: number) => modoVisita && dia >= 3;
  const domingo = somarDias(segunda, 6);
  // O que começa depois desta semana (a visita preenchida com antecedência) não é dela.
  const emMaos = campo.atribuicoes
    .filter((a) => a.inicio <= domingo)
    .sort(
      (a, b) =>
        a.dia_da_semana - b.dia_da_semana || a.posicao - b.posicao || a.id - b.id,
    );
  const numeroDe = (id: number) => territorios.find((t) => t.id === id)?.numero ?? "?";
  const nomeDoDia = (dia: number) => DIAS[dia - 1] ?? "";
  const tituloDe = (a: Atribuicao) =>
    `território ${numeroDe(a.territorio_id)}, ${nomeDoDia(a.dia_da_semana).toLowerCase()}`;

  /** A data do lugar na semana, nunca antes de o território ser pego. */
  const dataInicial = (a: Atribuicao) =>
    [somarDias(segunda, a.dia_da_semana - 1), a.inicio].sort()[1] ?? a.inicio;
  const fixosDe = (a: Atribuicao) =>
    dias.find((d) => d.dia_da_semana === a.dia_da_semana)?.dirigentes ?? [];
  /** Dos fixos do dia, o que o cadastro manda para o relatório (se houver). */
  const relatorioDe = (a: Atribuicao) =>
    dias.find((d) => d.dia_da_semana === a.dia_da_semana)?.relatorio ?? undefined;
  /** Quem dirigiu, sem perguntar: a visita, a atribuição, a escala, o do relatório, um único fixo. */
  const quemDirigiu = (a: Atribuicao): number | undefined => {
    if (modoVisitaNoDia(a.dia_da_semana) && superintendente !== undefined)
      return superintendente;
    const daData = daEscala(
      escala,
      somarDias(segunda, a.dia_da_semana - 1),
      a.posicao,
    )?.dirigente_id;
    const fixos = fixosDe(a);
    return (
      a.dirigente_id ??
      daData ??
      relatorioDe(a) ??
      (fixos.length === 1 ? fixos[0] : undefined)
    );
  };
  /** O que o dirigente respondeu na enquete nesta semana, do mais antigo ao mais novo. */
  const relatosDe = (a: Atribuicao) =>
    (campo.relatos ?? []).filter(
      (r) => r.atribuicao_id === a.id && r.data >= segunda && r.data <= domingo,
    );
  /**
   * O que o dirigente disse, como ponto de partida: quem informou que terminou, ou
   * tem todas as quadras feitas, já vem como "Terminou", no dia da resposta (a que
   * diz que terminou, senão a última da semana). O administrador muda o que quiser
   * e confirma.
   */
  const decisaoDe = (a: Atribuicao): Decisao => {
    const relatos = relatosDe(a);
    const terminou =
      relatos.some((r) => r.resposta === "terminou") ||
      todasAsQuadrasFeitas(a.quadras, a.quadras_feitas);
    const doRelato = (relatos.find((r) => r.resposta === "terminou") ?? relatos.at(-1))
      ?.data;
    const data =
      terminou && doRelato && diasParaTerminar(segunda, a.inicio).includes(doRelato)
        ? doRelato
        : dataInicial(a);
    return (
      decisoes[a.id] ?? {
        destino: terminou
          ? "terminou"
          : modoVisitaNoDia(a.dia_da_semana)
            ? "fila"
            : "continua",
        data,
        quem: "",
      }
    );
  };
  const mudar = (a: Atribuicao, parte: Partial<Decisao>) =>
    setDecisoes((x) => ({ ...x, [a.id]: { ...decisaoDe(a), ...parte } }));

  function abrir() {
    setDecisoes({});
    setAberto(true);
  }

  async function fechar() {
    const terminaram = emMaos.filter((a) => decisaoDe(a).destino === "terminou");
    const faltando = terminaram.find(
      (a) => quemDirigiu(a) === undefined && !decisaoDe(a).quem,
    );
    // Confere todos antes de registrar o primeiro: não deixar metade feito.
    if (faltando) {
      falhar(`Escolha quem dirigiu o ${tituloDe(faltando)}.`);
      return;
    }
    setOcupado(true);
    try {
      for (const a of terminaram) {
        const d = decisaoDe(a);
        await registrarFeito({
          territorio_id: a.territorio_id,
          data: d.data,
          dirigente_id: quemDirigiu(a) ?? Number(d.quem),
          saida_id: a.saida_id ?? undefined,
          atribuicao_id: a.id,
        });
      }
      const devolvidos = emMaos.filter((a) => decisaoDe(a).destino === "fila");
      // O que volta para a fila sai de mãos sem feito. Com a visita ligada, ela acaba
      // aqui: o pausado volta para as saídas.
      for (const a of devolvidos) await liberarTerritorio(a.id, domingo);
      if (visita) await encerrarVisita(domingo);
      // Na semana da visita ainda não ligada, o que esperava por ela volta mesmo assim.
      else if (modoVisita) await retomarPausadas();
      // Antes da visita, o que continua sai da semana dela já: espera e volta depois.
      if (proximaDeVisita && !modoVisita) {
        for (const a of emMaos.filter(
          (x) => decisaoDe(x).destino === "continua" && x.dia_da_semana >= 3,
        )) {
          await pausarTerritorio(a.id);
        }
      }
      await fecharSemana(segunda);
      await recarregar();
      const continuam = emMaos.length - terminaram.length - devolvidos.length;
      const partes = [
        terminaram.length > 0 ? `${terminaram.length} terminou` : null,
        continuam > 0 ? `${continuam} continua` : null,
        devolvidos.length > 0 ? `${devolvidos.length} voltou para a fila` : null,
      ].filter((x): x is string => x !== null);
      const resumo = `Semana de ${dataCurta(segunda)} fechada${partes.length > 0 ? `: ${partes.join(", ")}` : ""}.${visita ? " A visita foi encerrada." : ""}`;
      setAberto(false);
      aoFechar(
        devolvidos.map((a) => a.territorio_id),
        resumo,
      );
    } catch (falha) {
      // Pode ter registrado alguns antes de falhar: a tela mostra o que sobrou.
      falhar(motivoDaFalha(falha));
      await recarregar();
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className={telas.cartao} aria-labelledby="fechar-a-semana">
      <h2 id="fechar-a-semana" className={telas.tituloDoCartao}>
        Fechar a semana
      </h2>
      <p className={telas.apoio}>
        {modoVisita
          ? "De quarta a domingo, a visita acaba com a semana: diga o que foi feito, e o que não foi feito volta para a fila. Terça segue normal."
          : proximaDeVisita
            ? "Diga, de cada território em mãos, se continua, se terminou ou se volta para a fila. Na semana seguinte, terça segue normal; o Mii não propõe território novo de quarta a domingo, e o que continua nesses dias fica pausado durante a visita."
            : "Diga, de cada território em mãos, se continua, se terminou ou se volta para a fila. A semana seguinte já vem com a próxima sugestão."}
      </p>

      {!aberto ? (
        <div className={botoes.acoes}>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.primario}`}
            onClick={abrir}
          >
            Fechar a semana
          </button>
        </div>
      ) : (
        <div className={estilo.formulario}>
          <ul className={estilo.explicacao}>
            {emMaos.some((a) => !modoVisitaNoDia(a.dia_da_semana)) && (
              <li>
                <strong>Continua:</strong>{" "}
                {proximaDeVisita
                  ? "terça segue em mãos normalmente; de quarta a domingo fica pausado durante a visita e volta depois dela."
                  : "segue em mãos na semana seguinte."}
              </li>
            )}
            <li>
              <strong>Terminou:</strong> foi feito; você diz o dia.
            </li>
            <li>
              <strong>Volta para a fila:</strong> não foi feito (por exemplo, a saída
              trabalhou outro território). Sai de mãos sem registro de feito: não
              aparece no Relatório e a posição dele na fila não muda, como se não
              tivesse sido feito. Se foi feito outro território, registre-o em
              “Registrar território feito”.
            </li>
          </ul>
          {emMaos.length === 0 ? (
            <p className={telas.apoio}>
              Nada em mãos: é só fechar.
              {visita ? " A visita será encerrada." : ""}
            </p>
          ) : (
            emMaos.map((a) => {
              const d = decisaoDe(a);
              const titulo = tituloDe(a);
              const pergunta = d.destino === "terminou" && quemDirigiu(a) === undefined;
              const fixos = fixosDe(a);
              const nome = `fechar-${a.id}`;
              return (
                <fieldset key={a.id} className={`${estilo.opcoes} ${estilo.linha}`}>
                  <legend className={campos.rotulo}>
                    {titulo.charAt(0).toUpperCase() + titulo.slice(1)}
                  </legend>
                  {relatosDe(a).map((r) => (
                    <p key={r.data} className={telas.apoio}>
                      {fraseDoRelato(r)}
                    </p>
                  ))}
                  {/* O estado de agora das quadras, já com o que o administrador corrigiu. */}
                  {relatosDe(a).length > 0 && (
                    <NotaDoTerritorio
                      key={`${a.id}-${(a.quadras_feitas ?? []).join()}-${(a.quadras_em_parte ?? []).join()}`}
                      atribuicaoId={a.id}
                      inicial={a}
                      podeEditar={false}
                    />
                  )}
                  {!modoVisitaNoDia(a.dia_da_semana) && (
                    <label>
                      <input
                        type="radio"
                        name={nome}
                        checked={d.destino === "continua"}
                        onChange={() => mudar(a, { destino: "continua" })}
                      />{" "}
                      Continua
                      {proximaDeVisita && a.dia_da_semana >= 3
                        ? " (depois da visita)"
                        : ""}{" "}
                      <span className={telas.soLeitor}>({titulo})</span>
                    </label>
                  )}
                  <label>
                    <input
                      type="radio"
                      name={nome}
                      checked={d.destino === "terminou"}
                      onChange={() => mudar(a, { destino: "terminou" })}
                    />{" "}
                    Terminou <span className={telas.soLeitor}>({titulo})</span>
                  </label>
                  {d.destino === "terminou" && (
                    <>
                      <label className={campos.rotulo} htmlFor={`${nome}-dia`}>
                        Dia em que terminou ({titulo})
                      </label>
                      <select
                        id={`${nome}-dia`}
                        className={campos.campo}
                        value={d.data}
                        onChange={(e) => mudar(a, { data: e.target.value })}
                      >
                        {diasParaTerminar(segunda, a.inicio).map((dia) => (
                          <option key={dia} value={dia}>
                            {rotuloDoDia(dia)}
                          </option>
                        ))}
                      </select>
                      {pergunta && (
                        <>
                          <label className={campos.rotulo} htmlFor={`${nome}-quem`}>
                            Quem dirigiu ({titulo})
                          </label>
                          <select
                            id={`${nome}-quem`}
                            className={campos.campo}
                            value={d.quem}
                            onChange={(e) => mudar(a, { quem: e.target.value })}
                          >
                            <option value="">Escolha</option>
                            {(fixos.length > 1
                              ? dirigentes.filter((x) => fixos.includes(x.id))
                              : dirigentes
                            ).map((x) => (
                              <option key={x.id} value={x.id}>
                                {x.nome}
                              </option>
                            ))}
                          </select>
                        </>
                      )}
                    </>
                  )}
                  <label>
                    <input
                      type="radio"
                      name={nome}
                      checked={d.destino === "fila"}
                      onChange={() => mudar(a, { destino: "fila" })}
                    />{" "}
                    Volta para a fila (não foi feito){" "}
                    <span className={telas.soLeitor}>({titulo})</span>
                  </label>
                </fieldset>
              );
            })
          )}
          <div className={botoes.acoes}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.primario}`}
              disabled={ocupado}
              onClick={() => void fechar()}
            >
              Confirmar o fechamento
            </button>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              disabled={ocupado}
              onClick={() => setAberto(false)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
