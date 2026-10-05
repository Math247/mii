import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  type DiaDoCampo,
  type Dirigente,
  FalhaNaApi,
  gravarDiaDoCampo,
  listarDiasDoCampo,
  listarDirigentes,
  listarTerritorios,
  type Territorio,
} from "../api/cliente";
import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Cabecalho } from "../componentes/Cabecalho";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import telas from "./telas.module.css";

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const FIM_DE_SEMANA = 6;

/**
 * Os dias de campo: quais dias da semana têm campo, quem dirige cada um e
 * os territórios preferidos. Hoje não há campo na segunda, mas pode
 * passar a haver: todos os sete dias se ligam e desligam.
 *
 * A preferência serve sobretudo ao sábado e ao domingo (os territórios
 * mais longe ou mais perto), mas vale para qualquer dia.
 */
export function DiasDeCampo({ podeAlterar }: { podeAlterar: boolean }) {
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  const [dirigentes, setDirigentes] = useState<Dirigente[]>([]);
  const [dias, setDias] = useState<DiaDoCampo[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const [t, i, d] = await Promise.all([
        listarTerritorios(),
        listarDirigentes(),
        listarDiasDoCampo(),
      ]);
      setTerritorios(t);
      setDirigentes(i.filter((x) => x.dirigente));
      setDias(d);
    } catch {
      setErro("Não foi possível carregar os dias de campo.");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  /** Faz a gravação e diz se deu certo, para o dia mostrar o "Salvo" ao lado do botão. */
  async function tentar(acao: () => Promise<unknown>): Promise<boolean> {
    setErro(null);
    try {
      await acao();
      await carregar();
      return true;
    } catch (falha) {
      setErro(
        falha instanceof FalhaNaApi && falha.motivo === "invalido"
          ? "Confira os dados do dia."
          : "Não foi possível salvar.",
      );
      return false;
    }
  }

  return (
    <>
      <Cabecalho titulo="Território" aba="Dias de campo" />
      <AbasDoTerritorio />
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}

      <section className={telas.secao} aria-labelledby="dias">
        <h2 id="dias" className={telas.tituloDaSecao}>
          Dias de campo
        </h2>
        <p className={telas.apoio}>
          Quem dirige o campo é marcado no cadastro do irmão ("Dirigente do campo").
        </p>
        {dias.map((d) => (
          <FormularioDoDia
            key={d.dia_da_semana}
            dia={d}
            dirigentes={dirigentes}
            territorios={territorios}
            podeAlterar={podeAlterar}
            aoSalvar={(dados) => tentar(() => gravarDiaDoCampo(d.dia_da_semana, dados))}
          />
        ))}
      </section>
    </>
  );
}

function FormularioDoDia({
  dia,
  dirigentes,
  territorios,
  podeAlterar,
  aoSalvar,
}: {
  dia: DiaDoCampo;
  dirigentes: Dirigente[];
  territorios: Territorio[];
  podeAlterar: boolean;
  aoSalvar: (dados: {
    ativo: boolean;
    dirigentes: number[];
    preferencias: number[];
  }) => Promise<boolean>;
}) {
  const numeroDe = new Map(territorios.map((t) => [t.id, t.numero]));
  const idDe = new Map(territorios.filter((t) => t.ativo).map((t) => [t.numero, t.id]));
  const [ativo, setAtivo] = useState(dia.ativo);
  const [escolhidos, setEscolhidos] = useState<number[]>(dia.dirigentes);
  const [texto, setTexto] = useState(
    dia.preferencias.map((id) => numeroDe.get(id) ?? "?").join(", "),
  );
  const [erro, setErro] = useState<string | null>(null);
  // O aviso mora ao lado do botão que o pediu: lá no alto da página, quem
  // salva o domingo não veria. Some quando o dia é editado de novo.
  const [salvo, setSalvo] = useState(false);
  const nomeDoDia = DIAS[dia.dia_da_semana - 1] ?? "";
  const fimDeSemana = dia.dia_da_semana >= FIM_DE_SEMANA;
  const n = dia.dia_da_semana;

  function editar<T>(alterar: (valor: T) => void) {
    return (valor: T) => {
      setSalvo(false);
      alterar(valor);
    };
  }

  function alternar(id: number, marcado: boolean) {
    setSalvo(false);
    setEscolhidos((atuais) =>
      marcado ? [...atuais, id] : atuais.filter((x) => x !== id),
    );
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    setSalvo(false);
    const ids: number[] = [];
    for (const parte of texto.split(/[\s,;]+/).filter(Boolean)) {
      const numero = Number(parte);
      const id = idDe.get(numero);
      if (id === undefined) {
        setErro(
          `O território ${Number.isNaN(numero) ? parte : numero} não existe ou está fora de uso.`,
        );
        return;
      }
      if (ids.includes(id)) {
        setErro(`O território ${numero} aparece mais de uma vez.`);
        return;
      }
      ids.push(id);
    }
    setSalvo(await aoSalvar({ ativo, dirigentes: escolhidos, preferencias: ids }));
  }

  return (
    <form className={telas.cartao} onSubmit={salvar} noValidate>
      <h3 className={telas.tituloDoCartao}>{nomeDoDia}</h3>
      <label>
        <input
          type="checkbox"
          checked={ativo}
          disabled={!podeAlterar}
          onChange={(e) => editar(setAtivo)(e.target.checked)}
        />{" "}
        Tem campo neste dia
      </label>

      {ativo && (
        <>
          <fieldset
            className={campos.conjunto}
            aria-describedby={`dirigentes-apoio-${n}`}
          >
            <legend className={campos.rotulo}>Dirigentes fixos</legend>
            {dirigentes.length === 0 ? (
              <p className={campos.apoio}>
                Nenhum irmão está marcado como dirigente do campo.
              </p>
            ) : (
              dirigentes.map((d) => (
                <label key={d.id}>
                  <input
                    type="checkbox"
                    checked={escolhidos.includes(d.id)}
                    disabled={!podeAlterar}
                    onChange={(e) => alternar(d.id, e.target.checked)}
                  />{" "}
                  {d.nome}
                </label>
              ))
            )}
            <p className={campos.apoio} id={`dirigentes-apoio-${n}`}>
              {fimDeSemana
                ? "No fim de semana o dirigente costuma mudar: deixe em branco e informe a cada registro. "
                : ""}
              Marcando mais de um, eles se alternam semana a semana.
            </p>
          </fieldset>

          <label className={campos.rotulo} htmlFor={`pref-${n}`}>
            Territórios preferidos (opcional)
          </label>
          <input
            id={`pref-${n}`}
            className={campos.campo}
            value={texto}
            disabled={!podeAlterar}
            placeholder="Ex.: 3, 7, 12"
            onChange={(e) => editar(setTexto)(e.target.value)}
            aria-describedby={`pref-apoio-${n}`}
          />
          <p className={campos.apoio} id={`pref-apoio-${n}`}>
            Pode deixar em branco. Números separados por vírgula, o mais preferido
            primeiro.
          </p>
        </>
      )}

      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      {podeAlterar && (
        <div className={botoes.acoes}>
          <button type="submit" className={`${botoes.botao} ${botoes.primario}`}>
            Salvar {nomeDoDia.toLowerCase()}
          </button>
          <span role="status" className={telas.apoio}>
            {salvo ? `✓ ${nomeDoDia} salvo.` : ""}
          </span>
        </div>
      )}
    </form>
  );
}
