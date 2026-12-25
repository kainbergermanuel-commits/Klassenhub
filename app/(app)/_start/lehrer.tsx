import { gutZuWissenFrei } from '@/lib/vorschau'
import { ladeGutZuWissen } from '@/lib/gutZuWissenDaten'
import { istGueltig, istKlasse, istTurnfach } from '@/lib/gutZuWissen'
import { getRelevantMondayOfWeek, addDaysISO, todayLocal, getWeekNumber, isOver, isSchoolday, schooldayOnOrBefore, stepSchoolday } from '@/lib/date'
import { schulfrei } from '@/lib/ferien'
import { isAbsence } from '@/lib/attendance'
import { studentCountForHw } from '@/lib/homeworkScope'
import { buildDutyDone, pastSchoolWeekdays } from '@/lib/duty'
import { loadSubjectsCatalog } from '@/lib/subjectsCatalog'
import { zaehleErledigungen } from '@/lib/hwZaehler'
import TeacherHome from '@/components/home/TeacherHome'
import GutZuWissenPopup from '@/components/gutzuwissen/GutZuWissenPopup'
import { targetedStudentCount } from '@/lib/targeting'
import { nextEventLabel, pctOfNum, type Gemeinsam } from './gemeinsam'

/** Startseite der Lehrpersonen. */
export default async function startLehrer(g: Gemeinsam) {
  const { user, profile, activeClassId, isPreview, supabase, klass, today, dutyWeekStart, schoolYearStart, upcomingEventCount, homeworkAll, homework, upcomingReminders, duties, upcomingEvents } = g
  // ⚡ Kaltstart: alles, was nicht auf die erste Abfragerunde wartet, sofort
  // losschicken und erst dort abwarten, wo es gebraucht wird. Vorher liefen
  // hier sechs Runden nacheinander, bevor das erste Byte zum Handy ging.
  // Promise.resolve() startet die Supabase-Abfrage sofort (die Builder sind
  // träge und laufen erst beim ersten then()).
  const agendaWeekStart = getRelevantMondayOfWeek()
  const zahlenP = zaehleErledigungen(supabase, activeClassId, schoolYearStart)
  // Fehler erst dort melden, wo gewartet wird (sonst „unhandled rejection“).
  zahlenP.catch(() => {})
  // Anwesenheitsverlauf fürs Statistik-Panel: Fehltage der letzten zwei Wochen.
  const statsAttendanceP = Promise.resolve(supabase.from('attendance' as never)
    .select('student_id,date,status').eq('class_id', activeClassId)
    .gte('date', addDaysISO(-16)).lte('date', today)) as unknown as Promise<{ data: { student_id: string; date: string; status: string }[] | null }>
  const statsReminderIds = upcomingReminders.map(r => r.id)
  const statsDutyIds = duties.map(d => d.id)
  const statsReminderViewsP = statsReminderIds.length > 0
    ? Promise.resolve(supabase.from('reminder_views').select('reminder_id,student_id').in('reminder_id', statsReminderIds))
    : Promise.resolve({ data: [] })
  const statsDutyCompletionsP = statsDutyIds.length > 0
    ? Promise.resolve(supabase.from('duty_completions').select('duty_id,student_id,weekday').in('duty_id', statsDutyIds))
    : Promise.resolve({ data: [] })
  const agendaP = Promise.all([
    // Der EIGENE Plan der Lehrperson (quer über alle Klassen, mit Klassen-
    // Label), nicht der Klassenplan — die häufigste Frage im Alltag ist
    // "wann bin ich in welcher Klasse?". Siehe supabase/add-teacher-timetable.sql.
    supabase.from('teacher_timetable_entries' as never)
      .select('day,slot,subject,class_label').eq('teacher_id', user.id)
      .order('day').order('slot') as unknown as Promise<{ data: { day: number; slot: number; subject: string; class_label: string }[] | null }>,
    // Eigene Planung, klassenunabhängig (siehe
    // supabase/feature-planung-persoenlich.sql). Vorher hing sie an der
    // aktiven Klasse und stand damit neben einem Stundenplan, der über alle
    // Klassen geht — die eigene Planung war nur bei „richtiger" Klasse da.
    supabase.from('planning_notes' as never)
      .select('day,subject,content').eq('author_id', user.id)
      .eq('week_start', agendaWeekStart) as unknown as Promise<{ data: { day: number; subject: string; content: string }[] | null }>,
    // Gangaufsichten der Lehrperson (siehe supabase/add-teacher-supervisions.sql).
    // Fehlt die Tabelle noch, liefert Supabase data=null → keine Aufsichten.
    supabase.from('teacher_supervisions' as never)
      .select('day,break_slot,location').eq('teacher_id', user.id) as unknown as Promise<{ data: { day: number; break_slot: number; location: string }[] | null }>,
  ])
  const [
    { data: allStudents },
    { data: attendanceRaw },
    subjects,
  ] = await Promise.all([
    supabase.from('profiles').select('id,full_name,avatar_color,avatar_seed,avatar_hair_color,avatar_skin_color').eq('class_id', activeClassId).eq('role', 'student'),
    // Anwesenheit für die Startkarte: heutige Einträge + alle offenen
    // Elternmeldungen in einem Rutsch (statt zwei Abfragen).
    // neq 'anwesend': Teilabwesenheiten (zu spät / vorzeitig weg) sind
    // keine Fehltage und gehören nicht in die Abwesenheits-Startkarte.
    supabase.from('attendance' as never)
      .select('id,student_id,date,status,source,note,confirmed_at')
      .eq('class_id', activeClassId)
      .neq('status', 'anwesend')
      .or(`date.eq.${today},confirmed_at.is.null`)
      .order('date') as unknown as Promise<{ data: { id: string; student_id: string; date: string; status: 'entschuldigt' | 'unentschuldigt'; source: 'teacher' | 'parent'; note: string; confirmed_at: string | null }[] | null }>,
    // Fächer-Katalog fürs "Neue Hausübung"-Modal (siehe lib/subjectsCatalog.ts).
    loadSubjectsCatalog(supabase),
  ])

  const attendanceEntries = attendanceRaw ?? []
  const attendancePendingReports = attendanceEntries
    .filter(a => !a.confirmed_at)
    .map(a => ({ id: a.id, student_id: a.student_id, date: a.date, note: a.note }))
  const absentToday = attendanceEntries
    .filter(a => a.date === today)
    .map(a => ({ student_id: a.student_id, status: a.status, pending: !a.confirmed_at }))

  // allHwForStreaks/recentHw waren eigene Abfragen desselben Schuljahres-
  // Fensters, das oben (homeworkAll) schon geladen ist — hier nur noch
  // gefiltert/geschnitten statt neu abgefragt.
  // Gruppen-HÜ hier schon aussortieren, nicht erst in der Ansicht: sonst
  // verbrauchte eine Gruppen-Hausübung einen der drei Plätze und die Liste
  // bliebe leer, obwohl es eigene gäbe. (Sie gehören unter /gruppen, siehe
  // TeacherHome.)
  const recentHw = homeworkAll
    .filter(h => isOver(h.due_date, today) && !h.group_batch_id)
    .slice(0, 3)

  const zahlen = await zahlenP

  const students = allStudents ?? []

  const erledigt = (id: string) => zahlen.get(id)?.erledigt ?? 0
  const homeworkWithCounts = homework.map(h => ({ ...h, done: false, completion_count: erledigt(h.id) }))

  // ─── STATISTIK-PANEL (rechte Nav der Lehrer-Startseite) ─────────────────
  // Fünf Kennzahlen "auf einen Blick" — bewusst kollektive Anteile, kein
  // Ranking (Prinzip 1/5): Reise (aktive Streaks), HÜ-Abgabequote, gesehene
  // Erinnerungen, bevorstehende Termine, Dienst-Erfüllung dieser Woche.
  const studentIds = students.map(s => s.id)
  const [
    { data: statsAttendance },
    { data: statsReminderViews },
    { data: statsDutyCompletions },
  ] = await Promise.all([statsAttendanceP, statsReminderViewsP, statsDutyCompletionsP])

  // Anwesenheit: heute da + Quote der letzten zehn Schultage (ältest → neuest).
  // Nur echte Fehltage (isAbsence), Teilabwesenheiten zählen als da.
  const absentByDate = new Map<string, Set<string>>()
  for (const a of statsAttendance ?? []) {
    if (!isAbsence(a) || !studentIds.includes(a.student_id)) continue
    if (!absentByDate.has(a.date)) absentByDate.set(a.date, new Set())
    absentByDate.get(a.date)!.add(a.student_id)
  }
  const attDays: string[] = []
  for (let d = schooldayOnOrBefore(today); attDays.length < 10; d = stepSchoolday(d, -1)) attDays.unshift(d)
  const attHistory = attDays.map(d => pctOfNum(studentIds.length - (absentByDate.get(d)?.size ?? 0), studentIds.length))
  const attPresentToday = studentIds.length - (absentByDate.get(today)?.size ?? 0)

  // Erinnerungen: von allen möglichen (Kinder × bevorstehende Erinnerungen)
  // wie viele wurden gesehen. Views von Kindern zählen, die evtl. nicht mehr
  // in der Klasse sind, filtern wir gegen die aktuelle Schülerliste.
  const studentIdSet = new Set(studentIds)
  const reminderSeen = (statsReminderViews ?? []).filter(v => studentIdSet.has(v.student_id)).length
  // Je Erinnerung nur ihre Empfänger zählen, nicht pauschal die ganze
  // Klasse: Erinnerungen lassen sich gezielt an einzelne Kinder schicken
  // (target_student_ids). Eine gezielte Erinnerung, die alle ihre Empfänger
  // gesehen haben, kam sonst nie über einen Bruchteil hinaus und sah
  // dauerhaft nach einer Lücke aus.
  const reminderTotal = upcomingReminders.reduce((n, r) => n + targetedStudentCount(r, studentIds), 0)

  // Dienste: wer diese Woche seinen Dienst durchgehend erledigt hat
  const { keptUpStudents, assignedStudents } = buildDutyDone(duties, statsDutyCompletions ?? [], dutyWeekStart)

  // Verlauf: Abgabequote der letzten sechs bereits fälligen Hausübungen
  // (ältest → neuest). Beantwortet "wird es besser oder schlechter?", was
  // eine einzelne Momentaufnahme nicht kann. homeworkAll ist absteigend
  // sortiert, deshalb slice-dann-reverse.
  const pastHw = homeworkAll.filter(h => isOver(h.due_date, today))
  // Nenner je HÜ, nicht pauschal die Klassenstärke: sind zwei Kinder von
  // einer HÜ ausgenommen, wäre eine vollständig erledigte HÜ sonst dauerhaft
  // als 87 Prozent ausgewiesen und die Quote könnte nie 100 erreichen.
  const hwHistory = pastHw.slice(0, 6).reverse()
    .map(h => pctOfNum(erledigt(h.id), studentCountForHw(h, studentIds)))
  const hwTrend = hwHistory.length >= 2
    ? hwHistory[hwHistory.length - 1] - hwHistory[hwHistory.length - 2]
    : 0

  // Offene Eltern-Bestätigungen zu bereits fälligen HÜ: abgegeben, aber die
  // Reise wächst nicht weiter, bis ein Elternteil bestätigt.
  const statsUnconfirmed = pastHw.reduce((n, h) => n + erledigt(h.id) - (zahlen.get(h.id)?.bestaetigt ?? 0), 0)

  // Aus demselben Grund summiert statt multipliziert: jede aktive HÜ steuert
  // nur so viele Plätze bei, wie sie Kinder betrifft.
  const statsHwSlots = homework.reduce((n, h) => n + studentCountForHw(h, studentIds), 0)
  const teacherStats = {
    anwesenheit: {
      present: attPresentToday, total: studentIds.length, schoolday: isSchoolday(today),
      history: attHistory,
    },
    homework: {
      submitted: homework.reduce((n, h) => n + erledigt(h.id), 0), slots: statsHwSlots, active: homework.length,
      history: hwHistory, trend: hwTrend,
    },
    unconfirmed: statsUnconfirmed,
    reminders: statsReminderIds.length > 0 ? { seen: reminderSeen, total: reminderTotal } : null,
    termine: { count: upcomingEventCount ?? upcomingEvents.length, nextLabel: nextEventLabel(upcomingEvents, today) },
    dienste: statsDutyIds.length > 0 ? { done: keptUpStudents.size, assigned: assignedStudents.size, weekStarted: pastSchoolWeekdays(dutyWeekStart).length > 0 } : null,
  }

  // ─── HEUTIGE AGENDA (Header-Card über "Demnächst fällig") ────────────────
  // Eigener Unterricht + Planungs-Notizen der relevanten Woche, umschaltbar
  // Tag/Woche. Bewusst getrennt vom Statistik-Panel (keine Doppelung).
  const jsDay = new Date(`${today}T00:00:00`).getDay() // 0=So … 6=Sa
  const todayWeekday = jsDay === 0 ? 7 : jsDay // 1=Mo … 7=So
  const [{ data: timetableEntries }, { data: planningNotes }, { data: supervisionRows }] = await agendaP
  // Turnen heute in einer freigegebenen Klasse: wie viele sind befreit?
  // Nur die Anzahl, die Startseite steht oft am Beamer. Gilt für die gerade
  // aktive Klasse, weil der eigene Stundenplan die Klasse nur als Text kennt.
  let turnHinweis: string | null = null
  if (gutZuWissenFrei(activeClassId) && isSchoolday(today) && (timetableEntries ?? []).some(e => e.day === todayWeekday && istTurnfach(e.subject) && istKlasse(e.class_label ?? '', klass?.name ?? ''))) {
    const gzw = await ladeGutZuWissen(supabase, students.map(s => s.id), false)
    const befreit = new Set((gzw?.angaben ?? []).filter(a => a.art === 'turnen' && istGueltig(a, todayLocal())).map(a => a.student_id)).size
    if (befreit > 0) turnHinweis = `Turnen ${klass?.name}: ${befreit === 1 ? '1 Kind befreit' : `${befreit} Kinder befreit`}`
  }

  const agenda = {
    turnHinweis,
    title: 'Heutige Agenda',
    icon: 'today',
    entries: (timetableEntries ?? []).map(e => ({
      day: e.day, slot: e.slot, subject: e.subject, classLabel: e.class_label ?? '',
    })),
    notes: planningNotes ?? [],
    emptyMessage: 'Du hast noch keinen eigenen Stundenplan angelegt.',
    subjects,
    focusWeekday: todayWeekday,
    focusFrei: schulfrei(today),
    focusTabLabel: 'Heute',
    focusDateLabel: new Date(`${today}T00:00:00`).toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' }),
    weekStart: agendaWeekStart,
    weekLabel: `KW ${getWeekNumber(agendaWeekStart)}`,
    showPlanningLinks: true,
    authorId: user.id,
    supervisions: (supervisionRows ?? []).map(s => ({ day: s.day, breakSlot: s.break_slot, location: s.location ?? '' })),
  }

  return (
    <>
      {gutZuWissenFrei(activeClassId) && <GutZuWissenPopup rolle="lehrer" design="lehrer" mitPushTipp={!isPreview} />}
      <TeacherHome
        fullName={profile.full_name}
        userId={user.id}
        classId={activeClassId}
        klass={klass}
        homeworkList={homeworkWithCounts}
        reminders={upcomingReminders}
        reminderViews={(statsReminderViews ?? []) as { reminder_id: string; student_id: string }[]}
        upcomingEvents={upcomingEvents}
        upcomingEventCount={upcomingEventCount ?? upcomingEvents.length}
        recentHomework={recentHw.map(h => ({ ...h, completion_count: erledigt(h.id) }))}
        attendancePendingReports={attendancePendingReports}
        absentToday={absentToday}
        students={students}
        teacherStats={teacherStats}
        agenda={agenda}
        subjects={subjects}
      />
    </>
  )
}
