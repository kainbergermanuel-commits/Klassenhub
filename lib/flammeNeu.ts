/**
 * Die neue Flamme (Konzept vom 25.12.2026, für alle Klassen, siehe
 * lib/vorschau.ts neueFlamme). Löst lib/flamme.ts ab.
 *
 * Bild: Jede erledigte HÜ ist ein Stück Holz. Am Montag entscheidet das Holz
 * der vergangenen Schulwoche:
 *   · alles drin            → die Flamme wächst (eine volle Woche mehr)
 *   · mindestens die Hälfte → sie hält; gab es noch keine, entsteht ein Funke
 *   · weniger               → eine Stufe kleiner, aber nie mehr ganz aus
 *   · keine HÜ              → Pause
 * Entschuldigte Fehltage: Offenes zählt nicht, Erledigtes schon. Krank sein
 * kostet nichts, und wer trotzdem etwas macht, bekommt sein Holz. Dasselbe gilt
 * für Ferien und Feiertage (lib/ferien.ts) und für Offenes von vor dem Eintritt
 * in die Klasse.
 *
 * Eine HÜ gehört zur Woche ihres Machtags (Schultag vor der Fälligkeit). Am
 * Fälligkeitstag ist sie vorbei (lib/date.ts).
 *
 * Reine Funktionen, getestet in lib/flammeNeu.test.mjs.
 */

import { vorherigerWerktag } from './woche.ts'
import { schulfrei, wocheFrei } from './ferien.ts'
import { STUFEN, montagVon, stufeFuer } from './flamme.ts'

export interface FeuerHue {
  id: string
  kurz: string
  titel: string
  /** Wirksames Fälligkeitsdatum (inkl. Verlängerung). */
  due: string
  done: boolean
}

export interface Holz {
  id: string
  kurz: string
  titel: string
  /** Schultag, an dem die HÜ zu machen ist (Mo bis Fr). */
  tag: string
  status: 'drin' | 'offen' | 'verpasst'
}

export interface FeuerWoche { montag: string; holz: Holz[] }

export type Ergebnis = 'entzuendet' | 'gewachsen' | 'gehalten' | 'kleiner' | 'dunkel'

export interface Rueckblick {
  montag: string
  drin: number
  gesamt: number
  ergebnis: Ergebnis
  /** Volle Wochen vor und nach diesem Montag. */
  vorher: number
  nachher: number
}

export interface Feuer {
  /** Volle Wochen; bestimmt Stufe und Größe. 0 = noch nie gebrannt. */
  wochen: number
  stufe: number
  rekord: number
  /** Alle gezählten Wochen, älteste zuerst. */
  verlauf: Rueckblick[]
  woche: FeuerWoche
  /** HÜ für spätere Wochen. Wer vorausarbeitet, sieht sein Holz schon bereitliegen. */
  vorrat: Holz[]
}

export interface Zahlen { gesamt: number; drin: number; offen: number; verpasst: number }

export function zaehle(holz: Holz[]): Zahlen {
  const z = { gesamt: holz.length, drin: 0, offen: 0, verpasst: 0 }
  for (const h of holz) z[h.status]++
  return z
}

/** Nächste Montagsentscheidung, wenn ab jetzt nichts mehr passiert. */
export function naechsterStand(wochen: number, drin: number, gesamt: number): { wochen: number; ergebnis: Ergebnis } {
  if (drin === gesamt) return { wochen: wochen + 1, ergebnis: wochen === 0 ? 'entzuendet' : 'gewachsen' }
  if (drin * 2 >= gesamt) return wochen === 0 ? { wochen: 1, ergebnis: 'entzuendet' } : { wochen, ergebnis: 'gehalten' }
  if (wochen === 0) return { wochen: 0, ergebnis: 'dunkel' }
  const stufe = stufeFuer(wochen)
  if (stufe <= 1) return { wochen: 1, ergebnis: 'gehalten' }
  return { wochen: STUFEN[stufe - 1].ab, ergebnis: 'kleiner' }
}

export function berechneFeuer(e: { heute: string; start: string; hue: FeuerHue[]; fehltage: string[]; /** Tag, an dem das Kind in die Klasse kam. */ eintritt?: string | null }): Feuer {
  const fehl = new Set(e.fehltage)
  const dieseWoche = montagVon(e.heute)
  const start = montagVon(e.start)
  const proWoche = new Map<string, Holz[]>()
  const vorrat: Holz[] = []
  for (const h of e.hue) {
    const tag = vorherigerWerktag(h.due)
    if (!h.done && [tag, h.due].some(t => fehl.has(t) || schulfrei(t))) continue
    if (!h.done && e.eintritt && h.due <= e.eintritt) continue
    const m = montagVon(tag)
    if (m < start) continue
    const scheit: Holz = { id: h.id, kurz: h.kurz, titel: h.titel, tag, status: h.done ? 'drin' : h.due > e.heute ? 'offen' : 'verpasst' }
    if (m > dieseWoche) { vorrat.push(scheit); continue }
    const liste = proWoche.get(m) ?? []
    liste.push(scheit)
    proWoche.set(m, liste)
  }

  let wochen = 0, rekord = 0
  const verlauf: Rueckblick[] = []
  for (const m of [...proWoche.keys()].filter(x => x < dieseWoche).sort()) {
    const z = zaehle(proWoche.get(m)!)
    const n = naechsterStand(wochen, z.drin, z.gesamt)
    verlauf.push({ montag: m, drin: z.drin, gesamt: z.gesamt, ergebnis: n.ergebnis, vorher: wochen, nachher: n.wochen })
    wochen = n.wochen
    rekord = Math.max(rekord, wochen)
  }

  const holz = (proWoche.get(dieseWoche) ?? []).sort((a, b) => a.tag.localeCompare(b.tag) || a.id.localeCompare(b.id))
  return { wochen, stufe: stufeFuer(wochen), rekord, verlauf, woche: { montag: dieseWoche, holz }, vorrat }
}

/** Größe der Flamme (0 bis 1). Wächst mit jeder vollen Woche ein Stück, nicht
 *  nur beim Stufenwechsel: sonst sähe man zwischen Stufe 3 und 4 drei Wochen nichts. */
const PUNKTE: [number, number][] = [[0, .36], [1, .46], [2, .57], [4, .72], [7, .87], [12, 1]]
export function groesse(wochen: number): number {
  for (let i = 1; i < PUNKTE.length; i++) {
    const [b, gb] = PUNKTE[i], [a, ga] = PUNKTE[i - 1]
    if (wochen <= b) return ga + (gb - ga) * (wochen - a) / (b - a)
  }
  return 1
}

/** Volle Wochen bis zur nächsten Stufe, null auf der höchsten. */
export function bisNaechsteStufe(wochen: number): { name: string; fehlen: number } | null {
  const n = STUFEN[stufeFuer(wochen) + 1]
  return n ? { name: n.name, fehlen: n.ab - wochen } : null
}

/** Was die Flamme gerade sagt. Immer: wo stehe ich, was ist der nächste Schritt. */
export function feuerSatz(z: Zahlen, wochen: number, montag?: string): { titel: string; text: string } {
  const brennt = wochen > 0
  const hue = (n: number) => `${n} HÜ`
  if (z.gesamt === 0) {
    if (brennt && montag && wocheFrei(montag)) return { titel: 'Deine Flamme macht Ferien', text: 'Sie wartet auf dich und wird dabei nicht kleiner.' }
    return brennt
      ? { titel: 'Deine Flamme macht Pause', text: 'Diese Woche gibt es noch keine HÜ. Sie wird dabei nicht kleiner.' }
      : { titel: 'Hier brennt bald dein Feuer', text: 'Mit der ersten HÜ kannst du Holz hineinlegen.' }
  }
  if (z.drin === z.gesamt) {
    return {
      titel: 'Alles Holz ist drin!',
      text: brennt ? 'Bleibt das so, wächst deine Flamme am Montag.' : 'Bleibt das so, brennt am Montag dein erster Funke.',
    }
  }
  // So viele HÜ fehlen noch, damit die Hälfte erreicht ist.
  const bisHaelfte = Math.ceil(z.gesamt / 2) - z.drin
  if (!brennt) {
    if (bisHaelfte <= 0) return { titel: 'Dein Funke ist sicher!', text: z.offen > 0 ? 'Am Montag brennt er. Mehr Holz macht dein Feuer heller.' : 'Am Montag brennt er.' }
    if (bisHaelfte <= z.offen) return { titel: `Noch ${hue(bisHaelfte)} bis zum ersten Funken`, text: 'Jede erledigte HÜ ist ein Stück Holz für dein Feuer.' }
    return { titel: 'Diese Woche reicht das Holz nicht', text: 'Am Montag fängst du frisch an.' }
  }
  if (z.verpasst === 0) {
    return {
      titel: `Noch ${hue(z.offen)}, dann wächst sie`,
      text: bisHaelfte <= 0 ? 'Genug Holz zum Halten hast du schon.' : `Schon mit ${bisHaelfte} davon hält deine Flamme.`,
    }
  }
  const fehlt = z.verpasst === 1 ? '1 HÜ ist offen geblieben.' : `${z.verpasst} HÜ sind offen geblieben.`
  if (bisHaelfte <= 0) return { titel: 'Deine Flamme hält', text: z.offen > 0 ? 'Genug Holz ist drin. Jedes weitere Stück lässt sie heller leuchten.' : `${fehlt} Nächste Woche kann sie wieder wachsen.` }
  if (bisHaelfte <= z.offen) return { titel: `Noch ${hue(bisHaelfte)}, dann hält sie`, text: `${fehlt} Nächste Woche kann sie wieder wachsen.` }
  return stufeFuer(wochen) <= 1
    ? { titel: 'Dein Funke bleibt', text: 'Ganz aus geht er nie. Am Montag fängst du frisch an.' }
    : { titel: 'Deine Flamme wird etwas kleiner', text: 'Ganz aus geht sie nie. Am Montag fängst du frisch an.' }
}

/** Der Montagssatz: Ergebnis der letzten Woche, verglichen nur mit sich selbst. */
export function rueckblickSatz(verlauf: Rueckblick[], dieseWoche: string): { titel: string; text: string } | null {
  const r = verlauf[verlauf.length - 1]
  if (!r) return null
  const davor = verlauf[verlauf.length - 2]
  // Nach einer schwachen Woche hilft der nächste Schritt, nicht noch eine Zahl.
  const schwach = r.drin * 2 < r.gesamt
  const neueStufe = stufeFuer(r.nachher) > stufeFuer(r.vorher)
  const titel = {
    entzuendet: 'Dein erster Funke brennt!',
    gewachsen: neueStufe ? `Neue Stufe: ${STUFEN[stufeFuer(r.nachher)].name}!` : 'Deine Flamme ist gewachsen!',
    // Der Funke bleibt auch in einer schwachen Woche: das ist kein „gehalten“.
    gehalten: schwach ? 'Dein Funke glüht weiter' : 'Deine Flamme hat gehalten',
    kleiner: 'Deine Flamme ist etwas kleiner',
    dunkel: 'Neue Woche, neuer Versuch',
  }[r.ergebnis]
  // Nach Ferien oder einer Woche ohne HÜ wäre „letzte Woche“ falsch.
  const tage = (Date.parse(dieseWoche) - Date.parse(r.montag)) / 86_400_000
  const text = `${tage === 7 ? 'Letzte Woche' : 'Vor der Pause'}: ${r.drin} von ${r.gesamt} HÜ.${schwach ? ' Mit der nächsten HÜ geht es wieder los.' : davor ? ` Davor: ${davor.drin} von ${davor.gesamt}.` : ''}`
  return { titel, text }
}

/** Donnerstags-Nachricht. null = nichts Machbares offen, dann kein Push. */
export function feuerPush(f: Feuer): string | null {
  const z = zaehle(f.woche.holz)
  if (z.offen === 0) return null
  const faecher = [...new Set(f.woche.holz.filter(h => h.status === 'offen').map(h => h.kurz))].join(', ')
  const bisHaelfte = Math.ceil(z.gesamt / 2) - z.drin
  const brennt = f.wochen > 0
  if (!brennt && bisHaelfte > 0 && bisHaelfte <= z.offen) return `Noch ${bisHaelfte} HÜ bis zum ersten Funken · ${faecher}`
  if (z.verpasst === 0) return `Noch ${z.offen} HÜ, dann ${brennt ? 'wächst deine Flamme' : 'brennt dein Funke'} · ${faecher}`
  if (bisHaelfte > 0 && bisHaelfte <= z.offen) return `Noch ${bisHaelfte} HÜ, dann hält deine Flamme · ${faecher}`
  return `Noch offen: ${faecher}`
}
