import { useMemo, useRef, useState } from "react";
import type {
  DiaDoCampo,
  Dirigente,
  EstadoDoCampo,
  Saida,
  Territorio,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { somarDias } from "../eventos";
import { type LinhaDaMensagem, mensagemDeSegunda, segundaDaSemana } from "../mensagem";
import { chaveDoLugar, lugaresDoDia } from "../saidas";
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
 * de cada dia. O dirigente vai escrito depois do "@" em todos os dias, para
 * facilitar a marcação no grupo.
 *
 * Usa o que foi **salvo** na semana do campo, e não os rascunhos: uma mensagem
 * com um território que ninguém gravou seria um erro silencioso. Os dados vêm
 * da tela Território, e por isso o texto se atualiza sozinho ao salvar.
 *
 * Um dia com mais de uma saída (o domingo) tem uma linha por saída, e **cada
 * saída tem o seu "Quem dirige"**. Onde a saída tem variantes (as casas), o
 * parêntese leva o nome da casa e, se você escolheu quem dirige, o dirigente
 * (com "@") depois dela; nas outras, só o dirigente.
 */
export function MensagemDeSegunda({
  territorios,
  dirigentes,
  dias: todosOsDias,
  saidas,
  campo,
  anunciar,
}: {
  territorios: Territorio[];
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  saidas: Saida[];
  campo: EstadoDoCampo | null;
  /** O aviso destacado da tela, para dizer que copiou. */
  anunciar: (mensagem: string) => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [data, setData] = useState(hojeLocal());
  // Quem dirige cada saída, pela chave do lugar (dia e posição).
  const [escolhas, setEscolhas] = useState<Record<string, number | "">>({});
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
  // Na semana da visita o superintendente dirige tudo, e a alternância da terça fica
  // de lado (e não avança ao copiar).
  const visita = campo?.visita ?? null;
  // O superintendente não é necessariamente "dirigente do campo": entra na lista só
  // durante a visita, no topo.
  const quemPodeDirigir: { id: number; nome: string }[] = visita
    ? [
        { id: visita.superintendente_id, nome: visita.superintendente_nome },
        ...dirigentes.filter((x) => x.id !== visita.superintendente_id),
      ]
    : dirigentes;
  const valorDe = (dia: number, posicao: number): number | "" =>
    escolhas[chaveDoLugar(dia, posicao)] ??
    (visita ? visita.superintendente_id : sugestoes.current[dia]) ??
    "";
  /** As saídas de cada dia; o dia sem saída cadastrada conta como uma só. */
  const posicoesDe = (dia: number): number[] => {
    const lugares = lugaresDoDia(saidas, dia);
    return lugares.length === 0 ? [1] : lugares.map((l) => l.posicao);
  };

  const segunda = data ? segundaDaSemana(data) : segundaDaSemana(hojeLocal());

  const linhas: LinhaDaMensagem[] = dias.flatMap((d) => {
    const data = somarDias(segunda, d.dia_da_semana - 1);
    const numeroDe = (id: number | undefined) =>
      territorios.find((t) => t.id === id)?.numero ?? null;
    const lugares = lugaresDoDia(saidas, d.dia_da_semana);
    return posicoesDe(d.dia_da_semana).flatMap((posicao) => {
      // A saída que não acontece nesta semana não entra na mensagem.
      if (
        (campo?.sem_saida ?? []).some((m) => m.data === data && m.posicao === posicao)
      ) {
        return [];
      }
      const escolhido = valorDe(d.dia_da_semana, posicao);
      const nome =
        escolhido === ""
          ? null
          : (quemPodeDirigir.find((x) => x.id === escolhido)?.nome ?? null);
      // Um lugar pode ter mais de um território em mãos (o fim de semana).
      const doLugar = (campo?.atribuicoes ?? [])
        .filter(
          (x) =>
            x.dia_da_semana === d.dia_da_semana &&
            x.posicao === posicao &&
            (x.dirigente_id === null || x.dirigente_id === escolhido),
        )
        .sort((x, y) => x.id - y.id);
      const variantes = lugares.find((l) => l.posicao === posicao)?.variantes ?? [];
      const casa = variantes.length > 1;
      const nomeDaCasa = casa
        ? variantes.find((v) => v.id === doLugar[0]?.saida_id)?.nome
        : undefined;
      return [
        {
          data,
          dirigente: nome,
          casa: nomeDaCasa ?? null,
          territorios: doLugar.flatMap((x) => numeroDe(x.territorio_id) ?? []),
        },
      ];
    });
  });

  const texto = mensagemDeSegunda(segunda, linhas);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      for (const d of dias) {
        // Num dia de dois dirigentes que se alternam, vale o da primeira saída.
        const escolhido = valorDe(d.dia_da_semana, posicoesDe(d.dia_da_semana)[0] ?? 1);
        if (!visita && d.dirigentes.length > 1 && typeof escolhido === "number") {
          guardarUltimo(d.dia_da_semana, escolhido);
        }
      }
      anunciar("Mensagem copiada. É só colar no grupo.");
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
        }}
      />

      {dias.map((d) => {
        const opcoes =
          d.dirigentes.length > 0 && !visita
            ? dirigentes.filter((x) => d.dirigentes.includes(x.id))
            : quemPodeDirigir;
        const nomeDoDia = DIAS[d.dia_da_semana - 1] ?? "";
        if (!visita && opcoes.length <= 1 && d.dirigentes.length > 0) return null;
        const posicoes = posicoesDe(d.dia_da_semana);
        return posicoes.map((posicao) => {
          const chave = chaveDoLugar(d.dia_da_semana, posicao);
          const nomeDoLugar =
            posicoes.length > 1 ? `${nomeDoDia} ${posicao}` : nomeDoDia;
          return (
            <div key={chave} className={campos.grupo}>
              <label className={campos.rotulo} htmlFor={`quem-${chave}`}>
                Quem dirige {d.dia_da_semana >= 6 ? "no" : "na"} {nomeDoLugar}
              </label>
              <select
                id={`quem-${chave}`}
                className={campos.campo}
                value={valorDe(d.dia_da_semana, posicao)}
                onChange={(e) => {
                  setEscolhas((atuais) => ({
                    ...atuais,
                    [chave]: e.target.value === "" ? "" : Number(e.target.value),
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
        });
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
      </div>
      <p className={campos.apoio}>
        Saída sem território mostra um traço: dê o território na semana do campo. O "@"
        já vai no texto; ao colar no WhatsApp, é só escolher a pessoa.
      </p>
    </section>
  );
}
