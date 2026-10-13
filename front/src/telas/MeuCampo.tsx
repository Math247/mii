import { useCallback, useEffect, useState } from "react";
import {
  buscarMeuCampo,
  type MeuCampo as Dados,
  type MinhaSaida,
  urlDaFoto,
} from "../api/cliente";
import { AvisoNaVespera } from "../componentes/AvisoNaVespera";
import { Cabecalho } from "../componentes/Cabecalho";
import { EnqueteDoDia } from "../componentes/EnqueteDoDia";
import { LinkDaFoto } from "../componentes/LinkDaFoto";
import { NotaDoTerritorio } from "../componentes/NotaDoTerritorio";
import { dataLonga } from "../datas";
import { somarDias } from "../eventos";
import lista from "./Irmas.module.css";
import estilo from "./telas.module.css";

/**
 * Meu campo: as saídas que eu dirijo nesta semana e na seguinte, com o
 * território de cada uma (ADR 0018).
 *
 * É a tela inteira de quem tem o papel `dirigente`, e mais uma entrada para
 * quem tem outro papel e também dirige. Quem decide o que aparece é o
 * servidor, com a mesma regra da Mensagem de segunda (a visita, a escala do
 * Calendário, os dirigentes fixos); aqui só se mostra.
 */
export function MeuCampo() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState(false);

  // Também depois de responder a enquete: a resposta volta no `relato`.
  const carregar = useCallback((vale: () => boolean = () => true) => {
    buscarMeuCampo()
      .then((d) => {
        if (vale()) setDados(d);
      })
      .catch(() => {
        if (vale()) setErro(true);
      });
  }, []);

  useEffect(() => {
    let vale = true;
    carregar(() => vale);
    return () => {
      vale = false;
    };
  }, [carregar]);

  const seguinte = dados ? somarDias(dados.segunda, 7) : "";
  const semanas = dados
    ? [
        {
          id: "esta-semana",
          titulo: "Esta semana",
          saidas: dados.saidas.filter((s) => s.data < seguinte),
        },
        {
          id: "proxima-semana",
          titulo: "Próxima semana",
          saidas: dados.saidas.filter((s) => s.data >= seguinte),
        },
      ]
    : [];

  return (
    <>
      <Cabecalho titulo="Meu campo" />

      {erro && (
        <p role="alert" className={estilo.apoio}>
          Não foi possível carregar. Verifique a internet e recarregue.
        </p>
      )}
      {!dados && !erro && <p className={estilo.apoio}>Carregando…</p>}

      {semanas.map((semana) => (
        <section key={semana.id} className={estilo.secao} aria-labelledby={semana.id}>
          <h2 id={semana.id} className={estilo.tituloDaSecao}>
            {semana.titulo}
          </h2>
          {semana.saidas.length === 0 ? (
            <p className={estilo.apoio}>Você não dirige nesta semana.</p>
          ) : (
            <ul className={lista.lista}>
              {semana.saidas.map((s) => (
                <Saida
                  key={`${s.data}-${s.posicao}`}
                  saida={s}
                  hoje={dados?.hoje ?? ""}
                  aoResponder={() => carregar()}
                />
              ))}
            </ul>
          )}
        </section>
      ))}

      {dados && <AvisoNaVespera />}
    </>
  );
}

function Saida({
  saida,
  hoje,
  aoResponder,
}: {
  saida: MinhaSaida;
  /** A enquete só vale para o que já aconteceu: hoje ou antes. */
  hoje: string;
  aoResponder: () => void;
}) {
  // "sábado, 10/10/2026", com a saída quando o dia tem mais de uma.
  const quando = [
    dataLonga(saida.data),
    saida.varios_no_dia ? `saída ${saida.posicao}` : null,
    saida.casa,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className={lista.linha}>
      <span className={lista.texto}>
        <span className={lista.nome}>{quando}</span>
        {saida.territorios.length === 0 ? (
          <span className={lista.papel}>Território ainda não definido.</span>
        ) : (
          saida.territorios.map((t) => (
            <span key={t.id} className={lista.papel}>
              {t.cor && (
                <span
                  className={estilo.amostra}
                  style={{ backgroundColor: t.cor }}
                  aria-hidden="true"
                />
              )}
              Território {t.numero}
              {/* A enquete do dia: terminou, continua ou não houve campo. Uma vez só. */}
              {t.atribuicao_id !== null && saida.data <= hoje && (
                <EnqueteDoDia
                  data={saida.data}
                  territorio={t}
                  aoResponder={aoResponder}
                />
              )}
              {/* Até onde foi feito: as quadras só se leem aqui (quem errou na
                  enquete avisa o administrador, que corrige); a observação o
                  dirigente escreve, e quem altera o campo lê a mesma. */}
              {t.atribuicao_id !== null && (
                <NotaDoTerritorio
                  key={`${t.atribuicao_id}-${(t.quadras_feitas ?? []).join()}-${(t.quadras_em_parte ?? []).join()}-${t.nota ?? ""}`}
                  atribuicaoId={t.atribuicao_id}
                  inicial={t}
                  podeEditar
                  soObservacao
                />
              )}
              {t.tem_foto && (
                <>
                  <img
                    className={estilo.fotoDoTerritorio}
                    src={urlDaFoto(t.id)}
                    alt={`Mapa do território ${t.numero}`}
                    loading="lazy"
                  />
                  <LinkDaFoto destino={t.id} titulo={`Território ${t.numero}`}>
                    Ver a foto
                  </LinkDaFoto>
                </>
              )}
            </span>
          ))
        )}
      </span>
    </li>
  );
}
