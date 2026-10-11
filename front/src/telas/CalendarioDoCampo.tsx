import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import {
  buscarEscala,
  type CalendarioDoCampo as Calendario,
  desmarcarSemSaida,
  FalhaNaApi,
  gravarEscala,
  marcarSemSaida,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Aviso } from "../componentes/Aviso";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta, mesPorExtenso } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { somarDias, somarMeses } from "../eventos";
import { segundaDaSemana } from "../mensagem";
import { type Lugar, lugaresDoDia, nomeDoLugar } from "../saidas";
import estilo from "./CalendarioDoCampo.module.css";
import telas from "./telas.module.css";
import { DIAS, useCampo } from "./useCampo";

/** Todas as datas do mês (aaaa-mm), de dia 1 ao último. */
function datasDoMes(anoMes: string): string[] {
  const ultimo = somarDias(`${somarMeses(anoMes, 1)}-01`, -1);
  const datas: string[] = [];
  for (let d = `${anoMes}-01`; d <= ultimo; d = somarDias(d, 1)) datas.push(d);
  return datas;
}

/** O dia da semana ISO (segunda = 1) de uma data. */
function diaDaData(data: string): number {
  return ((new Date(`${data}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

/**
 * O calendário do campo: onde o dono diz, **por data**, quem dirige cada saída, a
 * casa do domingo e se a saída acontece (ADR 0014). Monta-se o mês de uma vez; a
 * Fila e a mensagem de segunda só leem o que foi dito aqui. Cada mudança é gravada
 * na hora, e uma data sem escala continua valendo os dirigentes fixos do dia.
 *
 * De quarta a domingo na semana da visita, dirige o superintendente e a escala não se mexe.
 */
export function CalendarioDoCampo({ podeAlterar }: { podeAlterar: boolean }) {
  const { dias, saidas, dirigentes, todosOsTerritorios, campo, nomeDe } = useCampo();
  const [anoMes, setAnoMes] = useState(() => hojeLocal().slice(0, 7));
  const [calendario, setCalendario] = useState<Calendario | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const visita = campo?.visita ?? null;
  const segundaDaVisita = visita ? segundaDaSemana(visita.inicio) : null;

  const carregar = useCallback(async () => {
    try {
      const datas = datasDoMes(anoMes);
      setCalendario(
        await buscarEscala(datas[0] ?? `${anoMes}-01`, datas[datas.length - 1] ?? ""),
      );
      setErro(null);
    } catch {
      setErro("Não foi possível carregar o calendário.");
    }
  }, [anoMes]);

  useEffect(() => {
    setCalendario(null);
    void carregar();
  }, [carregar]);

  async function agir(acao: () => Promise<void>, falha: string) {
    setOcupado(true);
    try {
      await acao();
      await carregar();
    } catch (erro) {
      setErro(
        erro instanceof FalhaNaApi && erro.detalhe === "semana_fechada"
          ? "Esta semana já foi fechada e não se altera mais."
          : falha,
      );
    } finally {
      setOcupado(false);
    }
  }

  const numeroDe = (id: number) =>
    todosOsTerritorios.find((t) => t.id === id)?.numero ?? "?";
  const diasComCampo = dias.filter((d) => d.ativo);
  const semanas = new Map<string, string[]>();
  for (const data of datasDoMes(anoMes)) {
    const dia = diaDaData(data);
    if (!diasComCampo.some((d) => d.dia_da_semana === dia)) continue;
    if (lugaresDoDia(saidas, dia).length === 0) continue;
    const segunda = segundaDaSemana(data);
    semanas.set(segunda, [...(semanas.get(segunda) ?? []), data]);
  }

  function aoMudarDirigente(data: string, l: Lugar, valor: string) {
    const atual = calendario?.escala.find(
      (e) => e.data === data && e.posicao === l.posicao,
    );
    void agir(
      () =>
        gravarEscala(data, l.posicao, {
          dirigente_id: valor === "" ? null : Number(valor),
          saida_id: atual?.saida_id ?? null,
        }),
      "Não foi possível gravar quem dirige.",
    );
  }

  function aoMudarCasa(data: string, l: Lugar, valor: string) {
    const atual = calendario?.escala.find(
      (e) => e.data === data && e.posicao === l.posicao,
    );
    void agir(
      () =>
        gravarEscala(data, l.posicao, {
          dirigente_id: atual?.dirigente_id ?? null,
          saida_id: valor === "" ? null : Number(valor),
        }),
      "Não foi possível gravar a casa.",
    );
  }

  function aoMudarSemSaida(data: string, l: Lugar, semSaidaAgora: boolean) {
    void agir(
      () =>
        semSaidaAgora
          ? desmarcarSemSaida(data, l.posicao)
          : marcarSemSaida(data, l.posicao),
      "Não foi possível mudar a marca de sem saída.",
    );
  }

  return (
    <>
      <Cabecalho titulo="Território" aba="Calendário" />
      <AbasDoTerritorio />

      <section className={telas.cartao} aria-labelledby="calendario">
        <h2 id="calendario" className={telas.tituloDoCartao}>
          Calendário do campo
        </h2>
        <p className={telas.apoio}>
          Diga, para cada data, quem dirige, qual a casa do domingo e se a saída
          acontece. A Fila e a mensagem de segunda usam o que está aqui; sem nada dito,
          valem os dirigentes fixos do dia.
        </p>
        <div className={estilo.mes}>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => setAnoMes(somarMeses(anoMes, -1))}
            aria-label="Mês anterior"
          >
            <span aria-hidden="true">‹</span>
          </button>
          <p aria-live="polite">
            {mesPorExtenso(`${anoMes}-01`)} de {anoMes.slice(0, 4)}
          </p>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => setAnoMes(somarMeses(anoMes, 1))}
            aria-label="Próximo mês"
          >
            <span aria-hidden="true">›</span>
          </button>
        </div>
        {erro !== null && (
          <Aviso texto={erro} tipo="erro" aoFechar={() => setErro(null)} />
        )}
        {calendario === null && erro === null && (
          <p className={telas.apoio}>Carregando…</p>
        )}
        {diasComCampo.length === 0 && calendario !== null && (
          <p className={telas.apoio}>
            Nenhum dia tem campo ainda. Ligue os dias em{" "}
            <Link to="/campo/dias">Dias de campo</Link>.
          </p>
        )}
      </section>

      {calendario !== null &&
        [...semanas.entries()].map(([segunda, datas]) => {
          // A semana da visita: a que está ligada, ou a marcada em Eventos (mesmo
          // meses antes de ligar).
          const semanaDaVisita =
            segunda === segundaDaVisita ||
            (calendario.semanas_de_visita ?? []).includes(segunda);
          const superintendente =
            visita?.superintendente_nome ?? campo?.superintendente?.nome ?? null;
          return (
            <section
              key={segunda}
              className={estilo.semana}
              aria-label={`Semana do dia ${dataCurta(segunda)}`}
            >
              <h2 className={estilo.tituloDaSemana}>
                Semana do dia {dataCurta(segunda)}
                {semanaDaVisita ? " (a da visita)" : ""}
              </h2>
              <ul className={estilo.datas}>
                {datas.map((data) => {
                  const dia = diaDaData(data);
                  const naVisita = semanaDaVisita && dia >= 3;
                  const fixos = (
                    diasComCampo.find((d) => d.dia_da_semana === dia)?.dirigentes ?? []
                  ).map(nomeDe);
                  const lugares = lugaresDoDia(saidas, dia);
                  return (
                    <li key={data} className={estilo.data}>
                      <h3 className={estilo.tituloDaData}>
                        {DIAS[dia - 1]}, {dataCurta(data)}
                      </h3>
                      {lugares.map((l) => {
                        const nome = nomeDoLugar(
                          DIAS[dia - 1] ?? "",
                          l,
                          lugares.length,
                        );
                        const rotulo = `${nome.toLowerCase()} ${dataCurta(data)}`;
                        const escalado = calendario.escala.find(
                          (e) => e.data === data && e.posicao === l.posicao,
                        );
                        const marca = calendario.sem_saida.find(
                          (m) => m.data === data && m.posicao === l.posicao,
                        );
                        const semSaida = marca !== undefined;
                        // Sem saída porque a casa escolhida é a única do dia: só se
                        // desfaz trocando a casa, e não pela caixa daqui.
                        const pelaCasa =
                          saidas.find((x) => x.id === marca?.pela_casa)?.nome ?? null;
                        const doLugar = calendario.territorios.filter(
                          (t) => t.data === data && t.posicao === l.posicao,
                        );
                        const territoriosDoLugar = Array.from(
                          new Map(doLugar.map((t) => [t.territorio_id, t])).values(),
                        );
                        // A semana fechada não se altera: nada do que tem data nela.
                        const fechada = (campo?.semanas_fechadas ?? []).includes(
                          segundaDaSemana(data),
                        );
                        const semPermissao = !podeAlterar || ocupado || fechada;
                        // Quem dirige não se escolhe na visita (é o superintendente),
                        // mas a casa do domingo continua sendo escolha do dono.
                        const travado = semPermissao || naVisita;
                        return (
                          <fieldset key={l.posicao} className={estilo.lugar}>
                            {lugares.length > 1 && (
                              <legend className={estilo.nomeDoLugar}>
                                Saída {l.posicao}
                              </legend>
                            )}
                            {naVisita ? (
                              <p className={estilo.aviso}>
                                {superintendente !== null
                                  ? `Na semana da visita, dirige ${superintendente}.`
                                  : "Na semana da visita, dirige o superintendente: marque o irmão no cadastro."}
                              </p>
                            ) : (
                              <div>
                                <label
                                  className={campos.rotulo}
                                  htmlFor={`dirige-${data}-${l.posicao}`}
                                >
                                  Quem dirige
                                  <span className={telas.soLeitor}>: {rotulo}</span>
                                </label>
                                <select
                                  id={`dirige-${data}-${l.posicao}`}
                                  className={campos.campo}
                                  value={escalado?.dirigente_id ?? ""}
                                  disabled={travado || semSaida}
                                  onChange={(e) =>
                                    aoMudarDirigente(data, l, e.target.value)
                                  }
                                >
                                  <option value="">
                                    {fixos.length > 0
                                      ? `Fixos: ${fixos.join(" e ")}`
                                      : "Ninguém"}
                                  </option>
                                  {dirigentes.map((x) => (
                                    <option key={x.id} value={x.id}>
                                      {x.nome}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                            {l.variantes.length > 1 && (
                              <div>
                                <label
                                  className={campos.rotulo}
                                  htmlFor={`casa-${data}-${l.posicao}`}
                                >
                                  Casa
                                  <span className={telas.soLeitor}>: {rotulo}</span>
                                </label>
                                <select
                                  id={`casa-${data}-${l.posicao}`}
                                  className={campos.campo}
                                  value={escalado?.saida_id ?? ""}
                                  disabled={semPermissao || semSaida}
                                  onChange={(e) => aoMudarCasa(data, l, e.target.value)}
                                >
                                  <option value="">Sem casa escolhida</option>
                                  {l.variantes.map((v) => (
                                    <option key={v.id} value={v.id}>
                                      {v.nome}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                            <label className={estilo.semSaida}>
                              <input
                                type="checkbox"
                                checked={semSaida}
                                disabled={
                                  !podeAlterar ||
                                  ocupado ||
                                  fechada ||
                                  pelaCasa !== null
                                }
                                onChange={() => aoMudarSemSaida(data, l, semSaida)}
                              />
                              Sem saída
                              <span className={telas.soLeitor}> em {rotulo}</span>
                              {pelaCasa !== null && ` (com a casa ${pelaCasa})`}
                            </label>
                            {territoriosDoLugar.length > 0 && (
                              <p className={estilo.territorios}>
                                {territoriosDoLugar.length > 1
                                  ? "Territórios"
                                  : "Território"}{" "}
                                {territoriosDoLugar
                                  .map((t) => numeroDe(t.territorio_id))
                                  .join(", ")}
                                {territoriosDoLugar.every((t) => !t.em_maos)
                                  ? " (feitos)"
                                  : ""}
                              </p>
                            )}
                          </fieldset>
                        );
                      })}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
    </>
  );
}
