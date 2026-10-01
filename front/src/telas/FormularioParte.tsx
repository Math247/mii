import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  atualizarTipoDeParte,
  buscarTipoDeParte,
  cadastrarTipoDeParte,
  FalhaNaApi,
  listarTiposDeParte,
  type TipoDeParte,
  type TipoDeParteComMarcadas,
} from "../api/cliente";
import { Cabecalho } from "../componentes/Cabecalho";
import { Opcao } from "../componentes/Opcao";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { juntarNomes } from "../grupos";
import { andaJuntoCom } from "./CadastroDePartes";
import estilo from "./FormularioIrma.module.css";
import type { RecadoParaALista } from "./Irmas";
import telas from "./telas.module.css";

/** As três respostas de "Quem pode fazer". Nenhuma marcada não existe. */
type Quem = "irmas" | "irmaos" | "ambos";

type Carga =
  | { nome: "carregando" }
  | { nome: "erro"; motivo: "nao_encontrada" | "outro" }
  | { nome: "pronto"; todas: TipoDeParte[]; parte: TipoDeParteComMarcadas | null };

const OPCOES: { valor: Quem; rotulo: string; apoio: string }[] = [
  { valor: "irmas", rotulo: "Irmãs", apoio: "Em dupla: principal e ajudante." },
  { valor: "irmaos", rotulo: "Irmãos", apoio: "Sozinho." },
  {
    valor: "ambos",
    rotulo: "Irmãs e irmãos",
    apoio: "Em dupla quando for de irmãs; sozinho quando for de irmão.",
  },
];

function quemDe(parte: Pick<TipoDeParte, "para_irmas" | "para_irmaos">): Quem {
  if (parte.para_irmas && parte.para_irmaos) return "ambos";
  return parte.para_irmas ? "irmas" : "irmaos";
}

const paraIrmas = (quem: Quem) => quem !== "irmaos";
const paraIrmaos = (quem: Quem) => quem !== "irmas";

/**
 * Cadastrar e editar uma parte: a mesma tela, vazia ou preenchida.
 *
 * Três rádios para "Quem pode fazer", e não duas caixas: com duas caixas
 * existiria a parte que ninguém pode fazer, e com três esse estado nem
 * existe. Não há campo de "em dupla ou sozinho": o formato sai do grupo --
 * irmã faz em dupla, irmão faz sozinho, sempre.
 *
 * Tirar um grupo de uma parte em uso não apaga nada (decisão do dono): as
 * marcas ficam guardadas e voltam se o grupo voltar. Por isso a troca não
 * pede confirmação; a tela só diz, antes de salvar, quem deixa de poder
 * fazê-la.
 */
export function FormularioParte() {
  const { id } = useParams();
  const parteId = id === undefined ? null : Number(id);
  const idValido = parteId === null || (Number.isInteger(parteId) && parteId > 0);
  const [carga, setCarga] = useState<Carga>(
    idValido ? { nome: "carregando" } : { nome: "erro", motivo: "nao_encontrada" },
  );

  useEffect(() => {
    if (!idValido) return;
    let vale = true;
    Promise.all([
      listarTiposDeParte(true),
      parteId === null ? Promise.resolve(null) : buscarTipoDeParte(parteId),
    ])
      .then(([todas, parte]) => {
        if (vale) setCarga({ nome: "pronto", todas, parte });
      })
      .catch((erro: unknown) => {
        if (!vale) return;
        const naoExiste =
          erro instanceof FalhaNaApi && erro.motivo === "nao_encontrada";
        setCarga({ nome: "erro", motivo: naoExiste ? "nao_encontrada" : "outro" });
      });
    return () => {
      vale = false;
    };
  }, [parteId, idValido]);

  const parte = carga.nome === "pronto" ? carga.parte : null;
  const aba = parteId === null ? "Cadastrar parte" : "Editar parte";

  // Um cabeçalho só, do carregando ao pronto, para o `<h1>` focado não ser
  // desmontado quando os dados chegam -- a mesma razão do formulário da
  // irmã.
  return (
    <>
      <Link to="/partes" className={estilo.voltar}>
        <span aria-hidden="true">‹</span> Cadastro de partes
      </Link>
      <Cabecalho titulo={parte ? `Editar ${parte.nome}` : aba} aba={aba} />

      {carga.nome === "carregando" && <p className={telas.apoio}>Carregando…</p>}

      {carga.nome === "erro" && (
        <section className={telas.cartao}>
          <p className={telas.apoio}>
            {carga.motivo === "nao_encontrada"
              ? "Esta parte não existe."
              : "Não foi possível carregar os dados. Verifique a internet e recarregue a página."}
          </p>
        </section>
      )}

      {carga.nome === "pronto" && (
        <Preenchimento todas={carga.todas} parte={carga.parte} />
      )}
    </>
  );
}

function Preenchimento({
  todas,
  parte,
}: {
  todas: TipoDeParte[];
  parte: TipoDeParteComMarcadas | null;
}) {
  const navegar = useNavigate();
  const editando = parte !== null;

  const [nome, setNome] = useState(parte?.nome ?? "");
  // Ao criar, nenhuma vem marcada: o cadastro é deliberado.
  const [quem, setQuem] = useState<Quem | null>(parte ? quemDe(parte) : null);
  const [erroNome, setErroNome] = useState<string | null>(null);
  const [erroQuem, setErroQuem] = useState<string | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const campoNome = useRef<HTMLInputElement>(null);
  const grupo = useRef<HTMLFieldSetElement>(null);
  const blocoErro = useRef<HTMLParagraphElement>(null);
  const idNome = useId();
  const idApoioNome = useId();
  const idErroNome = useId();
  const idErroQuem = useId();
  const idJunto = useId();
  const idPrimeira = useId();
  const primeira = parte?.primeira ?? false;
  const idEfeito = useId();
  const idOpcao = useId();
  const nomeDoGrupo = useId();

  useEffect(() => {
    if (erroGeral) blocoErro.current?.focus();
  }, [erroGeral]);

  const ativas = todas.filter((t) => t.ativo);
  // Com quem esta parte anda junto, para irmãos. Lido da parte como está
  // gravada: a fila não muda nesta tela.
  const juntas = parte ? andaJuntoCom({ ...parte, para_irmaos: true }, ativas) : [];
  const nomesJuntas = juntarNomes(juntas.map((t) => t.nome));

  const efeito = parte && quem ? efeitoDaTroca(parte, quem, ativas, nomesJuntas) : null;

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;
    const nomeLimpo = nome.trim();
    setErroNome(nomeLimpo === "" ? "Informe o nome." : null);
    setErroQuem(quem === null ? "Escolha quem pode fazer esta parte." : null);
    setErroGeral(null);
    if (nomeLimpo === "") {
      campoNome.current?.focus();
      return;
    }
    if (quem === null) {
      grupo.current?.querySelector("input")?.focus();
      return;
    }

    const dados = {
      nome: nomeLimpo,
      para_irmas: paraIrmas(quem),
      para_irmaos: paraIrmaos(quem),
    };
    setEnviando(true);
    try {
      const salva = editando
        ? await atualizarTipoDeParte(parte.id, { ...dados, ativo: parte.ativo })
        : await cadastrarTipoDeParte(dados);
      const recado: RecadoParaALista = {
        aviso: editando
          ? avisoDaEdicao(parte, salva)
          : // Sem concordar com o nome: ele vem do Hourglass, e "Discurso
            // cadastrada" soaria errado.
            `Parte cadastrada: ${salva.nome}. Para alguém poder fazê-la, marque-a no cadastro ${deCada(quem)}.`,
        destaque: salva.id,
      };
      navegar("/partes", { replace: true, state: recado });
    } catch (erro) {
      setEnviando(false);
      if (erro instanceof FalhaNaApi && erro.motivo === "conflito") {
        setErroNome(
          erro.detalhe === "nome_repetido_desativada"
            ? "Já existe uma parte desativada com este nome. Para usá-la de novo, reative-a em Mostrar desativadas."
            : "Já existe uma parte com este nome.",
        );
        campoNome.current?.focus();
        return;
      }
      setErroGeral(mensagemDe(erro));
    }
  }

  async function mudarAtiva(ativo: boolean) {
    if (!parte || enviando) return;
    setErroGeral(null);
    setEnviando(true);
    try {
      await atualizarTipoDeParte(parte.id, {
        nome: parte.nome,
        para_irmas: parte.para_irmas,
        para_irmaos: parte.para_irmaos,
        ativo,
      });
      const recado: RecadoParaALista = ativo
        ? { aviso: `Parte reativada: ${parte.nome}.`, destaque: parte.id }
        : { aviso: `Parte desativada: ${parte.nome}. O histórico continua guardado.` };
      navegar("/partes", { replace: true, state: recado });
    } catch (erro) {
      setEnviando(false);
      setErroGeral(mensagemDe(erro));
    }
  }

  return (
    <>
      {erroGeral && (
        <p className={estilo.erroGeral} ref={blocoErro} tabIndex={-1} role="alert">
          {erroGeral}
        </p>
      )}

      <form className={campos.formulario} onSubmit={enviar} noValidate>
        <div className={campos.grupo}>
          <label className={campos.rotulo} htmlFor={idNome}>
            Nome
          </label>
          <input
            ref={campoNome}
            id={idNome}
            className={campos.campo}
            value={nome}
            onChange={(evento) => setNome(evento.target.value)}
            maxLength={100}
            autoComplete="off"
            aria-invalid={erroNome ? true : undefined}
            aria-describedby={[erroNome && idErroNome, idApoioNome]
              .filter(Boolean)
              .join(" ")}
          />
          {erroNome && (
            <p className={campos.erro} id={idErroNome}>
              {erroNome}
            </p>
          )}
          {/* O dono copia do Hourglass as partes de cada semana: um nome
              igual nos dois sistemas se acha no seletor sem pensar. */}
          <p className={campos.apoio} id={idApoioNome}>
            Escreva como está no Hourglass.
            {editando && " Mudar o nome muda também nas semanas já registradas."}
          </p>
        </div>

        <fieldset
          ref={grupo}
          className={`${campos.conjunto} ${erroQuem ? campos.conjuntoComErro : ""}`}
          // O aviso de efeito não entra aqui: ele é região viva, e
          // anunciado duas vezes seria repetido a quem troca de rádio.
          aria-describedby={
            [primeira && idPrimeira, juntas.length > 0 && idJunto]
              .filter(Boolean)
              .join(" ") || undefined
          }
        >
          <legend className={campos.rotulo}>Quem pode fazer</legend>
          {/* A Leitura é sempre de irmãos: a opção que a tiraria deles não
              aparece, em vez de aparecer apagada. */}
          {OPCOES.filter((opcao) => !primeira || paraIrmaos(opcao.valor)).map(
            (opcao, i) => (
              <div key={opcao.valor}>
                <Opcao
                  nome={nomeDoGrupo}
                  marcada={quem === opcao.valor}
                  aoMarcar={() => {
                    setQuem(opcao.valor);
                    setErroQuem(null);
                  }}
                  descritaPor={[
                    `${idOpcao}-${opcao.valor}`,
                    i === 0 && erroQuem && idErroQuem,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {opcao.rotulo}
                </Opcao>
                <p className={campos.apoioDaOpcao} id={`${idOpcao}-${opcao.valor}`}>
                  {opcao.apoio}
                </p>
              </div>
            ),
          )}
          {erroQuem && (
            <p className={campos.erro} id={idErroQuem}>
              {erroQuem}
            </p>
          )}
          {primeira && (
            <p className={campos.apoio} id={idPrimeira}>
              É a primeira parte de toda semana, e é sempre de irmãos.
            </p>
          )}
          {juntas.length > 0 && (
            <p className={campos.apoio} id={idJunto}>
              Para irmãos, esta parte anda junto com {nomesJuntas}: quem faz uma faz{" "}
              {juntas.length === 1 ? "a outra" : "as outras"}.
            </p>
          )}
          {/* Existe sempre, vazia até ser preciso: quem anda pelos rádios
              com as setas está com o foco no grupo, e não leria um texto que
              aparece abaixo dele. A região anuncia sem tirar o foco. */}
          <p className={estilo.efeito} id={idEfeito} role="status">
            {efeito}
          </p>
        </fieldset>

        <div className={botoes.acoes}>
          <button
            type="submit"
            className={`${botoes.botao} ${botoes.primario}`}
            aria-busy={enviando || undefined}
          >
            {enviando ? "Salvando…" : editando ? "Salvar alterações" : "Salvar parte"}
          </button>
          <Link to="/partes" className={`${botoes.botao} ${botoes.secundario}`}>
            Cancelar
          </Link>
        </div>
      </form>

      {/* "O sistema sempre tem de ter Leitura da Bíblia" (decisão do dono):
          ela não se desativa, e o bloco não aparece. O banco e a API recusam
          do mesmo jeito. */}
      {editando && !primeira && (
        <section className={estilo.ativacao} aria-labelledby="titulo-ativacao">
          {parte.ativo ? (
            <>
              <h2 id="titulo-ativacao" className={telas.tituloDoCartao}>
                Desativar
              </h2>
              <p className={telas.apoio}>
                Ela sai dos formulários e de Registrar semana. O histórico continua
                guardado e dá para reativar depois.
                {parte.para_irmaos &&
                  juntas.length > 0 &&
                  ` Os irmãos continuam fazendo ${nomesJuntas}.`}
              </p>
              {/* Sem "tem certeza?": desativar se desfaz com um toque. */}
              <button
                type="button"
                className={`${botoes.botao} ${botoes.secundario}`}
                onClick={() => void mudarAtiva(false)}
              >
                Desativar {parte.nome}
              </button>
            </>
          ) : (
            <>
              <h2 id="titulo-ativacao" className={telas.tituloDoCartao}>
                Reativar
              </h2>
              <p className={telas.apoio}>
                Ela está fora dos formulários. Reativar a devolve, com as marcas de quem
                pode fazê-la.
              </p>
              <button
                type="button"
                className={`${botoes.botao} ${botoes.primario}`}
                onClick={() => void mudarAtiva(true)}
              >
                Reativar {parte.nome}
              </button>
            </>
          )}
        </section>
      )}
    </>
  );
}

/**
 * O que a troca de "Quem pode fazer" faz com quem já está marcado, dito
 * antes de salvar. Quatro perguntas, uma frase cada: quem é afetado e
 * quantas, o que acontece com elas, se dá para desfazer, e o histórico.
 *
 * Acrescentar um grupo não custa nada e não diz nada -- com uma exceção:
 * devolver os irmãos a uma parte que divide a fila marca gente sem que
 * ninguém toque no cadastro dela.
 */
export function efeitoDaTroca(
  parte: TipoDeParteComMarcadas,
  quem: Quem,
  ativas: TipoDeParte[],
  nomesJuntas: string,
): string | null {
  const frases: string[] = [];
  const { irmas, irmaos } = parte.marcadas;

  if (parte.para_irmas && !paraIrmas(quem)) {
    if (irmas > 0) {
      frases.push(
        irmas === 1
          ? "Hoje, 1 irmã está marcada para esta parte. Sem as irmãs, ela deixa de poder fazê-la."
          : `Hoje, ${irmas} irmãs estão marcadas para esta parte. Sem as irmãs, elas deixam de poder fazê-la.`,
        "As marcas ficam guardadas e voltam se as irmãs forem incluídas de novo. As semanas já registradas não mudam.",
      );
    }
    const outraDeIrmas = ativas.some((t) => t.id !== parte.id && t.para_irmas);
    if (!outraDeIrmas) {
      frases.push(
        "Nenhuma outra parte ativa é de irmãs: sem esta, nenhuma irmã poderá ser principal.",
      );
    }
  }

  if (parte.para_irmaos && !paraIrmaos(quem) && irmaos > 0) {
    const um = irmaos === 1;
    const continuam = nomesJuntas
      ? `, e ${um ? "continua" : "continuam"} fazendo ${nomesJuntas}. No cadastro do irmão, a caixa passa a ser só "${nomesJuntas}".`
      : ".";
    frases.push(
      um
        ? `Hoje, 1 irmão está marcado para esta parte. Sem os irmãos, ele deixa de poder fazê-la${continuam}`
        : `Hoje, ${irmaos} irmãos estão marcados para esta parte. Sem os irmãos, eles deixam de poder fazê-la${continuam}`,
      "As marcas ficam guardadas e voltam se os irmãos forem incluídos de novo. As semanas já registradas não mudam.",
    );
  }

  if (!parte.para_irmaos && paraIrmaos(quem) && nomesJuntas && irmaos > 0) {
    frases.push(
      `Para irmãos, esta parte anda junto com ${nomesJuntas}.`,
      irmaos === 1
        ? `O irmão que faz ${nomesJuntas} passa a poder fazer esta também.`
        : `Os ${irmaos} irmãos que fazem ${nomesJuntas} passam a poder fazer esta também.`,
    );
  }

  return frases.length > 0 ? frases.join(" ") : null;
}

/** "de cada irmã", "de cada irmão", "de cada irmã e de cada irmão". */
function deCada(quem: Quem): string {
  if (quem === "ambos") return "de cada irmã e de cada irmão";
  return quem === "irmas" ? "de cada irmã" : "de cada irmão";
}

/** O aviso de sucesso da edição repete o essencial do que mudou. */
function avisoDaEdicao(antes: TipoDeParte, depois: TipoDeParte): string {
  if (antes.para_irmas && !depois.para_irmas) {
    return `Alterações salvas. ${depois.nome} agora é só de irmãos; as marcas das irmãs ficaram guardadas.`;
  }
  if (antes.para_irmaos && !depois.para_irmaos) {
    return `Alterações salvas. ${depois.nome} agora é só de irmãs; as marcas dos irmãos ficaram guardadas.`;
  }
  return "Alterações salvas.";
}

function mensagemDe(erro: unknown): string {
  if (!(erro instanceof FalhaNaApi)) return "Algo deu errado. Tente de novo.";
  switch (erro.motivo) {
    case "sem_permissao":
      return "Não foi possível salvar com esta sessão. Recarregue a página e tente de novo.";
    case "credenciais_invalidas":
      return "A sessão expirou. Entre de novo para salvar.";
    case "nao_encontrada":
      return "Esta parte não existe mais.";
    case "invalido":
      return "O servidor recusou os dados. Recarregue a página e tente de novo.";
    case "sobrecarregado":
      return "O sistema está ocupado. Tente de novo em instantes.";
    case "rede":
      return "Sem conexão, e a parte não foi salva. Verifique a internet e tente de novo.";
    default:
      return "Algo deu errado. Tente de novo.";
  }
}
