-- ============================================================
-- ClassHaven · Gut zu wissen (Angaben und Erlaubnisse der Eltern)
-- ------------------------------------------------------------
-- Plan: docs/plan-gut-zu-wissen.md
--
-- Eltern halten aktuell, was Lehrpersonen über ihr Kind wissen sollen
-- (Allergie, Turnbefreiung …) und was sie erlauben (Fotos, Website …).
--
-- Die Regeln stehen hier in der Datenbank, nicht nur in der Oberfläche:
--   · Geschrieben wird NUR über Funktionen. Kein Schreibrecht auf Tabellen.
--   · Erlaubnisse und gültige Angaben kann nur ein Elternteil des Kindes
--     setzen. Lehrpersonen schlagen höchstens vor.
--   · Kinder sehen nichts, andere Eltern sehen nichts.
--   · Lehrpersonen sehen nur Gültiges aus ihren eigenen, freigegebenen
--     Klassen. Abgelaufenes blendet schon die Leseregel aus.
--   · Die Klasse wird nie mitgespeichert, sondern über das Kind bestimmt
--     (Klassenwechsel, Geschwister in zwei Klassen).
--   · Freigabe pro Klasse in gut_zu_wissen_klassen. Ohne Zeile: alles zu.
--
-- Gesundheitsangaben sind besondere Daten (Art. 9 DSGVO): Sie lassen sich nur
-- speichern, wenn dieses Elternteil ausdrücklich eingewilligt hat. Wird die
-- Einwilligung zurückgezogen, sind die Angaben dieses Elternteils sofort weg.
--
-- Voraussetzung: feature-parent-children-step2-funktionen.sql, add-admin.sql
-- Idempotent. Im Supabase SQL-Editor ausführen.
-- Rückbau: supabase/rollback-gut-zu-wissen.sql
-- ============================================================

begin;

-- ---- 1) Tabellen ----

create table if not exists public.gut_zu_wissen_klassen (
  class_id   uuid primary key references public.classes(id) on delete cascade,
  enabled    boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.child_infos (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references public.profiles(id) on delete cascade,
  art          text not null check (art in ('allergie', 'turnen', 'medikament', 'sehen', 'heimweg', 'anderes')),
  body         text not null check (char_length(btrim(body)) between 1 and 200),
  -- Zweites Feld: „Im Ernstfall“, „Liegt“ oder „Wird abgeholt von“
  zusatz       text check (zusatz is null or char_length(zusatz) <= 200),
  notfall      boolean not null default false,
  -- Letzter Tag, an dem die Angabe gilt (dieser Tag zählt noch mit).
  valid_until  date not null,
  status       text not null default 'aktiv' check (status in ('vorschlag', 'aktiv')),
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  confirmed_by uuid references public.profiles(id) on delete set null,
  confirmed_at timestamptz,
  message_id   uuid references public.messages(id) on delete set null
);
create index if not exists child_infos_student_idx on public.child_infos (student_id);

-- Nur anhängen: gültig ist die neueste Zeile je Frage und Elternteil, der
-- Rest ist der Nachweis. Auch die Einwilligung für Gesundheitsangaben steht
-- hier (frage = 'gesundheit').
create table if not exists public.child_permissions (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles(id) on delete cascade,
  frage       text not null check (frage ~ '^[a-z_]{2,40}$'),
  fassung     smallint not null check (fassung > 0),
  wortlaut    text not null check (char_length(wortlaut) between 1 and 400),
  antwort     boolean not null,
  answered_by uuid references public.profiles(id) on delete set null,
  answered_at timestamptz not null default clock_timestamp(),
  valid_until date not null,
  -- Nach einem Widerruf: Bild wurde entfernt.
  removed_by  uuid references public.profiles(id) on delete set null,
  removed_at  timestamptz
);
create index if not exists child_permissions_student_idx on public.child_permissions (student_id, frage, answered_at desc);

create table if not exists public.child_info_reads (
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  class_id   uuid not null references public.classes(id) on delete cascade,
  seen_at    timestamptz not null default now(),
  primary key (teacher_id, class_id)
);

-- ---- 2) Hilfsfunktionen ----

create or replace function public.gzw_heute()
returns date language sql stable set search_path = public as $$
  select (now() at time zone 'Europe/Vienna')::date
$$;

-- 31. August. Gegenstück: schuljahrEnde() in lib/gutZuWissen.ts.
create or replace function public.gzw_schuljahr_ende()
returns date language sql stable set search_path = public as $$
  select make_date(
    extract(year from public.gzw_heute())::int
      + case when extract(month from public.gzw_heute()) >= 9 then 1 else 0 end,
    8, 31)
$$;

-- Bin ich ein Elternteil dieses Kindes?
create or replace function public.gzw_mein_kind(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'parent')
     and p_student in (select public.my_child_ids())
$$;

-- Ist das System in der Klasse dieses Kindes freigegeben?
create or replace function public.gzw_frei(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles s
      join public.gut_zu_wissen_klassen k on k.class_id = s.class_id and k.enabled
     where s.id = p_student and s.role = 'student')
$$;

-- Kinder meiner freigegebenen Klassen. Leer für alle außer Lehrpersonen.
create or replace function public.gzw_klassenkinder()
returns setof uuid language sql stable security definer set search_path = public as $$
  select s.id
    from public.profiles s
    join public.gut_zu_wissen_klassen k on k.class_id = s.class_id and k.enabled
   where public.is_teacher()
     and s.role = 'student'
     and s.class_id in (select public.my_class_ids())
$$;

-- ---- 3) Leseregeln ----

alter table public.gut_zu_wissen_klassen enable row level security;
alter table public.child_infos           enable row level security;
alter table public.child_permissions     enable row level security;
alter table public.child_info_reads      enable row level security;

drop policy if exists "gzw_klassen_lesen" on public.gut_zu_wissen_klassen;
create policy "gzw_klassen_lesen" on public.gut_zu_wissen_klassen for select to authenticated
  using (class_id in (select public.my_class_ids()));

-- Eltern: alles zum eigenen Kind, auch Vorschläge und gerade Abgelaufenes
-- (für „Noch aktuell?“).
drop policy if exists "child_infos_eltern" on public.child_infos;
create policy "child_infos_eltern" on public.child_infos for select to authenticated
  using ((select public.gzw_mein_kind(student_id)));

-- Lehrpersonen: Gültiges ihrer Klassen, dazu die eigenen offenen Vorschläge.
drop policy if exists "child_infos_lehrpersonen" on public.child_infos;
create policy "child_infos_lehrpersonen" on public.child_infos for select to authenticated
  using (
    student_id in (select public.gzw_klassenkinder())
    and (
      (status = 'aktiv' and valid_until >= public.gzw_heute())
      or (status = 'vorschlag' and created_by = auth.uid())
    )
  );

drop policy if exists "child_permissions_eltern" on public.child_permissions;
create policy "child_permissions_eltern" on public.child_permissions for select to authenticated
  using ((select public.gzw_mein_kind(student_id)));

drop policy if exists "child_permissions_lehrpersonen" on public.child_permissions;
create policy "child_permissions_lehrpersonen" on public.child_permissions for select to authenticated
  using (frage <> 'gesundheit' and student_id in (select public.gzw_klassenkinder()));

drop policy if exists "child_info_reads_eigene" on public.child_info_reads;
create policy "child_info_reads_eigene" on public.child_info_reads for select to authenticated
  using (teacher_id = auth.uid());

-- Nur lesen. Neue Tabellen brauchen seit 30.10. ausdrückliche GRANTs.
revoke all on public.gut_zu_wissen_klassen, public.child_infos, public.child_permissions, public.child_info_reads
  from public, anon, authenticated;
grant select on public.gut_zu_wissen_klassen, public.child_infos, public.child_permissions, public.child_info_reads
  to authenticated;
grant all on public.gut_zu_wissen_klassen, public.child_infos, public.child_permissions, public.child_info_reads
  to service_role;

-- ---- 4) Schreiben: Eltern ----

-- Angabe anlegen, ändern, verlängern oder einen Vorschlag annehmen.
create or replace function public.gzw_angabe_speichern(
  p_id uuid, p_student uuid, p_art text, p_body text, p_zusatz text, p_notfall boolean, p_bis date
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.gzw_mein_kind(p_student) or not public.gzw_frei(p_student) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  if p_bis is null or p_bis < public.gzw_heute() or p_bis > public.gzw_schuljahr_ende() then
    raise exception 'Das Datum muss zwischen heute und dem Ende des Schuljahres liegen.' using errcode = 'P0001';
  end if;
  -- Alles außer dem Heimweg kann etwas über die Gesundheit verraten.
  if p_art <> 'heimweg' and not coalesce((
    select antwort and valid_until >= public.gzw_heute()
      from public.child_permissions
     where student_id = p_student and frage = 'gesundheit' and answered_by = auth.uid()
     order by answered_at desc limit 1), false) then
    raise exception 'Bitte zuerst der Speicherung zustimmen.' using errcode = 'P0001';
  end if;

  if p_id is null then
    insert into public.child_infos (student_id, art, body, zusatz, notfall, valid_until, status, created_by, confirmed_by, confirmed_at)
    values (p_student, p_art, btrim(p_body), nullif(btrim(p_zusatz), ''),
            coalesce(p_notfall, false) and p_art in ('allergie', 'medikament'), p_bis, 'aktiv', auth.uid(), auth.uid(), now())
    returning id into v_id;
  else
    update public.child_infos
       set art = p_art, body = btrim(p_body), zusatz = nullif(btrim(p_zusatz), ''),
           notfall = coalesce(p_notfall, false) and p_art in ('allergie', 'medikament'),
           valid_until = p_bis, status = 'aktiv', confirmed_by = auth.uid(), confirmed_at = now()
     where id = p_id and student_id = p_student
    returning id into v_id;
    if v_id is null then
      raise exception 'Diese Angabe gibt es nicht mehr.' using errcode = 'P0001';
    end if;
  end if;
  return v_id;
end $$;

-- Eltern löschen jede Angabe und jeden Vorschlag zu ihrem Kind (endgültig),
-- Lehrpersonen nur den eigenen, noch offenen Vorschlag.
create or replace function public.gzw_angabe_loeschen(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.child_infos
   where id = p_id
     and (public.gzw_mein_kind(student_id)
          or (public.is_teacher() and status = 'vorschlag' and created_by = auth.uid()));
end $$;

-- Eine Frage beantworten. Frühere Antworten bleiben als Nachweis stehen.
create or replace function public.gzw_erlauben(
  p_student uuid, p_frage text, p_fassung integer, p_wortlaut text, p_antwort boolean
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.gzw_mein_kind(p_student) or not public.gzw_frei(p_student) or p_antwort is null then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  insert into public.child_permissions (student_id, frage, fassung, wortlaut, antwort, answered_by, valid_until)
  values (p_student, p_frage, p_fassung::smallint, p_wortlaut, p_antwort, auth.uid(), public.gzw_schuljahr_ende());

  if p_frage = 'gesundheit' and not p_antwort then
    -- Gelöscht wird, was dieses Elternteil eingetragen oder bestätigt hat.
    -- Angaben des anderen Elternteils bleiben, solange dessen eigene
    -- Einwilligung gilt. Gilt keine mehr, ist alles weg.
    delete from public.child_infos
     where student_id = p_student and art <> 'heimweg'
       and (confirmed_by = auth.uid()
            or not exists (
              select 1 from (
                select distinct on (answered_by) antwort, valid_until
                  from public.child_permissions
                 where student_id = p_student and frage = 'gesundheit' and answered_by <> auth.uid()
                 order by answered_by, answered_at desc) andere
               where andere.antwort and andere.valid_until >= public.gzw_heute()));
  end if;
end $$;

-- ---- 5) Schreiben: Lehrpersonen ----

-- Vorschlag an die Familie. Gilt erst, wenn sie zustimmt.
create or replace function public.gzw_vorschlagen(
  p_student uuid, p_art text, p_body text, p_zusatz text, p_bis date, p_message uuid
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_student not in (select public.gzw_klassenkinder()) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  if p_bis is null or p_bis < public.gzw_heute() or p_bis > public.gzw_schuljahr_ende() then
    raise exception 'Das Datum muss zwischen heute und dem Ende des Schuljahres liegen.' using errcode = 'P0001';
  end if;
  -- Die Nachricht muss aus dem Heft einer Familie dieses Kindes stammen.
  if p_message is not null and not exists (
    select 1 from public.messages m
      join public.parent_children pc on pc.parent_id = m.parent_id and pc.student_id = p_student
      join public.profiles s on s.id = p_student and s.class_id = m.class_id
     where m.id = p_message) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  insert into public.child_infos (student_id, art, body, zusatz, valid_until, status, created_by, message_id)
  values (p_student, p_art, btrim(p_body), nullif(btrim(p_zusatz), ''), p_bis, 'vorschlag', auth.uid(), p_message)
  returning id into v_id;
  return v_id;
end $$;

-- Nach einem Widerruf: „Bild ist entfernt“.
create or replace function public.gzw_widerruf_erledigt(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.child_permissions
     set removed_by = auth.uid(), removed_at = now()
   where id = p_id and not antwort and removed_at is null
     and student_id in (select public.gzw_klassenkinder());
end $$;

-- Merkt sich, bis wohin eine Lehrperson die Angaben gesehen hat. p_bis ist
-- der Zeitpunkt der neuesten angezeigten Angabe: Kam nach dem Laden der Seite
-- noch etwas dazu, bleibt es „neu“.
drop function if exists public.gzw_gesehen(uuid);
create or replace function public.gzw_gesehen(p_class uuid, p_bis timestamptz default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_bis timestamptz := least(coalesce(p_bis, now()), now());
begin
  if not public.is_teacher() or p_class not in (select public.my_class_ids()) then return; end if;
  insert into public.child_info_reads as r (teacher_id, class_id, seen_at) values (auth.uid(), p_class, v_bis)
  on conflict (teacher_id, class_id) do update set seen_at = greatest(r.seen_at, excluded.seen_at);
end $$;

-- ---- 6) Aufräumen: Abgelaufenes und liegen gebliebene Vorschläge ----

create or replace function public.gzw_aufraeumen()
returns void language sql security definer set search_path = public as $$
  delete from public.child_infos
   where valid_until < public.gzw_heute() - 30
      or (status = 'vorschlag' and created_at < now() - interval '30 days')
$$;

-- Funktionen sind sonst für alle ausführbar, auch ohne Anmeldung.
revoke all on function
  public.gzw_heute(), public.gzw_schuljahr_ende(), public.gzw_mein_kind(uuid), public.gzw_frei(uuid),
  public.gzw_klassenkinder(),
  public.gzw_angabe_speichern(uuid, uuid, text, text, text, boolean, date),
  public.gzw_angabe_loeschen(uuid),
  public.gzw_erlauben(uuid, text, integer, text, boolean),
  public.gzw_vorschlagen(uuid, text, text, text, date, uuid),
  public.gzw_widerruf_erledigt(uuid), public.gzw_gesehen(uuid, timestamptz), public.gzw_aufraeumen()
  from public, anon, authenticated;
grant execute on function
  public.gzw_heute(), public.gzw_schuljahr_ende(), public.gzw_mein_kind(uuid), public.gzw_frei(uuid),
  public.gzw_klassenkinder(),
  public.gzw_angabe_speichern(uuid, uuid, text, text, text, boolean, date),
  public.gzw_angabe_loeschen(uuid),
  public.gzw_erlauben(uuid, text, integer, text, boolean),
  public.gzw_vorschlagen(uuid, text, text, text, date, uuid),
  public.gzw_widerruf_erledigt(uuid), public.gzw_gesehen(uuid, timestamptz)
  to authenticated;
grant execute on function public.gzw_aufraeumen() to service_role;

-- ---- 7) Freigabe: vorerst nur die Testklasse 1t ----
insert into public.gut_zu_wissen_klassen (class_id, enabled)
select id, true from public.classes where id = 'b0f8dcdf-7660-4423-b1c4-cb6a34c792a4'
on conflict (class_id) do update set enabled = true, updated_at = now();

-- ---- 8) Täglicher Löschlauf (3:40 UTC) ----
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'gut-zu-wissen-aufraeumen';
    perform cron.schedule('gut-zu-wissen-aufraeumen', '40 3 * * *', 'select public.gzw_aufraeumen();');
  end if;
end $do$;

commit;

-- Neue Tabellen und Funktionen sofort für die App sichtbar machen.
notify pgrst, 'reload schema';

-- ---- Kontrolle ----
-- Erwartet: 1t / true / 4 / 11
select c.name as klasse, k.enabled as frei,
       (select count(*) from pg_tables where schemaname = 'public'
          and tablename in ('gut_zu_wissen_klassen', 'child_infos', 'child_permissions', 'child_info_reads') and rowsecurity) as tabellen_mit_rls,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname like 'gzw\_%' and has_function_privilege('authenticated', p.oid, 'execute')) as funktionen
  from public.gut_zu_wissen_klassen k join public.classes c on c.id = k.class_id;
