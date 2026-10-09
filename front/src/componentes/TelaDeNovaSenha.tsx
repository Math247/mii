import { type FormEvent, useEffect, useId, useState } from "react";
import { Link, useParams } from "react-router";
import { FalhaNaApi, paraQuemERedefinicao, usarRedefinicao } from "../api/cliente";
import estilo from "./TelaDeLogin.module.css";

/**
 * A tela de quem recebeu um link de nova senha (ADR 0022): define a senha.
 *
 * Irmã da tela de convite, e aparece sem sessão. O link que não existe, já
 * foi usado, expirou ou foi trocado por um mais novo recebe sempre a mesma
 * frase, para não ensinar a quem testa links qual dos casos é. Definir a
 * senha **não entra**: a pessoa vai ao login, e as sessões antigas caíram.
 */
export function TelaDeNovaSenha() {
  const { token = "" } = useParams();
  // `undefined` enquanto pergunta; `null` se o link não vale.
  const [paraQuem, setParaQuem] = useState<string | null | undefined>(undefined);
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [feita, setFeita] = useState(false);
  const idSenha = useId();

  useEffect(() => {
    document.title = "Nova senha · Mii";
  }, []);

  useEffect(() => {
    let vale = true;
    paraQuemERedefinicao(token)
      .then((nome) => {
        if (vale) setParaQuem(nome);
      })
      .catch((falha: unknown) => {
        if (!vale) return;
        // Só o 404 diz que o link não vale. Sem internet, o formulário
        // aparece, e o envio dá o erro de sempre.
        if (falha instanceof FalhaNaApi && falha.motivo === "nao_encontrada")
          setParaQuem(null);
        else setParaQuem("");
      });
    return () => {
      vale = false;
    };
  }, [token]);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await usarRedefinicao({ token, senha });
      setFeita(true);
    } catch (falha) {
      setErro(mensagemDe(falha));
    } finally {
      setEnviando(false);
    }
  }

  if (feita) {
    return (
      <main className={estilo.tela}>
        <div className={estilo.cartao}>
          <p className={estilo.marca}>Mii</p>
          <h1 className={estilo.titulo}>Senha trocada</h1>
          <p role="status">Agora é só entrar com a senha nova.</p>
          {/* Recarrega a página de propósito: o App confere a sessão de novo. */}
          <a className={estilo.primario} href="/">
            Ir para o login
          </a>
        </div>
      </main>
    );
  }

  if (paraQuem === null) {
    return (
      <main className={estilo.tela}>
        <div className={estilo.cartao}>
          <p className={estilo.marca}>Mii</p>
          <h1 className={estilo.titulo}>Nova senha</h1>
          <p className={estilo.erro} role="alert">
            <span aria-hidden="true">&#9888;</span>
            Este link não vale mais. Peça um novo.
          </p>
          <Link to="/">Ir para o login</Link>
        </div>
      </main>
    );
  }

  return (
    <main className={estilo.tela}>
      <form className={estilo.cartao} onSubmit={enviar} noValidate>
        <p className={estilo.marca}>Mii</p>
        <h1 className={estilo.titulo}>Nova senha</h1>
        {paraQuem && <p>Nova senha para {paraQuem}.</p>}

        {erro !== null && (
          <p className={estilo.erro} role="alert">
            <span aria-hidden="true">&#9888;</span>
            {erro}
          </p>
        )}

        <label className={estilo.rotulo} htmlFor={idSenha}>
          Senha (pelo menos 12 caracteres)
        </label>
        <input
          id={idSenha}
          className={estilo.campo}
          type="password"
          autoComplete="new-password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          required
        />

        <button type="submit" className={estilo.primario} aria-busy={enviando}>
          {enviando ? "Trocando…" : "Trocar senha"}
        </button>
        <Link to="/">Ir para o login</Link>
      </form>
    </main>
  );
}

function mensagemDe(falha: unknown): string {
  if (!(falha instanceof FalhaNaApi)) return "Algo deu errado. Tente de novo.";
  switch (falha.motivo) {
    case "nao_encontrada":
      return "Este link não vale mais. Peça um novo.";
    case "invalido":
      return "A senha precisa de pelo menos 12 caracteres.";
    case "rede":
      return "Sem conexão. Verifique a internet e tente de novo.";
    default:
      return "Algo deu errado. Tente de novo.";
  }
}
