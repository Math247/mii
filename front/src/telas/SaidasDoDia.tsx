import { type FormEvent, useRef, useState } from "react";
import {
  atualizarSaida,
  criarSaida,
  FalhaNaApi,
  type ModoDaSaida,
  type Saida,
  type Territorio,
} from "../api/cliente";
import { MultiSelecao } from "../componentes/MultiSelecao";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import telas from "./telas.module.css";

type Dados = {
  nome: string;
  modo: ModoDaSaida;
  territorios: number[];
  unica_do_dia: boolean;
};

const NOVA: Dados = {
  nome: "",
  modo: "todos_menos",
  territorios: [],
  unica_do_dia: false,
};

/** Um formulário em branco aberto no dia: uma saída nova, ou outra opção de uma saída. */
type Rascunho = { chave: number; posicao: number };

/**
 * As saídas de um dia de campo. O dia tem **quantas saídas** você cadastrar (o
 * domingo tem duas), e cada saída diz quais territórios **não pode** ou **só
 * pode** usar. É daqui que o Mii tira o grupo de territórios de cada saída, e
 * nada disso está escrito no código: mudou a regra do campo, muda-se o cadastro.
 *
 * Uma saída pode ter mais de uma **opção** (as casas do domingo 2): o dono
 * escolhe a de cada semana na semana do campo, e o território é da saída.
 */
export function SaidasDoDia({
  dia,
  nomeDoDia,
  saidas,
  territorios,
  podeAlterar,
  aoGravar,
  aoFalhar,
}: {
  dia: number;
  nomeDoDia: string;
  /** As saídas do dia (de todas as posições). */
  saidas: Saida[];
  territorios: Territorio[];
  podeAlterar: boolean;
  /** Recarrega o cadastro depois de gravar. */
  aoGravar: () => Promise<void>;
  aoFalhar: (mensagem: string) => void;
}) {
  const [rascunhos, setRascunhos] = useState<Rascunho[]>([]);
  const proximaChave = useRef(0);
  const nome = nomeDoDia.toLowerCase();

  /** Faz a gravação e diz se deu certo, para o cartão mostrar o "Salvo". */
  async function tentar(acao: () => Promise<unknown>): Promise<boolean> {
    try {
      await acao();
      await aoGravar();
      return true;
    } catch (falha) {
      aoFalhar(
        falha instanceof FalhaNaApi && falha.detalhe === "saida_repetida"
          ? "Já existe uma opção com este nome nesta saída."
          : falha instanceof FalhaNaApi && falha.motivo === "invalido"
            ? "Confira os dados da saída."
            : "Não foi possível salvar.",
      );
      return false;
    }
  }

  function abrirRascunho(posicao: number) {
    proximaChave.current += 1;
    setRascunhos((r) => [...r, { chave: proximaChave.current, posicao }]);
  }

  const fecharRascunho = (chave: number) =>
    setRascunhos((r) => r.filter((x) => x.chave !== chave));

  const posicoes = [
    ...new Set([...saidas.map((s) => s.posicao), ...rascunhos.map((r) => r.posicao)]),
  ].sort((a, b) => a - b);

  return (
    <section aria-label={`Saídas de ${nome}`} className={telas.divisoria}>
      <h4 className={telas.tituloDoCartao}>Saídas de {nome}</h4>
      {posicoes.length === 0 && (
        <p className={telas.apoio}>Nenhuma saída cadastrada neste dia.</p>
      )}
      {posicoes.map((posicao) => {
        const opcoes = saidas.filter((s) => s.posicao === posicao);
        const abertos = rascunhos.filter((r) => r.posicao === posicao);
        return (
          <div key={posicao} className={telas.grupoDeSaida}>
            <h5 className={telas.tituloDoCartao}>Saída {posicao}</h5>
            {opcoes.length + abertos.length > 1 && (
              <p className={telas.apoio}>
                Esta saída tem mais de uma opção: você escolhe a de cada semana.
              </p>
            )}
            {opcoes.map((s) => (
              <FormularioDaSaida
                key={`${s.id}-${s.nome}-${s.modo}-${s.ativa}-${s.unica_do_dia}-${s.territorios.join(",")}`}
                inicial={s}
                idBase={`saida-${s.id}`}
                territorios={territorios}
                podeAlterar={podeAlterar}
                aoSalvar={(dados, ativa) =>
                  tentar(() =>
                    atualizarSaida(s.id, {
                      ...dados,
                      dia_da_semana: dia,
                      posicao,
                      ativa,
                    }),
                  )
                }
              />
            ))}
            {abertos.map((r) => (
              <FormularioDaSaida
                key={r.chave}
                inicial={null}
                idBase={`saida-nova-${dia}-${r.chave}`}
                titulo={opcoes.length > 0 ? "Outra opção" : "Nova saída"}
                territorios={territorios}
                podeAlterar
                aoSalvar={async (dados) => {
                  const deu = await tentar(() =>
                    criarSaida({ ...dados, dia_da_semana: dia, posicao }),
                  );
                  if (deu) fecharRascunho(r.chave);
                  return deu;
                }}
                aoCancelar={() => fecharRascunho(r.chave)}
              />
            ))}
            {podeAlterar && opcoes.length > 0 && (
              <div className={botoes.acoes}>
                <button
                  type="button"
                  className={`${botoes.botao} ${botoes.secundario}`}
                  onClick={() => abrirRascunho(posicao)}
                >
                  Outra opção para a saída {posicao} de {nome}
                </button>
              </div>
            )}
          </div>
        );
      })}
      {podeAlterar && (
        <div className={botoes.acoes}>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() =>
              abrirRascunho(posicoes.length ? Math.max(...posicoes) + 1 : 1)
            }
          >
            Acrescentar saída em {nome}
          </button>
        </div>
      )}
    </section>
  );
}

function FormularioDaSaida({
  inicial,
  idBase,
  titulo,
  territorios,
  podeAlterar,
  aoSalvar,
  aoCancelar,
}: {
  /** Vazio: uma saída ou uma opção nova. */
  inicial: Saida | null;
  idBase: string;
  titulo?: string;
  territorios: Territorio[];
  podeAlterar: boolean;
  aoSalvar: (dados: Dados, ativa: boolean) => Promise<boolean>;
  aoCancelar?: () => void;
}) {
  const base: Dados = inicial
    ? { ...inicial, unica_do_dia: inicial.unica_do_dia ?? false }
    : NOVA;
  const [dados, setDados] = useState<Dados>({
    nome: base.nome,
    modo: base.modo,
    territorios: base.territorios,
    unica_do_dia: base.unica_do_dia,
  });
  const [ativa, setAtiva] = useState(inicial?.ativa ?? true);
  // O aviso mora ao lado do botão que o pediu. Some quando o cartão é editado.
  const [salvo, setSalvo] = useState(false);

  function mudar(parcial: Partial<Dados>) {
    setSalvo(false);
    setDados((atuais) => ({ ...atuais, ...parcial }));
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setSalvo(false);
    if (!dados.nome.trim()) return;
    setSalvo(await aoSalvar({ ...dados, nome: dados.nome.trim() }, ativa));
  }

  const proibe = dados.modo === "todos_menos";

  return (
    <form className={telas.subcartao} onSubmit={salvar} noValidate>
      <h6 className={telas.tituloDoCartao}>{inicial ? inicial.nome : titulo}</h6>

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

      <fieldset className={telas.opcoesDaSaida} disabled={!podeAlterar}>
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

      <label>
        <input
          type="checkbox"
          checked={dados.unica_do_dia}
          disabled={!podeAlterar}
          onChange={(e) => mudar({ unica_do_dia: e.target.checked })}
        />{" "}
        Com esta opção, é a única saída do dia
      </label>
      <p className={campos.apoio}>
        Escolhida no Calendário, as outras saídas do dia ficam sem saída naquela semana,
        sem você marcar à mão.
      </p>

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
            {inicial ? `Salvar ${inicial.nome}` : "Cadastrar"}
          </button>
          {aoCancelar && (
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={aoCancelar}
            >
              Cancelar
            </button>
          )}
          <span role="status" className={telas.apoio}>
            {salvo ? "✓ Salvo." : ""}
          </span>
        </div>
      )}
    </form>
  );
}
