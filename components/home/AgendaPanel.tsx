'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { daysUntil, daysUntilLabel, todayISO } from '@/lib/date'
import { eventCategoryMeta } from '@/lib/eventCategories'
import type { Reminder, Role, AgendaEvent } from '@/lib/types'
import type { SubjectOption } from '@/lib/subjectsCatalog'
import AddReminderModal from '@/components/erinnerungen/AddReminderModal'
import AddEventModal from '@/app/(app)/termine/AddEventModal'

interface Props {
  reminders: Reminder[]
  events?: AgendaEvent[]
  /** Gesamtzahl bevorstehender Termine. `events` ist bewusst auf sechs
   *  begrenzt, das Zahlenabzeichen darf das nicht sein. */
  eventCount?: number
  /** Fächer-Katalog, damit sich von hier aus auch eine Schularbeit anlegen
   *  lässt. Fehlt er, blendet das Modal die Kategorie aus. */
  subjects?: SubjectOption[]
  role: Role
  userId?: string
  classId?: string
  myViewedIds?: string[]
  /** Nur eine Liste zeigen, ohne Umschalter (Lehrer-Start: zwei eigene Karten). */
  nur?: Tab
}

type Tab = 'erinnerungen' | 'termine'

const TICK_COLORS = ['#0F8A82', '#C98A2B', '#5965B8', '#E06B57']

function tickColor(label: string) {
  let h = 0
  for (let i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) >>> 0
  return TICK_COLORS[h % TICK_COLORS.length]
}

function badgeStyle(days: number) {
  if (days <= 1) return { color: '#C98A2B', bg: '#F8ECD6' }
  if (days <= 7) return { color: '#0F8A82', bg: '#E0F0EE' }
  return { color: '#6E7E80', bg: '#ECE6D9' }
}

/** Abstand kurz und menschlich: heute, morgen, in 5 Tagen, in 3 Wochen. */
function abstand(iso: string): string {
  const l = daysUntilLabel(iso)
  const m = /^in (\d+) Tagen$/.exec(l)
  if (!m) return l.toLowerCase()
  const n = Number(m[1])
  return n >= 14 ? `in ${Math.round(n / 7)} Wochen` : l
}

function addDaysISOFrom(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function AgendaPanel({ reminders, events = [], eventCount, subjects = [], role, userId, classId, myViewedIds = [], nur }: Props) {
  const [tabState, setTab] = useState<Tab>('erinnerungen')
  const tab = nur ?? tabState
  const [showAddReminder, setShowAddReminder] = useState(false)
  const [showAddEvent, setShowAddEvent] = useState(false)
  const router = useRouter()
  const [viewedSet, setViewedSet] = useState(new Set(myViewedIds))

  async function markSeen(reminderId: string) {
    if (!userId || viewedSet.has(reminderId)) return
    setViewedSet(prev => new Set([...prev, reminderId]))
    const supabase = createClient()
    await supabase.from('reminder_views').upsert({ reminder_id: reminderId, student_id: userId })
    router.refresh()
  }

  // Einzelkarten (nur): Erinnerungen auf die nächsten 3, Termine auf die
  // nächsten 12 Tage kürzen; der Rest lässt sich aufklappen.
  const [alle, setAlle] = useState(false)
  const bis12 = addDaysISOFrom(todayISO(), 12)
  const kurzR = nur ? reminders.slice(0, 3) : reminders
  const kurzE = nur ? events.filter(e => e.start_date <= bis12) : events
  const zeigR = alle ? reminders : kurzR
  const zeigE = alle ? events : kurzE
  const mehr = tab === 'erinnerungen' ? reminders.length - kurzR.length : events.length - kurzE.length

  // Erinnerungen nach Datum gruppieren
  const reminderGroups: { date: string; items: Reminder[] }[] = []
  for (const r of zeigR) {
    const last = reminderGroups[reminderGroups.length - 1]
    if (last && last.date === r.event_date) last.items.push(r)
    else reminderGroups.push({ date: r.event_date, items: [r] })
  }

  // Termine nach Startdatum gruppieren
  const eventGroups: { date: string; items: AgendaEvent[] }[] = []
  for (const e of zeigE) {
    const last = eventGroups[eventGroups.length - 1]
    if (last && last.date === e.start_date) last.items.push(e)
    else eventGroups.push({ date: e.start_date, items: [e] })
  }

  const canAdd = tab === 'erinnerungen'
    ? role === 'teacher'
    : role === 'teacher' || role === 'student'
  const addLink = tab === 'erinnerungen' ? '/erinnerungen' : '/termine'

  function TabButton({ value, label, count }: { value: Tab; label: string; count: number }) {
    const active = tab === value
    return (
      <button
        onClick={() => setTab(value)}
        className={`flex-1 py-1.5 text-[11.5px] font-bold transition-all flex items-center justify-center gap-1 tap-sm ${active ? 'seg-an' : ''}`}
      >
        {label}
        {count > 0 && (
          <span className={`text-[10px] font-bold px-1.5 rounded-full ${active ? 'bg-kh-dark/10 text-kh-dark' : 'bg-kh-muted/15 text-kh-muted'}`}>{count}</span>
        )}
      </button>
    )
  }

  return (
    <>
    <div className={`kh-card ${nur === 'erinnerungen' && reminders.length === 0 ? 'px-5 py-4' : 'p-5'}`}>
      <div className={`flex items-center gap-2 ${nur === 'erinnerungen' && reminders.length === 0 ? 'mb-2' : 'mb-4'}`}>
        {nur ? (
          <h2 className="flex-1 flex items-center gap-2 font-extrabold text-base text-kh-dark min-w-0">
            <span className="msym text-[20px] flex-shrink-0" style={{ color: nur === 'erinnerungen' ? '#C98A2B' : '#4A8FB0', fontVariationSettings: "'FILL' 1" }}>
              {nur === 'erinnerungen' ? 'push_pin' : 'calendar_month'}
            </span>
            <span className="truncate">{nur === 'erinnerungen' ? 'Erinnerungen' : 'Termine'}</span>
            {(nur === 'erinnerungen' ? reminders.length : (eventCount ?? events.length)) > 0 && (
              <span className="text-[11px] font-bold px-1.5 rounded-full bg-kh-dark/10 text-kh-dark">
                {nur === 'erinnerungen' ? reminders.length : (eventCount ?? events.length)}
              </span>
            )}
          </h2>
        ) : (
        <div className="seg flex flex-1">
          <TabButton value="erinnerungen" label="Erinnerungen" count={reminders.length} />
          <TabButton value="termine" label="Termine" count={eventCount ?? events.length} />
        </div>
        )}
        {canAdd ? (
          <button
            onClick={() => (tab === 'erinnerungen' ? setShowAddReminder(true) : setShowAddEvent(true))}
            className="w-8 h-8 rounded-full gradient-teal text-white flex items-center justify-center hover:brightness-105 transition-[filter,opacity] duration-150 tap flex-shrink-0"
            aria-label={tab === 'erinnerungen' ? 'Neue Erinnerung' : 'Neuer Termin'}
          >
            <span className="msym text-[19px]">add</span>
          </button>
        ) : (
          <Link
            href={addLink}
            className="w-8 h-8 rounded-full gradient-teal text-white flex items-center justify-center hover:brightness-105 transition-[filter,opacity] duration-150 tap flex-shrink-0"
            aria-label={tab === 'erinnerungen' ? 'Zu Erinnerungen' : 'Zu Terminen'}
          >
            <span className="msym text-[19px]">arrow_forward</span>
          </Link>
        )}
      </div>

      {nur && (nur === 'termine' ? zeigE.length : zeigR.length) > 0 ? (
        // Kompakte Zeilen (Lehrer-Start): ein Datumskästchen + Titel + eine
        // Unterzeile statt Tagesüberschrift je Eintrag. Hält die rechte
        // Spalte etwa halb so hoch.
        <div className="flex flex-col gap-1.5">
          {(nur === 'termine'
            ? zeigE.map(e => {
                const m = eventCategoryMeta(e.category)
                const time = !e.all_day && e.start_time ? ` · ${e.start_time.slice(0, 5)}` : ''
                return { id: e.id, date: e.start_date, title: e.title, sub: `${m.label}${time}`, color: m.color, icon: m.icon as string | null }
              })
            : zeigR.map(r => ({ id: r.id, date: r.event_date, title: r.title, sub: '', color: tickColor(r.title), icon: null as string | null }))
          ).map(z => {
            const d = new Date(`${z.date.slice(0, 10)}T00:00:00`)
            return (
              <div key={z.id} className="flex items-center gap-2.5 rounded-xl bg-white/45 px-2 py-1.5">
                <div className="w-9 h-9 rounded-[10px] flex flex-col items-center justify-center flex-shrink-0" style={{ background: `${z.color}1c`, color: z.color }}>
                  <span className="text-[8.5px] font-bold uppercase leading-none">{d.toLocaleDateString('de-AT', { month: 'short' }).replace('.', '').slice(0, 3)}</span>
                  <span className="text-[14px] font-extrabold leading-tight">{d.getDate()}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-bold text-kh-dark truncate">{z.title}</div>
                  <div className="text-[11px] font-semibold truncate flex items-center gap-1" style={{ color: z.color }}>
                    {z.icon && <span className="msym text-[12px]">{z.icon}</span>}
                    {z.sub && <span className="truncate">{z.sub}</span>}
                    <span className={`flex-shrink-0 ${z.sub ? 'text-kh-muted font-medium' : ''}`}>
                      {z.sub ? '· ' : ''}{d.toLocaleDateString('de-AT', { weekday: 'short' }).replace('.', '')}, {abstand(z.date.slice(0, 10))}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : tab === 'erinnerungen' ? (
        reminderGroups.length === 0 ? (
          nur ? (
            <p className="text-[13px] font-medium text-kh-muted -mt-1">Keine bevorstehenden Erinnerungen.</p>
          ) : (
          <div className="text-center py-10 text-kh-muted">
            <span className="mx-auto mb-3 flex w-14 h-14 items-center justify-center rounded-full bg-kh-teal/10 ring-1 ring-kh-teal/15"><span className="msym text-[28px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>push_pin</span></span>
            <p className="text-sm font-medium">Keine bevorstehenden Erinnerungen.</p>
          </div>
          )
        ) : (
          <div className="flex flex-col gap-5">
            {reminderGroups.map(g => (
              <div key={g.date}>
                <div className="flex items-center gap-1.5 mb-2.5">
                  <span className="msym text-[14px] text-kh-amber" style={{ fontVariationSettings: "'FILL' 0" }}>warning</span>
                  <span className="text-[12.5px] font-bold text-kh-muted">
                    {new Date(g.date).toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' })}
                  </span>
                </div>
                <div className="flex flex-col gap-2.5">
                  {g.items.map(r => {
                    const days = daysUntil(r.event_date)
                    const badge = badgeStyle(days)
                    const seen = viewedSet.has(r.id)
                    return (
                      <div key={r.id} className="flex gap-3 items-start">
                        <span className="w-1 self-stretch rounded-full flex-shrink-0" style={{ background: tickColor(r.title) }} />
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-[14px] text-kh-dark leading-snug">{r.title}</div>
                          {r.description && (
                            <div className="text-[12px] text-kh-muted font-medium mt-0.5 line-clamp-2">{r.description}</div>
                          )}
                          {role === 'student' && (
                            <button
                              onClick={() => markSeen(r.id)}
                              disabled={seen}
                              className={`mt-1.5 flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full transition-all duration-200 ${
                                seen
                                  ? 'bg-kh-teal/10 text-kh-teal cursor-default'
                                  : 'bg-[#ECE6D9] text-kh-muted hover:bg-kh-teal/10 hover:text-kh-teal'
                              }`}
                            >
                              <span className="msym text-[13px]" style={{ fontVariationSettings: seen ? "'FILL' 1" : "'FILL' 0" }}>
                                {seen ? 'check_circle' : 'visibility'}
                              </span>
                              {seen ? 'Gesehen' : 'Als gesehen markieren'}
                            </button>
                          )}
                        </div>
                        <span
                          className="text-[10.5px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 mt-0.5"
                          style={{ color: badge.color, background: badge.bg }}
                        >
                          {daysUntilLabel(r.event_date)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        eventGroups.length === 0 && nur && mehr > 0 ? (
          <p className="text-[13px] font-medium text-kh-muted -mt-1">In den nächsten 12 Tagen keine Termine.</p>
        ) : eventGroups.length === 0 ? (
          <div className="text-center py-10 text-kh-muted">
            <span className="mx-auto mb-3 flex w-14 h-14 items-center justify-center rounded-full bg-kh-teal/10 ring-1 ring-kh-teal/15"><span className="msym text-[28px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>calendar_month</span></span>
            <p className="text-sm font-medium">Keine bevorstehenden Termine.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {eventGroups.map(g => (
              <div key={g.date}>
                <div className="flex items-center gap-1.5 mb-2.5">
                  <span className="msym text-[14px] text-kh-muted" style={{ fontVariationSettings: "'FILL' 0" }}>event</span>
                  <span className="text-[12.5px] font-bold text-kh-muted">
                    {new Date(`${g.date}T00:00:00`).toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' })}
                  </span>
                </div>
                <div className="flex flex-col gap-2.5">
                  {g.items.map(e => {
                    const meta = eventCategoryMeta(e.category)
                    const isPersonal = !!e.target_student_ids
                    const timeLabel = !e.all_day && e.start_time ? e.start_time : null
                    return (
                      <div key={e.id} className="flex gap-3 items-start">
                        <span className="w-1 self-stretch rounded-full flex-shrink-0" style={{ background: meta.color }} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="msym text-[13px] flex-shrink-0" style={{ color: meta.color }}>{meta.icon}</span>
                            <span className="font-bold text-[14px] text-kh-dark leading-snug truncate min-w-0">{e.title}</span>
                            {isPersonal && (
                              <span className="flex items-center gap-0.5 text-[9.5px] font-bold uppercase tracking-wide text-[#8B5CF6] bg-[#8B5CF6]/10 px-1.5 py-0.5 rounded-full flex-shrink-0">
                                <span className="msym text-[11px]">person</span>Persönlich
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11.5px] font-semibold text-kh-muted">
                            <span style={{ color: meta.color }}>{meta.label}</span>
                            {timeLabel && <span className="flex items-center gap-0.5"><span className="msym text-[12px]">schedule</span>{timeLabel}</span>}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {nur && mehr > 0 && (
        <button
          onClick={() => setAlle(a => !a)}
          className="mt-2.5 w-full flex items-center justify-center gap-1 rounded-xl py-1.5 text-[12px] font-bold text-kh-teal bg-white/50 hover:bg-white/70 tap"
        >
          {alle ? 'Weniger anzeigen' : `${mehr} weitere ${tab === 'erinnerungen' ? (mehr === 1 ? 'Erinnerung' : 'Erinnerungen') : (mehr === 1 ? 'Termin' : 'Termine')}`}
          <span className="msym text-[16px]">{alle ? 'expand_less' : 'expand_more'}</span>
        </button>
      )}
    </div>

    {showAddReminder && classId && userId && (
      <AddReminderModal classId={classId} userId={userId} onClose={() => setShowAddReminder(false)} />
    )}
    {showAddEvent && classId && (
      <AddEventModal
        today={todayISO()}
        classId={classId}
        mode={role === 'student' ? 'student' : 'teacher'}
        subjects={subjects}
        onClose={() => setShowAddEvent(false)}
      />
    )}
    </>
  )
}
