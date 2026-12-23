import type { SupabaseClient } from '@supabase/supabase-js'
import { alleZeilen } from '@/lib/alleZeilen'
import type { Angabe, ErlaubnisZeile } from '@/lib/gutZuWissen'

const ANGABE = 'id,student_id,art,body,zusatz,notfall,valid_until,status,created_by,created_at,confirmed_by,confirmed_at,message_id'
const ERLAUBNIS = 'id,student_id,frage,fassung,antwort,answered_by,answered_at,valid_until,removed_at'

// Die Tabellen stehen nicht im Database-Typ (wie beim Klassenchat).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>

export type GzwDaten = { angaben: Angabe[]; erlaubnisse: ErlaubnisZeile[] }

/**
 * Angaben und Erlaubnisse dieser Kinder. Was davon sichtbar ist, entscheidet
 * die Datenbank (RLS). `null` heißt: konnte nicht geladen werden (Störung oder
 * Migration fehlt). Nie als leere Liste behandeln: „keine Allergie“ und
 * „nicht geladen“ dürfen nicht gleich aussehen.
 */
export async function ladeGutZuWissen(supabase: unknown, kinder: string[], mitErlaubnissen = true): Promise<GzwDaten | null> {
  if (kinder.length === 0) return { angaben: [], erlaubnisse: [] }
  const db = supabase as Db
  try {
    const [angaben, erlaubnisse] = await Promise.all([
      alleZeilen<Angabe>((von, bis) => db.from('child_infos').select(ANGABE).in('student_id', kinder).order('created_at').order('id').range(von, bis)),
      mitErlaubnissen
        ? alleZeilen<ErlaubnisZeile>((von, bis) => db.from('child_permissions').select(ERLAUBNIS).in('student_id', kinder).order('answered_at').order('id').range(von, bis))
        : Promise.resolve([]),
    ])
    return { angaben, erlaubnisse }
  } catch {
    return null
  }
}

/** Wann hat diese Lehrperson die neuen Angaben der Klasse zuletzt angesehen? */
export async function ladeZuletztGesehen(supabase: unknown, teacherId: string, classId: string): Promise<string | null> {
  const { data } = await (supabase as Db).from('child_info_reads').select('seen_at')
    .eq('teacher_id', teacherId).eq('class_id', classId).maybeSingle()
  return (data as { seen_at: string } | null)?.seen_at ?? null
}
