import { NavLink } from "react-router";
import telas from "../telas/telas.module.css";

/**
 * As duas abas do Território: a fila (o trabalho da semana) e o relatório
 * (o registro do que foi feito, só para ler).
 */
export function AbasDoTerritorio() {
  return (
    <nav className={telas.abas} aria-label="Território">
      <NavLink to="/territorio" end className={telas.aba}>
        Fila
      </NavLink>
      <NavLink to="/territorio/relatorio" className={telas.aba}>
        Relatório
      </NavLink>
    </nav>
  );
}
