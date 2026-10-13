import { Link, useParams } from "react-router";
import { dataValida, diaDaData, lugaresDaData } from "../calendario";
import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Aviso } from "../componentes/Aviso";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta, mesPorExtenso } from "../datas";
import { useEscala } from "./CalendarioDoCampo";
import estilo from "./CalendarioDoCampo.module.css";
import { EdicaoDoDia } from "./EdicaoDoDia";
import telas from "./telas.module.css";
import { DIAS, useCampo } from "./useCampo";

/**
 * Um dia do calendário do campo, numa tela própria: é o que o celular abre ao
 * tocar no dia, onde um popup não teria espaço para os seletores. O link de volta
 * leva ao mês da data, e o voltar do navegador também.
 */
export function DiaDoCalendario({ podeAlterar }: { podeAlterar: boolean }) {
  const { data = "" } = useParams();
  const valida = dataValida(data);
  const { dias, saidas, dirigentes, todosOsTerritorios, campo } = useCampo();
  // Uma data inválida não vai ao servidor: a tela só diz que ela não existe.
  const { calendario, erro, setErro, carregar } = useEscala(
    valida ? data : null,
    valida ? data : null,
  );
  const anoMes = valida ? data.slice(0, 7) : null;
  const titulo = valida ? `${DIAS[diaDaData(data) - 1]}, ${dataCurta(data)}` : "Data";

  return (
    <>
      <Cabecalho titulo="Território" aba={`Calendário · ${titulo}`} />
      <AbasDoTerritorio />

      <section className={telas.cartao} aria-labelledby="titulo-do-dia">
        <Link
          to={
            anoMes !== null
              ? `/territorio/calendario?mes=${anoMes}`
              : "/territorio/calendario"
          }
          className={estilo.voltar}
        >
          <span aria-hidden="true">‹ </span>
          {anoMes !== null
            ? `Voltar a ${mesPorExtenso(`${anoMes}-01`)}`
            : "Voltar ao calendário"}
        </Link>
        <h2 id="titulo-do-dia" className={telas.tituloDoCartao}>
          {titulo}
        </h2>
        {!valida && <p className={telas.apoio}>Esta data não existe.</p>}
        {valida && erro !== null && (
          <Aviso texto={erro} tipo="erro" aoFechar={() => setErro(null)} />
        )}
        {valida && calendario === null && erro === null && (
          <p className={telas.apoio}>Carregando…</p>
        )}
        {valida &&
          calendario !== null &&
          campo !== null &&
          (lugaresDaData(data, dias, saidas).length === 0 ? (
            <p className={telas.apoio}>Este dia não tem campo.</p>
          ) : (
            <EdicaoDoDia
              data={data}
              ctx={{ calendario, dias, saidas, campo }}
              dirigentes={dirigentes}
              todosOsTerritorios={todosOsTerritorios}
              podeAlterar={podeAlterar}
              aoGravar={carregar}
            />
          ))}
      </section>
    </>
  );
}
