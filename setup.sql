-- Ekipo ML: tabla con el estado compartido del calendario (una sola fila)
create table if not exists public.estado (
  id int primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.estado enable row level security;
create policy "familia lee" on public.estado for select to authenticated using (true);
create policy "familia crea" on public.estado for insert to authenticated with check (id = 1);
create policy "familia actualiza" on public.estado for update to authenticated using (id = 1) with check (id = 1);
alter publication supabase_realtime add table public.estado;
