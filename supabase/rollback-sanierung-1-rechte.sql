-- Rückbau zu sanierung-1-rechte.sql (öffnet die Lücken wieder, nur im Notfall).
begin;
drop trigger if exists zz_spaltenschutz on public.profiles;
drop trigger if exists zz_spaltenschutz on public.teacher_classes;
drop trigger if exists zz_spaltenschutz on public.messages;
drop function if exists public.spaltenschutz();
drop policy if exists "profiles_teacher_manage" on public.profiles;
create policy "profiles_teacher_manage" on public.profiles for all to authenticated
  using ((class_id in (select public.my_class_ids())) and public.is_teacher())
  with check ((class_id in (select public.my_class_ids())) and public.is_teacher());
drop policy if exists "profiles_teacher_special_role" on public.profiles;
create policy "profiles_teacher_special_role" on public.profiles for update to authenticated
  using ((class_id in (select public.my_class_ids())) and public.is_teacher())
  with check ((class_id in (select public.my_class_ids())) and public.is_teacher());
commit;
