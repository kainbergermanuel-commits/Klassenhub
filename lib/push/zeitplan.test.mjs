// Tests für lib/push/zeitplan.ts. Ausführen: npm run test:woche
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wienZeit, istRuhezeit, briefingDran, vorabendDran, briefingText, vorabendText, plusTage, zeile } from './zeitplan.ts'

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
  assert.equal(briefingDran(7 * 60 + 15, 1), true)
  assert.equal(briefingDran(7 * 60 + 29, 5), true)
  assert.equal(briefingDran(7 * 60 + 30, 5), false)
  assert.equal(briefingDran(7 * 60 + 14, 3), false)
  assert.equal(briefingDran(7 * 60 + 15, 6), false)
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
