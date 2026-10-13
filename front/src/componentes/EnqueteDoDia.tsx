import { useId, useState } from "react";
import {
  FalhaNaApi,
  type RelatoDoCampo,
  type RelatoDoDia,
  type RespostaDaEnquete,
  responderEnquete,
  type TerritorioDaSaida,
} from "../api/cliente";
import { dataLonga } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import {
  type EstadoDaQuadra,
  estadosDasQuadras,
  letraDaQuadra,
  listasDeEstados,
} from "../quadras";
import estilo from "../telas/telas.module.css";

const OPCOES: { valor: RespostaDaEnquete; rotulo: string }[] = [
  { valor: "terminou", rotulo: "Terminei o território" },
  { valor: "continua", rotulo: "Vou continuar" },
  { valor: "sem_campo", rotulo: "Não houve campo" },
];

const ROTULO_DO_ESTADO: Record<EstadoDaQuadra, string> = {
  pendente: "Pendente",
  em_parte: "Em parte",
  feita: "Feita",
};

/** O que ficou registrado, em uma frase. */
export function dizerRelato(relato: RelatoDoDia): string {
  if (relato.resposta === "terminou") return "terminou o território";
  if (relato.resposta === "sem_campo") return "não houve campo";
  // As quadras não entram na frase: o estado atual está em "Quadras que faltam", e
  // o administrador pode ter corrigido o que o dirigente marcou.
  return "vai continuar";
}

/** O relato como o administrador o lê: "Fulano informou em quarta-feira, 07/10/2026: …". */
export function fraseDoRelato(relato: RelatoDoCampo): string {
  return `${relato.pessoa_nome ?? "O dirigente"} informou em ${dataLonga(relato.data)}: ${dizerRelato(relato)}.`;
}

/**
 * A enquete do dia (ADR 0020): como foi o campo deste território.
 *
 * O dirigente diz se terminou, se vai continuar (e quais quadras fechou, inteiras
 * ou em parte) ou se não houve campo. A resposta não se edita: depois de enviada,
 * a tela só a mostra, e quem errou avisa o administrador, que corrige em "Até onde
 * foi feito". As quadras que já estavam feitas vêm travadas, e a que estava em
 * parte só pode subir para feita: o estado só avança.
 */
export function EnqueteDoDia({
  data,
  territorio,
  aoResponder,
}: {
  data: string;
  territorio: TerritorioDaSaida;
  /** Recarrega o Meu campo, que agora traz o relato. */
  aoResponder: () => void;
}) {
  const id = useId();
  const quadras = territorio.quadras ?? 1;
  const antes = estadosDasQuadras(
    quadras,
    territorio.quadras_feitas ?? [],
    territorio.quadras_em_parte ?? [],
  );
  const [resposta, setResposta] = useState<RespostaDaEnquete | null>(null);
  const [estados, setEstados] = useState<EstadoDaQuadra[]>(antes);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const relato = territorio.relato;
  if (relato) {
    return (
      <p className={estilo.apoio}>
        Resposta registrada{relato.pessoa_nome ? ` por ${relato.pessoa_nome}` : ""}:{" "}
        {dizerRelato(relato)}. Errou? Avise o administrador.
      </p>
    );
  }
  if (territorio.atribuicao_id === null) return null;
  const atribuicaoId = territorio.atribuicao_id;

  // "Vou continuar" com todas as quadras feitas é "Terminei": vai assim (o servidor
  // faz o mesmo), para o Fechar a semana já o ler como terminado.
  const todasFeitas = estados.every((e) => e === "feita");
  const enviada =
    resposta === "continua" && todasFeitas ? ("terminou" as const) : resposta;

  async function enviar() {
    if (!resposta || !enviada) return;
    setOcupado(true);
    setErro(null);
    const agora = listasDeEstados(estados);
    const antesListas = listasDeEstados(antes);
    try {
      await responderEnquete({
        atribuicao_id: atribuicaoId,
        data,
        resposta: enviada,
        // Só o que ele mudou hoje: o que já estava feito continua, sem repetir.
        quadras_feitas:
          enviada === "continua"
            ? agora.feitas.filter((i) => !antesListas.feitas.includes(i))
            : [],
        quadras_em_parte:
          enviada === "continua"
            ? agora.emParte.filter((i) => !antesListas.emParte.includes(i))
            : [],
      });
      aoResponder();
    } catch (falha) {
      if (falha instanceof FalhaNaApi && falha.detalhe === "ja_respondido") {
        aoResponder();
        return;
      }
      setErro("Não foi possível enviar. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <fieldset className={campos.conjunto}>
      <legend className={campos.rotulo}>
        Como foi o campo de {dataLonga(data)}? (Território {territorio.numero})
      </legend>
      {OPCOES.map((o) => (
        <label key={o.valor} className={campos.opcao}>
          <input
            type="radio"
            name={`${id}-resposta`}
            checked={resposta === o.valor}
            onChange={() => setResposta(o.valor)}
          />
          {/* O rádio nativo é invisível: a bolinha desenhada mostra o que está marcado. */}
          <span className={campos.bolinha} aria-hidden="true" />
          <span>{o.rotulo}</span>
        </label>
      ))}
      {resposta === "continua" && (
        <fieldset className={campos.conjunto}>
          <legend>Quadras</legend>
          <p className={estilo.apoio}>
            Marque o que foi feito. Se nada foi feito, deixe como está.
          </p>
          {estados.map((e, i) => {
            const nome = `${id}-q${i}`;
            const era = antes[i];
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: a quadra é o índice
              <div key={i}>
                <label className={campos.rotulo} htmlFor={nome}>
                  Quadra {letraDaQuadra(i)}
                </label>
                {era === "feita" ? (
                  <span id={nome}>Já estava feita</span>
                ) : (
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
                    {/* Só avança: o que estava em parte não volta a pendente. */}
                    {(["pendente", "em_parte", "feita"] as EstadoDaQuadra[])
                      .filter((v) => era === "pendente" || v !== "pendente")
                      .map((v) => (
                        <option key={v} value={v}>
                          {ROTULO_DO_ESTADO[v]}
                        </option>
                      ))}
                  </select>
                )}
              </div>
            );
          })}
          {todasFeitas && (
            <p role="status" className={estilo.apoio}>
              Todas as quadras feitas: a resposta vai como “Terminei o território”.
            </p>
          )}
        </fieldset>
      )}
      <p className={estilo.apoio}>
        Depois de enviar, não dá para mudar. Se errar, avise o administrador.
      </p>
      {erro && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      <div className={botoes.acoes}>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.primario}`}
          disabled={!resposta || ocupado}
          onClick={() => void enviar()}
        >
          Enviar resposta
        </button>
      </div>
    </fieldset>
  );
}
