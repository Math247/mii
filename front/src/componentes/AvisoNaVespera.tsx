import { useEffect, useState } from "react";
import { buscarChaveDoAviso, cancelarAviso, inscreverNoAviso } from "../api/cliente";
import botoes from "../estilos/botoes.module.css";
import estilo from "../telas/telas.module.css";

/**
 * "Receber aviso na véspera" (ADR 0019): inscreve **este aparelho** no Web
 * Push, para o Mii avisar às 20h da véspera quem dirige o campo amanhã.
 *
 * Cada estado é dito em palavras, porque cada um pede uma ação diferente:
 *
 * - no iPhone, o aviso só existe com o Mii **adicionado à Tela de Início** e
 *   aberto pelo ícone (iOS 16.4 ou mais novo); no Safari comum, a API de push
 *   nem aparece, e a tela ensina o caminho;
 * - a permissão negada não se pede de novo pelo site: só nas configurações;
 * - sem as chaves no servidor, o aviso está desligado, e não adianta tocar.
 *
 * A permissão é pedida **dentro do toque**, e não ao abrir a tela: o Safari
 * recusa o pedido que não nasce de um gesto, e pedir sem contexto ensina a
 * pessoa a negar.
 */
type Estado =
  | "carregando"
  | "iphone-sem-instalar"
  | "sem-suporte"
  | "desligado"
  | "negado"
  | "inativo"
  | "ativo"
  | "trabalhando";

function temSuporte(): boolean {
  return (
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
  );
}

function ehIphoneSemInstalar(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const instalado =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !instalado;
}

/** A chave pública vem em base64url; o navegador a quer em bytes. */
function emBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const texto = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(texto.length));
  for (let i = 0; i < texto.length; i++) bytes[i] = texto.charCodeAt(i);
  return bytes;
}

async function inscricaoAtual(): Promise<PushSubscription | null> {
  const registro = await navigator.serviceWorker.ready;
  return registro.pushManager.getSubscription();
}

export function AvisoNaVespera() {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [chave, setChave] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vale = true;
    (async () => {
      if (!temSuporte()) {
        setEstado(ehIphoneSemInstalar() ? "iphone-sem-instalar" : "sem-suporte");
        return;
      }
      const publica = await buscarChaveDoAviso();
      if (!vale) return;
      setChave(publica);
      if (publica === null) return setEstado("desligado");
      if (Notification.permission === "denied") return setEstado("negado");
      const atual = await inscricaoAtual();
      if (!vale) return;
      if (atual) {
        // Manda de novo: o aparelho pode ter trocado de conta, ou o servidor
        // pode ter apagado a inscrição. Repetir não duplica.
        await inscreverNoAviso(atual.toJSON());
      }
      if (vale) setEstado(atual ? "ativo" : "inativo");
    })().catch(() => {
      if (vale) setEstado("sem-suporte");
    });
    return () => {
      vale = false;
    };
  }, []);

  async function ativar() {
    if (chave === null) return;
    setErro(null);
    setEstado("trabalhando");
    try {
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") {
        setEstado(permissao === "denied" ? "negado" : "inativo");
        return;
      }
      const registro = await navigator.serviceWorker.ready;
      const inscricao = await registro.pushManager.subscribe({
        // Toda mensagem vira notificação visível: é a condição dos navegadores
        // para o push existir, e é também o que se quer aqui.
        userVisibleOnly: true,
        applicationServerKey: emBytes(chave),
      });
      await inscreverNoAviso(inscricao.toJSON());
      setEstado("ativo");
    } catch {
      setErro("Não foi possível ativar o aviso. Tente de novo.");
      setEstado("inativo");
    }
  }

  async function desativar() {
    setErro(null);
    setEstado("trabalhando");
    try {
      const atual = await inscricaoAtual();
      if (atual) {
        await cancelarAviso(atual.endpoint);
        await atual.unsubscribe();
      }
      setEstado("inativo");
    } catch {
      setErro("Não foi possível parar o aviso. Tente de novo.");
      setEstado("ativo");
    }
  }

  return (
    <section className={estilo.secao} aria-labelledby="aviso-na-vespera">
      <h2 id="aviso-na-vespera" className={estilo.tituloDaSecao}>
        Aviso na véspera
      </h2>
      {erro && (
        <p role="alert" className={estilo.apoio}>
          {erro}
        </p>
      )}
      <Conteudo estado={estado} ativar={ativar} desativar={desativar} />
    </section>
  );
}

function Conteudo({
  estado,
  ativar,
  desativar,
}: {
  estado: Estado;
  ativar: () => Promise<void>;
  desativar: () => Promise<void>;
}) {
  switch (estado) {
    case "carregando":
      return <p className={estilo.apoio}>Carregando…</p>;
    case "iphone-sem-instalar":
      return (
        <p className={estilo.apoio}>
          No iPhone, o aviso só funciona com o Mii na Tela de Início: toque em
          Compartilhar, depois em "Adicionar à Tela de Início", abra o Mii pelo ícone e
          volte aqui.
        </p>
      );
    case "sem-suporte":
      return <p className={estilo.apoio}>Este navegador não recebe aviso do Mii.</p>;
    case "desligado":
      return <p className={estilo.apoio}>O aviso ainda não foi ligado no Mii.</p>;
    case "negado":
      return (
        <p className={estilo.apoio}>
          As notificações do Mii estão bloqueadas neste aparelho. Libere nas
          configurações do navegador e volte aqui.
        </p>
      );
    case "ativo":
      return (
        <>
          <p className={estilo.apoio}>
            Este aparelho recebe o aviso às 20h da véspera, quando você dirige no dia
            seguinte.
          </p>
          <div className={botoes.acoes}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => void desativar()}
            >
              Parar de avisar
            </button>
          </div>
        </>
      );
    default:
      return (
        <>
          <p className={estilo.apoio}>
            Às 20h da véspera, o Mii avisa neste aparelho qual território você dirige no
            dia seguinte.
          </p>
          <div className={botoes.acoes}>
            <button
              type="button"
              className={`${botoes.botao} ${botoes.primario}`}
              disabled={estado === "trabalhando"}
              onClick={() => void ativar()}
            >
              Receber aviso na véspera
            </button>
          </div>
        </>
      );
  }
}
