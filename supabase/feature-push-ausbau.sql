-- ============================================================
-- Push-Ausbau (Dezember 2026)
--
-- 1. Zwei neue Arten in notification_prefs:
--      'vorabend' : Eltern, 18:00 am Vorabend (Erinnerungen für morgen)
--      'briefing' : Lehrpersonen, 7:15 an Schultagen (Morgen-Briefing)
--    'reminders' (gab es schon) = neue Erinnerung an Eltern, sofort
--    (außerhalb der Ruhezeit 20–7 Uhr, sonst beim nächsten Lauf ab 7 Uhr).
-- 2. push_log: merkt sich, was schon verschickt wurde (nie doppelt).
--    Nur der Server (service_role) liest und schreibt.
-- 3. pg_cron ruft alle 15 Minuten /api/push/cron auf.
--
-- VORHER einmal im SQL-Editor das Secret im Vault ablegen (gleicher Wert
-- wie PUSH_WEBHOOK_SECRET in Vercel; nie in diese Datei schreiben, das
-- Repo ist öffentlich):
--   select vault.create_secret('<PUSH_WEBHOOK_SECRET>', 'push_cron_secret');
-- Voraussetzung: Extensions pg_cron und pg_net aktiv.
--
-- Idempotent. Rollback: unten (auskommentiert).
-- ============================================================

-- 1. Arten erweitern (Check unbenannt angelegt → Namen auflösen)
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.notification_prefs'::regclass and contype = 'c'
     and pg_get_constraintdef(oid) like '%kind%';
  if c is not null then
    execute format('alter table public.notification_prefs drop constraint %I', c);
  end if;
end $$;

alter table public.notification_prefs
  add constraint notification_prefs_kind_check
  check (kind in ('messages', 'events', 'reminders', 'homework', 'vorabend', 'briefing'));

-- 2. Versand-Protokoll
create table if not exists public.push_log (
  key      text primary key,
  sent_at  timestamptz not null default now()
);
alter table public.push_log enable row level security;
-- keine Policies: nur service_role (umgeht RLS)
grant select, insert, delete on public.push_log to service_role;

-- 3. Cron-Job (alle 15 Minuten)
select cron.unschedule('push-cron') where exists (select 1 from cron.job where jobname = 'push-cron');
select cron.schedule(
  'push-cron',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://classhaven.at/api/push/cron',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- Alte Einträge nach 30 Tagen wegräumen (täglich 3:30 UTC)
select cron.unschedule('push-log-aufraeumen') where exists (select 1 from cron.job where jobname = 'push-log-aufraeumen');
select cron.schedule('push-log-aufraeumen', '30 3 * * *',
  $$ delete from public.push_log where sent_at < now() - interval '30 days'; $$);

-- ── Rollback ────────────────────────────────────────────────
-- select cron.unschedule('push-cron');
-- select cron.unschedule('push-log-aufraeumen');
-- drop table if exists public.push_log;
-- delete from public.notification_prefs where kind in ('vorabend', 'briefing');
-- alter table public.notification_prefs drop constraint notification_prefs_kind_check;
-- alter table public.notification_prefs add constraint notification_prefs_kind_check
--   check (kind in ('messages', 'events', 'reminders', 'homework'));
