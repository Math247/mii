import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  atualizarSaida,
  criarSaida,
  FalhaNaApi,
  listarSaidas,
  listarTerritorios,
  type ModoDaSaida,
  type Saida,
  type Territorio,
} from "../api/cliente";
import { AbasDoCampo } from "../componentes/AbasDoCampo";
import { Cabecalho } from "../componentes/Cabecalho";
import { MultiSelecao } from "../componentes/MultiSelecao";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import telas from "./telas.module.css";

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

type Dados = {
  dia_da_semana: number;
  posicao: number;
  nome: string;
  modo: ModoDaSaida;
  territorios: number[];
};

const NOVA: Dados = {
  dia_da_semana: 2,
  posicao: 1,
  nome: "",
  modo: "todos_menos",
  territorios: [],
};

/**
 * As saídas do campo: o dia da semana, a posição nele (domingo 1, domingo 2) e
 * os territórios que a saída **não pode** usar ou **só pode** usar. É daqui que
 * o Mii tira o grupo de territórios de cada saída, e nada disso está escrito no
 * código: mudou a regra do campo, muda-se o cadastro.
 *
 * Saídas no mesmo dia e posição são variantes (as casas do domingo): o dono
 * escolhe uma por semana na semana do campo.
 */
export function Saidas({ podeAlterar }: { podeAlterar: boolean }) {
  const [saidas, setSaidas] = useState<Saida[]>([]);
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const [s, t] = await Promise.all([listarSaidas(), listarTerritorios()]);
      setSaidas(s);
      setTerritorios(t.filter((x) => x.ativo));
    } catch {
      setErro("Não foi possível carregar as saídas.");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  /** Faz a gravação e diz se deu certo, para o cartão mostrar o "Salvo". */
  async function tentar(acao: () => Promise<unknown>): Promise<boolean> {
    setErro(null);
    try {
      await acao();
      await carregar();
      return true;
    } catch (falha) {
      setErro(
        falha instanceof FalhaNaApi && falha.detalhe === "saida_repetida"
          ? "Já existe uma saída com este dia, posição e nome."
          : falha instanceof FalhaNaApi && falha.motivo === "invalido"
            ? "Confira os dados da saída."
            : "Não foi possível salvar.",
      );
      return false;
    }
  }

  return (
    <>
      <Cabecalho titulo="Cadastro do campo" aba="Saídas" />
      <AbasDoCampo />
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}

      <section className={telas.secao} aria-labelledby="saidas">
        <h2 id="saidas" className={telas.tituloDaSecao}>
          Saídas do campo
        </h2>
        <p className={telas.apoio}>
          Cada saída diz quais territórios aceita: todos, menos os que você marcar, ou
          só os que você marcar. Duas saídas no mesmo dia e na mesma posição são opções
          entre si (as casas do domingo): você escolhe a de cada semana.
        </p>
        {saidas.length === 0 && (
          <p className={telas.apoio}>Nenhuma saída cadastrada ainda.</p>
        )}
        {saidas.map((s) => (
          <FormularioDaSaida
            key={`${s.id}-${s.nome}-${s.modo}-${s.dia_da_semana}-${s.posicao}-${s.ativa}-${s.territorios.join(",")}`}
            inicial={s}
            territorios={territorios}
            podeAlterar={podeAlterar}
            aoSalvar={(dados, ativa) =>
              tentar(() => atualizarSaida(s.id, { ...dados, ativa }))
            }
          />
        ))}
      </section>

      {podeAlterar && (
        <section className={telas.secao} aria-labelledby="nova-saida">
          <h2 id="nova-saida" className={telas.tituloDaSecao}>
            Nova saída
          </h2>
          <FormularioDaSaida
            inicial={null}
            territorios={territorios}
            podeAlterar
            aoSalvar={(dados) => tentar(() => criarSaida(dados))}
          />
        </section>
      )}
    </>
  );
}

function FormularioDaSaida({
  inicial,
  territorios,
  podeAlterar,
  aoSalvar,
}: {
  /** Vazio: uma saída nova. */
  inicial: Saida | null;
  territorios: Territorio[];
  podeAlterar: boolean;
  aoSalvar: (dados: Dados, ativa: boolean) => Promise<boolean>;
}) {
  const base: Dados = inicial ?? NOVA;
  const [dados, setDados] = useState<Dados>({
    dia_da_semana: base.dia_da_semana,
    posicao: base.posicao,
    nome: base.nome,
    modo: base.modo,
    territorios: base.territorios,
  });
  const [ativa, setAtiva] = useState(inicial?.ativa ?? true);
  // O aviso mora ao lado do botão que o pediu. Some quando o cartão é editado.
  const [salvo, setSalvo] = useState(false);
  const idBase = `saida-${inicial?.id ?? "nova"}`;

  function mudar(parcial: Partial<Dados>) {
    setSalvo(false);
    setDados((atuais) => ({ ...atuais, ...parcial }));
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setSalvo(false);
    if (!dados.nome.trim()) return;
    const deu = await aoSalvar({ ...dados, nome: dados.nome.trim() }, ativa);
    setSalvo(deu);
    if (deu && inicial === null) {
      setDados(NOVA);
    }
  }

  const proibe = dados.modo === "todos_menos";

  return (
    <form className={telas.cartao} onSubmit={salvar} noValidate>
      <h3 className={telas.tituloDoCartao}>
        {inicial
          ? `${DIAS[inicial.dia_da_semana - 1]} ${inicial.posicao}: ${inicial.nome}`
          : "Cadastrar uma saída"}
      </h3>

      <label className={campos.rotulo} htmlFor={`${idBase}-dia`}>
        Dia da semana
      </label>
      <select
        id={`${idBase}-dia`}
        className={campos.campo}
        value={dados.dia_da_semana}
        disabled={!podeAlterar}
        onChange={(e) => mudar({ dia_da_semana: Number(e.target.value) })}
      >
        {DIAS.map((nome, i) => (
          <option key={nome} value={i + 1}>
            {nome}
          </option>
        ))}
      </select>

      <label className={campos.rotulo} htmlFor={`${idBase}-posicao`}>
        Posição no dia
      </label>
      <select
        id={`${idBase}-posicao`}
        className={campos.campo}
        value={dados.posicao}
        disabled={!podeAlterar}
        onChange={(e) => mudar({ posicao: Number(e.target.value) })}
      >
        {[1, 2, 3].map((n) => (
          <option key={n} value={n}>
            {n === 1 ? "1 (a primeira saída do dia)" : n}
          </option>
        ))}
      </select>
      <p className={campos.apoio}>
        Domingo 1 e domingo 2 são duas saídas no mesmo dia. Para as opções de uma mesma
        saída (as casas), use a mesma posição e nomes diferentes.
      </p>

      <label className={campos.rotulo} htmlFor={`${idBase}-nome`}>
        Nome
      </label>
      <input
        id={`${idBase}-nome`}
        className={campos.campo}
        maxLength={40}
        value={dados.nome}
        disabled={!podeAlterar}
        onChange={(e) => mudar({ nome: e.target.value })}
      />

      <fieldset className={campos.grupo} disabled={!podeAlterar}>
        <legend className={campos.rotulo}>Quais territórios esta saída usa</legend>
        <label>
          <input
            type="radio"
            name={`${idBase}-modo`}
            checked={dados.modo === "todos_menos"}
            onChange={() => mudar({ modo: "todos_menos" })}
          />{" "}
          Todos, menos os que eu marcar
        </label>
        <br />
        <label>
          <input
            type="radio"
            name={`${idBase}-modo`}
            checked={dados.modo === "somente"}
            onChange={() => mudar({ modo: "somente" })}
          />{" "}
          Só os que eu marcar
        </label>
      </fieldset>

      <MultiSelecao
        rotulo={
          proibe
            ? "Territórios que esta saída não usa"
            : "Territórios que esta saída usa"
        }
        opcoes={territorios.map((t) => ({
          valor: t.id,
          rotulo: `Território ${t.numero}`,
        }))}
        selecionados={dados.territorios}
        aoMudar={(v) => mudar({ territorios: v })}
        desabilitado={!podeAlterar}
        vazio={
          proibe ? "Nenhum: a saída usa todos." : "Nenhum: a saída não usa nenhum."
        }
        apoio={
          proibe
            ? "O Mii nunca propõe estes para esta saída. Você ainda pode escolher um deles na semana do campo, e o Mii só avisa."
            : "O Mii só propõe estes para esta saída. Você ainda pode escolher outro na semana do campo, e o Mii só avisa."
        }
      />

      {inicial && (
        <label>
          <input
            type="checkbox"
            checked={ativa}
            disabled={!podeAlterar}
            onChange={(e) => {
              setSalvo(false);
              setAtiva(e.target.checked);
            }}
          />{" "}
          Em uso
        </label>
      )}

      {podeAlterar && (
        <div className={botoes.acoes}>
          <button type="submit" className={`${botoes.botao} ${botoes.primario}`}>
            {inicial ? `Salvar ${inicial.nome}` : "Cadastrar saída"}
          </button>
          <span role="status" className={telas.apoio}>
            {salvo ? "✓ Salvo." : ""}
          </span>
        </div>
      )}
    </form>
  );
}
