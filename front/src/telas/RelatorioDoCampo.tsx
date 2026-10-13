import { type FormEvent, useEffect, useState } from "react";
import {
  type Atribuicao,
  apagarFeito,
  buscarRelatorio,
  corrigirFeito,
  type Dirigente,
  type DoRelatorio,
  devolverPeloRelatorio,
  FalhaNaApi,
  listarDirigentes,
  listarTerritorios,
  type Territorio,
  terminarPeloRelatorio,
  type VezFeita,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Cabecalho } from "../componentes/Cabecalho";
import { NotaDoTerritorio } from "../componentes/NotaDoTerritorio";
import { dataCurta, mesPorExtenso } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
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
 * período, por quem, quando foi pego e quando foi entregue. É também onde se
 * corrige: o feito (Editar, Apagar) e o que está em mãos ou pausado (até onde foi
 * feito, Terminou, Voltar para a fila), mesmo com a semana já fechada (ADR 0024).
 */
export function RelatorioDoCampo({ podeAlterar }: { podeAlterar: boolean }) {
  const [anoMes, setAnoMes] = useState(() => hojeLocal().slice(0, 7));
  const [visao, setVisao] = useState<Visao>("mes");
  const [estado, setEstado] = useState<Estado>({ nome: "carregando" });
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  const [dirigentes, setDirigentes] = useState<Dirigente[]>([]);
  // Sobe depois de corrigir ou apagar, para ler o relatório de novo.
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    // `recarga` só existe para rodar o efeito de novo depois de uma correção.
    void recarga;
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
  }, [anoMes, visao, recarga]);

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
                {/* Em mãos é o estado de agora: só o período que termina hoje o mostra. */}
                {anoMes === mesAtual &&
                  (r.abertas ?? []).map((a) => (
                    <AbertaDoRelatorio
                      key={a.id}
                      aberta={a}
                      numero={t?.numero ?? "?"}
                      dirigentes={dirigentes.filter((d) => d.dirigente)}
                      podeAlterar={podeAlterar}
                      aoMudar={() => setRecarga((n) => n + 1)}
                    />
                  ))}
                {r.feitos.length > 0 && (
                  <ul className={estilo.lista}>
                    {r.feitos.map((f) => (
                      <VezDoRelatorio
                        key={f.id}
                        vez={f}
                        numero={t?.numero ?? "?"}
                        nomeDe={nomeDe}
                        dirigentes={dirigentes.filter((d) => d.dirigente)}
                        podeAlterar={podeAlterar}
                        aoMudar={() => setRecarga((n) => n + 1)}
                      />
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

type Modo = "ver" | "editar" | "apagar";

type ModoDaAberta = "ver" | "corrigir" | "terminou" | "fila";

/**
 * O território em mãos ou pausado para a visita: uma etiqueta e, para quem altera
 * o campo, um "Corrigir" que abre a correção do que o Fechar a semana deixou como
 * "continua": até onde foi feito (as quadras e a nota), Terminou em tal dia, ou
 * Voltar para a fila. Fechado, ocupa uma linha só, para o relatório continuar
 * parecendo um registro.
 */
function AbertaDoRelatorio({
  aberta,
  numero,
  dirigentes,
  podeAlterar,
  aoMudar,
}: {
  aberta: Atribuicao & { pausada: boolean };
  numero: number | string;
  dirigentes: Dirigente[];
  podeAlterar: boolean;
  aoMudar: () => void;
}) {
  const hoje = hojeLocal();
  // O dia mais cedo que faz sentido para o fim: o dia em que pegou.
  const padrao = hoje < aberta.inicio ? aberta.inicio : hoje;
  const [modo, setModo] = useState<ModoDaAberta>("ver");
  const [data, setData] = useState(padrao);
  const [quem, setQuem] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const titulo = `território ${numero}, pego em ${dataCurta(aberta.inicio)}`;

  function abrir(novo: ModoDaAberta) {
    setData(padrao);
    setQuem("");
    setErro(null);
    setModo(novo);
  }

  async function terminar(evento: FormEvent) {
    evento.preventDefault();
    if (!quem) {
      setErro("Escolha quem dirigiu.");
      return;
    }
    if (!data || data < aberta.inicio) {
      setErro(
        `O dia em que terminou não pode vir antes de ${dataCurta(aberta.inicio)}.`,
      );
      return;
    }
    setOcupado(true);
    try {
      await terminarPeloRelatorio(aberta.id, { data, dirigente_id: Number(quem) });
      aoMudar();
    } catch (falha) {
      setErro(
        falha instanceof FalhaNaApi && falha.detalhe === "ja_feito"
          ? "Este território já foi registrado nesse dia."
          : "Não foi possível registrar.",
      );
      setOcupado(false);
    }
  }

  async function devolver() {
    setOcupado(true);
    try {
      await devolverPeloRelatorio(aberta.id, padrao);
      aoMudar();
    } catch {
      setErro("Não foi possível devolver para a fila.");
      setOcupado(false);
    }
  }

  return (
    <div className={estilo.aberta}>
      <span className={estilo.linhaDaAberta}>
        <span className={telas.etiquetaDaSemana}>
          {aberta.pausada ? "Em espera para a visita desde" : "Em mãos desde"}{" "}
          {dataCurta(aberta.inicio)}
        </span>
        {podeAlterar && modo === "ver" && (
          <button
            type="button"
            className={estilo.textoBotao}
            onClick={() => setModo("corrigir")}
          >
            Corrigir <span className={telas.soLeitor}>{titulo}</span>
          </button>
        )}
      </span>
      {modo === "corrigir" && (
        <>
          <NotaDoTerritorio
            key={`${aberta.id}-${(aberta.quadras_feitas ?? []).join()}-${(aberta.quadras_em_parte ?? []).join()}-${aberta.nota ?? ""}`}
            atribuicaoId={aberta.id}
            inicial={aberta}
            podeEditar
            aoSalvar={aoMudar}
          />
          <span className={estilo.acoesDaVez}>
            <button
              type="button"
              className={estilo.textoBotao}
              onClick={() => abrir("terminou")}
            >
              Terminou <span className={telas.soLeitor}>{titulo}</span>
            </button>
            <button
              type="button"
              className={estilo.textoBotao}
              onClick={() => abrir("fila")}
            >
              Voltar para a fila <span className={telas.soLeitor}>{titulo}</span>
            </button>
            <button
              type="button"
              className={estilo.textoBotao}
              onClick={() => setModo("ver")}
            >
              Fechar <span className={telas.soLeitor}>{titulo}</span>
            </button>
          </span>
        </>
      )}
      {modo === "terminou" && (
        <form onSubmit={(e) => void terminar(e)} noValidate>
          <label className={campos.rotulo} htmlFor={`aberta-${aberta.id}-data`}>
            Dia em que terminou ({titulo})
          </label>
          <input
            id={`aberta-${aberta.id}-data`}
            type="date"
            className={campos.campo}
            min={aberta.inicio}
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
          <label className={campos.rotulo} htmlFor={`aberta-${aberta.id}-quem`}>
            Quem dirigiu ({titulo})
          </label>
          <select
            id={`aberta-${aberta.id}-quem`}
            className={campos.campo}
            value={quem}
            onChange={(e) => setQuem(e.target.value)}
          >
            <option value="">Escolha</option>
            {dirigentes.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </select>
          {erro && (
            <p role="alert" className={telas.apoio}>
              {erro}
            </p>
          )}
          <div className={botoes.acoes}>
            <button
              type="submit"
              className={`${botoes.botao} ${botoes.primario}`}
              disabled={ocupado}
            >
              Registrar que terminou <span className={telas.soLeitor}>{titulo}</span>
            </button>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => setModo("corrigir")}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      {modo === "fila" && (
        <div role="alert" className={estilo.confirmacao}>
          <p>
            Voltar o território para a fila? Ele sai de mãos sem contar como feito, e
            fica na fila no lugar em que estava.
          </p>
          {erro && <p>{erro}</p>}
          <div className={botoes.acoes}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.perigo}`}
              disabled={ocupado}
              onClick={() => void devolver()}
            >
              Voltar para a fila de vez <span className={telas.soLeitor}>{titulo}</span>
            </button>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => setModo("corrigir")}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Uma vez em que o território foi feito: quem fez, quando pegou, quando entregou.
 * Quem pode alterar o campo corrige ou apaga aqui mesmo, sem sair do relatório.
 */
function VezDoRelatorio({
  vez,
  numero,
  nomeDe,
  dirigentes,
  podeAlterar,
  aoMudar,
}: {
  vez: VezFeita;
  numero: number | string;
  nomeDe: (id: number) => string;
  dirigentes: Dirigente[];
  podeAlterar: boolean;
  aoMudar: () => void;
}) {
  const [modo, setModo] = useState<Modo>("ver");
  const [quem, setQuem] = useState(String(vez.dirigente_id));
  const [pegou, setPegou] = useState(vez.pegou ?? "");
  const [entregou, setEntregou] = useState(vez.entregou);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const titulo = `território ${numero}, entregue em ${dataCurta(vez.entregou)}`;

  function abrirEdicao() {
    setQuem(String(vez.dirigente_id));
    setPegou(vez.pegou ?? "");
    setEntregou(vez.entregou);
    setErro(null);
    setModo("editar");
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (pegou && pegou > entregou) {
      setErro("O dia em que pegou não pode vir depois do dia em que entregou.");
      return;
    }
    setOcupado(true);
    try {
      await corrigirFeito(vez.id, {
        data: entregou,
        dirigente_id: Number(quem),
        pegou: pegou || null,
      });
      aoMudar();
    } catch (falha) {
      setErro(
        falha instanceof FalhaNaApi && falha.detalhe === "ja_feito"
          ? "Este território já foi registrado nesse dia."
          : "Não foi possível salvar a correção.",
      );
      setOcupado(false);
    }
  }

  async function apagar() {
    setOcupado(true);
    try {
      await apagarFeito(vez.id);
      aoMudar();
    } catch {
      setErro("Não foi possível apagar.");
      setOcupado(false);
    }
  }

  if (modo === "editar") {
    return (
      <li>
        <form onSubmit={(e) => void salvar(e)} noValidate>
          <label className={campos.rotulo} htmlFor={`vez-${vez.id}-quem`}>
            Quem fez ({titulo})
          </label>
          <select
            id={`vez-${vez.id}-quem`}
            className={campos.campo}
            value={quem}
            onChange={(e) => setQuem(e.target.value)}
          >
            {dirigentes.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </select>
          <label className={campos.rotulo} htmlFor={`vez-${vez.id}-pegou`}>
            Dia em que pegou ({titulo})
          </label>
          <input
            id={`vez-${vez.id}-pegou`}
            type="date"
            className={campos.campo}
            value={pegou}
            onChange={(e) => setPegou(e.target.value)}
          />
          <label className={campos.rotulo} htmlFor={`vez-${vez.id}-entregou`}>
            Dia em que entregou ({titulo})
          </label>
          <input
            id={`vez-${vez.id}-entregou`}
            type="date"
            className={campos.campo}
            value={entregou}
            onChange={(e) => setEntregou(e.target.value)}
          />
          {erro && (
            <p role="alert" className={telas.apoio}>
              {erro}
            </p>
          )}
          <div className={botoes.acoes}>
            <button
              type="submit"
              className={`${botoes.botao} ${botoes.primario}`}
              disabled={ocupado}
            >
              Salvar correção <span className={telas.soLeitor}>{titulo}</span>
            </button>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => setModo("ver")}
            >
              Cancelar
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li>
      <span className={estilo.quem}>{nomeDe(vez.dirigente_id)}</span>
      {vez.pegou ? `Pegou em ${dataCurta(vez.pegou)}` : "Pegou: não registrado"}
      {`, entregou em ${dataCurta(vez.entregou)}`}
      {podeAlterar && modo === "ver" && (
        <span className={estilo.acoesDaVez}>
          <button type="button" className={estilo.textoBotao} onClick={abrirEdicao}>
            Editar <span className={telas.soLeitor}>{titulo}</span>
          </button>
          <button
            type="button"
            className={estilo.textoBotao}
            onClick={() => {
              setErro(null);
              setModo("apagar");
            }}
          >
            Apagar <span className={telas.soLeitor}>{titulo}</span>
          </button>
        </span>
      )}
      {modo === "apagar" && (
        <div role="alert" className={estilo.confirmacao}>
          <p>
            Apagar este registro? O território volta na fila como se não tivesse sido
            feito nesse dia.
          </p>
          {erro && <p>{erro}</p>}
          <div className={botoes.acoes}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.perigo}`}
              disabled={ocupado}
              onClick={() => void apagar()}
            >
              Apagar de vez <span className={telas.soLeitor}>{titulo}</span>
            </button>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => setModo("ver")}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
