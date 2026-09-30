import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import {
  type Ausencia,
  buscarHistorico,
  buscarPessoa,
  FalhaNaApi,
  type Historico,
  listarPessoas,
  listarTiposDeParte,
  type Pessoa,
  type TipoDeParte,
} from "../api/cliente";
import { ausenteAte, hojeLocal, textoDeAusente } from "../ausencias";
import { Aviso } from "../componentes/Aviso";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta, dataLonga } from "../datas";
import botoes from "../estilos/botoes.module.css";
import { ordenarPorNome } from "../ordenar";
import { useRecado } from "./Irmas";
import estilo from "./PaginaIrma.module.css";
import { SecaoDeAusencias } from "./SecaoDeAusencias";
import telas from "./telas.module.css";

type Carga =
  | { nome: "carregando" }
  | { nome: "erro"; motivo: "nao_encontrada" | "outro" }
  | {
      nome: "pronta";
      pessoa: Pessoa;
      tipos: TipoDeParte[];
      todas: Pessoa[];
      historico: Historico;
    };

/**
 * A página de uma irmã: o que substitui a página dela no Notion.
 *
 * **Nada aqui é guardado.** A contagem, a última parte e a lista de quem
 * já foi ajudante dela são calculadas das designações a cada vez que a
 * página abre. É por isso que uma irmã nova aparece em todas as páginas
 * sozinha: não há lista para ninguém atualizar.
 *
 * Quem é só ajudante tem uma página mínima: o cabeçalho, o Editar e as
 * ausências, porque o histórico daqui é o de principal e não se aplica a
 * ela. Antes ela não tinha página nenhuma; as ausências mudaram isso (o
 * dono decidiu em 30/09/2026): elas são um fato datado, como o histórico,
 * e precisam morar no mesmo lugar para todas.
 */
export function PaginaIrma({ podeAlterar }: { podeAlterar: boolean }) {
  const { id } = useParams();
  const pessoaId = Number(id);
  const idValido = Number.isInteger(pessoaId) && pessoaId > 0;
  const recado = useRecado();
  const [carga, setCarga] = useState<Carga>(
    idValido ? { nome: "carregando" } : { nome: "erro", motivo: "nao_encontrada" },
  );

  useEffect(() => {
    if (!idValido) return;
    let vale = true;
    Promise.all([
      buscarPessoa(pessoaId),
      listarTiposDeParte(),
      listarPessoas(),
      buscarHistorico(pessoaId),
    ])
      .then(([pessoa, tipos, todas, historico]) => {
        if (vale) setCarga({ nome: "pronta", pessoa, tipos, todas, historico });
      })
      .catch((erro: unknown) => {
        if (!vale) return;
        const naoExiste =
          erro instanceof FalhaNaApi && erro.motivo === "nao_encontrada";
        setCarga({ nome: "erro", motivo: naoExiste ? "nao_encontrada" : "outro" });
      });
    return () => {
      vale = false;
    };
  }, [pessoaId, idValido]);

  // As ausências chegam por conta da seção; a página só as ouve, para a
  // marca do cabeçalho. `null` até chegarem: sem elas, nenhuma marca.
  const [ausencias, setAusencias] = useState<Ausencia[] | null>(null);
  const hoje = hojeLocal();
  const anoAtual = new Date().getFullYear();

  const pessoa = carga.nome === "pronta" ? carga.pessoa : null;
  const ate = ausencias ? ausenteAte(ausencias, hoje) : null;

  // O cabeçalho é um só, do carregando à página pronta, pelo mesmo motivo
  // do formulário: é o `<h1>` que recebe o foco na troca de tela, e ele
  // não pode ser desmontado quando os dados chegam.
  return (
    <>
      <Link to="/irmas" className={estilo.voltar}>
        <span aria-hidden="true">‹</span> Irmãs
      </Link>

      {recado && <Aviso texto={recado.aviso} />}

      <Cabecalho
        titulo={pessoa?.nome ?? "Irmã"}
        aba={pessoa?.nome ?? "Irmã"}
        apoio={
          pessoa
            ? pessoa.so_ajudante
              ? "Só ajudante"
              : "Principal e ajudante"
            : undefined
        }
      />

      {pessoa && ate && (
        <p className={estilo.marca}>
          <span className={estilo.etiqueta}>{textoDeAusente(ate, hoje, anoAtual)}</span>
        </p>
      )}

      {carga.nome === "carregando" && <p className={telas.apoio}>Carregando…</p>}

      {carga.nome === "erro" && (
        <section className={telas.cartao}>
          <p className={telas.apoio}>
            {carga.motivo === "nao_encontrada"
              ? "Esta irmã não existe. Ela pode ter sido cadastrada em outro endereço."
              : "Não foi possível carregar a página. Verifique a internet e recarregue."}
          </p>
        </section>
      )}

      {carga.nome === "pronta" && (
        <Conteudo
          pessoa={carga.pessoa}
          tipos={carga.tipos}
          todas={carga.todas}
          historico={carga.historico}
          podeAlterar={podeAlterar}
          ausencias={
            <SecaoDeAusencias
              pessoaId={carga.pessoa.id}
              podeAlterar={podeAlterar}
              hoje={hoje}
              anoAtual={anoAtual}
              aoMudar={setAusencias}
            />
          }
        />
      )}
    </>
  );
}

function Conteudo({
  pessoa,
  tipos,
  todas,
  historico,
  podeAlterar,
  ausencias,
}: {
  pessoa: Pessoa;
  tipos: TipoDeParte[];
  todas: Pessoa[];
  historico: Historico;
  podeAlterar: boolean;
  /** A seção de ausências, que vale para todas. */
  ausencias: React.ReactNode;
}) {
  const quantas = new Map(
    historico.contagem.map((c) => [c.tipo_de_parte_id, c.quantidade]),
  );
  const jaFoi = new Set(historico.ajudantes);
  const cobertas =
    historico.substituicoes_depois > 0 && historico.ultima_substituicao
      ? {
          quantas: historico.substituicoes_depois,
          ...historico.ultima_substituicao,
        }
      : null;

  // Irmãs desativadas aparecem em "Já foi" -- o histórico é um fato --,
  // mas não em "Ainda não", porque ela não está mais na escala.
  const outras = todas.filter((p) => p.id !== pessoa.id);
  const ja = ordenarPorNome(outras.filter((p) => jaFoi.has(p.id)));
  const ainda = ordenarPorNome(outras.filter((p) => !jaFoi.has(p.id) && p.ativa));

  const editar = podeAlterar && (
    <div className={botoes.acoes}>
      <Link
        to={`/irmas/${pessoa.id}/editar`}
        className={`${botoes.botao} ${botoes.secundario}`}
      >
        Editar
      </Link>
    </div>
  );

  // A página mínima de quem é só ajudante: nada do histórico de principal
  // se aplica a ela. Nenhuma frase explicando por quê -- o "Só ajudante"
  // do cabeçalho já responde.
  if (pessoa.so_ajudante) {
    return (
      <>
        {editar}
        {ausencias}
      </>
    );
  }

  return (
    <>
      {editar}

      <section className={estilo.secao} aria-labelledby="ultima-parte">
        <h2 id="ultima-parte" className={estilo.titulo}>
          Última parte
        </h2>
        {historico.ultima ? (
          <p className={estilo.texto}>
            {dataLonga(historico.ultima.data)} — como {historico.ultima.papel}
          </p>
        ) : cobertas ? (
          // "Nenhuma parte com data" seria falso: ela fez, só que cobrindo.
          <p className={telas.apoio}>Nenhuma parte que conte para a fila ainda.</p>
        ) : (
          // Um traço solitário pareceria erro de carregamento. A frase diz
          // que o vazio é esperado.
          <p className={telas.apoio}>
            Nenhuma parte com data ainda. Ela aparece aqui quando você registrar uma
            semana.
          </p>
        )}
        {/* A "Última parte" ignora a substituição, como a fila. Sem esta
            linha, quem lembra que ela fez parte semana passada acharia que
            o sistema perdeu o registro. */}
        {cobertas && (
          <p className={telas.apoio}>
            {fraseDaSubstituicao(cobertas, historico.ultima !== null)}
          </p>
        )}
      </section>

      {/* Logo depois de "Última parte": as duas seções curtas, que falam de
          tempo, ficam em cima; as listas longas, embaixo. Atrás de 40
          ajudantes, quem abriu a página para marcar uma viagem teria de
          rolar até o fim toda vez. */}
      {ausencias}

      {/* As partes que ela pode fazer e a contagem de cada uma numa lista
          só: separadas, "Fazendo discípulos" apareceria duas vezes. O zero
          aparece sempre -- uma parte omitida faria a pessoa se perguntar
          se o sistema esqueceu. */}
      <section className={estilo.secao} aria-labelledby="partes-como-principal">
        <h2 id="partes-como-principal" className={estilo.titulo}>
          Partes como principal
        </h2>
        <ul className={estilo.contagens}>
          {tipos.map((tipo) => (
            <li key={tipo.id} className={estilo.contagem}>
              <span className={estilo.nomeDaParte}>
                {tipo.nome}
                {!pessoa.partes.includes(tipo.id) && (
                  <span className={estilo.etiqueta}>Não faz esta parte</span>
                )}
              </span>
              <span className={estilo.numero}>{quantas.get(tipo.id) ?? 0}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={estilo.secao} aria-labelledby="ajudantes">
        <h2 id="ajudantes" className={estilo.titulo}>
          Ajudantes
        </h2>
        <Grupo
          titulo={`Ainda não foi ajudante dela (${ainda.length})`}
          pessoas={ainda}
          ja={false}
        />
        <Grupo titulo={`Já foi ajudante dela (${ja.length})`} pessoas={ja} ja />
      </section>
    </>
  );
}

/**
 * Um grupo de ajudantes. As marcas são texto com ícone, e não caixas de
 * seleção: são calculadas do histórico e não se marcam à mão. Uma caixa
 * convidaria ao toque; um "✓ Já fez" não.
 */
function Grupo({
  titulo,
  pessoas,
  ja,
}: {
  titulo: string;
  pessoas: Pessoa[];
  ja: boolean;
}) {
  return (
    <div className={estilo.grupo}>
      <h3 className={estilo.subtitulo}>{titulo}</h3>
      {pessoas.length === 0 ? (
        <p className={telas.apoio}>{ja ? "Ninguém ainda." : "Todas já foram."}</p>
      ) : (
        <ul className={estilo.ajudantes}>
          {pessoas.map((p) => (
            <li key={p.id} className={estilo.ajudante}>
              <span>
                {p.nome}
                {!p.ativa && <span className={estilo.etiqueta}>Desativada</span>}
              </span>
              {/* A marca diz em palavras, para não depender do grupo nem
                  da cor. */}
              {/* "Ainda não" sozinho é ambíguo para quem ouve a lista linha a
                  linha. O leitor de tela ouve a frase inteira; a tela mostra
                  a forma curta. */}
              {ja ? (
                <span className={estilo.jaFez}>
                  <span aria-hidden="true">✓ Já fez</span>
                  <span className={estilo.paraLeitor}>já foi ajudante dela</span>
                </span>
              ) : (
                <span className={estilo.aindaNao}>
                  <span aria-hidden="true">Ainda não</span>
                  <span className={estilo.paraLeitor}>ainda não foi ajudante dela</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * A linha das substituições feitas depois da última parte que conta. Com
 * uma parte "que conte", ela começa por "Depois"; sem nenhuma, é o fato
 * sozinho.
 */
function fraseDaSubstituicao(
  cobertas: { quantas: number; data: string; papel: string },
  depoisDeOutra: boolean,
): string {
  const quando =
    cobertas.quantas === 1
      ? `cobriu uma parte em ${dataCurta(cobertas.data)}, como ${cobertas.papel}.`
      : `cobriu ${cobertas.quantas} partes, a mais recente em ${dataCurta(cobertas.data)}, como ${cobertas.papel}.`;
  const inicio = depoisDeOutra
    ? `Depois, ${quando}`
    : quando.charAt(0).toUpperCase() + quando.slice(1);
  return `${inicio} Substituição não mexe no lugar dela na fila.`;
}
