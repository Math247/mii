import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import { somarDias } from "../eventos";
import estilo from "./SeletorDeSemana.module.css";

/** "Semana do dia 05/10/2026": a data da segunda-feira, que abre a semana. */
export function tituloDaSemana(segunda: string): string {
  return `Semana do dia ${dataCurta(segunda)}`;
}

/**
 * A semana do campo: a segunda-feira que dá a data de cada dia (terça é a segunda
 * mais um, quarta mais dois...). As setas andam de sete em sete dias. Com `fixa`,
 * as setas ficam paradas: na semana da visita, a semana é a dela.
 */
export function SeletorDeSemana({
  segunda,
  aoMudar,
  fixa,
}: {
  segunda: string;
  aoMudar: (segunda: string) => void;
  fixa?: boolean;
}) {
  return (
    <div className={estilo.barra}>
      <button
        type="button"
        className={`${botoes.botao} ${botoes.secundario} ${estilo.seta}`}
        onClick={() => aoMudar(somarDias(segunda, -7))}
        disabled={fixa}
        aria-label="Semana anterior"
      >
        <span aria-hidden="true">‹</span>
      </button>
      <p className={estilo.titulo} aria-live="polite">
        {tituloDaSemana(segunda)}
        {fixa ? " (a da visita)" : ""}
      </p>
      <button
        type="button"
        className={`${botoes.botao} ${botoes.secundario} ${estilo.seta}`}
        onClick={() => aoMudar(somarDias(segunda, 7))}
        disabled={fixa}
        aria-label="Próxima semana"
      >
        <span aria-hidden="true">›</span>
      </button>
    </div>
  );
}
