'use client'

import { melde } from '@/components/ui/Meldungen'
import Fenster from '@/components/ui/Fenster'
import { useState } from 'react'
import Avatar from '@/components/ui/Avatar'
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
  /** Lehrer: wer welche Erinnerung gesehen hat. Nenner = Empfänger der
   *  Erinnerung (target_student_ids), nie pauschal die Klasse. */
  gesehen?: { views: { reminder_id: string; student_id: string }[]; students: GesehenKind[] }
}

type GesehenKind = { id: string; full_name: string; avatar_color?: string | null; avatar_seed?: string | null; avatar_hair_color?: string | null; avatar_skin_color?: string | null }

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

export default function AgendaPanel({ reminders, events = [], eventCount, subjects = [], role, userId, classId, myViewedIds = [], nur, gesehen }: Props) {
  const [offen, setOffen] = useState<Reminder | null>(null)
  const empfaenger = (r: Reminder) => {
    if (!gesehen) return null
    const ziel = r.target_student_ids && r.target_student_ids.length > 0 ? new Set(r.target_student_ids) : null
    const kinder = gesehen.students.filter(k => !ziel || ziel.has(k.id))
    const ids = new Set(gesehen.views.filter(v => v.reminder_id === r.id).map(v => v.student_id))
    return { ja: kinder.filter(k => ids.has(k.id)), nein: kinder.filter(k => !ids.has(k.id)) }
  }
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
    const { error } = await supabase.from('reminder_views').upsert({ reminder_id: reminderId, student_id: userId })
    if (error) {
      setViewedSet(prev => new Set([...prev].filter(x => x !== reminderId)))
      melde('Konnte nicht gespeichert werden. Bitte noch einmal versuchen.')
      return
    }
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
                return { id: e.id, date: e.start_date, title: e.title, sub: `${m.label}${time}`, color: m.color, icon: m.icon as string | null, rem: null as Reminder | null }
              })
            : zeigR.map(r => ({ id: r.id, date: r.event_date, title: r.title, sub: '', color: tickColor(r.title), icon: null as string | null, rem: r }))
          ).map(z => {
            const d = new Date(`${z.date.slice(0, 10)}T00:00:00`)
            const g = z.rem ? empfaenger(z.rem) : null
            const alle = g ? g.ja.length + g.nein.length : 0
            const Tag = g ? 'button' : 'div'
            return (
              <Tag key={z.id} {...(g ? { type: 'button' as const, onClick: () => setOffen(z.rem) } : {})}
                className={`flex items-center gap-2.5 rounded-xl bg-white/45 px-2 py-1.5 text-left w-full ${g ? 'hover:bg-white/70 transition-colors tap-sm' : ''}`}>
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
                {g && alle > 0 && (
                  <span className={`flex-shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold ${g.nein.length === 0 ? 'bg-kh-teal/12 text-kh-teal' : 'bg-white/70 text-kh-muted'}`}
                    title="Gesehen">
                    <span className="msym text-[13px]" style={{ fontVariationSettings: "'FILL' 1" }}>visibility</span>
                    {g.ja.length}/{alle}
                  </span>
                )}
              </Tag>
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
    {offen && (() => { const g = empfaenger(offen); return g && <GesehenPopup titel={offen.title} datum={offen.event_date} ja={g.ja} nein={g.nein} onClose={() => setOffen(null)} /> })()}
    </>
  )
}

/** Wer hat die Erinnerung gesehen? Fehlende zuerst: das ist die Frage, mit
 *  der die Lehrperson hier hereinkommt. */
function GesehenPopup({ titel, datum, ja, nein, onClose }: { titel: string; datum: string; ja: GesehenKind[]; nein: GesehenKind[]; onClose: () => void }) {
  const alle = ja.length + nein.length
  const vorname = (n: string) => n.split(' ')[0]
  const Gruppe = ({ kopf, kinder, gedimmt }: { kopf: string; kinder: GesehenKind[]; gedimmt?: boolean }) => kinder.length === 0 ? null : (
    <div className="mt-4">
      <div className="text-[11.5px] font-extrabold uppercase tracking-wide text-kh-muted mb-2">{kopf} · {kinder.length}</div>
      <div className="flex flex-wrap gap-1.5">
        {kinder.map(k => (
          <span key={k.id} className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-white/75 ring-1 ring-kh-border/40 text-[12.5px] font-bold ${gedimmt ? 'text-kh-muted' : 'text-kh-dark'}`}>
            <Avatar name={k.full_name} color={k.avatar_color ?? '#0F8A82'} seed={k.avatar_seed} hairColor={k.avatar_hair_color} skinColor={k.avatar_skin_color} size={22} />
            {vorname(k.full_name)}
          </span>
        ))}
      </div>
    </div>
  )
  return (
    <Fenster label={`Wer hat es gesehen? ${titel}`} onClose={onClose}
      huelle="modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 bg-kh-dark/40 backdrop-blur-sm"
      panel="modal-panel w-full max-w-[400px] max-h-[85vh] overflow-y-auto ohne-scrollbalken rounded-3xl p-5 bg-white/90 backdrop-blur-xl ring-1 ring-white/70 shadow-[0_20px_50px_rgba(20,40,45,.35)]">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h2 id="gesehen-titel" className="font-extrabold text-[17px] text-kh-dark leading-snug">{titel}</h2>
            <p className="text-[12.5px] text-kh-muted font-medium mt-0.5">
              {new Date(`${datum}T00:00:00`).toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Schließen" className="w-8 h-8 rounded-full flex items-center justify-center text-kh-muted hover:text-kh-dark bg-white/70 tap-sm flex-shrink-0">
            <span className="msym text-[19px]">close</span>
          </button>
        </div>
        <div className="mt-4 rounded-2xl bg-kh-teal/8 px-4 py-3">
          <div className="flex items-center gap-1.5 text-[13px] font-bold text-kh-dark"><span className="msym text-[17px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>visibility</span>{ja.length} von {alle} gesehen</div>
          <div className="mt-2 h-2 rounded-full bg-white/80 overflow-hidden">
            <div className="h-full rounded-full gradient-teal" style={{ width: `${alle ? Math.round(ja.length / alle * 100) : 0}%` }} />
          </div>
        </div>
        <Gruppe kopf="Noch nicht gesehen" kinder={nein} gedimmt />
        <Gruppe kopf="Gesehen" kinder={ja} />
        {nein.length === 0 && <p className="mt-4 text-[13px] font-semibold text-kh-teal text-center">Alle haben es gesehen.</p>}
    </Fenster>
  )
}
