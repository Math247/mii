import { type FormEvent, useEffect, useId, useState } from "react";
import { entrar, FalhaNaApi } from "../api/cliente";
import estilo from "./TelaDeLogin.module.css";

/**
 * A tela de entrada.
 *
 * Construída sobre a especificação em docs/design-system.md, e vários
 * detalhes daqui parecem arbitrários até você saber o motivo. Os
 * comentários guardam os motivos.
 */

type Props = {
  aoEntrar: () => void;
};

/**
 * A mensagem de erro é **sempre a mesma**, qualquer que seja o motivo.
 *
 * Nunca "senha incorreta", nunca "esta conta está desativada", nunca
 * "e-mail não cadastrado". Qualquer uma dessas confirmaria a um atacante
 * que aquele e-mail existe no sistema — e uma lista de contas reais, num
 * sistema que guarda designações de pessoas, já é vazamento por si só.
 *
 * O backend faz a parte dele devolvendo status, corpo e tempo idênticos
 * nos três casos. De nada adiantaria, se a tela entregasse a diferença.
 */
const ERRO_DE_CREDENCIAL = "E-mail ou senha incorretos.";

export function TelaDeLogin({ aoEntrar }: Props) {
  // Quem sai do sistema chega aqui vindo de uma tela logada, e a aba
  // continuaria dizendo "Irmãs · Mii" -- e é a aba que o leitor de tela
  // lê primeiro.
  useEffect(() => {
    document.title = "Entrar · Mii";
  }, []);

  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrandoSenha, setMostrandoSenha] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // `useId` gera identificadores únicos e estáveis. Escrever "email" e
  // "senha" à mão funcionaria hoje e quebraria no dia em que dois
  // formulários coexistissem na mesma página — com rótulos apontando
  // para o campo errado, em silêncio.
  const idEmail = useId();
  const idSenha = useId();
  const idErro = useId();

  async function enviar(evento: FormEvent) {
    evento.preventDefault();

    setErro(null);
    setEnviando(true);

    try {
      await entrar(email, senha);
      aoEntrar();
    } catch (falha) {
      setErro(mensagemDe(falha));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className={estilo.tela}>
      <form className={estilo.cartao} onSubmit={enviar} noValidate>
        <p className={estilo.marca}>Mii</p>
        <h1 className={estilo.titulo}>Entrar</h1>

        {erro !== null && (
          // `role="alert"` faz o leitor de tela anunciar a mensagem
          // assim que ela aparece, sem esperar a pessoa navegar até
          // aqui. Sem isso, quem não vê a tela só descobriria o erro
          // tateando de volta pelo formulário.
          <p className={estilo.erro} id={idErro} role="alert">
            {/* O ícone é decorativo: a mensagem ao lado já diz tudo, e
                repeti-lo no leitor de tela seria ruído. */}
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
          // `inputmode` faz o teclado do celular já aparecer com o @ e o
          // ponto à vista.
          inputMode="email"
          // O gerenciador de senhas do aparelho reconhece o par
          // username/current-password e oferece preencher. Isso não é
          // conveniência: é o que torna viável usar uma senha longa e
          // aleatória, que é a recomendação do backend.
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          // Sem `autofocus`: no celular o teclado subiria por cima da
          // tela antes de a pessoa ter visto onde está.
          required
        />

        <label className={estilo.rotulo} htmlFor={idSenha}>
          Senha
        </label>
        <div className={estilo.campoComBotao}>
          <input
            id={idSenha}
            className={estilo.campo}
            type={mostrandoSenha ? "text" : "password"}
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            required
          />
          <button
            // `type="button"` é obrigatório. Dentro de um formulário, o
            // padrão de um <button> é `submit` — sem isto, clicar em
            // "mostrar senha" enviaria o formulário. É um bug clássico e
            // silencioso.
            type="button"
            className={estilo.olho}
            onClick={() => setMostrandoSenha((antes) => !antes)}
            aria-pressed={mostrandoSenha}
            aria-controls={idSenha}
          >
            {mostrandoSenha ? "Ocultar" : "Mostrar"}
          </button>
        </div>

        <button
          type="submit"
          className={estilo.primario}
          // `aria-busy` avisa a tecnologia assistiva que algo está em
          // curso. O botão continua no fluxo de foco — não fica
          // `disabled` — porque um controle desabilitado some da
          // navegação por teclado e a pessoa perde a posição.
          aria-busy={enviando}
        >
          {enviando ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </main>
  );
}

function mensagemDe(falha: unknown): string {
  if (!(falha instanceof FalhaNaApi)) {
    return "Algo deu errado. Tente de novo.";
  }

  switch (falha.motivo) {
    case "credenciais_invalidas":
      return ERRO_DE_CREDENCIAL;

    case "tentativas_demais": {
      // Aqui a mensagem **pode** ser específica, e a diferença é sutil:
      // o limite é por endereço de rede e vale igual para e-mail que
      // existe e para e-mail que não existe. Dizer "tentativas demais"
      // não revela nada sobre haver ou não conta com aquele endereço.
      const minutos = falha.segundosParaTentar
        ? Math.ceil(falha.segundosParaTentar / 60)
        : null;

      return minutos
        ? `Tentativas demais. Tente de novo em ${minutos} min.`
        : "Tentativas demais. Tente de novo daqui a pouco.";
    }

    case "sobrecarregado":
      return "O sistema está ocupado. Tente de novo em instantes.";

    case "rede":
      return "Sem conexão. Verifique a internet e tente de novo.";

    default:
      return "Algo deu errado. Tente de novo.";
  }
}
