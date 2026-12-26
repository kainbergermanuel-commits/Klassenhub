-- ============================================================
-- ClassHaven · Haken nur für das Kind, seine Eltern und Lehrpersonen
-- ------------------------------------------------------------
-- Bisher durfte jedes Konto einer Klasse alle Hausübungs-Haken der Klasse
-- lesen. In der App war das nirgends zu sehen, technisch aber abrufbar. Die
-- Datenschutzseite sagt den Kindern etwas anderes zu.
--
-- REIHENFOLGE: erst haken-lesen-probelauf.sql (speichert nichts), bei
-- „0 Fehler“ diese Datei. Beliebig oft ausführbar.
-- Rückweg: rollback-haken-lesen.sql
-- ⚠️ Vor einem Wiedereinschalten des Abenteuers (lib/abenteuer.ts) bedenken:
-- Klassenziel und Gilden lasen Haken der Mitschüler:innen.
-- ============================================================

begin;

drop policy if exists "completions_class_read" on public.homework_completions;
drop policy if exists "completions_read" on public.homework_completions;

drop policy if exists "completions_own_read" on public.homework_completions;
create policy "completions_own_read" on public.homework_completions for select to authenticated
  using (student_id = (select auth.uid()));

drop policy if exists "completions_parent_read" on public.homework_completions;
create policy "completions_parent_read" on public.homework_completions for select to authenticated
  using (student_id in (select public.my_child_ids()));

drop policy if exists "completions_teacher_read" on public.homework_completions;
create policy "completions_teacher_read" on public.homework_completions for select to authenticated
  using (
    (select public.is_teacher())
    and student_id in (select id from public.profiles where class_id in (select public.my_class_ids()))
  );

commit;
