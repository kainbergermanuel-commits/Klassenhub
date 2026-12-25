'use client'

/**
 * Die neue Flamme auf „Meine Woche“ (Regel: lib/flammeNeu.ts, Schalter:
 * lib/vorschau.ts neueFlamme).
 *
 * Leitidee: Ein Kind soll ohne Erklärung sehen, was sein Haken bewirkt.
 * Jede HÜ ist ein Holzscheit am Tag, an dem sie zu machen ist. Abgehakt
 * landet es im Feuer: das Scheit wird warm, das Feuer lodert kurz auf und
 * brennt für den Rest der Woche ein Stück höher. Am Montag zeigt die Karte
 * einmal, was aus der letzten Woche geworden ist.
 *
 * Bewusst nicht: Rangliste, Preise, tägliche Serien, Vorwürfe.
 */

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import Fenster from '@/components/ui/Fenster'
import { STUFEN, stufeFuer } from '@/lib/flamme'
import {
  zaehle, feuerSatz, rueckblickSatz, groesse, bisNaechsteStufe,
  type Feuer, type Holz, type Rueckblick,
} from '@/lib/flammeNeu'
import { FARBEN, PFADE, FlammenGrafik } from './Flamme'

// ─── Gemeinsamer Stand: Haken in Valas Karte ↔ Feuer ────────────────────────

interface FeuerStand {
  feuer: Feuer
  /** Zuletzt hineingelegtes Scheit; `n` zählt hoch, damit es jedes Mal feiert. */
  impuls: { id: string; n: number } | null
  melde: (id: string, done: boolean, still?: boolean) => void
  holzText: (id: string) => string | null
  ansicht: ReturnType<typeof useAnsicht>
}
const Kontext = createContext<FeuerStand | null>(null)
export const useFeuer = () => useContext(Kontext)

export function FeuerProvider({ feuer: vomServer, heute, userId, children }: { feuer: Feuer; heute: string; userId: string; children: React.ReactNode }) {
  // Haken, die der Server noch nicht zurückgemeldet hat.
  const [lokal, setLokal] = useState<Record<string, boolean>>({})
  const [impuls, setImpuls] = useState<FeuerStand['impuls']>(null)

  useEffect(() => {
    const drin = new Map([...vomServer.woche.holz, ...vomServer.vorrat].map(h => [h.id, h.status === 'drin']))
    setLokal(alt => {
      const rest = Object.entries(alt).filter(([id, done]) => drin.get(id) !== done)
      return rest.length === Object.keys(alt).length ? alt : Object.fromEntries(rest)
    })
  }, [vomServer])

  const feuer = useMemo<Feuer>(() => {
    const mit = (h: Holz): Holz => h.id in lokal ? { ...h, status: lokal[h.id] ? 'drin' : 'offen' } : h
    return { ...vomServer, woche: { ...vomServer.woche, holz: vomServer.woche.holz.map(mit) }, vorrat: vomServer.vorrat.map(mit) }
  }, [vomServer, lokal])

  const melde = useCallback((id: string, done: boolean, still = false) => {
    // `still` = Speichern gescheitert: Vormerkung ganz weg, dann gilt wieder der
    // Server. Bliebe sie stehen, überdeckte sie spätere echte Haken.
    if (still) {
      setLokal(alt => { const neu = { ...alt }; delete neu[id]; return neu })
      return
    }
    setLokal(alt => ({ ...alt, [id]: done }))
    if (done) setImpuls(alt => ({ id, n: (alt?.n ?? 0) + 1 }))
  }, [])

  const ansicht = useAnsicht(feuer, impuls, heute, userId)

  const wert: FeuerStand = {
    feuer, impuls, melde, ansicht,
    holzText: id => {
      if (feuer.vorrat.some(h => h.id === id)) return 'Holz für nächste Woche liegt bereit'
      if (!feuer.woche.holz.some(h => h.id === id)) return null
      const z = zaehle(feuer.woche.holz)
      return z.drin === z.gesamt ? 'Alles Holz ist im Feuer!' : `Holz im Feuer: ${z.drin} von ${z.gesamt}`
    },
  }

  return <Kontext.Provider value={wert}>{children}</Kontext.Provider>
}

// ─── Die Feuerstelle ────────────────────────────────────────────────────────

/** Kräftiger als im alten Chip: „Feuer“ ist rot, „Blaues Feuer“ wirklich blau. */
type Farben = [string, string, string, string]
const FEUERFARBEN: Record<number, Farben> = {
  ...FARBEN,
  4: ['#D2352B', '#F0702A', '#FFB43C', '#FFF0B8'],
  5: ['#2F62D0', '#5B9BF2', '#A9D6FF', '#FFFFFF'],
}

/** Scheite in der Feuerstelle: Mitte, Drehung. Reihenfolge = Reihenfolge des Hineinlegens. */
const SCHEITE: [number, number, number][] = [
  [70, 106, -14], [70, 105, 15], [62, 101, -34], [78, 101, 33], [70, 99, 4], [70, 108, 0],
]

function FeuerSzene({ wochen, drin, gesamt, waechst = true, nah = false, lodern = 0, className = '' }: {
  wochen: number
  drin: number
  gesamt: number
  /** Kann diese Woche noch voll werden (nichts verpasst)? */
  waechst?: boolean
  /** Enger Ausschnitt für die kleine Kachel. */
  nah?: boolean
  /** Zähler: jede Änderung lässt die Flamme einmal auflodern. */
  lodern?: number
  className?: string
}) {
  const id = useId().replace(/:/g, '')
  const anteil = gesamt ? drin / gesamt : 0
  // Noch nie gebrannt: ab der ersten HÜ glimmt es, ab der Hälfte züngelt der Funke.
  const brennt = wochen > 0 || anteil >= .5
  const stufe = Math.max(1, stufeFuer(wochen))
  // Unter der Woche wächst sie auf die Größe zu, die sie nach einer vollen
  // Woche am Montag hat. So springt sie am Montag nie zurück. Ist schon etwas
  // verpasst, bleibt die Größe ehrlich stehen und nur das Licht nimmt zu.
  const jetzt = wochen > 0 ? groesse(wochen) : .3
  const k = brennt ? jetzt + (groesse(wochen + 1) - jetzt) * (wochen > 0 && !waechst ? 0 : anteil) : 0
  const farben = FEUERFARBEN[stufe]
  const funken = !brennt ? 0 : Math.min(8, Math.round(anteil * 5) + Math.max(0, stufe - 2))
  const scheite = SCHEITE.slice(0, Math.max(2, Math.min(SCHEITE.length, drin + 1)))
  const spitze = 104 - 95 * k

  return (
    <svg viewBox={nah ? '15 11 110 110' : '0 0 140 130'} preserveAspectRatio="xMidYMax meet" aria-hidden="true" className={`overflow-visible ${className}`}>
      <defs>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2B4468" /><stop offset=".5" stopColor="#5F6E98" /><stop offset=".8" stopColor="#E3A98B" />
        </linearGradient>
        <radialGradient id={`${id}l`}>
          <stop offset="0" stopColor={stufe === 5 ? '#BFDCFF' : '#FFD58A'} stopOpacity=".95" /><stop offset=".45" stopColor={stufe === 5 ? '#6FA6FF' : '#FFB458'} stopOpacity=".4" /><stop offset="1" stopColor={stufe === 5 ? '#6FA6FF' : '#FFB458'} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#A56B3F" /><stop offset="1" stopColor="#6B4026" />
        </linearGradient>
      </defs>
      <rect x="-120" y="-40" width="380" height="170" fill={`url(#${id}h)`} />
      {[[16, 14], [38, 26], [104, 12], [124, 30], [88, 22], [54, 10]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 2 ? .8 : 1.2} fill="#fff" opacity=".8" />)}
      <path d="M-120 96 L-92 58 L-62 84 L-30 52 L-6 82 L18 44 L46 80 L66 64 L92 84 L120 48 L148 82 L176 54 L204 80 L232 50 L260 96Z" fill="#33486E" />
      <path d="M18 44 L27.3 56 L21 54 L16 60 L10.4 56Z M120 48 L130.7 61 L123 58.5 L117 65 L109.9 61Z M-30 52 L-21 63 L-28 61 L-33 66 L-38 60Z M176 54 L185 64 L178 62 L172 68 L168 62Z" fill="#EAF1F8" />
      <path d="M-120 96 Q-10 84 40 91 T150 88 T260 94 V130 H-120Z" fill="#34557A" />
      <path d="M-120 101 Q30 92 70 96 T260 100 V130 H-120Z" fill="#DCE8F1" />

      {/* Schein: im Himmel und am Boden, heller mit jedem Scheit */}
      <circle cx="70" cy="82" r="58" fill={`url(#${id}l)`} className="feuer-licht" opacity={brennt ? .3 + .65 * anteil : drin > 0 ? .3 : 0} />
      <ellipse cx="70" cy="112" rx={42 + 16 * anteil} ry="11" fill={stufe === 5 ? '#9CC4FF' : '#FFC477'} className="feuer-licht" opacity={brennt ? .25 + .6 * anteil : drin > 0 ? .22 : 0} />

      {/* Steinkreis hinten */}
      {[[50, 104, 6], [60, 101, 5], [70, 100, 5], [80, 101, 5], [90, 104, 6]].map(([x, y, r], i) => <ellipse key={i} cx={x} cy={y} rx={r} ry={r * .7} fill="#77818F" />)}

      {scheite.map(([x, y, w], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${w})`}>
          <g className={i > 1 ? 'holz-rein' : undefined}>
            <rect x="-17" y="-3.6" width="34" height="7.2" rx="3.4" fill={`url(#${id}b)`} />
            <ellipse cx="15.4" cy="0" rx="2.4" ry="3.5" fill="#EBC79A" /><ellipse cx="15.4" cy="0" rx="1.1" ry="1.8" fill="none" stroke="#B98A5C" strokeWidth=".6" />
          </g>
        </g>
      ))}
      {!brennt && drin > 0 && <ellipse cx="70" cy="104" rx="11" ry="3.4" fill="#FF8A3C" opacity=".85" />}

      <g className="feuer-groesse" style={{ transform: `translate(70px, 107px) scale(${k.toFixed(3)}) translate(-50px, -100px)` }}>
        <g key={lodern} className={lodern ? 'feuer-lodern' : undefined}>
          {PFADE.map((d, i) => <path key={i} d={d} fill={farben[i]} className={`flamme-schicht flamme-schicht-${i}`} />)}
        </g>
      </g>
      {Array.from({ length: funken }, (_, i) => (
        <circle key={i} cx={70 + (((i * 37) % 44) - 22) * k} cy={(spitze + 30 * k + ((i * 13) % 12)).toFixed(1)} r={(.9 + ((i * 7) % 10) / 10).toFixed(1)}
          fill={stufe === 5 ? (i % 2 ? '#CFE6FF' : '#8FC0FF') : i % 2 ? '#FFD78F' : '#FFB04A'} className="flamme-funke"
          style={{ animationDelay: `${-((i * .47) % 1.8).toFixed(2)}s`, animationDuration: `${(1.5 + ((i * .31) % 1)).toFixed(2)}s` }} />
      ))}

      {/* Steinkreis vorne */}
      {[[46, 110, 6], [55, 114, 6.5], [66, 116, 6.5], [77, 116, 6.5], [87, 113, 6.5], [95, 109, 6]].map(([x, y, r], i) => (
        <g key={i}><ellipse cx={x} cy={y} rx={r} ry={r * .72} fill="#8E98A6" /><ellipse cx={x - 1} cy={y - 1.6} rx={r * .6} ry={r * .28} fill="#fff" opacity=".4" /></g>
      ))}
    </svg>
  )
}

// ─── Holz der Woche, Tag für Tag ────────────────────────────────────────────

const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr']
const TAGE_LANG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag']
const STATUS_WORT = { drin: 'im Feuer', offen: 'noch offen', verpasst: 'offen geblieben' } as const

function Scheit({ h, frisch }: { h: Holz; frisch: boolean }) {
  return (
    <span
      className={`h-6 w-full max-w-[64px] rounded-full flex items-center justify-center text-[11.5px] font-extrabold leading-none overflow-hidden ${frisch ? 'holz-rein' : ''}`}
      style={h.status === 'drin'
        ? { background: 'linear-gradient(180deg, #FFD08A 0%, #F39A4A 100%)', color: '#4A1F06', boxShadow: '0 2px 7px rgba(214,96,30,.38)' }
        : h.status === 'offen'
          ? { border: '1.75px dashed #A98A6B', color: '#735438', background: 'rgba(255,255,255,.55)' }
          : { background: 'rgba(124,138,137,.2)', color: '#5C6A69' }}
    >
      <span className="truncate px-1 leading-[1.3]">{h.kurz}</span>
    </span>
  )
}

function HolzDerWoche({ heute, holz, frischId }: { heute: string; holz: Holz[]; frischId: string | null }) {
  const tagIndex = (iso: string) => (new Date(`${iso}T00:00:00`).getDay() + 6) % 7
  const heuteIndex = tagIndex(heute)
  return (
    <ul className="grid grid-cols-5 gap-1.5 items-end">
      {TAGE.map((t, i) => {
        const liste = holz.filter(h => tagIndex(h.tag) === i)
        return (
          <li key={t} className="flex flex-col items-center gap-1 min-w-0" aria-label={`${TAGE_LANG[i]}: ${liste.length ? liste.map(h => `${h.kurz} ${STATUS_WORT[h.status]}`).join(', ') : 'keine HÜ'}`}>
            {liste.length === 0
              ? <span className="h-6 flex items-center"><span className="w-1.5 h-1.5 rounded-full bg-[#7C8A89]/35" /></span>
              : liste.map(h => <Scheit key={`${h.id}-${h.status}`} h={h} frisch={h.id === frischId && h.status === 'drin'} />)}
            <span className={`text-[12px] font-bold leading-none px-2 py-1 rounded-full ${i === heuteIndex ? 'bg-[#0B6E68] text-white' : 'text-kh-dark/65'}`}>{t}</span>
          </li>
        )
      })}
    </ul>
  )
}

// ─── Anzeige ────────────────────────────────────────────────────────────────

/** Was gerade zu sehen ist. Sitzt im Provider, weil es zwei Ansichten gibt
 *  (Handy: Zeile, Computer: Karte rechts) und beide dasselbe zeigen müssen. */
function useAnsicht(feuer: Feuer, impuls: FeuerStand['impuls'], heute: string, userId: string) {
  const z = zaehle(feuer.woche.holz)
  const vorrat = feuer.vorrat.filter(h => h.status === 'drin').length
  const letzte = feuer.verlauf[feuer.verlauf.length - 1] ?? null
  const [bereit, setBereit] = useState(false)
  // Montagsmoment: `rueck` zeigt die Karte so lange, bis das Kind weitertippt
  // oder der Tag vorbei ist. Die Flamme startet dabei in der alten Größe.
  const [rueck, setRueck] = useState<Rueckblick | null>(null)
  const [wochen, setWochen] = useState(feuer.wochen)
  const [extra, setExtra] = useState(0)

  const rueckKey = `feuer:rueckblick:${userId}`
  const holzKey = `feuer:holz:${userId}`
  const drinGesamt = z.drin + vorrat

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    try {
      const [montag, tag] = (localStorage.getItem(rueckKey) ?? '|').split('|')
      if (letzte && (montag !== letzte.montag || tag === heute)) {
        setRueck(letzte)
        if (montag !== letzte.montag) {
          localStorage.setItem(rueckKey, `${letzte.montag}|${heute}`)
          setWochen(letzte.vorher)
          t = setTimeout(() => { setWochen(letzte.nachher); if (letzte.nachher > letzte.vorher) setExtra(n => n + 1) }, 900)
        }
      } else {
        // Auf der Seite „Hausübungen“ abgehakt: das Feuer holt es hier nach.
        const [m, n] = (localStorage.getItem(holzKey) ?? '|0').split('|')
        if (m === feuer.woche.montag && drinGesamt > Number(n)) t = setTimeout(() => setExtra(x => x + 1), 700)
      }
    } catch { /* privater Modus */ }
    setBereit(true)
    return () => clearTimeout(t)
    // Nur beim Öffnen der Seite.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    try { localStorage.setItem(holzKey, `${feuer.woche.montag}|${drinGesamt}`) } catch { /* privater Modus */ }
  }, [holzKey, feuer.woche.montag, drinGesamt])

  const letzterMontag = letzte?.montag
  const weiter = useCallback(() => {
    setRueck(null)
    try { if (letzterMontag) localStorage.setItem(rueckKey, `${letzterMontag}|gesehen`) } catch { /* privater Modus */ }
  }, [letzterMontag, rueckKey])
  // Ein neuer Haken ist wichtiger als der Rückblick.
  useEffect(() => { if (impuls) { weiter(); setWochen(feuer.wochen) } }, [impuls, feuer.wochen, weiter])
  // Bleibt die Seite über den Montag offen, zieht die Größe mit.
  const stand = useRef(feuer.wochen)
  useEffect(() => {
    if (stand.current === feuer.wochen) return
    stand.current = feuer.wochen
    setWochen(feuer.wochen)
  }, [feuer.wochen])

  return {
    z, vorrat, bereit, wochen, weiter, heute,
    rueck: !!rueck,
    satz: (rueck && rueckblickSatz(feuer.verlauf, feuer.woche.montag)) || feuerSatz(z, feuer.wochen, feuer.woche.montag),
    lodern: (impuls?.n ?? 0) + extra,
  }
}

function vorratSatz(n: number): string {
  return `Vorgearbeitet: ${n === 1 ? '1 Stück Holz liegt' : `${n} Stück Holz liegen`} schon für später bereit.`
}

/** Handy und Tablet: bewusst nur eine schmale Zeile. Die Hausübungen sind die
 *  Hauptsache, Tage, Stufen und Regel kommen erst beim Antippen (Manuel 25.12.). */
export function FeuerZeile() {
  const { feuer, ansicht: { z, bereit, wochen, weiter, heute, rueck, satz, lodern } } = useFeuer()!
  const [offen, setOffen] = useState<PopupStand>(null)
  // In der Zeile nur das Ergebnis, der Rest steht im Popup.
  const zeile = rueck ? satz.text.match(/^.*?HÜ\./)?.[0] ?? satz.text : null

  return (
    <section aria-label="Deine Flamme">
      <button type="button" onClick={() => { setOffen({ rueck: rueck ? satz : null }); if (rueck) weiter() }} className="home-glass glass-dicht tap w-full flex items-center gap-3 rounded-2xl p-2 pr-3 text-left bg-white/80 shadow-[0_4px_12px_rgba(20,40,45,.07)]">
        <span className="relative w-[52px] h-[52px] flex-shrink-0 rounded-xl overflow-hidden">
          <FeuerSzene nah wochen={wochen} drin={z.drin} gesamt={z.gesamt} waechst={z.verpasst === 0} lodern={lodern} className="absolute inset-0 w-full h-full" />
        </span>
        <span aria-live="polite" className={`flex-1 min-w-0 transition-opacity duration-200 ${bereit ? '' : 'opacity-0'}`}>
          <span className="block font-bold text-[14.5px] text-kh-dark leading-snug">{satz.titel}</span>
          {zeile ? (
            <span className="block text-[12.5px] font-medium text-kh-dark/75 mt-0.5">{zeile}</span>
          ) : z.gesamt > 0 && (
            <span className="flex items-center gap-2 mt-1">
              <span aria-hidden className="flex gap-[3px]">
                {[...feuer.woche.holz].sort((a, b) => Number(b.status === 'drin') - Number(a.status === 'drin')).map((h, n) => (
                  <span key={n} className="w-[7px] h-3.5 rounded-full transition-colors duration-500" style={h.status === 'drin' ? { background: 'linear-gradient(180deg, #F3A24C, #C75B22)' } : h.status === 'offen' ? { boxShadow: 'inset 0 0 0 1.5px #A98A6B' } : { background: 'rgba(124,138,137,.4)' }} />
                ))}
              </span>
              <span className="text-[12.5px] font-semibold text-kh-dark/75">{z.drin} von {z.gesamt} HÜ</span>
            </span>
          )}
        </span>
        <span className="msym text-[20px] text-kh-dark/60 flex-shrink-0">chevron_right</span>
      </button>
      {offen && <FeuerPopup feuer={feuer} heute={heute} rueck={offen.rueck} onClose={() => setOffen(null)} />}
    </section>
  )
}

/** Computer: Karte in der rechten Spalte. Dort ist Platz für Bild und Tage,
 *  ohne dass die Hausübungen nach unten rutschen. */
export function FeuerSpalte() {
  const { feuer, impuls, ansicht: { z, vorrat, bereit, wochen, weiter, heute, rueck, satz, lodern } } = useFeuer()!
  const [offen, setOffen] = useState<PopupStand>(null)
  const ziel = bisNaechsteStufe(feuer.wochen)

  return (
    <section aria-label="Deine Flamme" className="home-glass relative overflow-hidden rounded-2xl shadow-[0_8px_16px_rgba(20,40,45,.10)]" style={{ background: 'linear-gradient(135deg, #FBF9F3 0%, #FEFEFC 100%)' }}>
      <button type="button" onClick={() => setOffen({ rueck: rueck ? satz : null })} aria-label="Deine Flamme genauer ansehen" className="block w-full h-[124px] overflow-hidden">
        <FeuerSzene wochen={wochen} drin={z.drin} gesamt={z.gesamt} waechst={z.verpasst === 0} lodern={lodern} className="block w-full h-full" />
      </button>
      <div className="p-4">
        <div aria-live="polite" className={`transition-opacity duration-200 ${bereit ? '' : 'opacity-0'}`}>
          <h2 className="font-extrabold text-base text-kh-dark leading-snug">{satz.titel}</h2>
          <p className="text-[13px] font-medium text-kh-dark/75 leading-snug mt-0.5">{satz.text}</p>
          {rueck && <button type="button" onClick={weiter} className="tap mt-2 rounded-full bg-[#0B6E68] px-3.5 h-8 text-[12.5px] font-bold text-white">Weiter</button>}
        </div>
        {z.gesamt > 0 && <div className="mt-3.5"><HolzDerWoche heute={heute} holz={feuer.woche.holz} frischId={impuls?.id ?? null} /></div>}
        {vorrat > 0 && <p className="mt-2.5 text-[12.5px] font-medium text-kh-dark/75 leading-snug">{vorratSatz(vorrat)}</p>}
        <button type="button" onClick={() => setOffen({ rueck: rueck ? satz : null })} className="tap mt-3 w-full flex items-center justify-between gap-2 text-left text-[13px] font-bold text-[#0A5F5A]">
          <span>{feuer.wochen > 0 ? `Stufe: ${STUFEN[feuer.stufe].name}` : 'So geht es'}{feuer.wochen > 0 && ziel ? <span className="font-medium text-kh-dark/75"> · noch {ziel.fehlen} {ziel.fehlen === 1 ? 'volle Woche' : 'volle Wochen'} bis „{ziel.name}“</span> : null}</span>
          <span className="msym text-[18px] flex-shrink-0">chevron_right</span>
        </button>
      </div>
      {offen && <FeuerPopup feuer={feuer} heute={heute} rueck={offen.rueck} onClose={() => setOffen(null)} />}
    </section>
  )
}

// ─── Popup: Stufen, Regel, letzte Wochen ────────────────────────────────────

const REGELN = [
  { anteil: 1, titel: 'Alle HÜ gemacht', text: 'Sie wächst.' },
  { anteil: .5, titel: 'Mindestens die Hälfte', text: 'Sie hält.' },
  { anteil: .25, titel: 'Weniger', text: 'Sie wird etwas kleiner. Ganz aus geht sie nie.' },
]

/** Offenes Popup. Am Montag nimmt es den Rückblick mit: er steht dann zuerst. */
type PopupStand = null | { rueck: { titel: string; text: string } | null }

function FeuerPopup({ feuer, heute, rueck, onClose }: { feuer: Feuer; heute: string; rueck: { titel: string; text: string } | null; onClose: () => void }) {
  const z = zaehle(feuer.woche.holz)
  const brennt = feuer.wochen > 0
  const satz = feuerSatz(z, feuer.wochen, feuer.woche.montag)
  const ziel = bisNaechsteStufe(feuer.wochen)
  const wochen = feuer.verlauf.slice(-6)
  const vorrat = feuer.vorrat.filter(h => h.status === 'drin').length

  return (
    <Fenster label="Deine Flamme" onClose={onClose}
      huelle="modal-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm sm:p-4"
      panel="modal-panel w-full sm:max-w-md max-h-[92dvh] flex flex-col overflow-hidden bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl">
      {/* Scrollbar auch mit der Tastatur: der Knopf darunter bleibt immer sichtbar. */}
      <div tabIndex={0} role="group" aria-label="Alles über deine Flamme" className="flex-1 min-h-0 overflow-y-auto overscroll-contain outline-none">
        <div className="overflow-hidden"><FeuerSzene wochen={feuer.wochen} drin={z.drin} gesamt={z.gesamt} waechst={z.verpasst === 0} className="block w-full h-[172px]" /></div>
        <div className="p-5">
          {rueck && (
            <div className="mb-4 rounded-2xl bg-[#FCE6D2] p-3.5">
              <h3 className="font-extrabold text-[19px] text-[#7A2E0C] tracking-tight leading-tight">{rueck.titel}</h3>
              <p className="mt-1 text-[14px] font-semibold text-kh-dark/85 leading-snug">{rueck.text}</p>
            </div>
          )}
          <h3 className="font-extrabold text-[21px] text-kh-dark tracking-tight leading-tight">{brennt ? STUFEN[feuer.stufe].name : 'Dein erstes Feuer'}</h3>
          <p className="mt-1 text-[14px] font-medium text-kh-dark/80 leading-snug">
            {!brennt ? 'Mach mindestens die Hälfte deiner HÜ, dann brennt am Montag dein erster Funke.'
              : ziel ? `Noch ${ziel.fehlen} ${ziel.fehlen === 1 ? 'volle Woche' : 'volle Wochen'} bis zur Stufe „${ziel.name}“.`
              : 'Das ist die höchste Stufe. Stark!'}
            {feuer.rekord > feuer.wochen && stufeFuer(feuer.rekord) > feuer.stufe ? ` Deine größte bisher: ${STUFEN[stufeFuer(feuer.rekord)].name}.` : ''}
          </p>

          <div className="mt-4 rounded-2xl bg-[#FBF5EC] p-3">
            <p className="text-[14px] font-medium text-kh-dark/85 leading-snug"><b className="font-extrabold text-kh-dark">{satz.titel}{/[!?]$/.test(satz.titel) ? '' : '.'}</b> {satz.text}</p>
            {z.gesamt > 0 && <div className="mt-3"><HolzDerWoche heute={heute} holz={feuer.woche.holz} frischId={null} /></div>}
            {vorrat > 0 && <p className="mt-2 text-[13px] font-medium text-kh-dark/75">{vorratSatz(vorrat)}</p>}
          </div>

          <ol className="mt-4 grid grid-cols-5 items-end">
            {STUFEN.slice(1).map((s, i) => {
              const n = i + 1, da = feuer.stufe >= n, jetzt = feuer.stufe === n
              return (
                <li key={s.name} aria-current={jetzt ? 'step' : undefined} className="flex flex-col items-center gap-1 text-center">
                  <span className={da ? '' : 'opacity-35 grayscale'}><FlammenGrafik stufe={n} size={42} funken={false} farben={FEUERFARBEN[n]} /></span>
                  <span className={`text-[12px] max-[350px]:text-[11px] leading-tight font-bold rounded-full px-1 py-0.5 ${jetzt ? 'bg-[#FCE6D2] text-[#9A3F14]' : 'text-kh-dark/70'}`}>{s.name}</span>
                </li>
              )
            })}
          </ol>

          <h4 className="mt-5 text-[14px] font-extrabold text-kh-dark">Jeden Montag schaut die Flamme auf deine Woche</h4>
          <ul className="mt-2 flex flex-col gap-2">
            {REGELN.map(r => (
              <li key={r.titel} className="flex items-center gap-3 text-[13.5px] text-kh-dark/85 leading-snug">
                <span aria-hidden className="flex gap-0.5 flex-shrink-0">
                  {[0, 1, 2, 3].map(i => <span key={i} className="w-2 h-6 rounded-full" style={i < r.anteil * 4 ? { background: 'linear-gradient(180deg, #F3A24C, #C75B22)' } : { boxShadow: 'inset 0 0 0 1.5px #CBB9A5' }} />)}
                </span>
                <span><b className="font-extrabold text-kh-dark">{r.titel}:</b> {r.text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2.5 text-[13.5px] text-kh-dark/85 leading-snug">Bist du entschuldigt krank oder sind Ferien, wartet sie auf dich.</p>

          {wochen.length > 0 && (
            <>
              <h4 className="mt-5 text-[14px] font-extrabold text-kh-dark">Deine letzten Wochen</h4>
              <ol className="mt-1 grid grid-cols-6 items-end">
                {wochen.map(w => (
                  <li key={w.montag} className="flex flex-col items-center gap-0.5" aria-label={`Woche ab ${datumKurz(w.montag)}: ${w.drin} von ${w.gesamt} HÜ`}>
                    <span style={{ height: 40 }} className="flex items-end"><FlammenGrafik stufe={stufeFuer(w.nachher)} size={40} funken={false} farben={FEUERFARBEN[stufeFuer(w.nachher)]} /></span>
                    <span className="text-[13px] font-extrabold text-kh-dark leading-none">{w.drin}/{w.gesamt}</span>
                    <span className="text-[12px] font-medium text-kh-dark/65">{datumKurz(w.montag)}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </div>
      <div className="flex-shrink-0 border-t border-kh-border/60 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button type="button" onClick={onClose} className="tap w-full rounded-full gradient-teal h-11 text-[14px] font-bold text-white">Alles klar</button>
      </div>
    </Fenster>
  )
}

function datumKurz(iso: string): string {
  return `${Number(iso.slice(8))}.${Number(iso.slice(5, 7))}.`
}
