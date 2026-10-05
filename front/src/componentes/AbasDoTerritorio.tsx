import { NavLink } from "react-router";
import telas from "../telas/telas.module.css";

/** As duas abas do Território: os territórios e os dias de campo. */
export function AbasDoTerritorio() {
  return (
    <nav className={telas.abas} aria-label="Território">
      <NavLink to="/territorio" end className={telas.aba}>
        Territórios
      </NavLink>
      <NavLink to="/territorio/dias" className={telas.aba}>
        Dias de campo
      </NavLink>
    </nav>
  );
}
