import { istSchultag } from '../woche.ts'

// Reine Regeln für zeitgesteuerte Push-Nachrichten (ohne Datenbank, testbar:
// lib/push/zeitplan.test.mjs). Der Cron-Endpunkt läuft alle 15 Minuten und
// fragt hier, was gerade dran ist.

export type PushArt = 'messages' | 'events' | 'reminders' | 'homework' | 'vorabend' | 'briefing' | 'flamme'

/** Wiener Ortszeit eines Zeitpunkts: Datum (JJJJ-MM-TT), Minuten seit
 *  Mitternacht und Wochentag (1 = Mo … 7 = So). */
export function wienZeit(now: Date): { datum: string; minuten: number; wochentag: number } {
  const teile = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short',
  }).formatToParts(now)
  const t = (typ: string) => teile.find(p => p.type === typ)?.value ?? ''
  const tage = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const stunde = Number(t('hour')) % 24
  return {
    datum: `${t('year')}-${t('month')}-${t('day')}`,
    minuten: stunde * 60 + Number(t('minute')),
    wochentag: tage.indexOf(t('weekday')) + 1,
  }
}

/** Ruhezeit: zwischen 20:00 und 7:00 geht nichts hinaus. */
export function istRuhezeit(minuten: number): boolean {
  return minuten >= 20 * 60 || minuten < 7 * 60
}

/** Liegt die Uhrzeit im 15-Minuten-Fenster ab `start` (Minuten)? Passt zum
 *  Cron-Takt: genau ein Lauf trifft das Fenster. */
export function imFenster(minuten: number, start: number): boolean {
  return minuten >= start && minuten < start + 15
}

export const BRIEFING_START = 7 * 60 + 15   // 7:15
export const VORABEND_START = 18 * 60       // 18:00
export const KINDER_START = 17 * 60         // 17:00

/** Morgen-Briefing nur an Schultagen (nicht am Wochenende, nicht in den Ferien). */
export function briefingDran(minuten: number, datum: string): boolean {
  return istSchultag(datum) && imFenster(minuten, BRIEFING_START)
}

/** Vorabend-Hinweis So–Do: am nächsten Tag ist Schule. */
export function vorabendDran(minuten: number, wochentag: number): boolean {
  return (wochentag <= 4 || wochentag === 7) && imFenster(minuten, VORABEND_START)
}

export function plusTage(datum: string, n: number): string {
  const d = new Date(`${datum}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Hängt kurze Teile zu einer Zeile zusammen und kürzt, damit die
 *  Benachrichtigung auf dem Sperrbildschirm lesbar bleibt. */
export function zeile(teile: string[], max = 140): string {
  const s = teile.filter(Boolean).join(' · ')
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s
}

export interface BriefingDaten {
  /** Fehltage heute je Klassenname (nur Anzahl, nie Namen). */
  abwesend: { klasse: string; anzahl: number }[]
  /** Noch nicht bestätigte Elternmeldungen, gesamt. */
  offeneMeldungen: number
  /** Eigene Gangaufsichten heute, z. B. "12:40 2. Stock". */
  aufsichten: string[]
  /** Schularbeiten heute, z. B. "Englisch 1b". */
  schularbeiten: string[]
  /** Gut zu wissen: neue Angaben und offene Widerrufe (nur Anzahl). */
  neueAngaben?: number
  widerrufe?: number
}

/** Text des Morgen-Briefings. null = nichts zu sagen, dann kein Push. */
export function briefingText(d: BriefingDaten): string | null {
  const teile: string[] = []
  const abw = d.abwesend.filter(a => a.anzahl > 0)
  if (abw.length) teile.push(`Abwesend: ${abw.map(a => `${a.anzahl} in ${a.klasse}`).join(', ')}`)
  if (d.offeneMeldungen > 0) teile.push(`${d.offeneMeldungen} ${d.offeneMeldungen === 1 ? 'Meldung' : 'Meldungen'} offen`)
  if (d.aufsichten.length) teile.push(`Aufsicht ${d.aufsichten.join(', ')}`)
  if (d.schularbeiten.length) teile.push(`Schularbeit ${d.schularbeiten.join(', ')}`)
  if (d.neueAngaben) teile.push(`Gut zu wissen: ${d.neueAngaben} neu`)
  if (d.widerrufe) teile.push(`${d.widerrufe} ${d.widerrufe === 1 ? 'Foto-Erlaubnis' : 'Foto-Erlaubnisse'} zurückgezogen`)
  return teile.length ? zeile(teile) : null
}

/** Text des Vorabend-Hinweises für Eltern: die Titel der Erinnerungen für
 *  morgen. null = nichts, dann kein Push. */
export function vorabendText(titel: string[]): string | null {
  const eindeutig = [...new Set(titel.map(t => t.trim()).filter(Boolean))]
  return eindeutig.length ? zeile(eindeutig) : null
}

/** Kinder um 17 Uhr, wenn am nächsten Tag Schule ist (am Freitag ist für
 *  Montag noch Zeit, das kommt am Sonntag; in den Ferien am letzten Abend). */
export function kinderDran(minuten: number, datum: string): boolean {
  return istSchultag(plusTage(datum, 1)) && imFenster(minuten, KINDER_START)
}

/** Donnerstag: der letzte Abend, an dem sich die Wochenflamme noch retten lässt. */
export function flammeTag(wochentag: number): boolean {
  return wochentag === 4
}

/** „Morgen fällig“: offene HÜ (Fächer) für den nächsten Schultag. Nichts offen → kein Push. */
export function morgenText(faecher: string[]): string | null {
  const f = [...new Set(faecher.filter(Boolean))]
  if (f.length === 0) return null
  return zeile([`Noch offen für morgen: ${f.join(', ')}`])
}

/** Flamme: freundlich, nie als Vorwurf. Nichts offen → kein Push. */
export function flammeText(faecher: string[]): string | null {
  const f = faecher.filter(Boolean)
  if (f.length === 0) return null
  const was = f.length === 1 ? 'Noch 1 HÜ' : `Noch ${f.length} HÜ`
  return zeile([`${was} diese Woche, dann wächst deine Flamme`, [...new Set(f)].join(', ')])
}
