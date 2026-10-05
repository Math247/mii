import { dataCurta } from "./datas";
import { diaDaSemana, somarDias } from "./eventos";

/** Uma linha da mensagem: um dia de campo, quem dirige e o território. */
export type LinhaDaMensagem = {
  /** A data do dia (aaaa-mm-dd). */
  data: string;
  /** Quem dirige; vazio quando ainda não se escolheu. */
  dirigente: string | null;
  /** Com "@" (o dirigente fixo, marcado no grupo) ou sem (fim de semana). */
  marcar: boolean;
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
 *     - Sábado(Dirigente) - 21
 *
 * Nos dias do dirigente fixo, ele é marcado com "@" e há um espaço antes
 * do parêntese; nos outros (o fim de semana), o nome vai sem "@" e colado.
 * Sem dirigente escolhido, o parêntese some. Sem território, vai um traço.
 */
export function mensagemDeSegunda(segunda: string, linhas: LinhaDaMensagem[]): string {
  const cabecalho = `Os territórios da semana ${dataCurta(segunda).slice(0, 5)}:`;
  const corpo = linhas.map((l) => {
    const dia = nomeDoDia(l.data);
    const quem =
      l.dirigente === null ? "" : l.marcar ? ` (@${l.dirigente})` : `(${l.dirigente})`;
    return `- ${dia}${quem} - ${l.territorio ?? SEM_TERRITORIO}`;
  });
  return [cabecalho, "", ...corpo].join("\n");
}
