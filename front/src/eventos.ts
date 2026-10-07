import type { Evento } from "./api/cliente";

/**
 * Contas de semana com datas ISO (`aaaa-mm-dd`), feitas em UTC para o
 * fuso do aparelho não deslocar o dia.
 */

function paraData(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function paraIso(data: Date): string {
  return data.toISOString().slice(0, 10);
}

export function somarDias(iso: string, dias: number): string {
  const d = paraData(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return paraIso(d);
}

/**
 * A data mais recente, até `hoje` (inclusive), que cai no dia da semana pedido
 * (1 = segunda ... 7 = domingo). É onde o "Terminou" da semana do campo começa:
 * o território de um dia termina nesse dia, e o servidor descobre de que dia é o
 * registro pelo dia da semana da data. Com a data de "hoje", terminar na quarta o
 * território da terça seria entendido como outro território feito na quarta.
 */
export function ultimaOcorrenciaDoDia(dia: number, hoje: string): string {
  const atual = ((paraData(hoje).getUTCDay() + 6) % 7) + 1; // segunda = 1
  return somarDias(hoje, -((atual - dia + 7) % 7));
}

/**
 * A próxima vez que o dia da semana (1 = segunda ... 7 = domingo) acontece, a
 * partir de hoje, contando hoje. É o dia em que o dirigente sai com o território
 * que se está dando agora à saída.
 */
export function proximaOcorrenciaDoDia(dia: number, hoje: string): string {
  const atual = ((paraData(hoje).getUTCDay() + 6) % 7) + 1; // segunda = 1
  return somarDias(hoje, (dia - atual + 7) % 7);
}

/** A quarta-feira da semana (segunda a domingo) em que a data cai. */
export function quartaDaSemana(iso: string): string {
  const dia = paraData(iso).getUTCDay(); // domingo = 0
  const desdeSegunda = (dia + 6) % 7;
  return somarDias(iso, 2 - desdeSegunda);
}

/** As quartas-feiras de um mês (`aaaa-mm`). */
export function quartasDoMes(anoMes: string): string[] {
  const quartas: string[] = [];
  let dia = `${anoMes}-01`;
  while (dia.startsWith(anoMes)) {
    if (paraData(dia).getUTCDay() === 3) quartas.push(dia);
    dia = somarDias(dia, 1);
  }
  return quartas;
}

export function somarMeses(anoMes: string, meses: number): string {
  const [ano, mes] = anoMes.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(ano, mes - 1 + meses, 1));
  return d.toISOString().slice(0, 7);
}

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export function diaDaSemana(iso: string): string {
  return DIAS[paraData(iso).getUTCDay()] ?? "";
}

/**
 * O que dizer de uma semana com evento: o que muda, e a descrição se houver
 * ("Reunião na terça — Visita do superintendente").
 */
export function textoDoEvento(e: Evento): string {
  const base =
    e.tipo === "sem_reuniao"
      ? "Sem reunião"
      : e.dia
        ? `Reunião na ${diaDaSemana(e.dia)}`
        : "Reunião em outro dia";
  return e.descricao ? `${base} — ${e.descricao}` : base;
}

/** O dia em que a reunião acontece: a quarta, ou o dia do evento. */
export function diaDaReuniao(quarta: string, e: Evento | undefined): string {
  return e?.tipo === "muda_dia" && e.dia ? e.dia : quarta;
}

/**
 * Soma meses a uma data. Se o dia não existe no mês de chegada (31 de janeiro
 * mais um mês), cai no último dia dele.
 */
export function somarMesesAData(iso: string, meses: number): string {
  const [ano = 0, mes = 1, dia = 1] = iso.split("-").map(Number);
  const alvo = new Date(Date.UTC(ano, mes - 1 + meses, 1));
  const ultimo = new Date(
    Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0),
  ).getUTCDate();
  alvo.setUTCDate(Math.min(dia, ultimo));
  return paraIso(alvo);
}
