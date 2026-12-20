-- ============================================================
-- ClassHaven · Klassenchat: Einstellungen pro Klasse
-- ------------------------------------------------------------
-- Lehrpersonen stellen im Chat (Zahnrad oben) selbst ein:
--   · Chat an/aus           (enabled)
--   · Öffnungszeiten        (open_from / open_until, volle Stunden)
--   · Wochenende offen      (open_weekend)
-- Pause und Pausentext gab es schon.
--
-- Die Datenbank setzt die Zeiten weiterhin selbst durch: chat_can_post()
-- liest sie jetzt aus class_chat_settings statt fest 7–19 Uhr.
-- Der Testmodus (test_ignore_hours) bleibt unverändert und ist über die
-- App nicht änderbar.
--
-- Voraussetzung: feature-klassenchat.sql + feature-klassenchat-testmodus.sql
-- Idempotent. Im Supabase SQL-Editor ausführen.
-- Rückbau: siehe ganz unten (auskommentiert).
-- ============================================================

alter table public.class_chat_settings
  add column if not exists open_from    smallint not null default 7,
  add column if not exists open_until   smallint not null default 19,
  add column if not exists open_weekend boolean  not null default false;

alter table public.class_chat_settings drop constraint if exists class_chat_settings_zeiten;
alter table public.class_chat_settings add constraint class_chat_settings_zeiten
  check (open_from between 0 and 23 and open_until between 1 and 24 and open_from < open_until);

-- Ist der Chat dieser Klasse gerade (nach ihren Zeiten) offen?
create or replace function public.chat_is_open_for(cid uuid, ts timestamptz default now())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.class_chat_settings s
    where s.class_id = cid
      and (s.open_weekend or extract(isodow from (ts at time zone 'Europe/Vienna')) between 1 and 5)
      and extract(hour from (ts at time zone 'Europe/Vienna')) >= s.open_from
      and extract(hour from (ts at time zone 'Europe/Vienna')) <  s.open_until
  )
$$;
grant execute on function public.chat_is_open_for(uuid, timestamptz) to authenticated;

create or replace function public.chat_can_post(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.class_chat_settings s where s.class_id = cid and s.enabled)
     and (
       public.chat_is_teacher(cid)
       or (
         exists (select 1 from public.profiles where id = auth.uid() and role = 'student' and class_id = cid)
         and (
           public.chat_is_open_for(cid)
           or exists (select 1 from public.class_chat_settings s where s.class_id = cid and s.test_ignore_hours)
         )
         and not exists (select 1 from public.class_chat_settings s where s.class_id = cid and s.paused)
         and not exists (select 1 from public.class_chat_mutes m where m.class_id = cid and m.user_id = auth.uid() and m.until > now())
       )
     )
$$;

-- Lehrpersonen dürfen jetzt auch An/Aus und die Zeiten ändern, aber
-- weiterhin NICHT den Testmodus (Spalten-GRANT).
revoke update on public.class_chat_settings from authenticated;
grant update (enabled, paused, pause_text, open_from, open_until, open_weekend, updated_at)
  on public.class_chat_settings to authenticated;

-- Kontrolle
select c.name, s.enabled, s.paused, s.open_from, s.open_until, s.open_weekend, s.test_ignore_hours
from public.class_chat_settings s join public.classes c on c.id = s.class_id;

-- ---- Rückbau (bei Bedarf einzeln ausführen) ----
-- Erst chat_can_post aus feature-klassenchat-testmodus.sql neu einspielen, dann:
-- drop function if exists public.chat_is_open_for(uuid, timestamptz);
-- alter table public.class_chat_settings drop constraint if exists class_chat_settings_zeiten,
--   drop column if exists open_from, drop column if exists open_until, drop column if exists open_weekend;
-- revoke update on public.class_chat_settings from authenticated;
-- grant update (paused, pause_text, updated_at) on public.class_chat_settings to authenticated;
