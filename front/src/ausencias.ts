/**
 * As ausências no front: o que se diz a partir das datas.
 *
 * As datas são dias ("2026-10-12"), e não instantes: comparar as strings
 * ISO dá a ordem certa, sem passar por `Date` e sem o fuso no meio.
 */

import type { Ausencia } from "./api/cliente";
import { dataDaFila } from "./datas";

/**
 * Hoje, no aparelho de quem está usando. Não `toISOString()`, que dá o dia
 * em UTC: às nove da noite em São Paulo ele já é amanhã.
 */
export function hojeLocal(agora: Date = new Date()): string {
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function diaSeguinte(iso: string): string {
  const [ano = 0, mes = 1, dia = 1] = iso.split("-").map(Number);
  const seguinte = new Date(Date.UTC(ano, mes - 1, dia + 1));
  return seguinte.toISOString().slice(0, 10);
}

/**
 * O último dia do período contínuo que cobre `data`, ou `null` se ela não
 * está ausente. Ausências coladas (uma termina no dia 12, a outra começa
 * no 13) ou sobrepostas são um período só -- é a mesma conta do backend.
 */
export function ausenteAte(ausencias: Ausencia[], data: string): string | null {
  const ordenadas = [...ausencias]
    .filter((a) => a.fim >= data)
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.fim.localeCompare(b.fim));
  let ate: string | null = null;
  for (const a of ordenadas) {
    if (ate === null) {
      if (a.inicio > data) break;
      ate = a.fim;
    } else if (a.inicio <= diaSeguinte(ate)) {
      if (a.fim > ate) ate = a.fim;
    } else {
      break;
    }
  }
  return ate;
}

/** As que ainda valem (em andamento e futuras) e as que já passaram. */
export function separarAusencias(
  ausencias: Ausencia[],
  hoje: string,
): { vigentes: Ausencia[]; passadas: Ausencia[] } {
  const porInicio = [...ausencias].sort(
    (a, b) => a.inicio.localeCompare(b.inicio) || a.fim.localeCompare(b.fim),
  );
  return {
    vigentes: porInicio.filter((a) => a.fim >= hoje),
    passadas: porInicio.filter((a) => a.fim < hoje),
  };
}

export function emAndamento(ausencia: Ausencia, hoje: string): boolean {
  return ausencia.inicio <= hoje && ausencia.fim >= hoje;
}

/** "05/10 a 12/10", ou só "07/10" quando é um dia. */
export function periodo(ausencia: Ausencia, anoAtual: number): string {
  const inicio = dataDaFila(ausencia.inicio, anoAtual);
  if (ausencia.inicio === ausencia.fim) return inicio;
  return `${inicio} a ${dataDaFila(ausencia.fim, anoAtual)}`;
}

/**
 * A etiqueta de quem está ausente hoje. "Ausente até hoje" soaria como
 * "esteve ausente até agora"; quando o último dia é hoje, é "Ausente hoje".
 */
export function textoDeAusente(ate: string, hoje: string, anoAtual: number): string {
  return ate === hoje ? "Ausente hoje" : `Ausente até ${dataDaFila(ate, anoAtual)}`;
}

/** A primeira ausência que já cobre parte do período novo, se houver. */
export function sobreposta(
  ausencias: Ausencia[],
  inicio: string,
  fim: string,
): Ausencia | null {
  return ausencias.find((a) => a.inicio <= fim && a.fim >= inicio) ?? null;
}
