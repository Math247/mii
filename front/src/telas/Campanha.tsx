import { useCallback, useEffect, useState } from "react";
import {
  buscarRodada,
  type EstadoDaRodada,
  encerrarCampanha,
  iniciarCampanha,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { somarMesesAData } from "../eventos";
import telas from "./telas.module.css";

/**
 * A campanha: dura um ou dois meses. Ao começar, a rodada em andamento fica
 * em pausa e uma rodada nova, da campanha, começa do zero; ao acabar, a
 * pausada volta de onde parou. Quem encerra é o dono.
 */
export function Campanha({ podeAlterar }: { podeAlterar: boolean }) {
  const [rodada, setRodada] = useState<EstadoDaRodada | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [recado, setRecado] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setRodada(await buscarRodada());
    } catch {
      setErro("Não foi possível carregar a campanha.");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return (
    <>
      <Cabecalho titulo="Território" aba="Campanha" />
      <AbasDoTerritorio />
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      <p role="status" className={telas.apoio}>
        {recado}
      </p>

      {rodada === null ? (
        <p className={telas.apoio}>Carregando…</p>
      ) : rodada.campanha ? (
        <CampanhaEmAndamento
          campanha={rodada.campanha}
          podeAlterar={podeAlterar}
          aoEncerrar={async (data) => {
            try {
              await encerrarCampanha(data);
              setErro(null);
              setRecado("Campanha encerrada. A rodada que estava em pausa voltou.");
              await carregar();
            } catch {
              setErro("Não foi possível encerrar a campanha.");
            }
          }}
        />
      ) : podeAlterar ? (
        <FormularioDeCampanha
          aoIniciar={async (dados) => {
            try {
              await iniciarCampanha(dados);
              setErro(null);
              setRecado("Campanha iniciada. A rodada comum ficou em pausa.");
              await carregar();
            } catch {
              setErro("Não foi possível iniciar a campanha.");
            }
          }}
        />
      ) : (
        <p className={telas.apoio}>Não há campanha em andamento.</p>
      )}
    </>
  );
}

function CampanhaEmAndamento({
  campanha,
  podeAlterar,
  aoEncerrar,
}: {
  campanha: NonNullable<EstadoDaRodada["campanha"]>;
  podeAlterar: boolean;
  aoEncerrar: (data: string) => Promise<void>;
}) {
  const [data, setData] = useState(hojeLocal());
  const passou = hojeLocal() > campanha.fim_previsto;
  return (
    <section className={telas.cartao} aria-labelledby="campanha">
      <h2 id="campanha" className={telas.tituloDoCartao}>
        Campanha{campanha.nome ? `: ${campanha.nome}` : ""}
      </h2>
      <p className={telas.apoio}>
        De {dataCurta(campanha.inicio)} a {dataCurta(campanha.fim_previsto)}.
        {campanha.pausada_desde
          ? ` A rodada comum (desde ${dataCurta(campanha.pausada_desde)}, com ${campanha.pausada_feitos} territórios feitos) está em pausa e volta quando a campanha acabar.`
          : " Não havia rodada comum em andamento."}
      </p>
      {passou && (
        <p role="status" className={campos.erro}>
          A data prevista para o fim já passou. Encerre a campanha para a rodada comum
          voltar.
        </p>
      )}
      {podeAlterar && (
        <div className={botoes.acoes}>
          <input
            type="date"
            className={campos.campo}
            value={data}
            onChange={(e) => setData(e.target.value)}
            aria-label="Data em que a campanha terminou"
          />
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => void aoEncerrar(data)}
          >
            Encerrar campanha
          </button>
        </div>
      )}
    </section>
  );
}

function FormularioDeCampanha({
  aoIniciar,
}: {
  aoIniciar: (dados: {
    inicio: string;
    fim_previsto: string;
    nome: string | null;
  }) => Promise<void>;
}) {
  const [nome, setNome] = useState("");
  const [inicio, setInicio] = useState(hojeLocal());
  const [meses, setMeses] = useState("1");
  const [confirmando, setConfirmando] = useState(false);

  return (
    <form
      className={telas.cartao}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setConfirmando(true);
      }}
    >
      <h2 className={telas.tituloDoCartao}>Iniciar uma campanha</h2>
      <p className={telas.apoio}>
        A rodada em andamento fica em pausa e os territórios que os dirigentes têm em
        mãos são interrompidos. Uma rodada nova começa do zero. Quando a campanha
        acabar, a rodada pausada volta de onde parou.
      </p>
      <label className={campos.rotulo} htmlFor="campanha-nome">
        Nome (opcional)
      </label>
      <input
        id="campanha-nome"
        className={campos.campo}
        maxLength={80}
        value={nome}
        onChange={(e) => setNome(e.target.value)}
      />
      <label className={campos.rotulo} htmlFor="campanha-inicio">
        Início
      </label>
      <input
        id="campanha-inicio"
        type="date"
        className={campos.campo}
        value={inicio}
        onChange={(e) => {
          setInicio(e.target.value);
          setConfirmando(false);
        }}
      />
      <label className={campos.rotulo} htmlFor="campanha-duracao">
        Duração
      </label>
      <select
        id="campanha-duracao"
        className={campos.campo}
        value={meses}
        onChange={(e) => {
          setMeses(e.target.value);
          setConfirmando(false);
        }}
      >
        <option value="1">Um mês</option>
        <option value="2">Dois meses</option>
      </select>
      {inicio && (
        <p className={campos.apoio}>
          Termina em {dataCurta(somarMesesAData(inicio, Number(meses)))}.
        </p>
      )}
      {!confirmando ? (
        <div className={botoes.acoes}>
          <button
            type="submit"
            className={`${botoes.botao} ${botoes.secundario}`}
            disabled={!inicio}
          >
            Iniciar campanha
          </button>
        </div>
      ) : (
        <div role="alert" className={telas.cartao}>
          <p>
            A rodada em andamento vai pausar e os territórios em mãos serão
            interrompidos. Confirmar?
          </p>
          <div className={botoes.acoes}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.primario}`}
              onClick={() => {
                setConfirmando(false);
                void aoIniciar({
                  inicio,
                  fim_previsto: somarMesesAData(inicio, Number(meses)),
                  nome: nome.trim() || null,
                });
              }}
            >
              Sim, iniciar a campanha
            </button>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => setConfirmando(false)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
