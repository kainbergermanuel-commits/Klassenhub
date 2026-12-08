'use client'

/**
 * Die Flamme in „Meine Woche“: kleiner Chip im Kopf, beim Antippen die große
 * Flamme mit Stufe und Rekord. Regel: lib/flamme.ts.
 *
 * Gestaltung: vier Flammenschichten, die versetzt flackern; ab Stufe 3
 * steigen Funken; Stufe 5 hat einen blauen Kern. Schwach („glimmt“): kleiner,
 * gedämpfte Farben, langsameres Flackern, keine Funken. Bei neuer Stufe oder
 * wieder großer Flamme lodert sie einmal auf (pro Woche einmal pro Gerät).
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { STUFEN, flammeSatz, type Flamme } from '@/lib/flamme'

const FARBEN: Record<number, [string, string, string, string]> = {
  0: ['#B4B2A9', '#D3D1C7', '#E7E5DF', '#F4F3EF'],
  1: ['#D85A30', '#EF9F27', '#FAC775', '#FFF3D6'],
  2: ['#D85A30', '#EF9F27', '#FAC775', '#FFF3D6'],
  3: ['#E24B4A', '#EF9F27', '#FAC775', '#FFF8E8'],
  4: ['#C93D6A', '#E24B4A', '#EF9F27', '#FAC775'],
  5: ['#E24B4A', '#EF9F27', '#85B7EB', '#E6F1FB'],
}
const GEDAEMPFT: [string, string, string, string] = ['#9A8F80', '#BA7517', '#E3A04A', '#F3D49A']
const GROESSE = [0.5, 0.42, 0.6, 0.78, 0.92, 1]
const FUNKEN = [0, 0, 0, 3, 6, 9]

const PFADE = [
  'M50 5C62 30 80 45 80 68C80 88 66 100 50 100C34 100 20 88 20 68C20 45 38 30 50 5Z',
  'M50 30C58 47 70 56 70 73C70 89 61 99 50 99C39 99 30 89 30 73C30 56 42 47 50 30Z',
  'M50 52C55 63 61 69 61 80C61 92 56 99 50 99C44 99 39 92 39 80C39 69 45 63 50 52Z',
  'M50 70C53 77 55 81 55 87C55 95 53 99 50 99C47 99 45 95 45 87C45 81 47 77 50 70Z',
]

export function FlammenGrafik({ stufe, glimmt = false, size, funken = true, auflodern = false, symbol = false }: {
  stufe: number
  glimmt?: boolean
  size: number
  funken?: boolean
  auflodern?: boolean
  /** Als Symbol: immer volle Größe, eng beschnitten (die Größe der Stufe
   *  zeigt das Popup; im Kopf muss die Flamme lesbar bleiben). */
  symbol?: boolean
}) {
  const farben = glimmt ? GEDAEMPFT : FARBEN[stufe]
  const sc = symbol ? (glimmt ? 0.8 : 1) : glimmt ? Math.max(0.35, GROESSE[stufe] * 0.62) : GROESSE[stufe]
  const aus = stufe === 0
  // Feste Funkenpositionen (kein Math.random im Render: Hydration).
  const funkenListe = useMemo(() => Array.from({ length: funken && !glimmt ? FUNKEN[stufe] : 0 }, (_, i) => ({
    x: 50 + (((i * 37) % 44) - 22) * sc,
    y: 100 - 60 * sc - ((i * 13) % 10),
    r: 1 + ((i * 7) % 14) / 10,
    delay: -((i * 0.47) % 1.8),
    dauer: 1.4 + ((i * 0.31) % 1),
  })), [funken, glimmt, stufe, sc])

  return (
    <svg viewBox={symbol ? '14 2 72 100' : '0 -20 100 125'} width={symbol ? size * 0.72 : size} height={size} aria-hidden="true" className={`flamme ${glimmt ? 'flamme-glimmt' : ''} ${aus ? 'flamme-aus' : ''} ${auflodern ? 'flamme-auflodern' : ''}`}>
      <g transform={`translate(${50 - 50 * sc} ${100 - 100 * sc}) scale(${sc})`}>
        {PFADE.map((d, i) => (
          <path key={i} d={d} fill={farben[i]} className={`flamme-schicht flamme-schicht-${i}`} />
        ))}
      </g>
      {funkenListe.map((f, i) => (
        <circle
          key={i}
          cx={f.x.toFixed(1)} cy={f.y.toFixed(1)} r={f.r.toFixed(1)}
          fill={i % 2 ? '#FAC775' : '#EF9F27'}
          className="flamme-funke"
          style={{ animationDelay: `${f.delay.toFixed(2)}s`, animationDuration: `${f.dauer.toFixed(2)}s` }}
        />
      ))}
    </svg>
  )
}

function Regel({ bild, titel, children }: { bild: React.ReactNode; titel: string; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="w-8 h-8 rounded-[10px] bg-white ring-1 ring-inset ring-[#7C8A89]/15 flex items-center justify-center flex-shrink-0">{bild}</span>
      <p className="text-[13px] font-medium text-kh-dark/80 leading-snug">
        <span className="font-extrabold text-kh-dark">{titel}. </span>{children}
      </p>
    </li>
  )
}

function chipText(f: Flamme): string {
  if (f.zustand === 'aus') return f.laengste > 0 ? 'Neu entzünden' : 'Erster Funke'
  const w = `${f.wochen} ${f.wochen === 1 ? 'Woche' : 'Wochen'}`
  return f.zustand === 'glimmt' ? `glimmt · ${w}` : w
}

export default function FlammenChip({ flamme, userId, kompakt = false }: {
  flamme: Flamme
  userId: string
  /** Handy: nur die Kachel mit Zahl-Badge, links neben der Begrüßung
   *  (rechts oben sitzt dort der Menüknopf). */
  kompakt?: boolean
}) {
  const [offen, setOffen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [auflodern, setAuflodern] = useState(false)
  const knopf = useRef<HTMLButtonElement>(null)
  const glimmt = flamme.zustand === 'glimmt'
  const feiern = flamme.neueStufe || flamme.wiederGross
  const letzte = flamme.verlauf[flamme.verlauf.length - 1]?.montag ?? ''

  useEffect(() => { setMounted(true) }, [])

  // Einmal pro abgeschlossener Woche und Gerät auflodern lassen.
  useEffect(() => {
    if (!feiern) return
    // Die Seite hat zwei Instanzen (Handy/Desktop); nur die sichtbare feiert.
    if (!knopf.current || knopf.current.offsetParent === null) return
    const key = `meine-woche:flamme-gefeiert:${userId}`
    try {
      if (localStorage.getItem(key) === letzte) return
      localStorage.setItem(key, letzte)
    } catch { /* privater Modus */ }
    setAuflodern(true)
    const t = setTimeout(() => setAuflodern(false), 1600)
    return () => clearTimeout(t)
  }, [feiern, letzte, userId])

  useEffect(() => {
    if (!offen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOffen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [offen])

  const aus = flamme.zustand === 'aus'

  return (
    <>
      <button
        ref={knopf}
        onClick={() => setOffen(true)}
        aria-label={`Deine Flamme: ${chipText(flamme)}`}
        className={`tap flex items-center gap-2 flex-shrink-0 ${kompakt ? '' : '-my-1'}`}
      >
        <span
          className="relative w-11 h-11 rounded-2xl flex items-center justify-center backdrop-blur-md shadow-[0_6px_16px_rgba(20,40,45,.14)] ring-1 ring-inset"
          style={aus
            ? { background: 'rgba(255,255,255,.6)', ['--tw-ring-color' as string]: 'rgba(124,138,137,.25)' }
            : flamme.stufe === 5
              ? { background: 'linear-gradient(160deg, rgba(230,241,251,.92) 0%, rgba(255,244,226,.9) 100%)', ['--tw-ring-color' as string]: 'rgba(133,183,235,.55)' }
              : { background: 'linear-gradient(160deg, rgba(255,248,236,.92) 0%, rgba(255,228,196,.88) 100%)', ['--tw-ring-color' as string]: 'rgba(239,159,39,.45)' }}
        >
          <FlammenGrafik stufe={aus ? 0 : flamme.stufe} glimmt={glimmt} size={32} funken={false} auflodern={auflodern} symbol />
          {kompakt && !aus && (
            <span className={`absolute -bottom-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white ring-2 ring-white ${glimmt ? 'bg-[#BA7517]' : 'bg-[#D85A30]'}`}>{flamme.wochen}</span>
          )}
        </span>
        {kompakt ? null : aus ? (
          <span className="text-[12.5px] font-extrabold text-kh-muted leading-tight text-left">{chipText(flamme)}</span>
        ) : (
          <span className="flex flex-col items-start leading-none">
            <span className={`text-[20px] font-extrabold tracking-tight ${glimmt ? 'text-[#9A6716]' : 'text-[#B4501E]'}`}>{flamme.wochen}</span>
            <span className="text-[11px] font-bold text-kh-muted mt-0.5">{glimmt ? 'glimmt' : flamme.wochen === 1 ? 'Woche' : 'Wochen'}</span>
          </span>
        )}
      </button>

      {mounted && offen && createPortal(
        <div
          className="modal-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setOffen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Deine Flamme"
            className="modal-panel w-full sm:max-w-sm max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl text-center"
            onClick={e => e.stopPropagation()}
          >
            <div className="mx-auto w-[168px] h-[168px] rounded-full flex items-center justify-center" style={{ background: aus ? '#F4F3EF' : flamme.stufe === 5 ? 'radial-gradient(circle, #EAF2FB 0%, #FFF7EA 70%)' : 'radial-gradient(circle, #FFF1DA 0%, #FFF9F0 70%)' }}>
              <FlammenGrafik stufe={aus ? 0 : flamme.stufe} glimmt={glimmt} size={150} auflodern={auflodern} />
            </div>
            <h3 className="mt-3 font-extrabold text-[20px] text-kh-dark tracking-tight">
              {aus ? (flamme.laengste > 0 ? 'Ausgegangen' : 'Noch keine Flamme') : glimmt ? 'Glimmt' : STUFEN[flamme.stufe].name}
            </h3>
            {!aus && (
              <p className="text-[13px] font-bold text-kh-muted mt-0.5">
                seit {flamme.wochen} {flamme.wochen === 1 ? 'Woche' : 'Wochen'}{flamme.laengste > flamme.wochen ? ` · Rekord ${flamme.laengste}` : ''}
              </p>
            )}
            <p className="mt-3 text-[14px] font-medium text-kh-dark/85 leading-relaxed">{flammeSatz(flamme)}</p>

            {/* Stufenleiter: wo die Flamme steht, was als Nächstes kommt */}
            <div className="mt-5 flex items-end justify-between gap-1">
              {STUFEN.slice(1).map((s, i) => {
                const n = i + 1
                const erreicht = !aus && flamme.stufe >= n
                return (
                  <div key={s.name} className="flex-1 flex flex-col items-center gap-1">
                    <div className={erreicht ? '' : 'opacity-35 grayscale'}>
                      <FlammenGrafik stufe={n} size={34} funken={false} />
                    </div>
                    <span className={`text-[11px] leading-tight font-bold ${!aus && flamme.stufe === n ? 'text-[#B4501E]' : 'text-kh-muted'}`}>{s.name}</span>
                    <span className="text-[11px] font-semibold text-kh-muted/80">{s.ab}+</span>
                  </div>
                )
              })}
            </div>

            <div className="mt-5 text-left rounded-2xl bg-[#FAF8F3] ring-1 ring-inset ring-[#7C8A89]/20 p-3.5">
              <h4 className="text-[13px] font-extrabold text-kh-dark mb-2.5">So funktioniert deine Flamme</h4>
              <ul className="flex flex-col gap-2.5">
                <Regel bild={<FlammenGrafik stufe={3} size={26} funken={false} />} titel="Wachsen">
                  Mach in einer Woche <b>alle</b> deine HÜ. Am Montag zählt die Woche, und deine Flamme wird größer.
                </Regel>
                <Regel bild={<FlammenGrafik stufe={3} glimmt size={26} funken={false} />} titel="Glimmen">
                  Bleibt eine HÜ offen, glimmt sie nur noch. Schaffst du in der nächsten Woche alle, wird sie wieder groß.
                </Regel>
                <Regel bild={<FlammenGrafik stufe={0} size={26} funken={false} />} titel="Ausgehen">
                  Erst wenn zwei Wochen hintereinander etwas offen bleibt, geht sie aus. Dein Rekord bleibt, und du kannst neu anfangen.
                </Regel>
                <Regel bild={<span className="msym text-[20px] text-[#2E9C6E]" style={{ fontVariationSettings: "'FILL' 1" }}>beach_access</span>} titel="Pause">
                  Krank, Ferien oder eine Woche ohne HÜ? Dann wartet deine Flamme einfach. Sie verliert nichts.
                </Regel>
              </ul>
            </div>
            <button
              onClick={() => setOffen(false)}
              className="tap mt-5 w-full rounded-full gradient-teal px-4 py-2.5 text-[13.5px] font-bold text-white"
            >
              Alles klar
            </button>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
