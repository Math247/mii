import { NavLink } from "react-router";
import telas from "../telas/telas.module.css";

/**
 * As abas do Cadastro do campo: o cadastro dos territórios, os dias de campo,
 * as saídas (o que cada uma aceita) e a campanha. O trabalho do dia a dia (a semana, a mensagem e a rodada) fica
 * na tela Território; aqui moram as coisas que se mexem de vez em quando.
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
      <NavLink to="/campo/saidas" className={telas.aba}>
        Saídas
      </NavLink>
      <NavLink to="/campo/campanha" className={telas.aba}>
        Campanha
      </NavLink>
    </nav>
  );
}
