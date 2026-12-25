-- ============================================================
-- ClassHaven · Sanierung, Etappe 1: Schreibrechte je Spalte
-- ------------------------------------------------------------
-- RLS entscheidet über ZEILEN, nicht über Spalten. Dadurch durfte jedes
-- Konto im eigenen Profil auch Rolle, Admin-Recht und Klasse ändern,
-- Lehrpersonen ihre Klassenzuordnung und Eltern den Text im Heft.
--
-- Lösung: ein Wächter nach dem Prinzip „alles verboten außer“. Neue Spalten
-- sind dadurch automatisch geschützt.
--
-- Unberührt: Service-Key, SQL-Editor und SECURITY-DEFINER-Funktionen
-- (current_user ist dort nicht „authenticated“) sowie Admins.
--
-- REIHENFOLGE: erst den Code veröffentlichen (deleteUser nutzt dann den
-- Service-Key), danach diese Datei. Idempotent.
-- Rückbau: rollback-sanierung-1-rechte.sql
-- ============================================================

begin;

create or replace function public.spaltenschutz()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  erlaubt text[] := '{}';
begin
  -- Bewusst SECURITY INVOKER: nur so zeigt current_user den echten Aufrufer.
  if current_user not in ('authenticated', 'anon') or public.is_admin() then
    return new;
  end if;

  if tg_table_name = 'profiles' then
    if old.id = auth.uid() then
      erlaubt := array['avatar_seed', 'avatar_color', 'avatar_hair_color', 'avatar_skin_color',
                       'gender', 'preferred_guide_icon', 'onboarded_at'];
    elsif to_jsonb(old)->>'role' = 'student' and public.is_teacher() then
      erlaubt := array['special_role'];
    end if;
  elsif tg_table_name = 'teacher_classes' then
    erlaubt := array['subjects'];
  elsif tg_table_name = 'messages' then
    erlaubt := array['seen_at'];
    -- „Zur Kenntnis genommen“ kann nur das Elternteil selbst setzen.
    if (to_jsonb(old)->>'parent_id')::uuid = auth.uid() then
      erlaubt := erlaubt || 'acknowledged_at'::text;
    end if;
  end if;

  if (to_jsonb(new) - erlaubt) is distinct from (to_jsonb(old) - erlaubt) then
    raise exception 'Diese Änderung ist nicht erlaubt' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- „zz_“: läuft nach den übrigen Wächtern (alphabetische Reihenfolge).
drop trigger if exists zz_spaltenschutz on public.profiles;
create trigger zz_spaltenschutz before update on public.profiles
  for each row execute function public.spaltenschutz();

drop trigger if exists zz_spaltenschutz on public.teacher_classes;
create trigger zz_spaltenschutz before update on public.teacher_classes
  for each row execute function public.spaltenschutz();

drop trigger if exists zz_spaltenschutz on public.messages;
create trigger zz_spaltenschutz before update on public.messages
  for each row execute function public.spaltenschutz();

-- Lehrpersonen legen Profile nicht mehr direkt an und löschen sie nicht mehr
-- direkt; beides läuft geprüft über den Server. Lesen deckt
-- profiles_read_classmates ab, die Spezialrolle profiles_teacher_special_role.
drop policy if exists "profiles_teacher_manage" on public.profiles;

drop policy if exists "profiles_teacher_special_role" on public.profiles;
create policy "profiles_teacher_special_role" on public.profiles for update to authenticated
  using (role = 'student' and class_id in (select public.my_class_ids()) and public.is_teacher())
  with check (role = 'student' and class_id in (select public.my_class_ids()) and public.is_teacher());

commit;
