-- ============================================================
-- ClassHaven · Klassenchat: Testmodus
-- ------------------------------------------------------------
-- Hebt die Öffnungszeiten (Mo–Fr 7–19) für EINE Klasse auf, damit
-- Kinderkonten auch abends und am Wochenende schreiben können.
-- Nur für die Testklasse 1t gedacht. Pause und Stummschaltung
-- gelten weiterhin.
--
-- Abschalten:
--   update public.class_chat_settings set test_ignore_hours = false
--   where class_id = 'b0f8dcdf-7660-4423-b1c4-cb6a34c792a4';
--
-- Idempotent. Im Supabase SQL-Editor ausführen.
-- ============================================================

alter table public.class_chat_settings
  add column if not exists test_ignore_hours boolean not null default false;

create or replace function public.chat_can_post(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.class_chat_settings s where s.class_id = cid and s.enabled)
     and (
       public.chat_is_teacher(cid)
       or (
         exists (select 1 from public.profiles where id = auth.uid() and role = 'student' and class_id = cid)
         and (
           public.chat_is_open()
           or exists (select 1 from public.class_chat_settings s where s.class_id = cid and s.test_ignore_hours)
         )
         and not exists (select 1 from public.class_chat_settings s where s.class_id = cid and s.paused)
         and not exists (select 1 from public.class_chat_mutes m where m.class_id = cid and m.user_id = auth.uid() and m.until > now())
       )
     )
$$;

-- Lehrpersonen dürfen über die App nur Pause und Hinweis ändern, nicht den
-- Testmodus oder die Freigabe: Spalten-GRANT statt Tabellen-GRANT.
revoke update on public.class_chat_settings from authenticated;
grant update (paused, pause_text, updated_at) on public.class_chat_settings to authenticated;

update public.class_chat_settings set test_ignore_hours = true
where class_id = 'b0f8dcdf-7660-4423-b1c4-cb6a34c792a4';

-- Kontrolle
select c.name, s.enabled, s.paused, s.test_ignore_hours
from public.class_chat_settings s join public.classes c on c.id = s.class_id;
