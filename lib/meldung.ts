/**
 * Fehlermeldungen von Server-Aktionen.
 *
 * Next.js ersetzt im Live-Betrieb den Text jedes geworfenen Fehlers durch
 * einen englischen Standardsatz. Eine Aktion darf ihre Meldung deshalb nicht
 * werfen, sondern muss sie zurückgeben:
 *
 *   Server:  export async function speichern(…) { return alsErgebnis(async () => {
 *              … throw new Meldung('Der Name fehlt.') … }) }
 *   Anzeige: try { pruefe(await speichern(…)) }
 *            catch (e) { setError(fehlertext(e, 'Speichern fehlgeschlagen.')) }
 *
 * `Meldung` ist für Texte, die ein Mensch lesen soll. Alles andere (Datenbank,
 * Netz) bleibt im Protokoll, angezeigt wird der Ersatztext.
 */
export class Meldung extends Error {}

export type Ergebnis<T = void> = { ok: true; wert: T } | { ok: false; error: string | null }

export async function alsErgebnis<T>(aktion: () => Promise<T>): Promise<Ergebnis<T>> {
  try {
    return { ok: true, wert: await aktion() }
  } catch (e) {
    // Weiterleitungen von Next.js laufen über geworfene Fehler: durchlassen.
    const digest = (e as { digest?: unknown } | null)?.digest
    if (typeof digest === 'string' && digest.startsWith('NEXT_')) throw e
    if (e instanceof Meldung) return { ok: false, error: e.message }
    console.error('Server-Aktion fehlgeschlagen:', e)
    return { ok: false, error: null }
  }
}

/** Ergebnis auspacken; bei einem Fehler werfen, damit catch und Rückgängig-Machen greifen. */
export function pruefe<T>(r: Ergebnis<T>): T {
  if (r.ok) return r.wert
  throw r.error ? new Meldung(r.error) : new Error('Server-Aktion fehlgeschlagen')
}

/** Text für die Anzeige. Ohne eigene Meldung gilt der Ersatztext, ohne Netz ein Hinweis darauf. */
export function fehlertext(e: unknown, ersatz: string): string {
  if (e instanceof Meldung) return e.message
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 'Keine Internetverbindung. Bitte später noch einmal versuchen.'
  return ersatz
}
