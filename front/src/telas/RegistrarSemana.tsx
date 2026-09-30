import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import {
  buscarSemana,
  FalhaNaApi,
  gravarSemana,
  listarPessoas,
  listarTiposDeParte,
  type Parte,
  type Pessoa,
  type TipoDeParte,
} from "../api/cliente";
import { Aviso } from "../componentes/Aviso";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { ordenarPorNome } from "../ordenar";
import estilo from "./RegistrarSemana.module.css";
import telas from "./telas.module.css";

/**
 * Registrar semana: a data da reunião e as partes dela, escolhidas pelo
 * dono, sem sugestão.
 *
 * **Escolher uma data que já tem registro reabre a semana.** As partes
 * gravadas voltam para a tela, e salvar substitui a semana inteira. É o
 * caminho para corrigir um nome trocado ou uma parte a mais, e é também o
 * que impede a mesma data de ser registrada duas vezes.
 */

type Rascunho = { tipo: string; principal: string; ajudante: string };
type Campo = keyof Rascunho;
type Erros = Record<string, string>;

const vazia = (): Rascunho => ({ tipo: "", principal: "", ajudante: "" });

export function RegistrarSemana({ podeAlterar }: { podeAlterar: boolean }) {
  const [base, setBase] = useState<
    | { nome: "carregando" }
    | { nome: "erro" }
    | { nome: "pronta"; tipos: TipoDeParte[]; pessoas: Pessoa[] }
  >({ nome: "carregando" });

  useEffect(() => {
    let vale = true;
    Promise.all([listarTiposDeParte(), listarPessoas()])
      .then(([tipos, pessoas]) => vale && setBase({ nome: "pronta", tipos, pessoas }))
      .catch(() => vale && setBase({ nome: "erro" }));
    return () => {
      vale = false;
    };
  }, []);

  return (
    <>
      <Cabecalho
        titulo="Registrar semana"
        apoio={podeAlterar ? "Copie do Hourglass as partes desta reunião." : undefined}
      />

      {!podeAlterar && (
        <section className={telas.cartao}>
          <p className={telas.apoio}>
            Esta conta pode consultar a escala, mas registrar semanas é para quem monta
            a escala.
          </p>
        </section>
      )}

      {podeAlterar && base.nome === "carregando" && (
        <p className={telas.apoio}>Carregando…</p>
      )}

      {podeAlterar && base.nome === "erro" && (
        <section className={telas.cartao}>
          <p className={telas.apoio}>
            Não foi possível carregar as irmãs. Verifique a internet e recarregue a
            página.
          </p>
        </section>
      )}

      {podeAlterar &&
        base.nome === "pronta" &&
        (base.pessoas.filter((p) => p.ativa).length < 2 ? (
          <section className={telas.cartao}>
            <h2 className={telas.tituloDoCartao}>
              Para registrar uma semana, cadastre as irmãs primeiro.
            </h2>
            <p className={telas.apoio}>
              São precisas pelo menos duas: uma principal e uma ajudante.
            </p>
            <div className={botoes.acoes}>
              <Link to="/irmas/nova" className={`${botoes.botao} ${botoes.primario}`}>
                Cadastrar irmã
              </Link>
            </div>
          </section>
        ) : (
          <Formulario tipos={base.tipos} pessoas={base.pessoas} />
        ))}
    </>
  );
}

type Consulta =
  | { estado: "sem_data" }
  | { estado: "consultando" }
  | { estado: "falhou" }
  | { estado: "pronta"; registradas: number };

function Formulario({ tipos, pessoas }: { tipos: TipoDeParte[]; pessoas: Pessoa[] }) {
  const [data, setData] = useState("");
  const [partes, setPartes] = useState<Rascunho[]>([vazia()]);
  // O que se sabe sobre a data escolhida: se ainda está sendo conferida,
  // se a conferência falhou, ou quantas partes ela já tinha gravadas.
  const [consulta, setConsulta] = useState<Consulta>({ estado: "sem_data" });
  const [tentativa, setTentativa] = useState(0);
  const [erros, setErros] = useState<Erros>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [nova, setNova] = useState<number | null>(null);
  // Para onde o foco vai no próximo desenho. O `vez` muda a cada pedido,
  // para que pedir o mesmo alvo duas vezes seguidas ainda dispare o
  // efeito -- sem ele, acrescentar, remover e acrescentar de novo
  // deixaria o foco para trás na segunda vez.
  const [focoPara, setFocoPara] = useState<{ id: string; vez: number } | null>(null);

  // De que data vieram as partes que estão na tela, se vieram de uma
  // semana gravada. Uma ref, e não um estado, porque ela não muda o que
  // se desenha -- e, como estado, faria o efeito da data rodar de novo.
  const origem = useRef<string | null>(null);

  const formulario = useRef<HTMLFormElement>(null);
  const refAviso = useRef<HTMLDivElement>(null);
  const refErroGeral = useRef<HTMLParagraphElement>(null);
  const idData = useId();

  const porId = new Map(pessoas.map((p) => [p.id, p]));
  const ativas = ordenarPorNome(pessoas.filter((p) => p.ativa));
  const registradas = consulta.estado === "pronta" ? consulta.registradas : 0;

  // Ao escolher uma data, pergunta ao servidor se ela já tem registro.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `tentativa` não é lida aqui de propósito -- mudar o valor dela é o que refaz a consulta no "Tentar de novo".
  useEffect(() => {
    // As partes carregadas de uma semana pertencem àquela semana. Trocar
    // a data as tira da tela -- senão, abrir uma semana gravada e trocar
    // para uma data vazia deixaria as partes da primeira prontas para
    // serem gravadas na segunda, sem aviso nenhum. O que foi preenchido
    // do zero, numa data sem registro, fica.
    if (origem.current !== null && origem.current !== data) {
      origem.current = null;
      setPartes([vazia()]);
      setErros({});
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      setConsulta({ estado: "sem_data" });
      return;
    }
    setConsulta({ estado: "consultando" });
    let vale = true;
    buscarSemana(data)
      .then((gravadas) => {
        if (!vale) return;
        setConsulta({ estado: "pronta", registradas: gravadas.length });
        if (gravadas.length > 0) {
          origem.current = data;
          setPartes(gravadas.map(comoRascunho));
          setErros({});
        }
      })
      .catch(() => vale && setConsulta({ estado: "falhou" }));
    return () => {
      vale = false;
    };
  }, [data, tentativa]);

  useEffect(() => {
    if (aviso) refAviso.current?.focus();
  }, [aviso]);

  useEffect(() => {
    if (erroGeral) refErroGeral.current?.focus();
  }, [erroGeral]);

  useEffect(() => {
    if (!focoPara) return;
    const alvo =
      formulario.current?.querySelector<HTMLElement>(`#${focoPara.id}`) ??
      formulario.current?.querySelector<HTMLElement>("[data-acrescentar]");
    alvo?.focus();
  }, [focoPara]);

  function focar(id: string) {
    setFocoPara((antes) => ({ id, vez: (antes?.vez ?? 0) + 1 }));
  }

  function mudar(indice: number, campo: Campo, valor: string) {
    setPartes((antes) =>
      antes.map((p, i) => (i === indice ? { ...p, [campo]: valor } : p)),
    );
    setAviso(null);
  }

  function acrescentar() {
    setPartes((antes) => [...antes, vazia()]);
    setNova(partes.length);
    // A parte recém-acrescentada recebe o foco no primeiro campo.
    focar(`tipo-${partes.length}`);
  }

  function remover(indice: number) {
    setPartes((antes) => antes.filter((_, i) => i !== indice));
    setErros({});
    setNova(null);
    // O foco vai para a parte que tomou o lugar, ou, se era a última,
    // para "Acrescentar parte".
    focar(`tipo-${indice}`);
  }

  /** Em que parte (1, 2...) esta pessoa já está, fora a parte `exceto`. */
  function ondeEsta(pessoaId: string, exceto: number): number | null {
    const i = partes.findIndex(
      (p, j) => j !== exceto && (p.principal === pessoaId || p.ajudante === pessoaId),
    );
    return i === -1 ? null : i + 1;
  }

  function validar(): Erros {
    const novos: Erros = {};
    if (!data) novos.data = "Informe a data da reunião.";
    partes.forEach((p, i) => {
      if (!p.tipo) novos[`tipo-${i}`] = "Escolha qual é a parte.";
      if (!p.principal) novos[`principal-${i}`] = "Escolha quem foi a principal.";
      if (!p.ajudante) novos[`ajudante-${i}`] = "Escolha quem foi a ajudante.";
      else if (p.ajudante === p.principal) {
        novos[`ajudante-${i}`] = "A ajudante precisa ser outra pessoa.";
      }
      for (const campo of ["principal", "ajudante"] as const) {
        const chave = `${campo}-${i}`;
        const antes = p[campo] ? ondeEsta(p[campo], i) : null;
        // A repetição é marcada na parte que vem **depois**: a primeira
        // escolha estava certa, a segunda é que colide.
        if (!novos[chave] && antes !== null && antes < i + 1) {
          const nome = porId.get(Number(p[campo]))?.nome ?? "Esta irmã";
          novos[chave] =
            `${nome} já está na Parte ${antes}. Ninguém faz duas partes na mesma reunião.`;
        }
      }
    });
    return novos;
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;
    setErroGeral(null);
    setAviso(null);

    const novos = validar();
    setErros(novos);
    const primeiro = ordemDosCampos(partes.length).find((chave) => novos[chave]);
    if (primeiro) {
      focar(primeiro);
      return;
    }

    // Sem saber se a data já tem registro, salvar poderia apagar uma
    // semana gravada sem que ninguém percebesse. Enquanto a conferência
    // não termina -- ou se ela falhou --, não se salva.
    if (consulta.estado === "consultando") {
      setErroGeral(
        "Ainda conferindo se esta data já tem registro. Tente de novo em instantes.",
      );
      return;
    }
    if (consulta.estado === "falhou") {
      setErroGeral(
        'Não foi possível conferir se esta data já tem registro. Use "Tentar de novo" ao lado da data antes de salvar.',
      );
      return;
    }

    setEnviando(true);
    try {
      const gravadas = await gravarSemana(data, partes.map(comoParte));
      setAviso(
        `Semana de ${dataCurta(data)} ${registradas > 0 ? "corrigida" : "registrada"}, ` +
          `com ${gravadas.length} ${gravadas.length === 1 ? "parte" : "partes"}. ` +
          "As páginas das irmãs já foram atualizadas.",
      );
      recomecar();
    } catch (erro) {
      setErroGeral(mensagemDe(erro));
    } finally {
      setEnviando(false);
    }
  }

  async function apagar() {
    if (enviando || !registradas) return;
    // Aqui, e só aqui, há confirmação: apagar o registro de uma semana
    // não se desfaz com um toque, ao contrário de desativar uma irmã.
    const certeza = window.confirm(
      `Apagar o registro da semana de ${dataCurta(data)}, com ${registradas} ` +
        `${registradas === 1 ? "parte" : "partes"}? Isto não pode ser desfeito.`,
    );
    if (!certeza) return;

    setErroGeral(null);
    setEnviando(true);
    try {
      await gravarSemana(data, []);
      setAviso(`Registro da semana de ${dataCurta(data)} apagado.`);
      recomecar();
    } catch (erro) {
      setErroGeral(mensagemDe(erro));
    } finally {
      setEnviando(false);
    }
  }

  function recomecar() {
    origem.current = null;
    setData("");
    setPartes([vazia()]);
    setErros({});
    setNova(null);
  }

  return (
    <>
      {aviso && <Aviso texto={aviso} ref={refAviso} />}
      {erroGeral && (
        <p className={estilo.erroGeral} ref={refErroGeral} tabIndex={-1} role="alert">
          {erroGeral}
        </p>
      )}

      <form
        ref={formulario}
        className={campos.formulario}
        onSubmit={salvar}
        noValidate
        aria-busy={consulta.estado === "consultando" || undefined}
      >
        <div className={campos.grupo}>
          <label className={campos.rotulo} htmlFor="data">
            Data da reunião
          </label>
          <input
            id="data"
            type="date"
            className={`${campos.campo} ${estilo.data}`}
            value={data}
            onChange={(evento) => {
              setData(evento.target.value);
              setAviso(null);
            }}
            aria-invalid={erros.data ? true : undefined}
            aria-describedby={[erros.data && `${idData}-erro`, `${idData}-situacao`]
              .filter(Boolean)
              .join(" ")}
          />
          {erros.data && (
            <p className={campos.erro} id={`${idData}-erro`}>
              {erros.data}
            </p>
          )}

          {/* A região existe sempre, e o texto entra nela. Um `role="status"`
              que já nasce com o conteúdo costuma não ser lido -- e é
              justamente quando a data reabre uma semana, e as partes mudam
              por baixo, que o leitor de tela precisa avisar. */}
          <div role="status" id={`${idData}-situacao`}>
            {registradas > 0 && (
              <p className={estilo.jaRegistrada}>
                Esta semana já está registrada, com {registradas}{" "}
                {registradas === 1 ? "parte" : "partes"}. Elas estão abaixo; salvar
                substitui o registro.
              </p>
            )}
            {consulta.estado === "falhou" && (
              <p className={campos.erro}>
                Não foi possível conferir se esta data já tem registro.
              </p>
            )}
          </div>
          {consulta.estado === "falhou" && (
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => {
                // O erro geral que mandava tentar de novo deixa de valer.
                setErroGeral(null);
                setTentativa((t) => t + 1);
              }}
            >
              Tentar de novo
            </button>
          )}
        </div>

        <div className={estilo.partes}>
          {partes.map((parte, i) => (
            <CartaoDaParte
              // A posição é a identidade da parte nesta tela: ela é
              // "Parte 1", "Parte 2". Não há id até ser gravada.
              // biome-ignore lint/suspicious/noArrayIndexKey: a posição é o nome da parte
              key={i}
              indice={i}
              parte={parte}
              tipos={tipos}
              ativas={ativas}
              porId={porId}
              erros={erros}
              entrando={i === nova}
              podeRemover={partes.length > 1}
              ondeEsta={ondeEsta}
              aoMudar={mudar}
              aoRemover={remover}
            />
          ))}
        </div>

        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario}`}
          onClick={acrescentar}
          data-acrescentar
        >
          <span aria-hidden="true">+</span> Acrescentar parte
        </button>

        <div className={estilo.salvar}>
          <button
            type="submit"
            className={`${botoes.botao} ${botoes.primario}`}
            aria-busy={enviando || undefined}
          >
            {enviando ? "Salvando…" : "Salvar semana"}
          </button>
        </div>
      </form>

      {registradas > 0 && (
        <section className={estilo.apagar} aria-labelledby="titulo-apagar">
          <h2 id="titulo-apagar" className={telas.tituloDoCartao}>
            Apagar o registro
          </h2>
          <p className={telas.apoio}>
            Para quando a semana foi registrada na data errada. As páginas das irmãs
            voltam a ficar como antes dela.
          </p>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => void apagar()}
          >
            Apagar a semana de {dataCurta(data)}
          </button>
        </section>
      )}
    </>
  );
}

function CartaoDaParte({
  indice,
  parte,
  tipos,
  ativas,
  porId,
  erros,
  entrando,
  podeRemover,
  ondeEsta,
  aoMudar,
  aoRemover,
}: {
  indice: number;
  parte: Rascunho;
  tipos: TipoDeParte[];
  ativas: Pessoa[];
  porId: Map<number, Pessoa>;
  erros: Erros;
  entrando: boolean;
  podeRemover: boolean;
  ondeEsta: (pessoaId: string, exceto: number) => number | null;
  aoMudar: (indice: number, campo: Campo, valor: string) => void;
  aoRemover: (indice: number) => void;
}) {
  const numero = indice + 1;
  const tipoEscolhido = parte.tipo ? Number(parte.tipo) : null;

  /**
   * O nome da opção, com o que for preciso saber antes de escolher: se
   * ela já está em outra parte, e se está fora do cadastro.
   */
  function rotulo(pessoa: Pessoa, motivo: string | null): string {
    const sufixos = [];
    const outra = ondeEsta(String(pessoa.id), indice);
    if (outra !== null) sufixos.push(`já na Parte ${outra}`);
    if (motivo) sufixos.push(motivo);
    return sufixos.length ? `${pessoa.nome} — ${sufixos.join(", ")}` : pessoa.nome;
  }

  // Quem já está escolhida e não aparece entre as ativas (foi desativada
  // depois daquela reunião) continua na lista: uma semana antiga precisa
  // poder ser corrigida sem trocar quem de fato fez a parte.
  function extra(escolhida: string): Pessoa | null {
    const pessoa = escolhida ? porId.get(Number(escolhida)) : undefined;
    return pessoa && !pessoa.ativa ? pessoa : null;
  }

  // Principal: todas as ativas, porque o sistema sinaliza e nunca
  // bloqueia. Quem está fora do cadastro vai para um segundo grupo, com o
  // motivo no próprio nome.
  const foraDoCadastro = (p: Pessoa): string | null =>
    p.so_ajudante
      ? "só ajudante"
      : tipoEscolhido !== null && !p.partes.includes(tipoEscolhido)
        ? "não faz esta parte"
        : null;
  const pelo = ativas.filter((p) => !foraDoCadastro(p));
  const fora = ativas.filter((p) => foraDoCadastro(p));
  const principalExtra = extra(parte.principal);
  const ajudanteExtra = extra(parte.ajudante);

  const tipoForaDaLista =
    tipoEscolhido !== null && !tipos.some((t) => t.id === tipoEscolhido);

  return (
    <section
      className={`${estilo.parte} ${entrando ? estilo.entra : ""}`}
      aria-labelledby={`titulo-parte-${indice}`}
    >
      <h2 id={`titulo-parte-${indice}`} className={telas.tituloDoCartao}>
        Parte {numero}
      </h2>

      <Selecao
        id={`tipo-${indice}`}
        rotulo="Qual parte"
        erro={erros[`tipo-${indice}`]}
        valor={parte.tipo}
        aoMudar={(v) => aoMudar(indice, "tipo", v)}
      >
        <option value="">Escolha a parte</option>
        {tipos.map((t) => (
          <option key={t.id} value={t.id}>
            {t.nome}
          </option>
        ))}
        {tipoForaDaLista && <option value={parte.tipo}>Tipo desativado</option>}
      </Selecao>

      <Selecao
        id={`principal-${indice}`}
        rotulo="Principal"
        erro={erros[`principal-${indice}`]}
        valor={parte.principal}
        aoMudar={(v) => aoMudar(indice, "principal", v)}
      >
        <option value="">Escolha a principal</option>
        {pelo.length > 0 && (
          <optgroup label="Pelo cadastro">
            {pelo.map((p) => (
              <option key={p.id} value={p.id}>
                {rotulo(p, null)}
              </option>
            ))}
          </optgroup>
        )}
        {fora.length > 0 && (
          <optgroup label="Fora do cadastro">
            {fora.map((p) => (
              <option key={p.id} value={p.id}>
                {rotulo(p, foraDoCadastro(p))}
              </option>
            ))}
          </optgroup>
        )}
        {principalExtra && (
          <optgroup label="Desativada">
            <option value={principalExtra.id}>{rotulo(principalExtra, null)}</option>
          </optgroup>
        )}
      </Selecao>

      <Selecao
        id={`ajudante-${indice}`}
        rotulo="Ajudante"
        erro={erros[`ajudante-${indice}`]}
        valor={parte.ajudante}
        aoMudar={(v) => aoMudar(indice, "ajudante", v)}
      >
        <option value="">Escolha a ajudante</option>
        {/* A principal desta mesma parte aparece com o aviso: escolhê-la
            também como ajudante é erro, e dá para evitá-lo antes de salvar. */}
        {ativas.map((p) => (
          <option key={p.id} value={p.id}>
            {rotulo(
              p,
              String(p.id) === parte.principal ? "principal desta parte" : null,
            )}
          </option>
        ))}
        {ajudanteExtra && (
          <option value={ajudanteExtra.id}>
            {rotulo(ajudanteExtra, "desativada")}
          </option>
        )}
      </Selecao>

      {podeRemover && (
        <button
          type="button"
          className={estilo.remover}
          onClick={() => aoRemover(indice)}
        >
          Remover a Parte {numero}
        </button>
      )}
    </section>
  );
}

/**
 * Seleção nativa, e não uma caixa de busca feita à mão: no celular, o
 * `<select>` abre o seletor do próprio sistema, que a pessoa já sabe
 * usar, é acessível de fábrica e não custa dependência.
 */
function Selecao({
  id,
  rotulo,
  erro,
  valor,
  aoMudar,
  children,
}: {
  id: string;
  rotulo: string;
  erro?: string;
  valor: string;
  aoMudar: (valor: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className={campos.grupo}>
      <label className={campos.rotulo} htmlFor={id}>
        {rotulo}
      </label>
      <div className={estilo.selecao}>
        <select
          id={id}
          className={campos.campo}
          value={valor}
          onChange={(evento) => aoMudar(evento.target.value)}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? `${id}-erro` : undefined}
        >
          {children}
        </select>
      </div>
      {erro && (
        <p className={campos.erro} id={`${id}-erro`}>
          {erro}
        </p>
      )}
    </div>
  );
}

function ordemDosCampos(quantas: number): string[] {
  const ordem = ["data"];
  for (let i = 0; i < quantas; i++) {
    ordem.push(`tipo-${i}`, `principal-${i}`, `ajudante-${i}`);
  }
  return ordem;
}

function comoRascunho(parte: Parte): Rascunho {
  return {
    tipo: String(parte.tipo_de_parte_id),
    principal: String(parte.principal_id),
    ajudante: String(parte.ajudante_id),
  };
}

function comoParte(rascunho: Rascunho): Parte {
  return {
    tipo_de_parte_id: Number(rascunho.tipo),
    principal_id: Number(rascunho.principal),
    ajudante_id: Number(rascunho.ajudante),
  };
}

function mensagemDe(erro: unknown): string {
  if (!(erro instanceof FalhaNaApi)) return "Algo deu errado. Tente de novo.";
  switch (erro.motivo) {
    case "sem_permissao":
      return "Não foi possível salvar com esta sessão. Recarregue a página e tente de novo.";
    case "credenciais_invalidas":
      return "A sessão expirou. Entre de novo para salvar.";
    case "invalido":
      return "O servidor recusou a semana. Recarregue a página e confira as partes.";
    case "sobrecarregado":
      return "O sistema está ocupado. Tente de novo em instantes.";
    case "rede":
      return "Sem conexão. Verifique a internet e tente de novo.";
    default:
      return "Algo deu errado. Tente de novo.";
  }
}
