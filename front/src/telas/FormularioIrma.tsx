import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  atualizarPessoa,
  buscarPessoa,
  cadastrarPessoa,
  FalhaNaApi,
  listarPessoas,
  listarTiposDeParte,
  type Pessoa,
  type TipoDeParte,
} from "../api/cliente";
import { Cabecalho } from "../componentes/Cabecalho";
import { Caixa } from "../componentes/Caixa";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { mesmoNome } from "../ordenar";
import estilo from "./FormularioIrma.module.css";
import type { RecadoParaALista } from "./Irmas";
import telas from "./telas.module.css";

type Carga =
  | { nome: "carregando" }
  | { nome: "erro"; motivo: "nao_encontrada" | "outro" }
  | { nome: "pronto"; tipos: TipoDeParte[]; outras: Pessoa[]; pessoa: Pessoa | null };

/**
 * O cadastro e a edição de uma irmã -- a mesma tela, vazia ou preenchida.
 *
 * O endereço decide qual das duas: `/irmas/nova` cadastra,
 * `/irmas/:id/editar` edita. Uma tela só porque os campos são os mesmos,
 * e duas telas parecidas divergem devagar: um ajuste feito numa e
 * esquecido na outra.
 */
export function FormularioIrma() {
  const { id } = useParams();
  const pessoaId = id === undefined ? null : Number(id);
  // `/irmas/abc/editar` daria `NaN`, e a API responderia 422 -- que a tela
  // traduziria como "verifique a internet". Endereço que não aponta para
  // um número é irmã que não existe, e é isso que a tela deve dizer.
  const idValido = pessoaId === null || (Number.isInteger(pessoaId) && pessoaId > 0);
  const [carga, setCarga] = useState<Carga>(
    idValido ? { nome: "carregando" } : { nome: "erro", motivo: "nao_encontrada" },
  );

  useEffect(() => {
    if (!idValido) return;
    let vale = true;

    // Tudo o que a tela precisa, em paralelo: os tipos de parte para as
    // caixas, as outras irmãs para o aviso de nome repetido e, na edição,
    // a própria irmã.
    Promise.all([
      listarTiposDeParte(),
      listarPessoas(),
      pessoaId === null ? Promise.resolve(null) : buscarPessoa(pessoaId),
    ])
      .then(([tipos, todas, pessoa]) => {
        if (vale) {
          const outras = todas.filter((p) => p.id !== pessoaId);
          setCarga({ nome: "pronto", tipos, outras, pessoa });
        }
      })
      .catch((erro: unknown) => {
        if (vale) {
          const naoExiste =
            erro instanceof FalhaNaApi && erro.motivo === "nao_encontrada";
          setCarga({ nome: "erro", motivo: naoExiste ? "nao_encontrada" : "outro" });
        }
      });

    // A resposta pode chegar depois de a pessoa ter saído da tela. Sem
    // isto, o `setCarga` rodaria num componente que já não existe.
    return () => {
      vale = false;
    };
  }, [pessoaId, idValido]);

  const aba = pessoaId === null ? "Cadastrar irmã" : "Editar irmã";
  const pessoa = carga.nome === "pronto" ? carga.pessoa : null;

  // O cabeçalho é um só, do carregando ao formulário pronto, e isso é o
  // que segura o foco. A `Estrutura` leva o foco ao `<h1>` assim que a
  // tela monta -- ainda carregando. Se cada estado desenhasse o próprio
  // cabeçalho, o `<h1>` focado seria desmontado quando os dados
  // chegassem, e o foco cairia no nada. Aqui ele só troca de texto
  // ("Editar irmã" vira "Editar Irmã Alfa"), e o elemento continua o
  // mesmo.
  return (
    <>
      <Voltar pessoa={pessoa} />
      <Cabecalho titulo={pessoa ? `Editar ${pessoa.nome}` : aba} aba={aba} />

      {carga.nome === "carregando" && <p className={telas.apoio}>Carregando…</p>}

      {carga.nome === "erro" && (
        <section className={telas.cartao}>
          <p className={telas.apoio}>
            {carga.motivo === "nao_encontrada"
              ? "Esta irmã não existe. Ela pode ter sido cadastrada em outro endereço."
              : "Não foi possível carregar os dados. Verifique a internet e recarregue a página."}
          </p>
        </section>
      )}

      {carga.nome === "pronto" && (
        <Preenchimento
          tipos={carga.tipos}
          outras={carga.outras}
          pessoa={carga.pessoa}
        />
      )}
    </>
  );
}

/**
 * Para onde "voltar" e "cancelar" levam: a página da irmã, na edição de
 * quem pode ser principal; a lista, no cadastro e para quem só ajuda (que
 * não tem página).
 */
function origem(pessoa: Pessoa | null): { para: string; rotulo: string } {
  return pessoa && !pessoa.so_ajudante
    ? { para: `/irmas/${pessoa.id}`, rotulo: pessoa.nome }
    : { para: "/irmas", rotulo: "Irmãs" };
}

function Voltar({ pessoa }: { pessoa: Pessoa | null }) {
  const { para, rotulo } = origem(pessoa);
  return (
    <Link to={para} className={estilo.voltar}>
      <span aria-hidden="true">‹</span> {rotulo}
    </Link>
  );
}

function Preenchimento({
  tipos,
  outras,
  pessoa,
}: {
  tipos: TipoDeParte[];
  outras: Pessoa[];
  pessoa: Pessoa | null;
}) {
  const navegar = useNavigate();
  const editando = pessoa !== null;

  const [nome, setNome] = useState(pessoa?.nome ?? "");
  const [soAjudante, setSoAjudante] = useState(pessoa?.so_ajudante ?? false);
  // As partes marcadas ficam guardadas mesmo quando "Só ajudante" as
  // esconde: se a pessoa desmarcar, as caixas voltam como estavam.
  const [partes, setPartes] = useState<Set<number>>(new Set(pessoa?.partes ?? []));
  const [grupoVoltou, setGrupoVoltou] = useState(false);

  const [erroNome, setErroNome] = useState<string | null>(null);
  const [erroPartes, setErroPartes] = useState<string | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const campoNome = useRef<HTMLInputElement>(null);
  const grupo = useRef<HTMLFieldSetElement>(null);
  const blocoErro = useRef<HTMLParagraphElement>(null);

  const idNome = useId();
  const idErroNome = useId();
  const idRepetido = useId();
  const idErroPartes = useId();
  const idApoioSo = useId();

  // O bloco de erro recebe o foco quando aparece, pelo mesmo caminho da
  // lista: um efeito que roda depois de o bloco existir no DOM. A
  // primeira versão usava `requestAnimationFrame`, que é um palpite sobre
  // quando o React termina de desenhar -- e, depois de um `await`, o
  // palpite pode errar e o foco se perde em silêncio. Cada envio zera o
  // erro antes, então o bloco sempre remonta e o efeito sempre roda.
  useEffect(() => {
    if (erroGeral) blocoErro.current?.focus();
  }, [erroGeral]);

  // Nome repetido é aviso, não erro: duas irmãs podem ter o mesmo nome.
  // O sistema sinaliza e deixa salvar.
  const repetido = nome.trim() !== "" && outras.some((p) => mesmoNome(p.nome, nome));

  function alternarParte(tipoId: number, marcada: boolean) {
    setPartes((antes) => {
      const depois = new Set(antes);
      if (marcada) depois.add(tipoId);
      else depois.delete(tipoId);
      return depois;
    });
  }

  function alternarSoAjudante(marcada: boolean) {
    setSoAjudante(marcada);
    setGrupoVoltou(!marcada);
    if (marcada) setErroPartes(null);
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;

    const nomeLimpo = nome.trim();
    const faltaNome = nomeLimpo === "";
    const faltaParte = !soAjudante && partes.size === 0;

    setErroNome(faltaNome ? "Informe o nome." : null);
    setErroPartes(
      faltaParte ? "Marque pelo menos uma parte, ou marque Só ajudante." : null,
    );
    setErroGeral(null);

    // O foco vai para o primeiro campo com problema, na ordem da tela.
    if (faltaNome) {
      campoNome.current?.focus();
      return;
    }
    if (faltaParte) {
      grupo.current?.querySelector("input")?.focus();
      return;
    }

    const dados = {
      nome: nomeLimpo,
      so_ajudante: soAjudante,
      partes: soAjudante ? [] : [...partes],
    };

    setEnviando(true);
    try {
      const salva = editando
        ? await atualizarPessoa(pessoa.id, { ...dados, ativa: pessoa.ativa })
        : await cadastrarPessoa(dados);

      const recado: RecadoParaALista = {
        aviso: editando ? "Alterações salvas." : `${salva.nome} cadastrada.`,
        destaque: salva.id,
      };
      // Cadastrar volta para a lista, porque o caso comum é cadastrar
      // várias em sequência. Editar volta para de onde se veio -- a
      // página dela, ou a lista, se ela só ajuda.
      //
      // `replace`: o voltar do navegador não deve reabrir o formulário
      // com os dados de antes de salvar.
      navegar(editando ? origem(salva).para : "/irmas", {
        replace: true,
        state: recado,
      });
    } catch (erro) {
      setEnviando(false);
      setErroGeral(mensagemDe(erro));
    }
  }

  async function mudarAtiva(ativa: boolean) {
    if (!pessoa || enviando) return;
    setErroGeral(null);
    setEnviando(true);
    try {
      await atualizarPessoa(pessoa.id, {
        nome: pessoa.nome,
        so_ajudante: pessoa.so_ajudante,
        partes: pessoa.partes,
        ativa,
      });
      const recado: RecadoParaALista = ativa
        ? { aviso: `${pessoa.nome} reativada.`, destaque: pessoa.id }
        : {
            aviso: `${pessoa.nome} desativada. Ela saiu da escala; o histórico continua guardado.`,
          };
      // `replace`: o voltar do navegador não deve reabrir o formulário
      // com os dados de antes de salvar.
      navegar("/irmas", { replace: true, state: recado });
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
            aria-describedby={
              [erroNome && idErroNome, repetido && idRepetido]
                .filter(Boolean)
                .join(" ") || undefined
            }
          />
          {erroNome && (
            <p className={campos.erro} id={idErroNome}>
              {erroNome}
            </p>
          )}
          {repetido && (
            <p className={campos.apoio} id={idRepetido}>
              Já existe uma irmã com este nome. Dá para salvar assim mesmo, se forem
              pessoas diferentes.
            </p>
          )}
        </div>

        <div className={campos.grupo}>
          <Caixa
            marcada={soAjudante}
            aoMudar={alternarSoAjudante}
            descritaPor={idApoioSo}
          >
            Só ajudante
          </Caixa>
          <p className={campos.apoioDaOpcao} id={idApoioSo}>
            Pode ajudar em qualquer parte, e não conduz nenhuma.
          </p>
        </div>

        {/* O grupo sai da tela quando "Só ajudante" está marcado, em vez de
            ficar desabilitado: quatro caixas apagadas parecem defeito, e a
            frase acima já diz por que as partes não se aplicam. */}
        {!soAjudante && (
          <fieldset
            ref={grupo}
            // Sem `aria-invalid` aqui: o `<fieldset>` tem papel de grupo, e
            // grupo não aceita esse atributo -- o leitor de tela o ignora ou
            // o anuncia de um jeito imprevisível. O erro é marcado por
            // classe, para o estilo, e descrito no primeiro checkbox, que é
            // para onde o foco vai.
            className={[
              campos.conjunto,
              grupoVoltou ? campos.aparece : "",
              erroPartes ? campos.conjuntoComErro : "",
            ].join(" ")}
          >
            <legend className={campos.rotulo}>
              Partes que pode fazer como principal
            </legend>
            {tipos.map((tipo, i) => (
              <Caixa
                key={tipo.id}
                marcada={partes.has(tipo.id)}
                aoMudar={(marcada) => alternarParte(tipo.id, marcada)}
                descritaPor={i === 0 && erroPartes ? idErroPartes : undefined}
              >
                {tipo.nome}
              </Caixa>
            ))}
            {erroPartes && (
              <p className={campos.erro} id={idErroPartes}>
                {erroPartes}
              </p>
            )}
          </fieldset>
        )}

        <div className={botoes.acoes}>
          <button
            type="submit"
            className={`${botoes.botao} ${botoes.primario}`}
            aria-busy={enviando || undefined}
          >
            {enviando ? "Salvando…" : editando ? "Salvar alterações" : "Salvar irmã"}
          </button>
          <Link
            to={origem(pessoa).para}
            className={`${botoes.botao} ${botoes.secundario}`}
          >
            Cancelar
          </Link>
        </div>
      </form>

      {editando && (
        <section className={estilo.ativacao} aria-labelledby="titulo-ativacao">
          {pessoa.ativa ? (
            <>
              <h2 id="titulo-ativacao" className={telas.tituloDoCartao}>
                Desativar
              </h2>
              <p className={telas.apoio}>
                Ela sai da escala. O histórico continua guardado e dá para reativar
                depois.
              </p>
              {/* Sem "tem certeza?": desativar se desfaz com um toque.
                  Confirmação para o que é reversível ensina a clicar em
                  "sim" sem ler. */}
              <button
                type="button"
                className={`${botoes.botao} ${botoes.secundario}`}
                onClick={() => void mudarAtiva(false)}
              >
                Desativar {pessoa.nome}
              </button>
            </>
          ) : (
            <>
              <h2 id="titulo-ativacao" className={telas.tituloDoCartao}>
                Reativar
              </h2>
              <p className={telas.apoio}>
                Ela está fora da escala. Reativar a devolve à escala, com o histórico de
                antes.
              </p>
              <button
                type="button"
                className={`${botoes.botao} ${botoes.primario}`}
                onClick={() => void mudarAtiva(true)}
              >
                Reativar {pessoa.nome}
              </button>
            </>
          )}
        </section>
      )}
    </>
  );
}

function mensagemDe(erro: unknown): string {
  if (!(erro instanceof FalhaNaApi)) {
    return "Algo deu errado. Tente de novo.";
  }
  switch (erro.motivo) {
    // O 403 vem tanto de papel sem permissão quanto de token de CSRF
    // vencido. Uma mensagem sobre "esta conta só consulta" seria falsa
    // para o administrador no segundo caso.
    case "sem_permissao":
      return "Não foi possível salvar com esta sessão. Recarregue a página e tente de novo.";
    case "credenciais_invalidas":
      return "A sessão expirou. Entre de novo para salvar.";
    case "nao_encontrada":
      return "Esta irmã não existe mais.";
    case "invalido":
      return "O servidor recusou os dados. Recarregue a página e tente de novo.";
    case "sobrecarregado":
      return "O sistema está ocupado. Tente de novo em instantes.";
    case "rede":
      return "Sem conexão. Verifique a internet e tente de novo.";
    default:
      return "Algo deu errado. Tente de novo.";
  }
}
