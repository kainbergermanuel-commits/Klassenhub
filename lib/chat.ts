/**
 * Klassenchat: die Regeln an EINER Stelle (Gegenstück zur Datenbank in
 * supabase/feature-klassenchat.sql, dort chat_is_open()).
 *
 * Die Datenbank setzt die Öffnungszeiten durch, diese Datei sagt sie nur
 * an (Nachtansicht, „öffnet um 7“). Ändert sich eine Zahl, dann an beiden
 * Stellen.
 */

export const CHAT_OEFFNUNG = { vonStunde: 7, bisStunde: 19 } as const

/** Öffnungszeiten einer Klasse (volle Stunden, Wiener Zeit). Stellt die
 *  Lehrperson im Chat ein; Standard Mo–Fr 7–19. */
export type ChatZeiten = { von: number; bis: number; wochenende: boolean }
export const STANDARD_ZEITEN: ChatZeiten = { von: CHAT_OEFFNUNG.vonStunde, bis: CHAT_OEFFNUNG.bisStunde, wochenende: false }

/** Zeiten aus der Einstellungszeile (fehlen die Spalten noch: Standard). */
export function zeitenAus(e: { open_from?: number | null; open_until?: number | null; open_weekend?: boolean | null }): ChatZeiten {
  return {
    von: e.open_from ?? STANDARD_ZEITEN.von,
    bis: e.open_until ?? STANDARD_ZEITEN.bis,
    wochenende: e.open_weekend ?? false,
  }
}
export const CHAT_MAX_ZEICHEN = 500
export const CHAT_SEITE = 50
export const CHAT_REAKTIONEN = ['👍', '😂', '❤️', '😮', '🙏', '🔥'] as const
export type ChatReaktion = (typeof CHAT_REAKTIONEN)[number]

const ZONE = 'Europe/Vienna'
const WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']

/** Wiener Wochentag (0 = So … 6 = Sa) und Minute des Tages. */
function wienerZeit(jetzt: Date): { tag: number; minute: number } {
  const teile = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONE, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(jetzt)
  const wert = (t: string) => teile.find(p => p.type === t)?.value ?? ''
  const tag = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(wert('weekday'))
  return { tag, minute: Number(wert('hour')) * 60 + Number(wert('minute')) }
}

/** Ist der Chat für Kinder gerade offen? (Standard: Mo–Fr, 7:00 bis 18:59) */
export function chatOffen(jetzt: Date = new Date(), z: ChatZeiten = STANDARD_ZEITEN): boolean {
  const { tag, minute } = wienerZeit(jetzt)
  return (z.wochenende || (tag >= 1 && tag <= 5))
    && minute >= z.von * 60
    && minute < z.bis * 60
}

/** Wann öffnet der Chat wieder? Als kurzer Satzteil: „heute um 7 Uhr“,
 *  „morgen um 7 Uhr“, „am Montag um 7 Uhr“. Nur sinnvoll, wenn er zu ist. */
export function chatOeffnetWieder(jetzt: Date = new Date(), z: ChatZeiten = STANDARD_ZEITEN): string {
  const { tag, minute } = wienerZeit(jetzt)
  const uhr = `um ${z.von} Uhr`
  const vorOeffnung = minute < z.von * 60
  const offenerTag = (t: number) => z.wochenende || (t >= 1 && t <= 5)
  if (offenerTag(tag) && vorOeffnung) return `heute ${uhr}`
  // Nächster offene Tag nach heute.
  let naechster = (tag + 1) % 7
  let abstand = 1
  while (!offenerTag(naechster)) { naechster = (naechster + 1) % 7; abstand++ }
  if (abstand === 1) return `morgen ${uhr}`
  return `am ${WOCHENTAGE[naechster]} ${uhr}`
}

/** Namensfarben: kräftig, auf Weiß gut lesbar. */
export const CHAT_FARBEN = [
  '#0F8A82', '#C2564B', '#7A6BA8', '#2F7FA8', '#B9791A', '#3F8F5B',
  '#B5527F', '#5C6BC0', '#8A5A2B', '#6E8B1F', '#C0392B', '#1F7A8C',
] as const

/** Jedes Mitglied bekommt eine feste Farbe. Vergeben wird über die nach
 *  Namen sortierte Liste: dieselbe Klasse ergibt immer dieselben Farben,
 *  und Nachbarn in der Liste bekommen nie denselben Ton. */
export function namensFarben(mitglieder: { id: string; name: string }[]): Record<string, string> {
  const sortiert = [...mitglieder].sort((a, b) => a.name.localeCompare(b.name, 'de') || a.id.localeCompare(b.id))
  const farben: Record<string, string> = {}
  sortiert.forEach((m, i) => { farben[m.id] = CHAT_FARBEN[i % CHAT_FARBEN.length] })
  return farben
}

/** Vorname für die Anzeige im Chat (bei Lehrpersonen der volle Name). */
export function chatName(fullName: string, istLehrperson: boolean): string {
  if (istLehrperson) return fullName
  return fullName.split(' ')[0] || fullName
}

/** Zwei Nachrichten werden zusammengefasst (Name nur einmal), wenn sie von
 *  derselben Person kommen und weniger als 5 Minuten auseinanderliegen. */
export function gehoertZusammen(
  vorher: { author_id: string | null; created_at: string } | undefined,
  jetzt: { author_id: string | null; created_at: string },
): boolean {
  if (!vorher || vorher.author_id !== jetzt.author_id) return false
  return new Date(jetzt.created_at).getTime() - new Date(vorher.created_at).getTime() < 5 * 60 * 1000
}

/** Kalendertag in Wien, für die Tagestrenner im Verlauf. */
export function chatTag(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: ZONE })
}

/** Überschrift eines Tagestrenners: „Heute“, „Gestern“ oder „Mo, 14. Dez.“ */
export function chatTagTitel(tagISO: string, jetzt: Date = new Date()): string {
  const heute = chatTag(jetzt.toISOString())
  const gestern = chatTag(new Date(jetzt.getTime() - 86400000).toISOString())
  if (tagISO === heute) return 'Heute'
  if (tagISO === gestern) return 'Gestern'
  return new Date(`${tagISO}T12:00:00`).toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function chatUhrzeit(iso: string): string {
  return new Date(iso).toLocaleTimeString('de-AT', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' })
}

// ── Datentypen ───────────────────────────────────────────────────────────

export type ChatNachricht = {
  id: string
  class_id: string
  author_id: string | null
  body: string
  reply_to: string | null
  homework_id: string | null
  created_at: string
}

export type ChatReaktionZeile = { message_id: string; user_id: string; emoji: string }
export type ChatHilfreich = { message_id: string; marked_by: string }

export type ChatMitglied = {
  id: string
  name: string
  istLehrperson: boolean
  avatar: { color: string; seed: string | null; hairColor: string | null; skinColor: string | null }
}

export type ChatHue = {
  id: string
  title: string
  subject: string
  subject_short: string
  subject_color: string
  due_date: string
}

/** test_ignore_hours: Testmodus (nur 1t), hebt die Öffnungszeiten auf.
 *  Optional, weil die Spalte erst mit feature-klassenchat-testmodus.sql kommt. */
export type ChatEinstellungen = {
  enabled: boolean; paused: boolean; pause_text: string | null; test_ignore_hours?: boolean
  // Ab feature-klassenchat-einstellungen.sql (fehlen sie, gilt der Standard)
  open_from?: number; open_until?: number; open_weekend?: boolean
}

export type ChatMeldung = { id: string; message_id: string; reported_by: string; created_at: string; resolved_at: string | null }

// ── Vala: Ritual-Figur des Chats ──────────────────────────────────────────
// Vala öffnet jeden Schultag mit einem Gruß und schickt den Chat um 19 Uhr
// schlafen. Ihre Blasen werden NICHT gespeichert, sondern aus dem Verlauf
// abgeleitet: kein Datenbankeintrag, keine Benachrichtigung, nichts zu melden.

const VALA_MORGEN = [
  'Guten Morgen! ☀️ Ich hab das Licht angemacht, der Chat ist offen.',
  'Morgen, ihr Lieben! 🌤️ Schön, dass ihr da seid.',
  'Guten Morgen! 🐦 Die Vögel sind schon wach, der Chat auch.',
  'Hallo und guten Morgen! 🌱 Ein neuer Tag, ein offener Chat.',
  'Guten Morgen! ☕ Der Chat ist wach. Seid nett zueinander!',
]
const VALA_ABEND = [
  'Ich lösch jetzt das Licht. 🌙',
  'Zeit zum Ausruhen, der Chat geht schlafen. 🌙',
  'Licht aus! Der Chat macht die Augen zu. 🌙',
  'Gute Nacht, ihr alle! Ich dreh das Licht ab. 🌙',
]

/** Wochentag eines Kalendertags (JJJJ-MM-TT), 0 = So … 6 = Sa. */
function wochentag(tagISO: string): number {
  return new Date(`${tagISO}T12:00:00Z`).getUTCDay()
}

/** Gleicher Tag, gleicher Satz (auch nach dem Neuladen), aber Abwechslung über die Woche. */
function satzFuer(tagISO: string, saetze: string[]): string {
  let h = 0
  for (const z of tagISO) h = (h * 31 + z.charCodeAt(0)) % 9973
  return saetze[h % saetze.length]
}

/** Hat der Chat an diesem Kalendertag Öffnungszeiten? (Standard Mo–Fr) */
export function istChatTag(tagISO: string, z: ChatZeiten = STANDARD_ZEITEN): boolean {
  const t = wochentag(tagISO)
  return z.wochenende || (t >= 1 && t <= 5)
}

/** Minute des Tages in Wiener Zeit, z. B. 19:05 → 1145. */
export function chatMinute(iso: string): number {
  return wienerZeit(new Date(iso)).minute
}

/** Ab dieser Minute gehört eine Nachricht hinter Valas Gute-Nacht. */
export function chatSchlussMinute(z: ChatZeiten = STANDARD_ZEITEN): number {
  return z.bis * 60
}

/** „07:00“, „19:00“ für Valas Blasen. */
export function chatStunde(h: number): string {
  return `${String(h % 24).padStart(2, '0')}:00`
}

export function valaMorgen(tagISO: string): string {
  return satzFuer(tagISO, VALA_MORGEN)
}

export function valaAbend(tagISO: string, z: ChatZeiten = STANDARD_ZEITEN): string {
  const weiter = wochentag(tagISO) === 5 && !z.wochenende
    ? `Schönes Wochenende! Am Montag um ${z.von} geht's weiter.`
    : `Morgen um ${z.von} bin ich wieder da.`
  return `${satzFuer(tagISO, VALA_ABEND)} ${weiter}`
}

/** Ist der Tag für Valas Gute-Nacht schon vorbei (vergangener Tag oder heute ab 19 Uhr)? */
export function chatTagZuEnde(tagISO: string, jetzt: Date = new Date(), z: ChatZeiten = STANDARD_ZEITEN): boolean {
  const heute = chatTag(jetzt.toISOString())
  if (tagISO < heute) return true
  return tagISO === heute && wienerZeit(jetzt).minute >= chatSchlussMinute(z)
}
