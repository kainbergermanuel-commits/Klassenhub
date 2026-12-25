import { randomInt } from 'node:crypto'

/**
 * Erstpasswörter: zwei Wörter und eine Zahl, z. B. „wolke-tiger-47“.
 *
 * Bewusst zufällig statt aus dem Namen abgeleitet: Das frühere Muster ließ
 * sich für jedes Konto erraten, sobald man den Namen kannte. Die Wörter sind
 * kurz und ohne Umlaute, weil Kinder sie vom Zettel abtippen.
 */
const WOERTER = [
  'adler', 'ampel', 'anker', 'apfel', 'arena', 'ballon', 'banane', 'berg', 'biber', 'birke',
  'blatt', 'blitz', 'blume', 'boot', 'brille', 'brot', 'dachs', 'delfin', 'dorf', 'drache',
  'eiche', 'eimer', 'eule', 'falke', 'feder', 'fels', 'fenster', 'fisch', 'fuchs', 'gabel',
  'garten', 'gitarre', 'glocke', 'hafen', 'hammer', 'hase', 'herbst', 'himmel', 'hut', 'igel',
  'insel', 'kaktus', 'kamel', 'karte', 'kerze', 'kiesel', 'kirsche', 'klee', 'koffer', 'komet',
  'kompass', 'krone', 'lampe', 'laterne', 'leiter', 'linde', 'luchs', 'mantel', 'melone', 'mond',
  'morgen', 'motor', 'muschel', 'nebel', 'nest', 'orange', 'otter', 'palme', 'panda', 'papier',
  'pfeil', 'pilz', 'pinsel', 'planet', 'rakete', 'regen', 'ring', 'robbe', 'roller', 'sand',
  'schiff', 'segel', 'sommer', 'sonne', 'spiegel', 'stein', 'stern', 'storch', 'strand', 'tanne',
  'tasse', 'tiger', 'tisch', 'trommel', 'turm', 'ufer', 'vogel', 'wald', 'welle', 'wiese',
  'winter', 'wolke', 'zebra', 'zelt',
] as const

export function neuesPasswort(): string {
  const a = WOERTER[randomInt(WOERTER.length)]
  let b = WOERTER[randomInt(WOERTER.length)]
  while (b === a) b = WOERTER[randomInt(WOERTER.length)]
  return `${a}-${b}-${randomInt(10, 100)}`
}
