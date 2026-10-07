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
 * as setas ficam paradas: na semana da visita, a semana é a dela. Com
 * `proximaBloqueada`, só a seta da próxima semana fica parada, e o texto diz por quê
 * (a semana seguinte só se mostra depois de fechar esta).
 */
export function SeletorDeSemana({
  segunda,
  aoMudar,
  fixa,
  proximaBloqueada,
}: {
  segunda: string;
  aoMudar: (segunda: string) => void;
  fixa?: boolean;
  proximaBloqueada?: boolean;
}) {
  return (
    <>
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
          disabled={fixa || proximaBloqueada}
          aria-label="Próxima semana"
        >
          <span aria-hidden="true">›</span>
        </button>
      </div>
      {proximaBloqueada && !fixa && (
        <p className={estilo.dica}>
          A semana seguinte só aparece depois de fechar esta: use Fechar a semana.
        </p>
      )}
    </>
  );
}
