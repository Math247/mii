import { useEffect, useState } from "react";
import {
  buscarSemana,
  type Evento,
  listarEventos,
  listarPessoas,
  listarTiposDeParte,
  type Parte,
  type Pessoa,
  type TipoDeParte,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { AbasDaSemana } from "../componentes/AbasDaSemana";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta, mesPorExtenso } from "../datas";
import botoes from "../estilos/botoes.module.css";
import {
  diaDaReuniao,
  quartasDoMes,
  somarDias,
  somarMeses,
  textoDoEvento,
} from "../eventos";
import telas from "./telas.module.css";

type Semana = { quarta: string; dia: string; evento?: Evento; partes: Parte[] };

type Estado =
  | { nome: "carregando" }
  | { nome: "erro" }
  | { nome: "pronta"; semanas: Semana[] };

/**
 * A visão do mês: as semanas da reunião, uma ao lado da outra, só para
 * ler. Editar continua sendo em Registrar semana.
 */
export function Mes() {
  const [anoMes, setAnoMes] = useState(() => hojeLocal().slice(0, 7));
  const [estado, setEstado] = useState<Estado>({ nome: "carregando" });
  const [tipos, setTipos] = useState<TipoDeParte[]>([]);
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);

  useEffect(() => {
    let atual = true;
    setEstado({ nome: "carregando" });
    (async () => {
      try {
        const quartas = quartasDoMes(anoMes);
        const [eventos, tiposDaApi, pessoasDaApi] = await Promise.all([
          listarEventos(
            somarDias(`${anoMes}-01`, -6),
            somarDias(`${somarMeses(anoMes, 1)}-01`, 6),
          ),
          listarTiposDeParte(true),
          listarPessoas(),
        ]);
        const semanas = await Promise.all(
          quartas.map(async (quarta) => {
            const evento = eventos.find((e) => e.semana === quarta);
            const dia = diaDaReuniao(quarta, evento);
            const partes =
              evento?.tipo === "sem_reuniao" ? [] : await buscarSemana(dia);
            return { quarta, dia, evento, partes };
          }),
        );
        if (!atual) return;
        setTipos(tiposDaApi);
        setPessoas(pessoasDaApi);
        setEstado({ nome: "pronta", semanas });
      } catch {
        if (atual) setEstado({ nome: "erro" });
      }
    })();
    return () => {
      atual = false;
    };
  }, [anoMes]);

  const nomeDe = (id: number | null) =>
    id === null ? "" : (pessoas.find((p) => p.id === id)?.nome ?? "—");
  const tipoDe = (id: number) => tipos.find((t) => t.id === id)?.nome ?? "Parte";

  return (
    <>
      <Cabecalho titulo="Visão do mês" />
      <AbasDaSemana />

      <div className={telas.navegacaoDoMes}>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario}`}
          onClick={() => setAnoMes((m) => somarMeses(m, -1))}
        >
          Mês anterior
        </button>
        <h2 className={telas.tituloDoCartao} aria-live="polite">
          {mesPorExtenso(`${anoMes}-01`)} de {anoMes.slice(0, 4)}
        </h2>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario}`}
          onClick={() => setAnoMes((m) => somarMeses(m, 1))}
        >
          Próximo mês
        </button>
      </div>

      {estado.nome === "carregando" && <p className={telas.apoio}>Carregando…</p>}
      {estado.nome === "erro" && (
        <p role="alert" className={telas.apoio}>
          Não foi possível carregar o mês.
        </p>
      )}
      {estado.nome === "pronta" && (
        <ul className={telas.semanas}>
          {estado.semanas.map((s) => (
            <li key={s.quarta} className={telas.semanaDoMes}>
              <p className={telas.dataDaSemana}>{dataCurta(s.dia)}</p>
              {s.evento && (
                <span className={telas.etiquetaDaSemana}>
                  {textoDoEvento(s.evento)}
                </span>
              )}
              {s.partes.length === 0 ? (
                <p className={telas.apoio}>
                  {s.evento?.tipo === "sem_reuniao"
                    ? "Sem reunião."
                    : "Nada registrado."}
                </p>
              ) : (
                <ul className={telas.partesDaSemana}>
                  {s.partes.map((p) => (
                    <li key={`${p.tipo_de_parte_id}-${p.principal_id}`}>
                      <span className={telas.nomeDaParte}>
                        {tipoDe(p.tipo_de_parte_id)}
                      </span>
                      {nomeDe(p.principal_id)}
                      {p.ajudante_id !== null && ` com ${nomeDe(p.ajudante_id)}`}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
