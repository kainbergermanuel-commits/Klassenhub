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
 * Am Desktop stehen 1+2 links, 3 rechts. Die neue Flamme ist am Handy eine
 * schmale Zeile über 1, am Desktop eine Karte rechts über 3 (Feuer.tsx).
 *
 * Kein Abenteuer hier: das lebt auf /streaks.
 */

import { pruefe } from '@/lib/meldung'
import WortreiseKarte from './WortreiseKarte'
import DesignNeuPopup from '@/components/home/DesignNeuPopup'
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
import { WochenKarte, SpaeterKarte, tagKurz, tagLang } from './teile'
import AnnouncementCard from '@/components/home/AnnouncementCard'
import FlammenChip from './Flamme'
import { FeuerProvider, FeuerSpalte, FeuerZeile, useFeuer } from './Feuer'
import type { Flamme } from '@/lib/flamme'
import type { Feuer } from '@/lib/flammeNeu'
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
  flamme: Flamme
  /** Neue Flamme (lib/vorschau.ts neueFlamme), sonst null */
  feuer: Feuer | null
  dutyConfirmableUntil: number
  isPreview: boolean
  /** Klasse nutzt die Wortreise: tägliche Erinnerungskarte (lib/vorschau.ts) */
  wortreise?: boolean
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

// ─── Abhaken ────────────────────────────────────────────────────────────────

function useHueToggle(hue: WocheHue, isPreview: boolean) {
  const router = useRouter()
  const feuer = useFeuer()
  const [, startTransition] = useTransition()
  const [done, setDone] = useState(hue.done)
  const [celebrate, setCelebrate] = useState(false)
  const [error, setError] = useState(false)

  // Mit der neuen Flamme bleibt die Zeile kurz länger offen: dort steht dann,
  // was der Haken für das Feuer bedeutet.
  const mitFeuer = !!feuer
  useEffect(() => setDone(hue.done), [hue.done])
  useEffect(() => {
    if (!celebrate) return
    const t = setTimeout(() => setCelebrate(false), mitFeuer ? 1800 : 900)
    return () => clearTimeout(t)
  }, [celebrate, mitFeuer])

  async function toggle() {
    const next = !done
    setDone(next)
    setCelebrate(next)
    setError(false)
    feuer?.melde(hue.id, next)
    if (isPreview) return
    try {
      pruefe(await toggleHomeworkCompletion(hue.id, next))
      startTransition(() => router.refresh())
    } catch {
      setDone(!next)
      setCelebrate(false)
      feuer?.melde(hue.id, !next, true)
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
  const holzText = useFeuer()?.holzText(a.hue.id) ?? null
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
          <div className="text-[13px] font-semibold mt-0.5" style={{ color: error ? '#C95040' : celebrate && holzText ? '#A8481A' : '#7C8A89' }}>
            {error ? 'Nicht gespeichert. Nochmal tippen.' : celebrate && holzText ? holzText : `${aufgabeHinweis(a)} · fällig ${tagKurz(a.hue.due)}`}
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
        <div className={`font-semibold text-[14px] text-kh-dark leading-snug ${seen ? 'truncate' : 'line-clamp-2'}`} style={{ color: seen ? '#7C8A89' : undefined }}>{a.erinnerung.title}</div>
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
  // Üben zählt nicht als Pflicht: eigene lila Zahl neben der Marke.
  const zahl = g.items.filter(a => a.art !== 'ueben' && istOffen(a)).length
  const pflicht = g.items.some(a => a.art !== 'ueben')
  const uebenOffen = g.items.filter(a => a.art === 'ueben' && istOffen(a)).length
  const uebenDa = g.items.some(a => a.art === 'ueben')
  const Marke = (
    <span className="inline-flex flex-shrink-0 items-center gap-1.5">
    {pflicht && (
    <span
      className="inline-flex flex-shrink-0 items-center gap-2 rounded-full pl-3 pr-1 py-1"
      style={{ background: `${g.farbe}1f`, boxShadow: `inset 0 0 0 1px ${g.farbe}33` }}
    >
      <span className="text-[12.5px] font-extrabold tracking-tight" style={{ color: g.text }}>{g.label}</span>
      {zahl > 0
        ? <span className="min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white" style={{ background: g.farbe }} aria-label={`${zahl} offen`}>{zahl}</span>
        : <span className="w-5 h-5 rounded-full flex items-center justify-center bg-kh-green" aria-label="alles erledigt"><span className="msym text-[14px] text-white" style={{ fontVariationSettings: "'FILL' 1, 'wght' 600" }}>check</span></span>}
    </span>
    )}
    {uebenDa && (
      <span className="inline-flex items-center gap-1.5 rounded-full pl-2.5 pr-1 py-1" style={{ background: `${UEBEN_FARBE}1f`, boxShadow: `inset 0 0 0 1px ${UEBEN_FARBE}33` }}>
        <span className="text-[12.5px] font-extrabold tracking-tight" style={{ color: UEBEN_TEXT }}>{pflicht ? 'Üben' : g.label}</span>
        {uebenOffen > 0
          ? <span className="min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white" style={{ background: UEBEN_FARBE }} aria-label={`${uebenOffen} zum Üben`}>{uebenOffen}</span>
          : <span className="w-5 h-5 rounded-full flex items-center justify-center bg-kh-green" aria-label="alles geübt"><span className="msym text-[14px] text-white" style={{ fontVariationSettings: "'FILL' 1, 'wght' 600" }}>check</span></span>}
      </span>
    )}
    </span>
  )
  return (
    <div>
      {g.klappbar ? (
        <button onClick={() => setOffen(o => !o)} aria-expanded={offen} className="w-full flex items-center mb-2 text-left tap">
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
  const [filter, setFilter] = useState<'alle' | 'heute' | 'woche'>('alle')
  const heuteOffen = stufen.heute.filter(istOffen).length
  const satz = valaSatz(plan, heute)
  const titel = stufenTitel(heute)
  // Gruppen in Valas Karte. Üben steht als eigene Gruppe unter „heute“:
  // gleiche Dringlichkeit, aber keine Pflicht, und so stimmt die Zahl in der
  // Marke mit Valas Satz überein. „Diese Woche“ ist zugeklappt, weil die
  // Wochen-Karte darunter dasselbe zeigt.
  const gruppen: { key: string; label: string; farbe: string; text: string; items: Aufgabe[]; klappbar?: boolean }[] = [
    // Pflicht und Üben in EINER Gruppe; die Marke zeigt beides getrennt
    // (Pflicht-Zahl + lila Üben-Zahl), damit die Zahl zu Valas Satz passt.
    { key: 'heute', label: titel.heute === 'Heute dran' ? 'Heute erledigen' : titel.heute, farbe: STUFE_FARBE.heute, text: STUFE_TEXT.heute, items: stufen.heute },
    { key: 'bald', label: titel.bald, farbe: STUFE_FARBE.bald, text: STUFE_TEXT.bald, items: stufen.bald },
    { key: 'woche', label: titel.woche, farbe: STUFE_FARBE.woche, text: STUFE_TEXT.woche, items: stufen.woche, klappbar: true },
  ]

  return (
    <section className="home-glass glass-dicht relative overflow-hidden rounded-2xl p-5 shadow-[0_8px_16px_rgba(20,40,45,.10)]" style={{ background: 'linear-gradient(135deg, #FBF9F3 0%, #FEFEFC 100%)' }}>
      {/* Filter oben rechts, auch am Handy. Umbruch nur, wenn der Platz nicht
          reicht: sonst verschwände die Überschrift hinter dem Filter. */}
      <div className="flex flex-wrap items-center justify-between gap-2 -mt-1 mb-3">
        <h2 className="flex items-center gap-2 font-extrabold text-base text-kh-dark flex-shrink-0">
          <span className="msym text-[20px] text-kh-teal flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>task_alt</span>
          <span className="truncate">Zu erledigen</span>
        </h2>
        <div className="seg inline-flex w-fit flex-shrink-0">
          {([['alle', 'Alle'], ['heute', titel.heute === 'Heute dran' ? 'Heute' : titel.heute], ['woche', 'Diese Woche']] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setFilter(k)}
              className={`px-3 max-sm:px-2 py-1.5 text-[11.5px] font-bold whitespace-nowrap transition-all tap-sm ${filter === k ? 'seg-an' : ''}`}>
              {k === 'woche' ? <><span className="max-sm:hidden">Diese </span>Woche</> : l}
              {k === 'heute' && heuteOffen > 0 && (
                <span className="ml-1 inline-flex min-w-[16px] h-4 px-1 items-center justify-center rounded-full text-[10px] font-extrabold text-white align-[1px]" style={{ background: STUFE_FARBE.heute }} aria-label={`${heuteOffen} offen`}>{heuteOffen}</span>
              )}
            </button>
          ))}
        </div>
      </div>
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

      {(() => {
        const leer = gruppen.filter(g => filter === 'alle' || (filter === 'heute' ? g.key === 'heute' : g.key !== 'heute')).every(g => g.items.length === 0)
        return leer ? <p className="text-[13px] font-medium text-kh-muted text-center py-3">{filter === 'heute' ? 'Für heute ist nichts offen.' : 'Für den Rest der Woche ist nichts offen.'}</p> : null
      })()}
      <div className="flex flex-col gap-4">
        {gruppen
          .filter(g => filter === 'alle' || (filter === 'heute' ? g.key === 'heute' : g.key !== 'heute'))
          .map(g => ({ ...g, klappbar: filter === 'woche' ? false : g.klappbar }))
          .map(g => g.items.length > 0 && (
          <Gruppe key={`${filter}-${g.key}`} g={g} offenAnfang={!g.klappbar}>
            {/* Offenes zuerst, Erledigtes/Gesehenes rutscht ans Ende der Gruppe
                (stabil: sonst bleibt die Reihenfolge aus lib/woche.ts). */}
            {[...g.items].sort((x, y) => (Number(!istOffen(x)) * 2 + Number(x.art === 'ueben')) - (Number(!istOffen(y)) * 2 + Number(y.art === 'ueben'))).map(a => {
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
        <Link href="/hausaufgaben" className="text-sm font-semibold text-kh-teal hover:underline active:opacity-60">Alle Hausübungen</Link>
      </div>
    </section>
  )
}

// ─── Heute-Kachel im Wochenblick (Kind) ──────────────────────────────────────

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

// ─── Seite ──────────────────────────────────────────────────────────────────

export default function MeineWocheHome({ fullName, userId, heute, eingabe, myDuties, flamme, feuer, dutyConfirmableUntil, isPreview, wortreise }: Props) {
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

  const seite = (
    <>
      <DesignNeuPopup variante="kind-woche" />
      <header className="mb-6">
        <div className="flex items-center gap-3 min-w-0 max-md:pr-16">
          {/* Handy: die Flamme ersetzt das Schul-Symbol links (rechts oben sitzt der Menüknopf). */}
          {!feuer && (
            <div className="md:hidden">
              <FlammenChip flamme={flamme} userId={userId} kompakt />
            </div>
          )}
          <h1 className="text-[26px] max-md:text-[22px] font-extrabold text-kh-dark tracking-tight min-w-0">{greeting()}, {firstName}!</h1>
        </div>
        <div className="flex items-center justify-between gap-3 mt-1">
          <p className="text-sm text-kh-muted font-medium truncate">{tagLang(heute)}</p>
          {!feuer && (
            <div className="max-md:hidden">
              <FlammenChip flamme={flamme} userId={userId} />
            </div>
          )}
        </div>
      </header>

      <AnnouncementCard />

      <div className="grid lg:grid-cols-[1fr_340px] gap-5 lg:gap-0 items-start">
        <div className="flex flex-col gap-5 min-w-0 lg:pr-6">
          {feuer && (
            <AnimateIn delay={0} className="lg:hidden">
              <FeuerZeile />
            </AnimateIn>
          )}
          <AnimateIn delay={20}>
            <JetztDranKarte heute={heute} plan={plan} isPreview={isPreview} onSeen={markSeen} onUeben={toggleUeben} />
          </AnimateIn>
          {wortreise && (
            <AnimateIn delay={40}>
              <WortreiseKarte heute={heute} userId={userId} />
            </AnimateIn>
          )}
          <AnimateIn delay={60}>
            <WochenKarte tage={plan.tage} duties={myDuties} confirmableUntil={dutyConfirmableUntil} isPreview={isPreview} heuteHue={hue => <HeuteHueHinweis hue={hue} />} danach={plan.spaeter} />
          </AnimateIn>
        </div>

        <div className="relative min-w-0">
          <div className="home-glass-panel flex flex-col gap-5 lg:bg-[#EDE9DF] lg:rounded-2xl lg:p-5 lg:sticky lg:top-7">
            {feuer && (
              <AnimateIn delay={80} className="max-lg:hidden">
                <FeuerSpalte />
              </AnimateIn>
            )}
            <AnimateIn delay={130} className="max-lg:hidden">
              <SpaeterKarte termine={plan.spaeter.termine} erinnerungen={plan.spaeter.erinnerungen} />
            </AnimateIn>
          </div>
        </div>
      </div>
    </>
  )
  return feuer ? <FeuerProvider feuer={feuer} heute={heute} userId={userId}>{seite}</FeuerProvider> : seite
}
