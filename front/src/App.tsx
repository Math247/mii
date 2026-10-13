import { useCallback, useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router";
import estilo from "./App.module.css";
import {
  PAPEL_ADMINISTRADOR,
  PAPEL_DIRIGENTE,
  PAPEL_TERRITORIO,
  quemSouEu,
  sair,
  type Usuario,
} from "./api/cliente";
import { esquecerEsteAparelho } from "./avisos";
import { Estrutura } from "./componentes/Estrutura";
import { TelaDeConvite } from "./componentes/TelaDeConvite";
import { TelaDeLogin } from "./componentes/TelaDeLogin";
import { TelaDeNovaSenha } from "./componentes/TelaDeNovaSenha";
import { CadastroDePartes } from "./telas/CadastroDePartes";
import { CalendarioDoCampo } from "./telas/CalendarioDoCampo";
import { Campanha } from "./telas/Campanha";
import { Campo } from "./telas/Campo";
import { DiaDoCalendario } from "./telas/DiaDoCalendario";
import { DiasDeCampo } from "./telas/DiasDeCampo";
import { Eventos } from "./telas/Eventos";
import { FormularioIrma } from "./telas/FormularioIrma";
import { FormularioParte } from "./telas/FormularioParte";
import { Inicio } from "./telas/Inicio";
import { Irmas } from "./telas/Irmas";
import { Mes } from "./telas/Mes";
import { MeuCampo } from "./telas/MeuCampo";
import { NaoEncontrada } from "./telas/NaoEncontrada";
import { PaginaIrma } from "./telas/PaginaIrma";
import { RegistrarSemana } from "./telas/RegistrarSemana";
import { RelatorioDoCampo } from "./telas/RelatorioDoCampo";
import { Territorio } from "./telas/Territorio";
import { Usuarios } from "./telas/Usuarios";
import { VerFoto } from "./telas/VerFoto";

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
      await esquecerEsteAparelho();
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
    // O convite e a nova senha são as únicas rotas sem sessão: é por elas que
    // a conta nasce e que quem esqueceu a senha volta a entrar.
    return (
      <Routes>
        <Route path="convite/:token" element={<TelaDeConvite />} />
        <Route path="nova-senha/:token" element={<TelaDeNovaSenha />} />
        <Route path="*" element={<TelaDeLogin aoEntrar={conferir} />} />
      </Routes>
    );
  }

  // As rotas só existem para quem está logado. Deslogado, qualquer
  // endereço mostra o login -- e, depois de entrar, a pessoa continua no
  // endereço que tinha aberto, porque ele nunca mudou.
  // Quem só consulta vê as telas, mas não as ações de alterar. O servidor
  // recusa a gravação de qualquer jeito; esconder aqui é para não oferecer
  // um caminho que termina em erro.
  //
  // São duas permissões, e não uma: os irmãos do território alteram o campo
  // e só veem a reunião. Cada tela recebe a que vale para ela. As duas listam
  // o papel que PODE, e não o que não pode, como o servidor: um papel novo
  // nasce sem poder nenhum.
  // O papel `dirigente` só tem Meu campo (ADR 0018): qualquer endereço leva a
  // ele. O servidor recusa o resto de qualquer jeito; aqui é para não abrir
  // telas que só dariam erro.
  if (estado.usuario.papel === PAPEL_DIRIGENTE) {
    return (
      <Routes>
        <Route element={<Estrutura aoSair={encerrar} soMeuCampo />}>
          <Route path="meu-campo" element={<MeuCampo />} />
          <Route path="foto/:destino" element={<VerFoto />} />
          <Route path="*" element={<Navigate to="/meu-campo" replace />} />
        </Route>
      </Routes>
    );
  }

  const ehAdministrador = estado.usuario.papel === PAPEL_ADMINISTRADOR;
  const dirige = estado.usuario.dirigente === true;
  const podeAlterar = ehAdministrador;
  // O `territorio` vê e altera só o campo: a reunião e o cadastro das pessoas
  // não existem para ele (o servidor os recusa, e aqui as rotas nem nascem).
  const soCampo = estado.usuario.papel === PAPEL_TERRITORIO;
  const podeAlterarOCampo = ehAdministrador || soCampo;

  return (
    <Routes>
      <Route
        element={
          <Estrutura
            aoSair={encerrar}
            administrador={ehAdministrador}
            dirigente={dirige}
            soCampo={soCampo}
          />
        }
      >
        <Route
          index
          element={
            <Inicio
              nome={estado.usuario.nome}
              administrador={ehAdministrador}
              dirigente={dirige}
              soCampo={soCampo}
            />
          }
        />
        {dirige && <Route path="meu-campo" element={<MeuCampo />} />}
        {ehAdministrador && (
          <Route path="usuarios" element={<Usuarios podeAlterar />} />
        )}
        {!soCampo && (
          <>
            <Route path="irmas" element={<Irmas podeAlterar={podeAlterar} />} />
            <Route path="irmas/nova" element={<FormularioIrma />} />
            <Route
              path="irmas/:id"
              element={<PaginaIrma podeAlterar={podeAlterar} />}
            />
            <Route path="irmas/:id/editar" element={<FormularioIrma />} />
            <Route
              path="irmaos"
              element={<Irmas podeAlterar={podeAlterar} grupo="irmao" />}
            />
            <Route path="irmaos/novo" element={<FormularioIrma grupo="irmao" />} />
            <Route
              path="irmaos/:id"
              element={<PaginaIrma podeAlterar={podeAlterar} grupo="irmao" />}
            />
            <Route
              path="irmaos/:id/editar"
              element={<FormularioIrma grupo="irmao" />}
            />
            <Route
              path="partes"
              element={<CadastroDePartes podeAlterar={podeAlterar} />}
            />
            <Route path="partes/nova" element={<FormularioParte />} />
            <Route path="partes/:id/editar" element={<FormularioParte />} />
            <Route path="eventos" element={<Eventos podeAlterar={podeAlterar} />} />
            <Route path="mes" element={<Mes />} />
          </>
        )}
        <Route path="foto/:destino" element={<VerFoto />} />
        <Route
          path="territorio"
          element={<Campo podeAlterar={podeAlterarOCampo} soCampo={soCampo} />}
        />
        <Route
          path="territorio/relatorio"
          element={<RelatorioDoCampo podeAlterar={podeAlterarOCampo} />}
        />
        <Route
          path="territorio/calendario"
          element={<CalendarioDoCampo podeAlterar={podeAlterarOCampo} />}
        />
        <Route
          path="territorio/calendario/:data"
          element={<DiaDoCalendario podeAlterar={podeAlterarOCampo} />}
        />
        <Route path="campo" element={<Navigate to="/campo/territorios" replace />} />
        <Route
          path="campo/territorios"
          element={<Territorio podeAlterar={podeAlterarOCampo} />}
        />
        <Route
          path="campo/dias"
          element={<DiasDeCampo podeAlterar={podeAlterarOCampo} />}
        />
        <Route path="campo/saidas" element={<Navigate to="/campo/dias" replace />} />
        <Route
          path="campo/campanha"
          element={<Campanha podeAlterar={podeAlterarOCampo} />}
        />
        {/* Os endereços de antes da reorganização: quem os guardou continua chegando. */}
        <Route
          path="territorio/cadastro"
          element={<Navigate to="/campo/territorios" replace />}
        />
        <Route path="territorio/dias" element={<Navigate to="/campo/dias" replace />} />
        <Route
          path="territorio/campanha"
          element={<Navigate to="/campo/campanha" replace />}
        />
        <Route
          path="territorio/lancamentos"
          element={<Navigate to="/territorio" replace />}
        />
        <Route
          path="territorio/mensagem"
          element={<Navigate to="/territorio" replace />}
        />
        {!soCampo && (
          <Route
            path="semana"
            element={<RegistrarSemana podeAlterar={podeAlterar} />}
          />
        )}
        <Route
          path="*"
          element={soCampo ? <Navigate to="/territorio" replace /> : <NaoEncontrada />}
        />
      </Route>
    </Routes>
  );
}
