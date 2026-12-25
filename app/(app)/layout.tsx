import { Fragment } from 'react'
import Meldungen from '@/components/ui/Meldungen'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { hwForStudent } from '@/lib/homeworkScope'
import { getAuth, getClass, getTeacherClasses, getActiveChildId, getParentChildren, getParentsOfStudents } from '@/lib/auth'
import { getEffectiveAuth } from '@/lib/previewAuth'
import { todayISO, todayLocal } from '@/lib/date'
import { isUnreadForTeacher } from '@/lib/messages'
import { chatStatus, gutZuWissenFrei, neuesMenue, zeigtWortreise } from '@/lib/vorschau'
import { ladeGutZuWissen, ladeZuletztGesehen } from '@/lib/gutZuWissenDaten'
import { neueAngaben, offeneWiderrufe } from '@/lib/gutZuWissen'
import { ABENTEUER_AN } from '@/lib/abenteuer'
import BodyTheme from '@/components/layout/BodyTheme'
import Sidebar from '@/components/layout/Sidebar'
import MobileHeader from '@/components/layout/MobileHeader'
import RolePreviewBar from '@/components/layout/RolePreviewBar'
import ClassGoalWatermark from '@/components/home/ClassGoalWatermark'
import WinterTheme from '@/components/layout/WinterTheme'
import PullToRefresh from '@/components/layout/PullToRefresh'
import SeitenMenue from '@/components/layout/menue/SeitenMenue'
import HandyMenue from '@/components/layout/menue/HandyMenue'
import BereichReiter from '@/components/layout/menue/BereichReiter'
import { baueMenue } from '@/lib/menue'
import { gendered } from '@/lib/gender'
import type { Profile, Class } from '@/lib/types'

/** Rollen-Vorschau-Pille für Admins. Vorerst aus (06.11.2026, auf Wunsch:
 *  wird gerade nicht genutzt und stand ständig im Bild). Zum Wiedereinschalten
 *  auf true setzen. Der Code dahinter bleibt unverändert. */
const ROLE_PREVIEW_BAR_ENABLED = false

function buildNav(profile: Profile, hwOpen: number, reminderUnread: number, messageUnread: number, attendancePending: number, chatShown: boolean, chatUnread: number, gzwShown: boolean, gzwNeu: number) {
  const isTeacher = profile.role === 'teacher'
  // Klassenchat: nur Kinder und Lehrpersonen, nie Eltern (siehe lib/vorschau.ts).
  const chat = chatShown ? [{ href: '/chat', icon: 'forum', label: 'Klassenchat', badge: chatUnread || undefined, badgeKind: 'new' as const }] : []

  // Lehrer-Nav: gruppiert (die Liste wurde zu lang für eine flache Aufzählung).
  // `section` markiert den Beginn einer Gruppe — Sidebar/Drawer rendern davor
  // ein dezentes Label (bzw. eine Trennlinie, wenn eingeklappt).
  const all = isTeacher ? [
    { href: '/', icon: 'home', label: 'Start' },
    { href: '/streaks', icon: 'explore', label: 'Abenteuer' },
    { href: '/hausaufgaben', icon: 'assignment', label: 'Hausübungen', badge: hwOpen || undefined, section: 'Unterricht' },
    // Bewusst ohne Vorab-Prüfung, ob diese Lehrperson überhaupt eine Gruppe
    // führt: das wäre eine zusätzliche Abfrage in JEDEM Seitenaufbau, nur um
    // einen Menüeintrag auszublenden. Die Seite selbst erklärt den Leerfall.
    { href: '/gruppen', icon: 'diversity_3', label: 'Lerngruppen' },
    { href: '/anwesenheit', icon: 'fact_check', label: 'Anwesenheit', badge: attendancePending || undefined },
    { href: '/dienste', icon: 'cleaning_services', label: 'Dienste' },
    { href: '/stundenplan', icon: 'calendar_view_week', label: 'Stundenplan' },
    { href: '/planung', icon: 'edit_calendar', label: 'Planung' },
    { href: '/mitteilungsheft', icon: 'menu_book', label: 'Mitteilungsheft', badge: messageUnread || undefined, badgeKind: 'new' as const, section: 'Kommunikation' },
    ...chat,
    { href: '/erinnerungen', icon: 'push_pin', label: 'Erinnerungen', badge: reminderUnread || undefined, badgeKind: 'new' as const },
    { href: '/termine', icon: 'calendar_month', label: 'Termine' },
    { href: '/klasse', icon: 'groups', label: 'Klasse', badge: gzwNeu || undefined, badgeKind: 'new' as const, section: 'Verwaltung' },
    ...(profile.is_admin ? [
      { href: '/admin', icon: 'admin_panel_settings', label: 'Admin' },
    ] : []),
    { href: '/anleitung', icon: 'auto_stories', label: 'Erste Schritte', section: 'Hilfe' },
  ] : profile.role === 'student' ? [
    // Schüler-Nav: gleiche Gliederungs-Idee wie bei Lehrpersonen, aber aus
    // Kind-Sicht benannt. "Start" und "Abenteuer" bleiben wie dort ungruppiert
    // oben — das sind die beiden Einstiege, nicht Teil einer Kategorie.
    { href: '/', icon: 'home', label: 'Start' },
    { href: '/streaks', icon: 'explore', label: 'Abenteuer' },
    // Chat bei Kindern bewusst oben bei den Einstiegen: er ist ihr Wunsch.
    ...chat,
    { href: '/hausaufgaben', icon: 'assignment', label: 'Hausübungen', badge: hwOpen || undefined, section: 'Unterricht' },
    { href: '/stundenplan', icon: 'calendar_view_week', label: 'Stundenplan' },
    { href: '/dienste', icon: 'cleaning_services', label: 'Dienste' },
    // Anwesenheit bewusst NICHT in der Schüler-Nav: An-/Abwesenheit ist reine
    // Eltern-/Lehrer-Sache; für ein Grundschulkind gibt es hier nichts zu tun,
    // und eine eigene „Anwesenheitsquote" würde unverschuldete Krankheit zur
    // Leistungszahl machen. Route zusätzlich serverseitig gesperrt (page.tsx).
    { href: '/erinnerungen', icon: 'push_pin', label: 'Erinnerungen', badge: reminderUnread || undefined, badgeKind: 'new' as const, section: 'Aktuelles' },
    { href: '/termine', icon: 'calendar_month', label: 'Termine' },
    { href: '/meine-klasse', icon: 'groups', label: 'Meine Klasse', section: 'Klasse' },
    ...(profile.is_admin ? [
      { href: '/admin', icon: 'admin_panel_settings', label: 'Admin' },
    ] : []),
    { href: '/anleitung', icon: 'auto_stories', label: 'Erste Schritte', section: 'Hilfe' },
    // Einstellungen wird bewusst NICHT hier gelistet, sondern unten neben
    // "Abmelden" gerendert (Sidebar/MobileHeader).
  ] : [
    // Eltern-Nav: "Mein Kind" bündelt alles, was den Schulalltag des Kindes
    // betrifft; "Kommunikation" alles, was zwischen Schule und Eltern läuft.
    { href: '/', icon: 'home', label: 'Start' },
    { href: '/streaks', icon: 'explore', label: 'Abenteuer' },
    { href: '/hausaufgaben', icon: 'assignment', label: 'Hausübungen', badge: hwOpen || undefined, section: 'Mein Kind' },
    { href: '/stundenplan', icon: 'calendar_view_week', label: 'Stundenplan' },
    { href: '/anwesenheit', icon: 'fact_check', label: 'Anwesenheit' },
    { href: '/dienste', icon: 'cleaning_services', label: 'Dienste' },
    ...(gzwShown ? [{ href: '/gut-zu-wissen', icon: 'lightbulb', label: 'Gut zu wissen' }] : []),
    { href: '/mitteilungsheft', icon: 'menu_book', label: 'Mitteilungsheft', badge: messageUnread || undefined, badgeKind: 'new' as const, section: 'Kommunikation' },
    { href: '/erinnerungen', icon: 'push_pin', label: 'Erinnerungen', badge: reminderUnread || undefined, badgeKind: 'new' as const },
    { href: '/termine', icon: 'calendar_month', label: 'Termine' },
    ...(profile.is_admin ? [
      { href: '/admin', icon: 'admin_panel_settings', label: 'Admin', section: 'Verwaltung' },
    ] : []),
    { href: '/anleitung', icon: 'auto_stories', label: 'Erste Schritte', section: 'Hilfe' },
  ]

  return { all: all.filter(i => ABENTEUER_AN || i.href !== '/streaks') }
}

/** Lehrperson: Anzahl offener (unbestätigter) Abwesenheitsmeldungen der Eltern.
 *  Solange die Tabelle `attendance` noch nicht migriert ist, liefert die
 *  Abfrage einen Fehler → Badge bleibt still 0 (Feature schlicht unsichtbar). */
async function computeAttendanceBadge(profile: Profile, classId: string | null): Promise<number> {
  if (!classId || profile.role !== 'teacher') return 0
  const supabase = await createClient()
  const { count } = await supabase
    .from('attendance' as never)
    .select('id', { count: 'exact', head: true })
    .eq('class_id', classId)
    .is('confirmed_at', null)
  return count ?? 0
}

/** Ungelesene bevorstehende Erinnerungen je Rolle. */
async function computeReminderBadge(profile: Profile, userId: string, classId: string | null): Promise<number> {
  if (!classId) return 0
  if (profile.role === 'teacher') return 0
  const supabase = await createClient()
  const today = todayISO()

  const { data: upcoming } = await supabase
    .from('reminders').select('id').eq('class_id', classId).gte('event_date', today)
  const upcomingIds = (upcoming ?? []).map(r => r.id)
  if (upcomingIds.length === 0) return 0

  let studentId = userId
  if (profile.role === 'parent') {
    const kindId = await getActiveChildId(profile)
    if (!kindId) return upcomingIds.length
    studentId = kindId
  }

  const { count } = await supabase
    .from('reminder_views').select('reminder_id', { count: 'exact', head: true })
    .eq('student_id', studentId).in('reminder_id', upcomingIds)
  return upcomingIds.length - (count ?? 0)
}

/** Ungelesene Mitteilungsheft-Nachrichten je Rolle. Schüler haben kein Heft. */
async function computeMessageBadge(profile: Profile, userId: string, classId: string | null): Promise<number> {
  if (!classId || profile.role === 'student') return 0
  const supabase = await createClient()

  if (profile.role === 'parent') {
    // Eigenes Heft: ungesehene Nachrichten der Lehrkraft (sender ≠ ich).
    // Bewusst OHNE Klassenfilter: eine Nachricht ist an die Eltern gerichtet,
    // nicht an das gerade gewählte Kind. Bei Geschwistern in zwei Klassen
    // bliebe sie sonst unsichtbar, bis zufällig umgeschaltet wird. Das Heft
    // selbst zeigt dann, in welchem der Hefte sie liegt.
    const { data } = await supabase
      .from('messages').select('sender_id')
      .eq('parent_id', userId).is('seen_at', null)
    return (data ?? []).filter(m => m.sender_id !== userId).length
  }

  // Lehrkraft: ungesehene Eltern-Nachrichten der Klasse, die an alle oder
  // gezielt an mich gehen (lib/messages.ts).
  // broadcast_id IS NULL filtert in der Datenbank vor: Elternnachrichten
  // sind nie Sammelnachrichten, und ungelesene Sammelkopien (je Familie eine)
  // wären sonst bei jedem Seitenaufruf mitgeladen worden, mit der Zeit
  // immer mehr.
  //
  // Zweite Abfrage: gezielt an MICH gerichtete Nachrichten aus meinen ANDEREN
  // Klassen. Die meisten Lehrpersonen sind in mehreren Klassen; ohne sie bliebe
  // eine Nachricht an mich unsichtbar, solange zufällig eine andere Klasse
  // aktiv ist. Allgemeine Nachrichten anderer Klassen zählen weiterhin nicht
  // (sonst wäre das „neu“ in jeder Klasse gleichzeitig an).
  const [{ data }, { data: anMichAnderswo }] = await Promise.all([
    supabase
      .from('messages').select('parent_id,sender_id,seen_at,deleted_at,addressed_teacher_id')
      .eq('class_id', classId).is('seen_at', null).is('broadcast_id', null),
    supabase
      .from('messages').select('id')
      .eq('addressed_teacher_id', userId).neq('class_id', classId)
      .is('seen_at', null).is('deleted_at', null),
  ])
  return (data ?? []).filter(m => isUnreadForTeacher(m, userId)).length + (anMichAnderswo ?? []).length
}

/** Neues Menü, Lehrperson: In welchen meiner Klassen wartet eine Nachricht von
 *  Eltern an alle oder an mich? Eine Abfrage für alle Klassen zusammen. */
async function klassenMitNachricht(profile: Profile, classId: string | null): Promise<Set<string>> {
  if (profile.role !== 'teacher' || !neuesMenue(classId)) return new Set()
  const klassen = await getTeacherClasses(profile.id)
  if (klassen.length < 2) return new Set()
  const supabase = await createClient()
  const { data } = await supabase
    .from('messages').select('class_id,parent_id,sender_id,seen_at,deleted_at,addressed_teacher_id')
    .in('class_id', klassen.map(k => k.id).filter(id => id !== classId))
    .is('seen_at', null).is('deleted_at', null).is('broadcast_id', null)
    .order('created_at', { ascending: false })
  return new Set((data ?? []).filter(m => isUnreadForTeacher(m, profile.id)).map(m => m.class_id))
}

/** Ungelesene Chatnachrichten anderer seit dem letzten Öffnen. Fehlt die
 *  Tabelle noch (Migration nicht eingespielt), bleibt es still bei 0. */
async function computeChatBadge(profile: Profile, userId: string, classId: string | null): Promise<number> {
  if (!classId || profile.role === 'parent' || chatStatus(classId) !== 'offen') return 0
  const supabase = await createClient()
  const { data: read } = await supabase
    .from('class_chat_reads' as never).select('last_read_at')
    .eq('user_id', userId).eq('class_id', classId).maybeSingle() as unknown as { data: { last_read_at: string } | null }
  let q = supabase
    .from('class_chat_messages' as never).select('id', { count: 'exact', head: true })
    .eq('class_id', classId).neq('author_id', userId)
  if (read?.last_read_at) q = q.gt('created_at', read.last_read_at)
  const { count } = await q
  return count ?? 0
}

/** Lehrperson: neue Angaben der Eltern und offene Widerrufe. */
async function computeGzwBadge(profile: Profile, userId: string, classId: string | null): Promise<number> {
  if (!classId || profile.role !== 'teacher' || !gutZuWissenFrei(classId)) return 0
  const supabase = await createClient()
  const { data: kinder } = await supabase.from('profiles').select('id').eq('class_id', classId).eq('role', 'student')
  const [daten, zuletzt] = await Promise.all([
    ladeGutZuWissen(supabase, (kinder ?? []).map(k => k.id)),
    ladeZuletztGesehen(supabase, userId, classId),
  ])
  return daten ? neueAngaben(daten.angaben, zuletzt, todayLocal()).length + offeneWiderrufe(daten.erlaubnisse).length : 0
}

/** Anzahl für das HÜ-Badge je Rolle (offen bzw. aktiv). */
async function computeHwBadge(profile: Profile, classId: string | null): Promise<number> {
  if (!classId) return 0
  const supabase = await createClient()
  const today = todayISO()

  // Bevorstehende (aktive) HÜ der Klasse. `gt`, nicht `gte`: eine heute
  // fällige HÜ ist nach der Fälligkeitsregel bereits vorbei (siehe isOver in
  // lib/date.ts). Mit `gte` zählte das Badge sie als offen, während die Seite
  // darunter sie als versäumt führt.
  const { data: upcoming } = await supabase
    .from('homework').select('id,excluded_student_ids').eq('class_id', classId).eq('status', 'published').gt('due_date', today)

  // Lehrer: Anzahl aktiver HÜ der Klasse, Ausnahmen ändern daran nichts —
  // die HÜ existiert ja, nur nicht für jedes Kind.
  if (profile.role === 'teacher') return (upcoming ?? []).length

  // Schüler: eigene offene; Elternteil: offene des Kindes
  let studentId = profile.id
  if (profile.role === 'parent') {
    const kindId = await getActiveChildId(profile)
    if (!kindId) return 0
    studentId = kindId
  }

  // Auf die HÜ dieses Kindes eingrenzen. In der Lehrer-Vorschau filtert die
  // RLS nicht, sonst zählte das Badge hier eine HÜ mit, die es nicht gibt.
  const upcomingIds = hwForStudent(upcoming ?? [], studentId).map(h => h.id)
  if (upcomingIds.length === 0) return 0

  const { count } = await supabase
    .from('homework_completions')
    .select('homework_id', { count: 'exact', head: true })
    .eq('student_id', studentId)
    .in('homework_id', upcomingIds)
  return upcomingIds.length - (count ?? 0)
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // realProfile: echter Lehrer — nur für Preview-Bar-Sichtbarkeit
  const { user: realUser, profile: realProfile } = await getAuth()
  if (!realUser || !realProfile) redirect('/login')

  // Erster Login: Willkommens-Screen vorschalten. Bewusst gegen realProfile
  // geprüft, nicht gegen das Vorschauprofil — sonst risse die Rollenvorschau
  // einer Lehrkraft sie in das Onboarding eines Kindes. /willkommen liegt in
  // der (auth)-Gruppe und fällt daher nicht unter dieses Layout.
  //
  // Streng auf null geprüft, nicht auf falsy: fehlt die Spalte (Migration noch
  // nicht eingespielt), ist der Wert undefined — dann passiert nichts, statt
  // die ganze App in eine Weiterleitungsschleife zu schicken.
  if (realProfile.onboarded_at === null) redirect('/willkommen')

  // effectiveProfile: aktive Rolle (Schüler/Elternteil während Vorschau)
  const { user, profile, activeClassId } = await getEffectiveAuth()

  // Alles Folgende hängt nur noch an profile/activeClassId, nicht aneinander:
  // gleichzeitig laden statt nacheinander. Das spart beim Kaltstart mehrere
  // Datenbank-Rundreisen, bevor das erste Byte zum Handy geht.
  // Kinder-Umschalter: nur für echte Elternkonten, und nur wenn mehr als eines.
  const [klass, teacherClasses, parentChildren, activeChildId, hwOpen, reminderUnread, messageUnread, attendancePending, chatUnread, gzwNeu, nachrichtIn] = await Promise.all([
    getClass(activeClassId),
    realProfile.role === 'teacher' ? getTeacherClasses(realProfile.id) : Promise.resolve([]),
    profile.role === 'parent' ? getParentChildren(profile.id) : Promise.resolve([]),
    profile.role === 'parent' ? getActiveChildId(profile) : Promise.resolve(null),
    computeHwBadge(profile, activeClassId),
    computeReminderBadge(profile, user.id, activeClassId),
    computeMessageBadge(profile, user.id, activeClassId),
    computeAttendanceBadge(profile, activeClassId),
    computeChatBadge(profile, user.id, activeClassId),
    computeGzwBadge(profile, user.id, activeClassId),
    klassenMitNachricht(profile, activeClassId),
  ])
  const chatShown = profile.role !== 'parent' && chatStatus(activeClassId) !== null
  const { all } = buildNav(profile, hwOpen, reminderUnread, messageUnread, attendancePending, chatShown, chatUnread, gutZuWissenFrei(activeClassId), gzwNeu)

  // Neues Menü, zuerst nur für einzelne Klassen (lib/vorschau.ts). Die Zahlen
  // sind dieselben wie im bisherigen Menü.
  const neu = neuesMenue(activeClassId)
  const menue = neu ? baueMenue(profile.role, {
    hue: hwOpen, erinnerungen: reminderUnread, nachrichten: messageUnread, anwesenheit: attendancePending,
    chat: chatUnread, gutZuWissen: gzwNeu, chatSichtbar: chatShown, gutZuWissenSichtbar: gutZuWissenFrei(activeClassId),
    wortreiseSichtbar: zeigtWortreise(activeClassId),
  }) : null
  const rollenName = profile.role === 'teacher' ? 'Lehrperson' : profile.role === 'parent' ? 'Elternteil' : gendered('Schüler', profile.gender)
  const menueKopf = {
    profile,
    unterzeile: klass ? `${rollenName} · ${klass.name}` : rollenName,
    wahlArt: profile.role === 'parent' ? 'kind' as const : 'klasse' as const,
    wahl: profile.role === 'teacher' ? teacherClasses.map(c => ({ id: c.id, name: c.name, neu: nachrichtIn.has(c.id) }))
      : parentChildren.map(k => ({ id: k.id, name: k.full_name.split(' ')[0] })),
    aktiveWahl: profile.role === 'parent' ? activeChildId : activeClassId,
  }

  // Preview bar: nur für echten Lehrer
  let previewRole: string | null = null
  let previewName: string | null = null
  let previewStudentId: string | null = null
  let previewParentId: string | null = null
  let allStudents: { id: string; full_name: string }[] = []
  let allParents: { id: string; full_name: string }[] = []
  const jar = realProfile.is_admin ? await cookies() : null
  // Läuft gerade eine Vorschau, bleibt die Pille trotz Abschaltung sichtbar:
  // sonst säße man in der Rolle fest, ohne Knopf zum Zurückkehren.
  const showPreviewBar = !!realProfile.is_admin && (ROLE_PREVIEW_BAR_ENABLED || !!jar?.get('preview_role')?.value)
  if (showPreviewBar && jar && activeClassId) {
    const supabase = await createClient()
    previewRole = jar.get('preview_role')?.value ?? null
    previewStudentId = jar.get('preview_student_id')?.value ?? null
    previewParentId = jar.get('preview_parent_id')?.value ?? null
    const { data: students } = await supabase
      .from('profiles').select('id,full_name').eq('class_id', activeClassId).eq('role', 'student').order('full_name')
    allStudents = students ?? []
    // Eltern über ihre Kinder statt über profiles.class_id: die trägt nur EINE
    // Klasse, Familien mit Geschwistern in zwei Klassen fehlten sonst in der
    // Vorschau-Liste der zweiten Klasse.
    const { parents } = await getParentsOfStudents(allStudents.map(s => s.id))
    allParents = parents.map(p => ({ id: p.id, full_name: p.full_name }))
    if (previewRole === 'student') {
      const active = previewStudentId ? allStudents.find(s => s.id === previewStudentId) : allStudents[0]
      previewName = active?.full_name.split(' ')[0] ?? null
    } else if (previewRole === 'parent') {
      const active = previewParentId ? allParents.find(p => p.id === previewParentId) : allParents[0]
      previewName = active ? active.full_name.split(' ').slice(1).join(' ') || active.full_name : 'Elternteil'
    }
  }

  return (
    <div className={`min-h-[100dvh] bg-kh-page p-3 md:p-4 md:px-[26px] md:py-[21px] max-md:p-0 ${neu ? 'mit-leiste' : ''}`}>
      {/* iOS: Notch-/Statusbar-Zone auf Mobile weiß färben (Login bleibt beige) */}
      <BodyTheme color="#ffffff" />
      <div className={`relative flex min-h-[calc(100dvh-1.5rem)] md:min-h-[calc(100dvh-42px)] max-md:min-h-[100dvh] rounded-[28px] max-md:rounded-none bg-white app-surface shadow-[0_10px_40px_rgba(20,40,45,.08)] ${neu ? '[overflow:clip]' : 'overflow-hidden'}`}>
        <ClassGoalWatermark />
        <WinterTheme />
        <PullToRefresh />
        {menue ? <SeitenMenue {...menueKopf} punkte={menue.seite} isPreview={!!previewRole} /> :
        <Sidebar profile={profile} klass={klass as Class | null} navItems={all} teacherClasses={teacherClasses} activeClassId={activeClassId} isPreview={!!previewRole} parentChildren={parentChildren} activeChildId={activeChildId} />}
        {/* Kein eigener Scroll-Container: der äußere Wrapper hat nur
            min-height (kein Cap), wächst also mit dem Inhalt mit — die
            Seite scrollt nativ als Ganzes. overflow-y-auto hier erzeugte
            bei hohem Inhalt einen zweiten, redundanten Scrollbalken
            (Flexbox-Quirk: hypothetische vs. finale Höhe bei overflow:auto
            auf einem gestreckten Flex-Item), ohne dass die Sidebar dadurch
            fixiert blieb — sie wuchs ohnehin mit. */}
        <main className="relative z-10 flex-1 min-w-0">
          {menue ? <HandyMenue {...menueKopf} leiste={menue.leiste} mehr={menue.mehr} /> :
          <MobileHeader profile={profile} klass={klass as Class | null} navItems={all} teacherClasses={teacherClasses} activeClassId={activeClassId} parentChildren={parentChildren} activeChildId={activeChildId} />}
          <div className="max-w-[1180px] mx-auto px-7 py-7 pb-20 max-md:px-4 max-md:py-5 max-md:pb-[calc(1.5rem+var(--leiste,0px))] max-md:pt-[calc(env(safe-area-inset-top)+1.25rem)]">
            {menue && <BereichReiter rolle={profile.role} />}
            {/* Andere Klasse oder anderes Kind: Seite ganz neu aufbauen. Sonst
                behalten offene Ansichten ihren alten Stand, etwa der Chat die
                Nachrichten oder der Stundenplan-Editor den Plan der vorigen
                Klasse, während Eingaben schon in die neue gehen. */}
            <Fragment key={`${profile.id}:${activeClassId}:${activeChildId}`}>{children}</Fragment>
          </div>
        </main>
      </div>
      <Meldungen />
      {showPreviewBar && (
        <RolePreviewBar currentPreview={previewRole} previewName={previewName} previewStudentId={previewStudentId} previewParentId={previewParentId} students={allStudents} parents={allParents} />
      )}
    </div>
  )
}
