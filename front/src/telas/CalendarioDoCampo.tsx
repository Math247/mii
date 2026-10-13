import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { buscarEscala, type CalendarioDoCampo as Calendario } from "../api/cliente";
import { hojeLocal } from "../ausencias";
import {
  type ContextoDoCalendario,
  datasDoMes,
  diaDaData,
  gradeDoMes,
  lugaresDaData,
  situacaoDoLugar,
} from "../calendario";
import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Aviso } from "../componentes/Aviso";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta, mesPorExtenso } from "../datas";
import botoes from "../estilos/botoes.module.css";
import { somarMeses } from "../eventos";
import { useTelaLarga } from "../largura";
import estilo from "./CalendarioDoCampo.module.css";
import { EdicaoDoDia } from "./EdicaoDoDia";
import telas from "./telas.module.css";
import { DIAS, useCampo } from "./useCampo";

const SIGLAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

/** O mês do endereço (`?mes=2026-10`), ou o de hoje. */
function mesDaUrl(mes: string | null): string {
  return mes !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes)
    ? mes
    : hojeLocal().slice(0, 7);
}

/** O calendário de `de` a `ate`, relido depois de cada gravação; nada sem as datas. */
export function useEscala(de: string | null, ate: string | null) {
  const [calendario, setCalendario] = useState<Calendario | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (de === null || ate === null) return;
    try {
      setCalendario(await buscarEscala(de, ate));
      setErro(null);
    } catch {
      setErro("Não foi possível carregar o calendário.");
    }
  }, [de, ate]);

  useEffect(() => {
    setCalendario(null);
    void carregar();
  }, [carregar]);

  return { calendario, erro, setErro, carregar };
}

/**
 * O calendário do campo: onde o dono diz, **por data**, quem dirige cada saída, a
 * casa do domingo e se a saída acontece (ADR 0014). A Fila e a mensagem de segunda
 * só leem o que foi dito aqui; uma data sem escala continua valendo os dirigentes
 * fixos do dia.
 *
 * É uma grade do mês, de segunda a domingo, com um resumo em cada dia. Tocar no
 * dia abre o que se diz dele: num popup (`<dialog>`) na tela larga, e numa tela
 * própria no celular, onde o popup não teria espaço para os seletores.
 */
export function CalendarioDoCampo({ podeAlterar }: { podeAlterar: boolean }) {
  const { dias, saidas, dirigentes, todosOsTerritorios, campo } = useCampo();
  const [busca, setBusca] = useSearchParams();
  const anoMes = mesDaUrl(busca.get("mes"));
  const datas = datasDoMes(anoMes);
  const { calendario, erro, setErro, carregar } = useEscala(
    datas[0] ?? `${anoMes}-01`,
    datas[datas.length - 1] ?? "",
  );
  const larga = useTelaLarga();
  const navegar = useNavigate();
  const [aberta, setAberta] = useState<string | null>(null);
  const hoje = hojeLocal();

  const irParaMes = (mes: string) => setBusca({ mes }, { replace: true });
  const nomeDe = (id: number) => dirigentes.find((d) => d.id === id)?.nome ?? "—";
  const numeroDe = (id: number) =>
    todosOsTerritorios.find((t) => t.id === id)?.numero ?? "?";
  const diasComCampo = dias.filter((d) => d.ativo);
  const ctx: ContextoDoCalendario | null =
    calendario === null ? null : { calendario, dias, saidas, campo };

  function abrir(data: string) {
    if (larga) setAberta(data);
    else void navegar(`/territorio/calendario/${data}`);
  }

  /** O resumo de uma data: o que cabe na casa da grade e o que o leitor de tela ouve. */
  function resumo(data: string, c: ContextoDoCalendario) {
    const dia = diaDaData(data);
    const lugares = lugaresDaData(data, dias, saidas);
    const fixos = (dias.find((d) => d.dia_da_semana === dia)?.dirigentes ?? []).map(
      nomeDe,
    );
    const linhas = lugares.map((l) => {
      const s = situacaoDoLugar(data, l.posicao, c);
      const numeros = s.territorios.map((t) => numeroDe(t.territorio_id)).join(", ");
      const quem = s.naVisita
        ? null
        : s.dirigenteId !== null
          ? nomeDe(s.dirigenteId)
          : fixos.length > 0
            ? "Fixos"
            : null;
      const falado = [
        lugares.length > 1 ? `saída ${l.posicao}` : null,
        s.semSaida
          ? "sem saída"
          : s.naVisita
            ? "dirige o superintendente"
            : s.dirigenteId !== null
              ? `dirige ${nomeDe(s.dirigenteId)}`
              : fixos.length > 0
                ? `fixos: ${fixos.join(" e ")}`
                : "sem dirigente",
        numeros !== ""
          ? `${s.territorios.length > 1 ? "territórios" : "território"} ${numeros}`
          : null,
      ]
        .filter(Boolean)
        .join(", ");
      return { posicao: l.posicao, s, quem, numeros, falado };
    });
    const visita = linhas.some((x) => x.s.naVisita);
    const fechada = linhas.some((x) => x.s.fechada);
    const rotulo = [
      `${DIAS[dia - 1]}, ${dataCurta(data)}${data === hoje ? " (hoje)" : ""}`,
      ...(visita ? ["semana da visita"] : []),
      ...linhas.map((x) => x.falado),
      ...(fechada ? ["semana fechada"] : []),
    ].join("; ");
    return { linhas, visita, fechada, rotulo };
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
          Toque num dia para dizer quem dirige, qual a casa do domingo e se a saída
          acontece. A Fila e a mensagem de segunda usam o que está aqui; sem nada dito,
          valem os dirigentes fixos do dia.
        </p>
        <div className={estilo.mes}>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => irParaMes(somarMeses(anoMes, -1))}
            aria-label="Mês anterior"
          >
            <span aria-hidden="true">‹</span>
          </button>
          <p aria-live="polite" className={estilo.nomeDoMes}>
            {mesPorExtenso(`${anoMes}-01`)} de {anoMes.slice(0, 4)}
          </p>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => irParaMes(somarMeses(anoMes, 1))}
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

        {ctx !== null && (
          <div className={estilo.grade}>
            <div className={estilo.cabecaDaGrade} aria-hidden="true">
              {SIGLAS.map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
            <ol className={estilo.casas} aria-label="Dias com campo">
              {gradeDoMes(anoMes).map((data) => {
                if (!data.startsWith(anoMes))
                  return <li key={data} className={estilo.vazia} aria-hidden="true" />;
                const numero = Number(data.slice(8, 10));
                if (lugaresDaData(data, dias, saidas).length === 0)
                  return (
                    <li key={data} className={estilo.semCampo} aria-hidden="true">
                      <span className={estilo.numero}>{numero}</span>
                    </li>
                  );
                const r = resumo(data, ctx);
                return (
                  <li key={data}>
                    <button
                      type="button"
                      className={estilo.casa}
                      aria-label={r.rotulo}
                      aria-current={data === hoje ? "date" : undefined}
                      onClick={() => abrir(data)}
                    >
                      <span className={estilo.topoDaCasa}>
                        <span className={estilo.numero}>{numero}</span>
                        {r.fechada && <span className={estilo.cadeado}>Fechada</span>}
                      </span>
                      {r.visita && <span className={estilo.selo}>Visita</span>}
                      {r.linhas.map((x) => (
                        <span key={x.posicao} className={estilo.linha}>
                          <span
                            className={
                              x.s.semSaida
                                ? estilo.pontoSemSaida
                                : x.s.dirigenteId !== null || x.s.naVisita
                                  ? estilo.pontoDito
                                  : estilo.ponto
                            }
                          />
                          <span className={estilo.detalhe}>
                            {x.s.semSaida ? (
                              <span className={estilo.seloApagado}>Sem saída</span>
                            ) : (
                              <>
                                {x.quem !== null && (
                                  <span
                                    className={
                                      x.s.dirigenteId === null
                                        ? estilo.quemFixo
                                        : estilo.quem
                                    }
                                  >
                                    {x.quem}
                                  </span>
                                )}
                                {x.numeros !== "" && (
                                  <span className={estilo.territorio}>
                                    T {x.numeros}
                                  </span>
                                )}
                              </>
                            )}
                          </span>
                        </span>
                      ))}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </section>

      {aberta !== null && ctx !== null && (
        <PopupDoDia data={aberta} aoFechar={() => setAberta(null)}>
          <EdicaoDoDia
            data={aberta}
            ctx={ctx}
            dirigentes={dirigentes}
            todosOsTerritorios={todosOsTerritorios}
            podeAlterar={podeAlterar}
            aoGravar={carregar}
          />
        </PopupDoDia>
      )}
    </>
  );
}

/**
 * O popup de um dia, num `<dialog>` aberto com `showModal()`: o navegador prende o
 * foco dentro dele, fecha com Esc, escurece o fundo e, ao fechar, devolve o foco
 * ao botão do dia. Escrever isso à mão seria reinventar o que já vem pronto.
 */
function PopupDoDia({
  data,
  aoFechar,
  children,
}: {
  data: string;
  aoFechar: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (dialogo !== null && !dialogo.open) dialogo.showModal();
  }, []);

  return (
    // O clique fora (no fundo escurecido) cai no próprio <dialog>, porque o miolo
    // ocupa todo o resto; o Esc já fecha sem ajuda.
    // biome-ignore lint/a11y/useKeyWithClickEvents: o teclado fecha pelo Esc e pelo botão Fechar
    <dialog
      ref={ref}
      className={estilo.popup}
      aria-labelledby="titulo-do-dia"
      onClose={aoFechar}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      <div className={estilo.miolo}>
        <div className={estilo.cabecaDoPopup}>
          <h2 id="titulo-do-dia" className={estilo.tituloDoPopup}>
            {DIAS[diaDaData(data) - 1]}, {dataCurta(data)}
          </h2>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => ref.current?.close()}
          >
            Fechar
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
