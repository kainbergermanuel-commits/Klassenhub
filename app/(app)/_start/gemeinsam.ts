import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveAuth } from '@/lib/previewAuth'
import { getClass, getParentChildren } from '@/lib/auth'
import { todayISO, getRelevantMondayOfWeek, schoolYearStartISO, isActionable } from '@/lib/date'
import { ABENTEUER_AN } from '@/lib/abenteuer'
import type { Reminder, Duty, AgendaEvent } from '@/lib/types'

/**
 * Label des nächsten Termins fürs Statistik-Panel ("Elternabend · morgen").
 * Eine bloße Anzahl beantwortet nicht die eigentliche Frage — nämlich wann.
 */
export function nextEventLabel(events: AgendaEvent[], today: string): string | null {
  const next = events[0]
  if (!next) return null
  const days = Math.round(
    (new Date(`${next.start_date}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86_400_000,
  )
  const when =
    days <= 0 ? 'heute'
    : days === 1 ? 'morgen'
    : days <= 13 ? `in ${days} Tagen`
    : new Date(`${next.start_date}T00:00:00`).toLocaleDateString('de-AT', { day: 'numeric', month: 'short' })
  // Zeit zuerst: in der schmalen Nav wird hinten gekürzt, und das "wann" ist
  // wichtiger als der vollständige Titel.
  return `${when} · ${next.title}`
}

/** Prozent-Anteil, gerundet, 0 bei Nenner 0 (Server-Pendant zu pctOf im Panel). */
export const pctOfNum = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)

/** Was alle drei Rollen brauchen. null = Profil unvollständig. */
export async function ladeGemeinsam() {
  const { user, profile, activeClassId, isPreview } = await getEffectiveAuth()

  if (!user?.id) redirect('/login')

  if (!profile || !activeClassId) return null

  const supabase = await createClient()
  const today = todayISO()
  const dutyWeekStart = getRelevantMondayOfWeek()
  const schoolYearStart = schoolYearStartISO()
  const currentSeason = today.slice(0, 7)

  // Eltern: hängt von nichts aus der ersten Runde ab, also gleich mitstarten.
  const elternP = profile.role === 'parent' ? Promise.all([
    supabase.from('profiles').select('id,full_name,avatar_color,avatar_seed,avatar_hair_color,avatar_skin_color').eq('class_id', activeClassId).eq('role', 'student'),
    // Offene Bestätigungen im Mitteilungsheft, über alle Kinder der Familie.
    supabase.from('messages').select('id,body,created_at,class_id')
      .eq('parent_id', user.id).eq('requires_ack', true)
      .is('acknowledged_at', null).is('deleted_at', null),
    getParentChildren(user.id),
  ]) : null
  elternP?.catch(() => {})

  const [
    { data: homeworkRaw },
    { data: remindersArr },
    { data: weekDuties },
    { data: eventsRaw },
    { count: upcomingEventCount },
    { data: classGoalRow },
    klass,
  ] = await Promise.all([
    // Ganzes Schuljahr statt nur "bevorstehend" — deckt alle drei Rollen-Zweige
    // ab, die sonst je eine eigene, überlappende Schuljahres-Abfrage gestellt
    // hätten (Streak-Berechnung, Klassenziel, Lehrer-"zuletzt erledigt").
    // Absteigend sortiert, weil computeStreak/findBreakingHomework das so
    // erwarten (Parametername `allHwDesc` in lib/streak.ts).
    // Zweites Sortierkriterium (id) macht die Reihenfolge bei gleichem
    // due_date deterministisch — sonst könnte die Ableitung von "bevorstehend"/
    // "zuletzt erledigt" (unten) bei einem Datums-Gleichstand anders sortiert
    // sein als die früheren separaten Abfragen (die selbst auch keinen
    // Tiebreaker hatten, also ohnehin nicht garantiert stabil waren).
      // Nur freigegebene HÜ: `pending`-Einreichungen (hw_admin) sind noch
      // keine echte Aufgabe und dürfen weder in Streaks noch in Zähler oder
      // Listen einfließen. Bis 2026-08 hat das allein die RLS erledigt; seit
      // fix-homework-read-own-pending.sql sehen Einreichende ihre eigene
      // pending-HÜ, also muss hier explizit gefiltert werden.
    supabase.from('homework').select('*').eq('class_id', activeClassId).eq('status', 'published').gte('due_date', schoolYearStart).order('due_date', { ascending: false }).order('id', { ascending: false }),
    supabase.from('reminders').select('*').eq('class_id', activeClassId).gte('event_date', today).order('event_date').limit(8),
    supabase.from('duties').select('*').eq('class_id', activeClassId).eq('week_start', dutyWeekStart).order('id'),
    supabase.from('events')
      .select('id,title,start_date,end_date,all_day,start_time,category,target_student_ids')
      .eq('class_id', activeClassId)
      .gte('end_date', today)
      .order('start_date', { ascending: true })
      .limit(6),
    // Die Liste oben bleibt bewusst auf sechs Eintraege begrenzt, die ANZAHL
    // darf das aber nicht sein: die Startseiten-Kacheln zeigten sonst ab dem
    // siebten Termin dauerhaft "6" und widersprachen der Termine-Seite.
    supabase.from('events')
      .select('id', { count: 'exact', head: true })
      .eq('class_id', activeClassId)
      .gte('end_date', today),
    ABENTEUER_AN
      ? supabase.from('class_goals').select('target,reward').eq('class_id', activeClassId).eq('season', currentSeason).maybeSingle()
      : Promise.resolve({ data: null }),
    getClass(activeClassId),
  ])

  const classGoal = classGoalRow ? { target: classGoalRow.target, reward: classGoalRow.reward } : null

  // Ganzes Schuljahr (rollenübergreifend wiederverwendet für Streak-Berechnung/
  // Klassenziel) + die "bevorstehende" Teilmenge daraus abgeleitet statt separat
  // abgefragt — Fenster 2 (Schuljahr) enthält Fenster 1 (bevorstehend) ohnehin
  // komplett, da der Schuljahresbeginn immer vor heute liegt.
  const homeworkAll = homeworkRaw ?? []
  const homework = homeworkAll.filter(h => isActionable(h.due_date, today)).reverse() // aufsteigend für die Anzeige-Liste
  const upcomingReminders: Reminder[] = remindersArr ?? []
  const duties: Duty[] = weekDuties ?? []

  // Terminliste für die Startseite (Minicard mit Datum-Pillen + kombiniertes
  // Agenda-Panel mit Umschalter Erinnerungen/Termine).
  const events = eventsRaw ?? []
  const upcomingEvents: AgendaEvent[] = events.map(e => ({
    id: e.id,
    title: e.title,
    category: e.category,
    start_date: e.start_date,
    end_date: e.end_date,
    all_day: e.all_day,
    start_time: e.start_time,
    target_student_ids: e.target_student_ids,
  }))

  return {
    user,
    profile,
    activeClassId,
    isPreview,
    supabase,
    klass,
    today,
    dutyWeekStart,
    schoolYearStart,
    currentSeason,
    elternP,
    upcomingEventCount,
    classGoal,
    homeworkAll,
    homework,
    upcomingReminders,
    duties,
    upcomingEvents,
  }
}

export type Gemeinsam = NonNullable<Awaited<ReturnType<typeof ladeGemeinsam>>>
