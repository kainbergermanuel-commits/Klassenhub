// Tests für lib/push/zeitplan.ts. Ausführen: npm run test:woche
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wienZeit, istRuhezeit, briefingDran, vorabendDran, briefingText, vorabendText, plusTage, zeile, kinderDran, flammeTag, morgenText, flammeText } from './zeitplan.ts'

test('wienZeit rechnet Winterzeit (UTC+1) richtig', () => {
  // Mi 9.12.2026, 06:20 UTC = 07:20 Wien
  const z = wienZeit(new Date('2026-12-09T06:20:00Z'))
  assert.deepEqual(z, { datum: '2026-12-09', minuten: 7 * 60 + 20, wochentag: 3 })
})

test('wienZeit kurz nach Mitternacht gehört zum neuen Tag', () => {
  const z = wienZeit(new Date('2026-12-09T23:30:00Z'))
  assert.equal(z.datum, '2026-12-10')
  assert.equal(z.minuten, 30)
})

test('Ruhezeit 20 bis 7 Uhr', () => {
  assert.equal(istRuhezeit(6 * 60 + 59), true)
  assert.equal(istRuhezeit(7 * 60), false)
  assert.equal(istRuhezeit(19 * 60 + 59), false)
  assert.equal(istRuhezeit(20 * 60), true)
})

test('Briefing nur Mo–Fr im Fenster 7:15–7:29', () => {
  assert.equal(briefingDran(7 * 60 + 15, '2026-11-16'), true)
  assert.equal(briefingDran(7 * 60 + 29, '2026-11-20'), true)
  assert.equal(briefingDran(7 * 60 + 30, '2026-11-20'), false)
  assert.equal(briefingDran(7 * 60 + 14, '2026-11-18'), false)
  assert.equal(briefingDran(7 * 60 + 15, '2026-11-21'), false)
  assert.equal(briefingDran(7 * 60 + 15, '2026-12-28'), false, 'Ferien')
})

test('Vorabend So–Do um 18:00, nicht Fr/Sa', () => {
  assert.equal(vorabendDran(18 * 60, 7), true)
  assert.equal(vorabendDran(18 * 60 + 10, 4), true)
  assert.equal(vorabendDran(18 * 60, 5), false)
  assert.equal(vorabendDran(18 * 60, 6), false)
})

test('Briefing-Text: nur Anzahlen, nichts = null', () => {
  assert.equal(briefingText({ abwesend: [], offeneMeldungen: 0, aufsichten: [], schularbeiten: [] }), null)
  assert.equal(
    briefingText({ abwesend: [{ klasse: '1b', anzahl: 2 }, { klasse: '4a', anzahl: 0 }], offeneMeldungen: 1, aufsichten: ['12:40 2. Stock'], schularbeiten: ['Englisch 1b'] }),
    'Abwesend: 2 in 1b · 1 Meldung offen · Aufsicht 12:40 2. Stock · Schularbeit Englisch 1b',
  )
})

test('Vorabend-Text: doppelte Titel (Geschwister) nur einmal', () => {
  assert.equal(vorabendText([]), null)
  assert.equal(vorabendText(['Turnsachen', 'Turnsachen ', 'Unterschrift Elternbrief']), 'Turnsachen · Unterschrift Elternbrief')
})

test('Hilfen', () => {
  assert.equal(plusTage('2026-12-31', 1), '2027-01-01')
  assert.equal(zeile(['a'.repeat(200)]).length, 140)
})

test('Kinder: 17 Uhr So–Do, nicht Fr/Sa, Flamme nur Donnerstag', () => {
  assert.equal(kinderDran(17 * 60 + 5, '2026-11-16'), true)
  assert.equal(kinderDran(17 * 60 + 5, '2026-11-22'), true)
  assert.equal(kinderDran(17 * 60 + 5, '2026-11-20'), false)
  assert.equal(kinderDran(17 * 60 + 20, '2026-11-17'), false)
  assert.equal(kinderDran(17 * 60, '2026-12-29'), false, 'mitten in den Ferien')
  assert.equal(kinderDran(17 * 60, '2027-01-06'), true, 'letzter Ferienabend')
  assert.equal(flammeTag(4), true)
  assert.equal(flammeTag(3), false)
})

test('Kinder-Texte: nichts offen → kein Push, Fächer ohne Doppelte', () => {
  assert.equal(morgenText([]), null)
  assert.equal(morgenText(['M', 'D', 'M']), 'Noch offen für morgen: M, D')
  assert.equal(flammeText([]), null)
  assert.equal(flammeText(['M']), 'Noch 1 HÜ diese Woche, dann wächst deine Flamme · M')
  assert.equal(flammeText(['M', 'M']), 'Noch 2 HÜ diese Woche, dann wächst deine Flamme · M')
})

test('Briefing: Gut zu wissen nur als Anzahl', () => {
  const leer = { abwesend: [], offeneMeldungen: 0, aufsichten: [], schularbeiten: [] }
  assert.equal(briefingText({ ...leer, neueAngaben: 0, widerrufe: 0 }), null)
  assert.equal(briefingText({ ...leer, neueAngaben: 2, widerrufe: 1 }), 'Gut zu wissen: 2 neu · 1 Foto-Erlaubnis zurückgezogen')
})
