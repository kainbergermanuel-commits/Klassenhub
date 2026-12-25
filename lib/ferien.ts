/**
 * Schulfreie Zeiten der MS Hirtenberg, Niederösterreich.
 *
 * Eine feste Liste für alle Klassen, bewusst keine Tabelle: sie ändert sich
 * einmal im Jahr. Quellen: Ferientermine des Bildungsministeriums 2026/27
 * (geprüft am 26.12.2026), gesetzliche Feiertage, dazu die schulautonomen
 * Tage, wie sie in den Klassenkalendern der App stehen.
 *
 * ⚠️ Jedes Jahr im Sommer ergänzen: ab dem 6.9.2027 kennt die App sonst nur
 * noch die Wochenenden. Der Test in lib/ferien.test.mjs erinnert daran.
 *
 * Zwei Bedeutungen, nicht verwechseln:
 *  - Anwesenheit, Fälligkeit, „Meine Woche“: ein freier Tag ist kein Schultag.
 *  - Flamme (lib/flammeNeu.ts): die Wochenzuordnung bleibt beim Kalender,
 *    offene HÜ für freie Tage zählen nur nicht.
 */

export interface FreieZeit { von: string; bis: string; name: string }

export const SCHULFREI: FreieZeit[] = [
  { von: '2026-07-04', bis: '2026-09-06', name: 'Sommerferien' },
  { von: '2026-10-26', bis: '2026-10-26', name: 'Nationalfeiertag' },
  { von: '2026-10-27', bis: '2026-10-31', name: 'Herbstferien' },
  { von: '2026-11-01', bis: '2026-11-02', name: 'Allerheiligen und Allerseelen' },
  { von: '2026-12-07', bis: '2026-12-07', name: 'schulautonom frei' },
  { von: '2026-12-08', bis: '2026-12-08', name: 'Mariä Empfängnis' },
  { von: '2026-12-24', bis: '2027-01-06', name: 'Weihnachtsferien' },
  { von: '2027-01-30', bis: '2027-02-07', name: 'Semesterferien' },
  { von: '2027-03-20', bis: '2027-03-29', name: 'Osterferien' },
  { von: '2027-05-01', bis: '2027-05-01', name: 'Staatsfeiertag' },
  { von: '2027-05-06', bis: '2027-05-06', name: 'Christi Himmelfahrt' },
  { von: '2027-05-07', bis: '2027-05-07', name: 'schulautonom frei' },
  { von: '2027-05-15', bis: '2027-05-17', name: 'Pfingstferien' },
  { von: '2027-05-27', bis: '2027-05-27', name: 'Fronleichnam' },
  { von: '2027-07-03', bis: '2027-09-05', name: 'Sommerferien' },
]

/** Name der freien Zeit an diesem Tag („Weihnachtsferien“), sonst null.
 *  Gewöhnliche Wochenenden sind hier nicht gemeint. */
export function schulfrei(iso: string): string | null {
  return SCHULFREI.find(f => iso >= f.von && iso <= f.bis)?.name ?? null
}

/** Ist die ganze Schulwoche (Mo bis Fr) ab diesem Montag frei? Dann der Name. */
export function wocheFrei(montag: string): string | null {
  const d = new Date(`${montag}T00:00:00Z`)
  const tage = [0, 1, 2, 3, 4].map(n => new Date(d.getTime() + n * 86_400_000).toISOString().slice(0, 10))
  const namen = tage.map(schulfrei)
  return namen.every(Boolean) ? (namen.find(n => n?.endsWith('ferien')) ?? namen[0]) : null
}
