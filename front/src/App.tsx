import { useCallback, useEffect, useState } from "react";
import estilo from "./App.module.css";
import { quemSouEu, sair, type Usuario } from "./api/cliente";
import { TelaDeLogin } from "./componentes/TelaDeLogin";

/**
 * A raiz da aplicação.
 *
 * A única coisa que ela decide é o que mostrar: a tela de login ou o
 * sistema. E a forma como ela decide é a parte que interessa.
 *
 * **Não há estado de autenticação guardado aqui.** Não há token em
 * memória, não há `localStorage`, não há "está logado" persistido em
 * lugar nenhum do front. O que existe é uma pergunta ao servidor —
 * `GET /api/eu` — cuja resposta é a verdade.
 *
 * Isso parece menos eficiente e é mais correto. Estado de autenticação
 * duplicado no cliente é estado que **diverge**: a sessão expira, é
 * revogada noutro aparelho, ou cai porque a senha foi trocada — e o
 * front continua achando que está tudo bem, mostrando uma tela que não
 * funciona mais. Perguntar ao servidor não tem esse problema, porque
 * não há segunda cópia da verdade.
 */

type Estado =
  | { nome: "carregando" }
  | { nome: "deslogado" }
  | { nome: "logado"; usuario: Usuario };

export function App() {
  const [estado, setEstado] = useState<Estado>({ nome: "carregando" });

  const conferir = useCallback(async () => {
    try {
      const usuario = await quemSouEu();
      setEstado(usuario ? { nome: "logado", usuario } : { nome: "deslogado" });
    } catch {
      // Falha de rede ou servidor fora: tratamos como deslogado, porque
      // é o estado seguro. Mostrar o sistema para quem talvez não esteja
      // autenticado seria o erro na direção perigosa.
      setEstado({ nome: "deslogado" });
    }
  }, []);

  useEffect(() => {
    void conferir();
  }, [conferir]);

  async function encerrar() {
    try {
      await sair();
    } finally {
      // No `finally` de propósito: mesmo que a revogação falhe, a tela
      // volta para o login. Insistir em mostrar o sistema porque o
      // logout deu erro seria deixar a pessoa presa numa sessão que ela
      // já quis encerrar.
      await conferir();
    }
  }

  if (estado.nome === "carregando") {
    // Uma tela em branco por uma fração de segundo é melhor que um
    // vislumbre da tela de login que some logo em seguida — que é o que
    // aconteceria se o padrão fosse "deslogado" enquanto a resposta não
    // chega.
    return <div className={estilo.carregando} aria-busy="true" />;
  }

  if (estado.nome === "deslogado") {
    return <TelaDeLogin aoEntrar={conferir} />;
  }

  return (
    <main className={estilo.tela}>
      <header className={estilo.cabecalho}>
        <p className={estilo.marca}>Mii</p>
        <button type="button" className={estilo.sair} onClick={encerrar}>
          Sair
        </button>
      </header>

      <p className={estilo.saudacao}>Olá, {estado.usuario.nome}.</p>
      <p className={estilo.apoio}>
        A montagem da escala entra aqui na Fase 5 do roteiro.
      </p>
    </main>
  );
}
