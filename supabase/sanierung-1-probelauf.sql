-- PROBELAUF zu sanierung-1-rechte.sql. Speichert NICHTS: endet absichtlich mit
-- einer Fehlermeldung, die das Ergebnis enthält und alles zurückrollt.
-- Erwartet: „0 Fehler“.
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

do $probe$
declare
  kind uuid; eltern uuid; lp uuid; anderes uuid; fremdkl uuid; msg uuid; n int;
  b text := ''; fehler int := 0; f record;
begin
  select p.id into kind from public.profiles p join public.classes c on c.id = p.class_id where p.role = 'student' and c.name = '1t' order by p.id limit 1;
  select p.id into anderes from public.profiles p join public.classes c on c.id = p.class_id where p.role = 'student' and c.name = '1t' and p.id <> kind order by p.id limit 1;
  -- Lehrperson ohne Admin-Recht; für die Probe (wird zurückgerollt) der 1t zugeordnet.
  select id into lp from public.profiles where role = 'teacher' and not is_admin order by id limit 1;
  insert into public.teacher_classes (teacher_id, class_id, is_primary) select lp, class_id, false from public.profiles where id = kind on conflict do nothing;
  select id into fremdkl from public.classes where id not in (select class_id from public.teacher_classes where teacher_id = lp) limit 1;
  select m.id, m.parent_id into msg, eltern from public.messages m join public.classes c on c.id = m.class_id
   where c.name = '1t' and m.deleted_at is null and m.sender_id <> m.parent_id and m.addressed_teacher_id is null limit 1;

  for f in select * from (values
    ('Kind: Rolle ändern',            kind,   format('update public.profiles set role = %L where id = %L', 'teacher', kind), false),
    ('Kind: Admin werden',            kind,   format('update public.profiles set is_admin = true where id = %L', kind), false),
    ('Kind: Klasse wechseln',         kind,   format('update public.profiles set class_id = %L where id = %L', fremdkl, kind), false),
    ('Kind: Spezialrolle nehmen',     kind,   format('update public.profiles set special_role = %L where id = %L', case when (select special_role from public.profiles where id = kind) = 'hw_admin' then 'klassensprecher' else 'hw_admin' end, kind), false),
    ('Kind: Avatar ändern',           kind,   format('update public.profiles set avatar_seed = %L where id = %L', 'probe', kind), true),
    ('Kind: Willkommen abschließen',  kind,   format('update public.profiles set onboarded_at = now() where id = %L', kind), true),
    ('Eltern: Admin werden',          eltern, format('update public.profiles set is_admin = true where id = %L', eltern), false),
    ('Eltern: Heft-Text ändern',      eltern, format('update public.messages set body = %L where id = %L', 'probe', msg), false),
    ('Eltern: gesehen',               eltern, format('update public.messages set seen_at = now() where id = %L', msg), true),
    ('Eltern: zur Kenntnis nehmen',   eltern, format('update public.messages set acknowledged_at = now() where id = %L', msg), true),
    ('LP: Admin werden',              lp,     format('update public.profiles set is_admin = true where id = %L', lp), false),
    ('LP: Klassenzuordnung ändern',   lp,     format('update public.teacher_classes set class_id = %L where teacher_id = %L and class_id = (select class_id from public.profiles where id = %L)', fremdkl, lp, kind), false),
    ('LP: Fächer speichern',          lp,     format('update public.teacher_classes set subjects = %L where teacher_id = %L', '[]', lp), true),
    ('LP: Spezialrolle vergeben',     lp,     format('update public.profiles set special_role = %L where id = %L', 'klassensprecher', anderes), true),
    ('LP: Kind zum Admin machen',     lp,     format('update public.profiles set is_admin = true where id = %L', anderes), false),
    ('LP: Profil direkt löschen',     lp,     format('delete from public.profiles where id = %L', anderes), false),
    ('LP: Kinder der Klasse lesen',   lp,     format('select 1 from public.profiles where id = %L', anderes), true)
  ) as t(name, wer, befehl, soll) loop
    if f.wer is null or f.befehl is null then
      b := b || E'\n?  ' || f.name || ' (keine Testdaten)'; fehler := fehler + 1; continue;
    end if;
    begin
      perform set_config('request.jwt.claims', json_build_object('sub', f.wer, 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', f.wer::text, true);
      set local role authenticated;
      execute f.befehl;
      get diagnostics n = row_count;
      reset role;
    exception when others then
      n := case when sqlstate = '42501' then 0 else -1 end;
      if n = -1 then b := b || E'\n   (unerwartet: ' || sqlerrm || ')'; end if;
    end;
    reset role;
    if n >= 0 and (n > 0) = f.soll then b := b || E'\nOK ' || f.name || case when f.soll then ' -> geht' else ' -> gesperrt' end;
    else fehler := fehler + 1; b := b || E'\nFEHLER ' || f.name; end if;
  end loop;
  raise exception E'PROBELAUF (nichts gespeichert): % Fehler%', fehler, b;
end
$probe$;
rollback;
