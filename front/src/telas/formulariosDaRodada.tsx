import { type FormEvent, useEffect, useState } from "react";
import {
  buscarProposta,
  type DiaDoCampo,
  type Dirigente,
  FalhaNaApi,
  registrarFeito,
  type Territorio,
  type Troca,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import telas from "./telas.module.css";
import { DIAS, type Precisa } from "./useRodada";

type TrocaPendente = {
  dados: { territorio_id: number; data: string; dirigente_id: number };
  // Quem tem o território feito: um dirigente, ou o dia (sem dirigente).
  comDirigente: number | null;
  comDia: number;
  deixou: number;
};

export function Proposto({
  precisa,
  nome,
  territorios,
  aoDar,
  aoDispensar,
}: {
  precisa: Precisa;
  nome: string;
  territorios: Territorio[];
  aoDar: (territorioId: number) => Promise<void>;
  aoDispensar: () => void;
}) {
  const [proposto, setProposto] = useState<number | null>(null);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [escolhido, setEscolhido] = useState("");

  useEffect(() => {
    let atual = true;
    buscarProposta(precisa.dia_da_semana)
      .then((p) => {
        if (!atual) return;
        setProposto(p.territorio_id);
        setMotivo(p.motivo);
        setEscolhido(p.territorio_id === null ? "" : String(p.territorio_id));
      })
      .catch(() => {});
    return () => {
      atual = false;
    };
  }, [precisa.dia_da_semana]);

  const dia = DIAS[precisa.dia_da_semana - 1]?.toLowerCase();
  const numero = territorios.find((t) => t.id === proposto)?.numero;
  const porque =
    motivo === "preferido"
      ? `é o preferido de ${dia} que ainda falta`
      : motivo === "qualquer"
        ? "é o de menor número que falta"
        : motivo === "rodada_completa"
          ? "a rodada está completa"
          : motivo === "todos_em_maos"
            ? "os que faltam já estão com outros dirigentes"
            : "";

  return (
    <section className={telas.cartao} aria-label={`Próximo território de ${nome}`}>
      <h2 className={telas.tituloDoCartao}>{nome} precisa de um território</h2>
      <p className={telas.apoio}>
        {proposto === null
          ? `Sem proposta: ${porque}.`
          : `Proposta: território ${numero ?? proposto}, porque ${porque}.`}
      </p>
      <label
        className={campos.rotulo}
        htmlFor={`escolha-${precisa.dirigente_id ?? "dia"}-${precisa.dia_da_semana}`}
      >
        Território
      </label>
      <select
        id={`escolha-${precisa.dirigente_id ?? "dia"}-${precisa.dia_da_semana}`}
        className={campos.campo}
        value={escolhido}
        onChange={(e) => setEscolhido(e.target.value)}
      >
        <option value="">Escolha</option>
        {territorios.map((t) => (
          <option key={t.id} value={t.id}>
            Território {t.numero}
          </option>
        ))}
      </select>
      <div className={botoes.acoes}>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.primario}`}
          disabled={escolhido === ""}
          onClick={() => void aoDar(Number(escolhido))}
        >
          Dar este território
        </button>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario}`}
          onClick={aoDispensar}
        >
          Agora não
        </button>
      </div>
    </section>
  );
}

export function FormularioFeito({
  territorios,
  dirigentes,
  numeroDe,
  nomeDe,
  titularDe,
  aoRegistrar,
  aoFalhar,
}: {
  territorios: Territorio[];
  dirigentes: Dirigente[];
  numeroDe: (id: number) => number | string;
  nomeDe: (id: number) => string;
  titularDe: (id: number | null, dia: number) => string;
  aoRegistrar: (r: {
    rodada_encerrada: boolean;
    precisam_de_territorio: Precisa[];
  }) => void;
  aoFalhar: (mensagem: string) => void;
}) {
  const [territorio, setTerritorio] = useState("");
  const [dirigente, setDirigente] = useState("");
  const [data, setData] = useState(hojeLocal());
  const [pendente, setPendente] = useState<TrocaPendente | null>(null);

  async function enviar(dados: TrocaPendente["dados"], troca?: Troca) {
    try {
      aoRegistrar(await registrarFeito({ ...dados, troca }));
      setPendente(null);
      setTerritorio("");
    } catch (falha) {
      if (falha instanceof FalhaNaApi && falha.detalhe === "troca_pendente") {
        setPendente({
          dados,
          comDirigente:
            falha.extras?.com_dirigente == null
              ? null
              : Number(falha.extras.com_dirigente),
          comDia: Number(falha.extras?.com_dia),
          deixou: Number(falha.extras?.deixou),
        });
        return;
      }
      aoFalhar(
        falha instanceof FalhaNaApi && falha.detalhe === "ja_feito"
          ? "Este território já foi feito nesta rodada."
          : "Não foi possível registrar.",
      );
    }
  }

  function submeter(evento: FormEvent) {
    evento.preventDefault();
    if (!territorio || !dirigente) {
      aoFalhar("Escolha o território e o dirigente.");
      return;
    }
    void enviar({
      territorio_id: Number(territorio),
      data,
      dirigente_id: Number(dirigente),
    });
  }

  return (
    <form className={telas.cartao} onSubmit={submeter} noValidate>
      <h2 className={telas.tituloDoCartao}>Registrar território feito</h2>
      <p className={telas.apoio}>
        Use quando um dirigente terminar um território, ou para lançar o que já foi
        feito nesta rodada.
      </p>
      <label className={campos.rotulo} htmlFor="feito-territorio">
        Território
      </label>
      <select
        id="feito-territorio"
        className={campos.campo}
        value={territorio}
        onChange={(e) => setTerritorio(e.target.value)}
      >
        <option value="">Escolha</option>
        {territorios.map((t) => (
          <option key={t.id} value={t.id}>
            Território {t.numero}
          </option>
        ))}
      </select>
      <label className={campos.rotulo} htmlFor="feito-dirigente">
        Quem fez
      </label>
      <select
        id="feito-dirigente"
        className={campos.campo}
        value={dirigente}
        onChange={(e) => setDirigente(e.target.value)}
      >
        <option value="">Escolha</option>
        {dirigentes.map((d) => (
          <option key={d.id} value={d.id}>
            {d.nome}
          </option>
        ))}
      </select>
      <label className={campos.rotulo} htmlFor="feito-data">
        Data
      </label>
      <input
        id="feito-data"
        type="date"
        className={campos.campo}
        value={data}
        onChange={(e) => setData(e.target.value)}
      />
      <div className={botoes.acoes}>
        <button type="submit" className={`${botoes.botao} ${botoes.primario}`}>
          Registrar
        </button>
      </div>

      {pendente && (
        <div role="alert" className={telas.cartao}>
          <p>
            {nomeDe(pendente.dados.dirigente_id)} fez o território{" "}
            {numeroDe(pendente.dados.territorio_id)}, que estava com{" "}
            {titularDe(pendente.comDirigente, pendente.comDia)}. O território{" "}
            {numeroDe(pendente.deixou)} de {nomeDe(pendente.dados.dirigente_id)}{" "}
            continua pendente. Vamos trocar?
          </p>
          <div className={botoes.acoes}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.primario}`}
              onClick={() => void enviar(pendente.dados, "outro_fica_com_o_meu")}
            >
              {titularDe(pendente.comDirigente, pendente.comDia)} fica com o{" "}
              {numeroDe(pendente.deixou)}
            </button>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => void enviar(pendente.dados, "eu_fico_com_o_meu")}
            >
              {nomeDe(pendente.dados.dirigente_id)} continua com o{" "}
              {numeroDe(pendente.deixou)}
            </button>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => setPendente(null)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

export function FormularioAtribuir({
  territorios,
  dirigentes,
  dias,
  aoAtribuir,
}: {
  territorios: Territorio[];
  dirigentes: Dirigente[];
  dias: DiaDoCampo[];
  aoAtribuir: (p: Precisa, territorioId: number) => Promise<void>;
}) {
  const [dirigente, setDirigente] = useState("");
  const [dia, setDia] = useState("");
  const [territorio, setTerritorio] = useState("");

  // Num dia com dirigentes fixos (a terça, por exemplo), o território é do
  // dia e vale para todos eles: não se escolhe dirigente.
  const doDia = dias.find((d) => d.dia_da_semana === Number(dia));
  const compartilhado = (doDia?.dirigentes.length ?? 0) > 0;

  return (
    <form
      className={telas.cartao}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!dia || !territorio || (!compartilhado && !dirigente)) return;
        void aoAtribuir(
          {
            dirigente_id: compartilhado ? null : Number(dirigente),
            dia_da_semana: Number(dia),
          },
          Number(territorio),
        );
      }}
    >
      <h2 className={telas.tituloDoCartao}>Dar um território</h2>
      <p className={telas.apoio}>
        Dá um território ao dia, no lugar do que havia. O Mii avisa se ele já foi feito,
        se está com outro ou se não é o proposto.
      </p>
      <label className={campos.rotulo} htmlFor="dar-dia">
        Dia
      </label>
      <select
        id="dar-dia"
        className={campos.campo}
        value={dia}
        onChange={(e) => setDia(e.target.value)}
      >
        <option value="">Escolha</option>
        {DIAS.map((nome, i) => (
          <option key={nome} value={i + 1}>
            {nome}
          </option>
        ))}
      </select>
      {dia !== "" &&
        (compartilhado ? (
          <p className={campos.apoio}>
            O território é do dia: vale para todos os dirigentes dele.
          </p>
        ) : (
          <>
            <label className={campos.rotulo} htmlFor="dar-dirigente">
              Dirigente
            </label>
            <select
              id="dar-dirigente"
              className={campos.campo}
              value={dirigente}
              onChange={(e) => setDirigente(e.target.value)}
            >
              <option value="">Escolha</option>
              {dirigentes.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
            </select>
          </>
        ))}
      <label className={campos.rotulo} htmlFor="dar-territorio">
        Território
      </label>
      <select
        id="dar-territorio"
        className={campos.campo}
        value={territorio}
        onChange={(e) => setTerritorio(e.target.value)}
      >
        <option value="">Escolha</option>
        {territorios.map((t) => (
          <option key={t.id} value={t.id}>
            Território {t.numero}
          </option>
        ))}
      </select>
      <div className={botoes.acoes}>
        <button type="submit" className={`${botoes.botao} ${botoes.primario}`}>
          Dar território
        </button>
      </div>
    </form>
  );
}
