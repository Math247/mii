import type {
  CalendarioDoCampo,
  DiaDoCampo,
  DoLugar,
  EstadoDoCampo,
  Saida,
} from "./api/cliente";
import { somarDias, somarMeses } from "./eventos";
import { segundaDaSemana } from "./mensagem";
import { type Lugar, lugaresDoDia } from "./saidas";

/** Todas as datas do mês (aaaa-mm), de dia 1 ao último. */
export function datasDoMes(anoMes: string): string[] {
  const ultimo = somarDias(`${somarMeses(anoMes, 1)}-01`, -1);
  const datas: string[] = [];
  for (let d = `${anoMes}-01`; d <= ultimo; d = somarDias(d, 1)) datas.push(d);
  return datas;
}

/** O dia da semana ISO (segunda = 1) de uma data. */
export function diaDaData(data: string): number {
  return ((new Date(`${data}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

/**
 * As casas da grade do mês, de segunda a domingo: da segunda da semana do dia 1
 * ao domingo da semana do último, para que toda linha tenha sete. As casas de
 * fora do mês levam a data delas (é a identidade da casa), e a tela as deixa
 * vazias. A semana começa na segunda porque é assim que o campo conta a semana.
 */
export function gradeDoMes(anoMes: string): string[] {
  const datas = datasDoMes(anoMes);
  const primeiro = datas[0] ?? `${anoMes}-01`;
  const ultimo = datas[datas.length - 1] ?? primeiro;
  const de = somarDias(primeiro, 1 - diaDaData(primeiro));
  const ate = somarDias(ultimo, 7 - diaDaData(ultimo));
  const casas: string[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) casas.push(d);
  return casas;
}

/** Se o texto é uma data aaaa-mm-dd que existe no calendário. */
export function dataValida(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const d = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}

/** O que a tela precisa saber do campo para dizer como está um lugar numa data. */
export type ContextoDoCalendario = {
  calendario: CalendarioDoCampo;
  dias: DiaDoCampo[];
  saidas: Saida[];
  campo: EstadoDoCampo | null;
};

/** Como está um lugar (dia e posição) numa data: o que a grade resume e o dia edita. */
export type SituacaoDoLugar = {
  /** O dirigente dito na escala; nulo: valem os fixos do dia. */
  dirigenteId: number | null;
  /** A casa do domingo escolhida para a data. */
  casaId: number | null;
  semSaida: boolean;
  /** O nome da casa que, escolhida, derrubou este lugar (só se desfaz trocando a casa). */
  pelaCasa: string | null;
  /** Sem repetir o mesmo território, quando o dado vem duplicado. */
  territorios: DoLugar[];
  /** De quarta a domingo na semana da visita: dirige o superintendente. */
  naVisita: boolean;
  /** A semana fechada não se altera: nada do que tem data nela. */
  fechada: boolean;
};

/** Os lugares de uma data com campo; nenhum se o dia está desligado ou sem saída. */
export function lugaresDaData(
  data: string,
  dias: DiaDoCampo[],
  saidas: Saida[],
): Lugar[] {
  const dia = diaDaData(data);
  if (!dias.some((d) => d.ativo && d.dia_da_semana === dia)) return [];
  return lugaresDoDia(saidas, dia);
}

/**
 * A semana da visita: a que está ligada, ou a marcada em Eventos (mesmo meses
 * antes de ligar). Nela, de quarta a domingo dirige o superintendente (ADR 0023).
 */
export function semanaDaVisita(data: string, ctx: ContextoDoCalendario): boolean {
  const segunda = segundaDaSemana(data);
  const visita = ctx.campo?.visita ?? null;
  return (
    (visita !== null && segunda === segundaDaSemana(visita.inicio)) ||
    (ctx.calendario.semanas_de_visita ?? []).includes(segunda)
  );
}

export function situacaoDoLugar(
  data: string,
  posicao: number,
  ctx: ContextoDoCalendario,
): SituacaoDoLugar {
  const { calendario, saidas, campo } = ctx;
  const escalado = calendario.escala.find(
    (e) => e.data === data && e.posicao === posicao,
  );
  const marca = calendario.sem_saida.find(
    (m) => m.data === data && m.posicao === posicao,
  );
  const doLugar = calendario.territorios.filter(
    (t) => t.data === data && t.posicao === posicao,
  );
  return {
    dirigenteId: escalado?.dirigente_id ?? null,
    casaId: escalado?.saida_id ?? null,
    semSaida: marca !== undefined,
    pelaCasa: saidas.find((x) => x.id === marca?.pela_casa)?.nome ?? null,
    territorios: Array.from(new Map(doLugar.map((t) => [t.territorio_id, t])).values()),
    naVisita: semanaDaVisita(data, ctx) && diaDaData(data) >= 3,
    fechada: (campo?.semanas_fechadas ?? []).includes(segundaDaSemana(data)),
  };
}
