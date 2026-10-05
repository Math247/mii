import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  atualizarTerritorio,
  criarTerritorio,
  FalhaNaApi,
  listarTerritorios,
  type Territorio as TerritorioDaApi,
} from "../api/cliente";
import { AbasDoTerritorio } from "../componentes/AbasDoTerritorio";
import { Cabecalho } from "../componentes/Cabecalho";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import lista from "./Irmas.module.css";
import telas from "./telas.module.css";

type Dados = { numero: number; nome: string | null; cor: string | null };

const COR_INICIAL = "#7c3aed";

/**
 * Os territórios: número, nome e cor (escolhida num seletor). Não se
 * apaga: um território sai de uso e pode voltar. Quem dirige e os dias de
 * campo ficam na outra aba.
 */
export function Territorio({ podeAlterar }: { podeAlterar: boolean }) {
  const [territorios, setTerritorios] = useState<TerritorioDaApi[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setTerritorios(await listarTerritorios());
    } catch {
      setErro("Não foi possível carregar os territórios.");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function tentar(acao: () => Promise<unknown>, ok: string) {
    setErro(null);
    setAviso(null);
    try {
      await acao();
      setAviso(ok);
      await carregar();
    } catch (falha) {
      setErro(
        falha instanceof FalhaNaApi && falha.motivo === "conflito"
          ? "Já existe um território com este número."
          : "Não foi possível salvar.",
      );
    }
  }

  return (
    <>
      <Cabecalho titulo="Território" />
      <AbasDoTerritorio />
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      <p role="status" className={telas.apoio}>
        {aviso}
      </p>

      {podeAlterar && (
        <NovoTerritorio
          aoCriar={(dados) =>
            tentar(() => criarTerritorio(dados), "Território cadastrado.")
          }
        />
      )}

      <section className={telas.secao} aria-labelledby="territorios">
        <h2 id="territorios" className={telas.tituloDaSecao}>
          Territórios
        </h2>
        {territorios === null ? (
          <p className={telas.apoio}>Carregando…</p>
        ) : territorios.length === 0 ? (
          <p className={telas.apoio}>Nenhum território cadastrado.</p>
        ) : (
          <ul className={lista.lista}>
            {territorios.map((t) => (
              <LinhaDoTerritorio
                key={t.id}
                territorio={t}
                podeAlterar={podeAlterar}
                aoSalvar={(dados) =>
                  tentar(() => atualizarTerritorio(t.id, dados), "Território salvo.")
                }
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/**
 * A cor do território. Sem cor, um botão a escolhe; com cor, o seletor do
 * navegador troca o valor e um botão a tira. O seletor nunca fica
 * desabilitado: um controle apagado não explica como se liga.
 */
function CampoDeCor({
  id,
  valor,
  aoMudar,
}: {
  id: string;
  valor: string | null;
  aoMudar: (cor: string | null) => void;
}) {
  return (
    <div className={campos.grupo}>
      {valor === null ? (
        <div className={botoes.acoes}>
          <span className={campos.rotulo}>Cor</span>
          <span className={telas.apoio}>Sem cor.</span>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => aoMudar(COR_INICIAL)}
          >
            Escolher cor
          </button>
        </div>
      ) : (
        <div className={botoes.acoes}>
          <label className={campos.rotulo} htmlFor={id}>
            Cor
          </label>
          <input
            id={id}
            type="color"
            value={valor}
            onChange={(e) => aoMudar(e.target.value)}
          />
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => aoMudar(null)}
          >
            Tirar a cor
          </button>
        </div>
      )}
    </div>
  );
}

function NovoTerritorio({ aoCriar }: { aoCriar: (dados: Dados) => Promise<void> }) {
  const [numero, setNumero] = useState("");
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    const n = Number(numero);
    if (!Number.isInteger(n) || n <= 0) {
      setErro("Informe o número do território.");
      return;
    }
    setErro(null);
    await aoCriar({ numero: n, nome: nome.trim() || null, cor });
    setNumero("");
    setNome("");
    setCor(null);
  }

  return (
    <form className={telas.cartao} onSubmit={enviar} noValidate>
      <h2 className={telas.tituloDoCartao}>Novo território</h2>
      <label className={campos.rotulo} htmlFor="novo-numero">
        Número
      </label>
      <input
        id="novo-numero"
        className={campos.campo}
        inputMode="numeric"
        value={numero}
        onChange={(e) => setNumero(e.target.value)}
      />
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      <label className={campos.rotulo} htmlFor="novo-nome">
        Nome (opcional)
      </label>
      <input
        id="novo-nome"
        className={campos.campo}
        value={nome}
        onChange={(e) => setNome(e.target.value)}
      />
      <CampoDeCor id="nova-cor" valor={cor} aoMudar={setCor} />
      <div className={botoes.acoes}>
        <button type="submit" className={`${botoes.botao} ${botoes.primario}`}>
          Cadastrar território
        </button>
      </div>
    </form>
  );
}

function LinhaDoTerritorio({
  territorio,
  podeAlterar,
  aoSalvar,
}: {
  territorio: TerritorioDaApi;
  podeAlterar: boolean;
  aoSalvar: (dados: Dados & { ativo: boolean }) => Promise<void>;
}) {
  const [editando, setEditando] = useState(false);
  const [numero, setNumero] = useState(String(territorio.numero));
  const [nome, setNome] = useState(territorio.nome ?? "");
  const [cor, setCor] = useState<string | null>(territorio.cor);

  async function salvar(ativo: boolean) {
    const n = Number(numero);
    if (!Number.isInteger(n) || n <= 0) return;
    await aoSalvar({ numero: n, nome: nome.trim() || null, cor, ativo });
    setEditando(false);
  }

  if (!editando) {
    return (
      <li className={lista.linha}>
        <span className={lista.texto}>
          <span className={lista.nome}>
            {territorio.cor && (
              <span
                className={telas.amostra}
                style={{ backgroundColor: territorio.cor }}
                aria-hidden="true"
              />
            )}
            Território {territorio.numero}
            {!territorio.ativo && " (fora de uso)"}
          </span>
          <span className={lista.papel}>{territorio.nome ?? "—"}</span>
        </span>
        {podeAlterar && (
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => setEditando(true)}
          >
            Editar
            <span className={telas.soLeitor}> território {territorio.numero}</span>
          </button>
        )}
      </li>
    );
  }

  const sufixo = `-${territorio.id}`;
  return (
    <li className={lista.linha}>
      <div className={telas.cartao}>
        <label className={campos.rotulo} htmlFor={`numero${sufixo}`}>
          Número
        </label>
        <input
          id={`numero${sufixo}`}
          className={campos.campo}
          inputMode="numeric"
          value={numero}
          onChange={(e) => setNumero(e.target.value)}
        />
        <label className={campos.rotulo} htmlFor={`nome${sufixo}`}>
          Nome
        </label>
        <input
          id={`nome${sufixo}`}
          className={campos.campo}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <CampoDeCor id={`cor${sufixo}`} valor={cor} aoMudar={setCor} />
        <div className={botoes.acoes}>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.primario}`}
            onClick={() => void salvar(territorio.ativo)}
          >
            Salvar
          </button>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => void salvar(!territorio.ativo)}
          >
            {territorio.ativo ? "Tirar de uso" : "Voltar ao uso"}
          </button>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => setEditando(false)}
          >
            Cancelar
          </button>
        </div>
      </div>
    </li>
  );
}
