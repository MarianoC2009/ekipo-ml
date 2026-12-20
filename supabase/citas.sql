-- Ekipo ML · recordatorios de citas. Pegar en Supabase → SQL Editor → Run (una sola vez).
alter table public.push_subs add column if not exists lead int default 24;
alter table public.push_subs add column if not exists scope text default 'mine';
alter table public.push_keys add column if not exists cron text;
update public.push_keys set cron = gen_random_uuid()::text where cron is null;
create table if not exists public.push_sent (k text primary key, at timestamptz default now());
alter table public.push_sent enable row level security;
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('ekipo-citas', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://gvtfeklgfnbabjgapvov.supabase.co/functions/v1/avisos',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select cron from public.push_keys where id = 1)),
    body := '{"action":"cron"}'::jsonb
  )
$$);
