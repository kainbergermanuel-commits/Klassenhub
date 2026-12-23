/** Supabase liefert je Abfrage höchstens so viele Zeilen, ohne Fehlermeldung. */
export const SEITE = 1000

type Antwort<T> = { data: T[] | null; error: { message: string } | null }

/**
 * Holt alle Zeilen einer Abfrage, auch jenseits der 1000er-Grenze.
 *
 * Ohne das fehlten bei aufsteigender Sortierung die NEUESTEN Zeilen, sobald
 * eine Klasse mehr als 1000 Nachrichten hat. Die Abfrage braucht eine
 * eindeutige Sortierung (zuletzt nach id), sonst können an der Seitengrenze
 * Zeilen doppelt oder gar nicht kommen.
 *
 * Wirft bei einem Fehler: eine halbe Liste sähe aus wie eine ganze.
 */
export async function alleZeilen<T>(seite: (von: number, bis: number) => PromiseLike<Antwort<T>>): Promise<T[]> {
  const alle: T[] = []
  for (let von = 0; ; von += SEITE) {
    const { data, error } = await seite(von, von + SEITE - 1)
    if (error) throw new Error(error.message)
    alle.push(...(data ?? []))
    if ((data?.length ?? 0) < SEITE) return alle
  }
}
