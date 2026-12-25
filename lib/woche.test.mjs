// Tests für die Wochenregel (lib/woche.ts). Ausführen: npm run test:woche
// Kalender: 2026-11-16 ist ein Montag, 2026-11-20 ein Freitag.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  schultageBis, wochenFenster, naechsterSchultag, planeWoche, stufenTitel, valaSatz,
  stufeFuerHue, stufeFuerErinnerung, uebenFaellig, machTag,
} from './woche.ts'

const MO = '2026-11-16', DI = '2026-11-17', MI = '2026-11-18', DO = '2026-11-19', FR = '2026-11-20'
const SA = '2026-11-21', SO = '2026-11-22', MO2 = '2026-11-23', DI2 = '2026-11-24', MI2 = '2026-11-25'

const hue = (id, due, done = false) => ({ id, title: id, subject: 'Mathematik', subject_short: 'M', subject_color: '#000', due, done })
const er = (id, date) => ({ id, title: id, description: null, date, time: null, seen: false })
const te = (id, start, category = 'sonstiges', end = start) => ({ id, title: id, category, start_date: start, end_date: end, all_day: true, start_time: null })
const leer = { hue: [], erinnerungen: [], termine: [] }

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
  assert.deepEqual(wochenFenster(SA), [MO2, DI2, MI2, '2026-11-26', '2026-11-27'])
  assert.deepEqual(wochenFenster(SO), wochenFenster(SA))
})

test('Stufen-Schwellen', () => {
  assert.equal(stufeFuerHue(1, true), 'heute')
  assert.equal(stufeFuerHue(2, true), 'bald')
  assert.equal(stufeFuerHue(3, true), 'woche')
  assert.equal(stufeFuerHue(6, false), null)
  assert.equal(stufeFuerErinnerung(0, true), null, 'Erinnerung von heute ist keine Aufgabe mehr')
  assert.equal(stufeFuerErinnerung(1, true), 'heute')
  assert.equal(uebenFaellig(0), false, 'am Schularbeitstag selbst nicht mehr')
  assert.equal(uebenFaellig(1), true)
  assert.equal(uebenFaellig(5), true, 'ab fünf Schultagen vorher')
  assert.equal(uebenFaellig(6), false)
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

test('Schularbeit: fünf Schultage vorher jeden Tag ein Übe-Punkt unter heute', () => {
  const termine = [te('sa1', DI, 'schularbeit'), te('sa2', MO2, 'pruefung'), te('fern', DI2, 'schularbeit'), te('ausflug', MI, 'ausflug')]
  const p = planeWoche({ ...leer, heute: MO, termine })
  assert.deepEqual(p.stufen.heute.map(a => a.key), ['ue-sa1', 'ue-sa2'])
  assert.equal(p.stufen.heute[1].abstand, 5)
  assert.equal(p.tage.find(t => t.datum === MI).termine[0].id, 'ausflug')
})

test('Üben zählt nicht in Valas Zahl, wird aber erwähnt; abgehakt verschwindet der Zusatz', () => {
  const termine = [te('sa', MI, 'schularbeit')]
  const offen = valaSatz(planeWoche({ ...leer, heute: MO, termine, hue: [hue('a', DI)] }), MO)
  assert.equal(offen.titel, 'Eine Sache ist heute dran.')
  assert.match(offen.text, /üben/)
  const fertig = valaSatz(planeWoche({ ...leer, heute: MO, termine, geuebt: ['sa'] }), MO)
  assert.doesNotMatch(fertig.text, /üben/)
})

test('Mehrtägiger Termin steht an jedem Tag, später gehört nicht ins Fenster', () => {
  const p = planeWoche({ ...leer, heute: MO, termine: [te('woche', MI, 'ausflug', FR), te('spaet', MO2)], erinnerungen: [er('spaet', DI2)] })
  assert.deepEqual(p.tage.map(t => t.termine.length), [0, 0, 1, 1, 1])
  assert.deepEqual(p.spaeter.termine.map(t => t.id), ['spaet'])
  assert.deepEqual(p.spaeter.erinnerungen.map(r => r.id), ['spaet'])
})

test('Innerhalb einer Stufe: nach Datum, bei gleichem Datum HÜ vor Erinnerung vor Üben', () => {
  const p = planeWoche({
    ...leer, heute: MO,
    hue: [hue('h', DI)], erinnerungen: [er('e', DI)], termine: [te('s', DI, 'schularbeit')],
  })
  assert.deepEqual(p.stufen.heute.map(a => a.art), ['hue', 'erinnerung', 'ueben'])
})

test('Vala: feste Sätze je nach Lage', () => {
  assert.equal(valaSatz(planeWoche({ ...leer, heute: MO }), MO).titel, 'Alles erledigt.')
  assert.equal(valaSatz(planeWoche({ ...leer, heute: MO, hue: [hue('a', MI)] }), MO).titel, 'Heute ist nichts dringend.')
  assert.equal(valaSatz(planeWoche({ ...leer, heute: MO, hue: [hue('a', DI), hue('b', DI)] }), MO).titel, '2 Sachen sind heute dran.')
})

test('Wochenblick: HÜ steht am Tag, an dem sie zu machen ist', () => {
  const p = planeWoche({ ...leer, heute: DI, hue: [hue('mi', MI), hue('mo', MO2), hue('di2', DI2)] })
  const tag = d => p.tage.find(t => t.datum === d).hue.map(h => h.id)
  assert.deepEqual(tag(DI), ['mi'], 'fällig Mittwoch → heute machen')
  assert.deepEqual(tag(FR), ['mo'], 'fällig Montag → Freitag machen')
  assert.deepEqual(tag(MO2), ['di2'], 'Vortag liegt im Fenster, Fälligkeit dahinter')
  assert.equal(machTag(MO2, [MO2, DI2]), MO2, 'am Wochenende: Montag-HÜ am ersten Fenstertag')
})

test('Valas Liste, Wochenblick und Fortschritt zählen dieselben HÜ', () => {
  // Di→Di der nächsten Woche: Machtag Mo 23.11. liegt im Fenster (Di–Mo)
  const p = planeWoche({ ...leer, heute: DI, hue: [hue('di2', DI2), hue('mi2', MI2)] })
  assert.deepEqual(p.stufen.woche.map(a => a.key), ['hue-di2'])
  assert.deepEqual(p.tage.flatMap(t => t.hue.map(h => h.id)), ['di2'])
  assert.deepEqual(p.hueImFenster, { erledigt: 0, gesamt: 1 })
})

test('Versäumt: nicht abgehakt, Fälligkeit vorbei, höchstens eine Schulwoche zurück', () => {
  const p = planeWoche({ ...leer, heute: DO, hue: [hue('heute', DO), hue('mo', MO), hue('fertig', MI, true), hue('alt', '2026-11-13'), hue('zuAlt', '2026-11-12'), hue('offen', FR)] })
  assert.deepEqual(p.versaeumt.map(h => h.id), ['alt', 'mo', 'heute'])
  const spaeter = planeWoche({ ...leer, heute: MI2, hue: [hue('mo', MO)] })
  assert.equal(spaeter.versaeumt.length, 0, 'nach mehr als vier Schultagen nicht mehr auf der Startseite')
})

test('Morgen: Termine des nächsten Schultags, ohne Schularbeit; am Freitag der Montag', () => {
  const p = planeWoche({ ...leer, heute: DI, termine: [te('theater', MI, 'ausflug'), te('sa', MI, 'schularbeit'), te('spaeter', DO)] })
  assert.equal(p.morgen.datum, MI)
  assert.deepEqual(p.morgen.termine.map(t => t.id), ['theater'])
  assert.equal(p.morgen.label, 'Morgen')
  const fr = planeWoche({ ...leer, heute: FR, termine: [te('mo', MO2)] })
  assert.equal(fr.morgen.termine[0].id, 'mo')
  assert.equal(fr.morgen.label, 'Am Montag')
})

test('Ferien: gezählt wird ab dem ersten Schultag danach, mit Datum in der Überschrift', () => {
  const heute = '2026-12-26'
  assert.deepEqual(wochenFenster(heute), ['2027-01-07', '2027-01-08', '2027-01-11', '2027-01-12', '2027-01-13'])
  const p = planeWoche({ ...leer, heute, hue: [hue('a', '2027-01-07'), hue('b', '2027-01-11'), hue('alt', '2026-12-22')] })
  assert.deepEqual(p.stufen.heute.map(a => a.key), ['hue-a'])
  assert.equal(stufenTitel(heute).heute, 'Für Donnerstag, 7. Jänner')
  assert.equal(p.versaeumt.length, 0, 'in den Ferien keine Vorhaltungen')
  assert.equal(stufenTitel('2027-01-06').heute, 'Für Donnerstag')
  assert.equal(naechsterSchultag('2027-05-05'), '2027-05-10', 'Himmelfahrt und schulautonomer Freitag')
})
