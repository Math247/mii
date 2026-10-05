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
import { MultiSelecao } from "../componentes/MultiSelecao";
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
  const [ativo, setAtivo] = useState(dia.ativo);
  const [escolhidos, setEscolhidos] = useState<number[]>(dia.dirigentes);
  const [preferidos, setPreferidos] = useState<number[]>(dia.preferencias);
  // O aviso mora ao lado do botão que o pediu: lá no alto da página, quem
  // salva o domingo não veria. Some quando o dia é editado de novo.
  const [salvo, setSalvo] = useState(false);
  const nomeDoDia = DIAS[dia.dia_da_semana - 1] ?? "";
  const fimDeSemana = dia.dia_da_semana >= FIM_DE_SEMANA;

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setSalvo(false);
    setSalvo(
      await aoSalvar({ ativo, dirigentes: escolhidos, preferencias: preferidos }),
    );
  }

  return (
    <form className={telas.cartao} onSubmit={salvar} noValidate>
      <h3 className={telas.tituloDoCartao}>{nomeDoDia}</h3>
      <label>
        <input
          type="checkbox"
          checked={ativo}
          disabled={!podeAlterar}
          onChange={(e) => {
            setSalvo(false);
            setAtivo(e.target.checked);
          }}
        />{" "}
        Tem campo neste dia
      </label>

      {ativo && (
        <>
          <MultiSelecao
            rotulo="Dirigentes fixos"
            opcoes={dirigentes.map((d) => ({ valor: d.id, rotulo: d.nome }))}
            selecionados={escolhidos}
            aoMudar={(v) => {
              setSalvo(false);
              setEscolhidos(v);
            }}
            desabilitado={!podeAlterar}
            vazio={
              dirigentes.length === 0
                ? "Nenhum irmão está marcado como dirigente do campo."
                : fimDeSemana
                  ? "Nenhum: o dirigente é informado a cada semana."
                  : "Nenhum dirigente escolhido."
            }
            apoio="Marcando mais de um, eles se alternam semana a semana."
          />

          <MultiSelecao
            rotulo="Territórios preferidos (opcional)"
            opcoes={territorios
              .filter((t) => t.ativo)
              .map((t) => ({ valor: t.id, rotulo: `Território ${t.numero}` }))}
            selecionados={preferidos}
            aoMudar={(v) => {
              setSalvo(false);
              setPreferidos(v);
            }}
            ordenado
            desabilitado={!podeAlterar}
            vazio="Nenhum. Pode deixar em branco."
            apoio="A ordem em que você marca é a ordem de preferência: o primeiro é o mais preferido."
          />
        </>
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
