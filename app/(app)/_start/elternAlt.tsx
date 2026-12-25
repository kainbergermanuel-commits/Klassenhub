import type { offeneBestaetigungen } from '@/lib/heftBestaetigungen'
import { gutZuWissenFrei } from '@/lib/vorschau'
import { getMondayOfWeek, addDaysISO, localDateOf, getWeekNumber } from '@/lib/date'
import { computeStreak, groupFrozenByStudent, MILESTONES } from '@/lib/streak'
import { hwForStudent } from '@/lib/homeworkScope'
import { buildDutyDone, confirmableWeekday } from '@/lib/duty'
import { loadSubjectsCatalog } from '@/lib/subjectsCatalog'
import GutZuWissenPopup from '@/components/gutzuwissen/GutZuWissenPopup'
import { ParentHomeAlt as ParentHome } from '@/components/home/AltStart'
import type { HomeworkWithStatus } from '@/lib/types'
import { pushClasses } from '@/lib/push/send'
import { nextEventLabel, type Gemeinsam } from './gemeinsam'

type Kinder = NonNullable<Awaited<NonNullable<Gemeinsam['elternP']>>[0]['data']>

/** Alte Eltern-Startseite mit Abenteuer. Ruht, solange ABENTEUER_AN aus ist (lib/abenteuer.ts). */
export default async function startElternAlt(g: Gemeinsam, allStudents: Kinder, child: Kinder[number] | undefined, heftOffen: ReturnType<typeof offeneBestaetigungen>) {
  const { profile, activeClassId, isPreview, supabase, klass, today, dutyWeekStart, upcomingEventCount, homeworkAll, homework, upcomingReminders, duties, upcomingEvents } = g
  // Ganzes Schuljahr kommt bereits aus dem rollenübergreifenden Batch oben
  // (homeworkAll) — keine eigene Abfrage nötig. Nur befüllt, wenn ein Kind
  // zugeordnet ist.
  //
  // Der unbestätigte Eigen-Streak des Kindes wurde hier früher zusätzlich
  // berechnet (samt eigener completions-Abfrage), nur um ihn im
  // Kind-Banner der Eltern-Startseite anzuzeigen. Mit dem Banner ist beides
  // entfallen: Eltern sehen den eltern-bestätigten Streak, und den liefert
  // childConfirmedStreak weiter unten aus ohnehin geladenen Daten.
  // Wie im Schüler-Zweig: gefiltert auf das Kind, wegen der Lehrer-Vorschau.
  const allHwForStreak = child ? hwForStudent(homeworkAll, child.id) : []

  const studentIdsP = (allStudents ?? []).map(s => s.id)
  const [{ data: freezesP }, { data: extensionsP }] = studentIdsP.length > 0
    ? await Promise.all([
        supabase.from('streak_freezes').select('student_id,homework_id').in('student_id', studentIdsP),
        supabase.from('homework_extensions').select('student_id,homework_id,extra_days').in('student_id', studentIdsP),
      ])
    : [{ data: [] }, { data: [] }]
  const frozenByStudentP = groupFrozenByStudent(freezesP ?? [])
  const extensionsByStudentP = new Map<string, Map<string, number>>()
  for (const e of extensionsP ?? []) {
    if (!extensionsByStudentP.has(e.student_id)) extensionsByStudentP.set(e.student_id, new Map())
    extensionsByStudentP.get(e.student_id)!.set(e.homework_id, e.extra_days)
  }

  // Streak leaderboard (nur eltern-bestätigte Streaks) + offene HÜ-Bestätigungen
  const allHwIdsP = allHwForStreak.map(h => h.id)
  const [{ data: allCompletionsParent }, { data: pendingConfs }] = await Promise.all([
    allHwIdsP.length > 0
      // completed_at kommt für die Pünktlichkeits-Kennzahl mit (gleiche Abfrage,
      // nur eine Spalte mehr).
      ? supabase.from('homework_completions').select('homework_id,student_id,confirmed_by_parent_at,completed_at').in('homework_id', allHwIdsP)
      : Promise.resolve({ data: [] }),
    child
      ? supabase.from('homework_completions')
          .select('homework_id,homework:homework_id(title,subject,subject_short,subject_color,due_date)')
          .eq('student_id', child.id)
          .is('confirmed_by_parent_at', null)
      : Promise.resolve({ data: [] }),
  ])
  const confirmedByStudentP = new Map<string, Set<string>>()
  // Erledigungen des eigenen Kindes (bestätigt ODER nicht) für die
  // Erledigt-Markierung der HÜ-Karte. Fällt hier mit ab, statt wie früher
  // über eine zweite Abfrage: allCompletionsParent enthält bereits alle
  // Erledigungen der Klasse zu allen HÜ des Schuljahres.
  const childDoneIds = new Set<string>()
  for (const c of allCompletionsParent ?? []) {
    if (child && c.student_id === child.id) childDoneIds.add(c.homework_id)
    if ((c as any).confirmed_by_parent_at) {
      if (!confirmedByStudentP.has(c.student_id)) confirmedByStudentP.set(c.student_id, new Set())
      confirmedByStudentP.get(c.student_id)!.add(c.homework_id)
    }
  }
  // Eltern-bestätigter Streak des Kindes → verdient die Flammen (Live-Spiegel)
  const childConfirmedStreak = child
    ? computeStreak(confirmedByStudentP.get(child.id) ?? new Set(), allHwForStreak, today, frozenByStudentP.get(child.id), extensionsByStudentP.get(child.id))
    : 0

  const pendingConfirmations = (pendingConfs ?? []).map((c: any) => ({
    homework_id: c.homework_id,
    student_id: child!.id,
    title: c.homework?.title ?? '',
    subject: c.homework?.subject ?? '',
    subject_short: c.homework?.subject_short ?? '',
    subject_color: c.homework?.subject_color ?? '#0F8A82',
    due_date: c.homework?.due_date ?? '',
  }))

  // Botenfeder (Balance-Fahrplan Phase 3): welche offenen Bestätigungen hat
  // das Kind aktiv angestupst? Bisher gab es nur die Sende-Seite — hier die
  // fehlende Konsumseite fürs Eltern-Dashboard. Parallel dazu: heutige +
  // kommende Abwesenheiten des Kindes für die Anwesenheits-Startkarte.
  const [{ data: childNudges }, { data: childAbsencesRaw }] = child
    ? await Promise.all([
        supabase.from('parent_nudges').select('homework_id').eq('student_id', child.id),
        supabase.from('attendance' as never)
          .select('id,date,status,source,confirmed_at')
          .eq('student_id', child.id)
          .neq('status', 'anwesend')
          .gte('date', today)
          .order('date')
          .limit(5) as unknown as Promise<{ data: { id: string; date: string; status: 'entschuldigt' | 'unentschuldigt'; source: 'teacher' | 'parent'; confirmed_at: string | null }[] | null }>,
      ])
    : [{ data: [] }, { data: [] }]
  const childUpcomingAbsences = childAbsencesRaw ?? []
  const nudgedHomeworkIds = new Set((childNudges ?? []).map(n => n.homework_id))

  // Gleicher Grund wie im Schüler-Zweig: `homework` ist die Klassenliste,
  // die Eltern-Startseite zeigt aber die HÜ IHRES Kindes.
  const childHwWithStatus: HomeworkWithStatus[] = (child ? hwForStudent(homework, child.id) : homework)
    .map(h => ({ ...h, done: childDoneIds.has(h.id) }))

  // ─── AGENDA (Stundenplan des Kindes) + KIND-STATISTIK ─────────────────────
  // Eltern lesen den gepushten timetable_entries des Kindes (nicht die
  // Lehrer-Vorlage class_timetable_entries — RLS teacher-only). Fokus =
  // morgen. Zusätzlich fünf Kind-Kennzahlen + Wochenrückblick fürs Panel.
  const parentReminderIds = upcomingReminders.map(r => r.id)
  const parentDutyIds = duties.map(d => d.id)
  const [
    parentSubjects,
    { data: childTimetable },
    { data: childReminderViews },
    { data: parentDutyCompletions },
    { data: childRiddleSolves },
  ] = await Promise.all([
    loadSubjectsCatalog(supabase),
    child
      ? supabase.from('timetable_entries' as never)
          .select('day,slot,subject').eq('student_id', child.id)
          .order('day').order('slot') as unknown as Promise<{ data: { day: number; slot: number; subject: string }[] | null }>
      : Promise.resolve({ data: [] }),
    child && parentReminderIds.length > 0
      ? supabase.from('reminder_views').select('reminder_id').eq('student_id', child.id).in('reminder_id', parentReminderIds)
      : Promise.resolve({ data: [] }),
    child && parentDutyIds.length > 0
      ? supabase.from('duty_completions').select('duty_id,student_id,weekday').in('duty_id', parentDutyIds)
      : Promise.resolve({ data: [] }),
    child
      ? supabase.from('quest_riddle_solutions').select('solved_at').eq('student_id', child.id)
      : Promise.resolve({ data: [] }),
  ])

  const tomorrowDate = new Date(`${today}T00:00:00`)
  tomorrowDate.setDate(tomorrowDate.getDate() + 1)
  const tomorrowJsDay = tomorrowDate.getDay()
  const tomorrowWeekday = tomorrowJsDay === 0 ? 7 : tomorrowJsDay
  const parentWeekStart = getMondayOfWeek(tomorrowDate)
  const parentAgenda = {
    title: 'Stundenplan',
    icon: 'calendar_view_week',
    entries: childTimetable ?? [],
    notes: [] as { day: number; subject: string; content: string }[],
    subjects: parentSubjects,
    focusWeekday: tomorrowWeekday,
    focusTabLabel: 'Morgen',
    focusDateLabel: tomorrowDate.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' }),
    weekStart: parentWeekStart,
    weekLabel: `KW ${getWeekNumber(parentWeekStart)}`,
    showPlanningLinks: false,
  }

  const nextMilestone = MILESTONES.find(m => m > childConfirmedStreak) ?? MILESTONES[MILESTONES.length - 1]
  const { keptUpStudents: parentKeptUp, assignedStudents: parentAssigned } = buildDutyDone(duties, parentDutyCompletions ?? [], dutyWeekStart)
  const childHasDuty = child ? parentAssigned.has(child.id) : false

  const lastWeekStartP = addDaysISO(-7, new Date(`${dutyWeekStart}T00:00:00`))
  const lastWeekEndP = addDaysISO(-1, new Date(`${dutyWeekStart}T00:00:00`))
  const inLastWeekP = (iso: string) => { const d = localDateOf(iso); return d >= lastWeekStartP && d <= lastWeekEndP }
  const childLastWeekConfirmed = (allCompletionsParent ?? []).filter(c =>
    c.student_id === child?.id && (c as { confirmed_by_parent_at?: string | null }).confirmed_by_parent_at
    && inLastWeekP((c as { confirmed_by_parent_at: string }).confirmed_by_parent_at)
  ).length
  const childLastWeekRiddles = ((childRiddleSolves ?? []) as { solved_at: string }[]).filter(r => inLastWeekP(r.solved_at)).length
  const childRecap = (childLastWeekConfirmed > 0 || childLastWeekRiddles > 0)
    ? { hwConfirmed: childLastWeekConfirmed, riddlesSolved: childLastWeekRiddles }
    : null

  // Pünktlichkeit: wie oft war die HÜ schon vor dem Abgabetag erledigt.
  // Bewusst ein Vergleich des Kindes mit sich selbst, nicht mit der Klasse.
  const dueDateByHw = new Map(allHwForStreak.map(h => [h.id, h.due_date]))
  const childCompletions = (allCompletionsParent ?? []).filter(c => c.student_id === child?.id)
  const childOnTime = childCompletions.filter(c => {
    const due = dueDateByHw.get(c.homework_id)
    const at = (c as { completed_at?: string | null }).completed_at
    return due && at ? localDateOf(at) <= due : false
  }).length

  const childStats = {
    reise: { streak: childConfirmedStreak, nextMilestone, milestones: [...MILESTONES] },
    homework: { done: childHwWithStatus.filter(h => h.done).length, total: childHwWithStatus.length },
    pending: pendingConfirmations.length,
    punctual: childCompletions.length > 0
      ? { onTime: childOnTime, total: childCompletions.length }
      : null,
    reminders: parentReminderIds.length > 0 ? { seen: (childReminderViews ?? []).length, total: parentReminderIds.length } : null,
    termine: { count: upcomingEventCount ?? upcomingEvents.length, nextLabel: nextEventLabel(upcomingEvents, today) },
    dienst: childHasDuty ? { keptUp: parentKeptUp.has(child!.id), weekStarted: confirmableWeekday(dutyWeekStart) > 0 } : null,
    recap: childRecap,
  }

  return (
    <>
      {gutZuWissenFrei(activeClassId) && <GutZuWissenPopup rolle="eltern" design="eltern" mitPushTipp={!isPreview && pushClasses().includes(klass?.name ?? '')} />}
      <ParentHome
        fullName={profile.full_name}
        childName={child?.full_name ?? 'Kind'}
        childColor={child?.avatar_color ?? '#0F8A82'}
        childSeed={child?.avatar_seed ?? null}
        childHairColor={child?.avatar_hair_color ?? null}
        childSkinColor={child?.avatar_skin_color ?? null}
        className={klass?.name ?? ''}
        childHomework={childHwWithStatus}
        reminders={upcomingReminders}
        upcomingEvents={upcomingEvents}
        upcomingEventCount={upcomingEventCount ?? upcomingEvents.length}
        childConfirmedStreak={childConfirmedStreak}
        pendingConfirmations={pendingConfirmations}
        heftOffen={heftOffen}
        nudgedHomeworkIds={nudgedHomeworkIds}
        childUpcomingAbsences={childUpcomingAbsences}
        today={today}
        agenda={parentAgenda}
        childStats={childStats}
        showPushPrompt={!isPreview && pushClasses().includes(klass?.name ?? '')}
      />
    </>
  )
}
