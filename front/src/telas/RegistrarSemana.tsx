import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import {
  buscarFila,
  buscarPares,
  buscarSemana,
  type Etiqueta,
  FalhaNaApi,
  gravarSemana,
  listarPessoas,
  listarTiposDeParte,
  MAXIMO_DE_RECUSAS,
  type ParFeito,
  type Parte,
  type ParteParaSugerir,
  type Pessoa,
  type PosicaoNaFila,
  sugerirSemana,
  type TipoDeParte,
} from "../api/cliente";
import { Aviso } from "../componentes/Aviso";
import { BotaoOcupavel } from "../componentes/BotaoOcupavel";
import { Cabecalho } from "../componentes/Cabecalho";
import { Caixa } from "../componentes/Caixa";
import { IconeDeAlerta } from "../componentes/IconeDeAlerta";
import { IconeDeAtencao, IconeDeLapis } from "../componentes/IconesDaEtiqueta";
import { dataCurta, dataDaFila } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { chaveDoPar, conjuntoDePares, ordenarPelaFila } from "../fila";
import { useTelaLarga } from "../largura";
import {
  anuncioDaOutra,
  ETIQUETAS,
  etiquetasConhecidas,
  recusasNoTeto,
  resumoDoPreencher,
} from "../sugestao";
import { type EstadoDaFila, FilaDoRodizio } from "./FilaDoRodizio";
import estilo from "./RegistrarSemana.module.css";
import telas from "./telas.module.css";

/**
 * Registrar semana: a data da reunião e as partes dela. O dono escolhe as
 * duplas, com a fila do rodízio à vista e o aviso de par repetido -- ou
 * pede que o Mii as sugira, com Preencher e Outra sugestão. Sugerir não
 * grava nada: é o mesmo rascunho, e só "Salvar semana" grava.
 *
 * A sugestão é ajuda, e o formulário não depende dela: se ela falha, tudo
 * o mais continua funcionando à mão.
 *
 * **Escolher uma data que já tem registro reabre a semana.** As partes
 * gravadas voltam para a tela, e salvar substitui a semana inteira. É o
 * caminho para corrigir um nome trocado ou uma parte a mais, e é também o
 * que impede a mesma data de ser registrada duas vezes.
 */

/**
 * O que a sugestão propôs para uma parte. Fica guardado para comparar com
 * o que está na tela: as etiquetas valem para essa combinação exata de
 * tipo, principal e ajudante, e trocá-la à mão vira "Trocado por você".
 */
type Sugerida = {
  tipo: string;
  principal: string;
  ajudante: string;
  etiquetas: Etiqueta[];
};

/** As linhas neutras do cartão: fatos sobre a sugestão, não regras. */
type LinhaNeutra =
  | "sem_sugestao"
  | "sem_outra"
  | "outra_data"
  | "semana_mudou"
  | "consultando"
  | "consulta_falhou"
  | "marca_principal_saiu"
  | "marca_ajudante_saiu"
  | "marcas_sairam";

const TEXTO_DA_LINHA: Record<LinhaNeutra, string> = {
  sem_sugestao: "O Mii não encontrou dupla para esta parte. Escolha as irmãs à mão.",
  sem_outra:
    "Não há outra dupla possível para esta parte. Esta continua; você pode trocar os nomes à mão.",
  outra_data: "Sugerida para outra data. Peça Outra sugestão para conferir.",
  semana_mudou: "A semana mudou enquanto o Mii sugeria. Toque de novo para sugerir.",
  consultando:
    "Ainda conferindo se esta data já tem registro. Tente de novo em instantes.",
  consulta_falhou:
    'Não foi possível conferir se esta data já tem registro. Use "Tentar de novo" ao lado da data antes de pedir outra sugestão.',
  marca_principal_saiu: "A marca da principal saiu, porque o nome mudou.",
  marca_ajudante_saiu: "A marca da ajudante saiu, porque o nome mudou.",
  marcas_sairam: "As marcas saíram, porque a dupla mudou.",
};

/** As linhas que falam das marcas moram no grupo delas, e não embaixo da ajudante. */
const LINHAS_DA_MARCA: ReadonlySet<LinhaNeutra> = new Set([
  "marca_principal_saiu",
  "marca_ajudante_saiu",
  "marcas_sairam",
]);

const FALTA_DATA = "Informe a data da reunião. A sugestão depende dela.";
const FALTA_TIPO = "Escolha qual é a parte. A sugestão depende dela.";

type Rascunho = {
  /**
   * A identidade da parte enquanto ela está na tela. O número ("Parte 2")
   * muda quando uma parte acima é removida; a chave, não. É ela que diz
   * onde aplicar uma resposta que chegou depois.
   */
  chave: number;
  tipo: string;
  principal: string;
  ajudante: string;
  /** Se a principal ou a ajudante só cobriram a parte de outra irmã. */
  principalSubstituta: boolean;
  ajudanteSubstituta: boolean;
  /**
   * Se o grupo "Quem fez a parte no lugar de outra irmã?" está aberto. Não
   * se fecha sozinho: fechar debaixo do dedo tiraria da vista o que a
   * pessoa acabou de abrir. Recomeça fechado com o formulário.
   */
  substituicaoAberta: boolean;
  sugerida: Sugerida | null;
  /** As duplas recusadas nesta parte com Outra sugestão. Não aparecem. */
  recusadas: ParFeito[];
  linha: LinhaNeutra | null;
  /** Erro de Outra sugestão nesta parte. */
  erroDaSugestao: string | null;
  /**
   * O destaque passageiro dos campos que a sugestão preencheu. O número
   * muda a cada sugestão, para o destaque recomeçar mesmo no mesmo campo.
   */
  destaque: { principal: number; ajudante: number };
  /** O que o leitor de tela ouve depois de Outra sugestão nesta parte. */
  anuncio: { texto: string; vez: number } | null;
};

/**
 * Os pares que já aconteceram. Ficam separados da fila porque cada um
 * pode falhar sozinho: sem a fila, as opções voltam à ordem alfabética;
 * sem os pares, a tela diz que não conferiu, em vez de calar -- a falta
 * de etiqueta precisa querer dizer "conferi e está tudo bem".
 */
type EstadoDosPares =
  | { nome: "carregando" }
  | { nome: "erro" }
  | { nome: "pronta"; conjunto: Set<string> };

type SituacaoDoPar = "repetido" | "nao_conferido" | null;

/** O que o cartão de uma parte mostra abaixo da ajudante. */
type EtiquetasDaParte = {
  lista: (Etiqueta | "trocado")[];
  daSugestao: boolean;
  naoConferido: boolean;
  /** As escolhidas que estão ausentes na data. */
  ausentes: { id: number; nome: string }[];
  ausenciaNaoConferida: boolean;
};
type Campo = "tipo" | "principal" | "ajudante";
type Erros = Record<string, string>;

/** O que a região ao lado de Preencher diz: um texto, ou um erro. */
type RegiaoDoPreencher = { erro: boolean; texto: string } | null;

let proximaChave = 1;

const vazia = (): Rascunho => ({
  chave: proximaChave++,
  tipo: "",
  principal: "",
  ajudante: "",
  principalSubstituta: false,
  ajudanteSubstituta: false,
  substituicaoAberta: false,
  sugerida: null,
  recusadas: [],
  linha: null,
  erroDaSugestao: null,
  destaque: { principal: 0, ajudante: 0 },
  anuncio: null,
});

/**
 * A espera mínima do botão ocupado: sem ela, uma resposta rápida faria o
 * "Preenchendo…" piscar por um instante, e um pisca não informa nada.
 */
const ESPERA_MINIMA = 300;

const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

export function RegistrarSemana({ podeAlterar }: { podeAlterar: boolean }) {
  const [base, setBase] = useState<
    | { nome: "carregando" }
    | { nome: "erro" }
    | { nome: "pronta"; tipos: TipoDeParte[]; pessoas: Pessoa[] }
  >({ nome: "carregando" });

  useEffect(() => {
    let vale = true;
    // Só irmãs, e só as partes delas, até a Parte 21. Sem este filtro, cada
    // irmão entraria no grupo "Fora do cadastro" de toda parte, e as partes
    // de irmão sozinho apareceriam com dois campos.
    Promise.all([listarTiposDeParte(), listarPessoas()])
      .then(
        ([tipos, pessoas]) =>
          vale &&
          setBase({
            nome: "pronta",
            tipos: tipos.filter((t) => t.para_irmas),
            pessoas: pessoas.filter((p) => p.grupo === "irma"),
          }),
      )
      .catch(() => vale && setBase({ nome: "erro" }));
    return () => {
      vale = false;
    };
  }, []);

  return (
    <>
      <Cabecalho
        titulo="Registrar semana"
        apoio={
          podeAlterar
            ? "Copie do Hourglass as partes desta reunião. Preencher sugere as duplas."
            : undefined
        }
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
  // Função, e não valor: `vazia()` numa expressão rodaria a cada desenho.
  const [partes, setPartes] = useState<Rascunho[]>(() => [vazia()]);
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

  const larga = useTelaLarga();
  const [fila, setFila] = useState<EstadoDaFila>({ nome: "carregando" });
  const [pares, setPares] = useState<EstadoDosPares>({ nome: "carregando" });
  // Mudar um destes números pede de novo: a fila no "Tentar de novo",
  // os pares também quando se troca um nome depois de eles falharem.
  // São dois porque falham sozinhos, e repetir os pares não pode fazer a
  // fila piscar. Depois de salvar, quem pede os dois é a data que volta a
  // vazia.
  const [versaoDaFila, setVersaoDaFila] = useState(0);
  const [versaoDosPares, setVersaoDosPares] = useState(0);

  // Qual pedido de sugestão está no ar: o do Preencher, ou o de Outra
  // sugestão numa parte (pela chave dela). Um por vez: é a proteção contra
  // o duplo toque, e dura menos de um segundo.
  const [sugerindo, setSugerindo] = useState<"preencher" | number | null>(null);
  const [regiao, setRegiao] = useState<RegiaoDoPreencher>(null);
  // Conta cada mudança na semana. Uma resposta de sugestão que chega
  // depois de alguma mudança é descartada: aplicá-la por cima poderia pôr
  // na Parte 2 a irmã que o dono acabou de pôr na Parte 3.
  const edicoes = useRef(0);
  // Conta os recomeços (salvar, apagar). Uma resposta que chega depois de
  // um recomeço é descartada em silêncio: dizer "a semana mudou" logo
  // abaixo de "Semana registrada" confundiria.
  const recomecos = useRef(0);
  // Numera cada sugestão aplicada, para o destaque dos campos recomeçar.
  const sugestoes = useRef(0);
  const idPreencher = useId();

  const porId = new Map(pessoas.map((p) => [p.id, p]));
  const naFila =
    fila.nome === "pronta"
      ? new Map(fila.fila.map((posicao) => [posicao.pessoa_id, posicao]))
      : null;
  const ativas = ordenarPelaFila(
    pessoas.filter((p) => p.ativa),
    naFila,
  );
  const registradas = consulta.estado === "pronta" ? consulta.registradas : 0;

  // A data da semana em edição vai como `sem`: o que já está gravado nela
  // fica fora da fila e dos pares, porque salvar vai substituí-lo. Sem
  // isso, reabrir uma semana para corrigir acusaria cada dupla dela de
  // repetida.
  const sem = /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `versaoDaFila` não é lida aqui de propósito -- mudar o valor dela é o que pede de novo.
  useEffect(() => {
    let vale = true;
    // A fila que já está na tela fica, marcada como atualizando; a que
    // tinha falhado volta ao esqueleto.
    setFila((antes) =>
      antes.nome === "pronta"
        ? { ...antes, atualizando: true }
        : { nome: "carregando" },
    );
    // `em` é a própria data da reunião: é nela que se pergunta quem está
    // ausente. Sem data, ninguém é marcado -- a tela não tem a pergunta.
    buscarFila(sem, sem)
      .then(
        (lista) => vale && setFila({ nome: "pronta", fila: lista, atualizando: false }),
      )
      .catch(
        () =>
          vale &&
          // Se a recarga falha, a lista antiga sai: uma fila de antes do
          // salvamento poria no topo justamente quem acabou de fazer
          // parte. Fila errada é pior que fila nenhuma.
          setFila((antes) => ({
            nome: "erro",
            ao: antes.nome === "pronta" ? "atualizar" : "carregar",
          })),
      );
    return () => {
      vale = false;
    };
  }, [sem, versaoDaFila]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `versaoDosPares` não é lida aqui de propósito -- mudar o valor dela é o que pede de novo.
  useEffect(() => {
    let vale = true;
    // Os pares somem até a resposta chegar: um par de outra data
    // acenderia a etiqueta errada.
    setPares({ nome: "carregando" });
    buscarPares(sem)
      .then(
        (lista) =>
          vale && setPares({ nome: "pronta", conjunto: conjuntoDePares(lista) }),
      )
      .catch(() => vale && setPares({ nome: "erro" }));
    return () => {
      vale = false;
    };
  }, [sem, versaoDosPares]);

  function situacaoDoPar(parte: Rascunho): SituacaoDoPar {
    // Principal e ajudante iguais não é par: é o erro que aparece ao
    // salvar.
    if (!parte.principal || !parte.ajudante || parte.principal === parte.ajudante) {
      return null;
    }
    if (pares.nome === "erro") return "nao_conferido";
    if (
      pares.nome === "pronta" &&
      pares.conjunto.has(chaveDoPar(parte.principal, parte.ajudante))
    ) {
      return "repetido";
    }
    return null;
  }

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

  // A sugestão foi calculada para a data anterior; na nova, as contas
  // seriam outras. As etiquetas dela saem, e a parte diz por quê -- a
  // falta de etiqueta precisa querer dizer "conferi", e uma sugestão de
  // outra data não conferiu nada nesta. As recusas também são esquecidas:
  // eram para a outra data.
  const dataDaSugestao = useRef(data);
  useEffect(() => {
    if (dataDaSugestao.current === data) return;
    dataDaSugestao.current = data;
    edicoes.current++;
    setRegiao(null);
    setPartes((antes) =>
      antes.map((p) =>
        p.sugerida
          ? { ...p, sugerida: null, recusadas: [], linha: "outra_data" }
          : p.recusadas.length > 0
            ? { ...p, recusadas: [] }
            : p,
      ),
    );
  }, [data]);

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

  /** Muda uma parte pela chave, se ela ainda estiver na tela. */
  function mudarParte(chave: number, mudanca: (p: Rascunho) => Rascunho) {
    setPartes((antes) => antes.map((p) => (p.chave === chave ? mudanca(p) : p)));
  }

  /** Toda mudança feita pelo dono na semana passa por aqui. */
  function mudouASemana() {
    edicoes.current++;
    setRegiao(null);
    setAviso(null);
  }

  function mudar(indice: number, campo: Campo, valor: string) {
    // Fora do atualizador, que precisa ser puro: o React pode chamá-lo duas
    // vezes. Gasta um número à toa quando nenhuma marca sai; só importa
    // que ele seja único.
    const vez = ++sugestoes.current;
    setPartes((antes) =>
      antes.map((p, i) => {
        if (i !== indice) return p;
        const nova: Rascunho = {
          ...p,
          [campo]: valor,
          // As linhas neutras e o erro falam de um momento que passou.
          linha: null,
          erroDaSugestao: null,
          // Recusas eram para aquela parte; com outro tipo, é outra.
          recusadas: campo === "tipo" ? [] : p.recusadas,
        };
        // A marca de substituta é sobre uma pessoa, e não sobre o papel:
        // trocar o nome a tira. O caso mais comum é corrigir um nome
        // copiado errado, e a marca não pode passar, calada, para outra.
        const saiu =
          campo === "principal" && p.principalSubstituta
            ? "marca_principal_saiu"
            : campo === "ajudante" && p.ajudanteSubstituta
              ? "marca_ajudante_saiu"
              : null;
        if (saiu) {
          nova.linha = saiu;
          if (saiu === "marca_principal_saiu") nova.principalSubstituta = false;
          else nova.ajudanteSubstituta = false;
          // A região viva tira a pessoa do cartão: o anúncio diz de qual
          // parte fala, como o de Outra sugestão.
          nova.anuncio = { texto: `Parte ${indice + 1}: ${TEXTO_DA_LINHA[saiu]}`, vez };
        }
        return nova;
      }),
    );
    mudouASemana();
    // Se a conferência dos pares falhou, trocar um nome tenta de novo: é
    // o gesto que a pessoa faria de qualquer jeito, e sem ele a linha
    // "não foi possível conferir" ficaria até a data mudar.
    if ((campo === "principal" || campo === "ajudante") && pares.nome === "erro") {
      setVersaoDosPares((v) => v + 1);
    }
  }

  /**
   * Marca ou desmarca quem só cobriu a parte de outra irmã. Não passa pelo
   * `mudouASemana`: não é troca de nome nem de tipo, e não deve descartar
   * uma sugestão em andamento nem apagar o resumo do Preencher.
   */
  function abrirSubstituicao(indice: number) {
    setPartes((antes) =>
      antes.map((p, i) => (i === indice ? { ...p, substituicaoAberta: true } : p)),
    );
  }

  function marcarSubstituta(
    indice: number,
    papel: "principal" | "ajudante",
    marcada: boolean,
  ) {
    setPartes((antes) =>
      antes.map((p, i) =>
        i === indice
          ? {
              ...p,
              linha: null,
              ...(papel === "principal"
                ? { principalSubstituta: marcada }
                : { ajudanteSubstituta: marcada }),
            }
          : p,
      ),
    );
    setAviso(null);
  }

  function acrescentar() {
    mudouASemana();
    setPartes((antes) => [...antes, vazia()]);
    setNova(partes.length);
    // A parte recém-acrescentada recebe o foco no primeiro campo.
    focar(`tipo-${partes.length}`);
  }

  function remover(indice: number) {
    mudouASemana();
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

  /**
   * O que falta para sugerir, na forma dos erros de Salvar. Falta algo e
   * nada é sugerido: é a regra de Salvar, e a pessoa aprende uma só.
   */
  function faltaParaSugerir(indices: number[]): Erros {
    const novos: Erros = {};
    if (!data) novos.data = FALTA_DATA;
    for (const i of indices) {
      if (!partes[i]?.tipo) novos[`tipo-${i}`] = FALTA_TIPO;
    }
    return novos;
  }

  function completa(p: Rascunho): boolean {
    return Boolean(p.principal && p.ajudante);
  }

  // "Um pedido por vez" mora no botão, que fica inerte enquanto um pedido
  // está no ar. Checar de novo aqui seria um segundo guarda que nenhum
  // teste distinguiria do primeiro.
  async function preencher() {
    setRegiao(null);

    const aPreencher = partes.flatMap((p, i) => (completa(p) ? [] : [i]));
    const novos = faltaParaSugerir(aPreencher);
    setErros(novos);
    const primeiro = ordemDosCampos(partes.length).find((chave) => novos[chave]);
    if (primeiro) {
      focar(primeiro);
      return;
    }
    // A data pode reabrir uma semana gravada, e as partes dela
    // atropelariam as sugestões um instante depois. Como em Salvar, só
    // depois de conferir.
    if (consulta.estado === "consultando") {
      setRegiao({ erro: false, texto: TEXTO_DA_LINHA.consultando });
      return;
    }
    if (consulta.estado === "falhou") {
      setRegiao({
        erro: false,
        texto:
          'Não foi possível conferir se esta data já tem registro. Use "Tentar de novo" ao lado da data antes de preencher.',
      });
      return;
    }
    if (aPreencher.length === 0) {
      setRegiao({
        erro: false,
        texto:
          "Nada a preencher: todas as partes já têm principal e ajudante. Para trocar uma dupla, use Outra sugestão nela.",
      });
      return;
    }

    const vez = edicoes.current;
    const recomeco = recomecos.current;
    const pedidas = partes;
    const recusas = recusasNoTeto(
      pedidas.map((p) => (completa(p) ? [] : p.recusadas)),
      MAXIMO_DE_RECUSAS,
    );
    const pedido: ParteParaSugerir[] = pedidas.map((p, i) => ({
      tipo_de_parte_id: p.tipo ? Number(p.tipo) : null,
      principal_id: p.principal ? Number(p.principal) : null,
      ajudante_id: p.ajudante ? Number(p.ajudante) : null,
      evitar: recusas[i] ?? [],
    }));

    setSugerindo("preencher");
    try {
      const [resposta] = await Promise.all([
        sugerirSemana(data, pedido),
        esperar(ESPERA_MINIMA),
      ]);
      if (recomeco !== recomecos.current) return;
      if (vez !== edicoes.current) {
        setRegiao({ erro: false, texto: TEXTO_DA_LINHA.semana_mudou });
        return;
      }
      const numero = ++sugestoes.current;
      const resultados: { numero: number; etiquetas: string[] | null }[] = [];
      let primeiraSugerida = -1;
      const novas = pedidas.map((p, i): Rascunho => {
        if (completa(p)) return p;
        const dupla = resposta[i];
        if (!dupla) {
          resultados.push({ numero: i + 1, etiquetas: null });
          return { ...p, linha: "sem_sugestao" };
        }
        resultados.push({ numero: i + 1, etiquetas: dupla.etiquetas });
        if (primeiraSugerida < 0) primeiraSugerida = i;
        const principal = String(dupla.principal_id);
        const ajudante = String(dupla.ajudante_id);
        return {
          ...p,
          principal,
          ajudante,
          sugerida: { tipo: p.tipo, principal, ajudante, etiquetas: dupla.etiquetas },
          linha: null,
          erroDaSugestao: null,
          // Só o campo que a sugestão preencheu se acende: é o que prova,
          // a olho, que o que o dono escolheu ficou.
          destaque: {
            principal: p.principal ? p.destaque.principal : numero,
            ajudante: p.ajudante ? p.destaque.ajudante : numero,
          },
        };
      });
      // Aplicada sobre o estado de agora, e não sobre a foto do pedido: a
      // marca de substituta e a abertura do grupo não contam como edição
      // (não descartam a sugestão no ar), então podem ter mudado durante a
      // espera -- e gravar a foto por cima as desfaria em silêncio.
      const porChave = new Map(novas.map((p) => [p.chave, p]));
      setPartes((atuais) =>
        atuais.map((p) => {
          const nova = porChave.get(p.chave);
          return nova
            ? {
                ...nova,
                principalSubstituta: p.principalSubstituta,
                ajudanteSubstituta: p.ajudanteSubstituta,
                substituicaoAberta: p.substituicaoAberta,
              }
            : p;
        }),
      );
      setRegiao({ erro: false, texto: resumoDoPreencher(resultados) });
      // Preencher fica embaixo, e o resultado está em cima: a revisão
      // começa pela primeira parte sugerida.
      if (primeiraSugerida >= 0) focar(`titulo-parte-${primeiraSugerida}`);
    } catch (erro) {
      setRegiao({ erro: true, texto: mensagemDaSugestao(erro) });
    } finally {
      setSugerindo(null);
    }
  }

  async function outraSugestao(indice: number) {
    const parte = partes[indice];
    if (!parte) return;

    const novos = faltaParaSugerir([indice]);
    if (Object.keys(novos).length > 0) {
      setErros(novos);
      focar(novos.data ? "data" : `tipo-${indice}`);
      return;
    }
    const { chave } = parte;
    if (consulta.estado === "consultando" || consulta.estado === "falhou") {
      const linha =
        consulta.estado === "consultando" ? "consultando" : "consulta_falhou";
      mudarParte(chave, (p) => ({ ...p, linha }));
      return;
    }

    // A dupla na tela conta como recusada, venha da sugestão ou da mão do
    // dono: tocar de novo nunca devolve a dupla que ele acabou de ver.
    const atual = {
      principal_id: Number(parte.principal),
      ajudante_id: Number(parte.ajudante),
    };
    // Tocar de novo depois de "não há outra dupla" não empilha a mesma
    // recusa: repetida, ela empurraria para fora do teto as mais antigas.
    const jaRecusada = parte.recusadas.some(
      (r) =>
        r.principal_id === atual.principal_id && r.ajudante_id === atual.ajudante_id,
    );
    const recusadas = (
      jaRecusada ? parte.recusadas : [...parte.recusadas, atual]
    ).slice(-MAXIMO_DE_RECUSAS);
    // As irmãs das outras partes continuam ocupadas, mesmo as de uma
    // parte pela metade.
    const ocupadas = partes
      .flatMap((p, i) => (i === indice ? [] : [p.principal, p.ajudante]))
      .filter(Boolean)
      .map(Number);

    const vez = edicoes.current;
    const recomeco = recomecos.current;
    mudarParte(chave, (p) => ({ ...p, linha: null, erroDaSugestao: null }));
    setSugerindo(chave);
    try {
      const [resposta] = await Promise.all([
        sugerirSemana(
          data,
          [
            {
              tipo_de_parte_id: Number(parte.tipo),
              principal_id: null,
              ajudante_id: null,
              evitar: recusadas,
            },
          ],
          ocupadas,
        ),
        esperar(ESPERA_MINIMA),
      ]);
      const numero = ++sugestoes.current;
      if (recomeco !== recomecos.current) return;
      if (vez !== edicoes.current) {
        mudarParte(chave, (p) => ({
          ...p,
          linha: "semana_mudou",
          anuncio: { texto: TEXTO_DA_LINHA.semana_mudou, vez: numero },
        }));
        return;
      }
      const dupla = resposta[0];
      if (!dupla) {
        // A parte fica como está: tirar a dupla da tela para mostrar que
        // não há outra seria destruir a única resposta que existe.
        mudarParte(chave, (p) => ({
          ...p,
          recusadas,
          linha: "sem_outra",
          anuncio: { texto: TEXTO_DA_LINHA.sem_outra, vez: numero },
        }));
        return;
      }
      const principal = String(dupla.principal_id);
      const ajudante = String(dupla.ajudante_id);
      const nome = (id: string) => porId.get(Number(id))?.nome ?? "";
      mudarParte(chave, (p) => {
        // A marca é sobre a pessoa: sai do papel cujo nome mudou.
        const principalSubstituta = p.principalSubstituta && p.principal === principal;
        const ajudanteSubstituta = p.ajudanteSubstituta && p.ajudante === ajudante;
        const saiuPrincipal = p.principalSubstituta && !principalSubstituta;
        const saiuAjudante = p.ajudanteSubstituta && !ajudanteSubstituta;
        const linha: LinhaNeutra | null =
          saiuPrincipal && saiuAjudante
            ? "marcas_sairam"
            : saiuPrincipal
              ? "marca_principal_saiu"
              : saiuAjudante
                ? "marca_ajudante_saiu"
                : null;
        const texto = anuncioDaOutra(
          indice + 1,
          nome(principal),
          nome(ajudante),
          dupla.etiquetas,
        );
        return {
          ...p,
          principal,
          ajudante,
          principalSubstituta,
          ajudanteSubstituta,
          recusadas,
          sugerida: { tipo: p.tipo, principal, ajudante, etiquetas: dupla.etiquetas },
          linha,
          destaque: { principal: numero, ajudante: numero },
          anuncio: {
            texto: linha ? `${texto} ${TEXTO_DA_LINHA[linha]}` : texto,
            vez: numero,
          },
        };
      });
    } catch (erro) {
      const texto = mensagemDaSugestao(erro);
      const numero = ++sugestoes.current;
      mudarParte(chave, (p) => ({
        ...p,
        erroDaSugestao: texto,
        anuncio: { texto, vez: numero },
      }));
    } finally {
      setSugerindo(null);
    }
  }

  /**
   * As etiquetas de uma parte, e se o par ficou sem conferência.
   *
   * Numa parte sugerida e intacta, valem as etiquetas da sugestão -- ela
   * foi calculada sobre o mesmo histórico, então ela **é** a conferência,
   * e o par repetido vem dela. Trocada à mão, ou escolhida à mão desde o
   * início, vale a conferência de pares. Nunca as duas: duas etiquetas de
   * par repetido fariam a pessoa perguntar se ele aconteceu duas vezes.
   */
  function etiquetasDaParte(parte: Rascunho): EtiquetasDaParte {
    const ausencia = ausenciaDaParte(parte);
    if (!completa(parte) || parte.principal === parte.ajudante) {
      return { lista: [], daSugestao: false, naoConferido: false, ...ausencia };
    }
    const s = parte.sugerida;
    if (
      s &&
      s.tipo === parte.tipo &&
      s.principal === parte.principal &&
      s.ajudante === parte.ajudante
    ) {
      return {
        lista: etiquetasConhecidas(s.etiquetas),
        daSugestao: true,
        naoConferido: false,
        ...ausencia,
        // A sugestão foi calculada no backend, que conferiu as ausências:
        // numa parte sugerida e intacta, "não foi possível conferir" não
        // cabe, pelo mesmo motivo que não cabe para os pares.
        ausenciaNaoConferida: false,
      };
    }
    const situacao = situacaoDoPar(parte);
    const lista: (Etiqueta | "trocado")[] = [];
    if (situacao === "repetido") lista.push("par_repetido");
    if (s) lista.push("trocado");
    return {
      lista,
      daSugestao: false,
      naoConferido: situacao === "nao_conferido",
      ...ausencia,
    };
  }

  /**
   * Quem desta parte está ausente na data, pelo nome, e se não deu para
   * conferir. Vale para qualquer nome escolhido, mesmo com o outro campo
   * vazio, e para qualquer dupla: a ausência é conferida pela tela, e a
   * sugestão nunca a produz.
   *
   * Enquanto a fila da data nova não chega, nenhuma ausência: a que está
   * na tela é da data anterior, e seria um fato falso sobre esta.
   */
  function ausenciaDaParte(parte: Rascunho): {
    ausentes: { id: number; nome: string }[];
    ausenciaNaoConferida: boolean;
  } {
    // Cada irmã uma vez: a mesma nos dois campos é erro que só aparece ao
    // salvar, e até lá ela não pode virar duas etiquetas iguais.
    const escolhidas = [
      ...new Set([parte.principal, parte.ajudante].filter(Boolean).map(Number)),
    ];
    if (!sem || escolhidas.length === 0) {
      return { ausentes: [], ausenciaNaoConferida: false };
    }
    if (fila.nome === "erro") return { ausentes: [], ausenciaNaoConferida: true };
    if (fila.nome !== "pronta" || fila.atualizando || !naFila) {
      return { ausentes: [], ausenciaNaoConferida: false };
    }
    const ausentes = escolhidas
      .filter((id) => naFila.get(id)?.ausente_ate)
      .map((id) => ({ id, nome: porId.get(id)?.nome ?? "Esta irmã" }));
    return { ausentes, ausenciaNaoConferida: false };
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
      // O aviso já existe para contar os efeitos invisíveis do salvamento;
      // a substituta é mais um: ela não sai do lugar na fila.
      const substitutas = partes.reduce(
        (n, p) => n + Number(p.principalSubstituta) + Number(p.ajudanteSubstituta),
        0,
      );
      setAviso(
        `Semana de ${dataCurta(data)} ${registradas > 0 ? "corrigida" : "registrada"}, ` +
          `com ${gravadas.length} ${gravadas.length === 1 ? "parte" : "partes"}. ` +
          "As páginas das irmãs já foram atualizadas." +
          (substitutas === 1
            ? " A substituta continua no mesmo lugar da fila."
            : substitutas > 1
              ? " As substitutas continuam no mesmo lugar da fila."
              : ""),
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
    // Não pelo `mudouASemana`, que apagaria o aviso de sucesso que acabou
    // de ser escrito: aqui só a resposta pendente e a região envelhecem.
    edicoes.current++;
    recomecos.current++;
    setRegiao(null);
    // A semana salva (ou apagada) muda a fila e os pares, e é limpar a
    // data que os pede de novo: o `sem` muda de "a data salva" para
    // nenhuma. Pedir também por aqui seria um segundo gatilho que nenhum
    // teste conseguiria distinguir do primeiro.
    origem.current = null;
    setData("");
    setPartes([vazia()]);
    setErros({});
    setNova(null);
  }

  const painelDaFila = (
    <FilaDoRodizio
      estado={fila}
      porId={porId}
      larga={larga}
      comData={sem !== null}
      anoAtual={new Date().getFullYear()}
      aoTentarDeNovo={() => {
        setVersaoDaFila((v) => v + 1);
        if (pares.nome === "erro") setVersaoDosPares((v) => v + 1);
      }}
    />
  );

  const coluna = (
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

        {/* No celular, a fila fica aqui: depois da data e antes das
            partes, porque é lida antes de escolher. */}
        {!larga && painelDaFila}

        <div className={estilo.partes}>
          {partes.map((parte, i) => (
            <CartaoDaParte
              key={parte.chave}
              indice={i}
              parte={parte}
              tipos={tipos}
              ativas={ativas}
              porId={porId}
              naFila={naFila}
              comData={sem !== null}
              etiquetas={etiquetasDaParte(parte)}
              ocupada={sugerindo === parte.chave}
              inerte={sugerindo !== null}
              aoPedirOutra={(indice) => void outraSugestao(indice)}
              aoMarcarSubstituta={marcarSubstituta}
              aoAbrirSubstituicao={abrirSubstituicao}
              erros={erros}
              entrando={i === nova}
              podeRemover={partes.length > 1}
              ondeEsta={ondeEsta}
              aoMudar={mudar}
              aoRemover={remover}
            />
          ))}
        </div>

        <div className={estilo.blocoDoPreencher}>
          <div className={estilo.acoesDasPartes}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={acrescentar}
              data-acrescentar
            >
              <span aria-hidden="true">+</span> Acrescentar parte
            </button>
            <BotaoOcupavel
              rotulo="Preencher"
              rotuloOcupado="Preenchendo…"
              ocupado={sugerindo === "preencher"}
              inerte={sugerindo !== null}
              aoTocar={() => void preencher()}
              descricao={`${idPreencher}-apoio ${idPreencher}-regiao`}
            />
          </div>
          {/* Sem esta frase, a primeira reação ao botão seria o medo de
              apagar o que já foi escolhido. */}
          <p className={campos.apoio} id={`${idPreencher}-apoio`}>
            Sugere duplas para o que estiver em branco. O que você já escolheu fica.
          </p>
          {/* O único anúncio de um Preencher: o resumo. Quatro cartões
              anunciando juntos seriam uma avalanche. */}
          <div role="status" id={`${idPreencher}-regiao`}>
            {regiao &&
              (regiao.erro ? (
                <p className={estilo.erroDaSugestao}>
                  <IconeDeAlerta className={estilo.iconeDoErro} />
                  {regiao.texto}
                </p>
              ) : (
                <p className={campos.apoio}>{regiao.texto}</p>
              ))}
          </div>
        </div>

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

  // Na tela larga, duas colunas: o formulário e, ao lado, a fila. O
  // `data-tela-larga` é o que faz a `Estrutura` alargar a coluna de
  // conteúdo só para esta tela.
  //
  // A árvore é a mesma nas duas larguras -- o invólucro e a coluna
  // existem sempre, e só a classe e o painel mudam. Com uma árvore
  // diferente para cada largura, girar o celular através dos 64rem
  // remontaria o formulário inteiro, e o foco e o `<details>` aberto se
  // perderiam.
  return (
    <div
      className={larga ? estilo.colunas : estilo.uma}
      data-tela-larga={larga || undefined}
    >
      <div className={estilo.coluna}>{coluna}</div>
      {larga && painelDaFila}
    </div>
  );
}

function CartaoDaParte({
  indice,
  parte,
  tipos,
  ativas,
  porId,
  naFila,
  comData,
  etiquetas,
  ocupada,
  inerte,
  aoPedirOutra,
  aoMarcarSubstituta,
  aoAbrirSubstituicao,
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
  naFila: Map<number, PosicaoNaFila> | null;
  /** Se há data da reunião: sem ela, nenhuma opção diz "ausente". */
  comData: boolean;
  etiquetas: EtiquetasDaParte;
  /** Outra sugestão desta parte está no ar. */
  ocupada: boolean;
  /** Algum pedido de sugestão está no ar: os botões ficam inertes. */
  inerte: boolean;
  aoPedirOutra: (indice: number) => void;
  aoMarcarSubstituta: (
    indice: number,
    papel: "principal" | "ajudante",
    marcada: boolean,
  ) => void;
  aoAbrirSubstituicao: (indice: number) => void;
  erros: Erros;
  entrando: boolean;
  podeRemover: boolean;
  ondeEsta: (pessoaId: string, exceto: number) => number | null;
  aoMudar: (indice: number, campo: Campo, valor: string) => void;
  aoRemover: (indice: number) => void;
}) {
  const numero = indice + 1;
  const anoAtual = new Date().getFullYear();
  const tipoEscolhido = parte.tipo ? Number(parte.tipo) : null;
  const ids = {
    etiquetas: `etiquetas-${indice}`,
    naoConferido: `nao-conferido-${indice}`,
    ausenciaNaoConferida: `ausencia-nao-conferida-${indice}`,
    linha: `linha-${indice}`,
    erro: `erro-da-sugestao-${indice}`,
    apoioDaMarca: `apoio-da-marca-${indice}`,
  };
  const linhaDaMarca = parte.linha !== null && LINHAS_DA_MARCA.has(parte.linha);
  // O que descreve as duas seleções: as etiquetas e as linhas neutras,
  // para serem ouvidas de novo ao voltar a qualquer um dos campos.
  const descricao =
    [
      (etiquetas.lista.length > 0 || etiquetas.ausentes.length > 0) && ids.etiquetas,
      etiquetas.naoConferido && ids.naoConferido,
      etiquetas.ausenciaNaoConferida && ids.ausenciaNaoConferida,
      parte.linha && ids.linha,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  const trocado = etiquetas.lista.includes("trocado");
  const repetidoConferido =
    !etiquetas.daSugestao && etiquetas.lista.includes("par_repetido");
  const fala = useFala(
    parte.anuncio,
    `${parte.tipo}|${parte.principal}|${parte.ajudante}`,
    trocado,
    repetidoConferido,
    etiquetas.ausentes.map((a) => a.nome),
  );

  /**
   * O nome da opção, seguido do que for preciso saber antes de escolher,
   * em ordem de importância: o que impede nesta reunião, o que está fora
   * do cadastro, a posição na fila e o papel da última vez.
   *
   * A ordem importa porque o `<select>` do celular corta o fim da linha.
   * O que vai para o fim é o que tem reserva: a posição já está dita pela
   * ordem das opções, e a última vez está inteira na fila. O nome vem
   * primeiro porque é ele que o campo fechado precisa mostrar, e porque
   * digitar as primeiras letras com a seleção focada pula para ele.
   */
  function rotulo(
    pessoa: Pessoa,
    cadastro: string | null,
    impedimento: string | null = null,
  ): string {
    const fatos = [pessoa.nome];
    const outra = ondeEsta(String(pessoa.id), indice);
    if (outra !== null) fatos.push(`já na Parte ${outra}`);
    if (impedimento) fatos.push(impedimento);
    // Em terceiro, antes do cadastro: não é impedimento (avisa e aceita,
    // e não vira erro ao salvar), e não tem reserva em outro lugar da
    // seleção, como o cadastro tem no título do grupo.
    // Sem data, nenhuma: ao apagar a data, a fila da data anterior fica na
    // tela até a nova chegar, e as marcas dela seriam de outra reunião.
    const ausenteAte = comData ? naFila?.get(pessoa.id)?.ausente_ate : null;
    if (ausenteAte) fatos.push(`ausente até ${dataDaFila(ausenteAte, anoAtual)}`);
    if (cadastro) fatos.push(cadastro);
    const posicao = naFila?.get(pessoa.id);
    if (posicao) {
      fatos.push(`${posicao.posicao}º na fila`);
      fatos.push(posicao.ultima ? `foi ${posicao.ultima.papel}` : "nunca fez");
    }
    return fatos.join(" · ");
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
  const completa = Boolean(parte.principal && parte.ajudante);

  // Ao tocar "Marcar substituição", o botão deixa de existir: o foco vai
  // para a primeira caixa, e não cai no topo do documento.
  const grupoDaMarca = useRef<HTMLFieldSetElement>(null);
  const focarNaMarca = useRef(false);
  useEffect(() => {
    if (focarNaMarca.current && parte.substituicaoAberta) {
      focarNaMarca.current = false;
      grupoDaMarca.current?.querySelector("input")?.focus();
    }
  }, [parte.substituicaoAberta]);
  const nomeDe = (id: string) => porId.get(Number(id))?.nome ?? "";

  return (
    <section
      className={`${estilo.parte} ${entrando ? estilo.entra : ""}`}
      aria-labelledby={`titulo-parte-${indice}`}
    >
      {/* `tabIndex={-1}`: depois de Preencher, o foco vem para cá -- a
          revisão começa pela primeira parte sugerida. */}
      <h2 id={`titulo-parte-${indice}`} className={telas.tituloDoCartao} tabIndex={-1}>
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
        descricao={descricao}
        destaque={parte.destaque.principal}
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

      <div>
        <Selecao
          id={`ajudante-${indice}`}
          rotulo="Ajudante"
          erro={erros[`ajudante-${indice}`]}
          descricao={descricao}
          destaque={parte.destaque.ajudante}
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
                null,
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

        {/* O par é dos dois campos juntos, e não erro de nenhum deles: as
            etiquetas moram logo abaixo da ajudante, onde o olho está
            quando o par se completa, e nenhum campo ganha `aria-invalid`.
            São conteúdo comum, e não região viva: num Preencher, quatro
            cartões anunciando juntos atropelariam a leitura. Quem anuncia
            é a região do fim do cartão. */}
        {(etiquetas.lista.length > 0 || etiquetas.ausentes.length > 0) && (
          // biome-ignore lint/a11y/noRedundantRoles: o Safari tira a semântica de lista de quem tem list-style: none
          <ul role="list" id={ids.etiquetas} className={estilo.etiquetas}>
            {/* Primeiro, antes até do par repetido: é a que tem consequência
                na própria quarta-feira. Uma por irmã, com o nome, porque o
                cartão tem duas pessoas. */}
            {/* A chave é o id, e não o nome: o cadastro aceita nomes
                repetidos. */}
            {etiquetas.ausentes.map(({ id, nome }) => (
              <li key={`ausente-${id}`}>
                <span className={`${estilo.etiqueta} ${estilo.forte}`}>
                  <IconeDeAlerta />
                  {nome} está ausente nesta data
                </span>
              </li>
            ))}
            {etiquetas.lista.map((codigo) => (
              <li key={codigo}>
                <EtiquetaDaRegra codigo={codigo} />
              </li>
            ))}
          </ul>
        )}
        {etiquetas.naoConferido && (
          <p id={ids.naoConferido} className={`${campos.apoio} ${estilo.linhaNeutra}`}>
            Não foi possível conferir se este par já aconteceu.
          </p>
        )}
        {etiquetas.ausenciaNaoConferida && (
          <p
            id={ids.ausenciaNaoConferida}
            className={`${campos.apoio} ${estilo.linhaNeutra}`}
          >
            Não foi possível conferir se as irmãs escolhidas estão ausentes nesta data.
          </p>
        )}
        {parte.linha && !linhaDaMarca && (
          <p id={ids.linha} className={`${campos.apoio} ${estilo.linhaNeutra}`}>
            {TEXTO_DA_LINHA[parte.linha]}
          </p>
        )}
      </div>

      {/* A substituição é exceção rara: fechada, custa uma linha de texto
          por cartão. Só com a dupla completa, como Outra sugestão, porque
          a caixa é rotulada com o nome de quem cobriu. Aberto, o grupo fica
          mesmo com a dupla pela metade, com a caixa que restou. */}
      {parte.substituicaoAberta ? (
        <fieldset
          ref={grupoDaMarca}
          className={`${campos.conjunto} ${campos.aparece}`}
          aria-describedby={ids.apoioDaMarca}
        >
          <legend className={`${campos.rotulo} ${estilo.legendaDaMarca}`}>
            Quem fez a parte no lugar de outra irmã?
          </legend>
          {parte.principal && (
            <Caixa
              marcada={parte.principalSubstituta}
              aoMudar={(marcada) => aoMarcarSubstituta(indice, "principal", marcada)}
            >
              {nomeDe(parte.principal)}, como principal
            </Caixa>
          )}
          {parte.ajudante && (
            <Caixa
              marcada={parte.ajudanteSubstituta}
              aoMudar={(marcada) => aoMarcarSubstituta(indice, "ajudante", marcada)}
            >
              {nomeDe(parte.ajudante)}, como ajudante
            </Caixa>
          )}
          <p id={ids.apoioDaMarca} className={campos.apoio}>
            Quem for marcada continua no mesmo lugar da fila. O par e a contagem de
            partes contam normalmente.
          </p>
          {parte.linha && linhaDaMarca && (
            <p id={ids.linha} className={`${campos.apoio} ${estilo.linhaNeutra}`}>
              {TEXTO_DA_LINHA[parte.linha]}
            </p>
          )}
        </fieldset>
      ) : (
        completa && (
          <button
            type="button"
            className={estilo.remover}
            onClick={() => {
              focarNaMarca.current = true;
              aoAbrirSubstituicao(indice);
            }}
          >
            Marcar substituição{" "}
            <span className={estilo.soLeitor}>na Parte {numero}</span>
          </button>
        )
      )}

      {parte.erroDaSugestao && (
        <p id={ids.erro} className={estilo.erroDaSugestao}>
          <IconeDeAlerta className={estilo.iconeDoErro} />
          {parte.erroDaSugestao}
        </p>
      )}

      {/* Só para o leitor de tela: o que aconteceu com esta parte depois de
          um gesto feito nela. Existe sempre, e o texto entra; a chave nova
          faz o mesmo texto ser lido de novo quando se repete. */}
      <p role="status" className={estilo.soLeitor}>
        {fala && <span key={fala.vez}>{fala.texto}</span>}
      </p>

      {(completa || podeRemover) && (
        <div className={estilo.pe}>
          {/* Só com a dupla completa: "outra" pressupõe uma dupla na tela.
              Pela metade, quem completa é Preencher. */}
          {completa && (
            <BotaoOcupavel
              rotulo="Outra sugestão"
              paraLeitor={`para a Parte ${numero}`}
              rotuloOcupado="Sugerindo…"
              ocupado={ocupada}
              inerte={inerte}
              aoTocar={() => aoPedirOutra(indice)}
              descricao={parte.erroDaSugestao ? ids.erro : undefined}
            />
          )}
          {podeRemover && (
            <button
              type="button"
              className={estilo.remover}
              onClick={() => aoRemover(indice)}
            >
              Remover a Parte {numero}
            </button>
          )}
        </div>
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
  descricao,
  destaque = 0,
  valor,
  aoMudar,
  children,
}: {
  id: string;
  rotulo: string;
  erro?: string;
  /** Os ids dos textos que também descrevem o campo, depois do erro. */
  descricao?: string;
  /**
   * Muda a cada sugestão que preencheu este campo. O fundo se acende e se
   * desfaz, mostrando onde a tela mudou; a chave nova recomeça o efeito.
   */
  destaque?: number;
  valor: string;
  aoMudar: (valor: string) => void;
  children: React.ReactNode;
}) {
  // O destaque recomeça tirando e repondo a classe no próprio campo. Uma
  // chave nova recomeçaria também, mas recriando o `<select>` -- e quem
  // estivesse com o foco nele o perderia no instante em que a sugestão
  // chegasse.
  const campo = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const elemento = campo.current;
    const classe = estilo.destacado;
    if (!destaque || !elemento || !classe) return;
    elemento.classList.remove(classe);
    // Ler a largura obriga o navegador a notar que a classe saiu; sem
    // isso, tirar e repor no mesmo instante não recomeçaria a animação.
    elemento.getBoundingClientRect();
    elemento.classList.add(classe);
  }, [destaque]);

  return (
    <div className={campos.grupo}>
      <label className={campos.rotulo} htmlFor={id}>
        {rotulo}
      </label>
      <div className={estilo.selecao}>
        <select
          ref={campo}
          id={id}
          className={campos.campo}
          value={valor}
          onChange={(evento) => aoMudar(evento.target.value)}
          aria-invalid={erro ? true : undefined}
          aria-describedby={
            [erro && `${id}-erro`, descricao].filter(Boolean).join(" ") || undefined
          }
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

/**
 * O que a região de um cartão diz, e quando. Três fontes: Outra
 * sugestão (a parte traz o anúncio pronto), a primeira troca à mão numa
 * parte sugerida, e o par que passa a se repetir numa troca à mão.
 *
 * **Só se anuncia o que veio de um gesto do dono nesta parte.** Por isso a
 * comparação é pela dupla (tipo, principal e ajudante), e não pelas
 * etiquetas: ao trocar a data, os pares são pedidos de novo, e toda parte
 * manual com par repetido perderia a etiqueta e a recuperaria -- e cada
 * cartão anunciaria ao mesmo tempo, a avalanche que a spec proíbe.
 *
 * O anúncio anterior sai na próxima mudança da parte: no modo de leitura,
 * "Parte 2: Irmã X com Irmã Y" continuaria lá depois da troca, e falso.
 *
 * O par repetido que vem **da sugestão** não é anunciado aqui: ele chega
 * em lote, num Preencher, e quem anuncia o lote é o resumo.
 */
function useFala(
  anuncio: Rascunho["anuncio"],
  dupla: string,
  trocado: boolean,
  repetidoConferido: boolean,
  ausentes: string[],
): { texto: string; vez: number } | null {
  const [fala, setFala] = useState<{ texto: string; vez: number } | null>(null);
  const antes = useRef({ dupla, trocado });
  const vez = useRef(0);

  // `ausentes` é lido, mas não dispara: a lista muda também quando as
  // ausências da data nova chegam, e isso não é gesto do dono nesta
  // parte. Anunciar ali seria um anúncio por cartão ao mesmo tempo.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ausentes` fica de fora de propósito, como explicado acima
  useEffect(() => {
    const anterior = antes.current;
    antes.current = { dupla, trocado };
    if (dupla === anterior.dupla) return;
    const frases: string[] = [];
    if (trocado && !anterior.trocado) {
      frases.push("Trocado por você. As observações da sugestão saíram.");
    }
    for (const nome of ausentes) frases.push(`${nome} está ausente nesta data.`);
    if (repetidoConferido) frases.push("Este par já aconteceu antes.");
    setFala(frases.length > 0 ? { texto: frases.join(" "), vez: ++vez.current } : null);
  }, [dupla, trocado, repetidoConferido]);

  // Depois do efeito da dupla, de propósito: Outra sugestão muda a dupla
  // e traz o anúncio no mesmo desenho, e o anúncio precisa prevalecer.
  useEffect(() => {
    if (anuncio) setFala({ texto: anuncio.texto, vez: ++vez.current });
  }, [anuncio]);

  return fala;
}

/** Uma etiqueta de regra afrouxada: ícone da severidade e texto inteiro. */
function EtiquetaDaRegra({ codigo }: { codigo: Etiqueta | "trocado" }) {
  const { texto, severidade } = ETIQUETAS[codigo];
  const Icone =
    severidade === "forte"
      ? IconeDeAlerta
      : severidade === "preferencia"
        ? IconeDeAtencao
        : IconeDeLapis;
  return (
    <span className={`${estilo.etiqueta} ${estilo[severidade]}`}>
      <Icone />
      {texto}
    </span>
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
    ...vazia(),
    tipo: String(parte.tipo_de_parte_id),
    principal: String(parte.principal_id),
    ajudante: String(parte.ajudante_id),
    principalSubstituta: parte.principal_substituta ?? false,
    ajudanteSubstituta: parte.ajudante_substituta ?? false,
    // A semana reaberta com substituta já chega com o grupo aberto: a
    // caixa marcada é o único lugar do cartão que diz isso.
    substituicaoAberta: Boolean(
      parte.principal_substituta || parte.ajudante_substituta,
    ),
  };
}

/**
 * A parte como a API a grava. As marcas de substituta vão sempre: uma
 * semana reaberta e salva de novo sem elas perderia a substituição sem
 * ninguém perceber.
 */
function comoParte(rascunho: Rascunho): Parte {
  return {
    tipo_de_parte_id: Number(rascunho.tipo),
    principal_id: Number(rascunho.principal),
    ajudante_id: Number(rascunho.ajudante),
    principal_substituta: rascunho.principalSubstituta,
    ajudante_substituta: rascunho.ajudanteSubstituta,
  };
}

/**
 * O erro ao sugerir. Os textos seguem os de Salvar e acrescentam o que
 * muda aqui: "o Mii não conseguiu sugerir", para a pessoa não achar que
 * perdeu a semana, e a saída que sempre existe, escolher à mão. A sessão
 * expirada não a oferece: sem sessão, Salvar também vai falhar.
 */
function mensagemDaSugestao(erro: unknown): string {
  const motivo = erro instanceof FalhaNaApi ? erro.motivo : null;
  switch (motivo) {
    case "rede":
      return "Sem conexão, e o Mii não conseguiu sugerir. Verifique a internet e tente de novo, ou escolha as irmãs à mão.";
    case "credenciais_invalidas":
      return "A sessão expirou, e o Mii não conseguiu sugerir. Entre de novo para continuar.";
    case "sem_permissao":
      return "Não foi possível sugerir com esta sessão. Recarregue a página e tente de novo.";
    case "sobrecarregado":
      return "O sistema está ocupado. Tente de novo em instantes, ou escolha as irmãs à mão.";
    case "invalido":
      return "O servidor recusou o pedido de sugestão. Confira a data e as partes e tente de novo.";
    default:
      return "Algo deu errado ao sugerir. Tente de novo, ou escolha as irmãs à mão.";
  }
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
