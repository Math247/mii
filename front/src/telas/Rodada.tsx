import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  atribuirTerritorio,
  buscarProposta,
  buscarRodada,
  type DiaDoCampo,
  type Dirigente,
  type EstadoDaRodada,
  encerrarCampanha,
  FalhaNaApi,
  type FotosExistentes,
  iniciarCampanha,
  listarDiasDoCampo,
  listarDirigentes,
  listarFotos,
  listarTerritorios,
  registrarFeito,
  type Territorio,
  type Troca,
  urlDaFoto,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { somarMesesAData } from "../eventos";
import lista from "./Irmas.module.css";
import telas from "./telas.module.css";

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

const AVISOS: Record<string, string> = {
  ja_feito: "Este território já foi feito nesta rodada.",
  com_outro: "Este território está com outro dirigente.",
  fora_da_ordem: "Este não é o território proposto pela rodada.",
};

type Precisa = { dirigente_id: number | null; dia_da_semana: number };

type TrocaPendente = {
  dados: { territorio_id: number; data: string; dirigente_id: number };
  // Quem tem o território feito: um dirigente, ou o dia (sem dirigente).
  comDirigente: number | null;
  comDia: number;
  deixou: number;
};

/**
 * A rodada do campo: o que já foi feito, quem tem o quê em mãos, e o que
 * falta. O Mii propõe o próximo território de quem acabou de terminar o
 * seu (o primeiro preferido do dia que falta); o dono aceita ou escolhe
 * outro. O sistema propõe e sinaliza, e nunca bloqueia.
 */
export function Rodada({ podeAlterar }: { podeAlterar: boolean }) {
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  const [dirigentes, setDirigentes] = useState<Dirigente[]>([]);
  const [dias, setDias] = useState<DiaDoCampo[]>([]);
  const [rodada, setRodada] = useState<EstadoDaRodada | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [recado, setRecado] = useState<string | null>(null);
  const [precisam, setPrecisam] = useState<Precisa[]>([]);
  const [fotos, setFotos] = useState<FotosExistentes>({
    geral: false,
    territorios: [],
  });

  const carregar = useCallback(async () => {
    try {
      const [t, d, di, r] = await Promise.all([
        listarTerritorios(),
        listarDirigentes(),
        listarDiasDoCampo(),
        buscarRodada(),
      ]);
      setTerritorios(t.filter((x) => x.ativo));
      setDirigentes(d.filter((x) => x.dirigente));
      setDias(di);
      setRodada(r);
    } catch {
      setErro("Não foi possível carregar a rodada.");
    }
    // As fotos são um complemento: se não carregarem, a rodada segue.
    try {
      setFotos(await listarFotos());
    } catch {
      setFotos({ geral: false, territorios: [] });
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const nomeDe = (id: number) => dirigentes.find((d) => d.id === id)?.nome ?? "—";
  // Quem tem um território em mãos: o dirigente, ou o dia (a terça tem
  // dois dirigentes que usam o mesmo território).
  const titularDe = (id: number | null, dia: number) => {
    if (id !== null) return nomeDe(id);
    const nomes = (dias.find((d) => d.dia_da_semana === dia)?.dirigentes ?? []).map(
      nomeDe,
    );
    return `${DIAS[dia - 1]}${nomes.length ? ` (${nomes.join(" e ")})` : ""}`;
  };
  const numeroDe = (id: number) => territorios.find((t) => t.id === id)?.numero ?? "?";

  const feitos = new Map((rodada?.feitos ?? []).map((f) => [f.territorio_id, f]));
  const emMaos = rodada?.atribuicoes ?? [];

  function depoisDeRegistrar(r: {
    rodada_encerrada: boolean;
    precisam_de_territorio: Precisa[];
  }) {
    setErro(null);
    setRecado(
      r.rodada_encerrada
        ? "Registrado. A rodada está completa: a próxima começa no próximo registro."
        : "Registrado.",
    );
    setPrecisam(r.precisam_de_territorio);
    void carregar();
  }

  async function darTerritorio(p: Precisa, territorioId: number) {
    setErro(null);
    try {
      const r = await atribuirTerritorio({
        dirigente_id: p.dirigente_id,
        dia_da_semana: p.dia_da_semana,
        territorio_id: territorioId,
        data: hojeLocal(),
      });
      setRecado(
        `Território ${numeroDe(territorioId)} dado a ${titularDe(p.dirigente_id, p.dia_da_semana)}.${
          r.avisos.length
            ? ` Atenção: ${r.avisos.map((a) => AVISOS[a] ?? a).join(" ")}`
            : ""
        }`,
      );
      setPrecisam((atuais) => atuais.filter((x) => x !== p));
      await carregar();
    } catch {
      setErro("Não foi possível dar o território.");
    }
  }

  const total = territorios.length;
  const feitosAgora = territorios.filter((t) => feitos.has(t.id)).length;

  return (
    <>
      <Cabecalho titulo="Território" aba="Rodada" />
      <AbasDoTerritorio />
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      <p role="status" className={telas.apoio}>
        {recado}
      </p>

      <section className={telas.cartao} aria-labelledby="resumo">
        <h2 id="resumo" className={telas.tituloDoCartao}>
          Rodada
        </h2>
        {rodada === null ? (
          <p className={telas.apoio}>Carregando…</p>
        ) : rodada.rodada_id === null ? (
          <p className={telas.apoio}>
            Nenhuma rodada em andamento. Ela começa quando você registrar o primeiro
            território feito ou der o primeiro a um dirigente.
          </p>
        ) : (
          <p className={telas.apoio}>
            Desde {dataCurta(rodada.inicio ?? "")}: {feitosAgora} de {total} territórios
            feitos.
          </p>
        )}
      </section>

      {podeAlterar &&
        precisam.map((p) => (
          <Proposto
            key={`${p.dirigente_id ?? "dia"}-${p.dia_da_semana}`}
            precisa={p}
            nome={titularDe(p.dirigente_id, p.dia_da_semana)}
            territorios={territorios.filter((t) => !feitos.has(t.id))}
            aoDar={(id) => darTerritorio(p, id)}
            aoDispensar={() => setPrecisam((a) => a.filter((x) => x !== p))}
          />
        ))}

      {rodada?.campanha && (
        <CampanhaEmAndamento
          campanha={rodada.campanha}
          podeAlterar={podeAlterar}
          aoEncerrar={async (data) => {
            try {
              await encerrarCampanha(data);
              setPrecisam([]);
              setRecado("Campanha encerrada. A rodada que estava em pausa voltou.");
              await carregar();
            } catch {
              setErro("Não foi possível encerrar a campanha.");
            }
          }}
        />
      )}

      <section className={telas.secao} aria-labelledby="andamento">
        <h2 id="andamento" className={telas.tituloDaSecao}>
          Em andamento
        </h2>
        {emMaos.length === 0 ? (
          <p className={telas.apoio}>Nenhum dirigente com território em mãos.</p>
        ) : (
          <ul className={lista.lista}>
            {emMaos.map((a) => (
              <EmAndamento
                key={a.id}
                titulo={`Território ${numeroDe(a.territorio_id)}`}
                apoio={
                  a.dirigente_id !== null
                    ? `${nomeDe(a.dirigente_id)} · ${DIAS[a.dia_da_semana - 1]}`
                    : `Território do dia · ${titularDe(null, a.dia_da_semana)}`
                }
                podeAlterar={podeAlterar}
                aoTerminar={async (data) => {
                  // No território do dia, quem terminou é qualquer um dos
                  // dirigentes do dia; registra-se o primeiro.
                  const quem =
                    a.dirigente_id ??
                    dias.find((d) => d.dia_da_semana === a.dia_da_semana)
                      ?.dirigentes[0];
                  if (quem === undefined) {
                    setErro("Este dia não tem dirigente cadastrado.");
                    return;
                  }
                  try {
                    depoisDeRegistrar(
                      await registrarFeito({
                        territorio_id: a.territorio_id,
                        data,
                        dirigente_id: quem,
                      }),
                    );
                  } catch {
                    setErro("Não foi possível registrar.");
                  }
                }}
              />
            ))}
          </ul>
        )}
      </section>

      {podeAlterar && (
        <>
          <FormularioFeito
            territorios={territorios.filter((t) => !feitos.has(t.id))}
            dirigentes={dirigentes}
            numeroDe={numeroDe}
            nomeDe={nomeDe}
            titularDe={titularDe}
            aoRegistrar={depoisDeRegistrar}
            aoFalhar={setErro}
          />
          <FormularioAtribuir
            territorios={territorios}
            dirigentes={dirigentes}
            dias={dias}
            aoAtribuir={(p, territorioId) => darTerritorio(p, territorioId)}
          />
        </>
      )}

      {podeAlterar && rodada !== null && rodada.campanha === null && (
        <FormularioDeCampanha
          aoIniciar={async (dados) => {
            try {
              await iniciarCampanha(dados);
              setPrecisam([]);
              setRecado("Campanha iniciada. A rodada comum ficou em pausa.");
              await carregar();
            } catch {
              setErro("Não foi possível iniciar a campanha.");
            }
          }}
        />
      )}

      <section className={telas.secao} aria-labelledby="situacao">
        <h2 id="situacao" className={telas.tituloDaSecao}>
          Situação dos territórios
        </h2>
        {fotos.geral && (
          <p className={telas.apoio}>
            <a href={urlDaFoto("geral")} target="_blank" rel="noopener noreferrer">
              Ver o mapa dos territórios
            </a>
          </p>
        )}
        {territorios.length === 0 ? (
          <p className={telas.apoio}>Nenhum território cadastrado.</p>
        ) : (
          <ul className={lista.lista}>
            {territorios.map((t) => {
              const feito = feitos.get(t.id);
              const maos = emMaos.filter((a) => a.territorio_id === t.id);
              return (
                <li key={t.id} className={lista.linha}>
                  <span className={lista.texto}>
                    <span className={lista.nome}>
                      {t.cor && (
                        <span
                          className={telas.amostra}
                          style={{ backgroundColor: t.cor }}
                          aria-hidden="true"
                        />
                      )}
                      Território {t.numero}
                    </span>
                    <span className={lista.papel}>
                      {fotos.territorios.includes(t.id) && (
                        <a
                          href={urlDaFoto(t.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Ver a foto{" "}
                          <span className={telas.soLeitor}>
                            do território {t.numero}
                          </span>
                        </a>
                      )}
                      {feito
                        ? `Feito em ${dataCurta(feito.data)} por ${nomeDe(feito.dirigente_id)}`
                        : maos.length > 0
                          ? `Em mãos: ${maos.map((a) => titularDe(a.dirigente_id, a.dia_da_semana)).join(", ")}`
                          : "Falta"}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

function EmAndamento({
  titulo,
  apoio,
  podeAlterar,
  aoTerminar,
}: {
  titulo: string;
  apoio: string;
  podeAlterar: boolean;
  aoTerminar: (data: string) => Promise<void>;
}) {
  const [data, setData] = useState(hojeLocal());
  return (
    <li className={lista.linha}>
      <span className={lista.texto}>
        <span className={lista.nome}>{titulo}</span>
        <span className={lista.papel}>{apoio}</span>
      </span>
      {podeAlterar && (
        <span className={botoes.acoes}>
          <input
            type="date"
            className={campos.campo}
            value={data}
            onChange={(e) => setData(e.target.value)}
            aria-label={`Data em que terminou: ${titulo}, ${apoio}`}
          />
          <button
            type="button"
            className={`${botoes.botao} ${botoes.primario}`}
            onClick={() => void aoTerminar(data)}
          >
            Terminou{" "}
            <span className={telas.soLeitor}>
              {titulo}, {apoio}
            </span>
          </button>
        </span>
      )}
    </li>
  );
}

function Proposto({
  precisa,
  nome,
  territorios,
  aoDar,
  aoDispensar,
}: {
  precisa: Precisa;
  nome: string;
  territorios: Territorio[];
  aoDar: (territorioId: number) => Promise<void>;
  aoDispensar: () => void;
}) {
  const [proposto, setProposto] = useState<number | null>(null);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [escolhido, setEscolhido] = useState("");

  useEffect(() => {
    let atual = true;
    buscarProposta(precisa.dia_da_semana)
      .then((p) => {
        if (!atual) return;
        setProposto(p.territorio_id);
        setMotivo(p.motivo);
        setEscolhido(p.territorio_id === null ? "" : String(p.territorio_id));
      })
      .catch(() => {});
    return () => {
      atual = false;
    };
  }, [precisa.dia_da_semana]);

  const dia = DIAS[precisa.dia_da_semana - 1]?.toLowerCase();
  const numero = territorios.find((t) => t.id === proposto)?.numero;
  const porque =
    motivo === "preferido"
      ? `é o preferido de ${dia} que ainda falta`
      : motivo === "qualquer"
        ? "é o de menor número que falta"
        : motivo === "rodada_completa"
          ? "a rodada está completa"
          : motivo === "todos_em_maos"
            ? "os que faltam já estão com outros dirigentes"
            : "";

  return (
    <section className={telas.cartao} aria-label={`Próximo território de ${nome}`}>
      <h2 className={telas.tituloDoCartao}>{nome} precisa de um território</h2>
      <p className={telas.apoio}>
        {proposto === null
          ? `Sem proposta: ${porque}.`
          : `Proposta: território ${numero ?? proposto}, porque ${porque}.`}
      </p>
      <label
        className={campos.rotulo}
        htmlFor={`escolha-${precisa.dirigente_id ?? "dia"}-${precisa.dia_da_semana}`}
      >
        Território
      </label>
      <select
        id={`escolha-${precisa.dirigente_id ?? "dia"}-${precisa.dia_da_semana}`}
        className={campos.campo}
        value={escolhido}
        onChange={(e) => setEscolhido(e.target.value)}
      >
        <option value="">Escolha</option>
        {territorios.map((t) => (
          <option key={t.id} value={t.id}>
            Território {t.numero}
          </option>
        ))}
      </select>
      <div className={botoes.acoes}>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.primario}`}
          disabled={escolhido === ""}
          onClick={() => void aoDar(Number(escolhido))}
        >
          Dar este território
        </button>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario}`}
          onClick={aoDispensar}
        >
          Agora não
        </button>
      </div>
    </section>
  );
}

function FormularioFeito({
  territorios,
  dirigentes,
  numeroDe,
  nomeDe,
  titularDe,
  aoRegistrar,
  aoFalhar,
}: {
  territorios: Territorio[];
  dirigentes: Dirigente[];
  numeroDe: (id: number) => number | string;
  nomeDe: (id: number) => string;
  titularDe: (id: number | null, dia: number) => string;
  aoRegistrar: (r: {
    rodada_encerrada: boolean;
    precisam_de_territorio: Precisa[];
  }) => void;
  aoFalhar: (mensagem: string) => void;
}) {
  const [territorio, setTerritorio] = useState("");
  const [dirigente, setDirigente] = useState("");
  const [data, setData] = useState(hojeLocal());
  const [pendente, setPendente] = useState<TrocaPendente | null>(null);

  async function enviar(dados: TrocaPendente["dados"], troca?: Troca) {
    try {
      aoRegistrar(await registrarFeito({ ...dados, troca }));
      setPendente(null);
      setTerritorio("");
    } catch (falha) {
      if (falha instanceof FalhaNaApi && falha.detalhe === "troca_pendente") {
        setPendente({
          dados,
          comDirigente:
            falha.extras?.com_dirigente == null
              ? null
              : Number(falha.extras.com_dirigente),
          comDia: Number(falha.extras?.com_dia),
          deixou: Number(falha.extras?.deixou),
        });
        return;
      }
      aoFalhar(
        falha instanceof FalhaNaApi && falha.detalhe === "ja_feito"
          ? "Este território já foi feito nesta rodada."
          : "Não foi possível registrar.",
      );
    }
  }

  function submeter(evento: FormEvent) {
    evento.preventDefault();
    if (!territorio || !dirigente) {
      aoFalhar("Escolha o território e o dirigente.");
      return;
    }
    void enviar({
      territorio_id: Number(territorio),
      data,
      dirigente_id: Number(dirigente),
    });
  }

  return (
    <form className={telas.cartao} onSubmit={submeter} noValidate>
      <h2 className={telas.tituloDoCartao}>Registrar território feito</h2>
      <p className={telas.apoio}>
        Use quando um dirigente terminar um território, ou para lançar o que já foi
        feito nesta rodada.
      </p>
      <label className={campos.rotulo} htmlFor="feito-territorio">
        Território
      </label>
      <select
        id="feito-territorio"
        className={campos.campo}
        value={territorio}
        onChange={(e) => setTerritorio(e.target.value)}
      >
        <option value="">Escolha</option>
        {territorios.map((t) => (
          <option key={t.id} value={t.id}>
            Território {t.numero}
          </option>
        ))}
      </select>
      <label className={campos.rotulo} htmlFor="feito-dirigente">
        Quem fez
      </label>
      <select
        id="feito-dirigente"
        className={campos.campo}
        value={dirigente}
        onChange={(e) => setDirigente(e.target.value)}
      >
        <option value="">Escolha</option>
        {dirigentes.map((d) => (
          <option key={d.id} value={d.id}>
            {d.nome}
          </option>
        ))}
      </select>
      <label className={campos.rotulo} htmlFor="feito-data">
        Data
      </label>
      <input
        id="feito-data"
        type="date"
        className={campos.campo}
        value={data}
        onChange={(e) => setData(e.target.value)}
      />
      <div className={botoes.acoes}>
        <button type="submit" className={`${botoes.botao} ${botoes.primario}`}>
          Registrar
        </button>
      </div>

      {pendente && (
        <div role="alert" className={telas.cartao}>
          <p>
            {nomeDe(pendente.dados.dirigente_id)} fez o território{" "}
            {numeroDe(pendente.dados.territorio_id)}, que estava com{" "}
            {titularDe(pendente.comDirigente, pendente.comDia)}. O território{" "}
            {numeroDe(pendente.deixou)} de {nomeDe(pendente.dados.dirigente_id)}{" "}
            continua pendente. Vamos trocar?
          </p>
          <div className={botoes.acoes}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.primario}`}
              onClick={() => void enviar(pendente.dados, "outro_fica_com_o_meu")}
            >
              {titularDe(pendente.comDirigente, pendente.comDia)} fica com o{" "}
              {numeroDe(pendente.deixou)}
            </button>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => void enviar(pendente.dados, "eu_fico_com_o_meu")}
            >
              {nomeDe(pendente.dados.dirigente_id)} continua com o{" "}
              {numeroDe(pendente.deixou)}
            </button>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => setPendente(null)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function FormularioAtribuir({
  territorios,
  dirigentes,
  dias,
  aoAtribuir,
}: {
  territorios: Territorio[];
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  aoAtribuir: (p: Precisa, territorioId: number) => Promise<void>;
}) {
  const [dirigente, setDirigente] = useState("");
  const [dia, setDia] = useState("");
  const [territorio, setTerritorio] = useState("");

  // Num dia com dirigentes fixos (a terça, por exemplo), o território é do
  // dia e vale para todos eles: não se escolhe dirigente.
  const doDia = dias.find((d) => d.dia_da_semana === Number(dia));
  const compartilhado = (doDia?.dirigentes.length ?? 0) > 0;

  return (
    <form
      className={telas.cartao}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!dia || !territorio || (!compartilhado && !dirigente)) return;
        void aoAtribuir(
          {
            dirigente_id: compartilhado ? null : Number(dirigente),
            dia_da_semana: Number(dia),
          },
          Number(territorio),
        );
      }}
    >
      <h2 className={telas.tituloDoCartao}>Dar um território</h2>
      <p className={telas.apoio}>
        Dá um território ao dia, no lugar do que havia. O Mii avisa se ele já foi feito,
        se está com outro ou se não é o proposto.
      </p>
      <label className={campos.rotulo} htmlFor="dar-dia">
        Dia
      </label>
      <select
        id="dar-dia"
        className={campos.campo}
        value={dia}
        onChange={(e) => setDia(e.target.value)}
      >
        <option value="">Escolha</option>
        {DIAS.map((nome, i) => (
          <option key={nome} value={i + 1}>
            {nome}
          </option>
        ))}
      </select>
      {dia !== "" &&
        (compartilhado ? (
          <p className={campos.apoio}>
            O território é do dia: vale para todos os dirigentes dele.
          </p>
        ) : (
          <>
            <label className={campos.rotulo} htmlFor="dar-dirigente">
              Dirigente
            </label>
            <select
              id="dar-dirigente"
              className={campos.campo}
              value={dirigente}
              onChange={(e) => setDirigente(e.target.value)}
            >
              <option value="">Escolha</option>
              {dirigentes.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
            </select>
          </>
        ))}
      <label className={campos.rotulo} htmlFor="dar-territorio">
        Território
      </label>
      <select
        id="dar-territorio"
        className={campos.campo}
        value={territorio}
        onChange={(e) => setTerritorio(e.target.value)}
      >
        <option value="">Escolha</option>
        {territorios.map((t) => (
          <option key={t.id} value={t.id}>
            Território {t.numero}
          </option>
        ))}
      </select>
      <div className={botoes.acoes}>
        <button type="submit" className={`${botoes.botao} ${botoes.primario}`}>
          Dar território
        </button>
      </div>
    </form>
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
