import { useRef, useState } from "react";
import { Link } from "react-router";
import type { Territorio } from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Aviso } from "../componentes/Aviso";
import { Cabecalho } from "../componentes/Cabecalho";
import { LinkDaFoto } from "../componentes/LinkDaFoto";
import { SeletorDeSemana } from "../componentes/SeletorDeSemana";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { somarDias } from "../eventos";
import { segundaDaSemana } from "../mensagem";
import { CorrigirOFechamento } from "./CorrigirOFechamento";
import { FecharASemana } from "./FecharASemana";
import { FormularioFeito } from "./FormularioDeFeito";
import lista from "./Irmas.module.css";
import { MensagemDeSegunda } from "./MensagemDeSegunda";
import { SemanaDaVisita } from "./SemanaDaVisita";
import { SemanaDoCampo } from "./SemanaDoCampo";
import telas from "./telas.module.css";
import { DIAS, useCampo } from "./useCampo";
import { useEscala } from "./useEscala";

// O que cada quadrado do mosaico quer dizer.
const LEGENDA = [
  { estado: "andamento", texto: "Está em mãos de uma saída agora" },
  { estado: "livre", texto: "Livre" },
] as const;

const TEXTO_DO_ESTADO = {
  andamento: "em mãos agora",
  livre: "livre",
} as const;

/**
 * O campo: a fila dos territórios (do feito há mais tempo ao feito há menos), o
 * que cada saída tem em mãos (a semana do campo) e a mensagem de segunda. O Mii
 * propõe o território de cada saída vazia; o dono aceita ou escolhe outro. O
 * sistema propõe e sinaliza, e nunca bloqueia.
 */
export function Campo({
  podeAlterar,
  soCampo = false,
}: {
  podeAlterar: boolean;
  /** O papel `territorio`: sem Irmãos para onde apontar. */
  soCampo?: boolean;
}) {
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

  // A semana mostrada, pela segunda-feira. Abre na de hoje, ou na da visita quando ela
  // está ligada; as setas andam também durante a visita, para corrigir o fechamento
  // das semanas de antes dela (ADR 0025).
  const [segundaEscolhida, setSegundaEscolhida] = useState<string | null>(null);
  const visitaLigada = campo?.visita ?? null;
  const segundaDaVisita = visitaLigada ? segundaDaSemana(visitaLigada.inicio) : null;
  const segunda = segundaEscolhida ?? segundaDaVisita ?? segundaDaSemana(hojeLocal());
  // A visita ligada só vale na semana dela. Nas outras, a tela é a de uma semana comum:
  // fechar uma semana antiga não pode encerrar a visita, e o superintendente não dirige.
  const visita = segundaDaVisita === segunda ? visitaLigada : null;
  const campoMostrado =
    campo !== null && visita === null && visitaLigada !== null
      ? { ...campo, visita: null }
      : campo;
  // Quem dirige e a casa de cada lugar nesta semana, montados no Calendário.
  const { escala, semanaDeVisita, proximaDeVisita, pronta } = useEscala(segunda);
  // Depois de Fechar a semana, a semana seguinte se preenche sozinha (uma vez por pedido).
  const pedidos = useRef(0);
  const [pedidoDePreencher, setPedidoDePreencher] = useState<{
    id: number;
    excluidos: number[];
    resumo: string;
  } | null>(null);

  // O aviso de semana em aberto: a anterior já passou (há pouco), tem território em
  // mãos e o dono ainda não a fechou. Um território que continua atravessa semanas,
  // e por isso se olha o fechamento, e não só o que está em mãos.
  const anterior = somarDias(segunda, -7);
  const hoje = hojeLocal();
  // Só conta o que já estava em mãos no fim dela: o pego depois não era da semana.
  const emMaosNaAnterior = (campo?.atribuicoes ?? []).filter(
    (a) => a.inicio <= somarDias(anterior, 6),
  ).length;
  const semanaAnteriorEmAberto =
    podeAlterar &&
    visita === null &&
    campo !== null &&
    emMaosNaAnterior > 0 &&
    !(campo.semanas_fechadas ?? []).includes(anterior) &&
    somarDias(anterior, 6) < hoje &&
    somarDias(anterior, 6) >= somarDias(hoje, -28);

  // A semana seguinte só se mostra depois de fechar a atual. Passa livre: o que já
  // passou ou é a de hoje (semanas antigas nunca foram fechadas), e a semana da visita.
  const proximaSegunda = somarDias(segunda, 7);
  const proximaBloqueada =
    proximaSegunda > segundaDaSemana(hoje) &&
    !proximaDeVisita &&
    !(campo?.semanas_fechadas ?? []).includes(segunda);

  // De quarta a domingo na semana da visita (marcada em Eventos, ligada ou não) só aparece
  // o que começou nela: o que já estava em mãos espera, e volta na semana depois dela.
  // Terça segue normal. Nunca aparece o que só foi pego depois da semana. Fora da
  // semana da visita, o que está pausado para ela também aparece (a semana antes da
  // visita, já fechada, mostra o que ficou em espera, e não um cartão vazio).
  const domingo = somarDias(segunda, 6);
  const daVisita = visita !== null || semanaDeVisita;
  const campoDaSemana =
    campoMostrado !== null
      ? {
          ...campoMostrado,
          atribuicoes: [
            ...campoMostrado.atribuicoes,
            ...(daVisita ? [] : (campoMostrado.pausadas ?? [])),
          ].filter(
            (a) =>
              a.inicio <= domingo &&
              (!daVisita || a.dia_da_semana < 3 || a.inicio >= segunda),
          ),
        }
      : campoMostrado;

  // A semana mostrada já foi fechada: o que estava em mãos já foi decidido.
  const semanaFechada = (campo?.semanas_fechadas ?? []).includes(segunda);

  const porId = new Map(territorios.map((t) => [t.id, t]));
  const fila = (campo?.fila ?? []).filter((n) => porId.has(n.territorio_id));
  // Os já cobertos desde o início da campanha: a fila já os põe por último.
  // Dois estados só: não há ciclo, então "já feito" não diz nada depois da
  // primeira volta. A informação que vale é a posição na fila e a data da lista.
  const estadoDe = (n: { em_maos_no_dia: number | null }) =>
    n.em_maos_no_dia !== null ? "andamento" : "livre";
  const contagem = { andamento: 0, livre: 0 };
  for (const n of fila) contagem[estadoDe(n)]++;
  const cobertosNaCampanha = campo?.campanha
    ? fila.filter(
        (n) => n.ultima_vez !== null && n.ultima_vez >= (campo.campanha?.inicio ?? ""),
      ).length
    : 0;

  return (
    <>
      <Cabecalho titulo="Território" aba="Fila" />
      <AbasDoTerritorio />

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
          <>
            <ul
              className={telas.contagens}
              aria-label="Quantos territórios em cada situação"
            >
              <li>
                <span className={telas.numeroGrande}>{contagem.andamento}</span> em mãos
              </li>
              <li>
                <span className={telas.numeroGrande}>{contagem.livre}</span> livres
              </li>
            </ul>
            <ol className={telas.mosaico} aria-label="Mapa da fila">
              {fila.map((n) => {
                const t = porId.get(n.territorio_id);
                if (!t) return null;
                const estado = estadoDe(n);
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
            </ol>
            <ul className={telas.legendaDoMapa} aria-label="Legenda do mapa da fila">
              {LEGENDA.map(({ estado, texto }) => (
                <li key={estado}>
                  {/* O quadrado da legenda usa as mesmas classes do mapa, para os
                      dois nunca divergirem. É só enfeite: o significado está no
                      texto ao lado. */}
                  <span
                    aria-hidden="true"
                    className={`${telas.ladrilho} ${telas[`ladrilho_${estado}`]} ${telas.ladrilhoDeLegenda}`}
                  />
                  {texto}
                </li>
              ))}
            </ul>
            <p className={campos.apoio}>
              O primeiro quadrado é o próximo da fila. A faixa colorida embaixo de cada
              quadrado é a cor do território.
            </p>
            <details className={telas.recolhido}>
              <summary>Ver a lista com as datas</summary>
              <ol className={lista.lista} aria-label="Fila dos territórios">
                {fila.map((n) => {
                  const t = porId.get(n.territorio_id);
                  if (!t) return null;
                  const partes = [
                    n.ultima_vez
                      ? `Feito em ${dataCurta(n.ultima_vez)}`
                      : "Nunca foi feito",
                    n.em_maos_no_dia !== null
                      ? `em mãos ${emDia(n.em_maos_no_dia)}`
                      : null,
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
            </details>
          </>
        )}
        {fotos.geral && (
          <p className={telas.apoio}>
            <LinkDaFoto destino="geral" titulo="Mapa dos territórios">
              Ver o mapa dos territórios
            </LinkDaFoto>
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

      <SeletorDeSemana
        segunda={segunda}
        aoMudar={setSegundaEscolhida}
        daVisita={visita !== null}
        proximaBloqueada={proximaBloqueada}
      />

      {semanaFechada && (
        <section className={telas.cartao} aria-label="Semana fechada">
          <p role="status" className={telas.apoio}>
            <strong>Esta semana já foi fechada.</strong> Um feito registrado errado se
            corrige pelo <Link to="/territorio/relatorio">Relatório</Link>.
          </p>
          {/* O que ainda está em mãos dela se corrige aqui mesmo (ADR 0025). */}
          {podeAlterar && (
            <CorrigirOFechamento
              segunda={segunda}
              territorios={territorios}
              dirigentes={dirigentes}
              dias={dias}
              campo={campoMostrado}
              escala={escala}
              semanaDeVisita={semanaDeVisita}
              recarregar={carregar}
              falhar={setErro}
              anunciar={(m) => {
                setErro(null);
                setRecado(m);
              }}
            />
          )}
        </section>
      )}

      {semanaAnteriorEmAberto && (
        <section className={telas.cartao} aria-label="Semana anterior em aberto">
          <p className={telas.apoio}>
            A semana do dia {dataCurta(anterior)} ainda não foi fechada, e há{" "}
            {emMaosNaAnterior} {emMaosNaAnterior === 1 ? "território" : "territórios"}{" "}
            em mãos. Feche-a para dizer o que continua, o que terminou e o que volta
            para a fila.
          </p>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => setSegundaEscolhida(anterior)}
          >
            Ir para a semana do dia {dataCurta(anterior)}
          </button>
        </section>
      )}

      <SemanaDaVisita
        segunda={segunda}
        territorios={territorios}
        campo={campoMostrado}
        semanaDeVisita={semanaDeVisita}
        soCampo={soCampo}
      />

      <SemanaDoCampo
        segunda={segunda}
        territorios={territorios}
        dirigentes={dirigentes}
        dias={dias}
        saidas={saidas}
        campo={campoDaSemana}
        escala={escala}
        pedidoDePreencher={pedidoDePreencher}
        escalaPronta={pronta}
        semanaDeVisita={semanaDeVisita}
        podeAlterar={podeAlterar}
        semanaFechada={semanaFechada}
        recarregar={carregar}
        anunciar={(m) => {
          setErro(null);
          setRecado(m);
        }}
        falhar={setErro}
      />

      {podeAlterar && !semanaFechada && (
        <FecharASemana
          segunda={segunda}
          territorios={territorios}
          dirigentes={dirigentes}
          dias={dias}
          campo={campoDaSemana}
          escala={escala}
          proximaDeVisita={proximaDeVisita}
          semanaDeVisita={semanaDeVisita}
          recarregar={carregar}
          falhar={setErro}
          aoFechar={(voltaram, resumo) => {
            // A tela vai para a semana seguinte, que se preenche sozinha, a menos que
            // seja a da visita, em que só a terça usa a sugestão.
            setSegundaEscolhida(somarDias(segunda, 7));
            pedidos.current += 1;
            setPedidoDePreencher({
              id: pedidos.current,
              excluidos: voltaram,
              resumo,
            });
          }}
        />
      )}

      <MensagemDeSegunda
        segunda={segunda}
        territorios={todosOsTerritorios}
        dirigentes={dirigentes}
        dias={dias}
        saidas={saidas}
        campo={campoDaSemana}
        escala={escala}
        semanaDeVisita={semanaDeVisita}
        comFoto={fotos.territorios}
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
              <LinkDaFoto
                destino={territorio.id}
                titulo={`Território ${territorio.numero}`}
              >
                Ver a foto{" "}
                <span className={telas.soLeitor}>
                  do território {territorio.numero}
                </span>
              </LinkDaFoto>
            </>
          )}
        </span>
      </span>
    </li>
  );
}
