-- Push für Kinder: neue Art „flamme“ (Donnerstag 17 Uhr, Meine-Woche-Klassen).
-- „Morgen fällig“ nutzt die schon erlaubte Art „homework“.
alter table public.notification_prefs drop constraint if exists notification_prefs_kind_check;
alter table public.notification_prefs add constraint notification_prefs_kind_check
  check (kind in ('messages', 'events', 'reminders', 'homework', 'vorabend', 'briefing', 'flamme'));

-- Rollback:
-- delete from public.notification_prefs where kind = 'flamme';
-- alter table public.notification_prefs drop constraint notification_prefs_kind_check;
-- alter table public.notification_prefs add constraint notification_prefs_kind_check
--   check (kind in ('messages', 'events', 'reminders', 'homework', 'vorabend', 'briefing'));
