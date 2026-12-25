'use client'

/**
 * Gemeinsame Bausteine von „Meine Woche“ (Kind) und der Eltern-Woche:
 * Wochen-Karte mit Dienst-Leiste, Chips, „Danach“. Eine Quelle, damit die
 * beiden Ansichten nicht auseinanderlaufen.
 */

import { melde } from '@/components/ui/Meldungen'
import { pruefe, fehlertext } from '@/lib/meldung'
import { useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { eventCategoryMeta } from '@/lib/eventCategories'
import type { MyDuty } from '@/components/home/DutyModule'
import { toggleDutyCompletion } from '@/app/actions/toggleDutyCompletion'
import { dutyIcon } from '@/lib/dutyIcon'
import { istPruefung, type Wochenplan, type WocheErinnerung, type WocheTermin, type WocheHue } from '@/lib/woche'

export function tagKurz(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'numeric' })
}

export function tagLang(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' })
}


// ─── Dienst als schmale Leiste in der Wochen-Karte ───────────────────────────
// Bewusst unaufdringlich: wichtig, aber nicht dringend. Fünf kleine Punkte
// Mo–Fr, antippbar bis heute (auch vergessene Tage nachtragen), dieselbe
// Server-Aktion wie die große Dienst-Karte (toggleDutyCompletion).

const WT = ['Mo', 'Di', 'Mi', 'Do', 'Fr']

export function DienstLeiste({ duty, confirmableUntil, isPreview, nurLesen = false }: { duty: MyDuty; confirmableUntil: number; isPreview: boolean; nurLesen?: boolean }) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [done, setDone] = useState(() => new Set(duty.doneWeekdays))
  // Mehrere Tage schnell hintereinander abhaken: kein globales Sperren mehr.
  // Jeder Tag speichert für sich; nur derselbe Tag wartet auf sein Ergebnis.
  // Neu geladen wird erst, wenn alle laufenden Speicherungen fertig sind.
  const laufend = useRef(new Set<number>())

  async function toggle(wd: number) {
    if (nurLesen || wd > confirmableUntil || duty.frei?.includes(wd) || laufend.current.has(wd)) return
    const will = !done.has(wd)
    setDone(prev => { const n = new Set(prev); if (will) n.add(wd); else n.delete(wd); return n })
    if (isPreview) return
    laufend.current.add(wd)
    try {
      pruefe(await toggleDutyCompletion(duty.id, wd, will))
    } catch (e) {
      setDone(prev => { const n = new Set(prev); if (will) n.delete(wd); else n.add(wd); return n })
      melde(fehlertext(e, 'Speichern fehlgeschlagen. Bitte noch einmal versuchen.'))
    } finally {
      laufend.current.delete(wd)
      if (laufend.current.size === 0) startTransition(() => router.refresh())
    }
  }

  const partner = duty.partners.map(p => p.full_name.split(' ')[0]).join(', ')
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-xl bg-[#EEF0FA] px-3 py-2 mb-2">
      <span className="msym text-[18px] text-[#5965B8] flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>{dutyIcon(duty.name)}</span>
      {/* Lange Dienstnamen („Boden säubern“) nicht abschneiden: wird es zu
          eng, rutschen die Tage in eine eigene Zeile. */}
      <div className="flex-1 min-w-[8.5rem]">
        <div className="text-[13px] font-bold text-kh-dark leading-snug">Dienst: {duty.name}</div>
        {partner && <div className="text-[11px] font-semibold text-kh-muted truncate">mit {partner}</div>}
      </div>
      <div className="flex gap-1 flex-shrink-0 ml-auto" role="group" aria-label="Dienst bestätigen">
        {WT.map((label, i) => {
          const wd = i + 1
          const isDone = done.has(wd)
          const frei = duty.frei?.includes(wd) ?? false
          const locked = wd > confirmableUntil || frei
          const today = wd === confirmableUntil
          return (
            <button
              key={wd}
              onClick={() => toggle(wd)}
              disabled={locked || nurLesen}
              aria-label={`${label}: ${isDone ? 'erledigt' : frei ? 'schulfrei' : 'nicht bestätigt'}`}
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

export function TerminChip({ t, umbruch = false }: { t: WocheTermin; umbruch?: boolean }) {
  const meta = eventCategoryMeta(t.category)
  const pruefung = istPruefung(t)
  return (
    <div
      className={`flex ${umbruch ? 'items-start leading-snug' : 'items-center'} gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold min-w-0 ${pruefung ? 'ring-1' : ''}`}
      style={{ background: `${meta.color}14`, color: meta.color, ...(pruefung ? { ['--tw-ring-color' as string]: `${meta.color}55` } : {}) }}
    >
      <span className="msym text-[15px] flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>{meta.icon}</span>
      <span className={umbruch ? 'line-clamp-2' : 'truncate'}>{t.title}</span>
      {!t.all_day && t.start_time && <span className="text-[11px] opacity-80 flex-shrink-0">{t.start_time.slice(0, 5)}</span>}
    </div>
  )
}

export function ErinnerungChip({ r, umbruch = false }: { r: WocheErinnerung; umbruch?: boolean }) {
  return (
    <div className={`flex ${umbruch ? 'items-start leading-snug' : 'items-center'} gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold min-w-0 bg-[#F8ECD6] text-[#9A6716]`}>
      <span className="msym text-[15px] flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>push_pin</span>
      <span className={umbruch ? 'line-clamp-2' : 'truncate'}>{r.title}</span>
    </div>
  )
}

export function HueChip({ h }: { h: WocheHue }) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold min-w-0 bg-white" style={{ color: h.done ? '#7C8A89' : '#15363F' }}>
      <span className="w-5 h-5 rounded-[6px] flex items-center justify-center text-[9.5px] font-extrabold text-white flex-shrink-0" style={{ background: h.subject_color }}>{h.subject_short}</span>
      <span className="truncate" style={{ textDecoration: h.done ? 'line-through' : 'none' }}>{h.title}</span>
      <span className="text-[11px] font-semibold text-kh-muted flex-shrink-0">für {tagKurz(h.due).split(',')[0]}</span>
      {h.done && <span className="msym text-[15px] text-kh-green flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>}
    </div>
  )
}

export function WochenKarte({ tage, duties, confirmableUntil, isPreview, titel = 'Meine Woche', dienstNurLesen = false, heuteHue, danach }: {
  tage: Wochenplan['tage']
  duties: MyDuty[]
  confirmableUntil: number
  isPreview: boolean
  /** Überschrift: „Meine Woche“ (Kind) oder „Leos Woche“ (Eltern). */
  titel?: string
  /** Eltern sehen den Dienst, bestätigen kann ihn nur das Kind. */
  dienstNurLesen?: boolean
  /** Eigene Darstellung der HÜ in der Heute-Kachel (Kind: Verweis auf Vala). */
  heuteHue?: (hue: WocheHue[]) => React.ReactNode
  /** Handy: „Danach“ als zweiter Reiter in dieser Karte statt eigener Karte.
   *  Am Desktop bleibt „Danach“ eine eigene Karte in der rechten Spalte. */
  danach?: { termine: WocheTermin[]; erinnerungen: WocheErinnerung[] }
}) {
  const [ansicht, setAnsicht] = useState<'woche' | 'danach'>('woche')
  const zeigDanach = !!danach && ansicht === 'danach'
  return (
    <section className="home-glass relative overflow-hidden rounded-2xl p-5 shadow-[0_8px_16px_rgba(20,40,45,.10)]" style={{ background: 'linear-gradient(135deg, #FBF9F3 0%, #FEFEFC 100%)' }}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="flex items-center gap-2 font-extrabold text-base text-kh-dark">
          <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>view_week</span>
          {titel}
        </h2>
      </div>

      {danach && (
        <div className="seg flex mb-3 lg:hidden">
          {([['woche', 'Diese Woche'], ['danach', 'Danach']] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setAnsicht(k)}
              className={`flex-1 py-1.5 text-[12px] font-bold transition-all tap-sm ${ansicht === k ? 'seg-an' : ''}`}>{l}</button>
          ))}
        </div>
      )}

      {zeigDanach ? <div className="lg:hidden"><SpaeterInhalt termine={danach!.termine} erinnerungen={danach!.erinnerungen} /></div> : null}
      <div className={zeigDanach ? 'hidden lg:block' : ''}>
      {duties.filter(d => d.frei?.length !== 5).map(d => <DienstLeiste key={d.id} duty={d} confirmableUntil={confirmableUntil} isPreview={isPreview} nurLesen={dienstNurLesen} />)}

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
                ? <span className="text-[12px] text-kh-muted/70 font-medium">nichts eingetragen</span>
                : (
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    {t.termine.map(x => <TerminChip key={`t-${x.id}`} t={x} />)}
                    {t.erinnerungen.map(x => <ErinnerungChip key={`e-${x.id}`} r={x} />)}
                    {t.istHeute && t.hue.length > 0 && heuteHue
                      ? heuteHue(t.hue)
                      : t.hue.map(x => <HueChip key={`h-${x.id}`} h={x} />)}
                  </div>
                )}
            </div>
          )
        })}
      </div>
      </div>
    </section>
  )
}

// ─── 4. Später: Termine und Erinnerungen getrennt ───────────────────────────

export function SpaeterKarte({ termine, erinnerungen }: { termine: WocheTermin[]; erinnerungen: WocheErinnerung[] }) {
  return (
    <section className="home-glass relative overflow-hidden rounded-2xl p-5 shadow-[0_8px_16px_rgba(20,40,45,.10)]" style={{ background: 'linear-gradient(135deg, #FBF9F3 0%, #FEFEFC 100%)' }}>
      <h2 className="flex items-center gap-2 font-extrabold text-base text-kh-dark mb-3">
        <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>upcoming</span>
        Danach
      </h2>
      <SpaeterInhalt termine={termine} erinnerungen={erinnerungen} />
    </section>
  )
}

export function SpaeterInhalt({ termine, erinnerungen }: { termine: WocheTermin[]; erinnerungen: WocheErinnerung[] }) {
  return (
    <>
      <div className="flex items-center justify-between mb-1.5">
        <h3 className="text-[12.5px] font-extrabold text-kh-muted">Termine</h3>
        <Link href="/termine" className="text-[12px] font-semibold text-kh-teal hover:underline active:opacity-60">Alle</Link>
      </div>
      {termine.length === 0
        ? <p className="text-[12.5px] text-kh-muted/80 font-medium mb-4">Keine weiteren Termine.</p>
        : (
          <ul className="flex flex-col gap-1.5 mb-4">
            {termine.map(t => (
              <li key={t.id} className="flex items-center gap-2 min-w-0">
                <span className="text-[11.5px] font-bold text-kh-muted w-[64px] flex-shrink-0">{tagKurz(t.start_date)}</span>
                <TerminChip t={t} umbruch />
              </li>
            ))}
          </ul>
        )}

      <div className="flex items-center justify-between mb-1.5">
        <h3 className="text-[12.5px] font-extrabold text-kh-muted">Erinnerungen</h3>
        <Link href="/erinnerungen" className="text-[12px] font-semibold text-kh-teal hover:underline active:opacity-60">Alle</Link>
      </div>
      {erinnerungen.length === 0
        ? <p className="text-[12.5px] text-kh-muted/80 font-medium">Keine weiteren Erinnerungen.</p>
        : (
          <ul className="flex flex-col gap-1.5">
            {erinnerungen.map(r => (
              <li key={r.id} className="flex items-center gap-2 min-w-0">
                <span className="text-[11.5px] font-bold text-kh-muted w-[64px] flex-shrink-0">{tagKurz(r.date)}</span>
                <ErinnerungChip r={r} umbruch />
              </li>
            ))}
          </ul>
        )}
    </>
  )
}

