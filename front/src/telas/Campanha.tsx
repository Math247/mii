import { useCallback, useEffect, useState } from "react";
import {
  buscarCampo,
  type EstadoDoCampo,
  encerrarCampanha,
  iniciarCampanha,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { AbasDoCampo } from "../componentes/AbasDoCampo";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { somarMesesAData } from "../eventos";
import telas from "./telas.module.css";

/**
 * A campanha: dura um ou dois meses. Ela não pausa nada: o que está em mãos
 * continua, e os territórios ainda não feitos desde o início vêm primeiro na
 * fila. Quem encerra é o dono.
 */
export function Campanha({ podeAlterar }: { podeAlterar: boolean }) {
  const [campo, setCampo] = useState<EstadoDoCampo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [recado, setRecado] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setCampo(await buscarCampo());
    } catch {
      setErro("Não foi possível carregar a campanha.");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return (
    <>
      <Cabecalho titulo="Cadastro do campo" aba="Campanha" />
      <AbasDoCampo />
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      <p role="status" className={telas.apoio}>
        {recado}
      </p>

      {campo === null ? (
        <p className={telas.apoio}>Carregando…</p>
      ) : campo.campanha ? (
        <CampanhaEmAndamento
          campanha={campo.campanha}
          podeAlterar={podeAlterar}
          aoEncerrar={async (data) => {
            try {
              await encerrarCampanha(data);
              setErro(null);
              setRecado("Campanha encerrada. A fila voltou ao normal.");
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
              setRecado(
                "Campanha iniciada. Os territórios ainda não feitos desde o início vêm primeiro.",
              );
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
  campanha: NonNullable<EstadoDoCampo["campanha"]>;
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
        De {dataCurta(campanha.inicio)} a {dataCurta(campanha.fim_previsto)}. Os
        territórios ainda não feitos desde o início vêm primeiro na fila, e o que está
        em mãos continua com quem o tem.
      </p>
      {passou && (
        <p role="status" className={campos.erro}>
          A data prevista para o fim já passou. Encerre a campanha para a fila voltar ao
          normal.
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

  return (
    <form
      className={telas.cartao}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void aoIniciar({
          inicio,
          fim_previsto: somarMesesAData(inicio, Number(meses)),
          nome: nome.trim() || null,
        });
      }}
    >
      <h2 className={telas.tituloDoCartao}>Iniciar uma campanha</h2>
      <p className={telas.apoio}>
        A campanha não pausa nada: o que está em mãos continua. Enquanto ela durar, os
        territórios ainda não feitos desde o início vêm primeiro na fila; quando acabar,
        a fila volta ao normal.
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
      <div className={botoes.acoes}>
        <button
          type="submit"
          className={`${botoes.botao} ${botoes.secundario}`}
          disabled={!inicio}
        >
          Iniciar campanha
        </button>
      </div>
    </form>
  );
}
