import { type FormEvent, useEffect, useId, useState } from "react";
import { Link, useParams } from "react-router";
import { aceitarConvite, FalhaNaApi, paraQuemEOConvite } from "../api/cliente";
import estilo from "./TelaDeLogin.module.css";

/**
 * A tela de quem recebeu um convite: define e-mail e senha.
 *
 * O convite é de uma pessoa do cadastro (ADR 0017), então o nome não se
 * digita: a tela diz para quem é ("Convite para Fulano"), e a conta nasce
 * com o nome do cadastro.
 *
 * Aparece sem sessão (é por aqui que a conta nasce). Um convite que não
 * existe, já foi usado ou expirou recebe sempre a mesma frase, para não
 * ensinar a quem testa links qual dos três casos é.
 */
export function TelaDeConvite() {
  const { token = "" } = useParams();
  // `undefined` enquanto pergunta; `null` se o convite não vale.
  const [paraQuem, setParaQuem] = useState<string | null | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [criada, setCriada] = useState(false);
  const idEmail = useId();
  const idSenha = useId();

  useEffect(() => {
    document.title = "Criar conta · Mii";
  }, []);

  useEffect(() => {
    let vale = true;
    paraQuemEOConvite(token)
      .then((nome) => {
        if (vale) setParaQuem(nome);
      })
      .catch((falha: unknown) => {
        if (!vale) return;
        // Só o 404 diz que o convite não vale. Sem internet, o formulário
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
      await aceitarConvite({ token, email, senha });
      setCriada(true);
    } catch (falha) {
      setErro(mensagemDe(falha));
    } finally {
      setEnviando(false);
    }
  }

  if (criada) {
    return (
      <main className={estilo.tela}>
        <div className={estilo.cartao}>
          <p className={estilo.marca}>Mii</p>
          <h1 className={estilo.titulo}>Conta criada</h1>
          <p role="status">
            Agora é só entrar com o e-mail e a senha que você definiu.
          </p>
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
          <h1 className={estilo.titulo}>Criar conta</h1>
          <p className={estilo.erro} role="alert">
            <span aria-hidden="true">&#9888;</span>
            Este convite não vale mais. Peça um novo.
          </p>
          <Link to="/">Já tenho conta</Link>
        </div>
      </main>
    );
  }

  return (
    <main className={estilo.tela}>
      <form className={estilo.cartao} onSubmit={enviar} noValidate>
        <p className={estilo.marca}>Mii</p>
        <h1 className={estilo.titulo}>Criar conta</h1>
        {paraQuem && <p>Convite para {paraQuem}.</p>}

        {erro !== null && (
          <p className={estilo.erro} role="alert">
            <span aria-hidden="true">&#9888;</span>
            {erro}
          </p>
        )}

        <label className={estilo.rotulo} htmlFor={idEmail}>
          E-mail
        </label>
        <input
          id={idEmail}
          className={estilo.campo}
          type="email"
          inputMode="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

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
          {enviando ? "Criando…" : "Criar conta"}
        </button>
        <Link to="/">Já tenho conta</Link>
      </form>
    </main>
  );
}

function mensagemDe(falha: unknown): string {
  if (!(falha instanceof FalhaNaApi)) return "Algo deu errado. Tente de novo.";
  switch (falha.motivo) {
    case "nao_encontrada":
      return "Este convite não vale mais. Peça um novo.";
    case "conflito":
      return "Já existe uma conta com este e-mail.";
    case "invalido":
      return "Confira os dados. A senha precisa de pelo menos 12 caracteres.";
    case "rede":
      return "Sem conexão. Verifique a internet e tente de novo.";
    default:
      return "Algo deu errado. Tente de novo.";
  }
}
