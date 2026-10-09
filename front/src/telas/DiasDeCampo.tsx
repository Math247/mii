import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  type DiaDoCampo,
  type Dirigente,
  FalhaNaApi,
  gravarDiaDoCampo,
  listarDiasDoCampo,
  listarDirigentes,
  listarSaidas,
  listarTerritorios,
  type Saida,
  type Territorio,
} from "../api/cliente";
import { AbasDoCampo } from "../componentes/AbasDoCampo";
import { Cabecalho } from "../componentes/Cabecalho";
import { MultiSelecao } from "../componentes/MultiSelecao";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { SaidasDoDia } from "./SaidasDoDia";
import telas from "./telas.module.css";

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const FIM_DE_SEMANA = 6;

/**
 * Os dias de campo: quais dias da semana têm campo, quem dirige cada um e as
 * saídas de cada dia, com os territórios que cada saída não pode ou só pode usar.
 * Hoje não há campo na segunda, mas pode passar a haver: todos os sete dias se
 * ligam e desligam.
 */
export function DiasDeCampo({ podeAlterar }: { podeAlterar: boolean }) {
  const [dirigentes, setDirigentes] = useState<Dirigente[]>([]);
  const [dias, setDias] = useState<DiaDoCampo[]>([]);
  const [saidas, setSaidas] = useState<Saida[]>([]);
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const [i, d, sa, t] = await Promise.all([
        listarDirigentes(),
        listarDiasDoCampo(),
        listarSaidas(),
        listarTerritorios(),
      ]);
      setSaidas(sa);
      setTerritorios(t.filter((x) => x.ativo));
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
        {dias.map((d) => {
          const doDia = saidas.filter((s) => s.dia_da_semana === d.dia_da_semana);
          return (
            <div key={d.dia_da_semana} className={telas.cartao}>
              <h3 className={telas.tituloDoCartao}>
                {DIAS[d.dia_da_semana - 1] ?? ""}
              </h3>
              <FormularioDoDia
                dia={d}
                dirigentes={dirigentes}
                podeAlterar={podeAlterar}
                aoSalvar={(dados) =>
                  tentar(() => gravarDiaDoCampo(d.dia_da_semana, dados))
                }
              />
              {(d.ativo || doDia.length > 0) && (
                <SaidasDoDia
                  dia={d.dia_da_semana}
                  nomeDoDia={DIAS[d.dia_da_semana - 1] ?? ""}
                  saidas={doDia}
                  territorios={territorios}
                  podeAlterar={podeAlterar}
                  aoGravar={async () => {
                    setErro(null);
                    await carregar();
                  }}
                  aoFalhar={setErro}
                />
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}

/** As horas do dia, de 0 a 23, para escolher a da enquete. */
const HORAS = Array.from({ length: 24 }, (_, h) => h);

function FormularioDoDia({
  dia,
  dirigentes,
  podeAlterar,
  aoSalvar,
}: {
  dia: DiaDoCampo;
  dirigentes: Dirigente[];
  podeAlterar: boolean;
  aoSalvar: (dados: {
    ativo: boolean;
    dirigentes: number[];
    hora_da_enquete: number;
    relatorio: number | null;
  }) => Promise<boolean>;
}) {
  const [ativo, setAtivo] = useState(dia.ativo);
  const [escolhidos, setEscolhidos] = useState<number[]>(dia.dirigentes);
  const [hora, setHora] = useState(dia.hora_da_enquete ?? 12);
  const [relatorio, setRelatorio] = useState<number | null>(dia.relatorio ?? null);
  // O aviso mora ao lado do botão que o pediu: lá no alto da página, quem
  // salva o domingo não veria. Some quando o dia é editado de novo.
  const [salvo, setSalvo] = useState(false);
  const nomeDoDia = DIAS[dia.dia_da_semana - 1] ?? "";
  const fimDeSemana = dia.dia_da_semana >= FIM_DE_SEMANA;

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setSalvo(false);
    setSalvo(
      await aoSalvar({
        ativo,
        dirigentes: escolhidos,
        hora_da_enquete: hora,
        // A marca só vale com dois ou mais fixos, e só para um deles.
        relatorio:
          escolhidos.length > 1 && relatorio !== null && escolhidos.includes(relatorio)
            ? relatorio
            : null,
      }),
    );
  }

  return (
    <form className={telas.formularioPlano} onSubmit={salvar} noValidate>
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

      {ativo && escolhidos.length > 1 && (
        <>
          <label className={campos.rotulo} htmlFor={`relatorio-${dia.dia_da_semana}`}>
            Vai ao relatório ({nomeDoDia.toLowerCase()})
          </label>
          <select
            id={`relatorio-${dia.dia_da_semana}`}
            className={campos.campo}
            value={
              relatorio !== null && escolhidos.includes(relatorio) ? relatorio : ""
            }
            disabled={!podeAlterar}
            onChange={(e) => {
              setSalvo(false);
              setRelatorio(e.target.value === "" ? null : Number(e.target.value));
            }}
            aria-describedby={`relatorio-${dia.dia_da_semana}-ajuda`}
          >
            <option value="">Perguntar ao fechar a semana</option>
            {dirigentes
              .filter((d) => escolhidos.includes(d.id))
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
          </select>
          <p id={`relatorio-${dia.dia_da_semana}-ajuda`} className={campos.apoio}>
            No calendário e na mensagem de segunda vão os dois. No relatório do
            território vai só este, e o Fechar a semana não pergunta quem dirigiu.
          </p>
        </>
      )}

      {ativo && (
        <>
          <label className={campos.rotulo} htmlFor={`enquete-${dia.dia_da_semana}`}>
            Enquete às ({nomeDoDia.toLowerCase()})
          </label>
          <select
            id={`enquete-${dia.dia_da_semana}`}
            className={campos.campo}
            value={hora}
            disabled={!podeAlterar}
            onChange={(e) => {
              setSalvo(false);
              setHora(Number(e.target.value));
            }}
            aria-describedby={`enquete-${dia.dia_da_semana}-ajuda`}
          >
            {HORAS.map((h) => (
              <option key={h} value={h}>
                {h}h
              </option>
            ))}
          </select>
          <p id={`enquete-${dia.dia_da_semana}-ajuda`} className={campos.apoio}>
            O Mii avisa o dirigente do dia, por notificação, para dizer como foi o
            campo. Para uma saída à tarde ou à noite, escolha uma hora depois dela.
          </p>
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
