import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import {
  alterarUsuario,
  FalhaNaApi,
  listarPessoas,
  listarUsuarios,
  type Pessoa,
  type UsuarioDaLista,
} from "../api/cliente";
import { Cabecalho } from "../componentes/Cabecalho";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import { TEXTOS } from "../grupos";
import { ordenarPorNome } from "../ordenar";
import { papeisPara, ROTULO_DO_PAPEL } from "../papeis";
import lista from "./Irmas.module.css";
import estilo from "./telas.module.css";

/**
 * As contas de acesso. Só o administrador chega aqui.
 *
 * Toda conta é de uma pessoa do cadastro (ADR 0017): o convite nasce na
 * página do irmão ou da irmã, e o nome da conta é o do cadastro. Aqui se
 * troca o acesso, se desativa, e se ligam as contas de antes dessa regra.
 */
export function Usuarios({ podeAlterar }: { podeAlterar: boolean }) {
  const [usuarios, setUsuarios] = useState<UsuarioDaLista[] | null>(null);
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const [contas, todas] = await Promise.all([listarUsuarios(), listarPessoas()]);
      setUsuarios(contas);
      setPessoas(todas);
    } catch {
      setErro("Não foi possível carregar os usuários.");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function mudar(
    u: UsuarioDaLista,
    mudanca: { papel?: string; ativo?: boolean; pessoa_id?: number },
  ) {
    setErro(null);
    try {
      await alterarUsuario(u.id, {
        papel: mudanca.papel ?? u.papel,
        ativo: mudanca.ativo ?? u.ativo,
        ...(mudanca.pessoa_id !== undefined && { pessoa_id: mudanca.pessoa_id }),
      });
      await carregar();
    } catch (falha) {
      setErro(mensagemDe(falha));
    }
  }

  // Quem pode receber uma conta solta: ativa e ainda sem conta.
  const comConta = new Set(usuarios?.map((u) => u.pessoa_id) ?? []);
  const livres = ordenarPorNome(pessoas.filter((p) => p.ativa && !comConta.has(p.id)));
  const pessoaDe = new Map(pessoas.map((p) => [p.id, p]));

  return (
    <>
      <Cabecalho titulo="Usuários" />

      {erro !== null && (
        <p role="alert" className={estilo.apoio}>
          {erro}
        </p>
      )}

      {podeAlterar && (
        <p className={estilo.apoio}>
          Para convidar alguém, abra a página dele ou dela em{" "}
          <Link to={TEXTOS.irma.base}>{TEXTOS.irma.titulo}</Link> ou{" "}
          <Link to={TEXTOS.irmao.base}>{TEXTOS.irmao.titulo}</Link>.
        </p>
      )}

      <section className={estilo.secao} aria-labelledby="contas">
        <h2 id="contas" className={estilo.tituloDaSecao}>
          Contas
        </h2>
        {usuarios === null ? (
          <p className={estilo.apoio}>Carregando…</p>
        ) : (
          <ul className={lista.lista}>
            {usuarios.map((u) => {
              const pessoa =
                u.pessoa_id === null ? undefined : pessoaDe.get(u.pessoa_id);
              return (
                <li key={u.id} className={lista.linha}>
                  <span className={lista.texto}>
                    <span className={lista.nome}>
                      {pessoa ? (
                        <Link to={`${TEXTOS[pessoa.grupo].base}/${pessoa.id}`}>
                          {u.nome}
                        </Link>
                      ) : (
                        u.nome
                      )}
                      {!u.ativo && " (desativada)"}
                    </span>
                    <span className={lista.papel}>
                      {u.email} · {ROTULO_DO_PAPEL[u.papel] ?? u.papel}
                    </span>
                  </span>
                  {podeAlterar && (
                    <span className={botoes.acoes}>
                      {u.pessoa_id === null && (
                        <select
                          className={campos.campo}
                          aria-label={`Quem é ${u.nome} no cadastro`}
                          value=""
                          onChange={(e) =>
                            void mudar(u, { pessoa_id: Number(e.target.value) })
                          }
                        >
                          <option value="" disabled>
                            Ligar a quem?
                          </option>
                          {livres.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nome}
                            </option>
                          ))}
                        </select>
                      )}
                      <select
                        className={campos.campo}
                        aria-label={`Acesso de ${u.nome}`}
                        value={u.papel}
                        onChange={(e) => void mudar(u, { papel: e.target.value })}
                      >
                        {/* O papel atual fica na lista mesmo que a marca de
                            dirigente tenha saído do cadastro: senão o
                            seletor mostraria outro valor. */}
                        {[...new Set([...papeisPara(pessoa), u.papel])].map((papel) => (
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
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

function mensagemDe(falha: unknown): string {
  if (!(falha instanceof FalhaNaApi) || falha.motivo !== "conflito")
    return "Não foi possível salvar a alteração.";
  switch (falha.detalhe) {
    case "ultimo_administrador":
      return "É o último administrador: o Mii ficaria sem ninguém que o administre.";
    case "pessoa_ja_tem_conta":
      return "Essa pessoa já tem conta.";
    default:
      return "Você não pode tirar o seu próprio acesso de administrador.";
  }
}
