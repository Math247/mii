import { useMemo, useState } from "react";
import { Link } from "react-router";
import type {
  DaEscala,
  DiaDoCampo,
  Dirigente,
  EstadoDoCampo,
  Saida,
  Territorio,
} from "../api/cliente";
import { fotoComoArquivo, urlParaBaixar } from "../api/cliente";
import { tituloDaSemana } from "../componentes/SeletorDeSemana";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { somarDias } from "../eventos";
import { type LinhaDaMensagem, mensagemDeSegunda } from "../mensagem";
import { lugaresDoDia } from "../saidas";
import telas from "./telas.module.css";
import { daEscala } from "./useEscala";

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

/**
 * A mensagem de segunda: o texto que o dono manda no grupo com o território
 * de cada dia. O dirigente vai escrito depois do "@" em todos os dias, para
 * facilitar a marcação no grupo.
 *
 * Usa o que foi **salvo** na semana do campo, e não os rascunhos: uma mensagem
 * com um território que ninguém gravou seria um erro silencioso. Quem dirige e a
 * casa do domingo vêm da **escala** que o dono montou no Calendário (ADR 0014);
 * não se escolhe nada aqui. Para cada saída, quem dirige é, nesta ordem: o
 * superintendente (na semana da visita), quem a escala diz, os dirigentes fixos
 * do dia (os dois, na terça) e, não havendo nenhum, ninguém.
 *
 * Um dia com mais de uma saída (o domingo) tem uma linha por saída. Onde a saída
 * tem variantes (as casas), o parêntese leva o nome da casa antes do dirigente.
 *
 * Abaixo do texto vêm as fotos dos territórios da mensagem (só os que têm foto),
 * para mandar junto: um link de baixar por foto e, onde o navegador sabe
 * compartilhar arquivos (o celular), um botão que abre o WhatsApp com tudo.
 */
export function MensagemDeSegunda({
  territorios,
  dirigentes,
  dias: todosOsDias,
  saidas,
  campo,
  escala,
  semanaDeVisita = false,
  comFoto = [],
  anunciar,
  segunda,
}: {
  /** A segunda-feira da semana mostrada no topo da tela. */
  segunda: string;
  territorios: Territorio[];
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  saidas: Saida[];
  campo: EstadoDoCampo | null;
  /** A escala da semana: quem dirige e a casa de cada lugar. */
  escala: DaEscala[];
  /** A semana foi marcada como visita em Eventos, mesmo que ainda não esteja ligada. */
  semanaDeVisita?: boolean;
  /** Os ids dos territórios que têm foto. */
  comFoto?: number[];
  /** O aviso destacado da tela, para dizer que copiou. */
  anunciar: (mensagem: string) => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const dias = useMemo(() => todosOsDias.filter((x) => x.ativo), [todosOsDias]);
  const visita = campo?.visita ?? null;
  const nomeDe = (id: number) => dirigentes.find((x) => x.id === id)?.nome ?? null;
  /** As saídas de cada dia; o dia sem saída cadastrada conta como uma só. */
  const posicoesDe = (dia: number): number[] => {
    const lugares = lugaresDoDia(saidas, dia);
    return lugares.length === 0 ? [1] : lugares.map((l) => l.posicao);
  };

  /** Quem dirige o lugar na data: a visita, a escala, os fixos do dia, ninguém. */
  const quemDirige = (d: DiaDoCampo, data: string, posicao: number): string[] => {
    if (visita && d.dia_da_semana >= 3) return [visita.superintendente_nome];
    // A visita cadastrada em Eventos vale na mensagem mesmo antes de ligar.
    const sup = campo?.superintendente?.nome;
    if (semanaDeVisita && d.dia_da_semana >= 3 && sup) return [sup];
    const escalado = daEscala(escala, data, posicao)?.dirigente_id ?? null;
    const ids = escalado !== null ? [escalado] : d.dirigentes;
    return ids.flatMap((id) => nomeDe(id) ?? []);
  };

  // Os lugares da semana que não têm saída marcada como "sem saída" e ficaram sem
  // dirigente: a mensagem sai sem o "@", e o aviso leva ao Calendário.
  const semDirigente: string[] = [];
  // Os territórios da mensagem, na ordem em que aparecem, para as fotos.
  const daMensagem: number[] = [];

  const linhas: LinhaDaMensagem[] = dias.flatMap((d) => {
    const data = somarDias(segunda, d.dia_da_semana - 1);
    const numeroDe = (id: number | undefined) =>
      territorios.find((t) => t.id === id)?.numero ?? null;
    const lugares = lugaresDoDia(saidas, d.dia_da_semana);
    return posicoesDe(d.dia_da_semana).flatMap((posicao) => {
      // A saída que não acontece nesta semana não entra na mensagem.
      if (
        (campo?.sem_saida ?? []).some((m) => m.data === data && m.posicao === posicao)
      ) {
        return [];
      }
      const quem = quemDirige(d, data, posicao);
      if (quem.length === 0) {
        const nomeDoDia = DIAS[d.dia_da_semana - 1] ?? "";
        semDirigente.push(
          posicoesDe(d.dia_da_semana).length > 1
            ? `${nomeDoDia} ${posicao}`
            : nomeDoDia,
        );
      }
      // Um lugar pode ter mais de um território em mãos (o fim de semana).
      const doLugar = (campo?.atribuicoes ?? [])
        .filter((x) => x.dia_da_semana === d.dia_da_semana && x.posicao === posicao)
        .sort((x, y) => x.id - y.id);
      daMensagem.push(...doLugar.map((x) => x.territorio_id));
      const variantes = lugares.find((l) => l.posicao === posicao)?.variantes ?? [];
      // A casa é a que a escala diz; sem ela, a do território que está em mãos.
      const idDaCasa =
        daEscala(escala, data, posicao)?.saida_id ?? doLugar[0]?.saida_id ?? null;
      const nomeDaCasa =
        variantes.length > 1
          ? variantes.find((v) => v.id === idDaCasa)?.nome
          : undefined;
      return [
        {
          data,
          dirigentes: quem,
          casa: nomeDaCasa ?? null,
          territorios: doLugar.flatMap((x) => numeroDe(x.territorio_id) ?? []),
        },
      ];
    });
  });

  const texto = mensagemDeSegunda(segunda, linhas);
  const fotos = [...new Set(daMensagem)]
    .filter((id) => comFoto.includes(id))
    .map((id) => ({ id, numero: territorios.find((t) => t.id === id)?.numero }));
  // Só o navegador que sabe compartilhar arquivos mostra o botão: no computador,
  // em geral, não sabe, e lá os links de baixar bastam.
  const [podeCompartilhar] = useState(() => {
    try {
      const teste = new File([""], "teste.jpg", { type: "image/jpeg" });
      return navigator.canShare?.({ files: [teste] }) === true;
    } catch {
      return false;
    }
  });
  const [compartilhando, setCompartilhando] = useState(false);

  async function compartilhar() {
    setErro(null);
    setCompartilhando(true);
    try {
      const arquivos = await Promise.all(fotos.map((f) => fotoComoArquivo(f.id)));
      await navigator.share({ files: arquivos, text: texto });
    } catch (e) {
      // Fechar a janela de compartilhar não é erro.
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setErro("Não foi possível compartilhar. Baixe as fotos pelos links.");
      }
    } finally {
      setCompartilhando(false);
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      anunciar("Mensagem copiada. É só colar no grupo.");
    } catch {
      setErro("Não foi possível copiar. Selecione o texto e copie à mão.");
    }
  }

  return (
    <section className={telas.cartao} aria-labelledby="mensagem">
      <h2 id="mensagem" className={telas.tituloDoCartao}>
        Mensagem de segunda
      </h2>
      <p className={telas.apoio}>
        O texto para o grupo, com o território de cada dia de campo. A mensagem usa o
        que foi salvo na semana do campo, a mesma que está no topo (
        {tituloDaSemana(segunda).toLowerCase()}), e quem dirige vem do Calendário.
      </p>
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}

      {semDirigente.length > 0 && (
        <p className={telas.apoio}>
          Sem dirigente em {semDirigente.join(", ").toLowerCase()}: a linha sai sem o
          "@". Diga quem dirige no <Link to="/territorio/calendario">Calendário</Link>.
        </p>
      )}

      <label className={campos.rotulo} htmlFor="mensagem-texto">
        Mensagem
      </label>
      <textarea
        id="mensagem-texto"
        className={campos.campo}
        readOnly
        rows={Math.max(4, linhas.length + 3)}
        value={texto}
        onFocus={(e) => e.currentTarget.select()}
      />
      <div className={botoes.acoes}>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.primario}`}
          onClick={() => void copiar()}
        >
          Copiar mensagem
        </button>
      </div>
      <p className={campos.apoio}>
        Saída sem território mostra um traço: dê o território na semana do campo. O "@"
        já vai no texto; ao colar no WhatsApp, é só escolher a pessoa.
      </p>

      {fotos.length > 0 && (
        <section className={telas.divisoria} aria-labelledby="fotos-da-semana">
          <h3 id="fotos-da-semana" className={telas.tituloDoCartao}>
            Fotos da semana
          </h3>
          <p className={telas.apoio}>
            As fotos dos territórios da mensagem, para mandar junto.
          </p>
          <ul className={telas.listaDeFotos}>
            {fotos.map((f) => (
              <li key={f.id}>
                <a href={urlParaBaixar(f.id)} download>
                  Baixar o território {f.numero ?? "sem número"}
                </a>
              </li>
            ))}
          </ul>
          {podeCompartilhar && (
            <div className={botoes.acoes}>
              <button
                type="button"
                className={botoes.botao}
                disabled={compartilhando}
                onClick={() => void compartilhar()}
              >
                {compartilhando ? "Preparando…" : "Compartilhar mensagem e fotos"}
              </button>
            </div>
          )}
        </section>
      )}
    </section>
  );
}
