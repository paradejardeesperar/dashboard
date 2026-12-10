-- Una sola tabla para las ocho colecciones del dashboard (holdings, accounts, watchlist,
-- quotes, history, market, news, congress, meta). Cada fila es de un usuario.
create table if not exists public.docs (
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  col        text not null,
  id         text not null,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (owner, col, id)
);

alter table public.docs enable row level security;

drop policy if exists "solo el dueno" on public.docs;
create policy "solo el dueno" on public.docs
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

-- cambios en vivo; replica identity full para que un DELETE traiga col e id
alter table public.docs replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;
