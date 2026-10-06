import { Link } from "react-router";
import { type Territorio, urlDaFoto } from "../api/cliente";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta } from "../datas";
import campos from "../estilos/formulario.module.css";
import { FormularioFeito } from "./formulariosDaRodada";
import lista from "./Irmas.module.css";
import { MensagemDeSegunda } from "./MensagemDeSegunda";
import { SemanaDoCampo } from "./SemanaDoCampo";
import telas from "./telas.module.css";
import { useRodada } from "./useRodada";

// O que cada quadrado do mapa quer dizer, na ordem em que a rodada anda.
const LEGENDA = [
  { estado: "feito", texto: "Já foi feito nesta rodada" },
  { estado: "andamento", texto: "Está com um dirigente agora" },
  { estado: "falta", texto: "Ainda falta" },
] as const;

const TEXTO_DO_ESTADO = {
  feito: "feito",
  andamento: "em andamento",
  falta: "falta",
} as const;

/**
 * A rodada do campo: o que já foi feito, o que cada dia tem em mãos (a semana
 * do campo) e o que falta. O Mii propõe o território de cada dia vazio; o dono
 * aceita ou escolhe outro. O sistema propõe e sinaliza, e nunca bloqueia.
 */
export function Rodada({ podeAlterar }: { podeAlterar: boolean }) {
  const {
    territorios,
    dirigentes,
    dias,
    rodada,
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
    feitos,
    emMaos,
    depoisDeRegistrar,
  } = useRodada();

  const total = territorios.length;
  const estadoDe = (id: number): "feito" | "andamento" | "falta" =>
    feitos.has(id)
      ? "feito"
      : emMaos.some((a) => a.territorio_id === id)
        ? "andamento"
        : "falta";
  const contagem = { feito: 0, andamento: 0, falta: 0 };
  for (const t of territorios) contagem[estadoDe(t.id)]++;
  const feitosAgora = contagem.feito;

  return (
    <>
      <Cabecalho titulo="Território" aba="Rodada" />
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      <p role="status" className={telas.apoio}>
        {recado}
      </p>

      <section className={telas.cartao} aria-labelledby="resumo">
        <h2 id="resumo" className={telas.tituloDoCartao}>
          Rodada
        </h2>
        {rodada === null ? (
          <p className={telas.apoio}>Carregando…</p>
        ) : rodada.rodada_id === null ? (
          <p className={telas.apoio}>
            Nenhuma rodada em andamento. Ela começa quando você registrar o primeiro
            território feito ou der o primeiro a um dia, na semana do campo, abaixo.
          </p>
        ) : (
          <p className={telas.apoio}>
            Desde {dataCurta(rodada.inicio ?? "")}: {feitosAgora} de {total} territórios
            feitos.
          </p>
        )}
        {territorios.length > 0 && (
          <>
            <ul
              className={telas.contagens}
              aria-label="Quantos territórios em cada situação"
            >
              <li>
                <span className={telas.numeroGrande}>{contagem.feito}</span> feitos
              </li>
              <li>
                <span className={telas.numeroGrande}>{contagem.andamento}</span> em
                andamento
              </li>
              <li>
                <span className={telas.numeroGrande}>{contagem.falta}</span> faltam
              </li>
            </ul>
            <ul className={telas.mosaico} aria-label="Mapa da rodada">
              {territorios.map((t) => {
                const estado = estadoDe(t.id);
                return (
                  <li
                    key={t.id}
                    className={`${telas.ladrilho} ${telas[`ladrilho_${estado}`]}`}
                    style={t.cor ? { borderBottomColor: t.cor } : undefined}
                  >
                    <span aria-hidden="true">{t.numero}</span>
                    <span className={telas.soLeitor}>
                      Território {t.numero}: {TEXTO_DO_ESTADO[estado]}
                    </span>
                  </li>
                );
              })}
            </ul>
            <ul className={telas.legendaDoMapa} aria-label="Legenda do mapa da rodada">
              {LEGENDA.map(({ estado, texto }) => (
                <li key={estado}>
                  {/* O quadrado da legenda usa as mesmas classes do mapa, para
                      os dois nunca divergirem. É só enfeite: o significado
                      está no texto ao lado. */}
                  <span
                    aria-hidden="true"
                    className={`${telas.ladrilho} ${telas[`ladrilho_${estado}`]} ${telas.ladrilhoDeLegenda}`}
                  />
                  {texto}
                </li>
              ))}
            </ul>
            <p className={campos.apoio}>
              A faixa colorida embaixo de cada quadrado é a cor do território.
            </p>
          </>
        )}
      </section>

      {rodada?.campanha && (
        <section className={telas.cartao} aria-label="Campanha em andamento">
          <p className={telas.apoio}>
            Há uma campanha em andamento
            {rodada.campanha.nome ? ` (${rodada.campanha.nome})` : ""}: a rodada abaixo
            é a da campanha, e a rodada comum está em pausa.{" "}
            <Link to="/campo/campanha">Ver a campanha</Link>
          </p>
        </section>
      )}

      <SemanaDoCampo
        territorios={territorios}
        dirigentes={dirigentes}
        dias={dias}
        rodada={rodada}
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
        rodada={rodada}
      />

      {podeAlterar && (
        <details className={`${telas.cartao} ${telas.recolhido}`}>
          <summary>Registrar território feito</summary>
          <FormularioFeito
            territorios={territorios.filter((t) => !feitos.has(t.id))}
            dirigentes={dirigentes}
            numeroDe={numeroDe}
            nomeDe={nomeDe}
            titularDe={titularDe}
            aoRegistrar={depoisDeRegistrar}
            aoFalhar={setErro}
          />
        </details>
      )}

      {fotos.geral && (
        <p className={telas.apoio}>
          <a href={urlDaFoto("geral")} target="_blank" rel="noopener noreferrer">
            Ver o mapa dos territórios
          </a>
        </p>
      )}

      <section className={telas.secao} aria-labelledby="faltam">
        <h2 id="faltam" className={telas.tituloDaSecao}>
          Faltam
        </h2>
        {territorios.length === 0 ? (
          <p className={telas.apoio}>Nenhum território cadastrado.</p>
        ) : contagem.falta === 0 ? (
          <p className={telas.apoio}>
            Nenhum território falta: todos foram feitos ou estão em mãos.
          </p>
        ) : (
          <ul className={lista.lista}>
            {territorios
              .filter((t) => estadoDe(t.id) === "falta")
              .map((t) => (
                <LinhaDeTerritorio
                  key={t.id}
                  territorio={t}
                  apoio="Ainda não foi feito nesta rodada"
                  temFoto={fotos.territorios.includes(t.id)}
                />
              ))}
          </ul>
        )}
      </section>

      <section className={telas.secao} aria-labelledby="feitos">
        <h2 id="feitos" className={telas.tituloDaSecao}>
          Feitos
        </h2>
        {contagem.feito === 0 ? (
          <p className={telas.apoio}>Nenhum território feito nesta rodada.</p>
        ) : (
          <ul className={lista.lista}>
            {territorios
              .filter((t) => estadoDe(t.id) === "feito")
              .map((t) => {
                const feito = feitos.get(t.id);
                return (
                  <LinhaDeTerritorio
                    key={t.id}
                    territorio={t}
                    apoio={
                      feito
                        ? `Feito em ${dataCurta(feito.data)} por ${nomeDe(feito.dirigente_id)}`
                        : ""
                    }
                    temFoto={fotos.territorios.includes(t.id)}
                  />
                );
              })}
          </ul>
        )}
      </section>
    </>
  );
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
