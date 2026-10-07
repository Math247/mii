import { useEffect, useState } from "react";
import {
  buscarRelatorio,
  type Dirigente,
  type DoRelatorio,
  listarDirigentes,
  listarTerritorios,
  type Territorio,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta, mesPorExtenso } from "../datas";
import botoes from "../estilos/botoes.module.css";
import { somarDias, somarMeses } from "../eventos";
import estilo from "./RelatorioDoCampo.module.css";
import telas from "./telas.module.css";

type Visao = "mes" | "seis";

type Estado =
  | { nome: "carregando" }
  | { nome: "erro" }
  | { nome: "pronto"; territorios: DoRelatorio[] };

/** O período da visão: o mês, ou os seis meses que terminam nele. */
function periodo(anoMes: string, visao: Visao) {
  const primeiro = visao === "mes" ? anoMes : somarMeses(anoMes, -5);
  return {
    inicio: `${primeiro}-01`,
    fim: somarDias(`${somarMeses(anoMes, 1)}-01`, -1),
  };
}

function titulo(anoMes: string, visao: Visao) {
  const fim = `${mesPorExtenso(`${anoMes}-01`)} de ${anoMes.slice(0, 4)}`;
  if (visao === "mes") return fim;
  const primeiro = somarMeses(anoMes, -5);
  return `${mesPorExtenso(`${primeiro}-01`)} de ${primeiro.slice(0, 4)} a ${fim}`;
}

/**
 * O registro do campo: para cada território, quantas vezes foi feito no
 * período, por quem, quando foi pego e quando foi entregue. Só para ler;
 * o que se grava continua na tela Território.
 */
export function RelatorioDoCampo() {
  const [anoMes, setAnoMes] = useState(() => hojeLocal().slice(0, 7));
  const [visao, setVisao] = useState<Visao>("mes");
  const [estado, setEstado] = useState<Estado>({ nome: "carregando" });
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  const [dirigentes, setDirigentes] = useState<Dirigente[]>([]);

  useEffect(() => {
    let atual = true;
    setEstado({ nome: "carregando" });
    (async () => {
      try {
        const { inicio, fim } = periodo(anoMes, visao);
        const [relatorio, t, d] = await Promise.all([
          buscarRelatorio(inicio, fim),
          listarTerritorios(),
          listarDirigentes(),
        ]);
        if (!atual) return;
        setTerritorios(t);
        setDirigentes(d);
        setEstado({ nome: "pronto", territorios: relatorio });
      } catch {
        if (atual) setEstado({ nome: "erro" });
      }
    })();
    return () => {
      atual = false;
    };
  }, [anoMes, visao]);

  const territorioDe = (id: number) => territorios.find((t) => t.id === id);
  const nomeDe = (id: number) => dirigentes.find((d) => d.id === id)?.nome ?? "—";
  // O mês corrente é o último que existe: não há futuro para ver.
  const mesAtual = hojeLocal().slice(0, 7);
  const unidade = visao === "mes" ? "mês" : "período";

  return (
    <>
      <Cabecalho titulo="Território" aba="Relatório" />
      <AbasDoTerritorio />

      <div className={estilo.escolha}>
        <button
          type="button"
          aria-pressed={visao === "mes"}
          className={`${botoes.botao} ${visao === "mes" ? botoes.primario : botoes.secundario}`}
          onClick={() => setVisao("mes")}
        >
          Mês
        </button>
        <button
          type="button"
          aria-pressed={visao === "seis"}
          className={`${botoes.botao} ${visao === "seis" ? botoes.primario : botoes.secundario}`}
          onClick={() => setVisao("seis")}
        >
          6 meses
        </button>
      </div>

      <div className={telas.navegacaoDoMes}>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario}`}
          onClick={() => setAnoMes((m) => somarMeses(m, -1))}
        >
          Anterior
        </button>
        <div className={estilo.centro}>
          <h2 className={telas.tituloDoCartao} aria-live="polite">
            {titulo(anoMes, visao)}
          </h2>
          <button
            type="button"
            className={estilo.hoje}
            disabled={anoMes === mesAtual}
            onClick={() => setAnoMes(mesAtual)}
          >
            Voltar ao mês atual
          </button>
        </div>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario}`}
          disabled={anoMes >= mesAtual}
          onClick={() => setAnoMes((m) => somarMeses(m, 1))}
        >
          Próximo
        </button>
      </div>

      {estado.nome === "carregando" && <p className={telas.apoio}>Carregando…</p>}
      {estado.nome === "erro" && (
        <p role="alert" className={telas.apoio}>
          Não foi possível carregar o relatório do {unidade}.
        </p>
      )}
      {estado.nome === "pronto" && (
        <ul className={telas.semanas}>
          {estado.territorios.map((r) => {
            const t = territorioDe(r.territorio_id);
            return (
              <li key={r.territorio_id} className={telas.semanaDoMes}>
                <div className={estilo.topo}>
                  <span
                    className={estilo.numero}
                    style={t?.cor ? { borderBottomColor: t.cor } : undefined}
                  >
                    {t?.numero ?? "?"}
                  </span>
                  <p className={estilo.vezes}>
                    {r.feitos.length === 0
                      ? "Não foi feito"
                      : r.feitos.length === 1
                        ? "Feito 1 vez"
                        : `Feito ${r.feitos.length} vezes`}
                  </p>
                </div>
                {r.em_maos_desde && (
                  <span className={telas.etiquetaDaSemana}>
                    Em mãos desde {dataCurta(r.em_maos_desde)}
                  </span>
                )}
                {r.feitos.length > 0 && (
                  <ul className={estilo.lista}>
                    {r.feitos.map((f) => (
                      <li key={`${f.entregou}-${f.dirigente_id}`}>
                        <span className={estilo.quem}>{nomeDe(f.dirigente_id)}</span>
                        {f.pegou
                          ? `Pegou em ${dataCurta(f.pegou)}`
                          : "Pegou: não registrado"}
                        {`, entregou em ${dataCurta(f.entregou)}`}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
