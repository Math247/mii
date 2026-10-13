import { Link } from "react-router";
import type { EstadoDoCampo, Territorio } from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { dataCurta } from "../datas";
import { somarDias } from "../eventos";
import { segundaDaSemana } from "../mensagem";
import telas from "./telas.module.css";
import { DIAS } from "./useCampo";

type Props = {
  /** A segunda-feira da semana mostrada (a da visita, quando ela está ligada). */
  segunda: string;
  territorios: Territorio[];
  campo: EstadoDoCampo | null;
  /** A semana foi marcada como visita em Eventos. */
  semanaDeVisita: boolean;
  /** O papel `territorio`: não vê Irmãos, então o aviso não leva até lá. */
  soCampo?: boolean;
};

/**
 * O que a tela diz sobre a semana da visita do superintendente. Não há chave: a visita
 * **liga sozinha** na semana de um evento marcado como visita (ADR 0015) e acaba em
 * "Fechar a semana" (ADR 0016). Ligada, o dono escolhe os territórios à mão, em cada
 * dia, sem a fila, e o dirigente de tudo é o superintendente (ADR 0012).
 *
 * Aqui só se informa: a visita em andamento, o que ficou pausado, o lembrete de
 * fechar depois do domingo e o motivo de ela não ter ligado (sem superintendente
 * marcado no cadastro, ou já encerrada).
 */
export function SemanaDaVisita({
  segunda,
  territorios,
  campo,
  semanaDeVisita,
  soCampo = false,
}: Props) {
  if (campo === null) return null;
  const visita = campo.visita ?? null;
  const numeroDe = (id: number) => territorios.find((t) => t.id === id)?.numero ?? "?";
  const nomeDoDia = (dia: number) => (DIAS[dia - 1] ?? "").toLowerCase();

  if (visita === null) {
    if (!semanaDeVisita) return null;
    return (
      <section className={telas.cartao} aria-label="Semana da visita">
        <h2 className={telas.tituloDoCartao}>Semana da visita</h2>
        {campo.superintendente === null ? (
          <p role="alert" className={telas.apoio}>
            Esta semana tem a visita do superintendente (cadastrada em Eventos), mas
            nenhum irmão está marcado como superintendente de circuito.{" "}
            {soCampo ? (
              "Peça ao administrador para marcar no cadastro do irmão: a visita liga sozinha depois."
            ) : (
              <>
                Marque no cadastro, editando o irmão em <Link to="/irmaos">Irmãos</Link>
                : a visita liga sozinha depois.
              </>
            )}
          </p>
        ) : hojeLocal() < somarDias(segunda, 2) ? (
          // A visita só liga na quarta (ADR 0023): até lá, segunda e terça incluídas, ela
          // ainda vem, e não "já foi encerrada".
          <p className={telas.apoio}>
            A visita do superintendente é nesta semana (cadastrada em Eventos). Ela liga
            sozinha na quarta, dia {dataCurta(somarDias(segunda, 2))}; a terça segue
            normal.
          </p>
        ) : (
          <p className={telas.apoio}>A visita desta semana já foi encerrada.</p>
        )}
      </section>
    );
  }

  return (
    <section className={telas.cartao} aria-label="Semana da visita">
      <h2 className={telas.tituloDoCartao}>Semana da visita</h2>
      <p className={telas.apoio}>
        Semana da visita desde {dataCurta(visita.inicio)}. Superintendente:{" "}
        {visita.superintendente_nome}. Você escolhe os territórios à mão, e a fila não
        vale. A visita acaba em Fechar a semana.
      </p>
      {hojeLocal() > somarDias(segundaDaSemana(visita.inicio), 6) && (
        <p role="status" className={telas.apoio}>
          A semana da visita acabou. Use Fechar a semana, abaixo: o que ficou em mãos
          volta para a fila (ou é dado como feito) e o que estava pausado volta para as
          saídas.
        </p>
      )}
      {campo.pausadas.length > 0 && (
        <p className={telas.apoio}>
          Pausados para a visita:{" "}
          {campo.pausadas
            .map((a) => `${numeroDe(a.territorio_id)} (${nomeDoDia(a.dia_da_semana)})`)
            .join(", ")}
          . Voltam para as saídas quando a visita acabar.
        </p>
      )}
    </section>
  );
}
