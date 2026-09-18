/**
 * Ligação com o seu projeto Supabase.
 *
 * A chave "anon" é pública por definição — ela vai no navegador de qualquer
 * jeito, e quem protege os dados é o login somado às políticas de RLS do
 * supabase/schema.sql. Por isso ela pode ficar no repositório. A chave que
 * NUNCA pode sair do painel do Supabase é a `service_role`.
 */
export const CONFIG = {
  supabaseUrl: "https://SEU-PROJETO.supabase.co",
  supabaseAnonKey: "COLE-AQUI-A-CHAVE-ANON",
};
