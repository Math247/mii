import { Link } from "react-router";
import { type Territorio, urlDaFoto } from "../api/cliente";
import { Aviso } from "../componentes/Aviso";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta } from "../datas";
import { FormularioFeito } from "./FormularioDeFeito";
import lista from "./Irmas.module.css";
import { MensagemDeSegunda } from "./MensagemDeSegunda";
import { SemanaDoCampo } from "./SemanaDoCampo";
import telas from "./telas.module.css";
import { DIAS, useCampo } from "./useCampo";

/**
 * O campo: a fila dos territórios (do feito há mais tempo ao feito há menos), o
 * que cada saída tem em mãos (a semana do campo) e a mensagem de segunda. O Mii
 * propõe o território de cada saída vazia; o dono aceita ou escolhe outro. O
 * sistema propõe e sinaliza, e nunca bloqueia.
 */
export function Campo({ podeAlterar }: { podeAlterar: boolean }) {
  const {
    territorios,
    dirigentes,
    dias,
    saidas,
    campo,
    fotos,
    erro,
    recado,
    todosOsTerritorios,
    setErro,
    setRecado,
    carregar,
    nomeDe,
    numeroDe,
    titularDe,
    depoisDeRegistrar,
  } = useCampo();

  const porId = new Map(territorios.map((t) => [t.id, t]));
  const fila = (campo?.fila ?? []).filter((n) => porId.has(n.territorio_id));
  // Os já cobertos desde o início da campanha: a fila já os põe por último.
  const cobertosNaCampanha = campo?.campanha
    ? fila.filter(
        (n) => n.ultima_vez !== null && n.ultima_vez >= (campo.campanha?.inicio ?? ""),
      ).length
    : 0;

  return (
    <>
      <Cabecalho titulo="Território" aba="Fila" />

      <section className={telas.cartao} aria-labelledby="fila">
        <h2 id="fila" className={telas.tituloDoCartao}>
          Fila dos territórios
        </h2>
        {campo === null ? (
          <p className={telas.apoio}>Carregando…</p>
        ) : (
          <p className={telas.apoio}>
            Do feito há mais tempo ao feito há menos: quem nunca foi feito vai primeiro.
            Cada saída leva o primeiro da fila entre os territórios que ela aceita.
          </p>
        )}
        {fila.length === 0 && campo !== null ? (
          <p className={telas.apoio}>Nenhum território cadastrado.</p>
        ) : (
          <ol className={lista.lista} aria-label="Fila dos territórios">
            {fila.map((n) => {
              const t = porId.get(n.territorio_id);
              if (!t) return null;
              const partes = [
                n.ultima_vez
                  ? `Feito em ${dataCurta(n.ultima_vez)}`
                  : "Nunca foi feito",
                n.em_maos_no_dia !== null ? `em mãos ${emDia(n.em_maos_no_dia)}` : null,
              ].filter(Boolean);
              return (
                <LinhaDeTerritorio
                  key={t.id}
                  territorio={t}
                  apoio={partes.join(" · ")}
                  temFoto={fotos.territorios.includes(t.id)}
                />
              );
            })}
          </ol>
        )}
        {fotos.geral && (
          <p className={telas.apoio}>
            <a href={urlDaFoto("geral")} target="_blank" rel="noopener noreferrer">
              Ver o mapa dos territórios
            </a>
          </p>
        )}
      </section>

      {campo?.campanha && (
        <section className={telas.cartao} aria-label="Campanha em andamento">
          <p className={telas.apoio}>
            Há uma campanha em andamento
            {campo.campanha.nome ? ` (${campo.campanha.nome})` : ""}, desde{" "}
            {dataCurta(campo.campanha.inicio)}: {cobertosNaCampanha} de {fila.length}{" "}
            territórios já cobertos. Os que ainda não foram feitos desde o início vêm
            primeiro na fila. <Link to="/campo/campanha">Ver a campanha</Link>
          </p>
        </section>
      )}

      <SemanaDoCampo
        territorios={territorios}
        dirigentes={dirigentes}
        dias={dias}
        saidas={saidas}
        campo={campo}
        podeAlterar={podeAlterar}
        recarregar={carregar}
        anunciar={(m) => {
          setErro(null);
          setRecado(m);
        }}
        falhar={setErro}
      />

      <MensagemDeSegunda
        territorios={todosOsTerritorios}
        dirigentes={dirigentes}
        dias={dias}
        saidas={saidas}
        campo={campo}
        anunciar={(m) => {
          setErro(null);
          setRecado(m);
        }}
      />

      {podeAlterar && (
        <details className={`${telas.cartao} ${telas.recolhido}`}>
          <summary>Registrar território feito</summary>
          <FormularioFeito
            territorios={territorios}
            dirigentes={dirigentes}
            numeroDe={numeroDe}
            nomeDe={nomeDe}
            titularDe={titularDe}
            aoRegistrar={depoisDeRegistrar}
            aoFalhar={setErro}
          />
        </details>
      )}

      {/* O aviso do que a pessoa acabou de fazer (Preencher, Salvar, Terminou...):
          preso ao pé da janela, para aparecer onde ela apertou e não no topo da
          página, fora do olho. Fica até ser fechado ou trocado pelo seguinte. */}
      {(erro !== null || recado) && (
        <div className={telas.avisoFixo}>
          <Aviso
            texto={erro ?? recado ?? ""}
            tipo={erro !== null ? "erro" : "sucesso"}
            aoFechar={() => {
              setErro(null);
              setRecado(null);
            }}
          />
        </div>
      )}
    </>
  );
}

/** "na quinta", "no sábado": onde um território está em mãos. */
function emDia(dia: number): string {
  const nome = DIAS[dia - 1]?.toLowerCase() ?? "";
  return dia >= 6 ? `no ${nome}` : `na ${nome}`;
}

function LinhaDeTerritorio({
  territorio,
  apoio,
  temFoto,
}: {
  territorio: Territorio;
  apoio: string;
  temFoto: boolean;
}) {
  return (
    <li className={lista.linha}>
      <span className={lista.texto}>
        <span className={lista.nome}>
          {territorio.cor && (
            <span
              className={telas.amostra}
              style={{ backgroundColor: territorio.cor }}
              aria-hidden="true"
            />
          )}
          Território {territorio.numero}
        </span>
        <span className={lista.papel}>
          {apoio}
          {temFoto && (
            <>
              {" · "}
              <a
                href={urlDaFoto(territorio.id)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ver a foto{" "}
                <span className={telas.soLeitor}>
                  do território {territorio.numero}
                </span>
              </a>
            </>
          )}
        </span>
      </span>
    </li>
  );
}
