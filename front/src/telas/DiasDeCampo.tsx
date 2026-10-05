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
  const [aviso, setAviso] = useState<string | null>(null);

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

  async function tentar(acao: () => Promise<unknown>, ok: string) {
    setErro(null);
    setAviso(null);
    try {
      await acao();
      setAviso(ok);
      await carregar();
    } catch (falha) {
      setErro(
        falha instanceof FalhaNaApi && falha.motivo === "invalido"
          ? "Confira os dados do dia."
          : "Não foi possível salvar.",
      );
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
      <p role="status" className={telas.apoio}>
        {aviso}
      </p>

      <section className={telas.secao} aria-labelledby="dias">
        <h2 id="dias" className={telas.tituloDaSecao}>
          Dias de campo
        </h2>
        <p className={telas.apoio}>
          Quem dirige o campo é marcado no cadastro do irmão ("Dirigente do campo").
        </p>
        {dias.map((d) => (
          <FormularioDoDia
            key={`${d.dia_da_semana}-${d.ativo}-${d.dirigente_id}-${d.preferencias.join(",")}`}
            dia={d}
            dirigentes={dirigentes}
            territorios={territorios}
            podeAlterar={podeAlterar}
            aoSalvar={(dados) =>
              tentar(
                () => gravarDiaDoCampo(d.dia_da_semana, dados),
                `${DIAS[d.dia_da_semana - 1]} salvo.`,
              )
            }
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
    dirigente_id: number | null;
    preferencias: number[];
  }) => Promise<void>;
}) {
  const numeroDe = new Map(territorios.map((t) => [t.id, t.numero]));
  const idDe = new Map(territorios.filter((t) => t.ativo).map((t) => [t.numero, t.id]));
  const [ativo, setAtivo] = useState(dia.ativo);
  const [dirigente, setDirigente] = useState(
    dia.dirigente_id === null ? "" : String(dia.dirigente_id),
  );
  const [texto, setTexto] = useState(
    dia.preferencias.map((id) => numeroDe.get(id) ?? "?").join(", "),
  );
  const [erro, setErro] = useState<string | null>(null);
  const nomeDoDia = DIAS[dia.dia_da_semana - 1] ?? "";
  const fimDeSemana = dia.dia_da_semana >= FIM_DE_SEMANA;
  const n = dia.dia_da_semana;

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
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
    await aoSalvar({
      ativo,
      dirigente_id: dirigente === "" ? null : Number(dirigente),
      preferencias: ids,
    });
  }

  return (
    <form className={telas.cartao} onSubmit={salvar} noValidate>
      <h3 className={telas.tituloDoCartao}>{nomeDoDia}</h3>
      <label>
        <input
          type="checkbox"
          checked={ativo}
          disabled={!podeAlterar}
          onChange={(e) => setAtivo(e.target.checked)}
        />{" "}
        Tem campo neste dia
      </label>

      {ativo && (
        <>
          <label className={campos.rotulo} htmlFor={`dirigente-${n}`}>
            Dirigente fixo
          </label>
          <select
            id={`dirigente-${n}`}
            className={campos.campo}
            value={dirigente}
            disabled={!podeAlterar}
            onChange={(e) => setDirigente(e.target.value)}
            aria-describedby={fimDeSemana ? `dirigente-apoio-${n}` : undefined}
          >
            <option value="">
              {fimDeSemana ? "Informado a cada semana" : "Nenhum"}
            </option>
            {dirigentes.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </select>
          {fimDeSemana && (
            <p className={campos.apoio} id={`dirigente-apoio-${n}`}>
              No fim de semana o dirigente costuma mudar: deixe em branco e informe a
              cada registro.
            </p>
          )}

          <label className={campos.rotulo} htmlFor={`pref-${n}`}>
            Territórios preferidos
          </label>
          <input
            id={`pref-${n}`}
            className={campos.campo}
            value={texto}
            disabled={!podeAlterar}
            placeholder="Ex.: 3, 7, 12"
            onChange={(e) => setTexto(e.target.value)}
            aria-describedby={`pref-apoio-${n}`}
          />
          <p className={campos.apoio} id={`pref-apoio-${n}`}>
            Números separados por vírgula, o mais preferido primeiro.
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
        </div>
      )}
    </form>
  );
}
