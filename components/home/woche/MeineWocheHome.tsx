'use client'

/**
 * Kinder-Startseite „Meine Woche“ (Testgelände, siehe lib/vorschau.ts).
 *
 * Reihenfolge ist auf das Handy gebaut, weil die Kinder fast nur dort
 * schauen. Auf dem Handy liegen die Karten untereinander:
 *   1. Vala: was jetzt dran ist (Stufen aus lib/woche.ts, abhakbar)
 *   2. Meine Woche: die nächsten fünf Schultage, Tag für Tag
 *      (mit dem Dienst als schmaler Leiste, nur wenn das Kind einen hat)
 *   3. Danach: Termine und Erinnerungen, getrennt
 * Am Desktop stehen 1+2 links, 3 rechts.
 *
 * Kein Abenteuer hier: das lebt auf /streaks.
 */

import { useMemo, useState, useTransition, useEffect } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { toggleHomeworkCompletion } from '@/app/actions/toggleHomeworkCompletion'
import { greeting } from '@/lib/date'
import { eventCategoryMeta } from '@/lib/eventCategories'
import AnimateIn from '@/components/ui/AnimateIn'
import type { MyDuty } from '@/components/home/DutyModule'
import { toggleDutyCompletion } from '@/app/actions/toggleDutyCompletion'
import { dutyIcon } from '@/lib/dutyIcon'
import AnnouncementCard from '@/components/home/AnnouncementCard'
import {
  planeWoche, valaSatz, stufenTitel, aufgabeHinweis, istOffen, istPruefung,
  type Aufgabe, type Stufe, type Wochenplan, type WocheEingabe, type WocheErinnerung, type WocheTermin, type WocheHue,
} from '@/lib/woche'

interface Props {
  fullName: string
  userId: string
  heute: string
  eingabe: Omit<WocheEingabe, 'heute'>
  myDuties: MyDuty[]
  dutyConfirmableUntil: number
  isPreview: boolean
}

const VALA = '/images/characters/vala.webp'

const STUFE_FARBE: Record<Stufe, string> = {
  heute: '#C98A2B',
  bald: '#0F8A82',
  woche: '#7C8A89',
}

const UEBEN_FARBE = '#8A5BB8'
const UEBEN_TEXT = '#6B3F98'

/** Schrift auf der getönten Marke: eine Spur dunkler als die Stufenfarbe,
 *  sonst reicht der Kontrast beim Bernstein nicht. */
const STUFE_TEXT: Record<Stufe, string> = {
  heute: '#9A6716',
  bald: '#0B6E68',
  woche: '#5C6A69',
}

function tagKurz(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'numeric' })
}

function tagLang(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' })
}

// ─── Abhaken ────────────────────────────────────────────────────────────────

function useHueToggle(hue: WocheHue, isPreview: boolean) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [done, setDone] = useState(hue.done)
  const [celebrate, setCelebrate] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => setDone(hue.done), [hue.done])
  useEffect(() => {
    if (!celebrate) return
    const t = setTimeout(() => setCelebrate(false), 900)
    return () => clearTimeout(t)
  }, [celebrate])

  async function toggle() {
    const next = !done
    setDone(next)
    setCelebrate(next)
    setError(false)
    if (isPreview) return
    try {
      await toggleHomeworkCompletion(hue.id, next)
      startTransition(() => router.refresh())
    } catch {
      setDone(!next)
      setCelebrate(false)
      setError(true)
    }
  }
  return { done, celebrate, error, toggle }
}

function Haken({ done, celebrate, onClick, label }: { done: boolean; celebrate?: boolean; onClick: () => void; label: string }) {
  return (
    // Tippfläche 44 px (Kinderhände), der sichtbare Kreis bleibt 32 px.
    <button onClick={onClick} aria-label={label} className="-m-1.5 w-11 h-11 flex items-center justify-center flex-shrink-0 tap-sm">
      <span
        className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${celebrate ? 'animate-hw-check' : ''}`}
        style={done ? { background: '#2E9C6E' } : { border: '2.5px solid #CBD5D3', background: 'rgba(255,255,255,.6)' }}
      >
        {done && <span className={`msym text-white text-[18px] ${celebrate ? 'animate-hw-check-icon' : ''}`} style={{ fontVariationSettings: "'FILL' 1, 'wght' 600" }}>check</span>}
      </span>
    </button>
  )
}

// ─── Zeilen in Valas Karte ──────────────────────────────────────────────────

function HueZeile({ a, isPreview }: { a: Extract<Aufgabe, { art: 'hue' }>; isPreview: boolean }) {
  const { done, celebrate, error, toggle } = useHueToggle(a.hue, isPreview)
  const kompakt = done && !celebrate && !error
  return (
    // Feiner Rand in der Fachfarbe (innen, verschiebt nichts). Erledigt wird
    // er blasser, damit offene Zeilen den Blick bekommen.
    <div
      className={`flex items-center gap-3 rounded-xl bg-[#FAF8F3] px-3 transition-opacity duration-300 ${kompakt ? 'py-1 opacity-60' : 'py-2.5'} ${celebrate ? 'animate-hw-row' : ''}`}
      style={{ boxShadow: `inset 0 0 0 1px ${a.hue.subject_color}${done ? '40' : '99'}` }}
    >
      <div
        className={`${kompakt ? 'w-7 h-7 text-[11px] opacity-70' : 'w-9 h-9 text-[13px]'} rounded-[10px] flex items-center justify-center font-extrabold text-white flex-shrink-0`}
        style={{ background: `linear-gradient(135deg, ${a.hue.subject_color}ee 0%, ${a.hue.subject_color}99 100%)` }}
      >
        {a.hue.subject_short}
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-[14px] truncate" style={{ color: done ? '#7C8A89' : '#15363F' }}>
          <span className={celebrate ? 'animate-hw-strike' : undefined} style={{ textDecoration: done && !celebrate ? 'line-through' : 'none' }}>
            {a.hue.title}
          </span>
        </div>
        {!kompakt && (
          <div className="text-[13px] font-semibold mt-0.5" style={{ color: error ? '#C95040' : '#7C8A89' }}>
            {error ? 'Nicht gespeichert. Nochmal tippen.' : `${aufgabeHinweis(a)} · fällig ${tagKurz(a.hue.due)}`}
          </div>
        )}
      </div>
      <Haken done={done} celebrate={celebrate} onClick={toggle} label={done ? 'Als offen markieren' : 'Als erledigt markieren'} />
    </div>
  )
}

function ErinnerungZeile({ a, heute, onSeen }: { a: Extract<Aufgabe, { art: 'erinnerung' }>; heute: string; onSeen: (id: string) => void }) {
  const seen = a.erinnerung.seen
  return (
    <div className={`flex items-center gap-3 rounded-xl bg-[#FAF8F3] px-3 ring-1 ring-inset ring-[#7C8A89]/20 transition-opacity duration-300 ${seen ? 'py-1.5 opacity-60' : 'py-2.5'}`}>
      {/* push_pin wie im Menü „Erinnerungen“: nicht alles ist zum Einpacken
          (Unterschrift, Elternbrief), ein Rucksack passte nur manchmal. */}
      <div className={`${seen ? 'w-7 h-7 opacity-70' : 'w-9 h-9'} rounded-[10px] flex items-center justify-center flex-shrink-0 bg-[#F8ECD6]`}>
        <span className={`msym ${seen ? 'text-[16px]' : 'text-[20px]'} text-kh-amber`} style={{ fontVariationSettings: "'FILL' 1" }}>push_pin</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-[14px] text-kh-dark truncate" style={{ color: seen ? '#7C8A89' : undefined }}>{a.erinnerung.title}</div>
        {!seen && (
          <div className="text-[13px] font-semibold text-kh-muted mt-0.5 truncate">
            {aufgabeHinweis(a, heute)}
          </div>
        )}
      </div>
      {/* Erinnerungen werden nicht erledigt, sondern zur Kenntnis genommen:
          deshalb kein runder To-do-Kreis, sondern eine „Gesehen“-Kapsel
          (dieselbe Sprache wie im Agenda-Panel). Einmal gesehen bleibt es. */}
      <button
        onClick={() => !seen && onSeen(a.erinnerung.id)}
        disabled={seen}
        aria-label={seen ? 'Gesehen' : 'Als gesehen markieren'}
        className={`flex-shrink-0 flex items-center gap-1 rounded-full px-3 h-9 text-[12px] font-bold transition-colors tap-sm ${
          seen ? 'bg-kh-teal/10 text-kh-teal cursor-default' : 'bg-white text-kh-muted ring-1 ring-kh-border hover:text-kh-teal'
        }`}
      >
        <span className="msym text-[16px]" style={{ fontVariationSettings: seen ? "'FILL' 1" : "'FILL' 0" }}>{seen ? 'check_circle' : 'visibility'}</span>
        {seen ? 'Gesehen' : 'Gesehen?'}
      </button>
    </div>
  )
}

function UebenZeile({ a, onToggle }: { a: Extract<Aufgabe, { art: 'ueben' }>; onToggle: (id: string) => void }) {
  const meta = eventCategoryMeta(a.termin.category)
  const done = a.geuebt
  return (
    <div className={`flex items-center gap-3 rounded-xl bg-[#FAF8F3] px-3 ring-1 ring-inset ring-[#7C8A89]/20 transition-opacity duration-300 ${done ? 'py-1 opacity-60' : 'py-2.5'}`}>
      {/* Offenes Buch statt Schularbeit-Symbol: das hier ist Üben, nicht der
          Termin selbst. Farbe = Übe-Gruppe. */}
      <div className={`${done ? 'w-7 h-7 opacity-70' : 'w-9 h-9'} rounded-[10px] flex items-center justify-center flex-shrink-0`} style={{ background: `${UEBEN_FARBE}1f` }}>
        <span className={`msym ${done ? 'text-[16px]' : 'text-[20px]'}`} style={{ color: UEBEN_FARBE, fontVariationSettings: "'FILL' 1" }}>auto_stories</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-[14px] truncate" style={{ color: done ? '#7C8A89' : '#15363F', textDecoration: done ? 'line-through' : 'none' }}>
          Üben: {a.termin.title}
        </div>
        {!done && <div className="text-[13px] font-semibold text-kh-muted mt-0.5">{aufgabeHinweis(a)} · {meta.label} am {tagKurz(a.termin.start_date)}</div>}
      </div>
      <Haken done={done} onClick={() => onToggle(a.termin.id)} label={done ? 'Heute doch nicht geübt' : 'Heute geübt'} />
    </div>
  )
}

function Gruppe({ g, offenAnfang, children }: {
  g: { label: string; farbe: string; text: string; items: Aufgabe[]; klappbar?: boolean }
  offenAnfang: boolean
  children: React.ReactNode
}) {
  const [offen, setOffen] = useState(offenAnfang)
  const zahl = g.items.filter(istOffen).length
  const Marke = (
    <span
      className="inline-flex flex-shrink-0 items-center gap-2 rounded-full pl-3 pr-1 py-1"
      style={{ background: `${g.farbe}1f`, boxShadow: `inset 0 0 0 1px ${g.farbe}33` }}
    >
      <span className="text-[12.5px] font-extrabold tracking-tight" style={{ color: g.text }}>{g.label}</span>
      {zahl > 0
        ? <span className="min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white" style={{ background: g.farbe }} aria-label={`${zahl} offen`}>{zahl}</span>
        : <span className="w-5 h-5 rounded-full flex items-center justify-center bg-kh-green" aria-label="alles erledigt"><span className="msym text-[14px] text-white" style={{ fontVariationSettings: "'FILL' 1, 'wght' 600" }}>check</span></span>}
    </span>
  )
  return (
    <div>
      {g.klappbar ? (
        <button onClick={() => setOffen(o => !o)} aria-expanded={offen} className="w-full flex items-center mb-2 text-left">
          {Marke}
          <span aria-hidden className="flex-1 h-px origin-left scale-y-50" style={{ background: `linear-gradient(90deg, ${g.farbe}4d, ${g.farbe}0d)` }} />
          <span className="ml-2 flex items-center gap-0.5 text-[12px] font-bold text-kh-muted">
            {offen ? 'zuklappen' : `${g.items.length} anzeigen`}
            <span className={`msym text-[18px] transition-transform ${offen ? 'rotate-180' : ''}`}>expand_more</span>
          </span>
        </button>
      ) : (
        <div className="flex items-center mb-2">
          {Marke}
          <span aria-hidden className="flex-1 h-px origin-left scale-y-50" style={{ background: `linear-gradient(90deg, ${g.farbe}4d, ${g.farbe}0d)` }} />
        </div>
      )}
      {offen && <div className="flex flex-col gap-2">{children}</div>}
    </div>
  )
}

// ─── 1. Valas Karte ─────────────────────────────────────────────────────────

function JetztDranKarte({ heute, plan, isPreview, onSeen, onUeben }: {
  heute: string
  plan: Wochenplan
  isPreview: boolean
  onSeen: (id: string) => void
  onUeben: (id: string) => void
}) {
  const { stufen } = plan
  const satz = valaSatz(plan, heute)
  const titel = stufenTitel(heute)
  // Gruppen in Valas Karte. Üben steht als eigene Gruppe unter „heute“:
  // gleiche Dringlichkeit, aber keine Pflicht, und so stimmt die Zahl in der
  // Marke mit Valas Satz überein. „Diese Woche“ ist zugeklappt, weil die
  // Wochen-Karte darunter dasselbe zeigt.
  const gruppen: { key: string; label: string; farbe: string; text: string; items: Aufgabe[]; klappbar?: boolean }[] = [
    { key: 'heute', label: titel.heute, farbe: STUFE_FARBE.heute, text: STUFE_TEXT.heute, items: stufen.heute.filter(a => a.art !== 'ueben') },
    { key: 'ueben', label: titel.heute === 'Heute dran' ? 'Heute üben' : 'Üben', farbe: UEBEN_FARBE, text: UEBEN_TEXT, items: stufen.heute.filter(a => a.art === 'ueben') },
    { key: 'bald', label: titel.bald, farbe: STUFE_FARBE.bald, text: STUFE_TEXT.bald, items: stufen.bald },
    { key: 'woche', label: titel.woche, farbe: STUFE_FARBE.woche, text: STUFE_TEXT.woche, items: stufen.woche, klappbar: true },
  ]

  return (
    <section className="home-glass glass-dicht relative overflow-hidden rounded-2xl p-5 shadow-[0_8px_16px_rgba(20,40,45,.10)]" style={{ background: 'linear-gradient(135deg, #FBF9F3 0%, #FEFEFC 100%)' }}>
      <div className="flex items-start gap-3 mb-4">
        <div className="relative w-14 h-14 rounded-2xl overflow-hidden flex-shrink-0 ring-2 ring-white shadow-[0_4px_12px_rgba(20,40,45,.15)] bg-[#E0F0EE]">
          <Image src={VALA} alt="Vala" fill sizes="56px" className="object-cover object-top" />
        </div>
        <div className="min-w-0 pt-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-kh-dark/60">Vala sagt</p>
          <h2 className="font-extrabold text-[17px] text-kh-dark leading-snug">{satz.titel}</h2>
          <p className="text-[13px] text-kh-dark/75 font-medium mt-0.5">{satz.text}</p>
          {/* Info, keine Aufgabe: was am nächsten Schultag ansteht (Ausflug,
              schulfrei …). Schularbeiten fehlen hier absichtlich, die stehen
              unten als Üben-Punkt. */}
          {plan.morgen.termine.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {plan.morgen.termine.map(t => {
                const meta = eventCategoryMeta(t.category)
                return (
                  <span key={t.id} className="inline-flex items-center gap-1.5 rounded-full pl-2 pr-2.5 py-1 text-[12.5px] font-bold max-w-full" style={{ background: `${meta.color}17`, color: meta.color }}>
                    <span className="msym text-[15px] flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>{meta.icon}</span>
                    <span className="truncate">{plan.morgen.label}: {t.title}{!t.all_day && t.start_time ? ` · ${t.start_time.slice(0, 5)}` : ''}</span>
                  </span>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {gruppen.map(g => g.items.length > 0 && (
          <Gruppe key={g.key} g={g} offenAnfang={!g.klappbar}>
            {/* Offenes zuerst, Erledigtes/Gesehenes rutscht ans Ende der Gruppe
                (stabil: sonst bleibt die Reihenfolge aus lib/woche.ts). */}
            {[...g.items].sort((x, y) => Number(!istOffen(x)) - Number(!istOffen(y))).map(a => {
              switch (a.art) {
                case 'hue': return <HueZeile key={a.key} a={a} isPreview={isPreview} />
                case 'erinnerung': return <ErinnerungZeile key={a.key} a={a} heute={heute} onSeen={onSeen} />
                case 'ueben': return <UebenZeile key={a.key} a={a} onToggle={onUeben} />
              }
            })}
          </Gruppe>
        ))}
      </div>

      {/* Versäumtes sanft: kein Rot, keine Zahl im Titel, kein Vorwurf. Nur
          die Information und der nächste sinnvolle Schritt. Verschwindet
          nach einer Schulwoche (lib/woche.ts VERSAEUMT_SCHULTAGE). */}
      {plan.versaeumt.length > 0 && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#F1EEE7] px-3 ring-1 ring-inset ring-[#7C8A89]/20 py-2.5">
          <span className="msym text-[18px] text-kh-muted flex-shrink-0 mt-px">history</span>
          <p className="text-[13px] font-medium text-kh-dark/80 leading-snug">
            {plan.versaeumt.length === 1
              ? <>„{plan.versaeumt[0].title}“ ({plan.versaeumt[0].subject}) ist offen geblieben.</>
              : <>{plan.versaeumt.length} Hausübungen sind offen geblieben.</>}
            {' '}Frag in der Schule nach, wie du das nachholen kannst.
          </p>
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <Link href="/hausaufgaben" className="text-sm font-semibold text-kh-teal hover:underline">Alle Hausübungen</Link>
      </div>
    </section>
  )
}

// ─── Dienst als schmale Leiste in der Wochen-Karte ───────────────────────────
// Bewusst unaufdringlich: wichtig, aber nicht dringend. Fünf kleine Punkte
// Mo–Fr, antippbar bis heute (auch vergessene Tage nachtragen), dieselbe
// Server-Aktion wie die große Dienst-Karte (toggleDutyCompletion).

const WT = ['Mo', 'Di', 'Mi', 'Do', 'Fr']

function DienstLeiste({ duty, confirmableUntil, isPreview }: { duty: MyDuty; confirmableUntil: number; isPreview: boolean }) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [done, setDone] = useState(() => new Set(duty.doneWeekdays))
  const [pending, setPending] = useState(false)

  async function toggle(wd: number) {
    if (wd > confirmableUntil || pending) return
    const will = !done.has(wd)
    const next = new Set(done)
    if (will) next.add(wd); else next.delete(wd)
    setDone(next)
    if (isPreview) return
    setPending(true)
    try {
      await toggleDutyCompletion(duty.id, wd, will)
      startTransition(() => router.refresh())
    } catch {
      setDone(new Set(done))
    } finally {
      setPending(false)
    }
  }

  const partner = duty.partners.map(p => p.full_name.split(' ')[0]).join(', ')
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-[#EEF0FA] px-3 py-2 mb-2">
      <span className="msym text-[18px] text-[#5965B8] flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>{dutyIcon(duty.name)}</span>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-bold text-kh-dark truncate">Dienst: {duty.name}</div>
        {partner && <div className="text-[11px] font-semibold text-kh-muted truncate">mit {partner}</div>}
      </div>
      <div className="flex gap-1 flex-shrink-0" role="group" aria-label="Dienst bestätigen">
        {WT.map((label, i) => {
          const wd = i + 1
          const isDone = done.has(wd)
          const locked = wd > confirmableUntil
          const today = wd === confirmableUntil
          return (
            <button
              key={wd}
              onClick={() => toggle(wd)}
              disabled={locked}
              aria-label={`${label}: ${isDone ? 'erledigt' : 'nicht bestätigt'}`}
              className={`w-8 h-8 rounded-full flex items-center justify-center text-[10.5px] font-extrabold transition-all tap-sm ${locked ? 'opacity-35' : ''}`}
              style={isDone
                ? { background: '#5965B8', color: '#fff' }
                : { background: '#fff', color: today ? '#5965B8' : '#7C8A89', boxShadow: today ? 'inset 0 0 0 2px #5965B8' : 'inset 0 0 0 1.5px #D5D9EC' }}
            >
              {isDone ? <span className="msym text-[15px]" style={{ fontVariationSettings: "'FILL' 1, 'wght' 600" }}>check</span> : label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ─── 2. Meine Woche ─────────────────────────────────────────────────────────

function TerminChip({ t }: { t: WocheTermin }) {
  const meta = eventCategoryMeta(t.category)
  const pruefung = istPruefung(t)
  return (
    <div
      className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold min-w-0 ${pruefung ? 'ring-1' : ''}`}
      style={{ background: `${meta.color}14`, color: meta.color, ...(pruefung ? { ['--tw-ring-color' as string]: `${meta.color}55` } : {}) }}
    >
      <span className="msym text-[15px] flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>{meta.icon}</span>
      <span className="truncate">{t.title}</span>
      {!t.all_day && t.start_time && <span className="text-[11px] opacity-80 flex-shrink-0">{t.start_time.slice(0, 5)}</span>}
    </div>
  )
}

function ErinnerungChip({ r }: { r: WocheErinnerung }) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold min-w-0 bg-[#F8ECD6] text-[#9A6716]">
      <span className="msym text-[15px] flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>push_pin</span>
      <span className="truncate">{r.title}</span>
    </div>
  )
}

function HueChip({ h }: { h: WocheHue }) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold min-w-0 bg-white" style={{ color: h.done ? '#7C8A89' : '#15363F' }}>
      <span className="w-5 h-5 rounded-[6px] flex items-center justify-center text-[9.5px] font-extrabold text-white flex-shrink-0" style={{ background: h.subject_color }}>{h.subject_short}</span>
      <span className="truncate" style={{ textDecoration: h.done ? 'line-through' : 'none' }}>{h.title}</span>
      <span className="text-[11px] font-semibold text-kh-muted flex-shrink-0">für {tagKurz(h.due).split(',')[0]}</span>
      {h.done && <span className="msym text-[15px] text-kh-green flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>}
    </div>
  )
}

/** Heute stehen die HÜ schon abhakbar in Valas Karte: hier nur eine Zeile,
 *  damit am Handy nichts doppelt untereinander steht. */
function HeuteHueHinweis({ hue }: { hue: WocheHue[] }) {
  const offen = hue.filter(h => !h.done).length
  return (
    <div className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold bg-white text-kh-dark">
      <span className="msym text-[15px] flex-shrink-0" style={{ color: offen ? '#0F8A82' : '#2E9C6E', fontVariationSettings: "'FILL' 1" }}>{offen ? 'assignment' : 'task_alt'}</span>
      {offen === 0
        ? <span>{hue.length === 1 ? 'HÜ erledigt' : `Alle ${hue.length} HÜ erledigt`}</span>
        : <span>{offen === 1 ? '1 HÜ' : `${offen} HÜ`} · <span className="text-kh-muted">oben bei Vala</span></span>}
    </div>
  )
}

function WochenKarte({ tage, fortschritt, duties, confirmableUntil, isPreview }: { tage: Wochenplan['tage']; fortschritt: { erledigt: number; gesamt: number }; duties: MyDuty[]; confirmableUntil: number; isPreview: boolean }) {
  return (
    <section className="home-glass relative overflow-hidden rounded-2xl p-5 shadow-[0_8px_16px_rgba(20,40,45,.10)]" style={{ background: 'linear-gradient(135deg, #FBF9F3 0%, #FEFEFC 100%)' }}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="flex items-center gap-2 font-extrabold text-base text-kh-dark">
          <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>view_week</span>
          Meine Woche
        </h2>
        {fortschritt.gesamt > 0 && (
          <span className="text-[12px] font-bold text-kh-muted">{fortschritt.erledigt} von {fortschritt.gesamt} HÜ erledigt</span>
        )}
      </div>

      {duties.map(d => <DienstLeiste key={d.id} duty={d} confirmableUntil={confirmableUntil} isPreview={isPreview} />)}

      <div className="flex flex-col gap-2">
        {tage.map(t => {
          const leer = t.hue.length + t.termine.length + t.erinnerungen.length === 0
          const [wt, dm] = tagKurz(t.datum).split(',').map(x => x.trim())
          return (
            <div
              key={t.datum}
              className={`flex gap-2 rounded-xl px-3 ${leer ? 'py-1.5 items-center' : 'py-2'} ${t.istHeute ? 'bg-kh-teal/[.07] ring-1 ring-kh-teal/20' : 'bg-[#FAF8F3] ring-1 ring-inset ring-[#7C8A89]/20'}`}
            >
              <div className={`w-[76px] flex-shrink-0 flex items-baseline gap-1.5 ${leer ? '' : 'pt-1'}`}>
                <span className={`text-[12.5px] font-extrabold ${t.istHeute ? 'text-kh-teal' : 'text-kh-dark'}`}>{wt}</span>
                <span className="text-[11px] font-semibold text-kh-muted">{t.istHeute ? 'heute' : dm}</span>
              </div>
              {leer
                ? <span className="text-[12px] text-kh-muted/70 font-medium">frei</span>
                : (
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    {t.termine.map(x => <TerminChip key={`t-${x.id}`} t={x} />)}
                    {t.erinnerungen.map(x => <ErinnerungChip key={`e-${x.id}`} r={x} />)}
                    {t.istHeute && t.hue.length > 0
                      ? <HeuteHueHinweis hue={t.hue} />
                      : t.hue.map(x => <HueChip key={`h-${x.id}`} h={x} />)}
                  </div>
                )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

// ─── 4. Später: Termine und Erinnerungen getrennt ───────────────────────────

function SpaeterKarte({ termine, erinnerungen }: { termine: WocheTermin[]; erinnerungen: WocheErinnerung[] }) {
  return (
    <section className="home-glass relative overflow-hidden rounded-2xl p-5 shadow-[0_8px_16px_rgba(20,40,45,.10)]" style={{ background: 'linear-gradient(135deg, #FBF9F3 0%, #FEFEFC 100%)' }}>
      <h2 className="flex items-center gap-2 font-extrabold text-base text-kh-dark mb-3">
        <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>upcoming</span>
        Danach
      </h2>

      <div className="flex items-center justify-between mb-1.5">
        <h3 className="text-[12.5px] font-extrabold text-kh-muted">Termine</h3>
        <Link href="/termine" className="text-[12px] font-semibold text-kh-teal hover:underline">Alle</Link>
      </div>
      {termine.length === 0
        ? <p className="text-[12.5px] text-kh-muted/80 font-medium mb-4">Keine weiteren Termine.</p>
        : (
          <ul className="flex flex-col gap-1.5 mb-4">
            {termine.map(t => (
              <li key={t.id} className="flex items-center gap-2 min-w-0">
                <span className="text-[11.5px] font-bold text-kh-muted w-[64px] flex-shrink-0">{tagKurz(t.start_date)}</span>
                <TerminChip t={t} />
              </li>
            ))}
          </ul>
        )}

      <div className="flex items-center justify-between mb-1.5">
        <h3 className="text-[12.5px] font-extrabold text-kh-muted">Erinnerungen</h3>
        <Link href="/erinnerungen" className="text-[12px] font-semibold text-kh-teal hover:underline">Alle</Link>
      </div>
      {erinnerungen.length === 0
        ? <p className="text-[12.5px] text-kh-muted/80 font-medium">Keine weiteren Erinnerungen.</p>
        : (
          <ul className="flex flex-col gap-1.5">
            {erinnerungen.map(r => (
              <li key={r.id} className="flex items-center gap-2 min-w-0">
                <span className="text-[11.5px] font-bold text-kh-muted w-[64px] flex-shrink-0">{tagKurz(r.date)}</span>
                <ErinnerungChip r={r} />
              </li>
            ))}
          </ul>
        )}
    </section>
  )
}

// ─── Seite ──────────────────────────────────────────────────────────────────

export default function MeineWocheHome({ fullName, userId, heute, eingabe, myDuties, dutyConfirmableUntil, isPreview }: Props) {
  const router = useRouter()
  const firstName = fullName.split(' ')[0]
  const [gesehen, setGesehen] = useState<Set<string>>(() => new Set(eingabe.erinnerungen.filter(r => r.seen).map(r => r.id)))

  async function markSeen(id: string) {
    setGesehen(prev => new Set([...prev, id]))
    if (isPreview) return
    const supabase = createClient()
    const { error } = await supabase.from('reminder_views').upsert({ reminder_id: id, student_id: userId })
    if (error) {
      // Zurücknehmen statt still zu lügen: sonst steht „Gesehen“, obwohl die
      // Lehrperson es nie erfährt.
      setGesehen(prev => { const n = new Set(prev); n.delete(id); return n })
      return
    }
    router.refresh()
  }

  // Übe-Haken: in der Testphase nur auf diesem Gerät gespeichert (keine
  // Migration). Schlüssel pro Kind und Tag, damit jeder Tag frisch beginnt.
  const uebenKey = `meine-woche:geuebt:${userId}:${heute}`
  const [geuebt, setGeuebt] = useState<string[]>([])
  useEffect(() => {
    try { setGeuebt(JSON.parse(localStorage.getItem(uebenKey) ?? '[]')) } catch { /* leer lassen */ }
  }, [uebenKey])
  function toggleUeben(id: string) {
    setGeuebt(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
      try { localStorage.setItem(uebenKey, JSON.stringify(next)) } catch { /* privat-Modus */ }
      return next
    })
  }

  const plan = useMemo(() => planeWoche({
    ...eingabe,
    heute,
    geuebt,
    erinnerungen: eingabe.erinnerungen.map(r => ({ ...r, seen: gesehen.has(r.id) })),
  }), [eingabe, heute, gesehen, geuebt])

  return (
    <>
      <header className="mb-6">
        <div className="flex items-center gap-3 min-w-0 max-md:pr-16">
          <div className="md:hidden w-10 h-10 rounded-2xl gradient-teal shadow-[0_6px_16px_rgba(20,40,45,.15)] flex items-center justify-center flex-shrink-0">
            <span className="msym text-[22px] text-white" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
          </div>
          <h1 className="text-[26px] max-md:text-[22px] font-extrabold text-kh-dark tracking-tight min-w-0">{greeting()}, {firstName}!</h1>
        </div>
        <p className="text-sm text-kh-muted font-medium mt-1">{tagLang(heute)}</p>
      </header>

      <AnnouncementCard />

      <div className="grid lg:grid-cols-[1fr_340px] gap-5 lg:gap-0 items-start">
        <div className="flex flex-col gap-5 min-w-0 lg:pr-6">
          <AnimateIn delay={20}>
            <JetztDranKarte heute={heute} plan={plan} isPreview={isPreview} onSeen={markSeen} onUeben={toggleUeben} />
          </AnimateIn>
          <AnimateIn delay={60}>
            <WochenKarte tage={plan.tage} fortschritt={plan.hueImFenster} duties={myDuties} confirmableUntil={dutyConfirmableUntil} isPreview={isPreview} />
          </AnimateIn>
        </div>

        <div className="relative min-w-0">
          <div className="home-glass-panel flex flex-col gap-5 lg:bg-[#EDE9DF] lg:rounded-2xl lg:p-5 lg:sticky lg:top-7">
            <AnimateIn delay={130}>
              <SpaeterKarte termine={plan.spaeter.termine} erinnerungen={plan.spaeter.erinnerungen} />
            </AnimateIn>
          </div>
        </div>
      </div>
    </>
  )
}
