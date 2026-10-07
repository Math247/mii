import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  type Atribuicao,
  atribuirTerritorio,
  buscarCampo,
  buscarPropostas,
  type DiaDoCampo,
  type Dirigente,
  desmarcarSemSaida,
  type EstadoDoCampo,
  FalhaNaApi,
  marcarSemSaida,
  type PropostaDaSaida,
  registrarFeito,
  type Saida,
  type Territorio,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { IconeDeAtencao, IconeDeLapis } from "../componentes/IconesDaEtiqueta";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { proximaOcorrenciaDoDia, somarDias, ultimaOcorrenciaDoDia } from "../eventos";
import { aceita, chaveDoLugar, type Lugar, lugaresDoDia, nomeDoLugar } from "../saidas";
import estilo from "./SemanaDoCampo.module.css";
import telas from "./telas.module.css";
import { AVISOS, DIAS } from "./useCampo";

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
  territorios: Territorio[];
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  saidas: Saida[];
  campo: EstadoDoCampo | null;
  podeAlterar: boolean;
  /** Recarrega o campo depois de gravar. */
  recarregar: () => Promise<void>;
  anunciar: (mensagem: string) => void;
  falhar: (mensagem: string) => void;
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
  territorios,
  dirigentes,
  dias,
  saidas,
  campo,
  podeAlterar,
  recarregar,
  anunciar,
  falhar,
}: Props) {
  const [rascunhos, setRascunhos] = useState<Record<string, Rascunho>>({});
  // A saída escolhida em cada lugar com mais de uma (as casas do domingo).
  const [escolhidas, setEscolhidas] = useState<Record<string, number>>({});
  // Quantos territórios cada lugar leva, quando o dono mexeu (por chave do lugar).
  const [quantos, setQuantos] = useState<Record<string, number>>({});
  // O que o servidor disse ao salvar cada vaga (com_outro, fora_do_grupo...).
  const [avisos, setAvisos] = useState<Record<string, string[]>>({});
  const [ocupado, setOcupado] = useState(false);
  // Já salvou nesta tela: sem rascunho, o botão diz "Tudo salvo" em vez de "Nada
  // para salvar", que parece que o salvamento foi ignorado.
  const [tudoSalvo, setTudoSalvo] = useState(false);
  // Os lugares que acabaram de mudar (Preencher, Terminou): o cartão pisca, para o
  // olho achar onde foi.
  const [destacados, setDestacados] = useState<string[]>([]);
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(temporizador.current), []);
  function destacar(chaves: string[]) {
    clearTimeout(temporizador.current);
    setDestacados(chaves);
    temporizador.current = setTimeout(() => setDestacados([]), 2600);
  }
  // O dia em que o dirigente sai com o território, quando o dono o muda: por
  // padrão é a próxima vez que o dia da saída acontece (por chave do lugar).
  const [pegouEm, setPegouEm] = useState<Record<string, string>>({});
  const titulos = useRef<Record<string, HTMLHeadingElement | null>>({});

  const diasComCampo = dias
    .filter((d) => d.ativo)
    .sort((a, b) => a.dia_da_semana - b.dia_da_semana);
  const lugares = diasComCampo.flatMap((d) => lugaresDoDia(saidas, d.dia_da_semana));
  const atribuicoes = campo?.atribuicoes ?? [];
  const semSaida = campo?.sem_saida ?? [];
  // Na semana da visita o dono põe os territórios à mão, em qualquer dia, e o
  // dirigente de tudo é o superintendente.
  const visita = campo?.visita ?? null;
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
    visita !== null ||
    diasComCampo.find((d) => d.dia_da_semana === l.dia)?.dirigentes.length === 0;
  /**
   * A data em que o lugar acontece: a da marca "sem saída" e o "Pegou em" que vem
   * pronto. É a próxima vez do dia; na semana da visita, a vez do dia a partir do
   * começo dela (e não de hoje), para a terça da visita ser a terça da visita.
   */
  const dataDoLugar = (l: Lugar) =>
    proximaOcorrenciaDoDia(l.dia, visita ? visita.inicio : hojeLocal());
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
  /** A saída que vale para o lugar: a escolhida, senão a que está em mãos, senão a primeira. */
  const saidaDe = (l: Lugar): Saida => {
    const doRascunho = l.variantes.find((v) =>
      vagasDoLugar(l).some((vaga) => rascunhos[vaga.chave]?.saidaId === v.id),
    );
    const escolhida = l.variantes.find((v) => v.id === escolhidas[chaveL(l)]);
    const salva = l.variantes.find((v) => v.id === emMaosDoLugar(l)[0]?.saida_id);
    // `variantes` nunca é vazio: o lugar só existe se tem uma saída.
    return (doRascunho ?? escolhida ?? salva ?? l.variantes[0]) as Saida;
  };

  // O que o Preencher refaz: as vagas vazias e as que só têm uma proposta do Mii
  // (que pode ter ficado velha, por exemplo depois de trocar a casa do domingo).
  // O que o dono escolheu na mão fica, e é reservado.
  const vazios = todasAsVagas.filter((v) => {
    const rascunho = rascunhos[v.chave];
    return !v.salva && (!rascunho || rascunho.origem === "proposto");
  });
  const reservados = () => rascunhosVisiveis.map((x) => x.rascunho.territorioId);
  const reservadosPeloDono = () =>
    rascunhosVisiveis
      .filter((x) => x.rascunho.origem === "escolhido")
      .map((x) => x.rascunho.territorioId);
  const lugarDaSaida = (saidaId: number) =>
    lugares.find((l) => l.variantes.some((v) => v.id === saidaId));
  const pegouDe = (l: Lugar) => pegouEm[chaveL(l)] || dataDoLugar(l);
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
    const total = Math.min(9, Math.max(1, Math.round(valor) || 1));
    setQuantos((q) => ({ ...q, [chaveL(l)]: total }));
  }

  async function trocarSaida(l: Lugar, saidaId: number) {
    const vagas = vagasDoLugar(l);
    const propostos = vagas.filter((v) => rascunhos[v.chave]?.origem === "proposto");
    setEscolhidas((e) => ({ ...e, [chaveL(l)]: saidaId }));
    setAvisos((a) =>
      semAsChaves(
        a,
        vagas.map((v) => v.chave),
      ),
    );
    let novos: Record<string, Rascunho> = {};
    let falhou = false;
    if (propostos.length > 0) {
      // A proposta era para a outra casa, com a lista dela: propõe de novo, agora
      // para a casa escolhida, e não deixa um território de fora do que ela usa.
      setOcupado(true);
      try {
        const donos = new Set(propostos.map((v) => v.chave));
        const outros = rascunhosVisiveis
          .filter((x) => !donos.has(x.vaga.chave))
          .map((x) => x.rascunho.territorioId);
        const propostas = await buscarPropostas(
          propostos.map(() => saidaId),
          outros,
        );
        novos = repartir(propostas, propostos).novos;
        destacar([chaveL(l)]);
      } catch {
        falhou = true;
        falhar("Não foi possível propor o território para esta saída: use Preencher.");
      } finally {
        setOcupado(false);
      }
    }
    setRascunhos((atuais) => {
      const proximos = { ...atuais };
      for (const v of vagas) {
        const rascunho = atuais[v.chave];
        if (rascunho?.origem === "proposto") {
          const nova = novos[v.chave];
          if (nova && !falhou) proximos[v.chave] = nova;
          else delete proximos[v.chave];
        } else if (rascunho) {
          proximos[v.chave] = { ...rascunho, saidaId };
        } else if (v.salva && v.salva.saida_id !== saidaId) {
          // O território em mãos passa para a outra casa: é uma mudança a salvar.
          proximos[v.chave] = {
            saidaId,
            territorioId: v.salva.territorio_id,
            origem: "escolhido",
          };
        }
      }
      return proximos;
    });
  }

  async function preencher() {
    const pedidas = vazios.filter((v) => !semSaidaNoLugar(v.lugar));
    if (pedidas.length === 0) {
      anunciar("Nenhuma saída vazia: o território fica com a saída até terminar.");
      return;
    }
    setOcupado(true);
    try {
      const propostas = await buscarPropostas(
        pedidas.map((v) => saidaDe(v.lugar).id),
        reservadosPeloDono(),
      );
      const { novos, semLivre } = repartir(propostas, pedidas);
      const preenchidos = Object.keys(novos);
      setRascunhos((atuais) => ({ ...atuais, ...novos }));
      setAvisos((a) => semAsChaves(a, preenchidos));
      destacar(nomesDosLugares(preenchidos).map((l) => chaveL(l)));
      anunciar(
        preenchidos.length === 0
          ? "Não há território livre para propor."
          : `Preenchi ${listaDeNomes(nomesDosLugares(preenchidos).map(nomeDeLugar))}. Revise e use Salvar semana.${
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
      falhar("Não foi possível propor os territórios.");
    } finally {
      setOcupado(false);
    }
  }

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
          data: pegouDe(vaga.lugar),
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
      const lugaresSalvos = new Set(nomesDosLugares(salvos).map((l) => chaveL(l)));
      setPegouEm((atuais) => {
        const resto = { ...atuais };
        for (const chave of lugaresSalvos) delete resto[chave];
        return resto;
      });
      setAvisos((a) => ({ ...a, ...avisosNovos }));
      await recarregar();
      setOcupado(false);
    }
  }

  async function terminou(v: Vaga, data: string, escolhido?: number) {
    const l = v.lugar;
    const atribuicao = v.salva;
    if (!atribuicao) return;
    // Nos dias com dirigente fixo, registra-se o primeiro deles; nos outros
    // (o sábado e o domingo), quem dirigiu é dito aqui.
    const fixos = diasComCampo.find((d) => d.dia_da_semana === l.dia)?.dirigentes ?? [];
    const quem = visita
      ? visita.superintendente_id
      : (atribuicao.dirigente_id ?? fixos[0] ?? escolhido);
    if (quem === undefined) {
      falhar("Escolha quem dirigiu.");
      return;
    }
    setOcupado(true);
    try {
      await registrarFeito({
        territorio_id: atribuicao.territorio_id,
        data,
        dirigente_id: quem,
        saida_id: atribuicao.saida_id ?? undefined,
      });
      const numeroTerminado = numeroDe(atribuicao.territorio_id);
      // O que ficou vazio: em cada lugar, quantos territórios em mãos ele tinha e já
      // não tem (o que terminou, e o que uma troca esvaziou). Um lugar que já estava
      // vazio antes, como a outra casa do domingo, não é tocado: o dono o preenche
      // quando quiser.
      const fresco = await buscarCampo();
      await recarregar();
      const vagasAntes = todasAsVagas;
      // Na visita não há fila: o dono põe o próximo à mão.
      const aProporLugares = lugares.filter(
        (x) =>
          !visita &&
          atribuicoes.filter(
            (a) => a.dia_da_semana === x.dia && a.posicao === x.posicao,
          ).length >
            fresco.atribuicoes.filter(
              (a: Atribuicao) => a.dia_da_semana === x.dia && a.posicao === x.posicao,
            ).length,
      );
      // Uma vaga nova por território que saiu de mãos e ainda não tem rascunho.
      const novasVagas: Vaga[] = [];
      for (const x of aProporLugares) {
        const antes = atribuicoes.filter(
          (a) => a.dia_da_semana === x.dia && a.posicao === x.posicao,
        ).length;
        const depois = fresco.atribuicoes.filter(
          (a: Atribuicao) => a.dia_da_semana === x.dia && a.posicao === x.posicao,
        ).length;
        const total = vagasAntes.filter((y) => y.lugar === x).length;
        // A quantidade do lugar fica a de antes: o que terminou vira vaga nova.
        setQuantos((q) => ({ ...q, [chaveL(x)]: total }));
        let falta = antes - depois;
        for (let i = 0; i < total - depois && falta > 0; i++) {
          const chave = `${chaveL(x)}-n${i}`;
          if (rascunhos[chave]) continue;
          novasVagas.push({ chave, lugar: x });
          falta--;
        }
      }
      setAvisos((a) => semAsChaves(a, [v.chave, ...novasVagas.map((n) => n.chave)]));
      let depois = "";
      if (novasVagas.length > 0) {
        try {
          // O território que acabou de ser entregue não é proposto de volta: ele
          // vai como *excluído*, e não reservado, porque segue livre.
          const propostas = await buscarPropostas(
            novasVagas.map((n) => saidaDe(n.lugar).id),
            reservados(),
            [atribuicao.territorio_id],
          );
          const { novos } = repartir(propostas, novasVagas);
          setRascunhos((atuais) => ({ ...atuais, ...novos }));
          // O próximo sai na vez seguinte do dia, depois da entrega: terminar na
          // própria terça não faz o novo território sair nessa mesma terça.
          setPegouEm((atuais) => {
            const proximos = { ...atuais };
            for (const n of novasVagas) {
              if (novos[n.chave]) {
                proximos[chaveL(n.lugar)] = proximaOcorrenciaDoDia(
                  n.lugar.dia,
                  somarDias(data, 1),
                );
              }
            }
            return proximos;
          });
          const comProposta = novasVagas.filter((n) => novos[n.chave]);
          const semProposta = novasVagas.filter((n) => !novos[n.chave]);
          depois = [
            ...comProposta.map(
              (n) =>
                ` Propus o território ${numeroDe(novos[n.chave]?.territorioId ?? 0)} para ${nomeDeLugar(n.lugar)}: revise e salve.`,
            ),
            semProposta.length > 0
              ? ` ${listaDeNomes(semProposta.map((n) => nomeDeLugar(n.lugar)))} ficou sem território: não há outro livre para propor.`
              : "",
          ].join("");
          destacar([chaveL(l), ...novasVagas.map((n) => chaveL(n.lugar))]);
        } catch {
          depois = " Não consegui propor o próximo: use Preencher.";
        }
      }
      anunciar(
        `Terminou: território ${numeroTerminado} de ${nomeDeLugar(l)} (${dataCurta(data)}).${depois}`,
      );
    } catch (falha) {
      falhar(motivoDeNaoRegistrar(falha, DIAS[l.dia - 1] ?? ""));
    } finally {
      setOcupado(false);
    }
  }

  async function mudarSemSaida(l: Lugar, semSaidaAgora: boolean) {
    const data = dataDoLugar(l);
    setOcupado(true);
    try {
      if (semSaidaAgora) {
        await desmarcarSemSaida(data, l.posicao);
        anunciar(`${nomeDeLugar(l)} volta a ter saída em ${dataCurta(data)}.`);
      } else {
        await marcarSemSaida(data, l.posicao);
        anunciar(`Marquei: sem saída em ${nomeDeLugar(l)}, ${dataCurta(data)}.`);
      }
      await recarregar();
    } catch {
      falhar("Não foi possível mudar a marca de sem saída.");
    } finally {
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
        {podeAlterar &&
          !visita &&
          " Preencher propõe território só para as vagas vazias; nada é gravado até Salvar semana."}
        {podeAlterar &&
          visita &&
          " Na semana da visita você escolhe os territórios à mão, em quantos quiser, e o dirigente é o superintendente; nada é gravado até Salvar semana."}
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
              const idDaSaida = `semana-saida-${chave}`;
              const algumRascunho = vagas.some((v) => rascunhos[v.chave]);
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
                    {d.dirigentes.length > 0
                      ? `Dirigentes: ${d.dirigentes.map(nomeDe).join(" e ")}`
                      : "Quem dirigir pega o território"}
                  </p>

                  {marcado && (
                    <p className={`${estilo.etiqueta} ${estilo.aviso}`}>
                      Sem saída em {dataCurta(dataDoLugar(l))}
                    </p>
                  )}

                  {!marcado &&
                    l.variantes.length > 1 &&
                    (podeAlterar ? (
                      <div>
                        <label className={campos.rotulo} htmlFor={idDaSaida}>
                          Saída de {nome}
                        </label>
                        <select
                          id={idDaSaida}
                          className={campos.campo}
                          value={saida.id}
                          onChange={(e) => void trocarSaida(l, Number(e.target.value))}
                          disabled={ocupado}
                        >
                          {l.variantes.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.nome}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <p className={telas.apoio}>{saida.nome}</p>
                    ))}

                  {podeAlterar && !marcado && perguntaQuantos(l) && (
                    <div>
                      <label
                        className={campos.rotulo}
                        htmlFor={`semana-quantos-${chave}`}
                      >
                        Quantos territórios ({nome})
                      </label>
                      <input
                        id={`semana-quantos-${chave}`}
                        type="number"
                        min={Math.max(1, emMaosDoLugar(l).length)}
                        max={9}
                        className={campos.campo}
                        value={vagas.length}
                        onChange={(e) => mudarQuantos(l, Number(e.target.value))}
                        disabled={ocupado}
                      />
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
                        {podeAlterar && !marcado ? (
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
                                  visita || aceita(saida, t.id)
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
                              Em mãos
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

                        {podeAlterar && salvo && !rascunho && (
                          <Terminou
                            dataInicial={
                              // Nunca antes de o território ser pego.
                              [
                                ultimaOcorrenciaDoDia(dia, hojeLocal()),
                                salvo.inicio,
                              ].sort()[1] ?? salvo.inicio
                            }
                            pegouEm={salvo.inicio}
                            titulo={`Território ${numeroDe(salvo.territorio_id)}, ${nome}`}
                            dirigentesParaEscolher={
                              !visita &&
                              salvo.dirigente_id === null &&
                              d.dirigentes.length === 0
                                ? dirigentes
                                : undefined
                            }
                            ocupado={ocupado}
                            aoTerminar={(data, quem) => terminou(v, data, quem)}
                          />
                        )}
                      </div>
                    );
                  })}

                  {podeAlterar && !marcado && algumRascunho && (
                    <div>
                      <label
                        className={campos.rotulo}
                        htmlFor={`semana-pegou-${chave}`}
                      >
                        Pegou em ({nome})
                      </label>
                      <input
                        id={`semana-pegou-${chave}`}
                        type="date"
                        className={campos.campo}
                        value={pegouDe(l)}
                        onChange={(e) =>
                          setPegouEm((p) => ({ ...p, [chave]: e.target.value }))
                        }
                        disabled={ocupado}
                      />
                    </div>
                  )}

                  {podeAlterar && (
                    <button
                      type="button"
                      className={estilo.semSaida}
                      onClick={() => void mudarSemSaida(l, marcado)}
                      disabled={ocupado}
                    >
                      {marcado ? "Vai ter saída" : "Sem saída nesta semana"}{" "}
                      <span className={telas.soLeitor}>({nome})</span>
                    </button>
                  )}
                </li>
              );
            });
          })}
        </ul>
      )}

      {podeAlterar && lugares.length > 0 && (
        <div className={estilo.botoes}>
          {!visita && (
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => void preencher()}
              disabled={ocupado}
            >
              Preencher
            </button>
          )}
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

/**
 * Por que o servidor não registrou o território como terminado. A recusa mais
 * provável é a data cair em outro dia da semana: o servidor entende que foi
 * feito, naquele dia, o território de outra saída, e pergunta uma troca.
 */
function motivoDeNaoRegistrar(falha: unknown, nomeDoDia: string): string {
  if (falha instanceof FalhaNaApi && falha.detalhe === "ja_feito") {
    return "Este território já foi registrado nesta data.";
  }
  if (falha instanceof FalhaNaApi && falha.detalhe === "troca_pendente") {
    return `A data cai em outro dia da semana, e o Mii entendeu que foi feito o território de outra saída. Use uma data de ${nomeDoDia.toLowerCase()} ou, se foi mesmo outro território, o "Registrar território feito", abaixo.`;
  }
  return "Não foi possível registrar.";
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

function Terminou({
  dataInicial,
  pegouEm,
  titulo,
  dirigentesParaEscolher,
  ocupado,
  aoTerminar,
}: {
  /** A última vez que o dia aconteceu: onde um território costuma terminar. */
  dataInicial: string;
  /** Quando o território foi pego: terminar antes disso não faz sentido. */
  pegouEm: string;
  titulo: string;
  /** Só nos dias sem dirigente fixo: quem dirigiu precisa ser dito aqui. */
  dirigentesParaEscolher?: Dirigente[];
  ocupado: boolean;
  aoTerminar: (data: string, dirigenteId?: number) => Promise<void>;
}) {
  const [data, setData] = useState(dataInicial);
  const [quem, setQuem] = useState("");
  return (
    <div className={estilo.terminou}>
      {dirigentesParaEscolher && (
        <select
          className={campos.campo}
          value={quem}
          onChange={(e) => setQuem(e.target.value)}
          aria-label={`Quem dirigiu: ${titulo}`}
        >
          <option value="">Quem dirigiu</option>
          {dirigentesParaEscolher.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nome}
            </option>
          ))}
        </select>
      )}
      <input
        type="date"
        className={campos.campo}
        value={data}
        onChange={(e) => setData(e.target.value)}
        aria-label={`Data em que terminou: ${titulo}`}
      />
      {data < pegouEm && (
        <p className={telas.apoio} role="status">
          Este território só foi pego em {dataCurta(pegouEm)}. Com uma data anterior, o
          relatório não terá o dia em que foi pego.
        </p>
      )}
      <button
        type="button"
        className={`${botoes.botao} ${botoes.primario}`}
        disabled={ocupado}
        onClick={() => void aoTerminar(data, quem ? Number(quem) : undefined)}
      >
        Terminou <span className={telas.soLeitor}>{titulo}</span>
      </button>
    </div>
  );
}
