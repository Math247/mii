import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  type DiaDoCampo,
  type Dirigente,
  FalhaNaApi,
  gravarDiaDoCampo,
  listarDiasDoCampo,
  listarDirigentes,
} from "../api/cliente";
import { AbasDoCampo } from "../componentes/AbasDoCampo";
import { Cabecalho } from "../componentes/Cabecalho";
import { MultiSelecao } from "../componentes/MultiSelecao";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import telas from "./telas.module.css";

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const FIM_DE_SEMANA = 6;

/**
 * Os dias de campo: quais dias da semana têm campo e quem dirige cada um. Hoje
 * não há campo na segunda, mas pode passar a haver: todos os sete dias se ligam
 * e desligam. Os territórios que cada saída aceita são cadastrados em Saídas.
 */
export function DiasDeCampo({ podeAlterar }: { podeAlterar: boolean }) {
  const [dirigentes, setDirigentes] = useState<Dirigente[]>([]);
  const [dias, setDias] = useState<DiaDoCampo[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const [i, d] = await Promise.all([listarDirigentes(), listarDiasDoCampo()]);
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
      <Cabecalho titulo="Cadastro do campo" aba="Dias de campo" />
      <AbasDoCampo />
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
  podeAlterar,
  aoSalvar,
}: {
  dia: DiaDoCampo;
  dirigentes: Dirigente[];
  podeAlterar: boolean;
  aoSalvar: (dados: { ativo: boolean; dirigentes: number[] }) => Promise<boolean>;
}) {
  const [ativo, setAtivo] = useState(dia.ativo);
  const [escolhidos, setEscolhidos] = useState<number[]>(dia.dirigentes);
  // O aviso mora ao lado do botão que o pediu: lá no alto da página, quem
  // salva o domingo não veria. Some quando o dia é editado de novo.
  const [salvo, setSalvo] = useState(false);
  const nomeDoDia = DIAS[dia.dia_da_semana - 1] ?? "";
  const fimDeSemana = dia.dia_da_semana >= FIM_DE_SEMANA;

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setSalvo(false);
    setSalvo(await aoSalvar({ ativo, dirigentes: escolhidos }));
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
