import { useId, useState } from "react";
import {
  anotarComoDirigente,
  anotarTerritorio,
  type NotaDoTerritorio as Nota,
} from "../api/cliente";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import {
  type EstadoDaQuadra,
  estadosDasQuadras,
  faltamQuadras,
  letraDaQuadra,
  listasDeEstados,
  resumoDasQuadras,
} from "../quadras";
import estilo from "../telas/telas.module.css";
import { IconeDeLapis } from "./IconesDaEtiqueta";

/** O máximo que o servidor aceita. */
const TAMANHO = 500;

const ROTULO: Record<EstadoDaQuadra, string> = {
  pendente: "Pendente",
  em_parte: "Em parte",
  feita: "Feita",
};

function quando(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  });
}

/**
 * Até onde o território em mãos foi feito: o estado das quadras ("Pendentes: B e
 * C") e o texto livre.
 *
 * É da atribuição, então atravessa as semanas enquanto o território continua.
 * Quem altera o campo edita tudo, pelo lápis. O dirigente (`soObservacao`) edita
 * só o texto: as quadras ele dá na enquete do dia, que não se altera depois (ADR
 * 0020). O texto é um só, e cada um lê o que o outro escreveu. Para quem só lê, é
 * uma linha de texto, e some quando não há o que dizer.
 */
export function NotaDoTerritorio({
  atribuicaoId,
  inicial,
  podeEditar,
  soObservacao = false,
  aoSalvar,
}: {
  atribuicaoId: number;
  inicial: Nota;
  podeEditar: boolean;
  /** O dirigente: edita só a observação, pela rota do Meu campo. */
  soObservacao?: boolean;
  /** Depois de gravar: a tela recarrega o campo, para o resto dela (o fechamento) ler o novo estado. */
  aoSalvar?: () => void;
}) {
  const [salva, setSalva] = useState({
    nota: inicial.nota ?? "",
    em: inicial.nota_em ?? null,
    por: inicial.nota_por_nome ?? null,
    feitas: inicial.quadras_feitas ?? [],
    emParte: inicial.quadras_em_parte ?? [],
  });
  const quadras = inicial.quadras;
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(salva.nota);
  const [estados, setEstados] = useState<EstadoDaQuadra[]>([]);
  const [estado, setEstado] = useState<"parado" | "salvando" | "salvo" | "erro">(
    "parado",
  );
  const id = useId();

  const resumo = resumoDasQuadras(quadras, salva.feitas, salva.emParte);
  const quem =
    salva.nota && salva.em
      ? `Anotado${salva.por ? ` por ${salva.por}` : ""} em ${quando(salva.em)}.`
      : null;
  // Com quadras faltando, o resumo diz quais; senão, é o "até onde foi feito".
  const rotulo = faltamQuadras(quadras, salva.feitas, salva.emParte)
    ? "Quadras que faltam"
    : "Até onde foi feito";

  if (!podeEditar && !resumo && !salva.nota) return null;

  function abrir() {
    setTexto(salva.nota);
    setEstados(
      soObservacao ? [] : estadosDasQuadras(quadras ?? 0, salva.feitas, salva.emParte),
    );
    setEstado("parado");
    setEditando(true);
  }

  async function salvar() {
    setEstado("salvando");
    const listas =
      soObservacao || quadras === undefined ? undefined : listasDeEstados(estados);
    try {
      if (soObservacao) await anotarComoDirigente(atribuicaoId, texto);
      else await anotarTerritorio(atribuicaoId, texto, listas);
      const limpo = texto.trim();
      setSalva({
        nota: limpo,
        em: limpo ? new Date().toISOString() : null,
        por: null,
        feitas: listas?.feitas ?? salva.feitas,
        emParte: listas?.emParte ?? salva.emParte,
      });
      setEstado("salvo");
      setEditando(false);
      aoSalvar?.();
    } catch {
      setEstado("erro");
    }
  }

  if (editando) {
    return (
      <div>
        {!soObservacao && <p className={campos.rotulo}>Até onde foi feito</p>}
        {estados.length > 0 && (
          <fieldset className={campos.conjunto}>
            <legend>Quadras</legend>
            {estados.map((e, i) => {
              const nome = `${id}-q${i}`;
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: a quadra é o índice
                <div key={i}>
                  <label className={campos.rotulo} htmlFor={nome}>
                    Quadra {letraDaQuadra(i)}
                  </label>
                  <select
                    id={nome}
                    className={campos.campo}
                    value={e}
                    onChange={(ev) =>
                      setEstados((todos) =>
                        todos.map((x, j) =>
                          j === i ? (ev.target.value as EstadoDaQuadra) : x,
                        ),
                      )
                    }
                  >
                    {(Object.keys(ROTULO) as EstadoDaQuadra[]).map((valor) => (
                      <option key={valor} value={valor}>
                        {ROTULO[valor]}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </fieldset>
        )}
        <label className={campos.rotulo} htmlFor={`${id}-texto`}>
          Observação
        </label>
        <textarea
          id={`${id}-texto`}
          className={campos.campo}
          rows={2}
          maxLength={TAMANHO}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setEstado("parado");
          }}
        />
        <div className={botoes.acoes}>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.primario}`}
            disabled={estado === "salvando"}
            onClick={() => void salvar()}
          >
            {soObservacao ? "Salvar observação" : "Salvar nota"}
          </button>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            disabled={estado === "salvando"}
            onClick={() => setEditando(false)}
          >
            Cancelar
          </button>
        </div>
        {estado === "erro" && (
          <p role="alert" className={estilo.apoio}>
            Não foi possível salvar. Tente de novo.
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      {resumo && (
        <p className={estilo.apoio}>
          {rotulo}: {resumo}
        </p>
      )}
      {/* Sem nada anotado, nenhuma linha: quem edita fica só com o lápis. */}
      {salva.nota && (
        <p className={estilo.apoio}>
          {resumo ? "Observação" : "Até onde foi feito"}: {salva.nota}
          {quem && ` ${quem}`}
        </p>
      )}
      {podeEditar && (
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario} ${botoes.soIcone}`}
          aria-label={
            soObservacao ? "Editar a observação" : "Editar até onde foi feito"
          }
          title={soObservacao ? "Editar a observação" : "Editar até onde foi feito"}
          onClick={abrir}
        >
          <IconeDeLapis />
        </button>
      )}
      <p role="status" className={estilo.apoio}>
        {estado === "salvo" ? (soObservacao ? "Observação salva." : "Nota salva.") : ""}
      </p>
    </div>
  );
}
