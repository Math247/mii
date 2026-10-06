import { useState } from "react";
import { Link } from "react-router";
import {
  type Dirigente,
  registrarFeito,
  type Territorio,
  urlDaFoto,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { Proposto } from "./formulariosDaRodada";
import lista from "./Irmas.module.css";
import telas from "./telas.module.css";
import { DIAS, useRodada } from "./useRodada";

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
 * A rodada do campo: o que já foi feito, quem tem o quê em mãos, e o que
 * falta. O Mii propõe o próximo território de quem acabou de terminar o
 * seu (o primeiro preferido do dia que falta); o dono aceita ou escolhe
 * outro. O sistema propõe e sinaliza, e nunca bloqueia.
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
    setErro,
    precisam,
    setPrecisam,
    nomeDe,
    titularDe,
    numeroDe,
    feitos,
    emMaos,
    depoisDeRegistrar,
    darTerritorio,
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
      <AbasDoTerritorio />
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
            território feito ou der o primeiro a um dirigente, na aba{" "}
            <Link to="/territorio/lancamentos">Lançamentos</Link>.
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

      {podeAlterar &&
        precisam.map((p) => (
          <Proposto
            key={`${p.dirigente_id ?? "dia"}-${p.dia_da_semana}`}
            precisa={p}
            nome={titularDe(p.dirigente_id, p.dia_da_semana)}
            territorios={territorios.filter((t) => !feitos.has(t.id))}
            aoDar={(id) => darTerritorio(p, id)}
            aoDispensar={() => setPrecisam((a) => a.filter((x) => x !== p))}
          />
        ))}

      {rodada?.campanha && (
        <section className={telas.cartao} aria-label="Campanha em andamento">
          <p className={telas.apoio}>
            Há uma campanha em andamento
            {rodada.campanha.nome ? ` (${rodada.campanha.nome})` : ""}: a rodada abaixo
            é a da campanha, e a rodada comum está em pausa.{" "}
            <Link to="/territorio/campanha">Ver a campanha</Link>
          </p>
        </section>
      )}

      <section className={telas.secao} aria-labelledby="andamento">
        <h2 id="andamento" className={telas.tituloDaSecao}>
          Em andamento
        </h2>
        {emMaos.length === 0 ? (
          <p className={telas.apoio}>Nenhum dirigente com território em mãos.</p>
        ) : (
          <ul className={lista.lista}>
            {emMaos.map((a) => (
              <EmAndamento
                key={a.id}
                titulo={`Território ${numeroDe(a.territorio_id)}`}
                apoio={
                  a.dirigente_id !== null
                    ? `${nomeDe(a.dirigente_id)} · ${DIAS[a.dia_da_semana - 1]}`
                    : `Território do dia · ${titularDe(null, a.dia_da_semana)}`
                }
                podeAlterar={podeAlterar}
                // O território é do dia. Nos dias com dirigente fixo, quem
                // terminou é um deles (registra-se o primeiro); nos outros, o
                // sábado e o domingo, quem dirigiu vem de fora e se escolhe aqui.
                dirigentesParaEscolher={
                  a.dirigente_id === null &&
                  !(
                    dias.find((d) => d.dia_da_semana === a.dia_da_semana)?.dirigentes
                      .length ?? 0
                  )
                    ? dirigentes
                    : undefined
                }
                aoTerminar={async (data, escolhido) => {
                  const quem =
                    a.dirigente_id ??
                    dias.find((d) => d.dia_da_semana === a.dia_da_semana)
                      ?.dirigentes[0] ??
                    escolhido;
                  if (quem === undefined) {
                    setErro("Escolha quem dirigiu.");
                    return;
                  }
                  try {
                    depoisDeRegistrar(
                      await registrarFeito({
                        territorio_id: a.territorio_id,
                        data,
                        dirigente_id: quem,
                      }),
                    );
                  } catch {
                    setErro("Não foi possível registrar.");
                  }
                }}
              />
            ))}
          </ul>
        )}
      </section>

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

function EmAndamento({
  titulo,
  apoio,
  podeAlterar,
  dirigentesParaEscolher,
  aoTerminar,
}: {
  titulo: string;
  apoio: string;
  podeAlterar: boolean;
  /** Só nos dias sem dirigente fixo: quem dirigiu precisa ser dito aqui. */
  dirigentesParaEscolher?: Dirigente[];
  aoTerminar: (data: string, dirigenteId?: number) => Promise<void>;
}) {
  const [data, setData] = useState(hojeLocal());
  const [quem, setQuem] = useState("");
  return (
    <li className={lista.linha}>
      <span className={lista.texto}>
        <span className={lista.nome}>{titulo}</span>
        <span className={lista.papel}>{apoio}</span>
      </span>
      {podeAlterar && (
        <span className={botoes.acoes}>
          {dirigentesParaEscolher && (
            <select
              className={campos.campo}
              value={quem}
              onChange={(e) => setQuem(e.target.value)}
              aria-label={`Quem dirigiu: ${titulo}, ${apoio}`}
            >
              <option value="">Quem dirigiu</option>
              {dirigentesParaEscolher.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
            </select>
          )}
          <input
            type="date"
            className={campos.campo}
            value={data}
            onChange={(e) => setData(e.target.value)}
            aria-label={`Data em que terminou: ${titulo}, ${apoio}`}
          />
          <button
            type="button"
            className={`${botoes.botao} ${botoes.primario}`}
            onClick={() => void aoTerminar(data, quem ? Number(quem) : undefined)}
          >
            Terminou{" "}
            <span className={telas.soLeitor}>
              {titulo}, {apoio}
            </span>
          </button>
        </span>
      )}
    </li>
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
