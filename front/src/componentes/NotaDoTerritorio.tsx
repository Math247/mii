import { useId, useState } from "react";
import { anotarTerritorio, type NotaDoTerritorio as Nota } from "../api/cliente";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import estilo from "../telas/telas.module.css";

/** O máximo que o servidor aceita. */
const TAMANHO = 500;

function quando(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  });
}

/**
 * Até onde o território em mãos foi feito (a nota da atribuição).
 *
 * A nota é do território enquanto ele está em mãos: atravessa as semanas, e
 * quem dirige e quem cuida do campo veem e editam a mesma. Para quem só lê, é
 * uma linha de texto, e some quando não há nota.
 */
export function NotaDoTerritorio({
  atribuicaoId,
  inicial,
  podeEditar,
}: {
  atribuicaoId: number;
  inicial: Nota;
  podeEditar: boolean;
}) {
  const [salva, setSalva] = useState(inicial);
  const [texto, setTexto] = useState(inicial.nota ?? "");
  const [estado, setEstado] = useState<"parado" | "salvando" | "salvo" | "erro">(
    "parado",
  );
  const id = useId();

  const quem =
    salva.nota && salva.nota_em
      ? `Anotado${salva.nota_por_nome ? ` por ${salva.nota_por_nome}` : ""} em ${quando(salva.nota_em)}.`
      : null;

  if (!podeEditar) {
    if (!salva.nota) return null;
    return (
      <p className={estilo.apoio}>
        Até onde foi feito: {salva.nota}
        {quem && ` ${quem}`}
      </p>
    );
  }

  async function salvar() {
    setEstado("salvando");
    try {
      await anotarTerritorio(atribuicaoId, texto);
      const limpo = texto.trim();
      setTexto(limpo);
      setSalva(
        limpo
          ? { nota: limpo, nota_em: new Date().toISOString(), nota_por_nome: null }
          : { nota: null, nota_em: null, nota_por_nome: null },
      );
      setEstado("salvo");
    } catch {
      setEstado("erro");
    }
  }

  const mudou = texto.trim() !== (salva.nota ?? "");
  return (
    <div>
      <label className={campos.rotulo} htmlFor={id}>
        Até onde foi feito
      </label>
      <textarea
        id={id}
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
          className={`${botoes.botao} ${botoes.secundario}`}
          disabled={!mudou || estado === "salvando"}
          onClick={() => void salvar()}
        >
          Salvar nota
        </button>
      </div>
      <p role="status" className={estilo.apoio}>
        {estado === "salvo"
          ? salva.nota
            ? "Nota salva."
            : "Nota apagada."
          : estado === "erro"
            ? "Não foi possível salvar a nota. Tente de novo."
            : (quem ?? "")}
      </p>
    </div>
  );
}
