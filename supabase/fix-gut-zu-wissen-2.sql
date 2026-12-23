-- ============================================================
-- ClassHaven · Gut zu wissen, Korrektur vom 23.12.2026
-- ------------------------------------------------------------
-- 1) Zieht ein Elternteil die Einwilligung zurück, bleiben die Angaben des
--    anderen Elternteils stehen (z. B. eine Allergie).
-- 2) „Neue Angabe“ gilt erst als gesehen, wenn sie wirklich angezeigt wurde.
--
-- Ändert nur zwei Funktionen, keine Daten. Idempotent.
-- Bei einer Neueinrichtung nicht nötig: feature-gut-zu-wissen.sql enthält
-- beides schon. Im Supabase SQL-Editor ausführen.
-- ============================================================

begin;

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

revoke all on function public.gzw_gesehen(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.gzw_gesehen(uuid, timestamptz) to authenticated;

commit;

notify pgrst, 'reload schema';

-- ---- Kontrolle ----
-- Erwartet: true / true / 1
select (select prosrc like '%andere.antwort%' from pg_proc where proname = 'gzw_erlauben') as einwilligung_neu,
       (select has_function_privilege('authenticated', 'public.gzw_gesehen(uuid, timestamptz)', 'execute')) as gesehen_neu,
       (select count(*) from pg_proc where proname = 'gzw_gesehen') as fassungen;
