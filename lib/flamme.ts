/**
 * Die Flamme in „Meine Woche“ (Testgelände, siehe lib/vorschau.ts).
 *
 * Das Kind hält seine Flamme mit den EIGENEN erledigten HÜ am Leben, nicht
 * über die Bestätigung der Eltern (sonst verlieren Kinder, deren Eltern nicht
 * bestätigen, ohne eigene Schuld). Leitplanken gegen Druck:
 *   · gezählt werden Schulwochen, nicht Tage;
 *   · eine Woche mit versäumter HÜ macht die Flamme schwach („glimmt“),
 *     erst die zweite schwache Woche in Folge löscht sie;
 *   · Wochen ohne HÜ (Ferien) pausieren, HÜ an entschuldigten Fehltagen
 *     zählen nicht: krank sein kostet nie etwas;
 *   · kein Vergleich mit der Klasse.
 * Gezählt werden nur abgeschlossene Wochen; die laufende Woche entscheidet
 * sich am Montag danach.
 *
 * Reine Funktionen, getestet in lib/flamme.test.mjs.
 */

import { vorherigerSchultag } from './woche.ts'

export interface FlammeHue {
  /** Wirksames Fälligkeitsdatum (inkl. Zeitkristall). */
  due: string
  done: boolean
}

export type Wochenstatus = 'gut' | 'schwach' | 'pause'
export type Zustand = 'brennt' | 'glimmt' | 'aus'

export interface Flamme {
  /** Wochen, die die Flamme gerade brennt. */
  wochen: number
  zustand: Zustand
  /** 0 = aus, 1 Funke … 5 blaues Feuer. */
  stufe: number
  laengste: number
  /** Letzte Woche hat die Flamme eine neue Stufe erreicht. */
  neueStufe: boolean
  /** Letzte Woche war gut, die davor schwach: wieder groß gemacht. */
  wiederGross: boolean
  verlauf: { montag: string; status: Wochenstatus }[]
}

export const STUFEN = [
  { name: 'Noch keine Flamme', ab: 0 },
  { name: 'Funke', ab: 1 },
  { name: 'Flämmchen', ab: 2 },
  { name: 'Flamme', ab: 4 },
  { name: 'Feuer', ab: 7 },
  { name: 'Blaues Feuer', ab: 12 },
] as const

const IM_SATZ = ['', 'ein Funke', 'ein Flämmchen', 'eine richtige Flamme', 'ein Feuer', 'ein blaues Feuer']

export function stufeFuer(wochen: number): number {
  for (let i = STUFEN.length - 1; i > 0; i--) if (wochen >= STUFEN[i].ab) return i
  return 0
}

/** Montag der Woche (ISO, UTC-Rechnung, damit keine Zeitumstellung stört). */
export function montagVon(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  const wt = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - wt)
  return d.toISOString().slice(0, 10)
}

function plusTage(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Die Woche, in der die HÜ gemacht wird (Machtag = Schultag vor der Fälligkeit). */
export function wocheDerHue(due: string): string {
  return montagVon(vorherigerSchultag(due))
}

export function berechneFlamme(e: { heute: string; start: string; hue: FlammeHue[]; fehltage: string[] }): Flamme {
  const fehl = new Set(e.fehltage)
  const proWoche = new Map<string, { gesamt: number; offen: number }>()
  for (const h of e.hue) {
    const machtag = vorherigerSchultag(h.due)
    if (fehl.has(machtag) || fehl.has(h.due)) continue
    const w = montagVon(machtag)
    const z = proWoche.get(w) ?? { gesamt: 0, offen: 0 }
    z.gesamt++
    if (!h.done) z.offen++
    proWoche.set(w, z)
  }

  const verlauf: Flamme['verlauf'] = []
  const dieseWoche = montagVon(e.heute)
  for (let w = montagVon(e.start); w < dieseWoche; w = plusTage(w, 7)) {
    const z = proWoche.get(w)
    verlauf.push({ montag: w, status: !z || z.gesamt === 0 ? 'pause' : z.offen === 0 ? 'gut' : 'schwach' })
  }

  let wochen = 0, schwachFolge = 0, laengste = 0
  let stufeDavor = 0, letzterStatus: Wochenstatus | null = null, vorletzterStatus: Wochenstatus | null = null
  for (const v of verlauf) {
    if (v.status === 'pause') continue
    stufeDavor = stufeFuer(wochen)
    if (v.status === 'gut') { wochen++; schwachFolge = 0 }
    else { schwachFolge++; if (schwachFolge >= 2) wochen = 0 }
    laengste = Math.max(laengste, wochen)
    vorletzterStatus = letzterStatus
    letzterStatus = v.status
  }

  // „Neu“ nur, wenn die gerade abgeschlossene Woche zählte (nicht nach Ferien
  // wochenlang dieselbe Feier).
  const letzteWocheZaehlte = verlauf.length > 0 && verlauf[verlauf.length - 1].status !== 'pause'
  const stufe = wochen > 0 ? stufeFuer(wochen) : 0
  return {
    wochen,
    zustand: wochen === 0 ? 'aus' : schwachFolge === 1 ? 'glimmt' : 'brennt',
    stufe,
    laengste,
    neueStufe: letzteWocheZaehlte && letzterStatus === 'gut' && stufe > stufeDavor,
    wiederGross: letzteWocheZaehlte && letzterStatus === 'gut' && vorletzterStatus === 'schwach' && wochen > 1,
    verlauf,
  }
}

/** Kurzer Satz fürs Popup. */
export function flammeSatz(f: Flamme): string {
  if (f.zustand === 'aus') {
    return f.laengste > 0
      ? `Deine Flamme ist ausgegangen. Mach diese Woche alle HÜ, dann brennt am Montag ein neuer Funke. Dein Rekord: ${f.laengste} ${f.laengste === 1 ? 'Woche' : 'Wochen'}.`
      : 'Mach diese Woche alle HÜ, dann entzündet sich am Montag dein erster Funke.'
  }
  if (f.zustand === 'glimmt') return 'Deine Flamme glimmt nur noch. Mach diese Woche alle HÜ, dann wird sie wieder groß.'
  if (f.wiederGross) return 'Stark! Du hast deine Flamme wieder groß gemacht.'
  if (f.neueStufe) return `Deine Flamme ist jetzt ${IM_SATZ[f.stufe]}!`
  return `Deine Flamme brennt seit ${f.wochen} ${f.wochen === 1 ? 'Woche' : 'Wochen'}. Mach diese Woche alle HÜ, dann wächst sie weiter.`
}
