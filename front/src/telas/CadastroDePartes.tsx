import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { listarTiposDeParte, type TipoDeParte } from "../api/cliente";
import { Aviso } from "../componentes/Aviso";
import { Cabecalho } from "../componentes/Cabecalho";
import botoes from "../estilos/botoes.module.css";
import { juntarNomes } from "../grupos";
import voltar from "./FormularioIrma.module.css";
import { useRecado } from "./Irmas";
import estilo from "./Irmas.module.css";
import telas from "./telas.module.css";

type Estado =
  | { nome: "carregando" }
  | { nome: "erro" }
  | { nome: "pronta"; tipos: TipoDeParte[] };

/**
 * O Cadastro de partes: as partes que a reunião pode ter, e quem pode
 * fazer cada uma.
 *
 * **A ordem só serve para listar, e não se edita** (decisão do dono). A
 * Leitura da Bíblia vem primeiro, porque é a única parte com lugar fixo
 * na semana; as outras, na ordem em que foram cadastradas. A ordem da
 * reunião vem do Hourglass, a cada semana.
 *
 * Mora na coluna lateral (e no Início), e não na barra de baixo: é
 * configuração, de duas vezes por ano.
 * Quem só consulta vê a lista inteira, em modo de leitura, sem botão e
 * com linhas que não são links.
 */
export function CadastroDePartes({ podeAlterar }: { podeAlterar: boolean }) {
  const [estado, setEstado] = useState<Estado>({ nome: "carregando" });
  const recado = useRecado();
  const blocoDeErro = useRef<HTMLDivElement>(null);
  const ultimoPedido = useRef(0);

  const carregar = useCallback(async () => {
    const este = ++ultimoPedido.current;
    setEstado({ nome: "carregando" });
    try {
      const tipos = await listarTiposDeParte(true);
      if (este !== ultimoPedido.current) return;
      setEstado({ nome: "pronta", tipos });
    } catch {
      if (este !== ultimoPedido.current) return;
      setEstado({ nome: "erro" });
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (estado.nome === "erro") blocoDeErro.current?.focus();
  }, [estado.nome]);

  const tipos = estado.nome === "pronta" ? estado.tipos : [];
  const ativas = tipos.filter((t) => t.ativo);
  const desativadas = tipos.filter((t) => !t.ativo);

  return (
    <>
      <Link to="/" className={voltar.voltar}>
        <span aria-hidden="true">‹</span> Início
      </Link>

      {recado && <Aviso texto={recado.aviso} />}

      <Cabecalho
        titulo="Cadastro de partes"
        apoio="As partes que a reunião pode ter, e quem pode fazer cada uma."
      />

      {podeAlterar && (
        <Link to="/partes/nova" className={`${botoes.botao} ${botoes.primario}`}>
          Cadastrar parte
        </Link>
      )}

      {estado.nome === "carregando" && (
        <p className={telas.apoio} aria-live="polite">
          Carregando…
        </p>
      )}

      {estado.nome === "erro" && (
        <div className={estilo.erro} ref={blocoDeErro} tabIndex={-1} role="alert">
          <p className={estilo.textoDoErro}>
            Não foi possível carregar as partes. Verifique a internet.
          </p>
          <button
            type="button"
            className={`${botoes.botao} ${botoes.secundario}`}
            onClick={() => void carregar()}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {ativas.length > 0 && (
        <ul className={estilo.lista}>
          {ativas.map((tipo) => (
            <Linha
              key={tipo.id}
              tipo={tipo}
              ativas={ativas}
              podeAlterar={podeAlterar}
              destacar={recado?.destaque === tipo.id}
            />
          ))}
        </ul>
      )}

      {desativadas.length > 0 && (
        <details className={estilo.desativadas}>
          <summary>Mostrar desativadas ({desativadas.length})</summary>
          <ul className={estilo.lista}>
            {desativadas.map((tipo) => (
              <Linha
                key={tipo.id}
                tipo={tipo}
                ativas={ativas}
                podeAlterar={podeAlterar}
                destacar={recado?.destaque === tipo.id}
              />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/**
 * "Irmãs, em dupla", "Irmãos, sozinho" ou os dois: para quem e **como**,
 * numa frase só. O como é o que mais muda o resto do sistema -- uma parte
 * de irmão tem um campo, uma de irmã tem dois.
 */
export function paraQuem(
  tipo: Pick<TipoDeParte, "para_irmas" | "para_irmaos">,
): string {
  if (tipo.para_irmas && tipo.para_irmaos) return "Irmãs, em dupla, e irmãos, sozinho";
  return tipo.para_irmas ? "Irmãs, em dupla" : "Irmãos, sozinho";
}

/**
 * As outras partes ativas de irmãos que dividem a fila com esta. Uma
 * regra que o sistema garante sem dizer em lugar nenhum parece defeito:
 * é por isso que a lista e o formulário dizem com quem a parte anda.
 */
export function andaJuntoCom(tipo: TipoDeParte, ativas: TipoDeParte[]): TipoDeParte[] {
  if (!tipo.para_irmaos) return [];
  return ativas.filter(
    (t) => t.id !== tipo.id && t.para_irmaos && t.fila === tipo.fila,
  );
}

function Linha({
  tipo,
  ativas,
  podeAlterar,
  destacar,
}: {
  tipo: TipoDeParte;
  ativas: TipoDeParte[];
  podeAlterar: boolean;
  destacar: boolean;
}) {
  const quem = paraQuem(tipo);
  const juntas = tipo.ativo ? andaJuntoCom(tipo, ativas) : [];
  const junto =
    juntas.length > 0
      ? `Para irmãos, anda junto com ${juntarNomes(juntas.map((t) => t.nome))}.`
      : null;

  const conteudo = (
    <>
      <span className={estilo.texto}>
        <span className={estilo.nome}>{tipo.nome}</span>
        <span className={estilo.papel}>{quem}</span>
        {junto && <span className={estilo.papel}>{junto}</span>}
        {!tipo.ativo && <span className={estilo.etiqueta}>Desativada</span>}
      </span>
      {podeAlterar && (
        <span className={estilo.seta} aria-hidden="true">
          ›
        </span>
      )}
    </>
  );

  return (
    <li>
      {podeAlterar ? (
        <Link
          to={`/partes/${tipo.id}/editar`}
          className={`${estilo.linha} ${destacar ? estilo.destaque : ""}`}
          aria-label={[
            tipo.nome,
            quem.toLowerCase(),
            junto?.toLowerCase().replace(/,|\./g, ""),
            tipo.ativo ? null : "desativada",
            "editar parte",
          ]
            .filter(Boolean)
            .join(", ")}
        >
          {conteudo}
        </Link>
      ) : (
        <div className={estilo.linha}>{conteudo}</div>
      )}
    </li>
  );
}
