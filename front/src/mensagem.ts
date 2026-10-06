import { dataCurta } from "./datas";
import { diaDaSemana, somarDias } from "./eventos";

/** Uma linha da mensagem: um dia de campo, quem dirige e o território. */
export type LinhaDaMensagem = {
  /** A data do dia (aaaa-mm-dd). */
  data: string;
  /** Quem dirige; vazio quando ainda não se escolheu. */
  dirigente: string | null;
  /** A casa da saída, quando a saída tem opções (as casas do domingo). */
  casa?: string | null;
  /** O número do território; vazio quando o dia ainda não tem um. */
  territorio: number | null;
};

const SEM_TERRITORIO = "—";

/** O nome do dia com a primeira letra maiúscula: "Terça". */
function nomeDoDia(data: string): string {
  const nome = diaDaSemana(data);
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

/**
 * A segunda-feira da semana de uma data (segunda a domingo). A mensagem sai
 * na segunda e leva a data dela no cabeçalho.
 */
export function segundaDaSemana(iso: string): string {
  const dia = new Date(`${iso}T00:00:00Z`).getUTCDay(); // domingo = 0
  return somarDias(iso, -((dia + 6) % 7));
}

/**
 * O texto que o dono manda no grupo, no formato dele:
 *
 *     Os territórios da semana 28/09:
 *
 *     - Terça (@Dirigente) - 24
 *     - Sábado (@Dirigente) - 21
 *     - Domingo (Casa, @Dirigente) - 22
 *
 * O dirigente é sempre marcado com "@", em qualquer dia, e há um espaço antes
 * do parêntese. Na saída com casa, a casa vem antes do dirigente. Sem dirigente
 * nem casa, o parêntese some. Sem território, vai um traço.
 */
export function mensagemDeSegunda(segunda: string, linhas: LinhaDaMensagem[]): string {
  const cabecalho = `Os territórios da semana ${dataCurta(segunda).slice(0, 5)}:`;
  const corpo = linhas.map((l) => {
    const dia = nomeDoDia(l.data);
    const partes = [
      l.casa ?? null,
      l.dirigente === null ? null : `@${l.dirigente}`,
    ].filter((x): x is string => x !== null);
    const quem = partes.length > 0 ? ` (${partes.join(", ")})` : "";
    return `- ${dia}${quem} - ${l.territorio ?? SEM_TERRITORIO}`;
  });
  return [cabecalho, "", ...corpo].join("\n");
}
