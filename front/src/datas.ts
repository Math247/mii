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

/**
 * Os dias de uma pessoa em outras datas do mês da reunião, para a etiqueta
 * da regra do mês: "em outubro, no dia 21" ou "em outubro, nos dias 7 e 21".
 * O mês por extenso deixa a regra à vista: é por ele que 28/10 e 4/11 não
 * se tocam. Recebe datas ISO do mesmo mês.
 */
export function diasDoMes(dias: string[]): string {
  const primeiro = dias[0];
  if (!primeiro) return "";
  const mes = mesPorExtenso(primeiro);
  const numeros = dias.map((d) => String(Number(d.slice(8, 10))));
  const ultimo = numeros.pop();
  const lista = numeros.length > 0 ? `${numeros.join(", ")} e ${ultimo}` : ultimo;
  return `em ${mes}, ${dias.length === 1 ? "no dia" : "nos dias"} ${lista}`;
}

/** O nome do mês de uma data ISO: "outubro". */
export function mesPorExtenso(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(
    comoDiaEmUtc(iso),
  );
}

/**
 * O fato da regra do mês, para a opção e a fila: com uma parte, o dia
 * ("parte em 21/10"); com duas ou mais, só a contagem e o mês ("2 partes em
 * outubro"). A opção do `<select>` é cortada no celular, e uma lista de datas
 * empurraria o resto para fora.
 */
export function partesNoMes(dias: string[], anoAtual: number): string {
  const primeiro = dias[0];
  if (!primeiro) return "";
  if (dias.length === 1) return `parte em ${dataDaFila(primeiro, anoAtual)}`;
  return `${dias.length} partes em ${mesPorExtenso(primeiro)}`;
}

/**
 * A primeira quarta-feira, de hoje em diante, que ainda não tem reunião
 * registrada. É a data que Registrar semana propõe ao abrir: quem monta o
 * mês segue a fila das quartas, e a terça que acontece duas vezes no ano é
 * escolhida à mão. Hoje conta, se for quarta e ainda estiver sem registro.
 */
export function proximaQuartaLivre(hoje: string, registradas: string[]): string {
  const ocupadas = new Set(registradas);
  const dia = comoDiaEmUtc(hoje);
  // 3 = quarta-feira. O avanço até ela vai de 0 a 6 dias.
  dia.setUTCDate(dia.getUTCDate() + ((3 - dia.getUTCDay() + 7) % 7));
  while (ocupadas.has(dia.toISOString().slice(0, 10))) {
    dia.setUTCDate(dia.getUTCDate() + 7);
  }
  return dia.toISOString().slice(0, 10);
}
