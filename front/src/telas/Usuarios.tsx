import { useCallback, useEffect, useState } from "react";
import {
  alterarUsuario,
  FalhaNaApi,
  gerarConvite,
  listarUsuarios,
  PAPEL_ADMINISTRADOR,
  PAPEL_TERRITORIO,
  type UsuarioDaLista,
} from "../api/cliente";
import { Cabecalho } from "../componentes/Cabecalho";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import lista from "./Irmas.module.css";
import estilo from "./telas.module.css";

const ROTULO_DO_PAPEL: Record<string, string> = {
  administrador: "Acesso a tudo",
  territorio: "Território: altera o campo, vê o resto",
  consulta: "Só consulta",
};

/** Os papéis, na ordem em que aparecem nas listas de escolha. */
const PAPEIS = [PAPEL_ADMINISTRADOR, PAPEL_TERRITORIO, "consulta"];

/**
 * Administração de usuários e convites. Só o administrador chega aqui.
 *
 * Uma conta só nasce por convite: o administrador gera um link de uso
 * único, que vale por 7 dias, e o manda pelo WhatsApp. O link aparece uma
 * vez só -- o servidor guarda apenas o hash do token.
 */
export function Usuarios({ podeAlterar }: { podeAlterar: boolean }) {
  const [usuarios, setUsuarios] = useState<UsuarioDaLista[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [papelDoConvite, setPapelDoConvite] = useState(PAPEL_ADMINISTRADOR);
  const [link, setLink] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setUsuarios(await listarUsuarios());
    } catch {
      setErro("Não foi possível carregar os usuários.");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function mudar(u: UsuarioDaLista, mudanca: Partial<UsuarioDaLista>) {
    setErro(null);
    try {
      await alterarUsuario(u.id, {
        papel: mudanca.papel ?? u.papel,
        ativo: mudanca.ativo ?? u.ativo,
      });
      await carregar();
    } catch (falha) {
      setErro(
        falha instanceof FalhaNaApi && falha.motivo === "conflito"
          ? "Você não pode tirar o seu próprio acesso de administrador."
          : "Não foi possível salvar a alteração.",
      );
    }
  }

  async function convidar() {
    setErro(null);
    setCopiado(false);
    try {
      const convite = await gerarConvite(papelDoConvite);
      setLink(`${window.location.origin}/convite/${convite.token}`);
    } catch {
      setErro("Não foi possível gerar o convite.");
    }
  }

  async function copiar() {
    if (link === null) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
    } catch {
      setErro("Não foi possível copiar. Selecione o link e copie à mão.");
    }
  }

  return (
    <>
      <Cabecalho titulo="Usuários" />

      {erro !== null && (
        <p role="alert" className={estilo.apoio}>
          {erro}
        </p>
      )}

      {podeAlterar && (
        <section className={estilo.cartao} aria-labelledby="convidar">
          <h2 id="convidar" className={estilo.tituloDoCartao}>
            Convidar alguém
          </h2>
          <p className={estilo.apoio}>
            O link vale por 7 dias e só serve uma vez. Mande pelo WhatsApp. Quem cuida
            do território escolhe o acesso "Território": altera o campo e só vê a
            reunião.
          </p>
          <label className={campos.rotulo} htmlFor="papel-do-convite">
            Acesso
          </label>
          <select
            id="papel-do-convite"
            className={campos.campo}
            value={papelDoConvite}
            onChange={(e) => setPapelDoConvite(e.target.value)}
          >
            {PAPEIS.map((papel) => (
              <option key={papel} value={papel}>
                {ROTULO_DO_PAPEL[papel]}
              </option>
            ))}
          </select>
          <div className={botoes.acoes}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.primario}`}
              onClick={() => void convidar()}
            >
              Gerar convite
            </button>
          </div>
          {link !== null && (
            <>
              <label className={campos.rotulo} htmlFor="link-do-convite">
                Link do convite
              </label>
              <input
                id="link-do-convite"
                className={campos.campo}
                readOnly
                value={link}
                onFocus={(e) => e.currentTarget.select()}
              />
              <div className={botoes.acoes}>
                <button
                  type="button"
                  className={`${botoes.botao} ${botoes.secundario}`}
                  onClick={() => void copiar()}
                >
                  Copiar link
                </button>
              </div>
              <p role="status" className={estilo.apoio}>
                {copiado ? "Link copiado." : ""}
              </p>
            </>
          )}
        </section>
      )}

      <section className={estilo.secao} aria-labelledby="contas">
        <h2 id="contas" className={estilo.tituloDaSecao}>
          Contas
        </h2>
        {usuarios === null ? (
          <p className={estilo.apoio}>Carregando…</p>
        ) : (
          <ul className={lista.lista}>
            {usuarios.map((u) => (
              <li key={u.id} className={lista.linha}>
                <span className={lista.texto}>
                  <span className={lista.nome}>
                    {u.nome}
                    {!u.ativo && " (desativada)"}
                  </span>
                  <span className={lista.papel}>
                    {u.email} · {ROTULO_DO_PAPEL[u.papel] ?? u.papel}
                  </span>
                </span>
                {podeAlterar && (
                  <span className={botoes.acoes}>
                    <select
                      className={campos.campo}
                      aria-label={`Acesso de ${u.nome}`}
                      value={u.papel}
                      onChange={(e) => void mudar(u, { papel: e.target.value })}
                    >
                      {PAPEIS.map((papel) => (
                        <option key={papel} value={papel}>
                          {ROTULO_DO_PAPEL[papel]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={`${botoes.botao} ${botoes.secundario}`}
                      onClick={() => void mudar(u, { ativo: !u.ativo })}
                    >
                      {u.ativo ? "Desativar" : "Ativar"}
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
