-- Escala Vida e Ministério — esquema do banco.
-- Rode isto uma vez no SQL Editor do projeto Supabase.
--
-- Cada linha pertence a um usuário (user_id) e o RLS garante que ninguém vê nem
-- escreve a linha de outro. Como só existe um usuário no projeto, na prática
-- isso isola os dados de qualquer pessoa que descubra a chave pública.

create table if not exists public.irmas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome        text not null check (length(btrim(nome)) > 0),
  ativa       boolean not null default true,
  so_ajudante boolean not null default false,
  criado_em   timestamptz not null default now()
);

create table if not exists public.designacoes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data         date not null,
  parte        text not null default '',
  -- on delete restrict: uma irmã que aparece no histórico não pode ser apagada.
  -- Para tirá-la da escala, desmarque "ativa" — o histórico continua valendo.
  principal_id uuid not null references public.irmas (id) on delete restrict,
  ajudante_id  uuid not null references public.irmas (id) on delete restrict,
  criado_em    timestamptz not null default now(),
  constraint papeis_diferentes check (principal_id <> ajudante_id)
);

create table if not exists public.config (
  user_id  uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  template text not null default ''
);

create index if not exists designacoes_user_data_idx on public.designacoes (user_id, data desc);
create index if not exists designacoes_principal_idx on public.designacoes (principal_id);
create index if not exists designacoes_ajudante_idx  on public.designacoes (ajudante_id);
create index if not exists irmas_user_idx            on public.irmas (user_id);

alter table public.irmas       enable row level security;
alter table public.designacoes enable row level security;
alter table public.config      enable row level security;

drop policy if exists irmas_do_dono on public.irmas;
create policy irmas_do_dono on public.irmas
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists designacoes_do_dono on public.designacoes;
create policy designacoes_do_dono on public.designacoes
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists config_do_dono on public.config;
create policy config_do_dono on public.config
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
