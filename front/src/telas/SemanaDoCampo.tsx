import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  type Atribuicao,
  atribuirTerritorio,
  buscarCampo,
  buscarPropostas,
  type DiaDoCampo,
  type Dirigente,
  type EstadoDoCampo,
  FalhaNaApi,
  type Proposta,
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

type Motivo = Proposta["motivo"];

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
 * A semana do campo: um cartão por **lugar** da semana (terça; domingo 1;
 * domingo 2), com o território que ele tem em mãos. O Mii **propõe** (Preencher,
 * só nos lugares vazios), o dono muda o que quiser, e **nada é gravado até
 * Salvar semana**. O território é do lugar, e não de um dirigente: quem dirigir
 * ali fica com ele até terminar.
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
  // O que o servidor disse ao salvar cada lugar (com_outro, fora_do_grupo...).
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
  // padrão é a próxima vez que o dia da saída acontece.
  const [pegouEm, setPegouEm] = useState<Record<string, string>>({});
  const titulos = useRef<Record<string, HTMLHeadingElement | null>>({});

  const diasComCampo = dias
    .filter((d) => d.ativo)
    .sort((a, b) => a.dia_da_semana - b.dia_da_semana);
  const lugares = diasComCampo.flatMap((d) => lugaresDoDia(saidas, d.dia_da_semana));
  const atribuicoes = campo?.atribuicoes ?? [];
  const nomeDe = (id: number) => dirigentes.find((d) => d.id === id)?.nome ?? "—";
  const numeroDe = (id: number) => territorios.find((t) => t.id === id)?.numero ?? "?";

  const emMaosDoLugar = (l: Lugar) =>
    atribuicoes.find((a) => a.dia_da_semana === l.dia && a.posicao === l.posicao);
  /** Onde (um dia diferente do lugar, ou a outra saída do mesmo dia) o território está em mãos. */
  const emMaosEmOutroLugar = (territorioId: number, l: Lugar) =>
    atribuicoes.find(
      (a) =>
        a.territorio_id === territorioId &&
        !(a.dia_da_semana === l.dia && a.posicao === l.posicao),
    )?.dia_da_semana;
  /** A saída que vale para o lugar: a escolhida, senão a que está em mãos, senão a primeira. */
  const saidaDe = (l: Lugar): Saida => {
    const chave = chaveDoLugar(l.dia, l.posicao);
    const doRascunho = l.variantes.find((v) => v.id === rascunhos[chave]?.saidaId);
    const escolhida = l.variantes.find((v) => v.id === escolhidas[chave]);
    const salva = l.variantes.find((v) => v.id === emMaosDoLugar(l)?.saida_id);
    // `variantes` nunca é vazio: o lugar só existe se tem uma saída.
    return (doRascunho ?? escolhida ?? salva ?? l.variantes[0]) as Saida;
  };

  // O que o Preencher refaz: as saídas vazias e as que só têm uma proposta do Mii
  // (que pode ter ficado velha, por exemplo depois de trocar a casa do domingo).
  // O que o dono escolheu na mão fica, e é reservado.
  const vazios = lugares.filter((l) => {
    const rascunho = rascunhos[chaveDoLugar(l.dia, l.posicao)];
    return !emMaosDoLugar(l) && (!rascunho || rascunho.origem === "proposto");
  });
  const reservados = () => Object.values(rascunhos).map((r) => r.territorioId);
  const reservadosPeloDono = () =>
    Object.values(rascunhos)
      .filter((r) => r.origem === "escolhido")
      .map((r) => r.territorioId);
  const lugarDaSaida = (saidaId: number) =>
    lugares.find((l) => l.variantes.some((v) => v.id === saidaId));
  const pegouDe = (l: Lugar) =>
    pegouEm[chaveDoLugar(l.dia, l.posicao)] ||
    proximaOcorrenciaDoDia(l.dia, hojeLocal());
  const chavesParaSalvar = lugares
    .map((l) => chaveDoLugar(l.dia, l.posicao))
    .filter((c) => rascunhos[c]);

  function escolher(l: Lugar, valor: string) {
    const chave = chaveDoLugar(l.dia, l.posicao);
    setAvisos((a) => ({ ...a, [chave]: [] }));
    setRascunhos((atuais) => {
      const proximos = { ...atuais };
      const id = Number(valor);
      const salva = emMaosDoLugar(l);
      // Voltar ao território e à saída que o lugar já tem não é uma mudança.
      if (!valor || (id === salva?.territorio_id && saidaDe(l).id === salva.saida_id)) {
        delete proximos[chave];
      } else {
        proximos[chave] = {
          saidaId: saidaDe(l).id,
          territorioId: id,
          origem: "escolhido",
        };
      }
      return proximos;
    });
  }

  async function trocarSaida(l: Lugar, saidaId: number) {
    const chave = chaveDoLugar(l.dia, l.posicao);
    const salva = emMaosDoLugar(l);
    const rascunho = rascunhos[chave];
    setEscolhidas((e) => ({ ...e, [chave]: saidaId }));
    setAvisos((a) => ({ ...a, [chave]: [] }));
    if (rascunho?.origem === "proposto") {
      // A proposta era para a outra casa, com a lista dela: propõe de novo, agora
      // para a casa escolhida, e não deixa um território de fora do que ela usa.
      setOcupado(true);
      try {
        const outros = Object.entries(rascunhos)
          .filter(([c]) => c !== chave)
          .map(([, r]) => r.territorioId);
        const [nova] = await buscarPropostas([saidaId], outros);
        setRascunhos((atuais) => {
          const proximos = { ...atuais };
          if (nova && nova.territorio_id !== null) {
            proximos[chave] = {
              saidaId,
              territorioId: nova.territorio_id,
              origem: "proposto",
              motivo: nova.motivo,
            };
          } else {
            delete proximos[chave];
          }
          return proximos;
        });
        destacar([chave]);
      } catch {
        setRascunhos((atuais) => {
          const proximos = { ...atuais };
          delete proximos[chave];
          return proximos;
        });
        falhar("Não foi possível propor o território para esta saída: use Preencher.");
      } finally {
        setOcupado(false);
      }
      return;
    }
    setRascunhos((atuais) => {
      const proximos = { ...atuais };
      if (rascunho) {
        proximos[chave] = { ...rascunho, saidaId };
      } else if (salva && salva.saida_id !== saidaId) {
        // O território em mãos passa para a outra casa: é uma mudança a salvar.
        proximos[chave] = {
          saidaId,
          territorioId: salva.territorio_id,
          origem: "escolhido",
        };
      }
      return proximos;
    });
  }

  async function preencher() {
    if (vazios.length === 0) {
      anunciar("Nenhuma saída vazia: o território fica com a saída até terminar.");
      return;
    }
    setOcupado(true);
    try {
      const propostas = await buscarPropostas(
        vazios.map((l) => saidaDe(l).id),
        reservadosPeloDono(),
      );
      const novos: Record<string, Rascunho> = {};
      const semLivre: string[] = [];
      for (const p of propostas) {
        const l = lugarDaSaida(p.saida_id);
        if (!l) continue;
        const chave = chaveDoLugar(l.dia, l.posicao);
        if (p.territorio_id !== null) {
          novos[chave] = {
            saidaId: p.saida_id,
            territorioId: p.territorio_id,
            origem: "proposto",
            motivo: p.motivo,
          };
        } else {
          semLivre.push(nomeDeLugar(l));
        }
      }
      const preenchidos = Object.keys(novos);
      setRascunhos((atuais) => ({ ...atuais, ...novos }));
      setAvisos((a) => semAsChaves(a, preenchidos));
      destacar(preenchidos);
      anunciar(
        preenchidos.length === 0
          ? "Não há território livre para propor."
          : `Preenchi ${listaDeNomes(preenchidos.map(nomeDaChave))}. Revise e use Salvar semana.${
              semLivre.length > 0
                ? ` Sem território livre para ${listaDeNomes(semLivre)}.`
                : ""
            }`,
      );
      const primeiro = lugares
        .map((l) => chaveDoLugar(l.dia, l.posicao))
        .find((c) => novos[c]);
      if (primeiro !== undefined) {
        // Depois de o React desenhar os rascunhos.
        setTimeout(() => titulos.current[primeiro]?.focus(), 0);
      }
    } catch {
      falhar("Não foi possível propor os territórios.");
    } finally {
      setOcupado(false);
    }
  }

  async function salvar() {
    if (chavesParaSalvar.length === 0) return;
    setOcupado(true);
    const salvos: string[] = [];
    const avisosNovos: Record<string, string[]> = {};
    try {
      for (const chave of chavesParaSalvar) {
        const r = rascunhos[chave];
        const lugar = lugares.find((l) => chaveDoLugar(l.dia, l.posicao) === chave);
        if (!r || !lugar) continue;
        const resposta = await atribuirTerritorio({
          saida_id: r.saidaId,
          territorio_id: r.territorioId,
          data: pegouDe(lugar),
        });
        // O aviso "fora da ordem" compara com o que aquela saída, sozinha, receberia:
        // serve para sinalizar uma escolha do dono, e não o que o próprio Mii
        // propôs, que saiu da conta do lote inteiro (uma saída anterior pode ter
        // ficado com o território que esta sozinha levaria).
        avisosNovos[chave] = (resposta.avisos ?? []).filter(
          (a) => !(r.origem === "proposto" && a === "fora_da_ordem"),
        );
        salvos.push(chave);
      }
      setTudoSalvo(true);
      const comAviso = salvos.filter((c) => (avisosNovos[c] ?? []).length > 0);
      anunciar(
        `Semana salva: ${listaDeNomes(salvos.map(nomeDaChave))}.${
          comAviso.length > 0
            ? ` Atenção em ${listaDeNomes(comAviso.map(nomeDaChave))}: veja o aviso no cartão.`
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
      setPegouEm((atuais) => {
        const resto = { ...atuais };
        for (const chave of salvos) delete resto[chave];
        return resto;
      });
      setAvisos((a) => ({ ...a, ...avisosNovos }));
      await recarregar();
      setOcupado(false);
    }
  }

  async function terminou(l: Lugar, data: string, escolhido?: number) {
    const atribuicao = emMaosDoLugar(l);
    if (!atribuicao) return;
    // Nos dias com dirigente fixo, registra-se o primeiro deles; nos outros
    // (o sábado e o domingo), quem dirigiu é dito aqui.
    const fixos = diasComCampo.find((d) => d.dia_da_semana === l.dia)?.dirigentes ?? [];
    const quem = atribuicao.dirigente_id ?? fixos[0] ?? escolhido;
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
      // Quem ficou vazio: as saídas que tinham território em mãos e já não têm
      // (a que terminou, e a que uma troca esvaziou). Uma saída que já estava
      // vazia antes, como a outra do domingo, não é tocada: o dono a preenche
      // quando quiser.
      const fresco = await buscarCampo();
      await recarregar();
      const aProporLugares = lugares.filter(
        (x) =>
          atribuicoes.some(
            (a) => a.dia_da_semana === x.dia && a.posicao === x.posicao,
          ) &&
          !fresco.atribuicoes.some(
            (a: Atribuicao) => a.dia_da_semana === x.dia && a.posicao === x.posicao,
          ) &&
          !rascunhos[chaveDoLugar(x.dia, x.posicao)],
      );
      const chaves = aProporLugares.map((x) => chaveDoLugar(x.dia, x.posicao));
      setAvisos((a) => semAsChaves(a, [chaveDoLugar(l.dia, l.posicao), ...chaves]));
      let depois = "";
      if (aProporLugares.length > 0) {
        try {
          // O território que acabou de ser entregue não é proposto de volta: ele
          // vai como *excluído*, e não reservado, porque segue livre.
          const propostas = await buscarPropostas(
            aProporLugares.map((x) => saidaDe(x).id),
            reservados(),
            [atribuicao.territorio_id],
          );
          const novos: Record<string, Rascunho> = {};
          for (const p of propostas) {
            const x = lugarDaSaida(p.saida_id);
            if (x && p.territorio_id !== null) {
              novos[chaveDoLugar(x.dia, x.posicao)] = {
                saidaId: p.saida_id,
                territorioId: p.territorio_id,
                origem: "proposto",
                motivo: p.motivo,
              };
            }
          }
          setRascunhos((atuais) => ({ ...atuais, ...novos }));
          // O próximo sai na vez seguinte do dia, depois da entrega: terminar na
          // própria terça não faz o novo território sair nessa mesma terça.
          setPegouEm((atuais) => {
            const proximos = { ...atuais };
            for (const c of Object.keys(novos)) {
              const x = lugares.find((y) => chaveDoLugar(y.dia, y.posicao) === c);
              if (x) proximos[c] = proximaOcorrenciaDoDia(x.dia, somarDias(data, 1));
            }
            return proximos;
          });
          const comProposta = Object.keys(novos);
          const semProposta = chaves.filter((c) => !comProposta.includes(c));
          depois = [
            ...comProposta.map(
              (c) =>
                ` Propus o território ${numeroDe(novos[c]?.territorioId ?? 0)} para ${nomeDaChave(c)}: revise e salve.`,
            ),
            semProposta.length > 0
              ? ` ${listaDeNomes(semProposta.map(nomeDaChave))} ficou sem território: não há outro livre para propor.`
              : "",
          ].join("");
          destacar([chaveDoLugar(l.dia, l.posicao), ...chaves]);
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

  /** "Domingo 2", ou "Terça": o nome do lugar, conforme quantos o dia tem. */
  function nomeDeLugar(l: Lugar): string {
    const quantos = lugares.filter((x) => x.dia === l.dia).length;
    return nomeDoLugar(DIAS[l.dia - 1] ?? "", l, quantos).toLowerCase();
  }
  const nomeDaChave = (chave: string) => {
    const l = lugares.find((x) => chaveDoLugar(x.dia, x.posicao) === chave);
    return l ? nomeDeLugar(l) : chave;
  };

  if (campo === null) {
    return <p className={telas.apoio}>Carregando…</p>;
  }

  const semEfeito = chavesParaSalvar.length === 0;

  return (
    <section className={telas.cartao} aria-labelledby="semana-do-campo">
      <h2 id="semana-do-campo" className={telas.tituloDoCartao}>
        Semana do campo
      </h2>
      <p className={telas.apoio}>
        O território é da saída: quem dirigir nela fica com o território até terminar.
        {podeAlterar &&
          " Preencher propõe território só para as saídas vazias; nada é gravado até Salvar semana."}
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
              const chave = chaveDoLugar(l.dia, l.posicao);
              const nome = nomeDeLugar(l);
              const titulo = nomeDoLugar(nomeDoDia, l, doDia.length);
              const salvo = emMaosDoLugar(l);
              const rascunho = rascunhos[chave];
              const saida = saidaDe(l);
              const idDoSelect = `semana-territorio-${chave}`;
              const idDaSaida = `semana-saida-${chave}`;
              const mostrado = rascunho?.territorioId ?? salvo?.territorio_id;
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

                  {l.variantes.length > 1 &&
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

                  {podeAlterar ? (
                    <div>
                      <label className={campos.rotulo} htmlFor={idDoSelect}>
                        Território de {nome}
                      </label>
                      <select
                        id={idDoSelect}
                        className={campos.campo}
                        value={mostrado ?? ""}
                        onChange={(e) => escolher(l, e.target.value)}
                        disabled={ocupado}
                      >
                        {!salvo && <option value="">Sem território</option>}
                        {territorios.map((t) => {
                          const outro = emMaosEmOutroLugar(t.id, l);
                          const sinais = [
                            aceita(saida, t.id) ? "" : "fora do que esta saída usa",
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

                  {podeAlterar && rascunho && (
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

                  <ul className={estilo.etiquetas} aria-label={`Situação de ${nome}`}>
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
                      <li className={`${estilo.etiqueta} ${estilo.emMaos}`}>Em mãos</li>
                    )}
                    {!rascunho && !salvo && (
                      <li className={estilo.etiqueta}>Sem território em mãos</li>
                    )}
                    {/* O aviso é do salvamento que o gerou: some quando o lugar muda. */}
                    {(!rascunho && salvo ? (avisos[chave] ?? []) : []).map((a) => (
                      <li key={a} className={`${estilo.etiqueta} ${estilo.aviso}`}>
                        <IconeDeAtencao />
                        {AVISOS[a] ?? a}
                      </li>
                    ))}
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
                        salvo.dirigente_id === null && d.dirigentes.length === 0
                          ? dirigentes
                          : undefined
                      }
                      ocupado={ocupado}
                      aoTerminar={(data, quem) => terminou(l, data, quem)}
                    />
                  )}
                </li>
              );
            });
          })}
        </ul>
      )}

      {podeAlterar && lugares.length > 0 && (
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
