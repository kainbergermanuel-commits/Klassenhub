-- Rückweg zu haken-lesen.sql: wieder wie vorher (die ganze Klasse darf lesen).
begin;

drop policy if exists "completions_own_read" on public.homework_completions;
drop policy if exists "completions_parent_read" on public.homework_completions;
drop policy if exists "completions_teacher_read" on public.homework_completions;

drop policy if exists "completions_class_read" on public.homework_completions;
create policy "completions_class_read" on public.homework_completions for select to authenticated
  using (student_id in (select id from public.profiles where class_id in (select public.my_class_ids())));

commit;
