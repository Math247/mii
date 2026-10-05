import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  buscarAusentes,
  type Grupo,
  listarPessoas,
  listarTiposDeParte,
  type Pessoa,
  type TipoDeParte,
} from "../api/cliente";
import { hojeLocal, textoDeAusente } from "../ausencias";
import { nomeContem } from "../busca";
import { Aviso } from "../componentes/Aviso";
import { Cabecalho } from "../componentes/Cabecalho";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { abertaA, juntarNomes, TEXTOS } from "../grupos";
import { ordenarPorNome } from "../ordenar";
import estilo from "./Irmas.module.css";
import telas from "./telas.module.css";

/**
 * O que as telas de cadastro e edição deixam para a lista ao voltar para
 * ela: o texto do aviso e, se for o caso, qual linha destacar.
 *
 * Viaja no `state` da navegação, e não num estado global, porque só faz
 * sentido na chegada vinda do salvamento -- não em qualquer visita à
 * lista.
 */
export type RecadoParaALista = {
  aviso: string;
  destaque?: number;
};

type Estado =
  | { nome: "carregando" }
  | { nome: "erro" }
  | { nome: "pronta"; pessoas: Pessoa[]; tipos: TipoDeParte[]; animar: boolean };

/**
 * A lista de irmãs, ou a de irmãos: a mesma tela, com o grupo dizendo
 * quem aparece e com que palavras (ver `grupos.ts`).
 *
 * As ativas vêm em ordem alfabética do português; as desativadas ficam
 * num `<details>` no fim, fora da escala mas ao alcance. Toda linha abre
 * a página da irmã -- também a de quem só ajuda, desde que as ausências
 * passaram a morar lá.
 *
 * Quem está ausente **hoje** ganha a marca "Ausente até 12/10". Hoje, e
 * não uma reunião: a lista é o diretório, e hoje é a única data que ela
 * tem. As ausências vêm de `/api/ausentes`, perguntado na data do
 * aparelho -- e não da fila, que é só das irmãs.
 *
 * Na lista de irmãs, a segunda linha diz o papel ("Só ajudante"); na de
 * irmãos, as partes que ele faz, pelo nome: é o que separa um irmão do
 * outro, e é como o dono os descreve ("só Leitura", "os três").
 *
 * A busca filtra as duas listas enquanto se digita. Ela mora só aqui, no
 * navegador: a lista inteira já chegou, e com algumas dezenas de nomes
 * perguntar à API a cada tecla seria ida e volta pela rede para nada.
 */
export function Irmas({
  podeAlterar,
  grupo = "irma",
}: {
  podeAlterar: boolean;
  grupo?: Grupo;
}) {
  const textos = TEXTOS[grupo];
  const [estado, setEstado] = useState<Estado>({ nome: "carregando" });
  const recado = useRecado();
  const blocoDeErro = useRef<HTMLDivElement>(null);
  const [busca, setBusca] = useState("");
  // Quem está ausente hoje, e até quando. `erro` quando não deu para
  // conferir: a falta de marca precisa querer dizer "conferi".
  const [ausentes, setAusentes] = useState<Map<number, string> | "erro" | null>(null);
  const hoje = hojeLocal();

  useEffect(() => {
    let vale = true;
    buscarAusentes(hoje)
      .then((lista) => {
        if (!vale) return;
        setAusentes(new Map(lista.map((a) => [a.pessoa_id, a.ate])));
      })
      .catch(() => vale && setAusentes("erro"));
    return () => {
      vale = false;
    };
  }, [hoje]);
  const ausenteAte = (id: number) =>
    ausentes instanceof Map ? (ausentes.get(id) ?? null) : null;
  const campoDeBusca = useRef<HTMLInputElement>(null);
  const idBusca = useId();

  // Numera os pedidos da lista. Só a resposta do último vale: em modo
  // estrito o React pede duas vezes na abertura, e o "Tentar de novo" pede
  // uma terceira. Sem isso, o erro atrasado de um pedido antigo chegaria
  // depois da lista do novo e a trocaria por "não foi possível carregar".
  const ultimoPedido = useRef(0);

  const carregar = useCallback(async () => {
    const este = ++ultimoPedido.current;
    setEstado({ nome: "carregando" });
    try {
      // Na lista de irmãos, as partes vêm junto: a linha do irmão diz o
      // nome delas, e a lista sabe se há alguma parte de irmãos para
      // cadastrar. A de irmãs não precisa delas, e não as pede.
      const [todas, tipos] = await Promise.all([
        listarPessoas(),
        grupo === "irmao" ? listarTiposDeParte() : Promise.resolve([]),
      ]);
      if (este !== ultimoPedido.current) return;
      const pessoas = todas.filter((p) => p.grupo === grupo);
      // A lista anima quando os dados chegam no lugar do esqueleto --
      // na abertura e depois de "Tentar de novo". Voltar para a lista já
      // carregada, sem esqueleto, não anima de novo.
      setEstado({ nome: "pronta", pessoas, tipos, animar: true });
    } catch {
      if (este !== ultimoPedido.current) return;
      setEstado({ nome: "erro" });
    }
  }, [grupo]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  // O bloco de erro recebe o foco quando aparece: é a coisa mais
  // importante da tela naquele momento, e quem usa leitor de tela não
  // saberia que ele surgiu.
  useEffect(() => {
    if (estado.nome === "erro") {
      blocoDeErro.current?.focus();
    }
  }, [estado.nome]);

  const ativas =
    estado.nome === "pronta"
      ? ordenarPorNome(estado.pessoas.filter((p) => p.ativa))
      : [];
  const desativadas =
    estado.nome === "pronta"
      ? ordenarPorNome(estado.pessoas.filter((p) => !p.ativa))
      : [];

  const buscando = busca.trim() !== "";
  const ativasVisiveis = ativas.filter((p) => nomeContem(p.nome, busca));
  const desativadasVisiveis = desativadas.filter((p) => nomeContem(p.nome, busca));
  const encontradas = ativasVisiveis.length + desativadasVisiveis.length;
  const tipos = estado.nome === "pronta" ? estado.tipos : [];
  // O estado raro em que nenhuma parte ativa é de irmãos: o formulário do
  // irmão abriria sem caixa nenhuma. Na lista de irmãs, não se aplica.
  const semPartes =
    grupo === "irmao" &&
    estado.nome === "pronta" &&
    !tipos.some((t) => abertaA(t, "irmao"));

  function limparBusca() {
    setBusca("");
    // O botão que recebeu o clique some junto com o "nada encontrado";
    // sem isso, o foco cairia no começo da página.
    campoDeBusca.current?.focus();
  }

  return (
    <>
      {recado && <Aviso texto={recado.aviso} />}

      <Cabecalho
        titulo={textos.titulo}
        apoio={estado.nome === "pronta" ? textos.ativas(ativas.length) : undefined}
      />

      {estado.nome === "pronta" && ausentes === "erro" && (
        <p className={telas.apoio}>Não foi possível conferir quem está ausente hoje.</p>
      )}

      {/* Antes do botão, para ser lido antes. O botão continua lá: controle
          apagado sem motivo parece defeito. É o único link para o Cadastro
          de partes fora do Início, e aqui ele é seguro -- ninguém digitou
          nada ainda. */}
      {podeAlterar && semPartes && (
        <section className={telas.cartao}>
          <h2 className={telas.tituloDoCartao}>Ainda não há partes para irmãos.</h2>
          <p className={telas.apoio}>
            Antes de cadastrar, indique no Cadastro de partes quais partes eles fazem.
          </p>
          <Link to="/partes" className={`${botoes.botao} ${botoes.secundario}`}>
            Abrir o Cadastro de partes
          </Link>
        </section>
      )}

      {podeAlterar && (
        <Link to={textos.novo} className={`${botoes.botao} ${botoes.primario}`}>
          {textos.cadastrar}
        </Link>
      )}

      {estado.nome === "carregando" && <Esqueleto />}

      {estado.nome === "erro" && (
        <div className={estilo.erro} ref={blocoDeErro} tabIndex={-1} role="alert">
          <p className={estilo.textoDoErro}>{textos.naoCarregou}</p>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => void carregar()}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {estado.nome === "pronta" && estado.pessoas.length === 0 && (
        <section className={telas.cartao}>
          <h2 className={telas.tituloDoCartao}>{textos.nenhumaCadastrada}</h2>
          <p className={telas.apoio}>
            {podeAlterar
              ? textos.cadastreAPrimeira
              : "Quando alguém cadastrar, aparecem aqui."}
          </p>
        </section>
      )}

      {estado.nome === "pronta" && estado.pessoas.length > 0 && (
        <div className={campos.grupo}>
          <label className={campos.rotulo} htmlFor={idBusca}>
            {textos.buscar}
          </label>
          <input
            ref={campoDeBusca}
            id={idBusca}
            type="search"
            className={campos.campo}
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            autoComplete="off"
            enterKeyHint="search"
          />
          {/* A região existe desde o começo, vazia: leitor de tela só
              anuncia mudança numa região viva que já estava na página.
              O zero também passa por aqui -- o cartão de "nada
              encontrado" logo abaixo entra calado, e é justamente quando
              a lista some que quem não vê a tela mais precisa saber. */}
          <p className={campos.apoio} aria-live="polite">
            {buscando && textos.encontradas(encontradas)}
          </p>
        </div>
      )}

      {/* "Nada encontrado" não é "nada cadastrado": aqui a saída é
          limpar a busca, não cadastrar. */}
      {buscando && encontradas === 0 && (
        <section className={telas.cartao}>
          <h2 className={telas.tituloDoCartao}>{textos.nenhumaEncontrada}</h2>
          <p className={`${telas.apoio} ${estilo.termoBuscado}`}>
            Nenhum nome tem “{busca.trim()}”.
          </p>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={limparBusca}
          >
            Limpar busca
          </button>
        </section>
      )}

      {ativasVisiveis.length > 0 && (
        <ul className={estilo.lista}>
          {ativasVisiveis.map((pessoa, i) => (
            <Linha
              key={pessoa.id}
              pessoa={pessoa}
              indice={i}
              // Filtrando, as linhas que voltam a aparecer entrariam de
              // novo em cascata a cada tecla. A lista só anima ao chegar.
              animar={estado.nome === "pronta" && estado.animar && !buscando}
              destacar={recado?.destaque === pessoa.id}
              podeAlterar={podeAlterar}
              ausenteAte={ausenteAte(pessoa.id)}
              hoje={hoje}
              tipos={tipos}
            />
          ))}
        </ul>
      )}

      {desativadasVisiveis.length > 0 && (
        <details className={estilo.desativadas}>
          <summary>{textos.mostrarDesativadas(desativadasVisiveis.length)}</summary>
          <ul className={estilo.lista}>
            {desativadasVisiveis.map((pessoa, i) => (
              <Linha
                key={pessoa.id}
                pessoa={pessoa}
                indice={i}
                animar={false}
                destacar={recado?.destaque === pessoa.id}
                podeAlterar={podeAlterar}
                ausenteAte={ausenteAte(pessoa.id)}
                hoje={hoje}
                tipos={tipos}
              />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function Linha({
  pessoa,
  indice,
  animar,
  destacar,
  podeAlterar,
  ausenteAte,
  hoje,
  tipos,
}: {
  ausenteAte: string | null;
  hoje: string;
  tipos: TipoDeParte[];
  pessoa: Pessoa;
  indice: number;
  animar: boolean;
  destacar: boolean;
  podeAlterar: boolean;
}) {
  const textos = TEXTOS[pessoa.grupo];
  // Do irmão, as partes pelo nome, na ordem da lista. "As três partes"
  // deixaria de ser verdade, calado, no dia em que surgir uma quarta.
  const nomesDasPartes = juntarNomes(
    tipos.filter((t) => pessoa.partes.includes(t.id)).map((t) => t.nome),
  );
  const papel =
    pessoa.grupo === "irmao"
      ? // Dirigente do campo pode não fazer parte da Escola.
        nomesDasPartes || (pessoa.dirigente ? "Sem partes da Escola" : "")
      : pessoa.so_ajudante
        ? "Só ajudante"
        : "Principal e ajudante";
  const ausente = ausenteAte
    ? textoDeAusente(ausenteAte, hoje, new Date().getFullYear())
    : null;

  const conteudo = (
    <>
      <span className={estilo.texto}>
        <span className={estilo.nome}>{pessoa.nome}</span>
        <span className={estilo.papel}>{papel}</span>
        {/* Neutra, e não uma severidade: ausência não é regra afrouxada,
            é um fato, como "Desativada". */}
        {pessoa.dirigente && (
          <span className={estilo.etiqueta}>Dirigente do campo</span>
        )}
        {ausente && <span className={estilo.etiqueta}>{ausente}</span>}
        {!pessoa.ativa && <span className={estilo.etiqueta}>{textos.desativada}</span>}
      </span>
      {podeAlterar && (
        <span className={estilo.seta} aria-hidden="true">
          ›
        </span>
      )}
    </>
  );

  // Só as dez primeiras escalonam: com trinta irmãs e 20ms entre elas, a
  // última começaria a entrar depois de meio segundo. O resto entra junto
  // com a décima, e de todo modo está fora da tela.
  const estiloDaLinha = { "--i": Math.min(indice, 9) } as React.CSSProperties;

  return (
    <li className={animar ? estilo.entra : undefined} style={estiloDaLinha}>
      {podeAlterar ? (
        <Link
          to={`${textos.base}/${pessoa.id}`}
          className={`${estilo.linha} ${destacar ? estilo.destaque : ""}`}
          aria-label={[
            pessoa.nome,
            papel.toLowerCase(),
            ausente?.toLowerCase(),
            pessoa.ativa ? null : textos.desativada.toLowerCase(),
            "abrir página",
          ]
            .filter(Boolean)
            .join(", ")}
        >
          {conteudo}
        </Link>
      ) : (
        <div className={estilo.linha}>{conteudo}</div>
      )}
    </li>
  );
}

/** Seis linhas no formato das reais, para a lista não pular quando chegar. */
function Esqueleto() {
  return (
    <>
      <p className={telas.apoio} aria-live="polite">
        Carregando…
      </p>
      <ul className={estilo.lista} aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          // A ordem nunca muda e as linhas não têm identidade: o índice
          // como chave é o certo aqui.
          // biome-ignore lint/suspicious/noArrayIndexKey: linhas fixas e idênticas
          <li key={i} className={`${estilo.linha} ${estilo.esqueleto}`}>
            <span className={estilo.barra} style={{ width: "45%", height: "1.1rem" }} />
            <span className={estilo.barra} style={{ width: "30%" }} />
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Lê o recado deixado pela navegação, uma vez, e o tira do histórico.
 *
 * Tirar é o que impede o aviso de reaparecer num F5 ou ao voltar para
 * esta entrada do histórico: o `state` da navegação sobrevive a isso, e
 * "Irmã Gama cadastrada." aparecendo de novo uma hora depois seria uma
 * mentira. O recado fica guardado no estado do componente, então some
 * do histórico sem sumir da tela.
 *
 * A troca é um `replace` no mesmo caminho: não cria entrada nova no
 * histórico, e a `Estrutura` não a trata como troca de tela.
 */
export function useRecado(): RecadoParaALista | null {
  const local = useLocation();
  const navegar = useNavigate();
  const [recado] = useState(() => (local.state as RecadoParaALista | null) ?? null);

  useEffect(() => {
    if (local.state) {
      navegar(".", { replace: true, state: null });
    }
  }, [local.state, navegar]);

  return recado;
}
