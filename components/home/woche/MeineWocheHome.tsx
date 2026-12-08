'use client'

/**
 * Kinder-Startseite „Meine Woche“ (Testgelände, siehe lib/vorschau.ts).
 *
 * Reihenfolge ist auf das Handy gebaut, weil die Kinder fast nur dort
 * schauen. Auf dem Handy liegen die Karten untereinander:
 *   1. Vala: was jetzt dran ist (Stufen aus lib/woche.ts, abhakbar)
 *   2. Meine Woche: die nächsten fünf Schultage, Tag für Tag
 *   3. Dienst (nur wenn das Kind einen hat)
 *   4. Später: Termine und Erinnerungen danach, getrennt
 * Am Desktop stehen 1+2 links, 3+4 rechts.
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
import DutyModule, { type MyDuty } from '@/components/home/DutyModule'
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
    <button
      onClick={onClick}
      aria-label={label}
      className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-all tap-sm ${celebrate ? 'animate-hw-check' : ''}`}
      style={done ? { background: '#2E9C6E' } : { border: '2.5px solid #CBD5D3', background: 'rgba(255,255,255,.6)' }}
    >
      {done && <span className={`msym text-white text-[18px] ${celebrate ? 'animate-hw-check-icon' : ''}`} style={{ fontVariationSettings: "'FILL' 1, 'wght' 600" }}>check</span>}
    </button>
  )
}

// ─── Zeilen in Valas Karte ──────────────────────────────────────────────────

function HueZeile({ a, isPreview }: { a: Extract<Aufgabe, { art: 'hue' }>; isPreview: boolean }) {
  const { done, celebrate, error, toggle } = useHueToggle(a.hue, isPreview)
  return (
    <div className={`flex items-center gap-3 rounded-xl bg-[#FAF8F3] px-3 py-2.5 ${celebrate ? 'animate-hw-row' : ''}`}>
      <div
        className="w-9 h-9 rounded-[10px] flex items-center justify-center font-extrabold text-[13px] text-white flex-shrink-0"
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
        <div className="text-xs font-semibold mt-0.5" style={{ color: error ? '#C95040' : '#7C8A89' }}>
          {error ? 'Nicht gespeichert. Nochmal tippen.' : `${aufgabeHinweis(a)} · fällig ${tagKurz(a.hue.due)}`}
        </div>
      </div>
      <Haken done={done} celebrate={celebrate} onClick={toggle} label={done ? 'Als offen markieren' : 'Als erledigt markieren'} />
    </div>
  )
}

function ErinnerungZeile({ a, onSeen }: { a: Extract<Aufgabe, { art: 'erinnerung' }>; onSeen: (id: string) => void }) {
  const seen = a.erinnerung.seen
  return (
    <div className="flex items-center gap-3 rounded-xl bg-[#FAF8F3] px-3 py-2.5">
      <div className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0 bg-[#F8ECD6]">
        <span className="msym text-[20px] text-kh-amber" style={{ fontVariationSettings: "'FILL' 1" }}>backpack</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-[14px] text-kh-dark truncate" style={{ color: seen ? '#7C8A89' : undefined }}>{a.erinnerung.title}</div>
        <div className="text-xs font-semibold text-kh-muted mt-0.5 truncate">
          {aufgabeHinweis(a)} · {tagKurz(a.erinnerung.date)}
        </div>
      </div>
      <Haken done={seen} onClick={() => !seen && onSeen(a.erinnerung.id)} label={seen ? 'Gesehen' : 'Als gesehen markieren'} />
    </div>
  )
}

function PruefungZeile({ a }: { a: Extract<Aufgabe, { art: 'schularbeit' }> }) {
  const meta = eventCategoryMeta(a.termin.category)
  return (
    <div className="flex items-center gap-3 rounded-xl bg-[#FAF8F3] px-3 py-2.5">
      <div className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0" style={{ background: `${meta.color}1f` }}>
        <span className="msym text-[20px]" style={{ color: meta.color, fontVariationSettings: "'FILL' 1" }}>{meta.icon}</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-[14px] text-kh-dark truncate">{a.termin.title}</div>
        <div className="text-xs font-semibold text-kh-muted mt-0.5">{aufgabeHinweis(a)} · {meta.label} am {tagKurz(a.termin.start_date)}</div>
      </div>
    </div>
  )
}

function DienstZeile({ a }: { a: Extract<Aufgabe, { art: 'dienst' }> }) {
  return (
    <a href="#dienst" className="flex items-center gap-3 rounded-xl bg-[#FAF8F3] px-3 py-2.5">
      <div className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0 bg-gradient-to-br from-[#5965B8] to-[#8791dd]">
        <span className="msym text-[19px] text-white" style={{ fontVariationSettings: "'FILL' 1" }}>cleaning_services</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-[14px] text-kh-dark truncate">{a.dienst.name}</div>
        <div className="text-xs font-semibold text-kh-muted mt-0.5">{aufgabeHinweis(a)} · <span className="lg:hidden">unten</span><span className="hidden lg:inline">rechts</span> bestätigen</div>
      </div>
      <span className="msym text-[20px] text-kh-muted lg:-rotate-90">arrow_downward</span>
    </a>
  )
}

// ─── 1. Valas Karte ─────────────────────────────────────────────────────────

function JetztDranKarte({ heute, plan, isPreview, onSeen }: {
  heute: string
  plan: Wochenplan
  isPreview: boolean
  onSeen: (id: string) => void
}) {
  const { stufen } = plan
  const satz = valaSatz(plan, heute)
  const titel = stufenTitel(heute)
  const reihen: Stufe[] = ['heute', 'bald', 'woche']

  return (
    <section className="home-glass glass-dicht relative overflow-hidden rounded-2xl p-5 shadow-[0_8px_16px_rgba(20,40,45,.10)]" style={{ background: 'linear-gradient(135deg, #FBF9F3 0%, #FEFEFC 100%)' }}>
      <div className="flex items-start gap-3 mb-4">
        <div className="relative w-14 h-14 rounded-2xl overflow-hidden flex-shrink-0 ring-2 ring-white shadow-[0_4px_12px_rgba(20,40,45,.15)] bg-[#E0F0EE]">
          <Image src={VALA} alt="Vala" fill sizes="56px" className="object-cover object-top" />
        </div>
        <div className="min-w-0 pt-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-kh-muted">Vala sagt</p>
          <h2 className="font-extrabold text-[17px] text-kh-dark leading-snug">{satz.titel}</h2>
          <p className="text-[13px] text-kh-muted font-medium mt-0.5">{satz.text}</p>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {reihen.map(s => stufen[s].length > 0 && (
          <div key={s}>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2 h-2 rounded-full" style={{ background: STUFE_FARBE[s] }} />
              <h3 className="text-[12.5px] font-extrabold" style={{ color: STUFE_FARBE[s] }}>{titel[s]}</h3>
              <span className="text-[11px] font-bold text-kh-muted">
                {stufen[s].filter(istOffen).length} offen
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {stufen[s].map(a => {
                switch (a.art) {
                  case 'hue': return <HueZeile key={a.key} a={a} isPreview={isPreview} />
                  case 'erinnerung': return <ErinnerungZeile key={a.key} a={a} onSeen={onSeen} />
                  case 'schularbeit': return <PruefungZeile key={a.key} a={a} />
                  case 'dienst': return <DienstZeile key={a.key} a={a} />
                }
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex justify-end">
        <Link href="/hausaufgaben" className="text-sm font-semibold text-kh-teal hover:underline">Alle Hausübungen</Link>
      </div>
    </section>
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
      <span className="msym text-[15px] flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>backpack</span>
      <span className="truncate">{r.title}</span>
    </div>
  )
}

function HueChip({ h }: { h: WocheHue }) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold min-w-0 bg-white" style={{ color: h.done ? '#7C8A89' : '#15363F' }}>
      <span className="w-5 h-5 rounded-[6px] flex items-center justify-center text-[9.5px] font-extrabold text-white flex-shrink-0" style={{ background: h.subject_color }}>{h.subject_short}</span>
      <span className="truncate" style={{ textDecoration: h.done ? 'line-through' : 'none' }}>{h.title}</span>
      {h.done && <span className="msym text-[15px] text-kh-green flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>}
    </div>
  )
}

function WochenKarte({ tage, fortschritt }: { tage: Wochenplan['tage']; fortschritt: { erledigt: number; gesamt: number } }) {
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

      <div className="flex flex-col gap-2">
        {tage.map(t => {
          const leer = t.hue.length + t.termine.length + t.erinnerungen.length === 0
          const [wt, dm] = tagKurz(t.datum).split(',').map(x => x.trim())
          return (
            <div
              key={t.datum}
              className={`flex gap-2 rounded-xl px-3 ${leer ? 'py-1.5 items-center' : 'py-2'} ${t.istHeute ? 'bg-kh-teal/[.07] ring-1 ring-kh-teal/20' : 'bg-[#FAF8F3]'}`}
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
                    {t.hue.map(x => <HueChip key={`h-${x.id}`} h={x} />)}
                  </div>
                )}
            </div>
          )
        })}
      </div>
      {tage.some(t => t.hue.length > 0) && (
        <p className="mt-2 text-[11.5px] text-kh-muted font-medium">HÜ: erledigen bis zum Abend davor.</p>
      )}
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
    await supabase.from('reminder_views').upsert({ reminder_id: id, student_id: userId })
    router.refresh()
  }

  const plan = useMemo(() => planeWoche({
    ...eingabe,
    heute,
    erinnerungen: eingabe.erinnerungen.map(r => ({ ...r, seen: gesehen.has(r.id) })),
  }), [eingabe, heute, gesehen])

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
            <JetztDranKarte heute={heute} plan={plan} isPreview={isPreview} onSeen={markSeen} />
          </AnimateIn>
          <AnimateIn delay={60}>
            <WochenKarte tage={plan.tage} fortschritt={plan.hueImFenster} />
          </AnimateIn>
        </div>

        <div className="relative min-w-0">
          <div className="home-glass-panel flex flex-col gap-5 lg:bg-[#EDE9DF] lg:rounded-2xl lg:p-5 lg:sticky lg:top-7">
            {myDuties.length > 0 && (
              <AnimateIn delay={100}>
                <div id="dienst" className="scroll-mt-24">
                  <DutyModule duties={myDuties} confirmableUntil={dutyConfirmableUntil} preview={isPreview} />
                </div>
              </AnimateIn>
            )}
            <AnimateIn delay={130}>
              <SpaeterKarte termine={plan.spaeter.termine} erinnerungen={plan.spaeter.erinnerungen} />
            </AnimateIn>
          </div>
        </div>
      </div>
    </>
  )
}
