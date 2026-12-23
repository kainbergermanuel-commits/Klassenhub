-- ============================================================
-- ClassHaven · Mitteilungsheft: Familien mit Kindern in zwei Klassen
-- ------------------------------------------------------------
-- Fehler: messages_insert verlangte profiles.class_id = messages.class_id.
-- Ein Elternprofil trägt aber nur EINE Klasse. Familien, deren zweites Kind
-- in einer anderen Klasse sitzt, waren dort nicht anschreibbar. Weil eine
-- Sammelnachricht EIN Insert ist, scheiterte damit der ganze Versand an die
-- Klasse (betroffen: 4a, drei Familien).
--
-- Neu: Es zählt die Verknüpfung in parent_children und die Klasse des KINDES.
--
-- Zweiter Teil: Lehrpersonen dürfen auch die Profile dieser Eltern lesen.
-- Bisher sah nur, wer selbst in der Hauptklasse der Familie unterrichtet,
-- alle Familien; für andere fehlten sie lautlos in Heft-Liste und Versand.
--
-- SECURITY DEFINER, weil eine profiles-Policy, die parent_children liest
-- (deren Policy wieder profiles liest), sonst endlos rekursiv wäre. Beide
-- Funktionen antworten nur Lehrpersonen und nur für deren eigene Klassen.
--
-- Keine neue Tabelle, daher keine GRANTs auf Tabellen nötig.
-- Idempotent. Im Supabase SQL-Editor ausführen.
-- Rollback: rollback-messages-geschwister.sql
-- ============================================================

begin;

-- Eltern, die ein Kind in einer meiner Klassen haben.
create or replace function public.my_class_parent_ids()
returns setof uuid
language sql stable security definer
set search_path = public
as $$
  select distinct pc.parent_id
    from public.parent_children pc
    join public.profiles s on s.id = pc.student_id
   where public.is_teacher()
     and s.class_id in (select public.my_class_ids())
$$;

-- Hat dieses Elternteil ein Kind in genau dieser (meiner) Klasse?
create or replace function public.parent_in_my_class(p_parent uuid, p_class uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_teacher()
     and p_class in (select public.my_class_ids())
     and exists (
       select 1
         from public.parent_children pc
         join public.profiles s on s.id = pc.student_id
         join public.profiles e on e.id = pc.parent_id
        where pc.parent_id = p_parent
          and s.class_id = p_class
          and e.role = 'parent'
     )
$$;

revoke all on function public.my_class_parent_ids() from public, anon;
revoke all on function public.parent_in_my_class(uuid, uuid) from public, anon;
grant execute on function public.my_class_parent_ids() to authenticated;
grant execute on function public.parent_in_my_class(uuid, uuid) to authenticated;

drop policy if exists "messages_insert" on public.messages;
create policy "messages_insert" on public.messages for insert to authenticated
  with check (
    -- Elternteil schreibt ins eigene Heft (unverändert)
    (
      parent_id = auth.uid()
      and sender_id = auth.uid()
      and class_id in (select public.my_class_ids())
    )
    or
    -- Lehrperson schreibt einer Familie mit Kind in dieser Klasse
    (
      sender_id = auth.uid()
      and public.parent_in_my_class(parent_id, class_id)
    )
  );

-- Zusätzliche Leseregel, die bestehenden bleiben unberührt.
drop policy if exists "profiles_read_class_parents" on public.profiles;
create policy "profiles_read_class_parents" on public.profiles for select to authenticated
  using (id in (select public.my_class_parent_ids()));

commit;

-- ---- Kontrolle ----
-- Erwartet: zwei Zeilen, beide mit neu_aktiv = true.
select tablename, policyname,
       coalesce(with_check, qual) ~ 'parent_in_my_class|my_class_parent_ids' as neu_aktiv
  from pg_policies
 where schemaname = 'public'
   and policyname in ('messages_insert', 'profiles_read_class_parents');
