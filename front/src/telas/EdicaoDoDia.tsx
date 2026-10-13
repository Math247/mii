import { useState } from "react";
import {
  type Dirigente,
  desmarcarSemSaida,
  FalhaNaApi,
  gravarEscala,
  marcarSemSaida,
  type Territorio,
} from "../api/cliente";
import {
  type ContextoDoCalendario,
  diaDaData,
  lugaresDaData,
  situacaoDoLugar,
} from "../calendario";
import { Aviso } from "../componentes/Aviso";
import { dataCurta } from "../datas";
import campos from "../estilos/formulario.module.css";
import { nomeDoLugar } from "../saidas";
import estilo from "./CalendarioDoCampo.module.css";
import telas from "./telas.module.css";
import { DIAS } from "./useCampo";

/**
 * O que se diz de uma data no calendário do campo: quem dirige cada saída, a casa
 * do domingo e se a saída acontece (ADR 0014). Cada mudança é gravada na hora, e
 * `aoGravar` relê o calendário. É o mesmo miolo no popup da tela larga e na tela
 * do dia no celular.
 */
export function EdicaoDoDia({
  data,
  ctx,
  dirigentes,
  todosOsTerritorios,
  podeAlterar,
  aoGravar,
}: {
  data: string;
  ctx: ContextoDoCalendario;
  dirigentes: Dirigente[];
  todosOsTerritorios: Territorio[];
  podeAlterar: boolean;
  aoGravar: () => Promise<void>;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const dia = diaDaData(data);
  const lugares = lugaresDaData(data, ctx.dias, ctx.saidas);
  const nomeDe = (id: number) => dirigentes.find((d) => d.id === id)?.nome ?? "—";
  const numeroDe = (id: number) =>
    todosOsTerritorios.find((t) => t.id === id)?.numero ?? "?";
  const fixos = (ctx.dias.find((d) => d.dia_da_semana === dia)?.dirigentes ?? []).map(
    nomeDe,
  );
  const superintendente =
    ctx.campo?.visita?.superintendente_nome ?? ctx.campo?.superintendente?.nome ?? null;

  async function agir(acao: () => Promise<void>, falha: string) {
    setOcupado(true);
    try {
      await acao();
      await aoGravar();
      setErro(null);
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

  return (
    <div className={estilo.edicao}>
      {erro !== null && (
        <Aviso texto={erro} tipo="erro" aoFechar={() => setErro(null)} />
      )}
      {lugares.map((l) => {
        const nome = nomeDoLugar(DIAS[dia - 1] ?? "", l, lugares.length);
        const rotulo = `${nome.toLowerCase()} ${dataCurta(data)}`;
        const s = situacaoDoLugar(data, l.posicao, ctx);
        const semPermissao = !podeAlterar || ocupado || s.fechada;
        // Quem dirige não se escolhe na visita (é o superintendente), mas a casa do
        // domingo continua sendo escolha do dono.
        const travado = semPermissao || s.naVisita;
        return (
          <fieldset key={l.posicao} className={estilo.lugar}>
            {lugares.length > 1 && (
              <legend className={estilo.nomeDoLugar}>Saída {l.posicao}</legend>
            )}
            {s.naVisita ? (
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
                  value={s.dirigenteId ?? ""}
                  disabled={travado || s.semSaida}
                  onChange={(e) =>
                    void agir(
                      () =>
                        gravarEscala(data, l.posicao, {
                          dirigente_id:
                            e.target.value === "" ? null : Number(e.target.value),
                          saida_id: s.casaId,
                        }),
                      "Não foi possível gravar quem dirige.",
                    )
                  }
                >
                  <option value="">
                    {fixos.length > 0 ? `Fixos: ${fixos.join(" e ")}` : "Ninguém"}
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
                <label className={campos.rotulo} htmlFor={`casa-${data}-${l.posicao}`}>
                  Casa
                  <span className={telas.soLeitor}>: {rotulo}</span>
                </label>
                <select
                  id={`casa-${data}-${l.posicao}`}
                  className={campos.campo}
                  value={s.casaId ?? ""}
                  disabled={semPermissao || s.semSaida}
                  onChange={(e) =>
                    void agir(
                      () =>
                        gravarEscala(data, l.posicao, {
                          dirigente_id: s.dirigenteId,
                          saida_id:
                            e.target.value === "" ? null : Number(e.target.value),
                        }),
                      "Não foi possível gravar a casa.",
                    )
                  }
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
                checked={s.semSaida}
                // Sem saída pela casa escolhida: só se desfaz trocando a casa.
                disabled={semPermissao || s.pelaCasa !== null}
                onChange={() =>
                  void agir(
                    () =>
                      s.semSaida
                        ? desmarcarSemSaida(data, l.posicao)
                        : marcarSemSaida(data, l.posicao),
                    "Não foi possível mudar a marca de sem saída.",
                  )
                }
              />
              Sem saída
              <span className={telas.soLeitor}> em {rotulo}</span>
              {s.pelaCasa !== null && ` (com a casa ${s.pelaCasa})`}
            </label>
            {s.territorios.length > 0 && (
              <p className={estilo.territorios}>
                {s.territorios.length > 1 ? "Territórios" : "Território"}{" "}
                {s.territorios.map((t) => numeroDe(t.territorio_id)).join(", ")}
                {s.territorios.every((t) => !t.em_maos) ? " (feitos)" : ""}
              </p>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}
