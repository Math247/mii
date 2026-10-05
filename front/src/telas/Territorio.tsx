import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  atualizarTerritorio,
  criarTerritorio,
  type DiaDoCampo,
  type Dirigente,
  FalhaNaApi,
  gravarDiaDoCampo,
  listarDiasDoCampo,
  listarDirigentes,
  listarTerritorios,
  marcarDirigente,
  type Territorio as TerritorioDaApi,
} from "../api/cliente";
import { Cabecalho } from "../componentes/Cabecalho";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import lista from "./Irmas.module.css";
import telas from "./telas.module.css";

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"];

/**
 * O cadastro do território: os territórios, quem dirige o campo e, de
 * segunda a sexta, o dirigente fixo e os territórios preferidos do dia.
 *
 * Sábado e domingo não entram: quem dirige vem de fora, e o dono informa
 * a cada registro. A rodada (o que falta, o que foi feito) vem na parte
 * seguinte.
 */
export function Territorio({ podeAlterar }: { podeAlterar: boolean }) {
  const [territorios, setTerritorios] = useState<TerritorioDaApi[] | null>(null);
  const [irmaos, setIrmaos] = useState<Dirigente[]>([]);
  const [dias, setDias] = useState<DiaDoCampo[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const [t, i, d] = await Promise.all([
        listarTerritorios(),
        listarDirigentes(),
        listarDiasDoCampo(),
      ]);
      setTerritorios(t);
      setIrmaos(i);
      setDias(d);
    } catch {
      setErro("Não foi possível carregar o cadastro do território.");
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
      setErro(mensagemDe(falha));
    }
  }

  const dirigentes = irmaos.filter((i) => i.dirigente);

  return (
    <>
      <Cabecalho titulo="Território" />
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      <p role="status" className={telas.apoio}>
        {aviso}
      </p>

      <section className={telas.secao} aria-labelledby="territorios">
        <h2 id="territorios" className={telas.tituloDaSecao}>
          Territórios
        </h2>
        {podeAlterar && (
          <NovoTerritorio
            aoCriar={(dados) =>
              tentar(() => criarTerritorio(dados), "Território cadastrado.")
            }
          />
        )}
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

      <section className={telas.secao} aria-labelledby="dirigentes">
        <h2 id="dirigentes" className={telas.tituloDaSecao}>
          Dirigentes
        </h2>
        <p className={telas.apoio}>Marque os irmãos que dirigem o campo.</p>
        <ul className={lista.lista}>
          {irmaos.map((i) => (
            <li key={i.id} className={lista.linha}>
              <label>
                <input
                  type="checkbox"
                  checked={i.dirigente}
                  disabled={!podeAlterar}
                  onChange={(e) =>
                    void tentar(
                      () => marcarDirigente(i.id, e.target.checked),
                      "Marca salva.",
                    )
                  }
                />{" "}
                {i.nome}
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section className={telas.secao} aria-labelledby="dias">
        <h2 id="dias" className={telas.tituloDaSecao}>
          Dias do campo
        </h2>
        <p className={telas.apoio}>
          O dirigente fixo de cada dia e os territórios preferidos, do mais para o menos
          preferido. Sábado e domingo você informa a cada registro.
        </p>
        {dias.map((d) => (
          <FormularioDoDia
            key={`${d.dia_da_semana}-${d.dirigente_id}-${d.preferencias.join(",")}`}
            dia={d}
            dirigentes={dirigentes}
            territorios={territorios ?? []}
            podeAlterar={podeAlterar}
            aoSalvar={(dados) =>
              tentar(
                () => gravarDiaDoCampo(d.dia_da_semana, dados),
                `${DIAS[d.dia_da_semana - 1]} salva.`,
              )
            }
          />
        ))}
      </section>
    </>
  );
}

function mensagemDe(falha: unknown): string {
  if (falha instanceof FalhaNaApi) {
    if (falha.motivo === "conflito") {
      return falha.detalhe === "dirigente_fixo"
        ? "Este irmão é dirigente fixo de um dia. Tire-o do dia antes de tirar a marca."
        : "Já existe um território com este número.";
    }
    if (falha.motivo === "invalido") return "Confira os dados informados.";
  }
  return "Não foi possível salvar.";
}

type Dados = { numero: number; nome: string | null; cor: string | null };

function NovoTerritorio({ aoCriar }: { aoCriar: (dados: Dados) => Promise<void> }) {
  const [numero, setNumero] = useState("");
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState("");

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    const n = Number(numero);
    if (!Number.isInteger(n) || n <= 0) return;
    await aoCriar({ numero: n, nome: nome.trim() || null, cor: cor.trim() || null });
    setNumero("");
    setNome("");
    setCor("");
  }

  return (
    <form className={telas.cartao} onSubmit={enviar} noValidate>
      <h3 className={telas.tituloDoCartao}>Novo território</h3>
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
      <label className={campos.rotulo} htmlFor="novo-nome">
        Nome (opcional)
      </label>
      <input
        id="novo-nome"
        className={campos.campo}
        value={nome}
        onChange={(e) => setNome(e.target.value)}
      />
      <label className={campos.rotulo} htmlFor="nova-cor">
        Cor (opcional)
      </label>
      <input
        id="nova-cor"
        className={campos.campo}
        value={cor}
        onChange={(e) => setCor(e.target.value)}
      />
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
  const [cor, setCor] = useState(territorio.cor ?? "");

  async function salvar(ativo: boolean) {
    const n = Number(numero);
    if (!Number.isInteger(n) || n <= 0) return;
    await aoSalvar({
      numero: n,
      nome: nome.trim() || null,
      cor: cor.trim() || null,
      ativo,
    });
    setEditando(false);
  }

  if (!editando) {
    return (
      <li className={lista.linha}>
        <span className={lista.texto}>
          <span className={lista.nome}>
            Território {territorio.numero}
            {!territorio.ativo && " (fora de uso)"}
          </span>
          <span className={lista.papel}>
            {[territorio.nome, territorio.cor].filter(Boolean).join(" · ") || "—"}
          </span>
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
        <label className={campos.rotulo} htmlFor={`cor${sufixo}`}>
          Cor
        </label>
        <input
          id={`cor${sufixo}`}
          className={campos.campo}
          value={cor}
          onChange={(e) => setCor(e.target.value)}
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

function FormularioDoDia({
  dia,
  dirigentes,
  territorios,
  podeAlterar,
  aoSalvar,
}: {
  dia: DiaDoCampo;
  dirigentes: Dirigente[];
  territorios: TerritorioDaApi[];
  podeAlterar: boolean;
  aoSalvar: (dados: {
    dirigente_id: number | null;
    preferencias: number[];
  }) => Promise<void>;
}) {
  const numeroDe = new Map(territorios.map((t) => [t.id, t.numero]));
  const idDe = new Map(territorios.filter((t) => t.ativo).map((t) => [t.numero, t.id]));
  const [dirigente, setDirigente] = useState(
    dia.dirigente_id === null ? "" : String(dia.dirigente_id),
  );
  const [texto, setTexto] = useState(
    dia.preferencias.map((id) => numeroDe.get(id) ?? "?").join(", "),
  );
  const [erro, setErro] = useState<string | null>(null);
  const nomeDoDia = DIAS[dia.dia_da_semana - 1] ?? "";

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    const numeros = texto
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map(Number);
    const ids: number[] = [];
    for (const n of numeros) {
      const id = idDe.get(n);
      if (id === undefined) {
        setErro(
          `O território ${Number.isNaN(n) ? "informado" : n} não existe ou está fora de uso.`,
        );
        return;
      }
      if (ids.includes(id)) {
        setErro(`O território ${n} aparece mais de uma vez.`);
        return;
      }
      ids.push(id);
    }
    await aoSalvar({
      dirigente_id: dirigente === "" ? null : Number(dirigente),
      preferencias: ids,
    });
  }

  return (
    <form className={telas.cartao} onSubmit={salvar} noValidate>
      <h3 className={telas.tituloDoCartao}>{nomeDoDia}</h3>
      <label className={campos.rotulo} htmlFor={`dirigente-${dia.dia_da_semana}`}>
        Dirigente fixo
      </label>
      <select
        id={`dirigente-${dia.dia_da_semana}`}
        className={campos.campo}
        value={dirigente}
        disabled={!podeAlterar}
        onChange={(e) => setDirigente(e.target.value)}
      >
        <option value="">Nenhum</option>
        {dirigentes.map((d) => (
          <option key={d.id} value={d.id}>
            {d.nome}
          </option>
        ))}
      </select>
      <label className={campos.rotulo} htmlFor={`pref-${dia.dia_da_semana}`}>
        Territórios preferidos
      </label>
      <input
        id={`pref-${dia.dia_da_semana}`}
        className={campos.campo}
        value={texto}
        disabled={!podeAlterar}
        placeholder="Ex.: 3, 7, 12"
        onChange={(e) => setTexto(e.target.value)}
        aria-describedby={`pref-apoio-${dia.dia_da_semana}`}
      />
      <p className={campos.apoio} id={`pref-apoio-${dia.dia_da_semana}`}>
        Números separados por vírgula, o mais preferido primeiro.
      </p>
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
      {podeAlterar && (
        <div className={botoes.acoes}>
          <button type="submit" className={`${botoes.botao} ${botoes.primario}`}>
            Salvar {nomeDoDia.toLowerCase()}
          </button>
        </div>
      )}
    </form>
  );
}
