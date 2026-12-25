-- ClassHaven · Inventur vor der Sanierung. NUR LESEND, ändert nichts.
-- Im Supabase SQL-Editor ausführen und das eine Ergebnisfeld kopieren.
select jsonb_pretty(jsonb_build_object(
  'policies', (select jsonb_agg(jsonb_build_object('t', tablename, 'n', policyname, 'cmd', cmd, 'rollen', roles, 'using', qual, 'check', with_check) order by tablename, policyname)
                 from pg_policies where schemaname = 'public' and tablename in ('profiles', 'teacher_classes', 'messages', 'homework_completions')),
  'trigger', (select jsonb_agg(jsonb_build_object('t', event_object_table, 'n', trigger_name, 'bei', event_manipulation, 'tut', regexp_replace(action_statement, '(x-push-secret\\*":\\*")[^"\\]*', '\1***')) order by event_object_table, trigger_name)
                from information_schema.triggers where event_object_schema = 'public'),
  'ohne_rls', (select jsonb_agg(relname) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity),
  -- Nur Anzahlen je Rolle, keine Namen.
  'standardpasswoerter', (select jsonb_object_agg(role, n) from (
      select p.role::text as role,
             count(*) filter (where u.encrypted_password in (
               extensions.crypt(split_part(split_part(u.email, '@', 1), '.', 1) || '123', u.encrypted_password),
               extensions.crypt(lower(split_part(p.full_name, ' ', 1)) || '123', u.encrypted_password)))
               || ' von ' || count(*) as n
        from auth.users u join public.profiles p on p.id = u.id group by p.role) x)
)) as inventur;
