import { NavLink } from "react-router";
import telas from "../telas/telas.module.css";

/**
 * As duas abas da reunião: a semana (onde se registra) e o mês (onde se
 * olha, só para ler). Como no Hourglass, que alterna entre Semana e Mês.
 */
export function AbasDaSemana() {
  return (
    <nav className={telas.abas} aria-label="Reunião">
      <NavLink to="/semana" className={telas.aba}>
        Semana
      </NavLink>
      <NavLink to="/mes" className={telas.aba}>
        Mês
      </NavLink>
    </nav>
  );
}
