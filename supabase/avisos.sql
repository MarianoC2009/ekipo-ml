-- Ekipo ML · tablas para los avisos. Pegar en Supabase → SQL Editor → Run.
create table if not exists public.push_keys (id int primary key, pub text not null, priv text not null);
create table if not exists public.push_subs (endpoint text primary key, sub jsonb not null, who text, created_at timestamptz default now());
alter table public.push_keys enable row level security;
alter table public.push_subs enable row level security;
-- Sin políticas: nadie puede leerlas desde la app; solo la función "avisos".
