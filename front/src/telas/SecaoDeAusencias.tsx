import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import {
  type Ausencia,
  apagarAusencia,
  criarAusencia,
  FalhaNaApi,
  listarAusencias,
} from "../api/cliente";
import { emAndamento, periodo, separarAusencias, sobreposta } from "../ausencias";
import { BotaoOcupavel } from "../componentes/BotaoOcupavel";
import { IconeDeAlerta } from "../componentes/IconeDeAlerta";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import pagina from "./PaginaIrma.module.css";
import estilo from "./SecaoDeAusencias.module.css";

type Carga =
  | { nome: "carregando" }
  | { nome: "erro" }
  | { nome: "pronta"; lista: Ausencia[] };

/** O pedido no ar: salvar a nova, ou remover uma (pelo id). */
type Pedido = "salvar" | number | null;

const ESPERA_MINIMA = 300;

// O mesmo intervalo que a API aceita: recusa, já no seletor, um ano
// digitado errado (9999 no lugar de 2026).
const PRIMEIRA_DATA = "2000-01-01";
const ULTIMA_DATA = "2100-12-31";
const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

/**
 * As ausências de uma irmã, na página dela.
 *
 * Cada ausência se grava na hora, sozinha: a página não é formulário, e
 * não há "salvar a página". Não há editar: uma ausência são duas datas, e
 * trocá-la é remover e acrescentar de novo.
 *
 * A seção não segura a página: ela pede as ausências por conta própria, e
 * se falhar, o resto da página continua lá.
 */
export function SecaoDeAusencias({
  pessoaId,
  podeAlterar,
  hoje,
  anoAtual,
  aoMudar,
  irmao = false,
}: {
  pessoaId: number;
  /**
   * A frase do efeito ("o Mii não a sugere") só vale para irmã: para irmão,
   * ela só será verdade quando houver sugestão para ele (Parte 22).
   * Prometer um efeito que não acontece ensinaria a desconfiar das outras
   * frases.
   */
  irmao?: boolean;
  podeAlterar: boolean;
  hoje: string;
  anoAtual: number;
  /** Avisa a página, para a marca de "ausente" do cabeçalho acompanhar. */
  aoMudar: (lista: Ausencia[]) => void;
}) {
  const [carga, setCarga] = useState<Carga>({ nome: "carregando" });
  const [aberto, setAberto] = useState(false);
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [erros, setErros] = useState<{ inicio?: string; fim?: string }>({});
  const [erroDoFormulario, setErroDoFormulario] = useState<string | null>(null);
  const [erroAoRemover, setErroAoRemover] = useState<{
    id: number;
    texto: string;
  } | null>(null);
  const [pedido, setPedido] = useState<Pedido>(null);
  const [confirmacao, setConfirmacao] = useState<{ texto: string; vez: number } | null>(
    null,
  );
  const [recemSalva, setRecemSalva] = useState<number | null>(null);
  const [focoPara, setFocoPara] = useState<{
    alvo: "titulo" | "acrescentar" | "primeiro" | "erro";
    vez: number;
  } | null>(null);

  const id = useId();
  const titulo = useRef<HTMLHeadingElement>(null);
  const acrescentar = useRef<HTMLButtonElement>(null);
  const primeiroDia = useRef<HTMLInputElement>(null);
  const blocoDeErro = useRef<HTMLParagraphElement>(null);
  const tentou = useRef(false);

  const carregar = useCallback(async () => {
    setCarga({ nome: "carregando" });
    try {
      const lista = await listarAusencias(pessoaId);
      setCarga({ nome: "pronta", lista });
      aoMudar(lista);
      if (tentou.current) {
        tentou.current = false;
        // O setter, e não `focar`: ele é estável, e o `carregar` não precisa
        // ser refeito a cada desenho.
        setFocoPara((antes) => ({ alvo: "titulo", vez: (antes?.vez ?? 0) + 1 }));
      }
    } catch {
      setCarga({ nome: "erro" });
    }
  }, [pessoaId, aoMudar]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (!focoPara) return;
    const elemento = {
      titulo: titulo.current,
      acrescentar: acrescentar.current,
      primeiro: primeiroDia.current,
      erro: blocoDeErro.current,
    }[focoPara.alvo];
    elemento?.focus();
  }, [focoPara]);

  function focar(alvo: "titulo" | "acrescentar" | "primeiro" | "erro") {
    setFocoPara((antes) => ({ alvo, vez: (antes?.vez ?? 0) + 1 }));
  }

  function confirmar(texto: string) {
    setConfirmacao((antes) => ({ texto, vez: (antes?.vez ?? 0) + 1 }));
  }

  function mudarLista(lista: Ausencia[]) {
    setCarga({ nome: "pronta", lista });
    aoMudar(lista);
  }

  function abrir() {
    setAberto(true);
    setInicio("");
    setFim("");
    setErros({});
    setErroDoFormulario(null);
    focar("primeiro");
  }

  function fechar() {
    setAberto(false);
    setErros({});
    setErroDoFormulario(null);
    focar("acrescentar");
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (pedido !== null || carga.nome !== "pronta") return;
    const novos: { inicio?: string; fim?: string } = {};
    if (!inicio) novos.inicio = "Informe o primeiro dia.";
    if (!fim) novos.fim = "Informe o último dia. Se for um dia só, repita o primeiro.";
    // Um erro, e não um aviso: um período que termina antes de começar não
    // é uma escolha do dono, é um dado que não existe.
    else if (inicio && fim < inicio)
      novos.fim = "O último dia não pode vir antes do primeiro.";
    setErros(novos);
    setErroDoFormulario(null);
    if (novos.inicio || novos.fim) {
      // O campo com problema recebe o foco pelo `id`, que é o do rótulo.
      document.getElementById(novos.inicio ? `${id}-inicio` : `${id}-fim`)?.focus();
      return;
    }

    setPedido("salvar");
    try {
      const [nova] = await Promise.all([
        criarAusencia(pessoaId, inicio, fim),
        esperar(ESPERA_MINIMA),
      ]);
      mudarLista([...carga.lista, nova]);
      setRecemSalva(nova.id);
      setAberto(false);
      confirmar(`Ausência de ${periodo(nova, anoAtual)} acrescentada.`);
      // Marcar duas viagens seguidas custa um toque.
      focar("acrescentar");
    } catch (erro) {
      // As datas digitadas ficam: perder o que foi escrito por causa de
      // uma rede que falhou seria punir quem não errou.
      setErroDoFormulario(mensagemAoSalvar(erro, irmao));
      focar("erro");
    } finally {
      setPedido(null);
    }
  }

  async function remover(ausencia: Ausencia) {
    if (pedido !== null || carga.nome !== "pronta") return;
    setErroAoRemover(null);
    setPedido(ausencia.id);
    const texto = periodo(ausencia, anoAtual);
    try {
      await Promise.all([
        apagarAusencia(pessoaId, ausencia.id),
        esperar(ESPERA_MINIMA),
      ]);
      mudarLista(carga.lista.filter((a) => a.id !== ausencia.id));
      confirmar(`Ausência de ${texto} removida.`);
      // A linha que tinha o foco sumiu. O foco vai ao título, e não ao
      // Remover seguinte: seria convidar o segundo toque a apagar outra.
      focar("titulo");
    } catch (erro) {
      if (erro instanceof FalhaNaApi && erro.motivo === "nao_encontrada") {
        // Outra sessão já a removeu: para quem tocou, deu certo.
        mudarLista(carga.lista.filter((a) => a.id !== ausencia.id));
        confirmar("Esta ausência já tinha sido removida.");
        focar("titulo");
      } else {
        setErroAoRemover({
          id: ausencia.id,
          texto: `Não foi possível remover a ausência de ${texto}. ${segundaFrase(erro)}`,
        });
      }
    } finally {
      setPedido(null);
    }
  }

  const lista = carga.nome === "pronta" ? carga.lista : [];
  const { vigentes, passadas } = separarAusencias(lista, hoje);
  const jaCobre =
    inicio && fim && fim >= inicio ? sobreposta(lista, inicio, fim) : null;

  function linha(ausencia: Ausencia) {
    const texto = periodo(ausencia, anoAtual);
    const erro = erroAoRemover?.id === ausencia.id ? erroAoRemover.texto : null;
    const idDoErro = `${id}-erro-${ausencia.id}`;
    return (
      <li
        key={ausencia.id}
        className={`${estilo.linha} ${recemSalva === ausencia.id ? estilo.destaque : ""}`}
      >
        <div className={estilo.cabecaDaLinha}>
          <span className={estilo.periodo}>
            {texto}
            {emAndamento(ausencia, hoje) && (
              <span className={pagina.etiqueta}>Em andamento</span>
            )}
          </span>
          {podeAlterar && (
            <BotaoOcupavel
              rotulo="Remover"
              paraLeitor={`a ausência de ${texto}`}
              rotuloOcupado="Removendo…"
              ocupado={pedido === ausencia.id}
              inerte={pedido !== null}
              aoTocar={() => void remover(ausencia)}
              descricao={erro ? idDoErro : undefined}
              className={estilo.remover}
            />
          )}
        </div>
        {erro && (
          <p id={idDoErro} className={estilo.erro}>
            <IconeDeAlerta className={estilo.iconeDoErro} />
            {erro}
          </p>
        )}
      </li>
    );
  }

  return (
    <section className={pagina.secao} aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`} ref={titulo} className={pagina.titulo} tabIndex={-1}>
        Ausências
      </h2>

      {/* Existe sempre, vazia até o primeiro gesto: uma região que nasce
          com o texto costuma não ser lida. */}
      <p role="status" className={estilo.confirmacao}>
        {confirmacao && (
          <span key={confirmacao.vez}>
            <span aria-hidden="true" className={estilo.visto}>
              ✓{" "}
            </span>
            {confirmacao.texto}
          </span>
        )}
      </p>

      {carga.nome === "carregando" && (
        <div aria-busy="true">
          <p className={pagina.paraLeitor}>Carregando as ausências…</p>
          <div className={estilo.esqueleto} aria-hidden="true" />
          <div className={estilo.esqueleto} aria-hidden="true" />
        </div>
      )}

      {carga.nome === "erro" && (
        // Sem role="alert" e sem roubar o foco: a tela é a página inteira,
        // e o resto dela funciona.
        <div className={estilo.blocoDeErro}>
          <p className={estilo.textoDoErro}>
            <IconeDeAlerta className={estilo.iconeDoErro} />
            Não foi possível carregar as ausências.
          </p>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => {
              tentou.current = true;
              void carregar();
            }}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {carga.nome === "pronta" && (
        <>
          {vigentes.length === 0 && (
            <>
              <p className={pagina.texto}>Nenhuma ausência marcada.</p>
              {podeAlterar && (
                <p className={campos.apoio}>
                  {irmao
                    ? "Marque aqui os dias em que ele não pode fazer parte. Nesses dias, o Mii avisa se ele for escolhido."
                    : "Marque aqui os dias em que ela não pode fazer parte. Nesses dias, o Mii não a sugere."}
                </p>
              )}
            </>
          )}

          {vigentes.length > 0 && (
            // biome-ignore lint/a11y/noRedundantRoles: o Safari tira a semântica de lista de quem tem list-style: none
            <ul role="list" className={estilo.lista}>
              {vigentes.map(linha)}
            </ul>
          )}

          {passadas.length > 0 && (
            <details className={estilo.passadas}>
              <summary>Ausências passadas ({passadas.length})</summary>
              {/* biome-ignore lint/a11y/noRedundantRoles: o Safari tira a semântica de lista de quem tem list-style: none */}
              <ul role="list" className={estilo.lista}>
                {passadas.map(linha)}
              </ul>
            </details>
          )}

          {podeAlterar && !aberto && (
            <button
              ref={acrescentar}
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              aria-disabled={pedido !== null || undefined}
              onClick={() => pedido === null && abrir()}
            >
              Acrescentar ausência
            </button>
          )}

          {podeAlterar && aberto && (
            <form className={estilo.formulario} onSubmit={salvar} noValidate>
              <div className={campos.grupo}>
                <label className={campos.rotulo} htmlFor={`${id}-inicio`}>
                  Primeiro dia
                </label>
                <input
                  ref={primeiroDia}
                  id={`${id}-inicio`}
                  type="date"
                  className={`${campos.campo} ${estilo.data}`}
                  value={inicio}
                  min={PRIMEIRA_DATA}
                  max={ULTIMA_DATA}
                  onChange={(e) => setInicio(e.target.value)}
                  aria-invalid={erros.inicio ? true : undefined}
                  aria-describedby={erros.inicio ? `${id}-erro-inicio` : undefined}
                />
                {erros.inicio && (
                  <p className={campos.erro} id={`${id}-erro-inicio`}>
                    {erros.inicio}
                  </p>
                )}
              </div>

              <div className={campos.grupo}>
                <label className={campos.rotulo} htmlFor={`${id}-fim`}>
                  Último dia
                </label>
                <input
                  id={`${id}-fim`}
                  type="date"
                  className={`${campos.campo} ${estilo.data}`}
                  value={fim}
                  // O seletor abre no mês do primeiro dia, e não em hoje.
                  min={inicio || PRIMEIRA_DATA}
                  max={ULTIMA_DATA}
                  onChange={(e) => setFim(e.target.value)}
                  aria-invalid={erros.fim ? true : undefined}
                  aria-describedby={[
                    erros.fim && `${id}-erro-fim`,
                    jaCobre && `${id}-sobreposta`,
                    `${id}-apoio`,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                />
                {erros.fim && (
                  <p className={campos.erro} id={`${id}-erro-fim`}>
                    {erros.fim}
                  </p>
                )}
                {/* Sobrepor não faz mal -- ausente é ausente --, mas quase
                    sempre é sinal de que a de antes passou despercebida. */}
                {jaCobre && (
                  <p className={campos.apoio} id={`${id}-sobreposta`}>
                    Já existe uma ausência de {periodo(jaCobre, anoAtual)} que cobre
                    parte destes dias. Dá para salvar assim mesmo.
                  </p>
                )}
                <p className={campos.apoio} id={`${id}-apoio`}>
                  {irmao
                    ? "Os dois dias contam. Nesse período, o Mii avisa se ele for escolhido. Não é preciso dizer o motivo."
                    : "Os dois dias contam. Nesse período, o Mii não a sugere. Não é preciso dizer o motivo."}
                </p>
              </div>

              {erroDoFormulario && (
                <p ref={blocoDeErro} className={estilo.erro} tabIndex={-1}>
                  <IconeDeAlerta className={estilo.iconeDoErro} />
                  {erroDoFormulario}
                </p>
              )}

              <div className={botoes.acoes}>
                <button
                  type="submit"
                  className={`${botoes.botao} ${botoes.primario}`}
                  aria-busy={pedido === "salvar" || undefined}
                >
                  {pedido === "salvar" ? "Salvando…" : "Salvar ausência"}
                </button>
                <button
                  type="button"
                  className={`${botoes.botao} ${botoes.secundario}`}
                  onClick={fechar}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}

function mensagemAoSalvar(erro: unknown, irmao: boolean): string {
  const motivo = erro instanceof FalhaNaApi ? erro.motivo : null;
  switch (motivo) {
    case "rede":
      return "Sem conexão, e a ausência não foi salva. Verifique a internet e tente de novo.";
    case "credenciais_invalidas":
      return "A sessão expirou, e a ausência não foi salva. Entre de novo para continuar.";
    case "sem_permissao":
      return "Não foi possível salvar com esta sessão. Recarregue a página e tente de novo.";
    case "nao_encontrada":
      return irmao ? "Este irmão não existe mais." : "Esta irmã não existe mais.";
    case "sobrecarregado":
      return "O sistema está ocupado. Tente de novo em instantes.";
    case "invalido":
      return "O servidor recusou as datas. Confira os dois dias e tente de novo.";
    default:
      return "Algo deu errado, e a ausência não foi salva. Tente de novo.";
  }
}

/** A segunda frase do erro ao remover, conforme a causa. */
function segundaFrase(erro: unknown): string {
  const motivo = erro instanceof FalhaNaApi ? erro.motivo : null;
  switch (motivo) {
    case "rede":
      return "Verifique a internet e tente de novo.";
    case "credenciais_invalidas":
      return "A sessão expirou. Entre de novo para continuar.";
    case "sem_permissao":
      return "Recarregue a página e tente de novo.";
    case "sobrecarregado":
      return "O sistema está ocupado. Tente de novo em instantes.";
    default:
      return "Tente de novo.";
  }
}
