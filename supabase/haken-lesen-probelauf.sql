-- PROBELAUF zu haken-lesen.sql. Speichert NICHTS: endet absichtlich mit einer
-- Fehlermeldung, die das Ergebnis enthält und alles zurückrollt.
-- Erwartet: „0 Fehler“.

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

do $probe$
declare
  kind uuid; anderes uuid; eltern uuid; lp uuid; fremdlp uuid; hue uuid; hue2 uuid; klasse uuid; n int;
  b text := ''; fehler int := 0; f record;
begin
  select id into klasse from public.classes where name = '1t';
  -- Ein Kind der 1t mit Elternkonto, dazu ein zweites Kind.
  select p.id, pc.parent_id into kind, eltern from public.profiles p join public.parent_children pc on pc.student_id = p.id
   where p.role = 'student' and p.class_id = klasse order by p.id limit 1;
  select p.id into anderes from public.profiles p
   where p.role = 'student' and p.class_id = klasse and p.id <> kind
     and not exists (select 1 from public.parent_children x where x.parent_id = eltern and x.student_id = p.id)
   order by p.id limit 1;
  select h.id into hue from public.homework h where h.class_id = klasse and h.status = 'published' order by h.id limit 1;
  select h.id into hue2 from public.homework h where h.class_id = klasse and h.status = 'published' and h.id <> hue order by h.id limit 1;
  -- Lehrperson ohne Admin-Recht, für die Probe der 1t zugeordnet, und eine ohne 1t.
  select id into lp from public.profiles where role = 'teacher' and not is_admin order by id limit 1;
  insert into public.teacher_classes (teacher_id, class_id, is_primary) values (lp, klasse, false) on conflict do nothing;
  select p.id into fremdlp from public.profiles p where p.role = 'teacher' and not p.is_admin
     and not exists (select 1 from public.teacher_classes t where t.teacher_id = p.id and t.class_id = klasse) order by p.id limit 1;
  -- Beide Kinder haben die erste HÜ abgehakt, die zweite niemand.
  insert into public.homework_completions (homework_id, student_id) values (hue, kind), (hue, anderes) on conflict do nothing;
  delete from public.homework_completions where homework_id = hue2 and student_id = kind;

  for f in select * from (values
    ('Kind: eigenen Haken lesen',         kind,    format('select 1 from public.homework_completions where student_id = %L', kind), true),
    ('Kind: fremden Haken lesen',         kind,    format('select 1 from public.homework_completions where student_id = %L', anderes), false),
    ('Kind: abhaken',                     kind,    format('insert into public.homework_completions (homework_id, student_id) values (%L, %L) on conflict do nothing', hue2, kind), true),
    ('Kind: Haken zurücknehmen',          kind,    format('delete from public.homework_completions where homework_id = %L and student_id = %L', hue2, kind), true),
    ('Eltern: Haken des Kindes lesen',    eltern,  format('select 1 from public.homework_completions where student_id = %L', kind), true),
    ('Eltern: Haken bestätigen',          eltern,  format('update public.homework_completions set confirmed_by_parent_at = now() where homework_id = %L and student_id = %L', hue, kind), true),
    ('Eltern: fremden Haken lesen',       eltern,  format('select 1 from public.homework_completions where student_id = %L', anderes), false),
    ('LP der Klasse: Haken lesen',        lp,      format('select 1 from public.homework_completions where student_id = %L', kind), true),
    ('LP anderer Klasse: Haken lesen',    fremdlp, format('select 1 from public.homework_completions where student_id = %L', kind), false)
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
