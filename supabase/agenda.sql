-- Agenda M: tabla con la agenda personal (una fila por usuario, solo la ve su dueño).
-- Pegar en Supabase → SQL Editor → Run (una sola vez).
create table if not exists public.agenda (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.agenda enable row level security;
create policy "dueño lee" on public.agenda for select to authenticated using (user_id = auth.uid());
create policy "dueño crea" on public.agenda for insert to authenticated with check (user_id = auth.uid());
create policy "dueño actualiza" on public.agenda for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
alter publication supabase_realtime add table public.agenda;
-- Los turnos y citas de mamá se leen de la tabla "estado" de Ekipo ML (solo lectura; Agenda M nunca la escribe).
