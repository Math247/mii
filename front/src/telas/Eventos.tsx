import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  apagarEvento,
  type Evento,
  FalhaNaApi,
  gravarEvento,
  listarEventos,
  type TipoDeEvento,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import { Cabecalho } from "../componentes/Cabecalho";
import { dataCurta } from "../datas";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { diaDaSemana, quartaDaSemana, somarDias, textoDoEvento } from "../eventos";
import lista from "./Irmas.module.css";
import telas from "./telas.module.css";

const TIPOS: { valor: TipoDeEvento; rotulo: string }[] = [
  { valor: "muda_dia", rotulo: "A reunião muda de dia" },
  { valor: "sem_reuniao", rotulo: "Não há reunião" },
];

/**
 * Eventos da semana: as exceções à reunião de quarta-feira.
 *
 * Escolhe-se qualquer data; o Mii acha a quarta-feira daquela semana, que
 * é como a exceção é guardada. Vale só para essa semana.
 */
export function Eventos({ podeAlterar }: { podeAlterar: boolean }) {
  const hoje = hojeLocal();
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const [data, setData] = useState("");
  const [tipo, setTipo] = useState<TipoDeEvento>("muda_dia");
  const [dia, setDia] = useState("");
  const [descricao, setDescricao] = useState("");
  const [visita, setVisita] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setEventos(await listarEventos(somarDias(hoje, -30), somarDias(hoje, 365)));
    } catch {
      setErro("Não foi possível carregar os eventos.");
    }
  }, [hoje]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const quarta = data ? quartaDaSemana(data) : null;
  // Os dias da semana da reunião, menos a própria quarta.
  const dias = quarta ? [-2, -1, 1, 2, 3, 4].map((n) => somarDias(quarta, n)) : [];

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    setAviso(null);
    if (!quarta) {
      setErro("Escolha uma data da semana.");
      return;
    }
    if (tipo === "muda_dia" && !dia) {
      setErro("Escolha o dia da reunião.");
      return;
    }
    try {
      await gravarEvento(quarta, {
        tipo,
        dia: tipo === "muda_dia" ? dia : null,
        descricao: descricao.trim() || null,
        visita,
      });
      setAviso(`Evento gravado na semana de ${dataCurta(quarta)}.`);
      setData("");
      setDia("");
      setDescricao("");
      setVisita(false);
      await carregar();
    } catch (falha) {
      setErro(
        falha instanceof FalhaNaApi && falha.motivo === "conflito"
          ? "Esta semana já tem partes registradas. Limpe a semana antes de marcá-la sem reunião."
          : "Não foi possível gravar o evento.",
      );
    }
  }

  async function remover(e: Evento) {
    setErro(null);
    setAviso(null);
    try {
      await apagarEvento(e.semana);
      setAviso("Evento removido.");
      await carregar();
    } catch {
      setErro("Não foi possível remover o evento.");
    }
  }

  return (
    <>
      <Cabecalho titulo="Eventos" />

      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      <p role="status" className={telas.apoio}>
        {aviso}
      </p>

      {podeAlterar && (
        <form className={telas.cartao} onSubmit={salvar} noValidate>
          <h2 className={telas.tituloDoCartao}>Marcar um evento</h2>
          <p className={telas.apoio}>
            Vale só para a semana escolhida. Sem evento, a reunião é na quarta-feira.
          </p>

          <div className={campos.grupo}>
            <label className={campos.rotulo} htmlFor="evento-data">
              Uma data da semana
            </label>
            <input
              id="evento-data"
              type="date"
              className={campos.campo}
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
            {quarta && (
              <p className={campos.apoio}>
                Semana da quarta-feira {dataCurta(quarta)}.
              </p>
            )}
          </div>

          <div className={campos.grupo}>
            <label className={campos.rotulo} htmlFor="evento-tipo">
              O que acontece
            </label>
            <select
              id="evento-tipo"
              className={campos.campo}
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoDeEvento)}
            >
              {TIPOS.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.rotulo}
                </option>
              ))}
            </select>
          </div>

          {tipo === "muda_dia" && (
            <div className={campos.grupo}>
              <label className={campos.rotulo} htmlFor="evento-dia">
                Dia da reunião
              </label>
              <select
                id="evento-dia"
                className={campos.campo}
                value={dia}
                onChange={(e) => setDia(e.target.value)}
                disabled={!quarta}
              >
                <option value="">
                  {quarta ? "Escolha o dia" : "Escolha a data antes"}
                </option>
                {dias.map((d) => (
                  <option key={d} value={d}>
                    {diaDaSemana(d)}, {dataCurta(d)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={campos.grupo}>
            <label className={campos.rotulo} htmlFor="evento-texto">
              Descrição (opcional)
            </label>
            <input
              id="evento-texto"
              className={campos.campo}
              maxLength={120}
              placeholder="Ex.: Visita do superintendente"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </div>

          <div className={campos.grupo}>
            <label className={campos.rotulo} htmlFor="evento-visita">
              <input
                id="evento-visita"
                type="checkbox"
                checked={visita}
                onChange={(e) => setVisita(e.target.checked)}
              />{" "}
              É a visita do superintendente
            </label>
            <p className={campos.apoio}>
              Na segunda dessa semana o Território liga a semana da visita sozinho, e o
              De quarta a domingo o Território liga a visita sozinho e usa o
              superintendente como dirigente. Terça segue normal.
            </p>
          </div>

          <div className={botoes.acoes}>
            <button type="submit" className={`${botoes.botao} ${botoes.primario}`}>
              Gravar evento
            </button>
          </div>
        </form>
      )}

      <section className={telas.secao} aria-labelledby="proximos">
        <h2 id="proximos" className={telas.tituloDaSecao}>
          Semanas com evento
        </h2>
        {eventos === null ? (
          <p className={telas.apoio}>Carregando…</p>
        ) : eventos.length === 0 ? (
          <p className={telas.apoio}>Nenhuma semana com evento.</p>
        ) : (
          <ul className={lista.lista}>
            {eventos.map((e) => (
              <li key={e.semana} className={lista.linha}>
                <span className={lista.texto}>
                  <span className={lista.nome}>Semana de {dataCurta(e.semana)}</span>
                  <span className={lista.papel}>{textoDoEvento(e)}</span>
                </span>
                {podeAlterar && (
                  <button
                    type="button"
                    className={`${botoes.botao} ${botoes.secundario}`}
                    onClick={() => void remover(e)}
                  >
                    Remover{" "}
                    <span className={telas.soLeitor}>
                      evento de {dataCurta(e.semana)}
                    </span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
