// Tests für die Wochenregel (lib/woche.ts). Ausführen: npm run test:woche
// Kalender: 2026-12-07 ist ein Montag, 2026-12-11 ein Freitag.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  schultageBis, wochenFenster, naechsterSchultag, planeWoche, stufenTitel, valaSatz,
  stufeFuerHue, stufeFuerErinnerung, stufeFuerPruefung,
} from './woche.ts'

const MO = '2026-12-07', DI = '2026-12-08', MI = '2026-12-09', DO = '2026-12-10', FR = '2026-12-11'
const SA = '2026-12-12', SO = '2026-12-13', MO2 = '2026-12-14', DI2 = '2026-12-15', MI2 = '2026-12-16'

const hue = (id, due, done = false) => ({ id, title: id, subject: 'Mathematik', subject_short: 'M', subject_color: '#000', due, done })
const er = (id, date) => ({ id, title: id, description: null, date, time: null, seen: false })
const te = (id, start, category = 'sonstiges', end = start) => ({ id, title: id, category, start_date: start, end_date: end, all_day: true, start_time: null })
const leer = { hue: [], erinnerungen: [], termine: [], dienste: [] }

test('Schultage zählen, Wochenende nicht', () => {
  assert.equal(schultageBis(DI, MI), 1)
  assert.equal(schultageBis(FR, MO2), 1, 'Freitag → Montag ist ein Schultag')
  assert.equal(schultageBis(SA, MO2), 1)
  assert.equal(schultageBis(DO, MO2), 2)
  assert.equal(schultageBis(DI, DI), 0)
  assert.equal(schultageBis(DI, MO), 0)
  assert.equal(naechsterSchultag(FR), MO2)
})

test('Fenster: heute + vier weitere Schultage, am Wochenende die kommende Woche', () => {
  assert.deepEqual(wochenFenster(MO), [MO, DI, MI, DO, FR])
  assert.deepEqual(wochenFenster(MI), [MI, DO, FR, MO2, DI2])
  assert.deepEqual(wochenFenster(SA), [MO2, DI2, MI2, '2026-12-17', '2026-12-18'])
  assert.deepEqual(wochenFenster(SO), wochenFenster(SA))
})

test('Stufen-Schwellen', () => {
  assert.equal(stufeFuerHue(1, true), 'heute')
  assert.equal(stufeFuerHue(2, true), 'bald')
  assert.equal(stufeFuerHue(3, true), 'woche')
  assert.equal(stufeFuerHue(6, false), null)
  assert.equal(stufeFuerErinnerung(0, true), null, 'Erinnerung von heute ist keine Aufgabe mehr')
  assert.equal(stufeFuerErinnerung(1, true), 'heute')
  assert.equal(stufeFuerPruefung(3, true), 'bald', 'Schularbeit in 3 Schultagen: anfangen zu lernen')
  assert.equal(stufeFuerPruefung(4, true), 'woche')
})

test('HÜ: morgen fällig = heute dran, übermorgen = heute oder morgen', () => {
  const p = planeWoche({ ...leer, heute: MO, hue: [hue('a', DI), hue('b', MI), hue('c', FR), hue('d', MI2)] })
  assert.deepEqual(p.stufen.heute.map(a => a.key), ['hue-a'])
  assert.deepEqual(p.stufen.bald.map(a => a.key), ['hue-b'])
  assert.deepEqual(p.stufen.woche.map(a => a.key), ['hue-c'])
  // d liegt hinter dem Fenster: in keiner Stufe
  assert.ok(!Object.values(p.stufen).flat().some(a => a.key === 'hue-d'))
})

test('Fälligkeitsregel: HÜ von heute ist vorbei, erledigte HÜ bleiben abgehakt stehen', () => {
  const p = planeWoche({ ...leer, heute: DI, hue: [hue('heute', DI), hue('fertig', MI, true)] })
  assert.deepEqual(Object.values(p.stufen).flat().map(a => a.key), ['hue-fertig'])
  assert.equal(valaSatz(p, DI).titel, 'Für heute ist alles erledigt.')
  assert.deepEqual(p.hueImFenster, { erledigt: 1, gesamt: 1 })
})

test('Freitag: HÜ für Montag ist dran, Überschrift nennt den Montag', () => {
  const p = planeWoche({ ...leer, heute: FR, hue: [hue('a', MO2)] })
  assert.equal(p.stufen.heute.length, 1)
  assert.equal(stufenTitel(FR).heute, 'Für Montag')
  assert.equal(valaSatz(p, FR).titel, 'Eine Sache ist für Montag dran.')
})

test('Montag bis Donnerstag: wörtlich „Heute dran“', () => {
  assert.equal(stufenTitel(MO).heute, 'Heute dran')
  assert.equal(stufenTitel(DO).bald, 'Heute oder morgen')
})

test('Schularbeit: Tag davor heute dran, zwei bis drei Schultage vorher bald', () => {
  const p = planeWoche({ ...leer, heute: MO, termine: [te('sa1', DI, 'schularbeit'), te('sa2', DO, 'pruefung'), te('ausflug', MI, 'ausflug')] })
  assert.deepEqual(p.stufen.heute.map(a => a.key), ['sa-sa1'])
  assert.deepEqual(p.stufen.bald.map(a => a.key), ['sa-sa2'])
  // Ausflug ist keine Aufgabe, steht aber im Tagesblick
  assert.equal(p.tage.find(t => t.datum === MI).termine[0].id, 'ausflug')
})

test('Dienst nur an Schultagen und nur, solange er heute nicht bestätigt ist', () => {
  const dienste = [{ id: 'tafel', name: 'Tafel', doneToday: false }, { id: 'blumen', name: 'Blumen', doneToday: true }]
  assert.deepEqual(planeWoche({ ...leer, heute: MO, dienste }).stufen.heute.map(a => a.key), ['di-tafel'])
  assert.equal(planeWoche({ ...leer, heute: SA, dienste }).stufen.heute.length, 0)
})

test('Mehrtägiger Termin steht an jedem Tag, später gehört nicht ins Fenster', () => {
  const p = planeWoche({ ...leer, heute: MO, termine: [te('woche', MI, 'ausflug', FR), te('spaet', MO2)], erinnerungen: [er('spaet', DI2)] })
  assert.deepEqual(p.tage.map(t => t.termine.length), [0, 0, 1, 1, 1])
  assert.deepEqual(p.spaeter.termine.map(t => t.id), ['spaet'])
  assert.deepEqual(p.spaeter.erinnerungen.map(r => r.id), ['spaet'])
})

test('Innerhalb einer Stufe: nach Datum, bei gleichem Datum Dienst vor Schularbeit vor HÜ vor Erinnerung', () => {
  const p = planeWoche({
    ...leer, heute: MO,
    hue: [hue('h', DI)], erinnerungen: [er('e', DI)], termine: [te('s', DI, 'schularbeit')],
    dienste: [{ id: 'd', name: 'Tafel', doneToday: false }],
  })
  assert.deepEqual(p.stufen.heute.map(a => a.art), ['dienst', 'schularbeit', 'hue', 'erinnerung'])
})

test('Vala: feste Sätze je nach Lage', () => {
  assert.equal(valaSatz(planeWoche({ ...leer, heute: MO }), MO).titel, 'Alles erledigt.')
  assert.equal(valaSatz(planeWoche({ ...leer, heute: MO, hue: [hue('a', MI)] }), MO).titel, 'Heute ist nichts dringend.')
  assert.equal(valaSatz(planeWoche({ ...leer, heute: MO, hue: [hue('a', DI), hue('b', DI)] }), MO).titel, '2 Sachen sind heute dran.')
})
