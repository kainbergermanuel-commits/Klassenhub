'use server'

import { createClient } from '@/lib/supabase/server'
import { getEffectiveAuth } from '@/lib/previewAuth'
import { EINWILLIGUNG, findeFrage, wortlaut, type Art } from '@/lib/gutZuWissen'

type Ergebnis = { error?: string }
const ALLGEMEIN = 'Nicht gespeichert. Bitte nochmal versuchen.'

/** Alle Schreibwege laufen über Datenbankfunktionen, die selbst prüfen, wer
 *  fragt. In der Rollen-Vorschau wird nie geschrieben. */
async function rufe(rolle: 'parent' | 'teacher', fn: string, args: Record<string, unknown>): Promise<Ergebnis> {
  const { user, profile, isPreview } = await getEffectiveAuth()
  if (!user?.id || !profile) return { error: 'Bitte neu anmelden.' }
  if (isPreview) return { error: 'In der Vorschau wird nichts gespeichert.' }
  if (profile.role !== rolle) return { error: 'Keine Berechtigung.' }
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc(fn, args)
  if (!error) return {}
  // P0001: Meldung aus der Datenbankfunktion, für Menschen geschrieben.
  return { error: error.code === 'P0001' ? error.message : ALLGEMEIN }
}

export type AngabeEingabe = { studentId: string; art: Art; body: string; zusatz: string | null; notfall: boolean; bis: string }

export async function speichereAngabe(id: string | null, e: AngabeEingabe, einwilligung: boolean): Promise<Ergebnis> {
  if (einwilligung) {
    const r = await beantworteFrage(e.studentId, EINWILLIGUNG.key, true)
    if (r.error) return r
  }
  return rufe('parent', 'gzw_angabe_speichern', {
    p_id: id, p_student: e.studentId, p_art: e.art, p_body: e.body, p_zusatz: e.zusatz, p_notfall: e.notfall, p_bis: e.bis,
  })
}

/** Fassung und Wortlaut kommen vom Server: der Nachweis zeigt, was dort stand. */
export async function beantworteFrage(studentId: string, frageKey: string, antwort: boolean): Promise<Ergebnis> {
  const f = findeFrage(frageKey)
  if (!f) return { error: ALLGEMEIN }
  return rufe('parent', 'gzw_erlauben', {
    p_student: studentId, p_frage: f.key, p_fassung: f.fassung, p_wortlaut: wortlaut(f), p_antwort: antwort,
  })
}

export async function loescheAngabe(id: string): Promise<Ergebnis> {
  return rufe('parent', 'gzw_angabe_loeschen', { p_id: id })
}

export async function schlageAngabeVor(e: AngabeEingabe, messageId: string | null): Promise<Ergebnis> {
  return rufe('teacher', 'gzw_vorschlagen', {
    p_student: e.studentId, p_art: e.art, p_body: e.body, p_zusatz: e.zusatz, p_bis: e.bis, p_message: messageId,
  })
}

export async function zieheVorschlagZurueck(id: string): Promise<Ergebnis> {
  return rufe('teacher', 'gzw_angabe_loeschen', { p_id: id })
}

export async function widerrufErledigt(id: string): Promise<Ergebnis> {
  return rufe('teacher', 'gzw_widerruf_erledigt', { p_id: id })
}

/** `bis`: Zeitpunkt der neuesten Angabe, die wirklich angezeigt wurde. */
export async function merkeGesehen(classId: string, bis: string): Promise<Ergebnis> {
  return rufe('teacher', 'gzw_gesehen', { p_class: classId, p_bis: bis })
}
