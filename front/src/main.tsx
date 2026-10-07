import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import "./estilos/global.css";

/**
 * Ponto de entrada do front.
 *
 * O `StrictMode` não vai para o resultado final: ele só age em
 * desenvolvimento, e o que faz é **provocar problemas de propósito** --
 * monta e desmonta cada componente duas vezes, para revelar efeitos que
 * não sabem se desfazer. Um efeito que abre algo e não fecha passa
 * despercebido na primeira montagem e aparece na segunda.
 *
 * É a mesma filosofia do `--strict-markers` do pytest e do modo estrito
 * do mypy: falhar cedo e alto, em vez de deixar o defeito para produção.
 */

const raiz = document.getElementById("raiz");

if (raiz === null) {
  // Se o elemento não existe, algo muito básico está errado no
  // index.html -- e falhar com uma mensagem clara é melhor que uma tela
  // branca sem explicação.
  throw new Error("não encontrei o elemento #raiz no HTML");
}

createRoot(raiz).render(
  <StrictMode>
    {/* O roteador fica aqui, e não dentro do App, para que os testes
        possam trocá-lo por um MemoryRouter e abrir o App em qualquer
        endereço sem mexer no histórico do navegador. */}
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

// O service worker do aviso da véspera (ADR 0019). Registrado aqui, e não num
// <script> no HTML, porque a CSP só aceita script de arquivo da própria
// origem. Registrar só põe o worker no ar: inscrever-se no aviso é um toque
// do dirigente em Meu campo, que é quando o navegador pede a permissão.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Sem o worker, o Mii funciona igual; só o aviso fica indisponível, e a
      // tela Meu campo diz isso.
    });
  });
}
