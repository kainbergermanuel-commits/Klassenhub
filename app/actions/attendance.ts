'use server'

import { alsErgebnis, Meldung, type Ergebnis } from '@/lib/meldung'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveAuth } from '@/lib/previewAuth'
import { getActiveChildId } from '@/lib/auth'
import { isSchoolday, todayISO } from '@/lib/date'
import type { AttendanceStatus } from '@/lib/types'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

async function getTeacherCtx(): Promise<{ userId: string; classId: string }> {
  const { user, profile, activeClassId } = await getEffectiveAuth()
  if (!user || !profile) throw new Meldung('Die Anmeldung ist abgelaufen. Bitte neu anmelden.')
  if (profile.role !== 'teacher') throw new Meldung('Keine Berechtigung')
  if (!activeClassId) throw new Meldung('Keine Klasse aktiv')
  return { userId: user.id, classId: activeClassId }
}

/** Lehrperson: Status für (Schüler:in, Tag) setzen. Bestehende Einträge
 *  (auch Elternmeldungen) werden aktualisiert und gelten damit als bestätigt —
 *  die Eltern-Notiz bleibt dabei erhalten. */
export async function setAttendanceStatus(studentId: string, date: string, status: AttendanceStatus) { return alsErgebnis(async () => {
  const { userId, classId } = await getTeacherCtx()
  if (!ISO_DATE.test(date)) throw new Meldung('Ungültiges Datum')
  // Samstag und Sonntag zählen nicht zur Anwesenheit. Die Sammel-Eintragungen
  // unten überspringen sie längst; hier fehlte die Regel, und über den
  // Tages-Abgleich ist am Wochenende tatsächlich schon ein Eintrag entstanden.
  if (!isSchoolday(date)) throw new Meldung('An diesem Tag ist keine Schule')
  if (status !== 'entschuldigt' && status !== 'unentschuldigt') throw new Meldung('Ungültiger Status')

  const supabase = await createClient()
  const { data: student } = await supabase
    .from('profiles').select('id,role,class_id').eq('id', studentId).maybeSingle()
  if (!student || student.role !== 'student' || student.class_id !== classId) {
    throw new Meldung('Schüler:in gehört nicht zur aktiven Klasse')
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any
  const { data: existing } = await sb
    .from('attendance').select('id').eq('student_id', studentId).eq('date', date).maybeSingle()

  const confirmed = { confirmed_by: userId, confirmed_at: new Date().toISOString() }
  // Ein ganzer Fehltag kennt weder Verspätung noch Gehzeit: war die Zeile
  // vorher eine Teilabwesenheit, müssen die beiden Felder mit zurückgesetzt
  // werden, sonst bleiben sie als stille Altlast an der Zeile hängen.
  const partialReset = { late: false, gone_from_slot: null }
  const { error } = existing
    ? await sb.from('attendance').update({ status, ...partialReset, ...confirmed }).eq('id', existing.id)
    : await sb.from('attendance').insert({
        class_id: classId, student_id: studentId, date, status,
        ...partialReset, source: 'teacher', reported_by: userId, ...confirmed,
      })
  if (error) throw new Error(error.message)
}) }

/** Lehrperson: Teilabwesenheit für (Schüler:in, Tag) setzen — zu spät
 *  gekommen und/oder vorzeitig gegangen. Das Kind war da, die Zeile ist
 *  deshalb KEIN Fehltag (status 'anwesend').
 *
 *  Sind beide Angaben leer, verschwindet die Zeile wieder. Eine bestehende
 *  ganztägige Abwesenheit wird dabei bewusst überschrieben: die Lehrperson
 *  hat im Tages-Abgleich zuletzt etwas anderes gesagt. */
export async function setAttendancePartial(
  studentId: string,
  date: string,
  late: boolean,
  goneFromSlot: number | null,
) { return alsErgebnis(async () => {
  const { userId, classId } = await getTeacherCtx()
  if (!ISO_DATE.test(date)) throw new Meldung('Ungültiges Datum')
  if (!isSchoolday(date)) throw new Meldung('An diesem Tag ist keine Schule')
  if (goneFromSlot !== null && (!Number.isInteger(goneFromSlot) || goneFromSlot < 1 || goneFromSlot > 10)) {
    throw new Meldung('Ungültige Stunde')
  }

  // Nichts angegeben = keine Abweichung, also auch keine Zeile.
  if (!late && goneFromSlot === null) return clearAttendance(studentId, date)

  const supabase = await createClient()
  const { data: student } = await supabase
    .from('profiles').select('id,role,class_id').eq('id', studentId).maybeSingle()
  if (!student || student.role !== 'student' || student.class_id !== classId) {
    throw new Meldung('Schüler:in gehört nicht zur aktiven Klasse')
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any
  const { data: existing } = await sb
    .from('attendance').select('id').eq('student_id', studentId).eq('date', date).maybeSingle()

  const fields = { status: 'anwesend', late, gone_from_slot: goneFromSlot }
  const confirmed = { confirmed_by: userId, confirmed_at: new Date().toISOString() }
  const { error } = existing
    ? await sb.from('attendance').update({ ...fields, ...confirmed }).eq('id', existing.id)
    : await sb.from('attendance').insert({
        class_id: classId, student_id: studentId, date,
        ...fields, source: 'teacher', reported_by: userId, ...confirmed,
      })
  if (error) throw new Error(error.message)
}) }

/** Lehrperson: Eintrag entfernen (= wieder anwesend). */
export async function clearAttendance(studentId: string, date: string) { return alsErgebnis(async () => {
  const { classId } = await getTeacherCtx()
  if (!ISO_DATE.test(date)) throw new Meldung('Ungültiges Datum')
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('attendance').delete()
    .eq('student_id', studentId).eq('date', date).eq('class_id', classId)
  if (error) throw new Error(error.message)
}) }

/** Lehrperson: offene Elternmeldung mit einem Tap bestätigen. */
export async function confirmReport(id: string) { return alsErgebnis(async () => {
  const { userId, classId } = await getTeacherCtx()
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('attendance')
    .update({ confirmed_by: userId, confirmed_at: new Date().toISOString() })
    .eq('id', id).eq('class_id', classId).is('confirmed_at', null)
  if (error) throw new Error(error.message)
}) }

/** Lehrperson: offene Elternmeldung ablehnen (Eintrag entfernen = anwesend). */
export async function rejectReport(id: string) { return alsErgebnis(async () => {
  const { classId } = await getTeacherCtx()
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('attendance').delete()
    .eq('id', id).eq('class_id', classId).eq('source', 'parent').is('confirmed_at', null)
  if (error) throw new Error(error.message)
}) }

/** Lehrperson: mehrere Kinder für einen Zeitraum als entschuldigt eintragen
 *  (Skikurs, Wettbewerb, längere Krankheit).
 *
 *  Zwei Schritte statt eines Upserts mit Overwrite: Erst die fehlenden Tage
 *  einfügen, dann alle betroffenen Zeilen auf "entschuldigt + bestätigt"
 *  setzen. Ein überschreibender Upsert würde die Eltern-Notiz einer bereits
 *  vorhandenen Meldung mitlöschen — so bleibt sie erhalten, und offene
 *  Elternmeldungen im Zeitraum gelten nebenbei als bestätigt.
 *
 *  Wochenenden und Ferien werden übersprungen. Max. 30 Tage (großzügiger als bei Eltern,
 *  weil hier auch längere Kuraufenthalte eingetragen werden). */
export async function setBulkAbsence(
  studentIds: string[],
  startDate: string,
  endDate: string,
  note: string,
): Promise<Ergebnis<{ students: number; days: number }>> { return alsErgebnis(async () => {
  const { userId, classId } = await getTeacherCtx()
  if (studentIds.length === 0) throw new Meldung('Bitte mindestens ein Kind auswählen')
  if (!ISO_DATE.test(startDate) || !ISO_DATE.test(endDate)) throw new Meldung('Ungültiges Datum')
  if (endDate < startDate) throw new Meldung('Enddatum liegt vor dem Startdatum')

  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  const spanDays = Math.round((end.getTime() - start.getTime()) / 86400000) + 1
  if (spanDays > 30) throw new Meldung('Bitte maximal 30 Tage pro Eintrag')

  const supabase = await createClient()

  // Alle gewählten Kinder müssen zur aktiven Klasse gehören — sonst könnte über
  // manipulierte IDs in fremde Klassen geschrieben werden.
  const { data: valid } = await supabase
    .from('profiles').select('id').eq('class_id', classId).eq('role', 'student').in('id', studentIds)
  const validIds = (valid ?? []).map(s => s.id)
  if (validIds.length !== studentIds.length) {
    throw new Meldung('Mindestens ein Kind gehört nicht zur aktiven Klasse')
  }

  const dates: string[] = []
  for (let i = 0; i < spanDays; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (!isSchoolday(iso)) continue
    dates.push(iso)
  }
  if (dates.length === 0) throw new Meldung('In diesem Zeitraum ist keine Schule')

  const trimmedNote = note.trim().slice(0, 300)
  const rows = validIds.flatMap(studentId =>
    dates.map(date => ({
      class_id: classId,
      student_id: studentId,
      date,
      status: 'entschuldigt' as const,
      note: trimmedNote,
      source: 'teacher' as const,
      reported_by: userId,
      confirmed_by: userId,
      confirmed_at: new Date().toISOString(),
    }))
  )

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any
  const { error: insertError } = await sb
    .from('attendance').upsert(rows, { onConflict: 'student_id,date', ignoreDuplicates: true })
  if (insertError) throw new Error(insertError.message)

  const { error: updateError } = await sb
    .from('attendance')
    // late/gone_from_slot mit zurücksetzen: lag für einen Tag im Zeitraum
    // schon eine Teilabwesenheit vor, wird sie hier zum ganzen Fehltag —
    // ohne das Zurücksetzen kippt die DB-Prüfung (siehe Migration).
    .update({ status: 'entschuldigt', late: false, gone_from_slot: null, confirmed_by: userId, confirmed_at: new Date().toISOString() })
    .eq('class_id', classId).in('student_id', validIds).in('date', dates)
  if (updateError) throw new Error(updateError.message)

  return { students: validIds.length, days: dates.length }
}) }

/** Elternteil: eigenes Kind für einen Tag oder Zeitraum abmelden.
 *  Wochenenden und Ferien werden übersprungen; bereits vorhandene Einträge bleiben
 *  unangetastet (ON CONFLICT DO NOTHING). Max. 14 Tage pro Meldung. */
export async function reportAbsence(startDate: string, endDate: string, note: string) { return alsErgebnis(async () => {
  const { user, profile } = await getEffectiveAuth()
  if (!user || !profile) throw new Meldung('Die Anmeldung ist abgelaufen. Bitte neu anmelden.')
  if (profile.role !== 'parent') throw new Meldung('Keine Berechtigung')
  const kindId = await getActiveChildId(profile)
  if (!kindId) throw new Meldung('Kein Kind verknüpft')
  if (!ISO_DATE.test(startDate) || !ISO_DATE.test(endDate)) throw new Meldung('Ungültiges Datum')
  if (endDate < startDate) throw new Meldung('Enddatum liegt vor dem Startdatum')

  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  const spanDays = Math.round((end.getTime() - start.getTime()) / 86400000) + 1
  if (spanDays > 14) throw new Meldung('Bitte maximal 14 Tage pro Meldung')

  const supabase = await createClient()
  const { data: child } = await supabase
    .from('profiles').select('id,class_id').eq('id', kindId).maybeSingle()
  if (!child?.class_id) throw new Meldung('Kind ist keiner Klasse zugeordnet')

  const rows = []
  for (let i = 0; i < spanDays; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (!isSchoolday(iso)) continue // Wochenende überspringen
    rows.push({
      class_id: child.class_id,
      student_id: child.id,
      date: iso,
      status: 'entschuldigt',
      note: note.trim().slice(0, 300),
      source: 'parent',
      reported_by: user.id,
    })
  }
  if (rows.length === 0) throw new Meldung('In diesem Zeitraum ist keine Schule')

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('attendance')
    .upsert(rows, { onConflict: 'student_id,date', ignoreDuplicates: true })
  if (error) throw new Error(error.message)
}) }

/** Elternteil: eigene, noch unbestätigte Meldung zurückziehen. */
export async function withdrawReport(id: string) { return alsErgebnis(async () => {
  const { user, profile } = await getEffectiveAuth()
  if (!user || !profile) throw new Meldung('Die Anmeldung ist abgelaufen. Bitte neu anmelden.')
  if (profile.role !== 'parent') throw new Meldung('Keine Berechtigung')
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('attendance').delete()
    .eq('id', id).eq('reported_by', user.id).is('confirmed_at', null)
  if (error) throw new Error(error.message)
}) }

/** Elternteil: „kommt heute später" ankündigen.
 *
 *  Bewusst KEIN Anwesenheitseintrag: Die Meldung ist eine Nachricht im
 *  Mitteilungsheft (an alle Lehrpersonen der Klasse, mit Push über den
 *  bestehenden Webhook). Die Verspätung selbst trägt die Lehrperson ein,
 *  wenn das Kind da ist, dann stimmt auch die Stunde. */
export async function reportLateArrival(reason: string) { return alsErgebnis(async () => {
  const { user, profile } = await getEffectiveAuth()
  if (!user || !profile) throw new Meldung('Die Anmeldung ist abgelaufen. Bitte neu anmelden.')
  if (profile.role !== 'parent') throw new Meldung('Keine Berechtigung')
  const kindId = await getActiveChildId(profile)
  if (!kindId) throw new Meldung('Kein Kind verknüpft')

  if (!isSchoolday(todayISO())) throw new Meldung('Heute ist kein Schultag')

  const supabase = await createClient()
  const { data: child } = await supabase
    .from('profiles').select('full_name,class_id').eq('id', kindId).maybeSingle()
  if (!child?.class_id) throw new Meldung('Kind ist keiner Klasse zugeordnet')

  const vorname = child.full_name.split(' ')[0]
  const grund = reason.trim().slice(0, 200)
  const body = `⏰ ${vorname} kommt heute später.${grund ? ` Grund: ${grund}` : ''}`

  const { error } = await supabase.from('messages').insert({
    class_id: child.class_id,
    parent_id: user.id,
    sender_id: user.id,
    body,
  })
  if (error) throw new Meldung('Die Meldung konnte nicht gesendet werden')
}) }
