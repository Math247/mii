import { useEffect, useId, useState } from "react";
import { Link } from "react-router";
import {
  FalhaNaApi,
  gerarConvite,
  gerarRedefinicao,
  listarUsuarios,
  type Pessoa,
  type UsuarioDaLista,
} from "../api/cliente";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { papeisPara, ROTULO_DO_PAPEL } from "../papeis";
import estilo from "./PaginaIrma.module.css";
import telas from "./telas.module.css";

/**
 * "Acesso ao Mii", na página do irmão ou da irmã. Só o administrador vê.
 *
 * A conta é de uma pessoa do cadastro (ADR 0017), então o convite nasce aqui,
 * e não numa tela à parte: quem convida já está olhando para quem vai entrar.
 * O link aparece uma vez só -- o servidor guarda apenas o hash do token.
 *
 * A conta de quem já tem uma vem da lista de Usuários, que já é só do
 * administrador; a resposta de pessoa não carrega nada de acesso.
 */
export function AcessoAoMii({ pessoa }: { pessoa: Pessoa }) {
  // `undefined` enquanto carrega; `null` quando a pessoa não tem conta.
  const [conta, setConta] = useState<UsuarioDaLista | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const [papel, setPapel] = useState("consulta");
  const [link, setLink] = useState<string | null>(null);
  const [linkDeSenha, setLinkDeSenha] = useState<string | null>(null);
  const idPapel = useId();

  useEffect(() => {
    let vale = true;
    listarUsuarios()
      .then((usuarios) => {
        if (vale) setConta(usuarios.find((u) => u.pessoa_id === pessoa.id) ?? null);
      })
      .catch(() => {
        if (vale) setErro("Não foi possível saber se há conta.");
      });
    return () => {
      vale = false;
    };
  }, [pessoa.id]);

  async function convidar() {
    setErro(null);
    try {
      const convite = await gerarConvite(papel, pessoa.id);
      setLink(`${window.location.origin}/convite/${convite.token}`);
    } catch (falha) {
      setErro(
        falha instanceof FalhaNaApi && falha.motivo === "conflito"
          ? `${pessoa.nome} já tem conta. Recarregue a página.`
          : "Não foi possível gerar o convite.",
      );
    }
  }

  async function redefinirSenha(usuarioId: number) {
    setErro(null);
    setLinkDeSenha(null);
    try {
      const redefinicao = await gerarRedefinicao(usuarioId);
      setLinkDeSenha(`${window.location.origin}/nova-senha/${redefinicao.token}`);
    } catch {
      setErro("Não foi possível gerar o link de nova senha.");
    }
  }

  return (
    <section className={estilo.secao} aria-labelledby="acesso-ao-mii">
      <h2 id="acesso-ao-mii" className={estilo.titulo}>
        Acesso ao Mii
      </h2>

      {erro !== null && (
        <p role="alert" className={telas.apoio}>
          {erro}
        </p>
      )}

      {conta === undefined && erro === null && (
        <p className={telas.apoio}>Carregando…</p>
      )}

      {conta && (
        <>
          <p className={estilo.texto}>
            {conta.email} · {ROTULO_DO_PAPEL[conta.papel] ?? conta.papel}
            {!conta.ativo && " (desativada)"}
          </p>
          <p className={telas.apoio}>
            O acesso se troca ou se desativa em <Link to="/usuarios">Usuários</Link>.
          </p>
          {conta.ativo && (
            <>
              <p className={telas.apoio}>
                Esqueceu a senha? O link de nova senha vale por 24 horas e só serve uma
                vez; mande pelo WhatsApp. A senha atual continua valendo até o link ser
                usado, e gerar outro link invalida o anterior.
              </p>
              <div className={botoes.acoes}>
                <button
                  type="button"
                  className={`${botoes.botao} ${botoes.secundario}`}
                  onClick={() => void redefinirSenha(conta.id)}
                >
                  Gerar link de nova senha
                </button>
              </div>
              {linkDeSenha !== null && (
                <LinkParaCopiar rotulo="Link de nova senha" link={linkDeSenha} />
              )}
            </>
          )}
        </>
      )}

      {conta === null && !pessoa.ativa && (
        <p className={telas.apoio}>Sem conta. Ative o cadastro para convidar.</p>
      )}

      {conta === null && pessoa.ativa && (
        <>
          <p className={telas.apoio}>
            Sem conta. O convite vale por 7 dias e só serve uma vez; mande pelo
            WhatsApp. A conta nasce com o nome do cadastro.
          </p>
          <label className={campos.rotulo} htmlFor={idPapel}>
            Acesso
          </label>
          <select
            id={idPapel}
            className={campos.campo}
            value={papel}
            onChange={(e) => setPapel(e.target.value)}
          >
            {papeisPara(pessoa).map((p) => (
              <option key={p} value={p}>
                {ROTULO_DO_PAPEL[p]}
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
          {link !== null && <LinkParaCopiar rotulo="Link do convite" link={link} />}
        </>
      )}
    </section>
  );
}

/** Um link que aparece uma vez só, selecionável, com o botão de copiar. */
function LinkParaCopiar({ rotulo, link }: { rotulo: string; link: string }) {
  const [copiado, setCopiado] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const idLink = useId();

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setFalhou(false);
    } catch {
      setFalhou(true);
    }
  }

  return (
    <>
      <label className={campos.rotulo} htmlFor={idLink}>
        {rotulo}
      </label>
      <input
        id={idLink}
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
      <p role="status" className={telas.apoio}>
        {falhou
          ? "Não foi possível copiar. Selecione o link e copie à mão."
          : copiado
            ? "Link copiado."
            : ""}
      </p>
    </>
  );
}
