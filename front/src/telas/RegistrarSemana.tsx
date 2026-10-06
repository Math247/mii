import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import {
  buscarAusentes,
  buscarFila,
  buscarFilasDosIrmaos,
  buscarNoMes,
  buscarPares,
  buscarSemana,
  type Etiqueta,
  type Evento,
  FalhaNaApi,
  gravarSemana,
  listarEventos,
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
import { hojeLocal } from "../ausencias";
import { AbasDaSemana } from "../componentes/AbasDaSemana";
import { Aviso } from "../componentes/Aviso";
import { BotaoOcupavel } from "../componentes/BotaoOcupavel";
import { Cabecalho } from "../componentes/Cabecalho";
import { Caixa } from "../componentes/Caixa";
import { IconeDeAlerta } from "../componentes/IconeDeAlerta";
import { IconeDeAtencao, IconeDeLapis } from "../componentes/IconesDaEtiqueta";
import { Opcao } from "../componentes/Opcao";
import { dataCurta, dataDaFila, diasDoMes, mesPorExtenso, partesNoMes } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import {
  contagensIniciais,
  fraseSemGrupo,
  type Linha,
  linhasDaEstrutura,
  nomeDaLinha,
  planejar,
  resumoDaMontagem,
  rotuloDaLinha,
} from "../estrutura";
import { quartaDaSemana, somarDias, textoDoEvento } from "../eventos";
import { chaveDoPar, conjuntoDePares, ordenarPelaFila } from "../fila";
import { juntarNomes } from "../grupos";
import { useTelaLarga } from "../largura";
import { ordenarPorNome } from "../ordenar";
import { dataInicialDaReuniao } from "../reuniao";
import {
  anuncioDaOutra,
  citarPartes,
  ETIQUETAS,
  etiquetasConhecidas,
  recusasNoTeto,
  resumoDoPreencher,
} from "../sugestao";
import {
  type EstadoDaFila,
  type EstadoDasFilasDosIrmaos,
  FilaDoRodizio,
} from "./FilaDoRodizio";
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
  | "marcas_sairam"
  | "marca_irmao_saiu"
  | "irmao_sem_sugestao"
  | "irmao_sem_outra";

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
  marca_irmao_saiu: "A marca saiu, porque o nome mudou.",
  irmao_sem_sugestao:
    "O Mii não encontrou irmão para esta parte. Escolha o irmão à mão.",
  irmao_sem_outra:
    "Não há outro irmão possível para esta parte. Este continua; você pode trocar o nome à mão.",
};

/** As linhas que falam das marcas moram no grupo delas, e não embaixo da ajudante. */
const LINHAS_DA_MARCA: ReadonlySet<LinhaNeutra> = new Set([
  "marca_principal_saiu",
  "marca_ajudante_saiu",
  "marcas_sairam",
  "marca_irmao_saiu",
]);

const FALTA_DATA = "Informe a data da reunião. A sugestão depende dela.";
const FALTA_TIPO = "Escolha qual é a parte. A sugestão depende dela.";
const FALTA_GRUPO = "Escolha se esta parte é de irmãs ou de irmão.";

/** De quem é a parte: uma dupla de irmãs, ou um irmão sozinho. */
type GrupoDaParte = "irmas" | "irmao";

/**
 * A forma do cartão, que a parte escolhida decide: os campos de uma dupla,
 * o campo de um irmão, o grupo a escolher (a parte é dos dois), ou nenhum
 * campo de pessoa (nenhuma parte escolhida ainda).
 */
type Forma = GrupoDaParte | "escolher" | "sem_tipo";

/** Os nomes de um grupo que saíram da parte quando ela mudou de grupo. */
type Guardado = {
  principal: string;
  ajudante: string;
  principalSubstituta: boolean;
  ajudanteSubstituta: boolean;
};

type Rascunho = {
  /**
   * A identidade da parte enquanto ela está na tela. O número ("Parte 2")
   * muda quando uma parte acima é removida; a chave, não. É ela que diz
   * onde aplicar uma resposta que chegou depois.
   */
  chave: number;
  tipo: string;
  /**
   * De que grupo a parte é agora: o da parte escolhida, ou, na parte dos
   * dois, o que o dono marcou. Vazio enquanto não se sabe. Na semana
   * reaberta, vem do registro (sem ajudante, de irmão).
   */
  grupo: GrupoDaParte | "";
  /** Na parte de irmão, `principal` é o irmão, e `ajudante` fica vazio. */
  principal: string;
  ajudante: string;
  /**
   * O último nome (ou dupla) de cada grupo, guardado quando a parte mudou
   * de grupo, para voltar se ela voltar. Não ocupa ninguém, não vai para a
   * sugestão e não é gravado: só o que está à vista conta.
   */
  guardados: Partial<Record<GrupoDaParte, Guardado>>;
  /** A linha "saíram desta parte", ligada ao controle que mudou o grupo. */
  saida: { texto: string; controle: "tipo" | "grupo" } | null;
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
  /** As escolhidas que já têm parte em outro dia do mês da reunião. */
  mes: { id: number; nome: string; dias: string[] }[];
  /** O mês ("outubro"), se não deu para conferir quem já tem parte nele. */
  mesNaoConferido: string | null;
};
type Campo = "tipo" | "grupo" | "principal" | "ajudante";
type Erros = Record<string, string>;

/** O que a região ao lado de Preencher diz: um texto, ou um erro. */
type RegiaoDoPreencher = { erro: boolean; texto: string } | null;

let proximaChave = 1;

const vazia = (): Rascunho => ({
  chave: proximaChave++,
  tipo: "",
  grupo: "",
  principal: "",
  ajudante: "",
  guardados: {},
  saida: null,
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

/**
 * A semana nova: a Leitura da Bíblia na Parte 1, com o irmão em branco, e
 * uma parte em branco na Parte 2, onde o próximo passo (copiar a parte
 * seguinte do Hourglass) acontece. É a única parte que existe em toda
 * reunião, no mesmo lugar -- a proposta mais segura que o Mii pode fazer.
 * Sem a Leitura ativa e de irmãos, uma parte em branco, como antes.
 */
function inicial(tipos: TipoDeParte[]): Rascunho[] {
  const leitura = tipos.find((t) => t.ativo && t.primeira && t.para_irmaos);
  if (!leitura) return [vazia()];
  return [{ ...vazia(), tipo: String(leitura.id), grupo: "irmao" }, vazia()];
}

/** O grupo que uma parte impõe, ou vazio se ela é dos dois (ou nenhuma). */
function grupoDoTipo(tipo: TipoDeParte | undefined): GrupoDaParte | "" {
  if (!tipo || tipo.para_irmas === tipo.para_irmaos) return "";
  return tipo.para_irmaos ? "irmao" : "irmas";
}

function formaDa(parte: Rascunho): Forma {
  if (!parte.tipo) return "sem_tipo";
  return parte.grupo || "escolher";
}

/**
 * A parte depois de mudar de grupo: os nomes do grupo que sai ficam
 * guardados, e os do grupo que entra, se havia, voltam. As marcas de
 * substituta vão junto, porque são afirmações sobre aquelas pessoas.
 *
 * Devolve também o que a tela diz: a linha de quem saiu (com o controle
 * que a causou) e o anúncio, que conta quem saiu e quem voltou.
 */
function mudarDeGrupo(
  p: Rascunho,
  novo: GrupoDaParte | "",
  controle: "tipo" | "grupo",
  numero: number,
  nomeDe: (id: string) => string,
  vez: number,
): Rascunho {
  if (novo === p.grupo) return p;
  const guardados = { ...p.guardados };
  const nomes = [p.principal, p.ajudante].filter(Boolean).map(nomeDe);
  const sai = p.grupo;
  if (sai && nomes.length > 0) {
    guardados[sai] = {
      principal: p.principal,
      ajudante: p.ajudante,
      principalSubstituta: p.principalSubstituta,
      ajudanteSubstituta: p.ajudanteSubstituta,
    };
  }
  const volta = novo ? guardados[novo] : undefined;
  if (novo) delete guardados[novo];

  const frases: string[] = [];
  let saida: Rascunho["saida"] = null;
  if (sai && nomes.length > 0) {
    const de = sai === "irmas" ? "irmãs" : "irmão";
    const texto =
      nomes.length > 1
        ? `${juntarNomes(nomes)} saíram desta parte. Se ela voltar a ser de ${de}, as duas voltam.`
        : `${nomes[0]} saiu desta parte. Se ela voltar a ser de ${de}, ${sai === "irmas" ? "ela volta" : "ele volta"}.`;
    saida = { texto, controle };
    frases.push(texto);
  }
  if (volta) {
    const voltaram = [volta.principal, volta.ajudante].filter(Boolean).map(nomeDe);
    frases.push(
      voltaram.length > 1
        ? `${juntarNomes(voltaram)} voltaram.`
        : `${voltaram[0]} voltou.`,
    );
  }
  return {
    ...p,
    grupo: novo,
    principal: volta?.principal ?? "",
    ajudante: volta?.ajudante ?? "",
    principalSubstituta: volta?.principalSubstituta ?? false,
    ajudanteSubstituta: volta?.ajudanteSubstituta ?? false,
    substituicaoAberta: Boolean(
      volta && (volta.principalSubstituta || volta.ajudanteSubstituta),
    ),
    guardados,
    saida,
    // As recusas eram para a dupla de outro grupo.
    recusadas: [],
    ...(frases.length > 0 && {
      anuncio: { texto: `Parte ${numero}: ${frases.join(" ")}`, vez },
    }),
  };
}

const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

export function RegistrarSemana({ podeAlterar }: { podeAlterar: boolean }) {
  const [base, setBase] = useState<
    | { nome: "carregando" }
    | { nome: "erro" }
    | { nome: "pronta"; tipos: TipoDeParte[]; pessoas: Pessoa[] }
  >({ nome: "carregando" });

  useEffect(() => {
    let vale = true;
    // Todas as partes, também as desativadas: uma semana antiga reaberta
    // precisa dizer o nome da parte que ela teve. "Qual parte" oferece só
    // as ativas.
    Promise.all([listarTiposDeParte(true), listarPessoas()])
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
        apoio={
          podeAlterar
            ? "Copie do Hourglass as partes desta reunião. Preencher sugere os nomes."
            : undefined
        }
      />
      <AbasDaSemana />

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
        // Os irmãos não contam: a dupla é que pede duas irmãs.
        (base.pessoas.filter((p) => p.ativa && p.grupo === "irma").length < 2 ? (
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

function Formulario({
  tipos: todosOsTipos,
  pessoas,
}: {
  tipos: TipoDeParte[];
  pessoas: Pessoa[];
}) {
  const tipos = todosOsTipos.filter((t) => t.ativo);
  const tipoPorId = new Map(todosOsTipos.map((t) => [t.id, t]));
  const [data, setData] = useState(dataInicialDaReuniao);
  // Função, e não valor: `inicial()` numa expressão rodaria a cada desenho.
  const [partes, setPartes] = useState<Rascunho[]>(() => inicial(todosOsTipos));
  // O que se sabe sobre a data escolhida: se ainda está sendo conferida,
  // se a conferência falhou, ou quantas partes ela já tinha gravadas.
  const [consulta, setConsulta] = useState<Consulta>({ estado: "sem_data" });
  const [tentativa, setTentativa] = useState(0);
  const [erros, setErros] = useState<Erros>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [nova, setNova] = useState<number | null>(null);
  // Contar as partes da semana: o que o dono marcou nos contadores, e não um
  // espelho dos cartões. Voltam ao início quando o formulário recomeça.
  const linhas = linhasDaEstrutura(todosOsTipos);
  const [contagens, setContagens] = useState(() => contagensIniciais(todosOsTipos));
  const [estruturaAberta, setEstruturaAberta] = useState(true);
  const [resumoDaEstrutura, setResumoDaEstrutura] = useState("");
  const [anuncioDoContador, setAnuncioDoContador] = useState("");
  const idEstrutura = useId();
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

  // A exceção da semana da data escolhida (reunião em outro dia, sem
  // reunião, etiqueta). É só informação: se não carregar, a tela segue
  // sem ela, e nada bloqueia.
  const [eventoDaSemana, setEventoDaSemana] = useState<Evento | null>(null);
  // A data que a pessoa escolheu e que não era quarta-feira: a tela a levou
  // para a quarta e diz por quê.
  const [dataAjustada, setDataAjustada] = useState<string | null>(null);
  useEffect(() => {
    setEventoDaSemana(null);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return;
    const quarta = quartaDaSemana(data);
    let atual = true;
    listarEventos(quarta, quarta)
      .then((lista) => {
        if (!atual) return;
        const evento = lista[0] ?? null;
        setEventoDaSemana(evento);
        // A reunião só sai da quarta por um evento: se a semana tem uma
        // reunião em outro dia, é nesse dia que a data cai.
        if (evento?.tipo === "muda_dia" && evento.dia && data === quarta) {
          setData(evento.dia);
          setDataAjustada(null);
        }
      })
      .catch(() => {});
    return () => {
      atual = false;
    };
  }, [data]);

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
  // As irmãs, pela fila. Os irmãos não entram na fila nem nos campos das
  // irmãs, e as irmãs não entram no campo do irmão: o grupo é um fato do
  // cadastro, e não algo que envelhece, como as partes marcadas.
  const ativas = ordenarPelaFila(
    pessoas.filter((p) => p.ativa && p.grupo === "irma"),
    naFila,
  );
  // Em ordem alfabética: os irmãos ainda não têm fila (Parte 22), e uma
  // ordem que parecesse fila sem ser seria lida como recomendação.
  const irmaos = ordenarPorNome(pessoas.filter((p) => p.ativa && p.grupo === "irmao"));
  const haIrmaos = pessoas.some((p) => p.grupo === "irmao");
  const formas = partes.map(formaDa);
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
    // A fila é sempre a do histórico inteiro (primeiro argumento nulo): ela
    // depende do que foi salvo, e não da semana que a tela mostra. Com
    // `sem`, navegar de uma semana gravada para outra mudaria a fila a
    // cada clique. `em` é a data da reunião: é nela que se pergunta quem
    // está ausente. Sem data, ninguém é marcado.
    buscarFila(null, sem)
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

  // As ausências dos irmãos na data. As das irmãs chegam dentro da fila,
  // que é só delas; as deles vêm de um pedido próprio, que só existe
  // quando há irmão cadastrado.
  const [ausentesDosIrmaos, setAusentesDosIrmaos] = useState<
    | { nome: "carregando" }
    | { nome: "erro" }
    | { nome: "pronta"; ate: Map<number, string> }
  >({ nome: "carregando" });
  const [versaoDosAusentes, setVersaoDosAusentes] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `versaoDosAusentes` não é lida aqui de propósito -- mudar o valor dela é o que pede de novo.
  useEffect(() => {
    if (!sem || !haIrmaos) {
      setAusentesDosIrmaos({ nome: "pronta", ate: new Map() });
      return;
    }
    let vale = true;
    setAusentesDosIrmaos({ nome: "carregando" });
    buscarAusentes(sem)
      .then(
        (lista) =>
          vale &&
          setAusentesDosIrmaos({
            nome: "pronta",
            ate: new Map(lista.map((a) => [a.pessoa_id, a.ate])),
          }),
      )
      .catch(() => vale && setAusentesDosIrmaos({ nome: "erro" }));
    return () => {
      vale = false;
    };
  }, [sem, haIrmaos, versaoDosAusentes]);

  // As filas dos irmãos, que só existem quando há parte ativa aberta a
  // irmãos. Falham sozinhas: sem elas, as opções do campo do irmão voltam à
  // ordem alfabética.
  const haPartesDeIrmao = todosOsTipos.some((t) => t.ativo && t.para_irmaos);
  const [filasDosIrmaos, setFilasDosIrmaos] = useState<EstadoDasFilasDosIrmaos>({
    nome: "carregando",
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `versaoDaFila` não é lida aqui de propósito -- mudar o valor dela é o que pede de novo.
  useEffect(() => {
    if (!haPartesDeIrmao) return;
    let vale = true;
    setFilasDosIrmaos((antes) =>
      antes.nome === "pronta"
        ? { ...antes, atualizando: true }
        : { nome: "carregando" },
    );
    buscarFilasDosIrmaos(null, sem)
      .then(
        (filas) =>
          vale && setFilasDosIrmaos({ nome: "pronta", filas, atualizando: false }),
      )
      .catch(() => vale && setFilasDosIrmaos({ nome: "erro" }));
    return () => {
      vale = false;
    };
  }, [sem, versaoDaFila, haPartesDeIrmao]);

  // A regra do mês: quem já tem parte em outro dia do mês da reunião. Vale
  // para irmãs e irmãos. Sem a resposta, a tela não avisa -- é aviso, e não
  // trava nada.
  const [noMes, setNoMes] = useState<Map<number, string[]>>(() => new Map());
  // Se a busca falhou, a falta de etiqueta não pode querer dizer "conferi".
  const [noMesFalhou, setNoMesFalhou] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `versaoDaFila` não é lida aqui de propósito -- mudar o valor dela é o que pede de novo.
  useEffect(() => {
    // O mês da data anterior seria um fato falso sobre esta.
    setNoMes(new Map());
    setNoMesFalhou(false);
    if (!sem) return;
    let vale = true;
    buscarNoMes(sem)
      .then(
        (lista) => vale && setNoMes(new Map(lista.map((m) => [m.pessoa_id, m.dias]))),
      )
      .catch(() => {
        if (!vale) return;
        setNoMes(new Map());
        setNoMesFalhou(true);
      });
    return () => {
      vale = false;
    };
  }, [sem, versaoDaFila]);

  /** Até quando a pessoa está ausente na data, pela fonte do grupo dela. */
  function ausenteAte(pessoa: Pessoa): string | null {
    if (pessoa.grupo === "irmao") {
      return ausentesDosIrmaos.nome === "pronta"
        ? (ausentesDosIrmaos.ate.get(pessoa.id) ?? null)
        : null;
    }
    return naFila?.get(pessoa.id)?.ausente_ate ?? null;
  }

  /** Os números das partes que têm alguém com parte no mês da reunião. */
  const partesComMes = partes.flatMap((p, i) =>
    mesDaParte(p).length > 0 ? [i + 1] : [],
  );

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
      setPartes(inicial(todosOsTipos));
      setErros({});
      recomecarAEstrutura();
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
          // Os cartões já vieram com as partes: o bloco aberto empurraria
          // para baixo justamente o que o dono veio corrigir.
          setEstruturaAberta(false);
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
    // O resumo de Montar descreve aquele toque: com os cartões mudados, ele
    // já não seria verdade.
    setResumoDaEstrutura("");
  }

  function mudar(indice: number, campo: Campo, valor: string) {
    // Fora do atualizador, que precisa ser puro: o React pode chamá-lo duas
    // vezes. Gasta um número à toa quando nenhuma marca sai; só importa
    // que ele seja único.
    const vez = ++sugestoes.current;
    const nomeDe = (id: string) => porId.get(Number(id))?.nome ?? "";
    setPartes((antes) =>
      antes.map((p, i) => {
        if (i !== indice) return p;
        // A parte ou o grupo escolhido decidem de que grupo a parte é. A
        // parte dos dois começa sem grupo: um palpite errado com cara de
        // resposta seria pior que um toque a mais.
        if (campo === "tipo" || campo === "grupo") {
          const grupo =
            campo === "grupo"
              ? (valor as GrupoDaParte)
              : grupoDoTipo(tipoPorId.get(Number(valor)));
          // A linha de quem saiu vale só para a mudança que a causou: sai
          // antes, e volta só se esta mudança tirar alguém.
          const mudada = mudarDeGrupo(
            { ...p, tipo: campo === "tipo" ? valor : p.tipo, saida: null },
            grupo,
            campo,
            indice + 1,
            nomeDe,
            vez,
          );
          return {
            ...mudada,
            linha: null,
            erroDaSugestao: null,
            // Recusas eram para aquela parte; com outro tipo, é outra.
            recusadas: campo === "tipo" ? [] : mudada.recusadas,
          };
        }
        const nova: Rascunho = {
          ...p,
          [campo]: valor,
          // As linhas neutras e o erro falam de um momento que passou.
          linha: null,
          saida: null,
          erroDaSugestao: null,
        };
        // A marca de substituta é sobre uma pessoa, e não sobre o papel:
        // trocar o nome a tira. O caso mais comum é corrigir um nome
        // copiado errado, e a marca não pode passar, calada, para outra.
        const saiu =
          campo === "principal" && p.principalSubstituta
            ? p.grupo === "irmao"
              ? "marca_irmao_saiu"
              : "marca_principal_saiu"
            : campo === "ajudante" && p.ajudanteSubstituta
              ? "marca_ajudante_saiu"
              : null;
        if (saiu) {
          nova.linha = saiu;
          if (saiu === "marca_ajudante_saiu") nova.ajudanteSubstituta = false;
          else nova.principalSubstituta = false;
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
    // O mesmo para as ausências dos irmãos.
    if (
      campo === "principal" &&
      formas[indice] === "irmao" &&
      ausentesDosIrmaos.nome === "erro"
    ) {
      setVersaoDosAusentes((v) => v + 1);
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
    // Só pede a data se houver o que sugerir: com só partes de irmão, o
    // Preencher não chama a API, e a explicação não depende dela.
    if (!data && indices.length > 0) novos.data = FALTA_DATA;
    for (const i of indices) {
      const forma = formas[i];
      if (forma === "sem_tipo") novos[`tipo-${i}`] = FALTA_TIPO;
      // Sem o grupo, não se sabe se há dupla a sugerir.
      if (forma === "escolher")
        novos[`grupo-${i}`] = `${FALTA_GRUPO} A sugestão depende disso.`;
    }
    return novos;
  }

  /** A parte tem quem a faz: o irmão, ou a dupla inteira. */
  function completa(p: Rascunho): boolean {
    return formaDa(p) === "irmao"
      ? Boolean(p.principal)
      : Boolean(p.principal && p.ajudante);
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
          "Nada a preencher: todas as partes já estão completas. Para trocar alguém, use Outra sugestão na parte.",
      });
      return;
    }

    const vez = edicoes.current;
    const recomeco = recomecos.current;
    // As partes com forma (dupla ou irmão): as completas também vão, para
    // quem está nelas contar como ocupado e os pares, como do rascunho. A
    // resposta casa com elas pela posição.
    const pedidas = partes.filter(
      (_, i) => formas[i] === "irmas" || formas[i] === "irmao",
    );
    const recusas = recusasNoTeto(
      pedidas.map((p) => (completa(p) ? [] : p.recusadas)),
      MAXIMO_DE_RECUSAS,
    );
    const pedido: ParteParaSugerir[] = pedidas.map((p, i) => {
      const irmao = formaDa(p) === "irmao";
      return {
        tipo_de_parte_id: p.tipo ? Number(p.tipo) : null,
        principal_id: p.principal ? Number(p.principal) : null,
        ajudante_id: irmao || !p.ajudante ? null : Number(p.ajudante),
        // Para o irmão, a recusa é uma pessoa só: guardada como par com a
        // ajudante em zero, e mandada como lista de irmãos.
        evitar: irmao ? [] : (recusas[i] ?? []),
        grupo: irmao ? "irmao" : "irmas",
        ...(irmao && { evitar_irmaos: (recusas[i] ?? []).map((r) => r.principal_id) }),
      };
    });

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
      const resultados: {
        numero: number;
        etiquetas: string[] | null;
        deIrmao: boolean;
      }[] = [];
      let primeiraSugerida = -1;
      const porChave = new Map<number, Rascunho>();
      pedidas.forEach((p, k) => {
        if (completa(p)) return;
        const i = partes.indexOf(p);
        const irmao = formaDa(p) === "irmao";
        const dupla = resposta[k];
        if (!dupla) {
          resultados.push({ numero: i + 1, etiquetas: null, deIrmao: irmao });
          porChave.set(p.chave, {
            ...p,
            linha: irmao ? "irmao_sem_sugestao" : "sem_sugestao",
          });
          return;
        }
        resultados.push({ numero: i + 1, etiquetas: dupla.etiquetas, deIrmao: irmao });
        if (primeiraSugerida < 0) primeiraSugerida = i;
        const principal = String(dupla.principal_id);
        const ajudante = dupla.ajudante_id === null ? "" : String(dupla.ajudante_id);
        porChave.set(p.chave, {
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
            ajudante: irmao || p.ajudante ? p.destaque.ajudante : numero,
          },
        });
      });
      // Aplicada sobre o estado de agora, e não sobre a foto do pedido: a
      // marca de substituta e a abertura do grupo não contam como edição
      // (não descartam a sugestão no ar), então podem ter mudado durante a
      // espera -- e gravar a foto por cima as desfaria em silêncio.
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
      setRegiao({
        erro: false,
        texto: resumoDoPreencher(resultados.sort((a, b) => a.numero - b.numero)),
      });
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
    const irmao = formaDa(parte) === "irmao";
    const atual = {
      principal_id: Number(parte.principal),
      // O irmão não tem ajudante: o zero marca a recusa de uma pessoa só.
      ajudante_id: irmao ? 0 : Number(parte.ajudante),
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
    // Quem está nas outras partes continua ocupado, mesmo numa parte pela
    // metade.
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
              evitar: irmao ? [] : recusadas,
              grupo: irmao ? "irmao" : "irmas",
              ...(irmao && { evitar_irmaos: recusadas.map((r) => r.principal_id) }),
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
          linha: irmao ? "irmao_sem_outra" : "sem_outra",
          anuncio: {
            texto: TEXTO_DA_LINHA[irmao ? "irmao_sem_outra" : "sem_outra"],
            vez: numero,
          },
        }));
        return;
      }
      const principal = String(dupla.principal_id);
      const ajudante = dupla.ajudante_id === null ? "" : String(dupla.ajudante_id);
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
              ? irmao
                ? "marca_irmao_saiu"
                : "marca_principal_saiu"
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
    const ausencia = {
      ...ausenciaDaParte(parte),
      mes: mesDaParte(parte),
      mesNaoConferido:
        noMesFalhou && sem && (parte.principal || parte.ajudante)
          ? mesPorExtenso(sem)
          : null,
    };
    // Sem ajudante não há par: a parte de irmão só tem a ausência, o mês e,
    // se o dono trocou o que o Mii sugeriu, "Trocado por você".
    if (formaDa(parte) === "irmao") {
      const s = parte.sugerida;
      const trocado = Boolean(
        s &&
          parte.principal &&
          (s.tipo !== parte.tipo || s.principal !== parte.principal),
      );
      return {
        lista: trocado ? ["trocado"] : [],
        daSugestao: false,
        naoConferido: false,
        ...ausencia,
      };
    }
    if (
      formaDa(parte) !== "irmas" ||
      !completa(parte) ||
      parte.principal === parte.ajudante
    ) {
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
   * Quem desta parte já tem parte em outro dia do mês da reunião, com os
   * dias. Vale para qualquer nome escolhido, à mão ou sugerido: a etiqueta
   * é um fato sobre o mês, e não sobre quem escolheu.
   */
  function mesDaParte(parte: Rascunho): EtiquetasDaParte["mes"] {
    if (!sem) return [];
    const escolhidas = [
      ...new Set([parte.principal, parte.ajudante].filter(Boolean).map(Number)),
    ];
    return escolhidas.flatMap((id) => {
      const dias = noMes.get(id);
      return dias && dias.length > 0
        ? [{ id, nome: porId.get(id)?.nome ?? "Esta pessoa", dias }]
        : [];
    });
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
    // O irmão: pela fonte própria, que segue a data como a fila segue.
    if (formaDa(parte) === "irmao") {
      if (!sem || !parte.principal)
        return { ausentes: [], ausenciaNaoConferida: false };
      if (ausentesDosIrmaos.nome === "erro") {
        return { ausentes: [], ausenciaNaoConferida: true };
      }
      if (ausentesDosIrmaos.nome !== "pronta") {
        return { ausentes: [], ausenciaNaoConferida: false };
      }
      const id = Number(parte.principal);
      return {
        ausentes: ausentesDosIrmaos.ate.has(id)
          ? [{ id, nome: porId.get(id)?.nome ?? "Este irmão" }]
          : [],
        ausenciaNaoConferida: false,
      };
    }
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
      const forma = formas[i];
      // Sem a parte, ou sem o grupo, não há campo de pessoa a acusar: o
      // erro é só o que falta.
      if (forma === "sem_tipo") {
        novos[`tipo-${i}`] = "Escolha qual é a parte.";
        return;
      }
      if (forma === "escolher") {
        novos[`grupo-${i}`] = FALTA_GRUPO;
        return;
      }
      if (forma === "irmao") {
        if (!p.principal) novos[`principal-${i}`] = "Escolha o irmão.";
      } else {
        if (!p.principal) novos[`principal-${i}`] = "Escolha quem foi a principal.";
        if (!p.ajudante) novos[`ajudante-${i}`] = "Escolha quem foi a ajudante.";
        else if (p.ajudante === p.principal) {
          novos[`ajudante-${i}`] = "A ajudante precisa ser outra pessoa.";
        }
      }
      for (const campo of ["principal", "ajudante"] as const) {
        const chave = `${campo}-${i}`;
        const antes = p[campo] ? ondeEsta(p[campo], i) : null;
        // A repetição é marcada na parte que vem **depois**: a primeira
        // escolha estava certa, a segunda é que colide.
        if (!novos[chave] && antes !== null && antes < i + 1) {
          const nome =
            porId.get(Number(p[campo]))?.nome ??
            (forma === "irmao" ? "Este irmão" : "Esta irmã");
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
      // A Leitura vai para o começo no próprio registro: o servidor a grava
      // primeiro. A tela manda na ordem em que está.
      const gravadas = await gravarSemana(data, partes.map(comoParte));
      // O aviso já existe para contar os efeitos invisíveis do salvamento;
      // a substituta é mais um: ela não sai do lugar na fila. Só as irmãs:
      // os irmãos ainda não têm fila.
      const substitutas = partes.reduce(
        (n, p) => n + Number(p.principalSubstituta) + Number(p.ajudanteSubstituta),
        0,
      );
      const deIrmas = formas.includes("irmas");
      const deIrmao = formas.includes("irmao");
      const paginas =
        deIrmas && deIrmao
          ? "das irmãs e dos irmãos"
          : deIrmao
            ? "dos irmãos"
            : "das irmãs";
      setAviso(
        `Semana de ${dataCurta(data)} ${registradas > 0 ? "corrigida" : "registrada"}, ` +
          `com ${gravadas.length} ${gravadas.length === 1 ? "parte" : "partes"}. ` +
          `As páginas ${paginas} já foram atualizadas.` +
          (substitutas === 0
            ? ""
            : deIrmao
              ? // Os dois grupos: "quem só cobriu" serve a irmã e a irmão.
                " Quem só cobriu continua no mesmo lugar da fila."
              : substitutas === 1
                ? " A substituta continua no mesmo lugar da fila."
                : " As substitutas continuam no mesmo lugar da fila."),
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
    // A semana salva (ou apagada) muda a fila e os pares, e é mudar a data
    // que os pede de novo: o `sem` muda de "a data salva" para outra. Pedir
    // também por aqui seria um segundo gatilho que nenhum teste conseguiria
    // distinguir do primeiro.
    //
    // A data nunca fica vazia: segue para a reunião da semana seguinte, que
    // é o que se registra depois (o dono monta o mês semana a semana). Se um
    // evento mudar o dia dessa semana, a data vai para ele sozinha.
    origem.current = null;
    setData(
      /^\d{4}-\d{2}-\d{2}$/.test(data)
        ? somarDias(quartaDaSemana(data), 7)
        : dataInicialDaReuniao(),
    );
    setDataAjustada(null);
    setPartes(inicial(todosOsTipos));
    setErros({});
    setNova(null);
    recomecarAEstrutura();
  }

  /** Os contadores voltam ao início, e o bloco abre: é o primeiro passo. */
  function recomecarAEstrutura() {
    setContagens(contagensIniciais(todosOsTipos));
    setEstruturaAberta(true);
    setResumoDaEstrutura("");
    setAnuncioDoContador("");
  }

  function mudarContagem(linha: Linha, delta: number) {
    const atual = contagens[linha.chave] ?? 0;
    const novo = Math.max(0, atual + delta);
    if (novo === atual) return;
    setContagens((antes) => ({ ...antes, [linha.chave]: novo }));
    // O resumo descreve aquele toque, e envelhece no seguinte.
    setResumoDaEstrutura("");
    setAnuncioDoContador(`${nomeDaLinha(linha)}: ${novo}.`);
  }

  /**
   * Monta os cartões que faltam para chegar aos números contados. Só
   * acrescenta: nunca remove, troca nem move um cartão. Usa primeiro os que
   * estão em branco, e é local -- não fala com o servidor.
   */
  function montar() {
    // Como em Preencher: uma data que já tem registro reabre a semana e
    // substitui os cartões, que seriam atropelados um instante depois.
    if (consulta.estado === "consultando") {
      setResumoDaEstrutura(
        "Ainda conferindo se esta data já tem registro. Tente de novo em instantes.",
      );
      return;
    }
    if (consulta.estado === "falhou") {
      setResumoDaEstrutura(
        'Não foi possível conferir se esta data já tem registro. Use "Tentar de novo" ao lado da data antes de montar os cartões.',
      );
      return;
    }
    const plano = planejar(
      linhas,
      contagens,
      partes.map((p) => ({
        tipo: p.tipo,
        grupo: p.grupo,
        emBranco:
          !p.tipo &&
          !p.principal &&
          !p.ajudante &&
          Object.keys(p.guardados).length === 0,
      })),
    );
    const novas = [...partes];
    const porLinha = new Map<string, number[]>();
    const registrar = (linha: Linha, numero: number) =>
      porLinha.set(linha.chave, [...(porLinha.get(linha.chave) ?? []), numero]);
    for (const { indice, linha } of plano.usar) {
      const cartao = novas[indice];
      if (!cartao) continue;
      novas[indice] = { ...cartao, tipo: String(linha.tipo.id), grupo: linha.grupo };
      registrar(linha, indice + 1);
    }
    const primeiroNovo = novas.length;
    for (const linha of plano.acrescentar) {
      novas.push({ ...vazia(), tipo: String(linha.tipo.id), grupo: linha.grupo });
      registrar(linha, novas.length);
    }
    const montadas = linhas.flatMap((linha) => {
      const numeros = porLinha.get(linha.chave);
      return numeros ? [{ linha, partes: numeros }] : [];
    });
    const numeros = montadas.flatMap((m) => m.partes);

    if (numeros.length > 0) {
      mudouASemana();
      setPartes(novas);
      setNova(primeiroNovo < novas.length ? primeiroNovo : null);
    }
    const frases = [
      resumoDaMontagem(
        montadas,
        plano,
        Object.values(contagens).every((n) => n === 0),
      ),
    ];
    if (plano.semGrupo.length > 0) {
      frases.push(
        fraseSemGrupo(
          plano.semGrupo.map((i) => i + 1),
          plano.semGrupo.map((i) => tipoPorId.get(Number(partes[i]?.tipo))?.nome ?? ""),
        ),
      );
    }
    setResumoDaEstrutura(frases.join(" "));
    // Os cartões novos ficam abaixo de um bloco alto: o foco os leva à vista,
    // como depois de Preencher. Sem nada montado, o foco fica no botão.
    if (numeros.length > 0) focar(`titulo-parte-${Math.min(...numeros) - 1}`);
  }

  const painelDaFila = (
    <FilaDoRodizio
      estado={fila}
      porId={porId}
      larga={larga}
      comData={sem !== null}
      anoAtual={new Date().getFullYear()}
      irmaos={haPartesDeIrmao ? { estado: filasDosIrmaos, tipos: todosOsTipos } : null}
      noMes={noMes}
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
          <p className={campos.apoio}>
            Quarta-feira. Só muda quando a semana tem um evento de reunião em outro dia
            ou sem reunião, em <Link to="/eventos">Eventos</Link>.
          </p>
          {/* Como no Hourglass: setas para a semana anterior e a próxima, em
              volta da data. Sem data, a primeira seta leva à quarta-feira da
              semana de hoje (ou à anterior). */}
          <div className={estilo.dataComSetas}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario} ${estilo.seta}`}
              onClick={() => irParaSemana(-1)}
              aria-label="Semana anterior"
            >
              <span aria-hidden="true">‹</span>
            </button>
            <input
              id="data"
              type="date"
              className={`${campos.campo} ${estilo.data}`}
              value={data}
              onChange={(evento) => escolherData(evento.target.value)}
              aria-invalid={erros.data ? true : undefined}
              aria-describedby={[erros.data && `${idData}-erro`, `${idData}-situacao`]
                .filter(Boolean)
                .join(" ")}
            />
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario} ${estilo.seta}`}
              onClick={() => irParaSemana(1)}
              aria-label="Próxima semana"
            >
              <span aria-hidden="true">›</span>
            </button>
          </div>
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
            {dataAjustada && (
              <p className={estilo.jaRegistrada}>
                A reunião é na quarta-feira, então a data foi para {dataCurta(data)}.
                Para outro dia, cadastre um evento em Eventos.
              </p>
            )}
            {eventoDaSemana && (
              <p className={estilo.jaRegistrada}>
                Esta semana tem um evento: {textoDoEvento(eventoDaSemana)}.
                {eventoDaSemana.tipo === "sem_reuniao" &&
                  " Você pode registrar mesmo assim."}
              </p>
            )}
            {consulta.estado === "falhou" && (
              <p className={campos.erro}>
                Não foi possível conferir se esta data já tem registro.
              </p>
            )}
            {/* Só para o leitor de tela: a etiqueta do mês está em cada
                cartão, mas quem não vê só a encontraria cartão a cartão.
                Diz de uma vez quais partes olhar. */}
            {sem && partesComMes.length > 0 && (
              <p className={estilo.soLeitor}>
                Com esta data, há quem já tenha parte em {mesPorExtenso(sem)}: veja{" "}
                {citarPartes(partesComMes)}.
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

        {/* Depois da data e das filas, e antes da Parte 1: a ordem segue o
            trabalho. Contar é mais fácil do que montar, e o Mii transforma
            a resposta em cartões. Recolhível: aberto ocupa sete linhas. */}
        <details
          className={estilo.estrutura}
          open={estruturaAberta}
          onToggle={(evento) => setEstruturaAberta(evento.currentTarget.open)}
        >
          <summary className={estilo.estruturaTitulo}>
            Contar as partes da semana
          </summary>
          {linhas.length === 0 ? (
            <p className={campos.apoio}>
              Nenhuma parte ativa. As partes se cadastram em Cadastro de partes.
            </p>
          ) : (
            <div className={estilo.estruturaCorpo}>
              <fieldset
                className={campos.conjunto}
                aria-describedby={`${idEstrutura}-apoio`}
              >
                <legend className={`${campos.rotulo} ${estilo.legendaDoGrupo}`}>
                  Quantas de cada parte
                </legend>
                <p id={`${idEstrutura}-apoio`} className={campos.apoio}>
                  Conte no Hourglass quantas partes de cada a semana tem. O Mii cria os
                  cartões que faltam; o que você já escolheu fica.
                </p>
                {linhas
                  .filter((l, i) => !l.dosDois || linhas[i - 1]?.tipo.id !== l.tipo.id)
                  .map((linha) => (
                    <div key={linha.tipo.id} className={estilo.parteContada}>
                      {linha.dosDois ? (
                        <>
                          <span className={estilo.nomeContado}>{linha.tipo.nome}</span>
                          {linhas
                            .filter((l) => l.tipo.id === linha.tipo.id)
                            .map((sub) => (
                              <LinhaDeContador
                                key={sub.chave}
                                linha={sub}
                                id={`${idEstrutura}-${sub.chave}`}
                                valor={contagens[sub.chave] ?? 0}
                                sublinha
                                aoMudar={mudarContagem}
                              />
                            ))}
                        </>
                      ) : (
                        <LinhaDeContador
                          linha={linha}
                          id={`${idEstrutura}-${linha.chave}`}
                          valor={contagens[linha.chave] ?? 0}
                          aoMudar={mudarContagem}
                        />
                      )}
                    </div>
                  ))}
              </fieldset>
              <button
                type="button"
                className={`${botoes.botao} ${botoes.secundario} ${estilo.montar}`}
                onClick={montar}
              >
                Montar os cartões
              </button>
              {/* Visível: quem vê é levado pelo foco até os cartões, mas ao
                  voltar ao bloco reencontra o resumo, e confere o que o toque
                  fez. */}
              <div role="status">
                {resumoDaEstrutura && (
                  <p className={campos.apoio}>{resumoDaEstrutura}</p>
                )}
              </div>
              {/* Só para o leitor de tela: o número novo, a cada toque. */}
              <p role="status" className={estilo.soLeitor}>
                {anuncioDoContador}
              </p>
            </div>
          )}
        </details>

        <div className={estilo.partes}>
          {partes.map((parte, i) => (
            <CartaoDaParte
              key={parte.chave}
              indice={i}
              parte={parte}
              forma={formas[i] ?? "sem_tipo"}
              tipos={tipos}
              tipoPorId={tipoPorId}
              ativas={ativas}
              irmaos={irmaos}
              porId={porId}
              naFila={naFila}
              filasDosIrmaos={filasDosIrmaos}
              noMes={noMes}
              ausenteAte={ausenteAte}
              leituraForaDoLugar={
                Boolean(tipoPorId.get(Number(parte.tipo))?.primeira) &&
                partes
                  .slice(0, i)
                  .some((antes) => !tipoPorId.get(Number(antes.tipo))?.primeira)
              }
              comData={sem !== null}
              etiquetas={etiquetasDaParte(parte)}
              ocupada={sugerindo === parte.chave}
              inerte={sugerindo !== null}
              aoPedirOutra={(indice) => void outraSugestao(indice)}
              aoMarcarSubstituta={marcarSubstituta}
              aoAbrirSubstituicao={abrirSubstituicao}
              erros={erros}
              entrando={nova !== null && i >= nova}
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
            Sugere nomes para o que estiver em branco. O que você já escolheu fica.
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
            Para quando a semana foi registrada na data errada. As páginas de quem fez
            parte nela voltam a ficar como antes dela.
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
  /**
   * A reunião é sempre na quarta-feira: qualquer data escolhida vai para a
   * quarta da semana dela. Só um evento (reunião em outro dia) muda isso, e
   * então o efeito acima leva a data ao dia do evento.
   */
  function escolherData(valor: string) {
    setAviso(null);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      setDataAjustada(null);
      setData(valor);
      return;
    }
    const quarta = quartaDaSemana(valor);
    setDataAjustada(valor !== quarta ? valor : null);
    setData(quarta);
  }

  /** Anda uma semana para trás ou para a frente, de quarta em quarta. */
  function irParaSemana(sentido: -1 | 1) {
    const valida = /^\d{4}-\d{2}-\d{2}$/.test(data);
    const estaSemana = quartaDaSemana(hojeLocal());
    escolherData(
      valida
        ? somarDias(quartaDaSemana(data), 7 * sentido)
        : sentido > 0
          ? estaSemana
          : somarDias(estaSemana, -7),
    );
  }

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

/**
 * Uma linha de contador: o nome da parte, e menos, o número e mais.
 *
 * Dois botões nativos e o número como texto, e não um `<input type="number">`
 * (no celular, as setas são minúsculas e o teclado cobre a tela) nem um
 * `spinbutton` feito à mão (um padrão imitado para manter). O "menos" no
 * zero é a única ação literalmente impossível aqui: ganha `aria-disabled`,
 * mas continua na ordem de foco, e o "0" ao lado explica o motivo.
 */
function LinhaDeContador({
  linha,
  id,
  valor,
  sublinha = false,
  aoMudar,
}: {
  linha: Linha;
  id: string;
  valor: number;
  sublinha?: boolean;
  aoMudar: (linha: Linha, delta: number) => void;
}) {
  const nome = nomeDaLinha(linha);
  const rotulo = rotuloDaLinha(linha);
  return (
    <fieldset
      aria-label={nome}
      className={`${estilo.linhaContagem} ${sublinha ? estilo.sublinhaContagem : ""}`}
    >
      <span className={estilo.nomeContado} aria-hidden="true">
        {rotulo}
      </span>
      <span className={estilo.contador}>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario} ${estilo.botaoContagem}`}
          aria-disabled={valor === 0 ? true : undefined}
          aria-describedby={`${id}-numero`}
          onClick={() => aoMudar(linha, -1)}
        >
          <span aria-hidden="true">−</span>
          <span className={estilo.soLeitor}>Menos {nome}</span>
        </button>
        <span id={`${id}-numero`} className={estilo.numeroContado}>
          {valor}
        </span>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario} ${estilo.botaoContagem}`}
          aria-describedby={`${id}-numero`}
          onClick={() => aoMudar(linha, 1)}
        >
          <span aria-hidden="true">+</span>
          <span className={estilo.soLeitor}>Mais {nome}</span>
        </button>
      </span>
    </fieldset>
  );
}

function CartaoDaParte({
  indice,
  parte,
  forma,
  tipos,
  tipoPorId,
  ativas,
  irmaos,
  porId,
  naFila,
  filasDosIrmaos,
  noMes,
  ausenteAte,
  leituraForaDoLugar,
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
  forma: Forma;
  /** As partes ativas, que "Qual parte" oferece. */
  tipos: TipoDeParte[];
  /** Todas, também as desativadas, para dar nome às de semanas antigas. */
  tipoPorId: Map<number, TipoDeParte>;
  /** As irmãs ativas, pela fila. */
  ativas: Pessoa[];
  /** Os irmãos ativos, em ordem alfabética. */
  irmaos: Pessoa[];
  porId: Map<number, Pessoa>;
  naFila: Map<number, PosicaoNaFila> | null;
  /** As filas dos irmãos: a ordem e os fatos das opções do campo do irmão. */
  filasDosIrmaos: EstadoDasFilasDosIrmaos;
  /** Quem já tem parte em outro dia do mês da reunião. */
  noMes: Map<number, string[]>;
  ausenteAte: (pessoa: Pessoa) => string | null;
  /** A Leitura está aqui, e há outra parte antes dela. */
  leituraForaDoLugar: boolean;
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
    mesNaoConferido: `mes-nao-conferido-${indice}`,
    linha: `linha-${indice}`,
    erro: `erro-da-sugestao-${indice}`,
    apoioDaMarca: `apoio-da-marca-${indice}`,
    leitura: `leitura-fora-${indice}`,
    saida: `saida-${indice}`,
    apoioDoGrupo: `apoio-do-grupo-${indice}`,
    erroDoGrupo: `grupo-${indice}-erro`,
    semIrmaos: `sem-irmaos-${indice}`,
  };
  const linhaDaMarca = parte.linha !== null && LINHAS_DA_MARCA.has(parte.linha);
  // O que descreve as duas seleções: as etiquetas e as linhas neutras,
  // para serem ouvidas de novo ao voltar a qualquer um dos campos.
  const descricao =
    [
      (etiquetas.lista.length > 0 ||
        etiquetas.ausentes.length > 0 ||
        etiquetas.mes.length > 0) &&
        ids.etiquetas,
      etiquetas.naoConferido && ids.naoConferido,
      etiquetas.ausenciaNaoConferida && ids.ausenciaNaoConferida,
      etiquetas.mesNaoConferido && ids.mesNaoConferido,
      parte.linha && ids.linha,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  const trocado = etiquetas.lista.includes("trocado");
  const repetidoConferido =
    !etiquetas.daSugestao && etiquetas.lista.includes("par_repetido");
  const fala = useFala(
    parte.anuncio,
    `${parte.tipo}|${parte.grupo}|${parte.principal}|${parte.ajudante}`,
    trocado,
    repetidoConferido,
    etiquetas.ausentes.map((a) => a.nome),
    etiquetas.mes.map((m) => `${m.nome} já tem parte ${diasDoMes(m.dias)}.`),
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
    const ate = comData ? ausenteAte(pessoa) : null;
    if (ate) fatos.push(`ausente até ${dataDaFila(ate, anoAtual)}`);
    // Depois da ausência, antes do cadastro: é aviso, e não impedimento.
    const dias = comData ? noMes.get(pessoa.id) : undefined;
    if (dias && dias.length > 0) {
      fatos.push(`já tem ${partesNoMes(dias, anoAtual)}`);
    }
    if (cadastro) fatos.push(cadastro);
    if (pessoa.grupo === "irmao") {
      // A fila da parte escolhida; a data da última, e não o papel, que o
      // irmão não tem.
      const daFila = posicaoNaFilaDosIrmaos.get(pessoa.id);
      if (daFila) {
        fatos.push(`${daFila.posicao}º na fila`);
        fatos.push(
          daFila.ultima
            ? `fez em ${dataDaFila(daFila.ultima.data, anoAtual)}`
            : "nunca fez",
        );
      }
      return fatos.join(" · ");
    }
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
  // A fila dos irmãos da parte escolhida: Leitura, a da Leitura; Discurso e
  // Explicando, a do Discurso. Trocar a parte reordena as opções, e o
  // irmão escolhido continua escolhido.
  const filaDoTipo =
    filasDosIrmaos.nome === "pronta" &&
    !filasDosIrmaos.atualizando &&
    tipoEscolhido !== null
      ? filasDosIrmaos.filas.find((f) => f.tipos.includes(tipoEscolhido))
      : undefined;
  const posicaoNaFilaDosIrmaos = new Map(
    (filaDoTipo?.pessoas ?? []).map((p) => [p.pessoa_id, p]),
  );
  const foraDoCadastro = (p: Pessoa): string | null =>
    p.so_ajudante
      ? "só ajudante"
      : tipoEscolhido !== null && !p.partes.includes(tipoEscolhido)
        ? "não faz esta parte"
        : null;
  // Para o irmão, a mesma divisão, pela caixa da fila no cadastro dele.
  // "Só ajudante" não existe para irmão.
  const grupoDasOpcoes = forma === "irmao" ? irmaos : ativas;
  const doCadastro = grupoDasOpcoes.filter((p) => !foraDoCadastro(p));
  // Para o irmão, o topo do seletor é a recomendação, como nas irmãs. Sem a
  // fila, a ordem alfabética de sempre.
  const emPosicao = (id: number) =>
    posicaoNaFilaDosIrmaos.get(id)?.posicao ?? Number.MAX_SAFE_INTEGER;
  const pelo =
    forma === "irmao" && filaDoTipo
      ? [...doCadastro].sort((a, b) => emPosicao(a.id) - emPosicao(b.id))
      : doCadastro;
  const fora = grupoDasOpcoes.filter((p) => foraDoCadastro(p));
  const principalExtra = extra(parte.principal);
  const ajudanteExtra = extra(parte.ajudante);

  const tipoForaDaLista =
    tipoEscolhido !== null && !tipos.some((t) => t.id === tipoEscolhido);
  const tipoDaParte = tipoEscolhido !== null ? tipoPorId.get(tipoEscolhido) : undefined;
  const dosDois = Boolean(tipoDaParte?.para_irmas && tipoDaParte.para_irmaos);
  const completa =
    forma === "irmao"
      ? Boolean(parte.principal)
      : forma === "irmas" && Boolean(parte.principal && parte.ajudante);
  // Outra sugestão pede alguém na tela: a dupla inteira, ou o irmão.
  const podeOutra = completa;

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

  // O que vem logo abaixo do último campo de pessoa, nos dois cartões: a
  // mesma lista, no mesmo lugar -- é nela que as etiquetas dos irmãos vão
  // entrar na Parte 22.
  //
  // O par é dos dois campos juntos, e não erro de nenhum deles: as
  // etiquetas moram logo abaixo da ajudante, onde o olho está quando o par
  // se completa, e nenhum campo ganha `aria-invalid`. São conteúdo comum, e
  // não região viva: num Preencher, quatro cartões anunciando juntos
  // atropelariam a leitura. Quem anuncia é a região do fim do cartão.
  const blocoDasEtiquetas = (
    <>
      {(etiquetas.lista.length > 0 ||
        etiquetas.ausentes.length > 0 ||
        etiquetas.mes.length > 0) && (
        // biome-ignore lint/a11y/noRedundantRoles: o Safari tira a semântica de lista de quem tem list-style: none
        <ul role="list" id={ids.etiquetas} className={estilo.etiquetas}>
          {/* Primeiro, antes até do par repetido: é a que tem consequência
              na própria quarta-feira. Uma por pessoa, com o nome, porque o
              cartão da dupla tem duas. A chave é o id, e não o nome: o
              cadastro aceita nomes repetidos. */}
          {etiquetas.ausentes.map(({ id, nome }) => (
            <li key={`ausente-${id}`}>
              <span className={`${estilo.etiqueta} ${estilo.forte}`}>
                <IconeDeAlerta />
                {nome} está ausente nesta data
              </span>
            </li>
          ))}
          {etiquetas.lista
            .filter((codigo) => ETIQUETAS[codigo].severidade === "forte")
            .map((codigo) => (
              <li key={codigo}>
                <EtiquetaDaRegra codigo={codigo} />
              </li>
            ))}
          {/* A regra do mês, no topo das âmbar: "Preferência cedeu", porque
              protege a distribuição, como o rodízio, e a escolha manual
              mais comum que a quebra (uma substituição) é legítima. Uma por
              pessoa, com o nome e os dias. */}
          {etiquetas.mes.map(({ id, nome, dias }) => (
            <li key={`mes-${id}`}>
              <span className={`${estilo.etiqueta} ${estilo.preferencia}`}>
                <IconeDeAtencao />
                {nome} já tem parte {diasDoMes(dias)}
              </span>
            </li>
          ))}
          {etiquetas.lista
            .filter((codigo) => ETIQUETAS[codigo].severidade !== "forte")
            .map((codigo) => (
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
          {forma === "irmao"
            ? "Não foi possível conferir se o irmão escolhido está ausente nesta data."
            : "Não foi possível conferir se as irmãs escolhidas estão ausentes nesta data."}
        </p>
      )}
      {etiquetas.mesNaoConferido && (
        <p id={ids.mesNaoConferido} className={`${campos.apoio} ${estilo.linhaNeutra}`}>
          {forma === "irmao"
            ? `Não foi possível conferir se o irmão escolhido já tem parte em ${etiquetas.mesNaoConferido}.`
            : `Não foi possível conferir se as irmãs escolhidas já têm parte em ${etiquetas.mesNaoConferido}.`}
        </p>
      )}
      {parte.linha && !linhaDaMarca && (
        <p id={ids.linha} className={`${campos.apoio} ${estilo.linhaNeutra}`}>
          {TEXTO_DA_LINHA[parte.linha]}
        </p>
      )}
    </>
  );

  return (
    <section
      className={`${estilo.parte} ${entrando ? estilo.entra : ""}`}
      aria-labelledby={`titulo-parte-${indice}`}
    >
      {/* `tabIndex={-1}`: depois de Preencher, o foco vem para cá -- a
          revisão começa pela primeira parte sugerida. */}
      <h2 id={`titulo-parte-${indice}`} className={telas.tituloDoCartao} tabIndex={-1}>
        {tipoDaParte ? (
          <>
            {/* O número fica para o leitor de tela: duas partes do mesmo
                tipo teriam o mesmo título. */}
            <span className={estilo.soLeitor}>Parte {numero}: </span>
            {tipoDaParte.nome}
          </>
        ) : (
          `Parte ${numero}`
        )}
      </h2>

      <Selecao
        id={`tipo-${indice}`}
        rotulo="Qual parte"
        erro={erros[`tipo-${indice}`]}
        descricao={
          [
            leituraForaDoLugar && ids.leitura,
            parte.saida?.controle === "tipo" && ids.saida,
          ]
            .filter(Boolean)
            .join(" ") || undefined
        }
        valor={parte.tipo}
        aoMudar={(v) => aoMudar(indice, "tipo", v)}
      >
        <option value="">Escolha a parte</option>
        {tipos.map((t) => (
          <option key={t.id} value={t.id}>
            {t.nome}
          </option>
        ))}
        {/* A parte de uma semana antiga, desativada depois: o nome, com o
            fato, num grupo próprio. */}
        {tipoForaDaLista && (
          <optgroup label="Desativadas">
            <option value={parte.tipo}>
              {tipoDaParte ? `${tipoDaParte.nome} · desativada` : "Tipo desativado"}
            </option>
          </optgroup>
        )}
      </Selecao>
      {/* A tela não move o cartão: ele pularia debaixo do dedo, e os números
          das partes mudariam no meio do trabalho. Quem a põe no começo é o
          registro, ao salvar; a linha diz isso antes. */}
      {leituraForaDoLugar && (
        <p id={ids.leitura} className={`${campos.apoio} ${estilo.linhaNeutra}`}>
          A Leitura da Bíblia é sempre a primeira parte da semana. Ao salvar, ela vai
          para o começo.
        </p>
      )}
      {parte.saida?.controle === "tipo" && (
        <p id={ids.saida} className={`${campos.apoio} ${estilo.linhaNeutra}`}>
          {parte.saida.texto}
        </p>
      )}

      {/* Só na parte dos dois grupos: é ele que decide quais campos de
          pessoa existem, e por isso fica entre a parte e as pessoas. */}
      {dosDois && (
        <fieldset
          className={`${campos.conjunto} ${erros[`grupo-${indice}`] ? campos.conjuntoComErro : ""}`}
          aria-describedby={
            [
              erros[`grupo-${indice}`] && ids.erroDoGrupo,
              ids.apoioDoGrupo,
              parte.saida?.controle === "grupo" && ids.saida,
            ]
              .filter(Boolean)
              .join(" ") || undefined
          }
        >
          <legend className={`${campos.rotulo} ${estilo.legendaDoGrupo}`}>
            Quem faz esta parte
          </legend>
          {erros[`grupo-${indice}`] && (
            <p className={campos.erro} id={ids.erroDoGrupo}>
              {erros[`grupo-${indice}`]}
            </p>
          )}
          <div className={estilo.opcoesDoGrupo}>
            {/* O `name` pela chave, e não pelo número: o número muda quando
                uma parte acima é removida, e dois grupos com o mesmo nome
                virariam um só. */}
            <Opcao
              id={`grupo-${indice}`}
              nome={`grupo-${parte.chave}`}
              marcada={parte.grupo === "irmas"}
              aoMarcar={() => aoMudar(indice, "grupo", "irmas")}
            >
              Irmãs, em dupla
            </Opcao>
            <Opcao
              nome={`grupo-${parte.chave}`}
              marcada={parte.grupo === "irmao"}
              aoMarcar={() => aoMudar(indice, "grupo", "irmao")}
            >
              Irmão, sozinho
            </Opcao>
          </div>
          <p id={ids.apoioDoGrupo} className={campos.apoio}>
            Escolha como está no Hourglass.
          </p>
          {parte.saida?.controle === "grupo" && (
            <p id={ids.saida} className={`${campos.apoio} ${estilo.linhaNeutra}`}>
              {parte.saida.texto}
            </p>
          )}
        </fieldset>
      )}

      {/* Sem a parte, os campos de pessoa mentiriam: trocariam de forma
          debaixo de quem escolheu duas irmãs e depois a Leitura. A frase
          ensina a regra; um cartão sem campos e sem ela pareceria quebrado. */}
      {forma === "sem_tipo" && (
        <p className={`${campos.apoio} ${estilo.linhaNeutra}`}>
          Escolha a parte primeiro: ela diz se é uma dupla de irmãs ou um irmão sozinho.
        </p>
      )}

      {forma === "irmas" && (
        <div className={`${estilo.pessoas} ${campos.aparece}`}>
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
                <option value={principalExtra.id}>
                  {rotulo(principalExtra, null)}
                </option>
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
            {blocoDasEtiquetas}
          </div>
        </div>
      )}

      {forma === "irmao" && (
        <div className={`${estilo.pessoas} ${campos.aparece}`}>
          <div>
            {/* "Irmão", e não "Principal": não existe principal sem ajudante.
                As opções vêm em ordem alfabética, sem posição nem última
                vez -- não há fila, e uma ordem que parecesse fila seria
                lida como recomendação. */}
            <Selecao
              id={`principal-${indice}`}
              rotulo="Irmão"
              erro={erros[`principal-${indice}`]}
              descricao={
                [descricao, irmaos.length === 0 && ids.semIrmaos]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              valor={parte.principal}
              aoMudar={(v) => aoMudar(indice, "principal", v)}
            >
              <option value="">Escolha o irmão</option>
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
                <optgroup label="Desativado">
                  <option value={principalExtra.id}>
                    {rotulo(principalExtra, null)}
                  </option>
                </optgroup>
              )}
            </Selecao>
            {/* Texto, e não link: o link perderia a semana em montagem. */}
            {irmaos.length === 0 && (
              <p id={ids.semIrmaos} className={`${campos.apoio} ${estilo.linhaNeutra}`}>
                Nenhum irmão ativo. Os irmãos se cadastram em Irmãos.
              </p>
            )}
            {blocoDasEtiquetas}
          </div>
        </div>
      )}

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
            {forma === "irmao"
              ? "Substituição"
              : "Quem fez a parte no lugar de outra irmã?"}
          </legend>
          {/* Na dupla, cada caixa diz o nome e o papel de quem cobriu. Na parte
              de uma pessoa só, repetir o nome não ajuda: a caixa diz o que a
              marca significa. */}
          {parte.principal && (
            <Caixa
              marcada={parte.principalSubstituta}
              aoMudar={(marcada) => aoMarcarSubstituta(indice, "principal", marcada)}
            >
              {forma === "irmao"
                ? "Fez no lugar de outro irmão"
                : `${nomeDe(parte.principal)}, como principal`}
            </Caixa>
          )}
          {forma !== "irmao" && parte.ajudante && (
            <Caixa
              marcada={parte.ajudanteSubstituta}
              aoMudar={(marcada) => aoMarcarSubstituta(indice, "ajudante", marcada)}
            >
              {nomeDe(parte.ajudante)}, como ajudante
            </Caixa>
          )}
          {/* O irmão tem fila (uma por fila de partes, Parte 22): quem só
              cobriu não sai do lugar nela, e a parte conta no mês. */}
          <p id={ids.apoioDaMarca} className={campos.apoio}>
            {forma === "irmao"
              ? "Marcado, ele continua no mesmo lugar da fila e a parte conta no mês."
              : "Quem for marcada continua no mesmo lugar da fila. O par e a contagem de partes contam normalmente."}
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

      {(podeOutra || podeRemover) && (
        <div className={estilo.pe}>
          {/* Só com a dupla completa: "outra" pressupõe uma dupla na tela.
              Pela metade, quem completa é Preencher. No cartão do irmão, não
              há o que sugerir ainda; a Parte 22 o põe aqui. */}
          {podeOutra && (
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
  mes: string[],
): { texto: string; vez: number } | null {
  const [fala, setFala] = useState<{ texto: string; vez: number } | null>(null);
  const antes = useRef({ dupla, trocado });
  const vez = useRef(0);

  // `ausentes` e `mes` são lidos, mas não disparam: as listas mudam também
  // quando os dados da data nova chegam, e isso não é gesto do dono nesta
  // parte. Anunciar ali seria um anúncio por cartão ao mesmo tempo. Quem
  // anuncia a data é a região ao lado dela.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ausentes` e `mes` ficam de fora de propósito, como explicado acima
  useEffect(() => {
    const anterior = antes.current;
    antes.current = { dupla, trocado };
    if (dupla === anterior.dupla) return;
    const frases: string[] = [];
    if (trocado && !anterior.trocado) {
      frases.push("Trocado por você. As observações da sugestão saíram.");
    }
    for (const nome of ausentes) frases.push(`${nome} está ausente nesta data.`);
    frases.push(...mes);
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
    ordem.push(`tipo-${i}`, `grupo-${i}`, `principal-${i}`, `ajudante-${i}`);
  }
  return ordem;
}

function comoRascunho(parte: Parte): Rascunho {
  return {
    ...vazia(),
    tipo: String(parte.tipo_de_parte_id),
    // O grupo vem do registro, e não da parte: sem ajudante, foi de irmão.
    // A parte pode ter mudado de grupo depois, e a semana antiga continua
    // sendo o que aconteceu.
    grupo: parte.ajudante_id === null ? "irmao" : "irmas",
    principal: String(parte.principal_id),
    ajudante: parte.ajudante_id === null ? "" : String(parte.ajudante_id),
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
  // Só o grupo à vista é gravado; o que ficou guardado, não.
  const deIrmao = rascunho.grupo === "irmao";
  return {
    tipo_de_parte_id: Number(rascunho.tipo),
    principal_id: Number(rascunho.principal),
    ajudante_id: deIrmao ? null : Number(rascunho.ajudante),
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
      return "Sem conexão, e o Mii não conseguiu sugerir. Verifique a internet e tente de novo, ou escolha os nomes à mão.";
    case "credenciais_invalidas":
      return "A sessão expirou, e o Mii não conseguiu sugerir. Entre de novo para continuar.";
    case "sem_permissao":
      return "Não foi possível sugerir com esta sessão. Recarregue a página e tente de novo.";
    case "sobrecarregado":
      return "O sistema está ocupado. Tente de novo em instantes, ou escolha os nomes à mão.";
    case "invalido":
      return "O servidor recusou o pedido de sugestão. Confira a data e as partes e tente de novo.";
    default:
      return "Algo deu errado ao sugerir. Tente de novo, ou escolha os nomes à mão.";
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
