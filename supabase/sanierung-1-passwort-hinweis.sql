-- ClassHaven · Sanierung, Etappe 1: erratbare Startpasswörter ablösen.
-- Eltern und Lehrpersonen, die noch das Startpasswort haben, sehen beim
-- nächsten Öffnen den Willkommens-Schritt und vergeben dort ein eigenes.
-- Niemand wird abgemeldet, kein Passwort wird geändert. Kinder bleiben
-- bewusst außen vor, sie werden in der Schule begleitet umgestellt.
--
-- ERST NACH dem Veröffentlichen des Codes ausführen. Beliebig oft wiederholbar.
-- Rückweg: update public.profiles set onboarded_at = now() where onboarded_at is null and role <> 'student';
with betroffen as (
  update public.profiles p set onboarded_at = null
    from auth.users u
   where u.id = p.id
     and p.role in ('parent', 'teacher')
     and p.onboarded_at is not null
     and u.encrypted_password in (
       extensions.crypt(split_part(split_part(u.email, '@', 1), '.', 1) || '123', u.encrypted_password),
       extensions.crypt(lower(split_part(p.full_name, ' ', 1)) || '123', u.encrypted_password))
  returning p.role
)
select role, count(*) as betroffen from betroffen group by role;
