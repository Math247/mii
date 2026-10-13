import { useState } from "react";
import {
  type Atribuicao,
  type DaEscala,
  type DiaDoCampo,
  type Dirigente,
  devolverNaCorrecao,
  type EstadoDoCampo,
  FalhaNaApi,
  type Territorio,
  terminarNaCorrecao,
} from "../api/cliente";
import { fraseDoRelato } from "../componentes/EnqueteDoDia";
import { NotaDoTerritorio } from "../componentes/NotaDoTerritorio";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { somarDias } from "../eventos";
import { estadosDasQuadras } from "../quadras";
import { diasParaTerminar, rotuloDoDia } from "./FecharASemana";
import estilo from "./FecharASemana.module.css";
import telas from "./telas.module.css";
import { DIAS } from "./useCampo";
import { daEscala } from "./useEscala";

type Destino = "continua" | "terminou" | "fila";

type Decisao = { destino: Destino; data: string; quem: string };

type Props = {
  /** A segunda-feira da semana já fechada. */
  segunda: string;
  territorios: Territorio[];
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  /** O campo inteiro: o que está em mãos e o que está pausado para a visita. */
  campo: EstadoDoCampo | null;
  escala: DaEscala[];
  /** Esta semana é a da visita: de quarta a domingo, quem dirigiu é o superintendente. */
  semanaDeVisita: boolean;
  recarregar: () => Promise<void>;
  falhar: (mensagem: string) => void;
  anunciar: (mensagem: string) => void;
};

/** Todas as quadras do território feitas: ele terminou, e não continua. */
function todasAsQuadrasFeitas(
  quadras: number | undefined,
  feitas: readonly number[] = [],
): boolean {
  return (
    quadras !== undefined &&
    quadras > 0 &&
    estadosDasQuadras(quadras, feitas, []).every((e) => e === "feita")
  );
}

function motivoDaFalha(falha: unknown): string {
  if (falha instanceof FalhaNaApi) {
    if (falha.detalhe === "ja_feito")
      return "Um dos territórios já foi registrado nessa data.";
    if (falha.detalhe === "atribuicao_invalida")
      return "Um dos territórios já não está em mãos. A tela foi atualizada: confira e corrija de novo.";
  }
  return "Não foi possível salvar a correção.";
}

/**
 * Corrigir o fechamento (ADR 0025), dentro do cartão "Esta semana já foi fechada": o
 * que ainda está em mãos ou pausado para a visita e era da semana. É o mesmo
 * formulário do Fechar a semana. O padrão é **Continua**, a menos que a enquete ou as
 * quadras digam que terminou; o que fica em Continua não é gravado. A semana continua
 * fechada; as rotas da correção são as únicas que escrevem nela, além do Relatório.
 *
 * Quem dirigiu vem sugerido como no fechamento (a visita, a atribuição, a escala, o
 * do relatório, o fixo único), mas aqui sempre se mostra, porque a correção é feita
 * depois, e o dono confere.
 */
export function CorrigirOFechamento({
  segunda,
  territorios,
  dirigentes,
  dias,
  campo,
  escala,
  semanaDeVisita,
  recarregar,
  falhar,
  anunciar,
}: Props) {
  const [aberto, setAberto] = useState(false);
  const [decisoes, setDecisoes] = useState<Record<number, Decisao>>({});
  const [ocupado, setOcupado] = useState(false);
  if (campo === null) return null;

  const domingo = somarDias(segunda, 6);
  const pausadas = new Set(campo.pausadas.map((a) => a.id));
  // O que ainda está aberto e já tinha sido pego até o fim da semana.
  const daSemana = [...campo.atribuicoes, ...campo.pausadas]
    .filter((a) => a.inicio <= domingo)
    .sort(
      (a, b) =>
        a.dia_da_semana - b.dia_da_semana || a.posicao - b.posicao || a.id - b.id,
    );
  if (daSemana.length === 0) return null;

  const numeroDe = (id: number) => territorios.find((t) => t.id === id)?.numero ?? "?";
  const tituloDe = (a: Atribuicao) =>
    `território ${numeroDe(a.territorio_id)}, ${(DIAS[a.dia_da_semana - 1] ?? "").toLowerCase()}`;
  const superintendente = campo.visita?.superintendente_id ?? campo.superintendente?.id;
  const sugestaoDeQuem = (a: Atribuicao): number | undefined => {
    if (semanaDeVisita && a.dia_da_semana >= 3 && superintendente !== undefined)
      return superintendente;
    const doDia = dias.find((d) => d.dia_da_semana === a.dia_da_semana);
    const fixos = doDia?.dirigentes ?? [];
    return (
      a.dirigente_id ??
      daEscala(escala, somarDias(segunda, a.dia_da_semana - 1), a.posicao)
        ?.dirigente_id ??
      doDia?.relatorio ??
      (fixos.length === 1 ? fixos[0] : undefined)
    );
  };
  const relatosDe = (a: Atribuicao) =>
    (campo.relatos ?? []).filter(
      (r) => r.atribuicao_id === a.id && r.data >= segunda && r.data <= domingo,
    );
  /**
   * O ponto de partida, a partir do que já se sabe: quem informou na enquete que
   * terminou, ou tem todas as quadras feitas, vem como "Terminou", no dia da resposta
   * (a última da semana). O resto vem como "Continua". O dono muda o que quiser.
   */
  const decisaoDe = (a: Atribuicao): Decisao => {
    const salva = decisoes[a.id];
    if (salva) return salva;
    const relatos = relatosDe(a);
    const terminou =
      relatos.some((r) => r.resposta === "terminou") ||
      todasAsQuadrasFeitas(a.quadras, a.quadras_feitas);
    const possiveis = diasParaTerminar(segunda, a.inicio);
    const doRelato = relatos.at(-1)?.data;
    return {
      destino: terminou ? "terminou" : "continua",
      data:
        doRelato && possiveis.includes(doRelato)
          ? doRelato
          : (possiveis[0] ?? a.inicio),
      quem: String(sugestaoDeQuem(a) ?? ""),
    };
  };
  /** Depois de gravar as quadras, a decisão volta a partir delas (todas feitas: Terminou). */
  const recomecar = (a: Atribuicao) =>
    setDecisoes((x) => {
      const { [a.id]: _, ...resto } = x;
      return resto;
    });
  const mudar = (a: Atribuicao, parte: Partial<Decisao>) =>
    setDecisoes((x) => ({ ...x, [a.id]: { ...decisaoDe(a), ...parte } }));

  async function salvar() {
    const terminaram = daSemana.filter((a) => decisaoDe(a).destino === "terminou");
    const devolvidos = daSemana.filter((a) => decisaoDe(a).destino === "fila");
    const faltando = terminaram.find((a) => !decisaoDe(a).quem);
    // Confere todos antes de gravar o primeiro: não deixar metade corrigido.
    if (faltando) {
      falhar(`Escolha quem dirigiu o ${tituloDe(faltando)}.`);
      return;
    }
    setOcupado(true);
    try {
      for (const a of terminaram) {
        const d = decisaoDe(a);
        await terminarNaCorrecao(a.id, { data: d.data, dirigente_id: Number(d.quem) });
      }
      for (const a of devolvidos) await devolverNaCorrecao(a.id, domingo);
      await recarregar();
      const partes = [
        terminaram.length > 0 ? `${terminaram.length} terminou` : null,
        devolvidos.length > 0 ? `${devolvidos.length} voltou para a fila` : null,
      ].filter((x): x is string => x !== null);
      setAberto(false);
      setDecisoes({});
      anunciar(
        partes.length > 0
          ? `Fechamento de ${dataCurta(segunda)} corrigido: ${partes.join(", ")}.`
          : "Nada mudou: todos continuam.",
      );
    } catch (falha) {
      // Pode ter gravado alguns antes de falhar: a tela mostra o que sobrou.
      falhar(motivoDaFalha(falha));
      await recarregar();
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <p className={telas.apoio}>
        Algum território ficou como “Continua”, mas terminou, avançou quadras ou deveria
        voltar para a fila? Corrija o fechamento: a semana continua fechada.
      </p>

      {!aberto ? (
        <div className={botoes.acoes}>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => {
              setDecisoes({});
              setAberto(true);
            }}
          >
            Corrigir o fechamento
          </button>
        </div>
      ) : (
        <div className={estilo.formulario}>
          {daSemana.map((a) => {
            const d = decisaoDe(a);
            const titulo = tituloDe(a);
            const nome = `corrigir-${a.id}`;
            return (
              <fieldset key={a.id} className={`${estilo.opcoes} ${estilo.linha}`}>
                <legend className={campos.rotulo}>
                  {titulo.charAt(0).toUpperCase() + titulo.slice(1)}
                  {pausadas.has(a.id) ? " (em espera para a visita)" : ""}
                </legend>
                {relatosDe(a).map((r) => (
                  <p key={r.data} className={telas.apoio}>
                    {fraseDoRelato(r)}
                  </p>
                ))}
                <label>
                  <input
                    type="radio"
                    name={nome}
                    checked={d.destino === "continua"}
                    onChange={() => mudar(a, { destino: "continua" })}
                  />{" "}
                  Continua <span className={telas.soLeitor}>({titulo})</span>
                </label>
                {d.destino === "continua" && (
                  <NotaDoTerritorio
                    key={`${a.id}-${(a.quadras_feitas ?? []).join()}-${(a.quadras_em_parte ?? []).join()}-${a.nota ?? ""}`}
                    atribuicaoId={a.id}
                    inicial={a}
                    podeEditar
                    aoSalvar={() => {
                      recomecar(a);
                      void recarregar();
                    }}
                  />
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
                      {dirigentes
                        .filter((x) => x.dirigente || String(x.id) === d.quem)
                        .map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nome}
                          </option>
                        ))}
                    </select>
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
          })}
          <div className={botoes.acoes}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.primario}`}
              disabled={ocupado}
              onClick={() => void salvar()}
            >
              Salvar a correção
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
    </>
  );
}
