/**
 * Ladepfad für „Meine Woche“ (Testgelände, siehe lib/vorschau.ts).
 *
 * Eigener, schlanker Pfad statt des Kinder-Zweigs in app/(app)/page.tsx:
 * keine Abenteuer-, Gilden-, Quest- oder Streak-Abfragen mehr. Das Abenteuer
 * ist von der Kinder-Startseite bewusst entfernt (Manuels Entscheidung vom
 * 08.12.2026: wird de facto nicht genutzt, soll auch nicht locken).
 *
 * Erinnerungen und Termine werden hier großzügiger geladen als im
 * gemeinsamen Startseiten-Batch (8 bzw. 6), sonst fehlte in „Danach“ etwas.
 */
import type { createClient } from '@/lib/supabase/server'
import { hwForStudent } from '@/lib/homeworkScope'
import { effectiveDueDate } from '@/lib/streak'
import { buildDutyDone, dutyDoneWeekdays, freieDiensttage } from '@/lib/duty'
import { addDaysISO, schoolYearStartISO } from '@/lib/date'
import { berechneFlamme, type Flamme } from '@/lib/flamme'
import { berechneFeuer, type Feuer } from '@/lib/flammeNeu'
import { neueFlamme } from '@/lib/vorschau'
import type { Duty, Homework } from '@/lib/types'
import type { MyDuty } from '@/components/home/DutyModule'
import type { WocheEingabe, WocheHue } from '@/lib/woche'

type Supa = Awaited<ReturnType<typeof createClient>>

/** Wie weit zurück versäumte HÜ gesucht werden (Kalendertage). Die Regel in
 *  lib/woche.ts filtert danach auf die letzten Schultage; das hier ist nur
 *  die grobe Vorauswahl. */
const VERSAEUMT_SUCHE_TAGE = 10

export async function ladeMeineWoche(opts: {
  supabase: Supa
  userId: string
  classId: string
  heute: string
  /** Ganzes Schuljahr, aus dem gemeinsamen Batch der Startseite. */
  homeworkAll: Homework[]
  duties: Duty[]
  dutyWeekStart: string
}): Promise<{ eingabe: Omit<WocheEingabe, 'heute'>; myDuties: MyDuty[]; flamme: Flamme; feuer: Feuer | null }> {
  const { supabase, userId, classId, heute, homeworkAll, duties, dutyWeekStart } = opts
  const fuerMich = (ids: string[] | null) => !ids || ids.length === 0 || ids.includes(userId)

  // In der Lehrer-Vorschau filtert die RLS nicht (lib/previewAuth.ts), daher
  // explizit auf dieses Kind einschränken.
  const meineHue = hwForStudent(homeworkAll, userId)
  const ab = addDaysISO(-VERSAEUMT_SUCHE_TAGE, new Date(`${heute}T00:00:00`))
  const relevant = meineHue.filter(h => h.due_date >= ab)
  const myDutyRows = duties.filter(d => d.assignee_ids.includes(userId))
  const jahrStart = schoolYearStartISO(new Date(`${heute}T00:00:00`))

  const [
    { data: completions },
    { data: extensions },
    { data: reminders },
    { data: events },
    { data: dutyCompletions },
    { data: partnerProfiles },
    { data: eintritt },
    { data: fehlRows },
    { data: views },
  ] = await Promise.all([
    supabase.from('homework_completions').select('homework_id').eq('student_id', userId),
    supabase.from('homework_extensions').select('homework_id,extra_days').eq('student_id', userId),
    supabase.from('reminders').select('*').eq('class_id', classId).eq('status', 'published').gte('event_date', heute).order('event_date').limit(40),
    supabase.from('events')
      .select('id,title,start_date,end_date,all_day,start_time,category,target_student_ids')
      .eq('class_id', classId).gte('end_date', heute).order('start_date').limit(30),
    myDutyRows.length > 0
      ? supabase.from('duty_completions').select('duty_id,student_id,weekday').in('duty_id', myDutyRows.map(d => d.id))
      : Promise.resolve({ data: [] as { duty_id: string; student_id: string; weekday: number }[] }),
    myDutyRows.length > 0
      ? supabase.from('profiles').select('id,full_name,avatar_color,avatar_seed,avatar_hair_color,avatar_skin_color')
          .in('id', [...new Set(myDutyRows.flatMap(d => d.assignee_ids))].filter(id => id !== userId))
      : Promise.resolve({ data: [] as { id: string; full_name: string; avatar_color: string | null; avatar_seed: string | null; avatar_hair_color: string | null; avatar_skin_color: string | null }[] }),
    // Seit wann das Kind in der Klasse ist: davor Offenes zählt für die Flamme nicht.
    supabase.from('profiles').select('joined_class_at').eq('id', userId).maybeSingle(),
    // Entschuldigte Fehltage pausieren die Flamme (lib/flamme.ts).
    supabase.from('attendance' as never)
      .select('date').eq('student_id', userId).eq('status', 'entschuldigt')
      .gte('date', jahrStart) as unknown as Promise<{ data: { date: string }[] | null }>,
    // Nur zu kommenden Erinnerungen dieser Klasse, in einem Zug mit dem Rest.
    supabase.from('reminder_views').select('reminder_id,reminders!inner(event_date)')
      .eq('student_id', userId).gte('reminders.event_date', heute) as unknown as Promise<{ data: { reminder_id: string }[] | null }>,
  ])

  const doneIds = new Set((completions ?? []).map(c => c.homework_id))
  const extMap = new Map((extensions ?? []).map(e => [e.homework_id, e.extra_days] as [string, number]))

  const hue: WocheHue[] = relevant.map(h => ({
    id: h.id,
    title: h.title,
    subject: h.subject,
    subject_short: h.subject_short,
    subject_color: h.subject_color,
    // Zeitkristall-Verlängerung zählt (siehe lib/homework.ts dueDateFor).
    due: effectiveDueDate(h.due_date, h.id, extMap),
    done: doneIds.has(h.id),
    details: h.details ?? null,
  }))

  const fuerFlamme = {
    heute,
    start: jahrStart,
    hue: meineHue.filter(h => h.due_date >= jahrStart).map(h => ({
      id: h.id, kurz: h.subject_short ?? h.subject, titel: h.title,
      due: effectiveDueDate(h.due_date, h.id, extMap), done: doneIds.has(h.id),
    })),
    fehltage: (fehlRows ?? []).map(r => r.date),
    eintritt: eintritt?.joined_class_at?.slice(0, 10) ?? null,
  }
  const flamme = berechneFlamme(fuerFlamme)
  const feuer = neueFlamme(classId) ? berechneFeuer(fuerFlamme) : null

  const meineReminder = (reminders ?? []).filter(r => fuerMich(r.target_student_ids))
  const gesehen = new Set((views ?? []).map(v => v.reminder_id))

  const { doneByDutyStudent } = buildDutyDone(myDutyRows, dutyCompletions ?? [], dutyWeekStart)
  const profileById = new Map((partnerProfiles ?? []).map(p => [p.id, p]))
  const myDuties: MyDuty[] = myDutyRows.map(d => ({
    id: d.id,
    name: d.duty_name,
    doneWeekdays: dutyDoneWeekdays(doneByDutyStudent, d.id, userId),
    frei: freieDiensttage(dutyWeekStart),
    partners: d.assignee_ids
      .filter(id => id !== userId)
      .map(id => profileById.get(id))
      .filter((p): p is NonNullable<typeof p> => !!p)
      .map(p => ({
        full_name: p.full_name,
        avatar_color: p.avatar_color ?? '#0F8A82',
        avatar_seed: p.avatar_seed ?? null,
        avatar_hair_color: p.avatar_hair_color ?? null,
        avatar_skin_color: p.avatar_skin_color ?? null,
      })),
  }))

  return {
    eingabe: {
      hue,
      erinnerungen: meineReminder.map(r => ({
        id: r.id, title: r.title, description: r.description, date: r.event_date, time: r.event_time, seen: gesehen.has(r.id),
      })),
      termine: (events ?? []).filter(e => fuerMich(e.target_student_ids)).map(e => ({
        id: e.id, title: e.title, category: e.category, start_date: e.start_date, end_date: e.end_date,
        all_day: e.all_day, start_time: e.start_time,
      })),
    },
    myDuties,
    flamme,
    feuer,
  }
}
