import { NavLink } from "react-router";
import telas from "../telas/telas.module.css";

/** As abas do Território: a rodada, o cadastro dos territórios e os dias de campo. */
export function AbasDoTerritorio() {
  return (
    <nav className={telas.abas} aria-label="Território">
      <NavLink to="/territorio" end className={telas.aba}>
        Rodada
      </NavLink>
      <NavLink to="/territorio/lancamentos" className={telas.aba}>
        Lançamentos
      </NavLink>
      <NavLink to="/territorio/campanha" className={telas.aba}>
        Campanha
      </NavLink>
      <NavLink to="/territorio/cadastro" className={telas.aba}>
        Territórios
      </NavLink>
      <NavLink to="/territorio/dias" className={telas.aba}>
        Dias de campo
      </NavLink>
      <NavLink to="/territorio/mensagem" className={telas.aba}>
        Mensagem
      </NavLink>
    </nav>
  );
}
