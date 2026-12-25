/**
 * Hauptschalter für das Abenteuer (Quests, Rätsel, Rucksack, Gilden,
 * Klassenziel, Reise). Seit der Sanierung vom 25.12.2026 für alle Klassen AUS:
 * wurde kaum genutzt, kostete aber auf jeder Startseite Abfragen.
 *
 * AUS heißt: alle Klassen bekommen „Meine Woche“ und „Eltern-Woche“, der
 * Menüpunkt fehlt, /streaks führt zur Startseite, und die Abenteuer-Aktionen
 * schreiben nichts mehr. Tabellen und Daten bleiben unangetastet
 * (Masterarbeit). Zum Wiedereinschalten auf true setzen.
 *
 * Unabhängig davon und weiter aktiv: die Flamme in „Meine Woche“
 * (lib/flamme.ts), bestehende Fristverlängerungen (homework_extensions) und
 * die automatische Bestätigung für Kinder, die sie sich schon verdient haben
 * (streak_confirmations ≥ VETERAN_MILESTONE). Neue kommen nicht dazu.
 */
export const ABENTEUER_AN: boolean = false

/** Wächter für Server-Aktionen: gilt auch für alte, noch offene Seiten. */
export function abenteuerPruefen(): void {
  if (!ABENTEUER_AN) throw new Error('Das Abenteuer ist beendet')
}
