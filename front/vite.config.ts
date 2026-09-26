/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/**
 * Configuração do Vite.
 *
 * A parte mais importante deste arquivo é o `proxy`, e ele existe por uma
 * razão de segurança que foi decidida lá atrás, no ADR 0002.
 *
 * O front roda em `localhost:5173` e a API, em `api:8000`. São duas
 * origens diferentes, e o navegador trata origens diferentes com
 * desconfiança: pediria CORS, e o cookie de sessão — que é
 * `SameSite=Strict` — simplesmente não seria anexado numa requisição
 * cross-site. O login funcionaria, e nada ficaria logado.
 *
 * O proxy resolve isso fazendo o navegador enxergar **uma origem só**:
 * tudo sai para `localhost:5173`, e o que começa com `/api` o Vite
 * reencaminha para a API por dentro da rede do Docker. O navegador nunca
 * fica sabendo que há dois servidores.
 *
 * Em produção o arranjo é equivalente, com um servidor estático no lugar
 * do Vite. É por isso que o ADR 0002 diz que separar as origens exige
 * resolver a sessão **antes**, não depois.
 */
export default defineConfig({
  plugins: [react()],

  server: {
    // Escutar em todas as interfaces é necessário dentro de um
    // container, pelo mesmo motivo do `--host 0.0.0.0` do uvicorn: em
    // `127.0.0.1` o servidor responderia apenas a si mesmo.
    host: "0.0.0.0",
    port: 5173,

    proxy: {
      "/api": {
        // `api` é o nome do serviço no docker-compose, resolvido pelo
        // DNS interno da rede do Docker.
        target: "http://api:8000",

        // `changeOrigin: false` mantém o cabeçalho `Host` original.
        //
        // Isso importa para o cookie: o backend o emite **sem** atributo
        // `Domain` (exigência do prefixo `__Host-`), então ele vale para
        // o host que o navegador enxerga. Reescrever o `Host` aqui
        // criaria uma divergência entre o que o navegador acha que está
        // falando e o que a API acha que respondeu.
        changeOrigin: false,
      },
    },
  },

  test: {
    // O jsdom simula um navegador em memória: há `document`, há eventos,
    // há foco — sem abrir janela nenhuma. É o equivalente, no front, ao
    // TestClient chamar a API sem subir servidor.
    environment: "jsdom",

    // A URL é `https`, e vale registrar o que ela faz e o que **não**
    // faz — porque a primeira versão deste comentário afirmava a coisa
    // errada com confiança.
    //
    // Quando o teste do CSRF falhou (o cookie `__Host-` não era
    // definido), o diagnóstico óbvio foi "falta contexto seguro", já
    // que a mesma armadilha tinha aparecido nos testes do backend.
    // Trocar a URL para `https` parecia a correção.
    //
    // A medição desmentiu isso. O que faz o cookie ser aceito é o
    // `Secure; Path=/` **na atribuição** — exigência que o prefixo
    // `__Host-` impõe também a quem define o cookie por JavaScript. Com
    // esses atributos ele é aceito em `http://localhost` igualmente,
    // porque `localhost` é origem confiável por especificação mesmo sem
    // TLS.
    //
    // A linha continua aqui por outro motivo, menor e honesto: com
    // `https`, o ambiente de teste não depende da exceção que o
    // `localhost` recebe. Um teste futuro que use outro domínio não
    // quebraria por isso.
    environmentOptions: {
      jsdom: { url: "https://localhost" },
    },

    globals: true,
    setupFiles: ["./src/testes/preparar.ts"],
  },
});
