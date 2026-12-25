-- ClassHaven: Passwort-Hinweis NUR für Lehrpersonen mit Startpasswort.
-- Sie sehen beim nächsten Öffnen einmal die Anleitung und können ein eigenes
-- Passwort vergeben oder das bisherige behalten. Eltern und Kinder bleiben
-- unberührt, niemand wird abgemeldet, kein Passwort wird geändert.
--
-- ERST NACH dem Veröffentlichen des Codes ausführen. Nur EINMAL: Beim zweiten
-- Mal erscheint der Hinweis auch bei denen wieder, die bewusst behalten haben.
-- Rückweg: update public.profiles set onboarded_at = now() where onboarded_at is null and role = 'teacher';
with betroffen as (
  update public.profiles p set onboarded_at = null
    from auth.users u
   where u.id = p.id
     and p.role = 'teacher'
     and p.onboarded_at is not null
     and u.encrypted_password in (
       extensions.crypt(split_part(split_part(u.email, '@', 1), '.', 1) || '123', u.encrypted_password),
       extensions.crypt(lower(split_part(p.full_name, ' ', 1)) || '123', u.encrypted_password))
  returning p.full_name
)
select full_name as lehrperson_sieht_hinweis from betroffen order by 1;
