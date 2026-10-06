import { NavLink } from "react-router";
import telas from "../telas/telas.module.css";

/**
 * As abas do Cadastro do campo: o cadastro dos territórios, os dias de campo
 * (com as saídas de cada um) e a campanha. O trabalho do dia a dia (a fila, a
 * semana e a mensagem) fica na tela Território; aqui moram as coisas que se mexem de vez em quando.
 */
export function AbasDoCampo() {
  return (
    <nav className={telas.abas} aria-label="Cadastro do campo">
      <NavLink to="/campo/territorios" className={telas.aba}>
        Territórios
      </NavLink>
      <NavLink to="/campo/dias" className={telas.aba}>
        Dias de campo
      </NavLink>
      <NavLink to="/campo/campanha" className={telas.aba}>
        Campanha
      </NavLink>
    </nav>
  );
}
