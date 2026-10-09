import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import {
  apagarPessoa,
  atualizarPessoa,
  buscarImpactoDeApagar,
  buscarPessoa,
  cadastrarPessoa,
  FalhaNaApi,
  type Grupo,
  type ImpactoDeApagar,
  listarPessoas,
  listarTiposDeParte,
  type Pessoa,
  type TipoDeParte,
} from "../api/cliente";
import { Cabecalho } from "../componentes/Cabecalho";
import { Caixa } from "../componentes/Caixa";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { abertaA, filasDosIrmaos, juntarNomes, TEXTOS } from "../grupos";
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
 *
 * É também a do irmão (`/irmaos/novo`), pela mesma razão. Ele tem duas
 * coisas a menos -- "Só ajudante", que não existe sem dupla, e o "como
 * principal" da legenda -- e uma caixa **por fila**, e não por parte:
 * "quem faz Discurso faz Explicando" é regra do dono, e a forma da caixa
 * a garante sem aviso nem validação.
 */
export function FormularioIrma({ grupo: grupoDaRota = "irma" }: { grupo?: Grupo }) {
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

  const pessoa = carga.nome === "pronto" ? carga.pessoa : null;
  // Na edição, quem diz o grupo é a pessoa, e não o endereço: o grupo nunca
  // muda, e um endereço de irmã apontando para um irmão não pode mostrar o
  // formulário errado.
  const grupo = pessoa?.grupo ?? grupoDaRota;
  const textos = TEXTOS[grupo];
  const aba =
    pessoaId === null ? textos.cadastrar : `Editar ${textos.singular.toLowerCase()}`;

  // Um irmão aberto pelo endereço de irmã (ou o contrário) vai para o
  // endereço certo: o formulário já seria o dele, mas o menu acenderia a
  // aba errada.
  if (pessoa && pessoa.grupo !== grupoDaRota) {
    return <Navigate to={`${textos.base}/${pessoa.id}/editar`} replace />;
  }

  // O cabeçalho é um só, do carregando ao formulário pronto, e isso é o
  // que segura o foco. A `Estrutura` leva o foco ao `<h1>` assim que a
  // tela monta -- ainda carregando. Se cada estado desenhasse o próprio
  // cabeçalho, o `<h1>` focado seria desmontado quando os dados
  // chegassem, e o foco cairia no nada. Aqui ele só troca de texto
  // ("Editar irmã" vira "Editar Irmã Alfa"), e o elemento continua o
  // mesmo.
  return (
    <>
      <Voltar pessoa={pessoa} grupo={grupo} />
      <Cabecalho titulo={pessoa ? `Editar ${pessoa.nome}` : aba} aba={aba} />

      {carga.nome === "carregando" && <p className={telas.apoio}>Carregando…</p>}

      {carga.nome === "erro" && (
        <section className={telas.cartao}>
          <p className={telas.apoio}>
            {carga.motivo === "nao_encontrada"
              ? `${textos.naoExiste} Pode estar em outro endereço.`
              : "Não foi possível carregar os dados. Verifique a internet e recarregue a página."}
          </p>
        </section>
      )}

      {carga.nome === "pronto" && (
        <Preenchimento
          tipos={carga.tipos.filter((t) => abertaA(t, grupo))}
          outras={carga.outras.filter((p) => p.grupo === grupo)}
          pessoa={carga.pessoa}
          grupo={grupo}
        />
      )}
    </>
  );
}

/**
 * Para onde "voltar" e "cancelar" levam: a página da irmã, na edição; a
 * lista, no cadastro. Desde as ausências (30/09/2026), quem é só ajudante
 * também tem página, e o caminho é o mesmo para todas.
 */
function origem(pessoa: Pessoa | null, grupo: Grupo): { para: string; rotulo: string } {
  const textos = TEXTOS[grupo];
  return pessoa
    ? { para: `${textos.base}/${pessoa.id}`, rotulo: pessoa.nome }
    : { para: textos.base, rotulo: textos.titulo };
}

function Voltar({ pessoa, grupo }: { pessoa: Pessoa | null; grupo: Grupo }) {
  const { para, rotulo } = origem(pessoa, grupo);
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
  grupo: grupoDaPessoa,
}: {
  /** Só as partes ativas do grupo: as outras não são do formulário. */
  tipos: TipoDeParte[];
  outras: Pessoa[];
  pessoa: Pessoa | null;
  grupo: Grupo;
}) {
  const navegar = useNavigate();
  const editando = pessoa !== null;
  const textos = TEXTOS[grupoDaPessoa];
  const irmao = grupoDaPessoa === "irmao";
  const filas = irmao ? filasDosIrmaos(tipos) : [];

  const [nome, setNome] = useState(pessoa?.nome ?? "");
  const [soAjudante, setSoAjudante] = useState(pessoa?.so_ajudante ?? false);
  // Dirigente do campo (só irmão): pode não fazer nenhuma parte da Escola.
  const [dirigente, setDirigente] = useState(pessoa?.dirigente ?? false);
  // Superintendente de circuito (só irmão, e só um): pode não fazer parte da Escola.
  const [superintendente, setSuperintendente] = useState(
    pessoa?.superintendente ?? false,
  );
  // Ancião (só irmão, e pode haver vários): só a marca, sem parte nem fila.
  const [anciao, setAnciao] = useState(pessoa?.anciao ?? false);
  // As partes marcadas ficam guardadas mesmo quando "Só ajudante" as
  // esconde: se a pessoa desmarcar, as caixas voltam como estavam.
  const [partes, setPartes] = useState<Set<number>>(new Set(pessoa?.partes ?? []));
  const [grupoVoltou, setGrupoVoltou] = useState(false);
  const [desativadaAoCadastrar, setDesativadaAoCadastrar] = useState(false);

  const [erroNome, setErroNome] = useState<string | null>(null);
  const [erroPartes, setErroPartes] = useState<string | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // O que vai junto, mostrado na confirmação de apagar. Vazio: não está confirmando.
  const [impacto, setImpacto] = useState<ImpactoDeApagar | null>(null);

  const campoNome = useRef<HTMLInputElement>(null);
  const grupo = useRef<HTMLFieldSetElement>(null);
  const blocoErro = useRef<HTMLParagraphElement>(null);

  const idNome = useId();
  const idErroNome = useId();
  const idRepetido = useId();
  const idErroPartes = useId();
  const idApoioSo = useId();
  const idApoioDasPartes = useId();
  const idApoioDaFila = useId();
  const idApoioDesativada = useId();
  const idApoioDirigente = useId();
  const idApoioSuperintendente = useId();
  const idApoioAnciao = useId();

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

  // Uma caixa marca a fila inteira: é ela que diz "quem faz uma faz a
  // outra".
  function alternarFila(ids: number[], marcada: boolean) {
    setPartes((antes) => {
      const depois = new Set(antes);
      for (const tipoId of ids) {
        if (marcada) depois.add(tipoId);
        else depois.delete(tipoId);
      }
      return depois;
    });
  }

  function alternarSoAjudante(marcada: boolean) {
    setSoAjudante(marcada);
    setGrupoVoltou(!marcada);
    if (marcada) setErroPartes(null);
  }

  function alternarDesativada(marcada: boolean) {
    setDesativadaAoCadastrar(marcada);
    setGrupoVoltou(!marcada);
    if (marcada) setErroPartes(null);
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;

    const nomeLimpo = nome.trim();
    const faltaNome = nomeLimpo === "";
    const faltaParte =
      (editando ? pessoa.ativa : !desativadaAoCadastrar) &&
      !soAjudante &&
      !dirigente &&
      !superintendente &&
      !anciao &&
      partes.size === 0;

    setErroNome(faltaNome ? "Informe o nome." : null);
    setErroPartes(
      faltaParte
        ? irmao
          ? "Marque pelo menos uma parte, ou marque Dirigente do campo, Superintendente de circuito ou Ancião."
          : "Marque pelo menos uma parte, ou marque Só ajudante."
        : null,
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
      so_ajudante: !editando && desativadaAoCadastrar ? false : soAjudante,
      partes: (!editando && desativadaAoCadastrar) || soAjudante ? [] : [...partes],
      ...(irmao ? { dirigente, superintendente, anciao } : {}),
    };

    setEnviando(true);
    try {
      const salva = editando
        ? await atualizarPessoa(pessoa.id, { ...dados, ativa: pessoa.ativa })
        : await cadastrarPessoa({
            ...dados,
            grupo: grupoDaPessoa,
            ...(desativadaAoCadastrar ? { ativa: false } : {}),
          });

      const recado: RecadoParaALista = {
        aviso: editando
          ? "Alterações salvas."
          : desativadaAoCadastrar
            ? irmao
              ? `${salva.nome} cadastrado fora da escala.`
              : `${salva.nome} cadastrada fora da escala.`
            : textos.cadastrada(salva.nome),
        destaque: salva.id,
      };
      // Cadastrar volta para a lista, porque o caso comum é cadastrar
      // várias em sequência. Editar volta para de onde se veio -- a
      // página dela.
      //
      // `replace`: o voltar do navegador não deve reabrir o formulário
      // com os dados de antes de salvar.
      navegar(editando ? origem(salva, grupoDaPessoa).para : textos.base, {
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

    const nomeLimpo = nome.trim() || pessoa.nome;

    if (
      ativa &&
      !soAjudante &&
      !dirigente &&
      !superintendente &&
      !anciao &&
      partes.size === 0
    ) {
      setErroPartes(
        irmao
          ? "Marque pelo menos uma parte para reativar."
          : "Marque pelo menos uma parte, ou marque Só ajudante, para reativar.",
      );
      grupo.current?.querySelector("input")?.focus();
      return;
    }

    setEnviando(true);
    try {
      await atualizarPessoa(pessoa.id, {
        nome: nomeLimpo,
        so_ajudante: soAjudante,
        partes: soAjudante ? [] : [...partes],
        ...(irmao ? { dirigente, superintendente, anciao } : {}),
        ativa,
      });
      const recado: RecadoParaALista = ativa
        ? {
            aviso: `${pessoa.nome} ${irmao ? "reativado" : "reativada"}.`,
            destaque: pessoa.id,
          }
        : {
            aviso: irmao
              ? `${pessoa.nome} desativado. Ele saiu da escala; o histórico continua guardado.`
              : `${pessoa.nome} desativada. Ela saiu da escala; o histórico continua guardado.`,
          };
      // `replace`: o voltar do navegador não deve reabrir o formulário
      // com os dados de antes de salvar.
      navegar(textos.base, { replace: true, state: recado });
    } catch (erro) {
      setEnviando(false);
      setErroGeral(mensagemDe(erro));
    }
  }

  /** Pergunta ao servidor o que vai junto, e só então pede a confirmação. */
  async function pedirConfirmacaoDeApagar() {
    if (!pessoa || enviando) return;
    setErroGeral(null);
    setEnviando(true);
    try {
      setImpacto(await buscarImpactoDeApagar(pessoa.id));
    } catch (erro) {
      setErroGeral(mensagemDe(erro));
    } finally {
      setEnviando(false);
    }
  }

  async function apagar() {
    if (!pessoa || enviando) return;
    setErroGeral(null);
    setEnviando(true);
    try {
      await apagarPessoa(pessoa.id);
      const recado: RecadoParaALista = {
        aviso: `${pessoa.nome} ${irmao ? "apagado" : "apagada"}, com tudo o que era ${irmao ? "dele" : "dela"}.`,
      };
      navegar(textos.base, { replace: true, state: recado });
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
              Já existe {irmao ? "um irmão" : "uma irmã"} com este nome. Dá para salvar
              assim mesmo, se forem pessoas diferentes.
            </p>
          )}
        </div>

        {!editando && (
          <div className={campos.grupo}>
            <Caixa
              marcada={desativadaAoCadastrar}
              aoMudar={alternarDesativada}
              descritaPor={idApoioDesativada}
            >
              {irmao ? "Cadastrar como desativado" : "Cadastrar como desativada"}
            </Caixa>
            <p className={campos.apoioDaOpcao} id={idApoioDesativada}>
              {irmao
                ? "Ele entra no sistema fora da escala. As partes são definidas quando for ativado."
                : "Ela entra no sistema fora da escala. As partes são definidas quando for ativada."}
            </p>
          </div>
        )}

        {irmao && (
          <div className={campos.grupo}>
            <Caixa
              marcada={dirigente}
              aoMudar={setDirigente}
              descritaPor={idApoioDirigente}
            >
              Dirigente do campo
            </Caixa>
            <p className={campos.apoioDaOpcao} id={idApoioDirigente}>
              Dirige o campo de pregação. Não precisa fazer parte da Escola: se for só
              dirigente, deixe as partes em branco.
            </p>
          </div>
        )}

        {irmao && (
          <div className={campos.grupo}>
            <Caixa
              marcada={superintendente}
              aoMudar={setSuperintendente}
              descritaPor={idApoioSuperintendente}
            >
              Superintendente de circuito
            </Caixa>
            <p className={campos.apoioDaOpcao} id={idApoioSuperintendente}>
              Só um irmão é o superintendente: marcar este tira a marca do atual. Ele
              dirige tudo na semana da visita, e não precisa fazer parte da Escola.
            </p>
          </div>
        )}

        {irmao && (
          <div className={campos.grupo}>
            <Caixa marcada={anciao} aoMudar={setAnciao} descritaPor={idApoioAnciao}>
              Ancião
            </Caixa>
            <p className={campos.apoioDaOpcao} id={idApoioAnciao}>
              É só o cargo: pode haver vários, e o irmão não faz parte da Escola nem
              entra em escala. Salve com esta marca e as partes em branco.
            </p>
          </div>
        )}

        {!desativadaAoCadastrar && !irmao && (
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
        )}

        {/* O grupo sai da tela quando "Só ajudante" ou "Cadastrar como desativada"
            está marcado, em vez de ficar desabilitado: quatro caixas apagadas
            parecem defeito, e a frase da opção já diz por que as partes não se
            aplicam. */}
        {!desativadaAoCadastrar && !soAjudante && (
          <fieldset
            ref={grupo}
            aria-describedby={idApoioDasPartes}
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
              {irmao ? "Partes que pode fazer" : "Partes que pode fazer como principal"}
            </legend>
            {irmao
              ? filas.map((fila, i) => {
                  const ids = fila.partes.map((t) => t.id);
                  const juntas = ids.length > 1;
                  return (
                    <div key={fila.fila}>
                      <Caixa
                        marcada={ids.every((t) => partes.has(t))}
                        aoMudar={(marcada) => alternarFila(ids, marcada)}
                        descritaPor={
                          [
                            i === 0 && erroPartes && idErroPartes,
                            juntas && `${idApoioDaFila}-${fila.fila}`,
                          ]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                      >
                        {juntarNomes(fila.partes.map((t) => t.nome))}
                      </Caixa>
                      {juntas && (
                        <p
                          className={campos.apoioDaOpcao}
                          id={`${idApoioDaFila}-${fila.fila}`}
                        >
                          {ids.length === 2
                            ? "As duas andam juntas: quem faz uma faz a outra."
                            : "Andam juntas: quem faz uma faz as outras."}
                        </p>
                      )}
                    </div>
                  );
                })
              : tipos.map((tipo, i) => (
                  <Caixa
                    key={tipo.id}
                    marcada={partes.has(tipo.id)}
                    aoMudar={(marcada) => alternarParte(tipo.id, marcada)}
                    descritaPor={i === 0 && erroPartes ? idErroPartes : undefined}
                  >
                    {tipo.nome}
                  </Caixa>
                ))}
            {/* Sem partes de irmãos, o grupo diz por quê e leva até onde
                se resolve. O link custa o nome digitado, mas sem partes o
                formulário não pode ser salvo de qualquer jeito. */}
            {irmao && filas.length === 0 && (
              <>
                <p className={campos.apoio}>
                  Nenhuma parte está cadastrada para irmãos ainda.
                </p>
                <Link to="/partes" className={`${botoes.botao} ${botoes.secundario}`}>
                  Abrir o Cadastro de partes
                </Link>
              </>
            )}
            {erroPartes && (
              <p className={campos.erro} id={idErroPartes}>
                {erroPartes}
              </p>
            )}
            {/* Em texto, e não em link: um link aqui perderia o que já foi
                digitado. */}
            <p className={campos.apoio} id={idApoioDasPartes}>
              {irmao && "Ele faz cada parte sozinho. "}
              Falta uma parte? Ela se cadastra no Cadastro de partes.
            </p>
          </fieldset>
        )}

        <div className={botoes.acoes}>
          <button
            type="submit"
            className={`${botoes.botao} ${botoes.primario}`}
            aria-busy={enviando || undefined}
          >
            {enviando
              ? "Salvando…"
              : editando
                ? "Salvar alterações"
                : `Salvar ${textos.singular.toLowerCase()}`}
          </button>
          <Link
            to={origem(pessoa, grupoDaPessoa).para}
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
              <p className={telas.apoio}>{textos.sai}</p>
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
                {irmao
                  ? "Ele está fora da escala. Reativar o devolve à escala, com o histórico de antes."
                  : "Ela está fora da escala. Reativar a devolve à escala, com o histórico de antes."}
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

      {editando && (
        <section className={estilo.ativacao} aria-labelledby="titulo-apagar">
          <h2 id="titulo-apagar" className={telas.tituloDoCartao}>
            Apagar
          </h2>
          {impacto === null ? (
            <>
              <p className={telas.apoio}>
                Apagar tira {irmao ? "o irmão" : "a irmã"} do Mii de vez, com tudo o que
                é {irmao ? "dele" : "dela"}. Desativar mantém o histórico; apagar não.
                Não dá para desfazer.
              </p>
              <button
                type="button"
                className={`${botoes.botao} ${botoes.perigo}`}
                disabled={enviando}
                onClick={() => void pedirConfirmacaoDeApagar()}
              >
                Apagar {pessoa.nome}
              </button>
            </>
          ) : impacto.tem_conta ? (
            // A conta de acesso não vai junto (ADR 0017): apagar a pessoa
            // tiraria o acesso de alguém sem querer. O servidor também recusa.
            <div role="alertdialog" aria-labelledby="titulo-confirmar-apagar">
              <p id="titulo-confirmar-apagar" className={telas.tituloDoCartao}>
                {pessoa.nome} tem conta no Mii
              </p>
              <p className={telas.apoio}>
                Quem tem conta não se apaga. Para {irmao ? "tirá-lo" : "tirá-la"} da
                escala, desative o cadastro aqui em cima; para tirar o acesso, desative
                a conta em Usuários.
              </p>
              <div className={botoes.acoes}>
                <button
                  type="button"
                  className={`${botoes.botao} ${botoes.secundario}`}
                  onClick={() => setImpacto(null)}
                >
                  Voltar
                </button>
              </div>
            </div>
          ) : (
            <div role="alertdialog" aria-labelledby="titulo-confirmar-apagar">
              <p id="titulo-confirmar-apagar" className={telas.tituloDoCartao}>
                Apagar {pessoa.nome} de vez?
              </p>
              <p className={telas.apoio}>
                {resumoDoImpacto(impacto)} Não dá para desfazer.
              </p>
              <div className={botoes.acoes}>
                <button
                  type="button"
                  className={`${botoes.botao} ${botoes.perigoForte}`}
                  disabled={enviando}
                  onClick={() => void apagar()}
                >
                  Sim, apagar {pessoa.nome}
                </button>
                <button
                  type="button"
                  className={`${botoes.botao} ${botoes.secundario}`}
                  disabled={enviando}
                  onClick={() => setImpacto(null)}
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}

/** O que vai junto, em palavras, só com o que existe. */
function resumoDoImpacto(i: ImpactoDeApagar): string {
  const itens = [
    i.partes > 0
      ? `${i.partes} ${i.partes === 1 ? "parte" : "partes"} do histórico (a parte inteira sai, inclusive a da dupla)`
      : null,
    i.ausencias > 0
      ? `${i.ausencias} ${i.ausencias === 1 ? "ausência" : "ausências"}`
      : null,
    i.territorios_feitos > 0
      ? `${i.territorios_feitos} ${i.territorios_feitos === 1 ? "território feito" : "territórios feitos"} no campo`
      : null,
    i.dias_de_campo > 0
      ? `a marca de dirigente fixo em ${i.dias_de_campo} ${i.dias_de_campo === 1 ? "dia" : "dias"} de campo`
      : null,
  ].filter((x): x is string => x !== null);
  if (itens.length === 0)
    return "Não há histórico, ausência nem campo ligados ao cadastro.";
  return `Vão junto: ${itens.join("; ")}.`;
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
      return "Esta pessoa não existe mais.";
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
