import { type FormEvent, useState } from "react";
import {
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

type TrocaPendente = {
  dados: {
    territorio_id: number;
    data: string;
    dirigente_id: number;
    pegou?: string;
  };
  // Quem tem o território feito: um dirigente (dados antigos), ou o dia.
  comDirigente: number | null;
  comDia: number;
  deixou: number;
};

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
  aoRegistrar: () => void;
  aoFalhar: (mensagem: string) => void;
}) {
  const [territorio, setTerritorio] = useState("");
  const [dirigente, setDirigente] = useState("");
  const [data, setData] = useState(hojeLocal());
  // Opcional: o dia em que o dirigente saiu com o território.
  const [pegou, setPegou] = useState("");
  const [pendente, setPendente] = useState<TrocaPendente | null>(null);

  async function enviar(dados: TrocaPendente["dados"], troca?: Troca) {
    try {
      await registrarFeito({ ...dados, troca });
      aoRegistrar();
      setPendente(null);
      setTerritorio("");
      setPegou("");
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
          ? "Este território já foi registrado nesta data."
          : falha instanceof FalhaNaApi && falha.detalhe === "semana_fechada"
            ? "Essa semana já foi fechada e não se altera mais. Corrija pelo Relatório."
            : falha instanceof FalhaNaApi &&
                falha.detalhe === "pegou_depois_de_entregar"
              ? "O dia em que pegou não pode vir depois do dia em que entregou."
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
    if (pegou && pegou > data) {
      aoFalhar("O dia em que pegou não pode vir depois do dia em que entregou.");
      return;
    }
    void enviar({
      territorio_id: Number(territorio),
      data,
      dirigente_id: Number(dirigente),
      pegou: pegou || undefined,
    });
  }

  return (
    <form className={telas.formularioDeFeito} onSubmit={submeter} noValidate>
      <p className={telas.apoio}>
        Para o que não passou pela semana do campo: um território que ninguém tinha em
        mãos, ou um dirigente que fez outro território em vez do que recebeu. Para o
        caso comum, use o "Terminou" no cartão da saída. O território registrado aqui
        vai para o fim da fila.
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
      <label className={campos.rotulo} htmlFor="feito-pegou">
        Dia em que pegou (opcional)
      </label>
      <input
        id="feito-pegou"
        type="date"
        className={campos.campo}
        value={pegou}
        onChange={(e) => setPegou(e.target.value)}
      />
      <label className={campos.rotulo} htmlFor="feito-data">
        Dia em que entregou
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
