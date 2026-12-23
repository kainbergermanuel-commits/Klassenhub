-- Rückbau zu feature-gut-zu-wissen.sql.
-- ⚠️ Löscht alle Angaben und Erlaubnisse samt Nachweis.
-- Nur ausblenden statt löschen:
--   update public.gut_zu_wissen_klassen set enabled = false;
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'gut-zu-wissen-aufraeumen';
  end if;
end $do$;

drop table if exists public.child_info_reads, public.child_permissions, public.child_infos, public.gut_zu_wissen_klassen;
drop function if exists
  public.gzw_aufraeumen(), public.gzw_gesehen(uuid, timestamptz), public.gzw_widerruf_erledigt(uuid),
  public.gzw_vorschlagen(uuid, text, text, text, date, uuid),
  public.gzw_erlauben(uuid, text, integer, text, boolean),
  public.gzw_angabe_loeschen(uuid),
  public.gzw_angabe_speichern(uuid, uuid, text, text, text, boolean, date),
  public.gzw_klassenkinder(), public.gzw_frei(uuid), public.gzw_mein_kind(uuid),
  public.gzw_schuljahr_ende(), public.gzw_heute();
notify pgrst, 'reload schema';
