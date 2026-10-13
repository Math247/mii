import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  type Atribuicao,
  atribuirTerritorio,
  buscarPropostas,
  type DaEscala,
  type DiaDoCampo,
  type Dirigente,
  type EstadoDoCampo,
  type PropostaDaSaida,
  type Saida,
  type Territorio,
} from "../api/cliente";
import { fraseDoRelato } from "../componentes/EnqueteDoDia";
import { IconeDeAtencao, IconeDeLapis } from "../componentes/IconesDaEtiqueta";
import { NotaDoTerritorio } from "../componentes/NotaDoTerritorio";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { somarDias } from "../eventos";
import { aceita, chaveDoLugar, type Lugar, lugaresDoDia, nomeDoLugar } from "../saidas";
import estilo from "./SemanaDoCampo.module.css";
import telas from "./telas.module.css";
import { AVISOS, DIAS } from "./useCampo";
import { daEscala } from "./useEscala";

type Motivo = PropostaDaSaida["motivo"];

/** O que o dono vê no lugar antes de salvar: o que o Mii propôs ou o que ele escolheu. */
type Rascunho = {
  saidaId: number;
  territorioId: number;
  origem: "proposto" | "escolhido";
  motivo?: Motivo;
};

const TEXTO_DO_MOTIVO: Record<Motivo, string> = {
  fila: "o feito há mais tempo",
  sem_livre: "",
  sem_permitidos: "",
};

type Props = {
  /** A segunda-feira da semana mostrada: dela saem as datas de cada dia. */
  segunda: string;
  territorios: Territorio[];
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  saidas: Saida[];
  campo: EstadoDoCampo | null;
  /** A escala da semana: quem dirige e a casa de cada lugar (Calendário). */
  escala: DaEscala[];
  podeAlterar: boolean;
  /** A semana já foi fechada: nada com data nela se altera (só a nota, que não tem data). */
  semanaFechada?: boolean;
  /** Recarrega o campo depois de gravar. */
  recarregar: () => Promise<void>;
  anunciar: (mensagem: string) => void;
  falhar: (mensagem: string) => void;
  /**
   * Pedido para preencher a semana sozinha (depois de Fechar a semana): `id` muda a
   * cada pedido, `excluidos` são os territórios que voltaram para a fila e não
   * devem ser propostos de volta, e `resumo` é a frase do fechamento, que vai na frente
   * do aviso do Preencher.
   */
  pedidoDePreencher?: { id: number; excluidos: number[]; resumo: string } | null;
  /** A escala desta semana já chegou: a casa do domingo vem dela. */
  escalaPronta?: boolean;
  /** A semana foi marcada como visita em Eventos (a visita pode ainda não ter ligado). */
  semanaDeVisita?: boolean;
};

/**
 * Uma **vaga** do cartão: um território, em mãos ou ainda por dar. O lugar tem
 * uma vaga por território que leva na semana (o sábado com dois). A chave é a da
 * atribuição, quando há (`a12`), e a da posição entre as novas, quando não
 * (`6-1-n0`): assim o rascunho de uma vaga não troca de dono quando outra termina.
 */
type Vaga = {
  chave: string;
  lugar: Lugar;
  /** O território que a vaga tem em mãos agora. */
  salva?: Atribuicao;
};

/**
 * A semana do campo: um cartão por **lugar** da semana (terça; domingo 1;
 * domingo 2), com o território que ele tem em mãos. O Mii **propõe** (Preencher,
 * só nas vagas vazias), o dono muda o que quiser, e **nada é gravado até
 * Salvar semana**. O território é do lugar, e não de um dirigente: quem dirigir
 * ali fica com ele até terminar.
 *
 * Nos dias sem dirigente fixo (o fim de semana), o dono diz **quantos
 * territórios** o lugar leva, e o cartão ganha uma vaga para cada um; cada
 * território termina sozinho. Quando uma saída não acontece na semana (o domingo
 * do morro), o dono a marca, e ela fica de fora do Preencher e da mensagem.
 *
 * Quando um lugar tem mais de uma saída cadastrada (as casas do domingo), o dono
 * escolhe a de cada semana, e a escolha vale para o que o Mii propõe.
 *
 * O sistema propõe e sinaliza, e nunca bloqueia: qualquer território pode ser
 * escolhido, e o que o Mii sabe vai como sinal.
 */
export function SemanaDoCampo({
  segunda,
  territorios,
  dirigentes,
  dias,
  saidas,
  campo,
  escala,
  podeAlterar,
  semanaFechada = false,
  recarregar,
  anunciar,
  falhar,
  pedidoDePreencher = null,
  escalaPronta = true,
  semanaDeVisita = false,
}: Props) {
  // Na semana fechada só a nota se edita: o resto tem data, e ela não se altera mais.
  const edita = podeAlterar && !semanaFechada;
  const [rascunhos, setRascunhos] = useState<Record<string, Rascunho>>({});
  // Quantos territórios cada lugar leva, quando o dono mexeu (por chave do lugar).
  const [quantos, setQuantos] = useState<Record<string, number>>({});
  const [quantidadesDigitadas, setQuantidadesDigitadas] = useState<
    Record<string, string>
  >({});
  // O que o servidor disse ao salvar cada vaga (com_outro, fora_do_grupo...).
  const [avisos, setAvisos] = useState<Record<string, string[]>>({});
  const [ocupado, setOcupado] = useState(false);
  // Já salvou nesta tela: sem rascunho, o botão diz "Tudo salvo" em vez de "Nada
  // para salvar", que parece que o salvamento foi ignorado.
  const [tudoSalvo, setTudoSalvo] = useState(false);
  // Os lugares que acabaram de mudar (Preencher): o cartão pisca, para o
  // olho achar onde foi.
  const [destacados, setDestacados] = useState<string[]>([]);
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(temporizador.current), []);
  function destacar(chaves: string[]) {
    clearTimeout(temporizador.current);
    setDestacados(chaves);
    temporizador.current = setTimeout(() => setDestacados([]), 2600);
  }
  const titulos = useRef<Record<string, HTMLHeadingElement | null>>({});

  const diasComCampo = dias
    .filter((d) => d.ativo)
    .sort((a, b) => a.dia_da_semana - b.dia_da_semana);
  const lugares = diasComCampo.flatMap((d) => lugaresDoDia(saidas, d.dia_da_semana));
  const atribuicoes = campo?.atribuicoes ?? [];
  // O que está em espera para a visita (a semana antes dela mostra o que ficou pausado).
  const pausadas = new Set((campo?.pausadas ?? []).map((a) => a.id));
  const semSaida = campo?.sem_saida ?? [];
  const visita = campo?.visita ?? null;
  // A visita, marcada em Eventos, só muda as saídas de quarta a domingo.
  const modoVisita = visita !== null || semanaDeVisita;
  const modoVisitaNoDia = (dia: number) => modoVisita && dia >= 3;
  const nomeDoSuperintendente =
    visita?.superintendente_nome ?? campo?.superintendente?.nome ?? "o superintendente";
  const nomeDe = (id: number) => dirigentes.find((d) => d.id === id)?.nome ?? "—";
  const numeroDe = (id: number) => territorios.find((t) => t.id === id)?.numero ?? "?";

  const chaveL = (l: Lugar) => chaveDoLugar(l.dia, l.posicao);
  const emMaosDoLugar = (l: Lugar) =>
    atribuicoes
      .filter((a) => a.dia_da_semana === l.dia && a.posicao === l.posicao)
      .sort((a, b) => a.id - b.id);
  /** Onde (um dia diferente do lugar, ou a outra saída do mesmo dia) o território está em mãos. */
  const emMaosEmOutroLugar = (territorioId: number, l: Lugar) =>
    atribuicoes.find(
      (a) =>
        a.territorio_id === territorioId &&
        !(a.dia_da_semana === l.dia && a.posicao === l.posicao),
    )?.dia_da_semana;
  /** O lugar pergunta "quantos"? Nos dias em que quem dirigir pega o território, e em todos na visita. */
  const perguntaQuantos = (l: Lugar) =>
    modoVisitaNoDia(l.dia) ||
    diasComCampo.find((d) => d.dia_da_semana === l.dia)?.dirigentes.length === 0;
  /**
   * A data em que o lugar acontece na semana mostrada: a segunda mais o dia (terça
   * é segunda + 1). É a da marca "sem saída" e o dia em que o dirigente pega o
   * território que se dá agora.
   */
  const dataDoLugar = (l: Lugar) => somarDias(segunda, l.dia - 1);
  const semSaidaNoLugar = (l: Lugar) =>
    semSaida.some((m) => m.data === dataDoLugar(l) && m.posicao === l.posicao);
  /** As vagas do lugar: as que têm território em mãos e as novas até o total. */
  const vagasDoLugar = (l: Lugar): Vaga[] => {
    const emMaos = emMaosDoLugar(l);
    const doLugar: Vaga[] = emMaos.map((a) => ({
      chave: `a${a.id}`,
      lugar: l,
      salva: a,
    }));
    // Sem saída na semana: só o que está em mãos (e pode ser terminado).
    if (semSaidaNoLugar(l)) return doLugar;
    const total = Math.max(
      perguntaQuantos(l) ? (quantos[chaveL(l)] ?? 1) : 1,
      emMaos.length,
    );
    for (let i = 0; i < total - emMaos.length; i++) {
      doLugar.push({ chave: `${chaveL(l)}-n${i}`, lugar: l });
    }
    return doLugar;
  };
  const todasAsVagas = lugares.flatMap(vagasDoLugar);
  const vagaPorChave = (chave: string) => todasAsVagas.find((v) => v.chave === chave);
  /** Só os rascunhos de vagas que a tela mostra: o resto ficou para trás. */
  const rascunhosVisiveis = todasAsVagas.flatMap((v) => {
    const r = rascunhos[v.chave];
    return r ? [{ vaga: v, rascunho: r }] : [];
  });
  /**
   * A saída que vale para o lugar: a do rascunho, senão a casa que a escala diz
   * para a data, senão a que está em mãos, senão a primeira.
   */
  const saidaDe = (l: Lugar): Saida => {
    const doRascunho = l.variantes.find((v) =>
      vagasDoLugar(l).some((vaga) => rascunhos[vaga.chave]?.saidaId === v.id),
    );
    const daCasa = l.variantes.find(
      (v) => v.id === daEscala(escala, dataDoLugar(l), l.posicao)?.saida_id,
    );
    const salva = l.variantes.find((v) => v.id === emMaosDoLugar(l)[0]?.saida_id);
    // `variantes` nunca é vazio: o lugar só existe se tem uma saída.
    return (doRascunho ?? daCasa ?? salva ?? l.variantes[0]) as Saida;
  };

  // O que o Preencher refaz: as vagas vazias e as que só têm uma proposta do Mii
  // (que pode ter ficado velha, por exemplo depois de trocar a casa do domingo).
  // O que o dono escolheu na mão fica, e é reservado.
  const vazios = todasAsVagas.filter((v) => {
    const rascunho = rascunhos[v.chave];
    return !v.salva && (!rascunho || rascunho.origem === "proposto");
  });
  const reservadosPeloDono = () =>
    rascunhosVisiveis
      .filter((x) => x.rascunho.origem === "escolhido")
      .map((x) => x.rascunho.territorioId);
  const lugarDaSaida = (saidaId: number) =>
    lugares.find((l) => l.variantes.some((v) => v.id === saidaId));
  const vagasParaSalvar = rascunhosVisiveis.map((x) => x.vaga);

  /** Reparte as propostas (na ordem do pedido) pelas vagas que as pediram. */
  function repartir(
    propostas: PropostaDaSaida[],
    vagas: Vaga[],
  ): { novos: Record<string, Rascunho>; semLivre: Lugar[] } {
    const filas = new Map<string, Vaga[]>();
    for (const v of vagas) {
      filas.set(chaveL(v.lugar), [...(filas.get(chaveL(v.lugar)) ?? []), v]);
    }
    const novos: Record<string, Rascunho> = {};
    const semLivre: Lugar[] = [];
    for (const p of propostas) {
      const l = lugarDaSaida(p.saida_id);
      const vaga = l ? filas.get(chaveL(l))?.shift() : undefined;
      if (!l || !vaga) continue;
      if (p.territorio_id !== null) {
        novos[vaga.chave] = {
          saidaId: p.saida_id,
          territorioId: p.territorio_id,
          origem: "proposto",
          motivo: p.motivo,
        };
      } else if (!semLivre.includes(l)) {
        semLivre.push(l);
      }
    }
    return { novos, semLivre };
  }

  function escolher(v: Vaga, valor: string) {
    setAvisos((a) => ({ ...a, [v.chave]: [] }));
    setRascunhos((atuais) => {
      const proximos = { ...atuais };
      const id = Number(valor);
      // Voltar ao território e à saída que a vaga já tem não é uma mudança.
      if (
        !valor ||
        (id === v.salva?.territorio_id && saidaDe(v.lugar).id === v.salva.saida_id)
      ) {
        delete proximos[v.chave];
      } else {
        proximos[v.chave] = {
          saidaId: saidaDe(v.lugar).id,
          territorioId: id,
          origem: "escolhido",
        };
      }
      return proximos;
    });
  }

  function mudarQuantos(l: Lugar, valor: number) {
    const minimo = Math.max(1, emMaosDoLugar(l).length);
    const total = Math.max(minimo, Math.min(9, Math.round(valor) || minimo));
    const chave = chaveL(l);
    setQuantos((q) => ({ ...q, [chave]: total }));
    setQuantidadesDigitadas((atuais) => {
      const proximas = { ...atuais };
      delete proximas[chave];
      return proximas;
    });
  }

  function digitarQuantos(l: Lugar, valor: string) {
    if (!/^\d*$/.test(valor)) return;
    const chave = chaveL(l);
    setQuantidadesDigitadas((atuais) => ({ ...atuais, [chave]: valor }));
    if (valor === "") return;
    const total = Number(valor);
    const minimo = Math.max(1, emMaosDoLugar(l).length);
    if (total >= minimo && total <= 9) {
      setQuantos((q) => ({ ...q, [chave]: total }));
    }
  }

  function confirmarQuantos(l: Lugar) {
    const chave = chaveL(l);
    const digitado = quantidadesDigitadas[chave];
    if (digitado === undefined) return;
    const minimo = Math.max(1, emMaosDoLugar(l).length);
    const total = digitado === "" ? (quantos[chave] ?? minimo) : Number(digitado);
    mudarQuantos(l, total);
  }

  async function preencher(excluidos: number[] = [], resumo = "") {
    // O resumo do fechamento vai na frente, para o aviso do Preencher não o apagar.
    const frente = resumo ? `${resumo} ` : "";
    const pedidas = vazios.filter(
      (v) => !semSaidaNoLugar(v.lugar) && !modoVisitaNoDia(v.lugar.dia),
    );
    if (pedidas.length === 0) {
      anunciar(
        resumo || "Nenhuma saída vazia: o território fica com a saída até terminar.",
      );
      return;
    }
    setOcupado(true);
    try {
      const propostas = await buscarPropostas(
        pedidas.map((v) => saidaDe(v.lugar).id),
        reservadosPeloDono(),
        excluidos,
      );
      const { novos, semLivre } = repartir(propostas, pedidas);
      const preenchidos = Object.keys(novos);
      setRascunhos((atuais) => ({ ...atuais, ...novos }));
      setAvisos((a) => semAsChaves(a, preenchidos));
      destacar(nomesDosLugares(preenchidos).map((l) => chaveL(l)));
      anunciar(
        preenchidos.length === 0
          ? `${frente}Não há território livre para propor.`
          : `${frente}Preenchi ${listaDeNomes(nomesDosLugares(preenchidos).map(nomeDeLugar))}. Revise e use Salvar semana.${
              semLivre.length > 0
                ? ` Sem território livre para ${listaDeNomes(semLivre.map(nomeDeLugar))}.`
                : ""
            }`,
      );
      const primeiro = lugares.find((l) =>
        preenchidos.some((c) => vagaPorChave(c)?.lugar === l),
      );
      if (primeiro !== undefined) {
        // Depois de o React desenhar os rascunhos.
        setTimeout(() => titulos.current[chaveL(primeiro)]?.focus(), 0);
      }
    } catch {
      falhar(
        resumo
          ? `${frente}Não foi possível propor os territórios: use Preencher.`
          : "Não foi possível propor os territórios.",
      );
    } finally {
      setOcupado(false);
    }
  }

  // Depois de Fechar a semana a tela vem para a semana seguinte e propõe sozinha, uma
  // vez por pedido, quando a escala (a casa do domingo) e o campo já chegaram.
  const pedidoAtendido = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: roda quando o pedido chega e a escala está pronta; `preencher` lê o estado daquele momento
  useEffect(() => {
    if (!pedidoDePreencher || pedidoDePreencher.id === pedidoAtendido.current) return;
    if (!escalaPronta || campo === null) return;
    pedidoAtendido.current = pedidoDePreencher.id;
    void preencher(pedidoDePreencher.excluidos, pedidoDePreencher.resumo);
  }, [pedidoDePreencher, escalaPronta, campo]);

  async function salvar() {
    if (vagasParaSalvar.length === 0) return;
    setOcupado(true);
    const salvos: string[] = [];
    // Os avisos de cada rascunho (para a mensagem) e os que ficam no cartão, que são
    // da atribuição nova: a vaga em mãos passa a se chamar pelo id dela.
    const avisosDoRascunho: Record<string, string[]> = {};
    const avisosNovos: Record<string, string[]> = {};
    try {
      for (const vaga of vagasParaSalvar) {
        const r = rascunhos[vaga.chave];
        if (!r) continue;
        const resposta = await atribuirTerritorio({
          saida_id: r.saidaId,
          territorio_id: r.territorioId,
          data: dataDoLugar(vaga.lugar),
          // Em mãos: troca só aquele. Vaga nova: acrescenta, sem tirar ninguém.
          ...(vaga.salva ? { no_lugar_de: vaga.salva.id } : { acrescentar: true }),
        });
        // O aviso "fora da ordem" compara com o que aquela saída, sozinha, receberia:
        // serve para sinalizar uma escolha do dono, e não o que o próprio Mii
        // propôs, que saiu da conta do lote inteiro (uma saída anterior pode ter
        // ficado com o território que esta sozinha levaria).
        const avisosDela = (resposta.avisos ?? []).filter(
          (a) => !(r.origem === "proposto" && a === "fora_da_ordem"),
        );
        avisosDoRascunho[vaga.chave] = avisosDela;
        avisosNovos[`a${resposta.id}`] = avisosDela;
        salvos.push(vaga.chave);
      }
      setTudoSalvo(true);
      const comAviso = salvos.filter((c) => (avisosDoRascunho[c] ?? []).length > 0);
      anunciar(
        `Semana salva: ${listaDeNomes(nomesDosLugares(salvos).map(nomeDeLugar))}.${
          comAviso.length > 0
            ? ` Atenção em ${listaDeNomes(nomesDosLugares(comAviso).map(nomeDeLugar))}: veja o aviso no cartão.`
            : ""
        }`,
      );
    } catch {
      falhar(
        salvos.length > 0
          ? `Não foi possível salvar tudo. Salvei ${salvos.length}; o resto continua como rascunho.`
          : "Não foi possível salvar a semana.",
      );
    } finally {
      setRascunhos((atuais) => {
        const resto = { ...atuais };
        for (const chave of salvos) delete resto[chave];
        return resto;
      });
      // O que foi salvo vai ser relido do servidor, e a quantidade que o dono
      // disse vale como piso: não encolhe sozinha.
      setAvisos((a) => ({ ...a, ...avisosNovos }));
      await recarregar();
      setOcupado(false);
    }
  }

  /** "Domingo 2", ou "Terça": o nome do lugar, conforme quantos o dia tem. */
  function nomeDeLugar(l: Lugar): string {
    const quantos = lugares.filter((x) => x.dia === l.dia).length;
    return nomeDoLugar(DIAS[l.dia - 1] ?? "", l, quantos).toLowerCase();
  }
  /** Os lugares (sem repetir) das vagas de uma lista de chaves. */
  const nomesDosLugares = (chaves: string[]): Lugar[] => {
    const achados: Lugar[] = [];
    for (const c of chaves) {
      const l = vagaPorChave(c)?.lugar;
      if (l && !achados.includes(l)) achados.push(l);
    }
    return achados;
  };

  if (campo === null) {
    return <p className={telas.apoio}>Carregando…</p>;
  }

  const semEfeito = vagasParaSalvar.length === 0;

  return (
    <section className={telas.cartao} aria-labelledby="semana-do-campo">
      <h2 id="semana-do-campo" className={telas.tituloDoCartao}>
        Semana do campo
      </h2>
      <p className={telas.apoio}>
        O território é da saída: quem dirigir nela fica com o território até terminar.
        Quem dirige, a casa do domingo e a saída que não acontece se dizem no{" "}
        <Link to="/territorio/calendario">Calendário</Link>.
        {edita &&
          !modoVisita &&
          " Preencher propõe território só para as vagas vazias; nada é gravado até Salvar semana."}
        {edita &&
          modoVisita &&
          " Na visita, de quarta a domingo, você escolhe os territórios à mão e o superintendente dirige; terça segue com a sugestão normal. Nada é gravado até Salvar semana."}
      </p>

      {diasComCampo.length === 0 ? (
        <p className={telas.apoio}>
          Nenhum dia tem campo ainda. Ligue os dias em{" "}
          <Link to="/campo/dias">Dias de campo</Link>.
        </p>
      ) : (
        <ul className={estilo.dias}>
          {diasComCampo.map((d) => {
            const dia = d.dia_da_semana;
            const nomeDoDia = DIAS[dia - 1] ?? "";
            const doDia = lugares.filter((l) => l.dia === dia);
            if (doDia.length === 0) {
              return (
                <li key={dia} className={estilo.dia}>
                  <h3 className={estilo.tituloDoDia}>{nomeDoDia}</h3>
                  <p className={telas.apoio}>
                    Este dia ainda não tem saída cadastrada. Cadastre em{" "}
                    <Link to="/campo/dias">Dias de campo</Link>.
                  </p>
                </li>
              );
            }
            return doDia.map((l) => {
              const chave = chaveL(l);
              const nome = nomeDeLugar(l);
              const titulo = nomeDoLugar(nomeDoDia, l, doDia.length);
              const saida = saidaDe(l);
              const vagas = vagasDoLugar(l);
              const marcado = semSaidaNoLugar(l);
              return (
                <li
                  key={chave}
                  className={`${estilo.dia} ${destacados.includes(chave) ? estilo.recemMudado : ""}`}
                >
                  <h3
                    ref={(el) => {
                      titulos.current[chave] = el;
                    }}
                    tabIndex={-1}
                    className={estilo.tituloDoDia}
                  >
                    {titulo}
                  </h3>
                  <p className={telas.apoio}>
                    {modoVisitaNoDia(dia)
                      ? `Dirigente: ${nomeDoSuperintendente}`
                      : d.dirigentes.length > 0
                        ? `Dirigentes: ${d.dirigentes.map(nomeDe).join(" e ")}`
                        : "Quem dirigir pega o território"}
                  </p>

                  {marcado && (
                    <p className={`${estilo.etiqueta} ${estilo.aviso}`}>
                      Sem saída em {dataCurta(dataDoLugar(l))}
                    </p>
                  )}

                  {!marcado && l.variantes.length > 1 && (
                    <p className={telas.apoio}>Saída: {saida.nome}</p>
                  )}

                  {edita && !marcado && perguntaQuantos(l) && (
                    <div>
                      <label
                        className={campos.rotulo}
                        htmlFor={`semana-quantos-${chave}`}
                      >
                        Quantos territórios ({nome})
                      </label>
                      <div className={estilo.contadorQuantos}>
                        <button
                          type="button"
                          className={`${botoes.botao} ${botoes.secundario} ${estilo.botaoQuantos}`}
                          aria-label={`Diminuir quantidade de territórios de ${nome}`}
                          onClick={() => mudarQuantos(l, vagas.length - 1)}
                          disabled={
                            ocupado ||
                            vagas.length <= Math.max(1, emMaosDoLugar(l).length)
                          }
                        >
                          <span aria-hidden="true">−</span>
                        </button>
                        <input
                          id={`semana-quantos-${chave}`}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={1}
                          className={`${campos.campo} ${estilo.campoQuantos}`}
                          value={quantidadesDigitadas[chave] ?? String(vagas.length)}
                          onFocus={() =>
                            setQuantidadesDigitadas((atuais) => ({
                              ...atuais,
                              [chave]: "",
                            }))
                          }
                          onChange={(e) => digitarQuantos(l, e.target.value)}
                          onBlur={() => confirmarQuantos(l)}
                          disabled={ocupado}
                        />
                        <button
                          type="button"
                          className={`${botoes.botao} ${botoes.secundario} ${estilo.botaoQuantos}`}
                          aria-label={`Aumentar quantidade de territórios de ${nome}`}
                          onClick={() => mudarQuantos(l, vagas.length + 1)}
                          disabled={ocupado || vagas.length >= 9}
                        >
                          <span aria-hidden="true">+</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {vagas.map((v, i) => {
                    const salvo = v.salva;
                    const rascunho = rascunhos[v.chave];
                    const mostrado = rascunho?.territorioId ?? salvo?.territorio_id;
                    const idDoSelect = `semana-territorio-${v.chave}`;
                    // Com um território só, o nome é o de sempre; com vários, cada um
                    // leva o seu número.
                    const sufixo = vagas.length > 1 ? ` ${i + 1}` : "";
                    const rotuloDaVaga =
                      vagas.length > 1
                        ? `Território ${i + 1} de ${nome}`
                        : `Território de ${nome}`;
                    return (
                      <div key={v.chave}>
                        {edita && !marcado ? (
                          <div>
                            <label className={campos.rotulo} htmlFor={idDoSelect}>
                              {rotuloDaVaga}
                            </label>
                            <select
                              id={idDoSelect}
                              className={campos.campo}
                              value={mostrado ?? ""}
                              onChange={(e) => escolher(v, e.target.value)}
                              disabled={ocupado}
                            >
                              {!salvo && <option value="">Sem território</option>}
                              {territorios.map((t) => {
                                const outro = emMaosEmOutroLugar(t.id, l);
                                const sinais = [
                                  modoVisitaNoDia(l.dia) || aceita(saida, t.id)
                                    ? ""
                                    : "fora do que esta saída usa",
                                  outro !== undefined ? `em mãos ${em(outro)}` : "",
                                ].filter(Boolean);
                                return (
                                  <option key={t.id} value={t.id}>
                                    Território {t.numero}
                                    {sinais.length > 0 ? `, ${sinais.join(", ")}` : ""}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                        ) : (
                          <p className={estilo.numeroEmMaos}>
                            {salvo
                              ? `Território ${numeroDe(salvo.territorio_id)}`
                              : "Sem território em mãos"}
                          </p>
                        )}

                        <ul
                          className={estilo.etiquetas}
                          aria-label={`Situação de ${nome}${sufixo ? `, território${sufixo}` : ""}`}
                        >
                          {rascunho?.origem === "proposto" && (
                            <li className={`${estilo.etiqueta} ${estilo.proposto}`}>
                              Proposto pelo Mii
                              {rascunho.motivo && TEXTO_DO_MOTIVO[rascunho.motivo]
                                ? `: ${TEXTO_DO_MOTIVO[rascunho.motivo]}`
                                : ""}
                            </li>
                          )}
                          {rascunho?.origem === "escolhido" && (
                            <li className={`${estilo.etiqueta} ${estilo.escolhido}`}>
                              <IconeDeLapis />
                              Escolhido por você
                            </li>
                          )}
                          {!rascunho && salvo && (
                            <li className={`${estilo.etiqueta} ${estilo.emMaos}`}>
                              {pausadas.has(salvo.id)
                                ? "Em espera para a visita"
                                : "Em mãos"}
                            </li>
                          )}
                          {!rascunho && !salvo && !marcado && (
                            <li className={estilo.etiqueta}>Sem território em mãos</li>
                          )}
                          {/* O aviso é do salvamento que o gerou: some quando a vaga muda. */}
                          {(!rascunho && salvo ? (avisos[v.chave] ?? []) : []).map(
                            (a) => (
                              <li
                                key={a}
                                className={`${estilo.etiqueta} ${estilo.aviso}`}
                              >
                                <IconeDeAtencao />
                                {AVISOS[a] ?? a}
                              </li>
                            ),
                          )}
                        </ul>

                        {/* O que o dirigente respondeu na enquete nesta semana: quem
                            cuida do campo vê aqui, e decide no Fechar a semana. */}
                        {salvo &&
                          !rascunho &&
                          (campo.relatos ?? [])
                            .filter(
                              (r) =>
                                r.atribuicao_id === salvo.id &&
                                r.data >= segunda &&
                                r.data <= somarDias(segunda, 6),
                            )
                            .map((r) => (
                              <p key={r.data} className={telas.apoio}>
                                {fraseDoRelato(r)}
                              </p>
                            ))}
                        {/* Até onde o território em mãos foi feito: quem dirige anota
                            no Meu campo, e quem cuida do campo vê (e corrige) aqui. */}
                        {salvo && !rascunho && (
                          <NotaDoTerritorio
                            key={`${salvo.id}-${salvo.nota_em ?? ""}-${(salvo.quadras_feitas ?? []).join()}-${(salvo.quadras_em_parte ?? []).join()}`}
                            atribuicaoId={salvo.id}
                            inicial={salvo}
                            podeEditar={podeAlterar}
                            aoSalvar={() => void recarregar()}
                          />
                        )}
                      </div>
                    );
                  })}
                </li>
              );
            });
          })}
        </ul>
      )}

      {edita && lugares.length > 0 && (
        <div className={estilo.botoes}>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => void preencher()}
            disabled={ocupado}
          >
            Preencher
          </button>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.primario} ${semEfeito ? estilo.semEfeito : ""}`}
            aria-disabled={semEfeito || ocupado}
            onClick={() => void salvar()}
          >
            Salvar semana
          </button>
          {semEfeito && (
            <span className={telas.apoio}>
              {tudoSalvo ? "Tudo salvo" : "Nada para salvar"}
            </span>
          )}
        </div>
      )}
    </section>
  );
}

/** Os avisos sem os dos lugares que mudaram: um aviso é do salvamento que o gerou. */
function semAsChaves(
  avisos: Record<string, string[]>,
  chaves: string[],
): Record<string, string[]> {
  const resto = { ...avisos };
  for (const c of chaves) delete resto[c];
  return resto;
}

/** "terça, quarta e quinta": os nomes, para uma frase. */
function listaDeNomes(nomes: string[]): string {
  if (nomes.length <= 1) return nomes.join("");
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** "na quinta", "no sábado": o dia em que um território está em mãos. */
function em(dia: number): string {
  const nome = DIAS[dia - 1]?.toLowerCase() ?? "";
  return dia >= 6 ? `no ${nome}` : `na ${nome}`;
}
