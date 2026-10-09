import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  atualizarTerritorio,
  criarTerritorio,
  FalhaNaApi,
  type FotosExistentes,
  listarFotos,
  listarTerritorios,
  type Territorio as TerritorioDaApi,
} from "../api/cliente";
import { AbasDoCampo } from "../componentes/AbasDoCampo";
import { Cabecalho } from "../componentes/Cabecalho";
import { CampoDeFoto } from "../componentes/CampoDeFoto";
import { LinkDaFoto } from "../componentes/LinkDaFoto";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { letraDaQuadra } from "../quadras";
import lista from "./Irmas.module.css";
import telas from "./telas.module.css";

type Dados = { numero: number; cor: string | null; quadras: number };

const COR_INICIAL = "#7c3aed";

/** "A", "A e B", "A, B e C": as quadras que um território com `n` tem. */
function nomesDasQuadras(n: number): string {
  const letras = Array.from({ length: n }, (_, i) => letraDaQuadra(i));
  return letras.length <= 1
    ? letras.join("")
    : `${letras.slice(0, -1).join(", ")} e ${letras[letras.length - 1]}`;
}

/** Quantas quadras o território tem: de 1 (só a A) a 26. */
function lerQuadras(texto: string): number | null {
  const n = Number(texto);
  return Number.isInteger(n) && n >= 1 && n <= 26 ? n : null;
}

function CampoDeQuadras({
  id,
  valor,
  aoMudar,
}: {
  id: string;
  valor: string;
  aoMudar: (v: string) => void;
}) {
  const n = lerQuadras(valor);
  return (
    <>
      <label className={campos.rotulo} htmlFor={id}>
        Quadras
      </label>
      <input
        id={id}
        className={campos.campo}
        inputMode="numeric"
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        aria-describedby={`${id}-ajuda`}
      />
      <p id={`${id}-ajuda`} className={campos.apoio}>
        {n === null
          ? "Informe de 1 a 26."
          : `${n} ${n === 1 ? "quadra" : "quadras"}: ${nomesDasQuadras(n)}.`}
      </p>
    </>
  );
}

/**
 * Os territórios: número e cor (escolhida num seletor). Não se
 * apaga: um território sai de uso e pode voltar. Quem dirige e os dias de
 * campo ficam na outra aba.
 */
export function Territorio({ podeAlterar }: { podeAlterar: boolean }) {
  const [territorios, setTerritorios] = useState<TerritorioDaApi[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const [fotos, setFotos] = useState<FotosExistentes>({
    geral: false,
    territorios: [],
  });

  const carregar = useCallback(async () => {
    try {
      setTerritorios(await listarTerritorios());
    } catch {
      setErro("Não foi possível carregar os territórios.");
    }
    // As fotos são um complemento: se não carregarem, o cadastro segue.
    try {
      setFotos(await listarFotos());
    } catch {
      setFotos({ geral: false, territorios: [] });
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
      <Cabecalho titulo="Cadastro do campo" aba="Territórios" />
      <AbasDoCampo />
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

      <section className={telas.cartao} aria-labelledby="mapa">
        <h2 id="mapa" className={telas.tituloDoCartao}>
          Mapa dos territórios
        </h2>
        <CampoDeFoto
          destino="geral"
          rotulo="Foto geral, com os números e as cores"
          existe={fotos.geral}
          podeAlterar={podeAlterar}
          aoMudar={() => void carregar()}
        />
      </section>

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
                temFoto={fotos.territorios.includes(t.id)}
                aoMudarFoto={() => void carregar()}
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
  const [cor, setCor] = useState<string | null>(null);
  const [quadras, setQuadras] = useState("1");
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    const n = Number(numero);
    if (!Number.isInteger(n) || n <= 0) {
      setErro("Informe o número do território.");
      return;
    }
    const q = lerQuadras(quadras);
    if (q === null) {
      setErro("Informe de 1 a 26 quadras.");
      return;
    }
    setErro(null);
    await aoCriar({ numero: n, cor, quadras: q });
    setNumero("");
    setCor(null);
    setQuadras("1");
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
      <CampoDeQuadras id="novas-quadras" valor={quadras} aoMudar={setQuadras} />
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
  temFoto,
  aoMudarFoto,
  podeAlterar,
  aoSalvar,
}: {
  territorio: TerritorioDaApi;
  temFoto: boolean;
  aoMudarFoto: () => void;
  podeAlterar: boolean;
  aoSalvar: (dados: Dados & { ativo: boolean }) => Promise<void>;
}) {
  const [editando, setEditando] = useState(false);
  const [numero, setNumero] = useState(String(territorio.numero));
  const [cor, setCor] = useState<string | null>(territorio.cor);
  const [quadras, setQuadras] = useState(String(territorio.quadras ?? 1));

  async function salvar(ativo: boolean) {
    const n = Number(numero);
    const q = lerQuadras(quadras);
    if (!Number.isInteger(n) || n <= 0 || q === null) return;
    await aoSalvar({ numero: n, cor, ativo, quadras: q });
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
          <span className={lista.papel}>
            {(territorio.quadras ?? 1) === 1 ? "Quadra" : "Quadras"}:{" "}
            {nomesDasQuadras(territorio.quadras ?? 1)}
          </span>
          {temFoto && (
            <span className={lista.papel}>
              <LinkDaFoto
                destino={territorio.id}
                titulo={`Território ${territorio.numero}`}
              >
                Ver a foto{" "}
                <span className={telas.soLeitor}>
                  do território {territorio.numero}
                </span>
              </LinkDaFoto>
            </span>
          )}
        </span>
        {podeAlterar && (
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => setEditando(true)}
          >
            Editar{" "}
            <span className={telas.soLeitor}>território {territorio.numero}</span>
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
        <CampoDeQuadras id={`quadras${sufixo}`} valor={quadras} aoMudar={setQuadras} />
        <CampoDeCor id={`cor${sufixo}`} valor={cor} aoMudar={setCor} />
        <CampoDeFoto
          destino={territorio.id}
          rotulo={`Foto do território ${territorio.numero}`}
          existe={temFoto}
          podeAlterar={podeAlterar}
          aoMudar={aoMudarFoto}
        />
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
