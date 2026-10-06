import { useMemo, useRef, useState } from "react";
import type { DiaDoCampo, Dirigente, EstadoDaRodada, Territorio } from "../api/cliente";
import { hojeLocal } from "../ausencias";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { somarDias } from "../eventos";
import { type LinhaDaMensagem, mensagemDeSegunda, segundaDaSemana } from "../mensagem";
import telas from "./telas.module.css";

const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

/** Lembra, no aparelho, quem dirigiu a última vez num dia de dois dirigentes. */
const chaveDoUltimo = (dia: number) => `mii.mensagem.ultimo.${dia}`;

function lerUltimo(dia: number): number | null {
  try {
    const valor = window.localStorage.getItem(chaveDoUltimo(dia));
    return valor === null ? null : Number(valor);
  } catch {
    return null;
  }
}

function guardarUltimo(dia: number, dirigente: number) {
  try {
    window.localStorage.setItem(chaveDoUltimo(dia), String(dirigente));
  } catch {
    // Sem armazenamento, a alternância volta a começar pelo primeiro.
  }
}

/**
 * Num dia com mais de um dirigente fixo, eles se alternam semana a semana:
 * sugere o que vem depois de quem dirigiu na última mensagem copiada.
 */
function sugerido(dia: DiaDoCampo): number | "" {
  const fixos = dia.dirigentes;
  if (fixos.length === 0) return "";
  const ultimo = lerUltimo(dia.dia_da_semana);
  const posicao = ultimo === null ? -1 : fixos.indexOf(ultimo);
  return fixos[(posicao + 1) % fixos.length] ?? "";
}

/**
 * A mensagem de segunda: o texto que o dono manda no grupo com o território
 * de cada dia. O "@" do WhatsApp é feito por ele no grupo, ao colar; aqui o
 * nome vai escrito depois do "@" para facilitar a marcação.
 *
 * Usa o que foi **salvo** na semana do campo, e não os rascunhos: uma mensagem
 * com um território que ninguém gravou seria um erro silencioso. Os dados vêm
 * da tela Território, e por isso o texto se atualiza sozinho ao salvar.
 */
export function MensagemDeSegunda({
  territorios,
  dirigentes,
  dias: todosOsDias,
  rodada,
}: {
  territorios: Territorio[];
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  rodada: EstadoDaRodada | null;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [copiada, setCopiada] = useState(false);
  const [data, setData] = useState(hojeLocal());
  const [escolhas, setEscolhas] = useState<Record<number, number | "">>({});
  const dias = useMemo(() => todosOsDias.filter((x) => x.ativo), [todosOsDias]);

  // A sugestão de quem dirige é calculada **uma vez**, na primeira vez que os
  // dias chegam, e junto com eles: o seletor nunca aparece vazio por um
  // instante. Uma recarga (depois de Salvar semana) não a recalcula: a
  // alternância dos dois dirigentes da terça só avança ao copiar a mensagem.
  const sugestoes = useRef<Record<number, number | "">>({});
  const jaSugeriu = useRef(false);
  if (!jaSugeriu.current && dias.length > 0) {
    jaSugeriu.current = true;
    sugestoes.current = Object.fromEntries(
      dias.map((d) => [d.dia_da_semana, sugerido(d)]),
    );
  }
  const valorDe = (dia: number): number | "" =>
    escolhas[dia] ?? sugestoes.current[dia] ?? "";

  const segunda = data ? segundaDaSemana(data) : segundaDaSemana(hojeLocal());

  const linhas: LinhaDaMensagem[] = dias.map((d) => {
    const escolhido = valorDe(d.dia_da_semana);
    const nome =
      escolhido === ""
        ? null
        : (dirigentes.find((x) => x.id === escolhido)?.nome ?? null);
    const atribuicao = (rodada?.atribuicoes ?? []).find(
      (a) =>
        a.dia_da_semana === d.dia_da_semana &&
        (a.dirigente_id === null || a.dirigente_id === escolhido),
    );
    const territorio = territorios.find((t) => t.id === atribuicao?.territorio_id);
    return {
      data: somarDias(segunda, d.dia_da_semana - 1),
      dirigente: nome,
      marcar: d.dirigentes.length > 0,
      territorio: territorio?.numero ?? null,
    };
  });

  const texto = mensagemDeSegunda(segunda, linhas);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      for (const d of dias) {
        const escolhido = valorDe(d.dia_da_semana);
        if (d.dirigentes.length > 1 && typeof escolhido === "number") {
          guardarUltimo(d.dia_da_semana, escolhido);
        }
      }
      setCopiada(true);
    } catch {
      setErro("Não foi possível copiar. Selecione o texto e copie à mão.");
    }
  }

  return (
    <section className={telas.cartao} aria-labelledby="mensagem">
      <h2 id="mensagem" className={telas.tituloDoCartao}>
        Mensagem de segunda
      </h2>
      <p className={telas.apoio}>
        O texto para o grupo, com o território de cada dia de campo. A mensagem usa o
        que foi salvo na semana do campo.
      </p>
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}

      <label className={campos.rotulo} htmlFor="mensagem-data">
        Uma data da semana
      </label>
      <input
        id="mensagem-data"
        type="date"
        className={campos.campo}
        value={data}
        onChange={(e) => {
          setData(e.target.value);
          setCopiada(false);
        }}
      />

      {dias.map((d) => {
        const opcoes =
          d.dirigentes.length > 0
            ? dirigentes.filter((x) => d.dirigentes.includes(x.id))
            : dirigentes;
        const nomeDoDia = DIAS[d.dia_da_semana - 1] ?? "";
        if (opcoes.length <= 1 && d.dirigentes.length > 0) return null;
        return (
          <div key={d.dia_da_semana} className={campos.grupo}>
            <label className={campos.rotulo} htmlFor={`quem-${d.dia_da_semana}`}>
              Quem dirige {d.dia_da_semana >= 6 ? "no" : "na"} {nomeDoDia}
            </label>
            <select
              id={`quem-${d.dia_da_semana}`}
              className={campos.campo}
              value={valorDe(d.dia_da_semana)}
              onChange={(e) => {
                setCopiada(false);
                setEscolhas((atuais) => ({
                  ...atuais,
                  [d.dia_da_semana]:
                    e.target.value === "" ? "" : Number(e.target.value),
                }));
              }}
            >
              <option value="">Ninguém</option>
              {opcoes.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nome}
                </option>
              ))}
            </select>
          </div>
        );
      })}

      <label className={campos.rotulo} htmlFor="mensagem-texto">
        Mensagem
      </label>
      <textarea
        id="mensagem-texto"
        className={campos.campo}
        readOnly
        rows={Math.max(4, linhas.length + 3)}
        value={texto}
        onFocus={(e) => e.currentTarget.select()}
      />
      <div className={botoes.acoes}>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.primario}`}
          onClick={() => void copiar()}
        >
          Copiar mensagem
        </button>
        <span role="status" className={telas.apoio}>
          {copiada ? "✓ Copiada." : ""}
        </span>
      </div>
      <p className={campos.apoio}>
        Dia sem território mostra um traço: dê o território na semana do campo. A
        marcação com "@" é feita por você no WhatsApp, ao colar.
      </p>
    </section>
  );
}
