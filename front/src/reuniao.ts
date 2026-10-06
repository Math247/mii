import { hojeLocal } from "./ausencias";
import { quartaDaSemana } from "./eventos";

/**
 * A data com que Registrar semana abre: a reunião da semana de hoje, que é
 * a quarta-feira (e, se a semana tem um evento de reunião em outro dia, a
 * tela leva a data a esse dia sozinha).
 *
 * Mora numa função só porque depende do relógio: os testes a mantêm vazia,
 * para cada um escolher a sua data, e um teste próprio a liga.
 */
export function dataInicialDaReuniao(): string {
  return quartaDaSemana(hojeLocal());
}
