'use server'

import { abenteuerPruefen } from '@/lib/abenteuer'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveAuth } from '@/lib/previewAuth'
import { todayISO, schoolYearStartISO, localDateOf } from '@/lib/date'
import { computeStreak, findBreakingHomework, CRYSTAL_EXTENSION_DAYS } from '@/lib/streak'
import { hwForStudent } from '@/lib/homeworkScope'

/** Setzt den Zeitkristall ein (1× pro Season) — verlängert die Frist der HÜ,
 *  an der die Streak des eingeloggten Schülers gerade reißt, um
 *  EXTENSION_DAYS Tage, ohne dass die Streak bricht. Anders als der
 *  Schutzschild (der eine verpasste HÜ überbrückt) bleibt die HÜ hier real
 *  offen und für die Lehrkraft sichtbar verlängert (Prinzip 5) — ein aktives
 *  Werkzeug, kein stiller Puffer. */
export async function useTimeCrystal(): Promise<{ newStreak: number }> {
  abenteuerPruefen()
  const { user, profile } = await getEffectiveAuth()
  if (!user?.id || !profile || profile.role !== 'student') throw new Error('Unauthorized')
  if (!profile.class_id) throw new Error('Keine Klasse')

  const supabase = await createClient()
  const today = todayISO()
  // Season aus dem lokalen Datum; der Vergleich unten führt created_at
  // (UTC) über localDateOf in dieselbe Zeitzone. Sonst zählte am 1. eines
  // Monats zwischen 00:00 und 02:00 Wiener Zeit noch der Vormonat.
  const currentSeason = today.slice(0, 7)
  const schoolYearStart = schoolYearStartISO()

  const [{ data: allHw }, { data: completions }, { data: freezes }, { data: extensions }] = await Promise.all([
    supabase.from('homework').select('id,due_date,excluded_student_ids').eq('class_id', profile.class_id).eq('status', 'published').gte('due_date', schoolYearStart).order('due_date', { ascending: false }),
    supabase.from('homework_completions').select('homework_id').eq('student_id', profile.id).not('confirmed_by_parent_at', 'is', null),
    supabase.from('streak_freezes').select('homework_id').eq('student_id', profile.id),
    supabase.from('homework_extensions').select('homework_id,extra_days,created_at').eq('student_id', profile.id),
  ])

  // ⚠️ Diese Action ist über getEffectiveAuth() auch aus der Lehrer-VORSCHAU
  // erreichbar. Dort bleibt die Datenbank-Sitzung die der Lehrperson, die RLS
  // filtert also NICHT auf das vorgeschaute Kind. Ohne hwForStudent würde hier
  // gegen fremde Hausübungen gerechnet — und das entscheidet darüber, ob ein
  // Item verbraucht wird, das es nur einmal pro Season gibt.
  const hw = hwForStudent(allHw ?? [], user.id)
  const doneIds = new Set((completions ?? []).map(c => c.homework_id))
  const frozenIds = new Set((freezes ?? []).map(f => f.homework_id))
  const extensionMap = new Map((extensions ?? []).map(e => [e.homework_id, e.extra_days]))

  const usedThisSeason = (extensions ?? []).some(e => localDateOf(e.created_at).slice(0, 7) === currentSeason)
  if (usedThisSeason) throw new Error('Zeitkristall diese Season bereits verbraucht')

  const breakingHwId = findBreakingHomework(doneIds, hw, today, frozenIds, extensionMap)
  if (!breakingHwId) throw new Error('Keine reißende Streak zum Verlängern')

  // Wirkungs-Guard: nur einsetzen, wenn die Verlängerung die Streak tatsächlich
  // rettet. Sonst würde das 1×/Season-Item verpuffen (HÜ schon zu weit
  // überfällig, oder eine jüngere erledigte HÜ hat den Bruchpunkt fixiert).
  const currentStreak = computeStreak(doneIds, hw, today, frozenIds, extensionMap)
  const newExtensionMap = new Map(extensionMap)
  newExtensionMap.set(breakingHwId, CRYSTAL_EXTENSION_DAYS)
  const newStreak = computeStreak(doneIds, hw, today, frozenIds, newExtensionMap)
  if (newStreak <= currentStreak) {
    throw new Error('Der Zeitkristall reicht hier nicht — die Frist liegt schon zu weit zurück.')
  }

  const { error } = await supabase.from('homework_extensions').insert({
    student_id: profile.id,
    homework_id: breakingHwId,
    extra_days: CRYSTAL_EXTENSION_DAYS,
  } as never)
  if (error) throw new Error(error.message)

  revalidatePath('/streaks')
  revalidatePath('/')
  // Die HÜ-Seite zeigt die verlängerte Frist und entsperrt den Haken —
  // ohne diese Zeile bliebe sie nach dem Einsatz veraltet.
  revalidatePath('/hausaufgaben')
  return { newStreak }
}
