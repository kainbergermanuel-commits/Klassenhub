-- ============================================================
-- ClassHaven · Rollback zu fix-messages-geschwister.sql
-- Stellt den Live-Stand vom 23.12.2026 wieder her. Danach sind Familien mit
-- Kindern in zwei Klassen in der zweiten Klasse wieder nicht anschreibbar.
-- ============================================================
begin;
drop policy if exists "profiles_read_class_parents" on public.profiles;
drop policy if exists "messages_insert" on public.messages;
create policy "messages_insert" on public.messages for insert to authenticated
  with check (
    (
      parent_id = auth.uid()
      and sender_id = auth.uid()
      and class_id in (select public.my_class_ids())
    )
    or (
      sender_id = auth.uid()
      and class_id in (select public.my_class_ids())
      and exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher')
      and exists (
        select 1 from public.profiles p
         where p.id = messages.parent_id and p.role = 'parent' and p.class_id = messages.class_id
      )
    )
  );
drop function if exists public.parent_in_my_class(uuid, uuid);
drop function if exists public.my_class_parent_ids();
commit;
