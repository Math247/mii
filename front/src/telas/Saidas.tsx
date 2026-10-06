import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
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
  nome: string;
  modo: ModoDaSaida;
  territorios: number[];
};

const NOVA: Dados = { nome: "", modo: "todos_menos", territorios: [] };

/** Um formulário em branco aberto num dia: uma saída nova, ou outra opção de uma saída. */
type Rascunho = { chave: number; dia: number; posicao: number };

/**
 * As saídas do campo, dia a dia. Cada dia tem **quantas saídas** você disser
 * (o domingo tem duas), e cada saída diz quais territórios **não pode** ou **só
 * pode** usar. É daqui que o Mii tira o grupo de territórios de cada saída, e
 * nada disso está escrito no código: mudou a regra do campo, muda-se o cadastro.
 *
 * Uma saída pode ter mais de uma **opção** (as casas do domingo 2): o dono
 * escolhe a de cada semana na semana do campo, e o território é da saída.
 */
export function Saidas({ podeAlterar }: { podeAlterar: boolean }) {
  const [saidas, setSaidas] = useState<Saida[]>([]);
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [rascunhos, setRascunhos] = useState<Rascunho[]>([]);
  const proximaChave = useRef(0);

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
          ? "Já existe uma opção com este nome nesta saída."
          : falha instanceof FalhaNaApi && falha.motivo === "invalido"
            ? "Confira os dados da saída."
            : "Não foi possível salvar.",
      );
      return false;
    }
  }

  function abrirRascunho(dia: number, posicao: number) {
    proximaChave.current += 1;
    setRascunhos((r) => [...r, { chave: proximaChave.current, dia, posicao }]);
  }

  const fecharRascunho = (chave: number) =>
    setRascunhos((r) => r.filter((x) => x.chave !== chave));

  return (
    <>
      <Cabecalho titulo="Cadastro do campo" aba="Saídas" />
      <AbasDoCampo />
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}

      <p className={telas.apoio}>
        Cada dia tem as saídas que você cadastrar, e cada saída diz quais territórios
        usa: todos, menos os que você marcar, ou só os que você marcar. Uma saída pode
        ter mais de uma opção (as casas do domingo): você escolhe a de cada semana.
      </p>

      {DIAS.map((nomeDoDia, i) => {
        const dia = i + 1;
        const doDia = saidas.filter((s) => s.dia_da_semana === dia);
        const posicoes = [
          ...new Set([
            ...doDia.map((s) => s.posicao),
            ...rascunhos.filter((r) => r.dia === dia).map((r) => r.posicao),
          ]),
        ].sort((a, b) => a - b);
        return (
          <section key={dia} className={telas.secao} aria-labelledby={`dia-${dia}`}>
            <h2 id={`dia-${dia}`} className={telas.tituloDaSecao}>
              {nomeDoDia}
            </h2>
            {posicoes.length === 0 && (
              <p className={telas.apoio}>Nenhuma saída cadastrada neste dia.</p>
            )}
            {posicoes.map((posicao) => {
              const opcoes = doDia.filter((s) => s.posicao === posicao);
              const abertos = rascunhos.filter(
                (r) => r.dia === dia && r.posicao === posicao,
              );
              return (
                <div key={posicao}>
                  <h3 className={telas.tituloDoCartao}>Saída {posicao}</h3>
                  {opcoes.length + abertos.length > 1 && (
                    <p className={telas.apoio}>
                      Esta saída tem mais de uma opção: você escolhe a de cada semana.
                    </p>
                  )}
                  {opcoes.map((s) => (
                    <FormularioDaSaida
                      key={`${s.id}-${s.nome}-${s.modo}-${s.ativa}-${s.territorios.join(",")}`}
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
                      idBase={`saida-nova-${r.chave}`}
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
                        onClick={() => abrirRascunho(dia, posicao)}
                      >
                        Outra opção para a saída {posicao} de {nomeDoDia.toLowerCase()}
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
                    abrirRascunho(dia, posicoes.length ? Math.max(...posicoes) + 1 : 1)
                  }
                >
                  Acrescentar saída em {nomeDoDia.toLowerCase()}
                </button>
              </div>
            )}
          </section>
        );
      })}
    </>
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
  const base: Dados = inicial ?? NOVA;
  const [dados, setDados] = useState<Dados>({
    nome: base.nome,
    modo: base.modo,
    territorios: base.territorios,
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
    <form className={telas.cartao} onSubmit={salvar} noValidate>
      <h4 className={telas.tituloDoCartao}>{inicial ? inicial.nome : titulo}</h4>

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
