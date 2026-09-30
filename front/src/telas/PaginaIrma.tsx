import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import {
  buscarHistorico,
  buscarPessoa,
  FalhaNaApi,
  type Historico,
  listarPessoas,
  listarTiposDeParte,
  type Pessoa,
  type TipoDeParte,
} from "../api/cliente";
import { Aviso } from "../componentes/Aviso";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataLonga } from "../datas";
import botoes from "../estilos/botoes.module.css";
import { ordenarPorNome } from "../ordenar";
import { useRecado } from "./Irmas";
import estilo from "./PaginaIrma.module.css";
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
 * Só existe para quem pode ser principal. Quem é só ajudante não tem
 * página -- o endereço leva direto à edição do cadastro dela.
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

  if (carga.nome === "pronta" && carga.pessoa.so_ajudante) {
    return <Navigate to={`/irmas/${carga.pessoa.id}/editar`} replace />;
  }

  const pessoa = carga.nome === "pronta" ? carga.pessoa : null;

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
        apoio={pessoa ? "Principal e ajudante" : undefined}
      />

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
}: {
  pessoa: Pessoa;
  tipos: TipoDeParte[];
  todas: Pessoa[];
  historico: Historico;
  podeAlterar: boolean;
}) {
  const quantas = new Map(
    historico.contagem.map((c) => [c.tipo_de_parte_id, c.quantidade]),
  );
  const jaFoi = new Set(historico.ajudantes);

  // Irmãs desativadas aparecem em "Já foi" -- o histórico é um fato --,
  // mas não em "Ainda não", porque ela não está mais na escala.
  const outras = todas.filter((p) => p.id !== pessoa.id);
  const ja = ordenarPorNome(outras.filter((p) => jaFoi.has(p.id)));
  const ainda = ordenarPorNome(outras.filter((p) => !jaFoi.has(p.id) && p.ativa));

  return (
    <>
      {podeAlterar && (
        <div className={botoes.acoes}>
          <Link
            to={`/irmas/${pessoa.id}/editar`}
            className={`${botoes.botao} ${botoes.secundario}`}
          >
            Editar
          </Link>
        </div>
      )}

      <section className={estilo.secao} aria-labelledby="ultima-parte">
        <h2 id="ultima-parte" className={estilo.titulo}>
          Última parte
        </h2>
        {historico.ultima ? (
          <p className={estilo.texto}>
            {dataLonga(historico.ultima.data)} — como {historico.ultima.papel}
          </p>
        ) : (
          // Um traço solitário pareceria erro de carregamento. A frase diz
          // que o vazio é esperado.
          <p className={telas.apoio}>
            Nenhuma parte com data ainda. Ela aparece aqui quando você registrar uma
            semana.
          </p>
        )}
      </section>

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
