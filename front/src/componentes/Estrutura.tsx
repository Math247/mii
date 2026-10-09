import { useEffect, useRef } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router";
import estilo from "./Estrutura.module.css";
import { Menu } from "./Menu";

/**
 * A moldura de toda tela logada: o atalho para o conteúdo, o cabeçalho, o
 * menu e o espaço onde a tela da vez aparece (`<Outlet />`).
 *
 * Duas coisas acontecem aqui a cada troca de tela, e as duas existem
 * porque trocar de tela numa SPA **não recarrega a página**:
 *
 * - **O foco vai para o `<h1>` da tela nova.** Sem isso, o leitor de tela
 *   fica parado no link que acabou de ser tocado, não anuncia nada, e a
 *   pessoa acha que o toque falhou.
 * - **A rolagem volta ao topo** -- exceto no voltar e no avançar do
 *   navegador. Ir de uma lista longa para outra tela não pode abri-la já
 *   rolada até o meio; mas voltar da página de uma irmã para a lista
 *   deve cair onde a pessoa estava, e é o navegador quem guarda essa
 *   posição. Rolar ao topo ali desfaria a restauração dele.
 *
 * Na primeira carga, nenhum dos dois: o navegador já anuncia a página
 * inteira e já está no topo.
 */
export function Estrutura({
  aoSair,
  administrador = false,
  dirigente = false,
  soMeuCampo = false,
  soCampo = false,
}: {
  aoSair: () => void;
  administrador?: boolean;
  dirigente?: boolean;
  soMeuCampo?: boolean;
  soCampo?: boolean;
}) {
  const local = useLocation();
  const tipoDeNavegacao = useNavigationType();
  const conteudo = useRef<HTMLElement>(null);

  // O último caminho para o qual o foco já foi levado. Começa com o da
  // primeira carga, e é isso que faz a primeira carga não mexer no foco.
  //
  // Guardar o caminho, e não um "já rodou uma vez", é o que resiste ao
  // StrictMode: ele roda cada efeito duas vezes na montagem, e um
  // marcador de "primeira vez" seria consumido pela rodada falsa.
  //
  // E reagir ao caminho, e não a cada entrada do histórico, é o que deixa
  // o atalho "Pular para o conteúdo" funcionar: o `#conteudo` muda só o
  // fragmento do endereço, o caminho continua o mesmo, e o foco fica onde
  // o navegador o pôs -- no <main>.
  const ultimoCaminho = useRef(local.pathname);

  useEffect(() => {
    if (local.pathname === ultimoCaminho.current) {
      return;
    }
    ultimoCaminho.current = local.pathname;
    // "POP" é o voltar e o avançar do navegador.
    if (tipoDeNavegacao !== "POP") {
      window.scrollTo(0, 0);
    }
    // O foco vai para o `<h1>`, a não ser que a tela tenha marcado outro
    // alvo com `data-foco-inicial` -- é o aviso de sucesso, que quem
    // acabou de salvar precisa ouvir antes do título.
    //
    // `preventScroll`: por padrão, focar rola até o elemento focado, o
    // que no voltar jogaria a página para o topo por outro caminho.
    const alvo =
      conteudo.current?.querySelector<HTMLElement>("[data-foco-inicial]") ??
      conteudo.current?.querySelector("h1");
    alvo?.focus({ preventScroll: true });
  }, [local.pathname, tipoDeNavegacao]);

  return (
    <div className={estilo.app}>
      {/* O primeiro elemento focável da página. No HTML o menu vem antes
          do conteúdo, então quem navega por teclado passaria por ele a
          cada tela -- o atalho pula direto para o <main>. */}
      <a className={estilo.pular} href="#conteudo">
        Pular para o conteúdo
      </a>

      <div className={estilo.lateral}>
        <header className={estilo.topo}>
          <p className={estilo.marca}>Mii</p>
          <button type="button" className={estilo.sair} onClick={aoSair}>
            Sair
          </button>
        </header>

        <Menu
          administrador={administrador}
          dirigente={dirigente}
          soMeuCampo={soMeuCampo}
          soCampo={soCampo}
        />
      </div>

      <main id="conteudo" tabIndex={-1} ref={conteudo} className={estilo.conteudo}>
        {/* A `key` pelo endereço faz o React montar um elemento novo a
            cada troca, e a animação de entrada roda sozinha na montagem.
            A tela antiga some na hora, sem animação de saída: sair
            obrigaria a nova a esperar. */}
        <div key={local.pathname} className={estilo.tela}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
