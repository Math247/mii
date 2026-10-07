import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import {
  type Atribuicao,
  type DiaDoCampo,
  type Dirigente,
  type EstadoDoCampo,
  encerrarVisita,
  FalhaNaApi,
  iniciarVisita,
  registrarFeito,
  type Territorio,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { somarDias } from "../eventos";
import estilo from "./SemanaDaVisita.module.css";
import telas from "./telas.module.css";
import { DIAS } from "./useCampo";

type Props = {
  /** A segunda-feira da semana mostrada (a da visita, quando ela está ligada). */
  segunda: string;
  territorios: Territorio[];
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  campo: EstadoDoCampo | null;
  podeAlterar: boolean;
  /** Recarrega o campo depois de gravar. */
  recarregar: () => Promise<void>;
  anunciar: (mensagem: string) => void;
  falhar: (mensagem: string) => void;
};

/** Por que o servidor recusou ligar ou desligar a visita. */
function motivoDaFalha(falha: unknown): string {
  if (falha instanceof FalhaNaApi) {
    if (falha.detalhe === "visita_em_andamento")
      return "Já há uma visita em andamento.";
    if (falha.detalhe === "ainda_ha_em_maos")
      return "Ainda há território em mãos: pause ou termine todos.";
    if (falha.detalhe === "sem_superintendente")
      return "Nenhum irmão está marcado como superintendente de circuito.";
    if (falha.detalhe === "ja_feito")
      return "Um dos territórios já foi registrado nessa data.";
  }
  return "Não foi possível concluir.";
}

/** A data de um território que termina: o dia dele na semana, nunca antes de pego. */
function dataDoTermino(a: Atribuicao, segunda: string): string {
  return [somarDias(segunda, a.dia_da_semana - 1), a.inicio].sort()[1] ?? a.inicio;
}

/**
 * A semana da visita do superintendente: uma chave no topo da semana do campo que
 * liga um modo de uma semana. Nele o dono põe à mão os territórios que quiser em
 * cada dia, sem a fila, e o dirigente de tudo é o superintendente (ADR 0012).
 *
 * Ao ligar, o que estava em mãos é terminado ou pausado (e volta depois). Ao
 * desligar, o que sobrou da visita em mãos é terminado ou volta para a fila.
 */
export function SemanaDaVisita({
  segunda,
  territorios,
  dirigentes,
  dias,
  campo,
  podeAlterar,
  recarregar,
  anunciar,
  falhar,
}: Props) {
  const [aberto, setAberto] = useState(false);
  if (campo === null) return null;
  const visita = campo.visita;
  const numeroDe = (id: number) => territorios.find((t) => t.id === id)?.numero ?? "?";
  const nomeDoDia = (dia: number) => (DIAS[dia - 1] ?? "").toLowerCase();

  // Quem só consulta vê a faixa da visita, mas não a chave.
  if (!podeAlterar && visita === null) return null;

  return (
    <section className={telas.cartao} aria-label="Semana da visita">
      {podeAlterar && (
        <button
          type="button"
          role="switch"
          aria-checked={visita !== null}
          aria-expanded={aberto}
          data-ligada={visita !== null ? !aberto : aberto}
          data-pendente={aberto}
          className={estilo.chave}
          onClick={() => setAberto((a) => !a)}
        >
          <span className={estilo.trilho} aria-hidden="true" />
          Semana da visita
        </button>
      )}
      {!podeAlterar && <h2 className={telas.tituloDoCartao}>Semana da visita</h2>}

      {visita && (
        <>
          <p className={telas.apoio}>
            Semana da visita desde {dataCurta(visita.inicio)}. Superintendente:{" "}
            {visita.superintendente_nome}. Você escolhe os territórios à mão, e a fila
            não vale.
          </p>
          {campo.pausadas.length > 0 && (
            <p className={telas.apoio}>
              Pausados para a visita:{" "}
              {campo.pausadas
                .map(
                  (a) => `${numeroDe(a.territorio_id)} (${nomeDoDia(a.dia_da_semana)})`,
                )
                .join(", ")}
              . Voltam para as saídas quando a visita acabar.
            </p>
          )}
        </>
      )}

      {podeAlterar && aberto && visita === null && (
        <Ligar
          segunda={segunda}
          dirigentes={dirigentes}
          dias={dias}
          campo={campo}
          numeroDe={numeroDe}
          nomeDoDia={nomeDoDia}
          recarregar={recarregar}
          anunciar={anunciar}
          falhar={falhar}
          aoFechar={() => setAberto(false)}
        />
      )}
      {podeAlterar && aberto && visita !== null && (
        <Desligar
          segunda={segunda}
          superintendente={visita.superintendente_id}
          campo={campo}
          numeroDe={numeroDe}
          nomeDoDia={nomeDoDia}
          recarregar={recarregar}
          anunciar={anunciar}
          falhar={falhar}
          aoFechar={() => setAberto(false)}
        />
      )}
    </section>
  );
}

type Termino = { quem: string; data: string };

function Ligar({
  segunda,
  dirigentes,
  dias,
  campo,
  numeroDe,
  nomeDoDia,
  recarregar,
  anunciar,
  falhar,
  aoFechar,
}: {
  segunda: string;
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  campo: EstadoDoCampo;
  numeroDe: (id: number) => number | string;
  nomeDoDia: (dia: number) => string;
  recarregar: () => Promise<void>;
  anunciar: (mensagem: string) => void;
  falhar: (mensagem: string) => void;
  aoFechar: () => void;
}) {
  const emMaos = [...campo.atribuicoes].sort((a, b) => a.id - b.id);
  // O superintendente é o irmão marcado no cadastro: não se escolhe a cada visita.
  const superintendente = campo.superintendente;
  // Hoje, se hoje está na semana mostrada; senão, a segunda dela.
  const [inicio, setInicio] = useState(() => {
    const hoje = hojeLocal();
    return hoje >= segunda && hoje <= somarDias(segunda, 6) ? hoje : segunda;
  });
  const [escolha, setEscolha] = useState<"pausar" | "terminar">("pausar");
  // Quem dirigiu e quando cada território que estava em mãos terminou.
  const fixoDe = (a: Atribuicao) =>
    a.dirigente_id ??
    dias.find((d) => d.dia_da_semana === a.dia_da_semana)?.dirigentes[0] ??
    null;
  const [termino, setTermino] = useState<Record<number, Termino>>(() =>
    Object.fromEntries(
      emMaos.map((a) => [
        a.id,
        { quem: String(fixoDe(a) ?? ""), data: dataDoTermino(a, segunda) },
      ]),
    ),
  );
  const [ocupado, setOcupado] = useState(false);

  async function ligar(evento: FormEvent) {
    evento.preventDefault();
    if (!superintendente) {
      falhar("Marque um irmão como superintendente de circuito antes de ligar.");
      return;
    }
    if (!inicio) {
      falhar("Diga o dia em que a visita começa.");
      return;
    }
    setOcupado(true);
    try {
      if (escolha === "terminar") {
        // Confere todos antes de registrar o primeiro: não deixar metade feito.
        const faltando = emMaos.find((a) => !termino[a.id]?.quem);
        if (faltando) {
          falhar(
            `Escolha quem dirigiu o território ${numeroDe(faltando.territorio_id)}.`,
          );
          return;
        }
        for (const a of emMaos) {
          const t = termino[a.id];
          if (!t) continue;
          await registrarFeito({
            territorio_id: a.territorio_id,
            data: t.data,
            dirigente_id: Number(t.quem),
            saida_id: a.saida_id ?? undefined,
            atribuicao_id: a.id,
          });
        }
      }
      await iniciarVisita({ inicio, pausar: escolha === "pausar" });
      await recarregar();
      anunciar(
        emMaos.length === 0
          ? "Semana da visita ligada."
          : escolha === "pausar"
            ? `Semana da visita ligada. ${emMaos.length === 1 ? "O território" : "Os territórios"} em mãos ficou${emMaos.length === 1 ? "" : "ram"} pausado${emMaos.length === 1 ? "" : "s"}.`
            : "Semana da visita ligada. Os territórios em mãos foram terminados.",
      );
      aoFechar();
    } catch (falha) {
      // Pode ter terminado alguns antes de falhar: a tela mostra o que sobrou.
      falhar(motivoDaFalha(falha));
      await recarregar();
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form className={estilo.formulario} onSubmit={(e) => void ligar(e)} noValidate>
      {superintendente ? (
        <p className={telas.apoio}>
          Superintendente: {superintendente.nome}. Ele dirige tudo na semana da visita.
        </p>
      ) : (
        <p role="alert" className={telas.apoio}>
          Nenhum irmão está marcado como superintendente de circuito. Marque no
          cadastro, editando o irmão em <Link to="/irmaos">Irmãos</Link>, e volte aqui.
        </p>
      )}
      <div>
        <label className={campos.rotulo} htmlFor="visita-inicio">
          Começa em
        </label>
        <input
          id="visita-inicio"
          type="date"
          className={campos.campo}
          value={inicio}
          onChange={(e) => setInicio(e.target.value)}
        />
      </div>

      {emMaos.length > 0 && (
        <fieldset className={estilo.opcoes}>
          <legend className={campos.rotulo}>O que estava em mãos</legend>
          <label>
            <input
              type="radio"
              name="visita-em-maos"
              checked={escolha === "pausar"}
              onChange={() => setEscolha("pausar")}
            />{" "}
            Pausar e retomar depois da visita
          </label>
          <label>
            <input
              type="radio"
              name="visita-em-maos"
              checked={escolha === "terminar"}
              onChange={() => setEscolha("terminar")}
            />{" "}
            Terminar todos agora
          </label>
        </fieldset>
      )}

      {escolha === "terminar" &&
        emMaos.map((a) => {
          const titulo = `território ${numeroDe(a.territorio_id)}, ${nomeDoDia(a.dia_da_semana)}`;
          const t = termino[a.id];
          return (
            <div key={a.id} className={estilo.linha}>
              <label className={campos.rotulo} htmlFor={`visita-quem-${a.id}`}>
                Quem dirigiu ({titulo})
              </label>
              <select
                id={`visita-quem-${a.id}`}
                className={campos.campo}
                value={t?.quem ?? ""}
                onChange={(e) =>
                  setTermino((x) => ({
                    ...x,
                    [a.id]: { data: t?.data ?? "", quem: e.target.value },
                  }))
                }
              >
                <option value="">Escolha</option>
                {dirigentes.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome}
                  </option>
                ))}
              </select>
              <label className={campos.rotulo} htmlFor={`visita-data-${a.id}`}>
                Terminou em ({titulo})
              </label>
              <input
                id={`visita-data-${a.id}`}
                type="date"
                className={campos.campo}
                value={t?.data ?? ""}
                onChange={(e) =>
                  setTermino((x) => ({
                    ...x,
                    [a.id]: { quem: t?.quem ?? "", data: e.target.value },
                  }))
                }
              />
            </div>
          );
        })}

      <div className={botoes.acoes}>
        <button
          type="submit"
          className={`${botoes.botao} ${botoes.primario}`}
          disabled={ocupado || !superintendente}
        >
          Ligar a semana da visita
        </button>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario}`}
          onClick={aoFechar}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

type Destino = { escolha: "feito" | "fila"; data: string };

function Desligar({
  segunda,
  superintendente,
  campo,
  numeroDe,
  nomeDoDia,
  recarregar,
  anunciar,
  falhar,
  aoFechar,
}: {
  segunda: string;
  superintendente: number;
  campo: EstadoDoCampo;
  numeroDe: (id: number) => number | string;
  nomeDoDia: (dia: number) => string;
  recarregar: () => Promise<void>;
  anunciar: (mensagem: string) => void;
  falhar: (mensagem: string) => void;
  aoFechar: () => void;
}) {
  const emMaos = [...campo.atribuicoes].sort((a, b) => a.id - b.id);
  const [destino, setDestino] = useState<Record<number, Destino>>(() =>
    Object.fromEntries(
      emMaos.map((a) => [a.id, { escolha: "feito", data: dataDoTermino(a, segunda) }]),
    ),
  );
  const [ocupado, setOcupado] = useState(false);

  async function desligar() {
    setOcupado(true);
    try {
      for (const a of emMaos) {
        const d = destino[a.id];
        if (d?.escolha !== "feito") continue;
        await registrarFeito({
          territorio_id: a.territorio_id,
          data: d.data,
          dirigente_id: superintendente,
          saida_id: a.saida_id ?? undefined,
          atribuicao_id: a.id,
        });
      }
      await encerrarVisita(hojeLocal());
      await recarregar();
      const voltaram = campo.pausadas.length;
      anunciar(
        `Semana da visita encerrada.${
          voltaram > 0
            ? ` ${voltaram === 1 ? "O território pausado voltou" : `Os ${voltaram} territórios pausados voltaram`} para ${voltaram === 1 ? "a saída" : "as saídas"}.`
            : ""
        }`,
      );
      aoFechar();
    } catch (falha) {
      // Pode ter registrado alguns antes de falhar: a tela mostra o que sobrou.
      falhar(motivoDaFalha(falha));
      await recarregar();
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className={estilo.formulario}>
      {emMaos.length === 0 ? (
        <p className={telas.apoio}>Nada em mãos: é só desligar.</p>
      ) : (
        <p className={telas.apoio}>
          O que ficou em mãos na visita: cada território foi feito, ou volta para a fila
          sem contar como feito.
        </p>
      )}
      {emMaos.map((a) => {
        const titulo = `território ${numeroDe(a.territorio_id)}, ${nomeDoDia(a.dia_da_semana)}`;
        const d = destino[a.id];
        return (
          <fieldset key={a.id} className={`${estilo.opcoes} ${estilo.linha}`}>
            <legend className={campos.rotulo}>
              {titulo.charAt(0).toUpperCase() + titulo.slice(1)}
            </legend>
            <label>
              <input
                type="radio"
                name={`visita-destino-${a.id}`}
                checked={d?.escolha === "feito"}
                onChange={() =>
                  setDestino((x) => ({
                    ...x,
                    [a.id]: { escolha: "feito", data: d?.data ?? "" },
                  }))
                }
              />{" "}
              Foi feito <span className={telas.soLeitor}>({titulo})</span>
            </label>
            {d?.escolha === "feito" && (
              <>
                <label className={campos.rotulo} htmlFor={`visita-feito-${a.id}`}>
                  Foi feito em ({titulo})
                </label>
                <input
                  id={`visita-feito-${a.id}`}
                  type="date"
                  className={campos.campo}
                  value={d.data}
                  onChange={(e) =>
                    setDestino((x) => ({
                      ...x,
                      [a.id]: { escolha: "feito", data: e.target.value },
                    }))
                  }
                />
              </>
            )}
            <label>
              <input
                type="radio"
                name={`visita-destino-${a.id}`}
                checked={d?.escolha === "fila"}
                onChange={() =>
                  setDestino((x) => ({
                    ...x,
                    [a.id]: { escolha: "fila", data: d?.data ?? "" },
                  }))
                }
              />{" "}
              Volta para a fila <span className={telas.soLeitor}>({titulo})</span>
            </label>
          </fieldset>
        );
      })}
      <div className={botoes.acoes}>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.primario}`}
          disabled={ocupado}
          onClick={() => void desligar()}
        >
          Desligar a semana da visita
        </button>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario}`}
          onClick={aoFechar}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
