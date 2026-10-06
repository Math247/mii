import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Cabecalho } from "../componentes/Cabecalho";
import campos from "../estilos/formulario.module.css";
import { FormularioAtribuir, FormularioFeito, Proposto } from "./formulariosDaRodada";
import telas from "./telas.module.css";
import { useRodada } from "./useRodada";

/**
 * Os lançamentos manuais da rodada: registrar um território feito (para
 * lançar o que já foi feito, ou quando o dirigente fez outro) e dar um
 * território a um dia ou dirigente (para começar, trocar ou corrigir). O dia
 * a dia passa pela aba Rodada, com "Terminou" e a proposta do próximo.
 */
export function Lancamentos({ podeAlterar }: { podeAlterar: boolean }) {
  const {
    territorios,
    dirigentes,
    dias,
    rodada,
    erro,
    recado,
    setErro,
    precisam,
    setPrecisam,
    nomeDe,
    titularDe,
    numeroDe,
    feitos,
    depoisDeRegistrar,
    darTerritorio,
  } = useRodada();

  return (
    <>
      <Cabecalho titulo="Território" aba="Lançamentos" />
      <AbasDoTerritorio />
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      <p role="status" className={telas.apoio}>
        {recado}
      </p>

      {!podeAlterar ? (
        <section className={telas.cartao}>
          <p className={telas.apoio}>
            Esta conta pode consultar a rodada, mas lançar territórios é para quem
            administra o campo.
          </p>
        </section>
      ) : rodada === null ? (
        <p className={telas.apoio}>Carregando…</p>
      ) : (
        <>
          {precisam.map((p) => (
            <Proposto
              key={`${p.dirigente_id ?? "dia"}-${p.dia_da_semana}`}
              precisa={p}
              nome={titularDe(p.dirigente_id, p.dia_da_semana)}
              territorios={territorios.filter((t) => !feitos.has(t.id))}
              aoDar={(id) => darTerritorio(p, id)}
              aoDispensar={() => setPrecisam((a) => a.filter((x) => x !== p))}
            />
          ))}
          <FormularioFeito
            territorios={territorios.filter((t) => !feitos.has(t.id))}
            dirigentes={dirigentes}
            numeroDe={numeroDe}
            nomeDe={nomeDe}
            titularDe={titularDe}
            aoRegistrar={depoisDeRegistrar}
            aoFalhar={setErro}
          />
          <FormularioAtribuir
            territorios={territorios}
            dirigentes={dirigentes}
            dias={dias}
            aoAtribuir={(p, territorioId) => darTerritorio(p, territorioId)}
          />
        </>
      )}
    </>
  );
}
