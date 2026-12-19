/**
 * Klassenchat: die Regeln an EINER Stelle (Gegenstück zur Datenbank in
 * supabase/feature-klassenchat.sql, dort chat_is_open()).
 *
 * Die Datenbank setzt die Öffnungszeiten durch, diese Datei sagt sie nur
 * an (Nachtansicht, „öffnet um 7“). Ändert sich eine Zahl, dann an beiden
 * Stellen.
 */

export const CHAT_OEFFNUNG = { vonStunde: 7, bisStunde: 19 } as const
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

/** Ist der Chat für Kinder gerade offen? (Mo–Fr, 7:00 bis 18:59) */
export function chatOffen(jetzt: Date = new Date()): boolean {
  const { tag, minute } = wienerZeit(jetzt)
  return tag >= 1 && tag <= 5
    && minute >= CHAT_OEFFNUNG.vonStunde * 60
    && minute < CHAT_OEFFNUNG.bisStunde * 60
}

/** Wann öffnet der Chat wieder? Als kurzer Satzteil: „heute um 7 Uhr“,
 *  „morgen um 7 Uhr“, „am Montag um 7 Uhr“. Nur sinnvoll, wenn er zu ist. */
export function chatOeffnetWieder(jetzt: Date = new Date()): string {
  const { tag, minute } = wienerZeit(jetzt)
  const uhr = `um ${CHAT_OEFFNUNG.vonStunde} Uhr`
  const vorOeffnung = minute < CHAT_OEFFNUNG.vonStunde * 60
  if (tag >= 1 && tag <= 5 && vorOeffnung) return `heute ${uhr}`
  // Nächster Werktag nach heute.
  let naechster = (tag + 1) % 7
  let abstand = 1
  while (naechster === 0 || naechster === 6) { naechster = (naechster + 1) % 7; abstand++ }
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
export type ChatEinstellungen = { enabled: boolean; paused: boolean; pause_text: string | null; test_ignore_hours?: boolean }

export type ChatMeldung = { id: string; message_id: string; reported_by: string; created_at: string; resolved_at: string | null }
