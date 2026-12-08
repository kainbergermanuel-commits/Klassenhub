/**
 * „Meine Woche“: was zählt diese Woche, und was ist jetzt dran?
 *
 * Reine Funktionen ohne Datenbank und ohne „jetzt“: alles bekommt das heutige
 * Datum übergeben. Dadurch ist jede Einstufung nachrechenbar und getestet
 * (lib/woche.test.mjs, `npm run test:woche`).
 *
 * ── Die Regel ────────────────────────────────────────────────────────────
 * Gezählt wird in SCHULTAGEN, nicht in Kalendertagen: Samstag und Sonntag
 * zählen nicht (dieselbe Konvention wie isSchoolday in lib/date.ts). Eine HÜ
 * für Montag ist am Freitag genauso „als Nächstes dran“ wie eine HÜ für
 * Mittwoch am Dienstag.
 *
 * Abstand = Anzahl Schultage nach heute bis einschließlich zum Datum
 * (morgen Schultag → 1, Freitag→Montag → 1).
 *
 *   Stufe      HÜ             Erinnerung     Schularbeit/Prüfung   Dienst
 *   heute      Abstand ≤ 1    Abstand 1      Abstand 1             heute, nicht bestätigt
 *   bald       Abstand 2      Abstand 2      Abstand 2–3           ·
 *   woche      im Fenster     im Fenster     im Fenster            ·
 *
 * „Fenster“ = heute (falls Schultag) und die folgenden Schultage, zusammen
 * fünf. Am Wochenende sind es Montag bis Freitag der kommenden Woche.
 *
 * Fälligkeitsregel (lib/date.ts): am Fälligkeitstag ist eine HÜ vorbei.
 * Deshalb taucht eine HÜ hier nur auf, solange ihr Datum NACH heute liegt.
 * Eine Erinnerung oder Schularbeit von HEUTE ist keine Aufgabe mehr (dafür
 * ist es zu spät), sie steht aber im Tagesblick.
 *
 * Bewusst NICHT drin: geschätzte Arbeitszeiten (wüssten wir nicht) und eine
 * nummerierte Reihenfolge (Stufen statt Rangliste: das Kind entscheidet
 * innerhalb einer Stufe selbst).
 */

// ─── Eingaben ───────────────────────────────────────────────────────────────

export interface WocheHue {
  id: string
  title: string
  subject: string
  subject_short: string
  subject_color: string
  /** Für DIESES Kind geltendes Datum (dueDateFor, inkl. Zeitkristall). */
  due: string
  done: boolean
  details?: string | null
}

export interface WocheErinnerung {
  id: string
  title: string
  description: string | null
  date: string
  time: string | null
  seen: boolean
}

export interface WocheTermin {
  id: string
  title: string
  category: string
  start_date: string
  end_date: string
  all_day: boolean
  start_time: string | null
}

export interface WocheDienst {
  id: string
  name: string
  /** Heute schon bestätigt? */
  doneToday: boolean
}

export interface WocheEingabe {
  heute: string
  hue: WocheHue[]
  erinnerungen: WocheErinnerung[]
  termine: WocheTermin[]
  dienste: WocheDienst[]
}

// ─── Ergebnis ───────────────────────────────────────────────────────────────

export type Stufe = 'heute' | 'bald' | 'woche'

export type Aufgabe =
  | { art: 'hue'; key: string; stufe: Stufe; abstand: number; hue: WocheHue }
  | { art: 'erinnerung'; key: string; stufe: Stufe; abstand: number; erinnerung: WocheErinnerung }
  | { art: 'schularbeit'; key: string; stufe: Stufe; abstand: number; termin: WocheTermin }
  | { art: 'dienst'; key: string; stufe: 'heute'; abstand: 0; dienst: WocheDienst }

export interface Wochentag {
  datum: string
  istHeute: boolean
  hue: WocheHue[]
  erinnerungen: WocheErinnerung[]
  termine: WocheTermin[]
}

export interface Wochenplan {
  stufen: Record<Stufe, Aufgabe[]>
  tage: Wochentag[]
  /** Was nach dem Fenster kommt (nur Erinnerungen und Termine). */
  spaeter: { erinnerungen: WocheErinnerung[]; termine: WocheTermin[] }
  /** HÜ im Fenster: erledigt / gesamt. Für den ruhigen Fortschritt im Kopf. */
  hueImFenster: { erledigt: number; gesamt: number }
}

// ─── Datumshilfen (lokal, rein) ─────────────────────────────────────────────

function toDate(iso: string): Date {
  return new Date(`${iso}T00:00:00`)
}

function toISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function istSchultag(iso: string): boolean {
  const wd = toDate(iso).getDay()
  return wd >= 1 && wd <= 5
}

function plusTage(iso: string, n: number): string {
  const d = toDate(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** Nächster Schultag NACH diesem Datum. */
export function naechsterSchultag(iso: string): string {
  let d = plusTage(iso, 1)
  while (!istSchultag(d)) d = plusTage(d, 1)
  return d
}

/**
 * Schultage nach `heute` bis einschließlich `datum`.
 * 0, wenn `datum` heute oder früher ist (oder ein Wochenende direkt danach).
 */
export function schultageBis(heute: string, datum: string): number {
  if (datum <= heute) return 0
  let n = 0
  let d = heute
  while (d < datum) {
    d = plusTage(d, 1)
    if (istSchultag(d)) n++
  }
  return n
}

/** Das Fenster: heute (falls Schultag) und die folgenden Schultage. */
export function wochenFenster(heute: string, anzahl = 5): string[] {
  const tage: string[] = []
  let d = istSchultag(heute) ? heute : naechsterSchultag(heute)
  while (tage.length < anzahl) {
    tage.push(d)
    d = naechsterSchultag(d)
  }
  return tage
}

// ─── Einstufung ─────────────────────────────────────────────────────────────

const PRUEF_KATEGORIEN = new Set(['schularbeit', 'pruefung'])

export function istPruefung(t: { category: string }): boolean {
  return PRUEF_KATEGORIEN.has(t.category)
}

export function stufeFuerHue(abstand: number, imFenster: boolean): Stufe | null {
  if (abstand <= 1) return 'heute'
  if (abstand === 2) return 'bald'
  return imFenster ? 'woche' : null
}

export function stufeFuerErinnerung(abstand: number, imFenster: boolean): Stufe | null {
  if (abstand === 0) return null // heute: zu spät zum Vorbereiten
  if (abstand === 1) return 'heute'
  if (abstand === 2) return 'bald'
  return imFenster ? 'woche' : null
}

export function stufeFuerPruefung(abstand: number, imFenster: boolean): Stufe | null {
  if (abstand === 0) return null
  if (abstand === 1) return 'heute'
  if (abstand <= 3) return 'bald'
  return imFenster ? 'woche' : null
}

/** Noch zu tun? Abgehakte HÜ und gesehene Erinnerungen zählen nicht mehr. */
export function istOffen(a: Aufgabe): boolean {
  if (a.art === 'hue') return !a.hue.done
  if (a.art === 'erinnerung') return !a.erinnerung.seen
  return true
}

const ART_REIHENFOLGE: Record<Aufgabe['art'], number> = { dienst: 0, schularbeit: 1, hue: 2, erinnerung: 3 }

function datumVon(a: Aufgabe): string {
  switch (a.art) {
    case 'hue': return a.hue.due
    case 'erinnerung': return a.erinnerung.date
    case 'schularbeit': return a.termin.start_date
    case 'dienst': return ''
  }
}

/** Innerhalb einer Stufe: nach Datum, dann nach Art. Keine Nummern. */
function sortiere(a: Aufgabe, b: Aufgabe): number {
  const d = datumVon(a).localeCompare(datumVon(b))
  if (d !== 0) return d
  return ART_REIHENFOLGE[a.art] - ART_REIHENFOLGE[b.art]
}

export function planeWoche(e: WocheEingabe): Wochenplan {
  const fenster = wochenFenster(e.heute)
  const fensterEnde = fenster[fenster.length - 1]
  const imFenster = (iso: string) => iso <= fensterEnde
  const stufen: Record<Stufe, Aufgabe[]> = { heute: [], bald: [], woche: [] }

  // Erledigte HÜ bleiben in ihrer Stufe stehen (abgehakt): das Kind sieht,
  // was es heute schon geschafft hat, statt dass die Zeile verschwindet.
  // Vala zählt nur, was noch offen ist (siehe istOffen).
  for (const h of e.hue) {
    if (h.due <= e.heute) continue
    const abstand = schultageBis(e.heute, h.due)
    const stufe = stufeFuerHue(abstand, imFenster(h.due))
    if (stufe) stufen[stufe].push({ art: 'hue', key: `hue-${h.id}`, stufe, abstand, hue: h })
  }

  for (const r of e.erinnerungen) {
    if (r.date < e.heute) continue
    const abstand = schultageBis(e.heute, r.date)
    const stufe = stufeFuerErinnerung(abstand, imFenster(r.date))
    if (stufe) stufen[stufe].push({ art: 'erinnerung', key: `er-${r.id}`, stufe, abstand, erinnerung: r })
  }

  for (const t of e.termine) {
    if (!istPruefung(t) || t.start_date <= e.heute) continue
    const abstand = schultageBis(e.heute, t.start_date)
    const stufe = stufeFuerPruefung(abstand, imFenster(t.start_date))
    if (stufe) stufen[stufe].push({ art: 'schularbeit', key: `sa-${t.id}`, stufe, abstand, termin: t })
  }

  if (istSchultag(e.heute)) {
    for (const d of e.dienste) {
      if (!d.doneToday) stufen.heute.push({ art: 'dienst', key: `di-${d.id}`, stufe: 'heute', abstand: 0, dienst: d })
    }
  }

  stufen.heute.sort(sortiere)
  stufen.bald.sort(sortiere)
  stufen.woche.sort(sortiere)

  const tage: Wochentag[] = fenster.map(datum => ({
    datum,
    istHeute: datum === e.heute,
    hue: e.hue.filter(h => h.due === datum),
    erinnerungen: e.erinnerungen.filter(r => r.date === datum),
    // Mehrtägige Termine stehen an jedem Tag, den sie berühren.
    termine: e.termine.filter(t => t.start_date <= datum && t.end_date >= datum),
  }))

  const hueImFenster = e.hue.filter(h => h.due > e.heute && imFenster(h.due))

  return {
    stufen,
    tage,
    spaeter: {
      erinnerungen: e.erinnerungen.filter(r => r.date > fensterEnde),
      termine: e.termine.filter(t => t.start_date > fensterEnde),
    },
    hueImFenster: {
      erledigt: hueImFenster.filter(h => h.done).length,
      gesamt: hueImFenster.length,
    },
  }
}

// ─── Wörter ─────────────────────────────────────────────────────────────────

const WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']

export function wochentagName(iso: string): string {
  return WOCHENTAGE[toDate(iso).getDay()]
}

/**
 * Überschriften der Stufen. Von Montag bis Donnerstag ist „morgen“ ein
 * Schultag, dann stimmen „Heute dran“ und „Heute oder morgen“ wörtlich.
 * Freitag und am Wochenende wäre „heute“ irreführend: dort nennt die
 * Überschrift den Schultag, für den es gilt.
 */
export function stufenTitel(heute: string): Record<Stufe, string> {
  const n1 = naechsterSchultag(heute)
  const morgenIstSchultag = n1 === plusTage(heute, 1)
  if (istSchultag(heute) && morgenIstSchultag) {
    return { heute: 'Heute dran', bald: 'Heute oder morgen', woche: 'Diese Woche' }
  }
  const n2 = naechsterSchultag(n1)
  return {
    heute: `Für ${wochentagName(n1)}`,
    bald: `Für ${wochentagName(n2)}`,
    woche: 'Später in der Woche',
  }
}

/** Was eine Aufgabe in der Liste konkret von dir will. */
export function aufgabeHinweis(a: Aufgabe): string {
  switch (a.art) {
    case 'hue': return a.hue.subject
    case 'erinnerung': return a.abstand === 1 ? 'Heute einpacken oder vorbereiten' : 'Denk dran'
    case 'schularbeit': return a.abstand === 1 ? 'Heute noch einmal lernen' : 'Mit dem Lernen anfangen'
    case 'dienst': return 'Dein Dienst heute'
  }
}

/**
 * Valas Satz über der Liste. Wenige feste Sätze statt erzeugtem Text: ein
 * Kind soll ihn nach drei Tagen wiedererkennen und wissen, was er bedeutet.
 */
export function valaSatz(plan: Wochenplan, heute: string): { titel: string; text: string } {
  const n = plan.stufen.heute.filter(istOffen).length
  const bald = plan.stufen.bald.filter(istOffen).length
  const woche = plan.stufen.woche.filter(istOffen).length
  const heuteGeschafft = plan.stufen.heute.length > 0
  const titel = stufenTitel(heute)

  if (n > 0) {
    const wann = titel.heute === 'Heute dran' ? 'heute' : titel.heute.replace('Für', 'für')
    return {
      titel: n === 1 ? `Eine Sache ist ${wann} dran.` : `${n} Sachen sind ${wann} dran.`,
      text: bald > 0
        ? 'Mach zuerst die oberen. Was darunter steht, hat noch einen Tag Zeit.'
        : 'Wenn die erledigt sind, hast du frei.',
    }
  }
  if (heuteGeschafft) {
    return {
      titel: titel.heute === 'Heute dran' ? 'Für heute ist alles erledigt.' : `${titel.heute} ist alles erledigt.`,
      text: bald + woche > 0
        ? 'Der Rest hat noch Zeit. Wenn du magst, kannst du etwas vorziehen.'
        : 'Für die nächsten Tage ist nichts mehr offen.',
    }
  }
  if (bald > 0) {
    return {
      titel: 'Heute ist nichts dringend.',
      text: 'Wenn du magst, kannst du schon etwas vorziehen. Dann wird es morgen leichter.',
    }
  }
  if (woche > 0) {
    return {
      titel: 'Heute ist nichts dringend.',
      text: 'Diese Woche kommt noch etwas, du hast genug Zeit dafür.',
    }
  }
  return {
    titel: 'Alles erledigt.',
    text: 'Für die nächsten Tage ist nichts offen.',
  }
}
