/**
 * Camada de dados: login e acesso ao Supabase.
 *
 * O banco usa snake_case; o resto do sistema usa camelCase. A tradução acontece
 * só aqui, para as regras (src/regras.js) não saberem que existe um banco.
 */
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { CONFIG } from "../config.js";

export const TEMPLATE_PADRAO =
  "{saudacao}. Segue sua participação na reunião Vida e Ministério, é a mesma " +
  "designação que os irmãos receberam no Salão do Reino em papel. Qualquer dúvida " +
  "pode falar comigo ou com o irmão Yuri. Boa parte!";

const sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey);

/** Erro com mensagem já pronta para a tela. */
class ErroDeBanco extends Error {}

function conferir({ error }) {
  if (!error) return;
  if (error.code === "23503") {
    throw new ErroDeBanco(
      "Essa irmã aparece no histórico de designações. Desmarque “ativa” para tirá-la da fila — assim o histórico é preservado.",
    );
  }
  throw new ErroDeBanco(error.message || "Não foi possível falar com o banco.");
}

/* ---------- sessão ---------- */

export async function sessaoAtual() {
  const { data } = await sb.auth.getSession();
  return data.session ?? null;
}

export async function entrar(email, senha) {
  const { error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) throw new ErroDeBanco("E-mail ou senha não conferem.");
}

export async function sair() {
  await sb.auth.signOut();
}

export function aoMudarSessao(callback) {
  sb.auth.onAuthStateChange((_evento, sessao) => callback(sessao));
}

/* ---------- leitura ---------- */

const paraIrma = (r) => ({
  id: r.id,
  nome: r.nome,
  ativa: r.ativa,
  soAjudante: r.so_ajudante,
});

const paraDesignacao = (r) => ({
  id: r.id,
  data: r.data,
  parte: r.parte ?? "",
  principalId: r.principal_id,
  ajudanteId: r.ajudante_id,
});

export async function carregarTudo() {
  const [irmas, designacoes, config] = await Promise.all([
    sb.from("irmas").select("*").order("nome"),
    sb.from("designacoes").select("*").order("data", { ascending: false }),
    sb.from("config").select("*").maybeSingle(),
  ]);
  conferir(irmas);
  conferir(designacoes);
  conferir(config);
  return {
    irmas: irmas.data.map(paraIrma),
    designacoes: designacoes.data.map(paraDesignacao),
    config: { template: config.data?.template || TEMPLATE_PADRAO },
  };
}

/* ---------- escrita ---------- */

export async function criarIrmas(nomes) {
  const linhas = nomes.map((nome) => ({ nome }));
  conferir(await sb.from("irmas").insert(linhas));
}

export async function alterarIrma(id, campos) {
  const linha = {};
  if ("ativa" in campos) linha.ativa = campos.ativa;
  if ("soAjudante" in campos) linha.so_ajudante = campos.soAjudante;
  conferir(await sb.from("irmas").update(linha).eq("id", id));
}

export async function apagarIrma(id) {
  conferir(await sb.from("irmas").delete().eq("id", id));
}

export async function criarDesignacoes(duplas) {
  const linhas = duplas.map((d) => ({
    data: d.data,
    parte: d.parte || "",
    principal_id: d.principalId,
    ajudante_id: d.ajudanteId,
  }));
  conferir(await sb.from("designacoes").insert(linhas));
}

export async function apagarDesignacao(id) {
  conferir(await sb.from("designacoes").delete().eq("id", id));
}

export async function salvarTemplate(template) {
  const { data } = await sb.auth.getUser();
  conferir(
    await sb.from("config").upsert({ user_id: data.user.id, template }, { onConflict: "user_id" }),
  );
}
