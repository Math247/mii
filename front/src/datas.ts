/**
 * Datas de reunião, que são dias e não instantes.
 *
 * A API manda `"2026-09-23"`. A armadilha: `new Date("2026-09-23")` lê
 * isso como meia-noite **em UTC**, e formatar esse instante no fuso da
 * máquina, no Brasil (UTC-3), dá o dia 22 às nove da noite. A tela
 * mostraria toda data de reunião um dia antes.
 *
 * A saída aqui é tratar o dia como dia em UTC dos dois lados: criá-lo em
 * UTC e formatá-lo em UTC. Assim o resultado não depende do fuso de quem
 * abre a página -- nem do fuso do container que roda os testes.
 */

function comoDiaEmUtc(iso: string): Date {
  const [ano = 0, mes = 1, dia = 1] = iso.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia));
}

/** "23/09/2026". Sem passar por `Date`, então sem fuso nenhum. */
export function dataCurta(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

const DIA_DA_SEMANA = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  timeZone: "UTC",
});

/** "quarta-feira, 23/09/2026". */
export function dataLonga(iso: string): string {
  return `${DIA_DA_SEMANA.format(comoDiaEmUtc(iso))}, ${dataCurta(iso)}`;
}

/**
 * A data da última parte, como a fila mostra: "07/10" no ano corrente e
 * "07/10/2025" nos outros. Sem o ano, uma data do ano passado pareceria
 * recente, e mentiria sobre a posição de quem está na fila.
 */
export function dataDaFila(iso: string, anoAtual: number): string {
  const [ano, mes, dia] = iso.split("-");
  return Number(ano) === anoAtual ? `${dia}/${mes}` : `${dia}/${mes}/${ano}`;
}
