/**
 * „Meine Woche“: was zählt diese Woche, und was ist jetzt dran?
 *
 * Reine Funktionen ohne Datenbank und ohne „jetzt“: alles bekommt das heutige
 * Datum übergeben. Dadurch ist jede Einstufung nachrechenbar und getestet
 * (lib/woche.test.mjs, `npm run test:woche`).
 *
 * ── Die Regel ────────────────────────────────────────────────────────────
 * Gezählt wird in SCHULTAGEN, nicht in Kalendertagen: Samstag, Sonntag und
 * Ferien (lib/ferien.ts) zählen nicht (dieselbe Konvention wie isSchoolday in lib/date.ts). Eine HÜ
 * für Montag ist am Freitag genauso „als Nächstes dran“ wie eine HÜ für
 * Mittwoch am Dienstag.
 *
 * Abstand = Anzahl Schultage nach heute bis einschließlich zum Datum
 * (morgen Schultag → 1, Freitag→Montag → 1).
 *
 *   Stufe      HÜ             Erinnerung     Üben für Schularbeit/Prüfung
 *   heute      Abstand ≤ 1    Abstand 1      Abstand 1–5, jeden Tag neu
 *   bald       Abstand 2      Abstand 2      ·
 *   woche      im Fenster     im Fenster     ·
 *
 * Üben: verteiltes Lernen statt alles am Vorabend. Ab fünf Schultagen vor
 * einer Schularbeit steht jeden Schultag EIN Übe-Punkt pro Schularbeit unter
 * „heute“. Er zählt NICHT in Valas „x Sachen sind dran“ (sonst bläht er die
 * Zahl auf), Vala erwähnt ihn mit einem eigenen ruhigen Satz. Ob heute geübt
 * wurde, kommt als `geuebt` (Termin-IDs) herein; gespeichert wird das in der
 * Testphase nur auf dem Gerät (MeineWocheHome, localStorage).
 *
 * Der Dienst ist bewusst KEINE Stufen-Aufgabe: er ist wichtig, aber nicht
 * dringend, und stand oben zu aufdringlich. Er lebt als schmale Leiste in
 * der Wochen-Karte (MeineWocheHome).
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

import { schulfrei } from './ferien.ts'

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

export interface WocheEingabe {
  heute: string
  hue: WocheHue[]
  erinnerungen: WocheErinnerung[]
  termine: WocheTermin[]
  /** Termin-IDs, für die HEUTE schon geübt wurde. */
  geuebt?: string[]
}

// ─── Ergebnis ───────────────────────────────────────────────────────────────

export type Stufe = 'heute' | 'bald' | 'woche'

export type Aufgabe =
  | { art: 'hue'; key: string; stufe: Stufe; abstand: number; hue: WocheHue }
  | { art: 'erinnerung'; key: string; stufe: Stufe; abstand: number; erinnerung: WocheErinnerung }
  | { art: 'ueben'; key: string; stufe: 'heute'; abstand: number; termin: WocheTermin; geuebt: boolean }

export interface Wochentag {
  datum: string
  istHeute: boolean
  /** HÜ, die an DIESEM Tag zu machen sind (Abend vor der Fälligkeit),
   *  nicht die, die an diesem Tag fällig sind. Sonst stünde „heute frei“
   *  im Wochenblick, während Vala „2 Sachen sind heute dran“ sagt. */
  hue: WocheHue[]
  erinnerungen: WocheErinnerung[]
  termine: WocheTermin[]
}

export interface Wochenplan {
  stufen: Record<Stufe, Aufgabe[]>
  tage: Wochentag[]
  /** Was nach dem Fenster kommt (nur Erinnerungen und Termine). */
  spaeter: { erinnerungen: WocheErinnerung[]; termine: WocheTermin[] }
  /** Versäumte HÜ der letzten Schultage (nicht abgehakt, Fälligkeit vorbei).
   *  Sanft gezeigt, ohne Rot und ohne Zahl im Titel. */
  versaeumt: WocheHue[]
  /** Termine, die am nächsten Schultag beginnen (ohne Schularbeit/Prüfung,
   *  die stehen schon als Üben-Punkt da). Info für Valas Kopf, keine Aufgabe. */
  morgen: { datum: string; label: string; termine: WocheTermin[] }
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

function istWerktag(iso: string): boolean {
  const wd = toDate(iso).getDay()
  return wd >= 1 && wd <= 5
}

export function istSchultag(iso: string): boolean {
  return istWerktag(iso) && !schulfrei(iso)
}

function plusTage(iso: string, n: number): string {
  const d = toDate(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** Letzter Schultag VOR diesem Datum. */
export function vorherigerSchultag(iso: string): string {
  let d = plusTage(iso, -1)
  while (!istSchultag(d)) d = plusTage(d, -1)
  return d
}

/** Letzter Wochentag Mo bis Fr VOR diesem Datum, Ferien inbegriffen. Nur für
 *  die Flamme: sie ordnet nach Kalenderwochen und behandelt Ferien selbst. */
export function vorherigerWerktag(iso: string): string {
  let d = plusTage(iso, -1)
  while (!istWerktag(d)) d = plusTage(d, -1)
  return d
}

/**
 * An welchem Tag des Fensters eine HÜ zu machen ist: am Schultag vor der
 * Fälligkeit. Liegt der vor dem Fenster (Wochenende: HÜ für Montag, Vortag
 * war Freitag), landet sie am ersten Tag des Fensters.
 */
export function machTag(due: string, fenster: string[]): string {
  const vortag = vorherigerSchultag(due)
  return vortag < fenster[0] ? fenster[0] : vortag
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

/** Wie lange eine versäumte HÜ sichtbar bleibt: Fälligkeit heute oder an
 *  einem der letzten vier Schultage, also höchstens eine Schulwoche. Danach
 *  verschwindet sie von der Startseite (auf /hausaufgaben bleibt sie). */
export const VERSAEUMT_SCHULTAGE = 4

export function istVersaeumt(h: WocheHue, heute: string): boolean {
  // In den Ferien ist Pause: kein Nachtrag und keine Vorhaltung.
  return !schulfrei(heute) && !h.done && h.due <= heute && schultageBis(h.due, heute) <= VERSAEUMT_SCHULTAGE
}

/** Üben ab fünf Schultagen vorher, bis zum Vortag. */
export const UEBEN_AB_SCHULTAGEN = 5

export function uebenFaellig(abstand: number): boolean {
  return abstand >= 1 && abstand <= UEBEN_AB_SCHULTAGEN
}

/** Noch zu tun? Abgehakte HÜ und gesehene Erinnerungen zählen nicht mehr. */
export function istOffen(a: Aufgabe): boolean {
  if (a.art === 'hue') return !a.hue.done
  if (a.art === 'erinnerung') return !a.erinnerung.seen
  return !a.geuebt
}

const ART_REIHENFOLGE: Record<Aufgabe['art'], number> = { hue: 0, erinnerung: 1, ueben: 2 }

function datumVon(a: Aufgabe): string {
  switch (a.art) {
    case 'hue': return a.hue.due
    case 'erinnerung': return a.erinnerung.date
    case 'ueben': return a.termin.start_date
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
  const geuebt = new Set(e.geuebt ?? [])
  const fensterEnde = fenster[fenster.length - 1]
  const imFenster = (iso: string) => iso <= fensterEnde
  const stufen: Record<Stufe, Aufgabe[]> = { heute: [], bald: [], woche: [] }

  // Erledigte HÜ bleiben in ihrer Stufe stehen (abgehakt): das Kind sieht,
  // was es heute schon geschafft hat, statt dass die Zeile verschwindet.
  // Vala zählt nur, was noch offen ist (siehe istOffen).
  for (const h of e.hue) {
    if (h.due <= e.heute) continue
    const abstand = schultageBis(e.heute, h.due)
    // Fenster nach MACHTAG, nicht nach Fälligkeit: eine HÜ für Dienstag in
    // einer Woche steht im Wochenblick schon am Montag davor und muss dann
    // auch in Valas Liste stehen (vorher fiel sie zwischen beide Karten).
    const stufe = stufeFuerHue(abstand, imFenster(machTag(h.due, fenster)))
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
    if (uebenFaellig(abstand)) {
      stufen.heute.push({ art: 'ueben', key: `ue-${t.id}`, stufe: 'heute', abstand, termin: t, geuebt: geuebt.has(t.id) })
    }
  }


  stufen.heute.sort(sortiere)
  stufen.bald.sort(sortiere)
  stufen.woche.sort(sortiere)

  const tage: Wochentag[] = fenster.map(datum => ({
    datum,
    istHeute: datum === e.heute,
    hue: e.hue.filter(h => h.due > e.heute && machTag(h.due, fenster) === datum),
    erinnerungen: e.erinnerungen.filter(r => r.date === datum),
    // Mehrtägige Termine stehen an jedem Tag, den sie berühren.
    termine: e.termine.filter(t => t.start_date <= datum && t.end_date >= datum),
  }))

  const hueImFenster = e.hue.filter(h => h.due > e.heute && imFenster(machTag(h.due, fenster)))

  const n1 = naechsterSchultag(e.heute)

  return {
    stufen,
    tage,
    versaeumt: e.hue.filter(h => istVersaeumt(h, e.heute)).sort((a, b) => a.due.localeCompare(b.due)),
    morgen: {
      datum: n1,
      label: n1 === plusTage(e.heute, 1) ? 'Morgen' : `Am ${tagName(n1, e.heute)}`,
      termine: e.termine.filter(t => t.start_date === n1 && !istPruefung(t)),
    },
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

const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

export function wochentagName(iso: string): string {
  return WOCHENTAGE[toDate(iso).getDay()]
}

/** „Montag“, solange das eindeutig ist. Über Ferien hinweg mit Datum:
 *  „Donnerstag, 7. Jänner“, sonst hielte man ihn für diese Woche. */
export function tagName(iso: string, heute: string): string {
  if (iso <= plusTage(heute, 6)) return wochentagName(iso)
  const d = toDate(iso)
  return `${wochentagName(iso)}, ${d.getDate()}. ${MONATE[d.getMonth()]}`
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
    heute: `Für ${tagName(n1, heute)}`,
    bald: `Für ${tagName(n2, heute)}`,
    woche: n1 > plusTage(heute, 6) ? 'Danach' : 'Später in der Woche',
  }
}

/** Was eine Aufgabe in der Liste konkret von dir will. */
export function aufgabeHinweis(a: Aufgabe, heute?: string): string {
  switch (a.art) {
    case 'hue': return a.hue.subject
    case 'erinnerung': {
      // Kurz, ohne Datum: die Gruppe sagt schon, wann. „morgen“ nur, wenn
      // morgen wirklich der Tag ist (am Freitag heißt es „für Montag“).
      const morgen = heute ? plusTage(heute, 1) === a.erinnerung.date : false
      const tag = morgen ? 'morgen' : heute ? tagName(a.erinnerung.date, heute) : wochentagName(a.erinnerung.date)
      return a.abstand === 1 ? `Für ${tag} einpacken` : `Für ${tag}`
    }
    case 'ueben': return a.abstand === 1 ? 'Heute noch einmal wiederholen' : `Kurz üben · noch ${a.abstand} Schultage`
  }
}

/**
 * Valas Satz über der Liste. Wenige feste Sätze statt erzeugtem Text: ein
 * Kind soll ihn nach drei Tagen wiedererkennen und wissen, was er bedeutet.
 */
export function valaSatz(plan: Wochenplan, heute: string): { titel: string; text: string } {
  const satz = valaGrundsatz(plan, heute)
  const uebenOffen = plan.stufen.heute.some(a => a.art === 'ueben' && !a.geuebt)
  return uebenOffen ? { ...satz, text: `${satz.text} Und: ein paar Minuten für die Schularbeit üben.` } : satz
}

function valaGrundsatz(plan: Wochenplan, heute: string): { titel: string; text: string } {
  const zaehlt = (a: Aufgabe) => a.art !== 'ueben' && istOffen(a)
  const n = plan.stufen.heute.filter(zaehlt).length
  const uebenOffen = plan.stufen.heute.some(a => a.art === 'ueben' && !a.geuebt)
  const bald = plan.stufen.bald.filter(istOffen).length
  const woche = plan.stufen.woche.filter(istOffen).length
  const heuteGeschafft = plan.stufen.heute.some(a => a.art !== 'ueben')
  const titel = stufenTitel(heute)

  if (n > 0) {
    const wann = titel.heute === 'Heute dran' ? 'heute' : titel.heute.replace('Für', 'für')
    return {
      titel: n === 1 ? `Eine Sache ist ${wann} dran.` : `${n} Sachen sind ${wann} dran.`,
      text: bald > 0
        ? `Fang mit „${titel.heute}“ an. Der Rest hat noch Zeit.`
        : n === 1 ? 'Wenn die erledigt ist, hast du frei.' : 'Wenn die erledigt sind, hast du frei.',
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
