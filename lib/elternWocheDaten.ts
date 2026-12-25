/**
 * Ladepfad der Eltern-Woche (Testgelände, siehe lib/vorschau.ts).
 *
 * Baut auf dem Ladepfad der Kinder-Woche auf (lib/meineWocheDaten.ts), nur
 * für das gewählte Kind. Dazu kommt, was Eltern selbst brauchen: offene
 * HÜ-Bestätigungen, gemeldete Abwesenheiten, der Stundenplan.
 *
 * Bewusst NICHT mehr geladen: Streak, Flammen, Etappen, Rätsel-Rückblick
 * (Trennung vom Abenteuer, Entscheidung 08.12.2026). Alle Abfragen hier
 * nutzt der bisherige Eltern-Zweig schon, die Leserechte sind also erprobt.
 */
import type { createClient } from '@/lib/supabase/server'
import { schulfrei } from '@/lib/ferien'
import { getMondayOfWeek, getWeekNumber, toISODateLocal } from '@/lib/date'
import { loadSubjectsCatalog } from '@/lib/subjectsCatalog'
import type { Duty, Homework } from '@/lib/types'
import type { AgendaData } from '@/components/home/HeuteAgenda'
import type { PendingConfirmation } from '@/components/home/ParentHwConfirmList'
import type { ChildAbsenceEntry } from '@/components/home/AttendanceParentCard'
import { ladeMeineWoche } from '@/lib/meineWocheDaten'

type Supa = Awaited<ReturnType<typeof createClient>>

export async function ladeElternWoche(opts: {
  supabase: Supa
  childId: string
  classId: string
  heute: string
  homeworkAll: Homework[]
  duties: Duty[]
  dutyWeekStart: string
}) {
  const { supabase, childId, heute } = opts

  const tomorrowDate = new Date(`${heute}T00:00:00`)
  tomorrowDate.setDate(tomorrowDate.getDate() + 1)
  const tomorrowJsDay = tomorrowDate.getDay()
  const parentWeekStart = getMondayOfWeek(tomorrowDate)

  const [
    woche,
    { data: pendingConfs },
    { data: nudges },
    { data: absences },
    subjects,
    { data: timetable },
  ] = await Promise.all([
    ladeMeineWoche({ ...opts, userId: childId }),
    supabase.from('homework_completions')
      .select('homework_id,homework:homework_id(title,subject,subject_short,subject_color,due_date)')
      .eq('student_id', childId)
      .is('confirmed_by_parent_at', null),
    supabase.from('parent_nudges').select('homework_id').eq('student_id', childId),
    supabase.from('attendance' as never)
      .select('id,date,status,source,confirmed_at')
      .eq('student_id', childId)
      .neq('status', 'anwesend')
      .gte('date', heute)
      .order('date')
      .limit(5) as unknown as Promise<{ data: ChildAbsenceEntry[] | null }>,
    loadSubjectsCatalog(supabase),
    supabase.from('timetable_entries' as never)
      .select('day,slot,subject').eq('student_id', childId)
      .order('day').order('slot') as unknown as Promise<{ data: { day: number; slot: number; subject: string }[] | null }>,
  ])

  const pendingConfirmations: PendingConfirmation[] = ((pendingConfs ?? []) as unknown as {
    homework_id: string
    homework: { title: string; subject: string; subject_short: string; subject_color: string; due_date: string } | null
  }[]).map(c => ({
    homework_id: c.homework_id,
    student_id: childId,
    title: c.homework?.title ?? '',
    subject: c.homework?.subject ?? '',
    subject_short: c.homework?.subject_short ?? '',
    subject_color: c.homework?.subject_color ?? '#0F8A82',
    due_date: c.homework?.due_date ?? '',
  }))

  const agenda: AgendaData = {
    title: 'Stundenplan',
    icon: 'calendar_view_week',
    entries: timetable ?? [],
    notes: [],
    subjects,
    focusWeekday: tomorrowJsDay === 0 ? 7 : tomorrowJsDay,
    focusFrei: schulfrei(toISODateLocal(tomorrowDate)),
    focusTabLabel: 'Morgen',
    focusDateLabel: tomorrowDate.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' }),
    weekStart: parentWeekStart,
    weekLabel: `KW ${getWeekNumber(parentWeekStart)}`,
    showPlanningLinks: false,
  }

  return {
    ...woche,
    pendingConfirmations,
    nudgedHomeworkIds: (nudges ?? []).map(n => n.homework_id),
    absences: absences ?? [],
    agenda,
  }
}
