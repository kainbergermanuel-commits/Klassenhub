/**
 * Gut zu wissen: Angaben und Erlaubnisse der Eltern (docs/plan-gut-zu-wissen.md).
 * Reine Regeln ohne Datenbank, geprüft in gutZuWissen.test.mjs. Die Rechte
 * selbst setzt supabase/feature-gut-zu-wissen.sql durch.
 */

export type Art = 'allergie' | 'turnen' | 'medikament' | 'sehen' | 'heimweg' | 'anderes'

export type Angabe = {
  id: string
  student_id: string
  art: Art
  body: string
  zusatz: string | null
  notfall: boolean
  /** Letzter Tag, an dem die Angabe gilt (zählt noch mit). */
  valid_until: string
  status: 'vorschlag' | 'aktiv'
  created_by: string | null
  created_at: string
  confirmed_by: string | null
  confirmed_at: string | null
  message_id: string | null
}

export type ErlaubnisZeile = {
  id: string
  student_id: string
  frage: string
  fassung: number
  antwort: boolean
  answered_by: string | null
  answered_at: string
  valid_until: string
  removed_at: string | null
}

// ─── Angaben ────────────────────────────────────────────────────────────────

export type ArtInfo = {
  art: Art
  titel: string
  icon: string
  farbe: string
  /** Steht in Anzeigen vor dem Text, z. B. „Verträgt nicht“. */
  davor: string | null
  frage: string
  platzhalter: string
  beispiele: string[]
  zusatz: { davor: string; frage: string; platzhalter: string } | null
  /** Schalter „Im Notfall wichtig“. */
  notfall: boolean
  /** Ohne Vorbelegung „ganzes Schuljahr“: hier muss ein Datum gewählt werden. */
  datumPflicht: boolean
  hinweis?: string
}

export const ARTEN: ArtInfo[] = [
  {
    art: 'allergie', titel: 'Allergie oder Unverträglichkeit', icon: 'nutrition', farbe: '#C95040',
    davor: 'Verträgt nicht', frage: 'Was verträgt Ihr Kind nicht?', platzhalter: 'z. B. Nüsse',
    beispiele: ['Nüsse', 'Milch', 'Gluten', 'Bienenstiche'],
    zusatz: { davor: 'Im Ernstfall', frage: 'Was ist im Ernstfall zu tun?', platzhalter: 'z. B. Notfallset, Rucksack vorne' },
    notfall: true, datumPflicht: false,
  },
  {
    art: 'turnen', titel: 'Turnbefreiung', icon: 'sprint', farbe: '#2F86C5',
    davor: 'Nicht möglich', frage: 'Was ist nicht möglich?', platzhalter: 'z. B. Laufen und Springen',
    beispiele: ['Turnen', 'Laufen und Springen', 'Schwimmen'],
    zusatz: null, notfall: false, datumPflicht: true,
  },
  {
    art: 'medikament', titel: 'Medikament', icon: 'medication', farbe: '#5965B8',
    davor: 'Braucht', frage: 'Was braucht Ihr Kind?', platzhalter: 'z. B. Asthmaspray vor dem Sport',
    beispiele: [],
    zusatz: { davor: 'Liegt', frage: 'Wo liegt es?', platzhalter: 'z. B. Schultasche, vorderes Fach' },
    notfall: true, datumPflicht: false,
    hinweis: 'Dieser Eintrag informiert nur. Soll die Schule ein Medikament verabreichen, braucht es dafür eine eigene Vereinbarung.',
  },
  {
    art: 'sehen', titel: 'Sehen und Hören', icon: 'visibility', farbe: '#0F8A82',
    davor: 'Zu beachten', frage: 'Was sollen wir beachten?', platzhalter: 'z. B. trägt eine Brille, sitzt besser vorne',
    beispiele: ['Trägt eine Brille', 'Sitzt besser vorne', 'Trägt eine Hörhilfe'],
    zusatz: null, notfall: false, datumPflicht: false,
  },
  {
    art: 'heimweg', titel: 'Heimweg und Abholen', icon: 'directions_walk', farbe: '#2E9C6E',
    davor: null, frage: 'Wie kommt Ihr Kind nach Hause?', platzhalter: 'z. B. geht allein nach Hause',
    beispiele: ['Geht allein nach Hause', 'Wird abgeholt', 'Fährt mit dem Bus'],
    zusatz: { davor: 'Abholen darf', frage: 'Wer darf abholen?', platzhalter: 'z. B. Oma, Tante' },
    notfall: false, datumPflicht: false,
  },
  {
    art: 'anderes', titel: 'Etwas anderes', icon: 'edit_note', farbe: '#6E7E80',
    davor: null, frage: 'Was sollen wir wissen?', platzhalter: 'Ein kurzer Satz genügt',
    beispiele: [], zusatz: null, notfall: false, datumPflicht: false,
  },
]

export function artInfo(art: string): ArtInfo {
  return ARTEN.find(a => a.art === art) ?? ARTEN[ARTEN.length - 1]
}

/** Alles außer dem Heimweg kann etwas über die Gesundheit verraten und
 *  braucht die Einwilligung. Gleiche Regel in gzw_angabe_speichern(). */
export function brauchtEinwilligung(art: Art): boolean {
  return art !== 'heimweg'
}

export const TEXT_MAX = 200

/**
 * Ein Beispiel antippen. Selbst Getipptes geht dabei nie verloren: Das
 * Beispiel kommt dazu, nochmal antippen nimmt es wieder weg.
 */
export function tippeBeispiel(text: string, beispiel: string): string {
  const teile = text.split(',').map(t => t.trim()).filter(Boolean)
  const neu = teile.includes(beispiel) ? teile.filter(t => t !== beispiel) : [...teile, beispiel]
  const ergebnis = neu.join(', ')
  return ergebnis.length > TEXT_MAX ? text : ergebnis
}

export function hatBeispiel(text: string, beispiel: string): boolean {
  return text.split(',').some(t => t.trim() === beispiel)
}

/** „Verträgt nicht: Nüsse“ */
export function angabeText(a: { art: Art; body: string }): string {
  const { davor } = artInfo(a.art)
  return davor ? `${davor}: ${a.body}` : a.body
}

export function zusatzText(a: { art: Art; zusatz: string | null }): string | null {
  const z = artInfo(a.art).zusatz
  return z && a.zusatz ? `${z.davor}: ${a.zusatz}` : null
}

/** Notfallwichtiges zuerst, dann in der Reihenfolge der Kacheln. */
export function sortiereAngaben<T extends { art: Art; notfall: boolean }>(liste: T[]): T[] {
  const rang = (a: T) => (a.notfall ? 0 : 10) + ARTEN.findIndex(x => x.art === a.art)
  return [...liste].sort((a, b) => rang(a) - rang(b))
}

// ─── Gültigkeit ─────────────────────────────────────────────────────────────

export function plusTage(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** 31. August. Gegenstück: gzw_schuljahr_ende() in der Datenbank. */
export function schuljahrEnde(heute: string): string {
  const [jahr, monat] = heute.split('-').map(Number)
  return `${monat >= 9 ? jahr + 1 : jahr}-08-31`
}

export function gueltigBisText(bis: string): string {
  if (bis.endsWith('-08-31')) return 'ganzes Schuljahr'
  return `bis ${new Date(`${bis}T00:00:00Z`).toLocaleDateString('de-AT', { day: 'numeric', month: 'long', timeZone: 'UTC' })}`
}

export function istGueltig(a: { status: string; valid_until: string }, heute: string): boolean {
  return a.status === 'aktiv' && a.valid_until >= heute
}

/** Bis so viele Tage vorher fragen wir „Verlängern oder auslaufen lassen?“. */
export const ABLAUF_TAGE = 3

/** Endet bald. Das Schuljahresende zählt nicht: danach kommt „Noch aktuell?“. */
export function laeuftBaldAb(a: { status: string; valid_until: string }, heute: string): boolean {
  return istGueltig(a, heute) && !a.valid_until.endsWith('-08-31') && a.valid_until <= plusTage(heute, ABLAUF_TAGE)
}

/** Aufteilung für die Elternseite. */
export function teileAngaben(alle: Angabe[], heute: string) {
  const s = sortiereAngaben(alle)
  return {
    vorschlaege: s.filter(a => a.status === 'vorschlag'),
    gueltig: s.filter(a => istGueltig(a, heute)),
    abgelaufen: s.filter(a => a.status === 'aktiv' && a.valid_until < heute),
  }
}

// ─── Erlaubnisse ────────────────────────────────────────────────────────────

export type Gruppe = 'klasse' | 'aussen' | 'name'
export type Frage = {
  key: string
  /** Hochzählen, sobald sich der SINN ändert: dann gilt die Frage wieder als
   *  offen. Eine alte Zustimmung darf nie für einen neuen Zweck gelten. */
  fassung: number
  gruppe: Gruppe
  kurz: string
  text: string
}

export const GRUPPEN: { key: Gruppe; titel: string; icon: string }[] = [
  { key: 'klasse', titel: 'In der Klasse', icon: 'groups' },
  { key: 'aussen', titel: 'Nach außen', icon: 'public' },
  { key: 'name', titel: 'Mit Namen', icon: 'badge' },
]

export const FRAGEN: Frage[] = [
  { key: 'pinnwand', fassung: 1, gruppe: 'klasse', kurz: 'Pinnwand', text: 'Fotos meines Kindes dürfen im Klassenzimmer und an der Pinnwand hängen.' },
  { key: 'elterninfo', fassung: 1, gruppe: 'klasse', kurz: 'Elterninfo', text: 'Fotos dürfen in Informationen an die Eltern der Klasse vorkommen.' },
  { key: 'unterrichtsvideo', fassung: 1, gruppe: 'klasse', kurz: 'Unterrichtsvideo', text: 'Mein Kind darf für den Unterricht gefilmt werden. Die Aufnahmen werden danach gelöscht.' },
  { key: 'klassenfoto', fassung: 1, gruppe: 'klasse', kurz: 'Klassenfoto', text: 'Mein Kind darf auf das Klassenfoto.' },
  { key: 'jahresbericht', fassung: 1, gruppe: 'aussen', kurz: 'Jahresbericht', text: 'Fotos dürfen im gedruckten Jahresbericht erscheinen.' },
  { key: 'website', fassung: 1, gruppe: 'aussen', kurz: 'Website', text: 'Fotos dürfen auf der Website der Schule erscheinen.' },
  { key: 'social', fassung: 1, gruppe: 'aussen', kurz: 'Social Media', text: 'Fotos dürfen auf den Social-Media-Seiten der Schule erscheinen.' },
  { key: 'vorname', fassung: 1, gruppe: 'name', kurz: 'Vorname', text: 'Neben einem erlaubten Foto darf der Vorname stehen.' },
  { key: 'vollname', fassung: 1, gruppe: 'name', kurz: 'Voller Name', text: 'Neben einem erlaubten Foto darf der volle Name stehen.' },
]

/** Einwilligung nach Art. 9 DSGVO. Kein Teil des Katalogs, eigene Stelle. */
export const EINWILLIGUNG: Frage = {
  key: 'gesundheit', fassung: 1, gruppe: 'klasse', kurz: 'Gesundheitsangaben',
  text: 'Ich bin einverstanden, dass ClassHaven meine Angaben zur Gesundheit meines Kindes bis zum Ende des Schuljahres speichert und den Lehrpersonen der Klasse zeigt. Die Angaben sind freiwillig. Ich kann das jederzeit zurückziehen, dann werden sie gelöscht.',
}

export function findeFrage(key: string): Frage | null {
  return [...FRAGEN, EINWILLIGUNG].find(f => f.key === key) ?? null
}

export type Stand = 'ja' | 'nein' | 'offen'

/** Jüngste gültige Antwort jedes Elternteils zu einer Frage. */
function jeElternteil(zeilen: ErlaubnisZeile[], kind: string, frage: Frage, heute: string): ErlaubnisZeile[] {
  const neueste = new Map<string, ErlaubnisZeile>()
  for (const z of zeilen) {
    if (z.student_id !== kind || z.frage !== frage.key || z.fassung !== frage.fassung || z.valid_until < heute) continue
    const wer = z.answered_by ?? '?'
    const bisher = neueste.get(wer)
    if (!bisher || Date.parse(z.answered_at) > Date.parse(bisher.answered_at)) neueste.set(wer, z)
  }
  return [...neueste.values()]
}

/**
 * Was gilt? Haben zwei Elternkonten verschieden geantwortet, gilt Nein.
 * Unbeantwortet, abgelaufen oder zu einer alten Fassung: offen, und offen
 * zählt überall als Nein.
 */
export function stand(zeilen: ErlaubnisZeile[], kind: string, frage: Frage, heute: string): Stand {
  const a = jeElternteil(zeilen, kind, frage, heute)
  if (a.length === 0) return 'offen'
  return a.every(z => z.antwort) ? 'ja' : 'nein'
}

/** Die eigene Antwort eines Elternteils, mit Datum. */
export function eigeneAntwort(zeilen: ErlaubnisZeile[], kind: string, frage: Frage, elternId: string, heute: string): ErlaubnisZeile | null {
  return jeElternteil(zeilen, kind, frage, heute).find(z => z.answered_by === elternId) ?? null
}

export function offeneFragen(zeilen: ErlaubnisZeile[], kind: string, heute: string): number {
  return FRAGEN.filter(f => stand(zeilen, kind, f, heute) === 'offen').length
}

/** Ein Ja, das kürzer stand, war ein Vertipper und kein Widerruf. */
const VERTIPPT_MS = 60 * 60 * 1000

/**
 * Zurückgezogene Erlaubnisse, bei denen noch niemand „Ist entfernt“ getippt
 * hat. Sonst bliebe das Bild trotz Nein online.
 *
 * Maßgeblich ist, was für das KIND galt, nicht die Reihe eines Elternteils:
 * Sagt die Mutter erstmals Nein, nachdem das Ja des Vaters lange galt, ist
 * das genauso ein Widerruf. Hin- und Hertippen löscht einen Widerruf nicht.
 */
export function offeneWiderrufe(zeilen: ErlaubnisZeile[]): ErlaubnisZeile[] {
  const reihen = new Map<string, ErlaubnisZeile[]>()
  for (const z of zeilen) {
    if (z.frage === EINWILLIGUNG.key) continue
    const k = `${z.student_id}|${z.frage}`
    reihen.set(k, [...(reihen.get(k) ?? []), z])
  }
  const offen: ErlaubnisZeile[] = []
  for (const r of reihen.values()) {
    r.sort((a, b) => Date.parse(a.answered_at) - Date.parse(b.answered_at))
    const neueste = new Map<string, ErlaubnisZeile>()
    let jaSeit: number | null = null
    let widerruf: ErlaubnisZeile | null = null
    for (const z of r) {
      neueste.set(z.answered_by ?? '?', z)
      const um = Date.parse(z.answered_at)
      const giltJa = [...neueste.values()]
        .filter(x => x.fassung === z.fassung && x.valid_until >= z.answered_at.slice(0, 10))
        .every(x => x.antwort)
      if (giltJa) jaSeit ??= um
      else if (jaSeit !== null) {
        if (um - jaSeit >= VERTIPPT_MS) widerruf = z
        jaSeit = null
      }
    }
    if (jaSeit === null && widerruf && !widerruf.removed_at) offen.push(widerruf)
  }
  return offen.sort((a, b) => Date.parse(b.answered_at) - Date.parse(a.answered_at))
}

// ─── Situationen (Lehrpersonen) ─────────────────────────────────────────────

export type Situation = 'ausflug' | 'sport' | 'foto' | 'heimweg'

export const SITUATIONEN: { key: Situation; titel: string; icon: string; farbe: string; arten: Art[] }[] = [
  { key: 'ausflug', titel: 'Essen und Ausflug', icon: 'directions_bus', farbe: '#C98A2B', arten: ['allergie', 'medikament', 'turnen', 'sehen', 'heimweg', 'anderes'] },
  { key: 'sport', titel: 'Sport', icon: 'sprint', farbe: '#2F86C5', arten: ['turnen', 'allergie', 'medikament', 'sehen', 'anderes'] },
  { key: 'foto', titel: 'Foto-Check', icon: 'photo_camera', farbe: '#5965B8', arten: [] },
  { key: 'heimweg', titel: 'Heimweg', icon: 'directions_walk', farbe: '#2E9C6E', arten: ['heimweg'] },
]

/** Kinder mit passenden Angaben, Notfallwichtiges zuerst; dazu der Rest. */
export function fuerSituation<K extends { id: string }>(kinder: K[], angaben: Angabe[], situation: Situation, heute: string) {
  const arten = SITUATIONEN.find(s => s.key === situation)?.arten ?? []
  const mit: { kind: K; angaben: Angabe[] }[] = []
  const ohne: K[] = []
  for (const kind of kinder) {
    const a = sortiereAngaben(angaben.filter(x => x.student_id === kind.id && istGueltig(x, heute) && arten.includes(x.art)))
    if (a.length) mit.push({ kind, angaben: a })
    else ohne.push(kind)
  }
  const dringend = (e: { angaben: Angabe[] }) => (e.angaben.some(a => a.notfall) ? 0 : 1)
  mit.sort((a, b) => dringend(a) - dringend(b))
  return { mit, ohne }
}

export function fotoCheck<K extends { id: string }>(kinder: K[], zeilen: ErlaubnisZeile[], frageKey: string, heute: string) {
  const frage = findeFrage(frageKey)!
  const name = (kind: string): 'voll' | 'vorname' | 'ohne' =>
    stand(zeilen, kind, findeFrage('vollname')!, heute) === 'ja' ? 'voll'
      : stand(zeilen, kind, findeFrage('vorname')!, heute) === 'ja' ? 'vorname' : 'ohne'
  const duerfen: { kind: K; name: 'voll' | 'vorname' | 'ohne' }[] = []
  const nicht: { kind: K; stand: 'nein' | 'offen' }[] = []
  for (const kind of kinder) {
    const s = stand(zeilen, kind.id, frage, heute)
    if (s === 'ja') duerfen.push({ kind, name: name(kind.id) })
    else nicht.push({ kind, stand: s })
  }
  return { duerfen, nicht }
}

/** Angaben, die seit dem letzten Blick dazukamen oder geändert wurden. */
export function neueAngaben(angaben: Angabe[], zuletzt: string | null, heute: string): Angabe[] {
  return angaben.filter(a => istGueltig(a, heute) && !!a.confirmed_at
    && (!zuletzt || Date.parse(a.confirmed_at) > Date.parse(zuletzt)))
}

/** Ist das eine Turnstunde? Fächer sind im eigenen Stundenplan freier Text. */
export function istTurnfach(fach: string): boolean {
  return /^(bus|bsp|bespo|bewegung|turnen|sport|schwimmen)\b/i.test(fach.trim())
}

/** Gehört dieses Klassen-Etikett aus dem Stundenplan zu dieser Klasse?
 *  Auch „1ab“ oder „1a/1b“ zählen für die 1a und die 1b. */
export function istKlasse(etikett: string, klasse: string): boolean {
  const k = klasse.trim().toLowerCase()
  const treffer = /^(\d+)([a-z]+)$/.exec(k)
  return etikett.toLowerCase().split(/[^a-z0-9]+/).some(teil => {
    if (teil === k) return true
    const t = /^(\d+)([a-z]+)$/.exec(teil)
    return !!t && !!treffer && t[1] === treffer[1] && t[2].includes(treffer[2])
  })
}

// ─── Hinweise auf der Eltern-Startseite ─────────────────────────────────────

export type ElternHinweis = { key: string; icon: string; titel: string; text: string; href: string; wechselt: boolean }

type KindRef = { id: string; full_name: string; class_id: string | null }

/** Nur was wirklich zu tun ist, höchstens je eine Zeile pro Kind und Anlass. */
export function elternZeilen(kinder: KindRef[], aktivesKind: string | null, angaben: Angabe[], zeilen: ErlaubnisZeile[], heute: string): ElternHinweis[] {
  return kinder.flatMap(k => {
    const vorname = k.full_name.split(' ')[0]
    const wechselt = k.id !== aktivesKind
    const link = (ziel: string) => wechselt ? `/api/active-child?childId=${k.id}&next=${encodeURIComponent(ziel)}` : ziel
    const eigene = angaben.filter(a => a.student_id === k.id)
    const { vorschlaege, abgelaufen } = teileAngaben(eigene, heute)
    const bald = eigene.filter(a => laeuftBaldAb(a, heute))
    const offen = offeneFragen(zeilen, k.id, heute)
    const text = `Gut zu wissen · ${vorname}`
    const z = (key: string, icon: string, titel: string, anker = ''): ElternHinweis => ({ key: `${k.id}-${key}`, icon, titel, text, href: link(`/gut-zu-wissen${anker}`), wechselt })
    return [
      ...(vorschlaege.length ? [z('vorschlag', 'lightbulb', vorschlaege.length === 1 ? 'Dürfen wir uns das merken?' : `${vorschlaege.length} Vorschläge ansehen`)] : []),
      ...(bald.length ? [z('ablauf', 'event_repeat', bald.length === 1 ? 'Eine Angabe läuft bald aus' : `${bald.length} Angaben laufen bald aus`)] : []),
      ...(abgelaufen.length ? [z('aktuell', 'history', abgelaufen.length === 1 ? 'Eine Angabe ist ausgelaufen: noch aktuell?' : `${abgelaufen.length} Angaben sind ausgelaufen: noch aktuell?`)] : []),
      ...(offen ? [z('erlaubnis', 'photo_camera', offen === 1 ? '1 Erlaubnis offen' : `${offen} Erlaubnisse offen`, '#erlaubnisse')] : []),
    ]
  })
}
