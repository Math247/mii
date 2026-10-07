import { NavLink } from "react-router";
import telas from "../telas/telas.module.css";

/**
 * As abas do Território: a fila (o trabalho da semana), o relatório (o registro
 * do que foi feito, só para ler) e o calendário (quem dirige e quais saídas
 * acontecem, data a data).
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
      <NavLink to="/territorio/calendario" className={telas.aba}>
        Calendário
      </NavLink>
    </nav>
  );
}
