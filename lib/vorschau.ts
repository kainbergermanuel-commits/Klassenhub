import { ABENTEUER_AN } from './abenteuer'

/**
 * Testgelände: Klassen, in denen neue Ansichten zuerst laufen.
 *
 * Bewusst eine Liste im Code statt einer Datenbank-Spalte: kein
 * Migrationsschritt, im Git nachvollziehbar, wann welche Klasse etwas Neues
 * bekommen hat, und für echte Klassen ändert sich nichts, solange ihre ID
 * hier nicht steht.
 *
 * 1t ist die Testklasse (siehe Memo „Klassen in der Live-DB“). Die echten
 * Klassen (1b, 4a, 2a, 2b) kommen erst dazu, wenn eine Ansicht dort
 * freigegeben wird. Für die 1b gilt dann: Datum der Umstellung festhalten,
 * weil dort Erhebung 1 der Masterarbeit läuft.
 */
const TESTKLASSEN = new Set<string>([
  'b0f8dcdf-7660-4423-b1c4-cb6a34c792a4', // 1t
  '5429efcc-18fa-486b-a69c-5cd3fbf1aa26', // 1b, freigegeben 09.12.2026
])

/** „Meine Woche“ statt der bisherigen Kinder-Startseite (ohne Abenteuer).
 *  Seit das Abenteuer aus ist (lib/abenteuer.ts), gilt das für alle Klassen;
 *  die Liste zählt nur noch, falls es wieder eingeschaltet wird. */
export function zeigtMeineWoche(classId: string | null | undefined): boolean {
  return !!classId && (!ABENTEUER_AN || TESTKLASSEN.has(classId))
}

/**
 * Klassen, die die Wortreise (Vokabeltrainer unter /training) nutzen: Sie bekommen auf
 * „Meine Woche“ an Schultagen die Erinnerungskarte. Eigene Liste, weil nicht jede Klasse mit
 * „Meine Woche“ auch die Wortreise hat.
 */
const WORTREISE_KLASSEN = new Set<string>([
  'b0f8dcdf-7660-4423-b1c4-cb6a34c792a4', // 1t
  '5429efcc-18fa-486b-a69c-5cd3fbf1aa26', // 1b, Karte seit 18.12.2026
])

export function zeigtWortreise(classId: string | null | undefined): boolean {
  return !!classId && WORTREISE_KLASSEN.has(classId)
}

/**
 * Klassenchat (siehe docs/plan-klassenchat.md).
 *
 *  · CHAT_KLASSEN: Chat ist offen. Schreiben dürfen trotzdem nur Klassen mit
 *    `class_chat_settings.enabled = true` in der Datenbank (zweite Sicherung).
 *  · CHAT_BALD_KLASSEN: Der Menüpunkt ist da, zeigt aber nur „Kommt bald“.
 *
 * 1b steht bewusst nur in der Bald-Liste: Freigabe erst nach Erhebung 1,
 * Datum der Freigabe dann hier festhalten.
 */
const CHAT_KLASSEN = new Set<string>([
  'b0f8dcdf-7660-4423-b1c4-cb6a34c792a4', // 1t
  '5429efcc-18fa-486b-a69c-5cd3fbf1aa26', // 1b, freigegeben 21.12.2026 (nach Erhebung 1)
])
const CHAT_BALD_KLASSEN = new Set<string>([])

export type ChatStatus = 'offen' | 'bald' | null

export function chatStatus(classId: string | null | undefined): ChatStatus {
  if (!classId) return null
  if (CHAT_KLASSEN.has(classId)) return 'offen'
  if (CHAT_BALD_KLASSEN.has(classId)) return 'bald'
  return null
}

/**
 * Gut zu wissen: Angaben und Erlaubnisse der Eltern (docs/plan-gut-zu-wissen.md).
 *
 * Freischalten braucht ZWEI Schritte: die Klasse hier eintragen und in der
 * Datenbank `gut_zu_wissen_klassen` auf enabled = true setzen.
 * ⚠️ Vor der ersten echten Klasse: Freigabe der Schulleitung (Plan, Abschnitt 6).
 * ⚠️ Die Hinweise auf der Startseite gibt es nur in „Eltern-Woche“
 * (zeigtMeineWoche), noch nicht in der bisherigen Eltern-Startseite.
 */
const GUT_ZU_WISSEN_KLASSEN = new Set<string>([
  'b0f8dcdf-7660-4423-b1c4-cb6a34c792a4', // 1t, seit 23.12.2026
])

export function gutZuWissenFrei(classId: string | null | undefined): boolean {
  return !!classId && GUT_ZU_WISSEN_KLASSEN.has(classId)
}

/** Neues Menü (lib/menue.ts): Computer schwebendes Panel, Handy Leiste unten.
 *  Seit 25.12.2026 in allen Klassen (zuerst nur 1t). Zurück zum alten Menü:
 *  hier false liefern, Sidebar und MobileHeader sind dafür noch da. */
export function neuesMenue(classId: string | null | undefined): boolean {
  return !!classId
}

/**
 * Neue Flamme (lib/flammeNeu.ts): Lagerfeuer auf „Meine Woche“, reagiert auf
 * jeden Haken, geht nie mehr ganz aus. Andere Klassen behalten lib/flamme.ts.
 */
const NEUE_FLAMME_KLASSEN = new Set<string>([
  'b0f8dcdf-7660-4423-b1c4-cb6a34c792a4', // 1t, seit 25.12.2026
])

export function neueFlamme(classId: string | null | undefined): boolean {
  return !!classId && NEUE_FLAMME_KLASSEN.has(classId)
}
