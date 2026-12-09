'use client'

import DesignNeuPopup from '@/components/home/DesignNeuPopup'
import { useState } from 'react'
import Link from 'next/link'
import HeuteAgenda, { type AgendaData } from './HeuteAgenda'
import { AbschnittsBadge, ABSCHNITT_FARBE } from '@/components/ui/Abschnitt'
import AgendaPanel from './AgendaPanel'
import TeacherStatsPanel, { type TeacherStats } from './TeacherStatsPanel'
import AddHomeworkModal from '@/components/homework/AddHomeworkModal'
import HomeworkStudentsPopup from '@/components/homework/HomeworkStudentsPopup'
import AttendanceTeacherCard, { type PendingAttendanceReport, type AbsentTodayEntry } from './AttendanceTeacherCard'
import { todayISO, addDaysISO, greeting } from '@/lib/date'
import type { Class, HomeworkWithStatus, Reminder, AgendaEvent } from '@/lib/types'
import type { SubjectOption } from '@/lib/subjectsCatalog'
import AnimateIn from '@/components/ui/AnimateIn'
import AnnouncementCard from '@/components/home/AnnouncementCard'

interface Person {
  id?: string
  full_name: string
  avatar_color?: string | null
  avatar_seed?: string | null
  avatar_hair_color?: string | null
  avatar_skin_color?: string | null
}

interface TeacherHomeProps {
  fullName: string
  userId: string
  classId: string
  klass: Class | null
  homeworkList: HomeworkWithStatus[]
  reminders: Reminder[]
  upcomingEvents: AgendaEvent[]
  /** Gesamtzahl bevorstehender Termine (upcomingEvents ist auf sechs begrenzt). */
  upcomingEventCount: number
  recentHomework: { id: string; title: string; subject: string; subject_short: string; subject_color: string; due_date: string; completion_count: number; group_batch_id?: string | null; excluded_student_ids: string[] | null }[]
  attendancePendingReports: PendingAttendanceReport[]
  absentToday: AbsentTodayEntry[]
  /** Alle Schüler:innen der Klasse (für Avatare der Anwesenheits-Karte) */
  students: (Person & { id: string })[]
  /** Wer welche Erinnerung gesehen hat (für Zähler + Popup in der Karte). */
  reminderViews?: { reminder_id: string; student_id: string }[]
  /** Kennzahlen (inkl. Wochenrückblick) fürs Statistik-Panel der rechten Nav. */
  teacherStats: TeacherStats
  /** Stundenplan + Planungs-Notizen für die "Heutige Agenda"-Header-Card. */
  agenda: AgendaData
  /** Fächer-Katalog fürs "Neue Hausübung"-Modal (siehe lib/subjectsCatalog.ts). */
  subjects: SubjectOption[]
}

export default function TeacherHome({
  fullName, userId, classId, klass, homeworkList, reminders, upcomingEvents, upcomingEventCount, recentHomework,
  attendancePendingReports, absentToday, students, reminderViews = [], teacherStats, agenda, subjects,
}: TeacherHomeProps) {
  const [showModal, setShowModal] = useState(false)
  const firstName = fullName.split(' ')[0]
  const today = new Date().toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' })
  const todayStr = todayISO()
  /** Hausübungen einer Lerngruppe bleiben auf der Startseite aussen vor.
   *
   *  Sie stehen zwar in dieser Klasse, sind aber nicht der Unterricht DIESER
   *  Lehrperson — kontrolliert und gepflegt werden sie unter /gruppen, von
   *  der Lehrperson, die die Gruppe führt. Die Startseite ist der Blick auf
   *  den eigenen Tag; auf der Hausübungsseite bleiben sie mit ihrem
   *  Gruppen-Kennzeichen sichtbar, damit das vollständige Bild der Klasse
   *  weiterhin an einem Ort steht. */
  const ownClassHw = homeworkList.filter(h => !h.group_batch_id)
  const upcoming = [...ownClassHw]
    .filter(h => h.due_date >= todayStr)
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 5)
  const recentOwn = recentHomework.filter(h => !h.group_batch_id)

  const hasAttendanceContent = attendancePendingReports.length > 0 || absentToday.length > 0

  return (
    <>
      <header className="flex items-center gap-3 min-w-0 mb-6 max-md:pr-16">
        <div className="md:hidden w-10 h-10 rounded-2xl gradient-teal shadow-[0_6px_16px_rgba(20,40,45,.15)] flex items-center justify-center flex-shrink-0">
          <span className="msym text-[22px] text-white" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
        </div>
        <div className="min-w-0">
          <h1 className="text-[26px] max-md:text-[22px] font-extrabold text-kh-dark tracking-tight">{greeting()}, {firstName}!</h1>
          <p className="text-sm text-kh-muted font-medium mt-1">{today} · Klasse {klass?.name}</p>
        </div>
      </header>

      {/* Hinweis zur neuen Adresse — befristet, siehe AnnouncementCard. */}
      <AnnouncementCard />
      {/* Einmalige Ankündigung „An:“ im Mitteilungsheft, befristet bis 30.11. */}
      <DesignNeuPopup variante="lehrer" />

      {/* Schwebender „Neue HÜ"-Button unter dem Burger (nur Mobile, nur Startseite) */}
      <button
        onClick={() => setShowModal(true)}
        className="md:hidden fixed top-[80px] right-4 z-30 w-11 h-11 flex items-center justify-center rounded-2xl fab-glass-teal text-white active:scale-95 transition-transform"
        aria-label="Neue Hausübung"
      >
        <span className="msym text-[23px]">assignment_add</span>
      </button>


      {showModal && (
        <AddHomeworkModal classId={classId} userId={userId} subjects={subjects} onClose={() => setShowModal(false)} />
      )}

      <div className="grid lg:grid-cols-[1fr_340px] gap-6 lg:gap-0 items-start">
        <div className="flex flex-col gap-5 min-w-0 lg:pr-6">
          {/* Anwesenheit — nur Mobile hier oben; auf Desktop wandert die Karte
              in die rechte Spalte unter das Agenda-Panel */}
          {hasAttendanceContent && (
            <div className="lg:hidden">
              <AttendanceTeacherCard
                pendingReports={attendancePendingReports}
                absentToday={absentToday}
                students={students}
              />
            </div>
          )}

          {/* Heutige Agenda — Header-Card: eigener Unterricht + Planungs-Notizen,
              umschaltbar Tag/Woche (ersetzt die drei Feature-Minicards). */}
          <AnimateIn delay={0}>
            <HeuteAgenda data={agenda} />
          </AnimateIn>

          {/* Upcoming + Recent homework */}
          <AnimateIn delay={180} className="kh-card p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="flex items-center gap-2 font-extrabold text-base text-kh-dark whitespace-nowrap min-w-0">
                <span className="msym text-[20px] text-kh-teal flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>assignment</span>
                <span className="truncate">Demnächst fällig</span>
              </h2>
              <div className="flex items-center gap-3 flex-shrink-0">
                <button
                  onClick={() => setShowModal(true)}
                  className="flex items-center gap-1.5 gradient-teal text-white px-3.5 py-1.5 rounded-full font-bold text-[12.5px] hover:brightness-105 transition-[filter,opacity] duration-150 tap shadow-sm"
                >
                  <span className="msym text-[16px]">add</span>
                  Neue Hausübung
                </button>
                <Link href="/hausaufgaben" className="text-sm font-semibold text-kh-teal hover:underline active:opacity-60 flex-shrink-0">Alle</Link>
              </div>
            </div>
            {upcoming.length === 0 ? (
              <p className="text-sm text-kh-muted font-medium">Keine bevorstehenden Hausübungen.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {upcoming.map(hw => {
                  const isToday = hw.due_date === todayStr
                  const isTomorrow = hw.due_date === addDaysISO(1)
                  const dateLabel = isToday ? 'Heute' : isTomorrow ? 'Morgen' : new Date(hw.due_date).toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'short' })
                  const dateColor = isToday ? '#C95040' : isTomorrow ? '#C98A2B' : '#6E7E80'
                  return (
                    <div key={hw.id} className="flex items-center gap-3 rounded-xl bg-white/55 px-3 py-2.5 overflow-hidden">
                      <div
                        className="w-9 h-9 rounded-[10px] flex items-center justify-center font-extrabold text-[13px] text-white flex-shrink-0"
                        style={{ background: `linear-gradient(135deg, ${hw.subject_color}ee 0%, ${hw.subject_color}99 100%)` }}
                      >
                        {hw.subject_short}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-[14px] text-kh-dark truncate">{hw.title}</div>
                        <div className="flex items-center gap-1 text-xs font-semibold mt-0.5" style={{ color: dateColor }}>
                          <span className="msym text-[12px]" style={{ fontVariationSettings: "'FILL' 0" }}>event</span>
                          {dateLabel} · {hw.subject}
                        </div>
                      </div>
                      <HomeworkStudentsPopup hw={{ ...hw, class_id: classId }} />
                    </div>
                  )
                })}
              </div>
            )}

            {recentOwn.length > 0 && (
              <>
                <AbschnittsBadge titel="Kürzlich abgeschlossen" farbe={ABSCHNITT_FARBE.vergangen} icon="history" className="mt-4 mb-2.5" />
                <div className="flex flex-col gap-1.5">
                  {recentOwn.map(hw => (
                    <div key={hw.id} className="flex items-center gap-3 rounded-xl px-3 py-2">
                      <div
                        className="w-7 h-7 rounded-[8px] flex items-center justify-center font-extrabold text-[11px] text-white flex-shrink-0 opacity-50"
                        style={{ background: `linear-gradient(135deg, ${hw.subject_color}ee 0%, ${hw.subject_color}99 100%)` }}
                      >
                        {hw.subject_short}
                      </div>
                      <div className="flex-1 min-w-0 opacity-50">
                        <div className="font-semibold text-[13px] text-kh-dark truncate">{hw.title}</div>
                        <div className="text-[11px] text-kh-muted font-medium">
                          {new Date(hw.due_date).toLocaleDateString('de-AT', { day: 'numeric', month: 'short' })} · {hw.subject}
                        </div>
                      </div>
                      <HomeworkStudentsPopup hw={{ ...hw, class_id: classId }} />
                    </div>
                  ))}
                </div>
              </>
            )}
          </AnimateIn>

        </div>

        {/* min-w-0: ohne das setzt die Mindestbreite dieser Spalte im
            einspaltigen Grid (Mobile) den Boden fuer die ganze Spur —
            die linke Spalte wird mitgezogen und bricht aus dem Bild. */}
        <div className="relative min-w-0">
          <div className="home-glass-panel glass-spalte flex flex-col gap-5 lg:bg-[#EDE9DF] lg:rounded-2xl lg:p-5 lg:sticky lg:top-7">
            <AnimateIn delay={120}>
              <AgendaPanel nur="termine" reminders={reminders} events={upcomingEvents} eventCount={upcomingEventCount} subjects={subjects} role="teacher" classId={classId} userId={userId} />
            </AnimateIn>
            <AnimateIn delay={135}>
              <AgendaPanel nur="erinnerungen" gesehen={{ views: reminderViews, students }} reminders={reminders} events={upcomingEvents} eventCount={upcomingEventCount} subjects={subjects} role="teacher" classId={classId} userId={userId} />
            </AnimateIn>
            {/* Anwesenheit direkt unter Terminen/Erinnerungen — nur Desktop
                (auf Mobile sitzt die Karte oben in der Hauptspalte) */}
            {hasAttendanceContent && (
              <AnimateIn delay={150} className="max-lg:hidden">
                <AttendanceTeacherCard
                  pendingReports={attendancePendingReports}
                  absentToday={absentToday}
                  students={students}
                />
              </AnimateIn>
            )}
            <AnimateIn delay={180}>
              <TeacherStatsPanel stats={teacherStats} />
            </AnimateIn>
          </div>
        </div>
      </div>
    </>
  )
}
