// Tests für die neue Flamme (lib/flammeNeu.ts). Ausführen: npm run test:woche
// Kalender: 2026-12-07 ist ein Montag.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { berechneFeuer, naechsterStand, zaehle, feuerSatz, rueckblickSatz, feuerPush, groesse, bisNaechsteStufe } from './flammeNeu.ts'

const plus = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
let nr = 0
// n HÜ in der Woche ab Montag m, davon d erledigt (fällig Mittwoch)
const woche = (m, d, n) => Array.from({ length: n }, (_, i) => ({ id: `h${nr++}`, kurz: 'M', titel: 'x', due: plus(m, 2), done: i < d }))
const W = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']
const f = (hue, fehltage = [], heute = '2026-12-08') => berechneFeuer({ heute, start: '2026-09-07', hue, fehltage })
const z = (drin, offen, verpasst) => ({ drin, offen, verpasst, gesamt: drin + offen + verpasst })

test('Alles wächst, Hälfte hält, weniger eine Stufe kleiner', () => {
  assert.deepEqual(naechsterStand(4, 3, 3), { wochen: 5, ergebnis: 'gewachsen' })
  assert.deepEqual(naechsterStand(4, 2, 4), { wochen: 4, ergebnis: 'gehalten' })
  assert.deepEqual(naechsterStand(4, 1, 3), { wochen: 2, ergebnis: 'kleiner' })
  assert.deepEqual(naechsterStand(13, 0, 3), { wochen: 7, ergebnis: 'kleiner' })
})

test('Geht nie aus: ein Funke bleibt ein Funke', () => {
  let w = 1
  for (let i = 0; i < 5; i++) w = naechsterStand(w, 0, 4).wochen
  assert.equal(w, 1)
})

test('Erster Funke schon ab der Hälfte, darunter bleibt es dunkel', () => {
  assert.deepEqual(naechsterStand(0, 1, 2), { wochen: 1, ergebnis: 'entzuendet' })
  assert.deepEqual(naechsterStand(0, 1, 3), { wochen: 0, ergebnis: 'dunkel' })
})

test('Verlauf über mehrere Wochen, Rekord bleibt', () => {
  const r = f([...woche(W[0], 2, 2), ...woche(W[1], 2, 2), ...woche(W[2], 1, 2), ...woche(W[3], 3, 3), ...woche(W[4], 1, 1), ...woche(W[5], 0, 3)])
  assert.deepEqual(r.verlauf.map(v => v.nachher), [1, 2, 2, 3, 4, 2])
  assert.equal(r.wochen, 2); assert.equal(r.rekord, 4)
})

test('Wochen ohne HÜ pausieren', () => {
  const r = f([...woche(W[0], 1, 1), ...woche(W[7], 1, 1)])
  assert.equal(r.wochen, 2); assert.equal(r.verlauf.length, 2)
})

test('Krank: Offenes zählt nicht, Erledigtes schon', () => {
  const machtag = plus(W[7], 1)
  assert.equal(f(woche(W[7], 0, 3), [machtag]).verlauf.length, 0)
  const r = f(woche(W[7], 1, 3), [machtag])
  assert.equal(r.verlauf[0].gesamt, 1); assert.equal(r.verlauf[0].ergebnis, 'entzuendet')
})

test('Laufende Woche: drin, offen, verpasst; am Fälligkeitstag ist es vorbei', () => {
  const hue = [
    { id: 'a', kurz: 'M', titel: '', due: '2026-11-18', done: true },
    { id: 'b', kurz: 'D', titel: '', due: '2026-11-18', done: false },
    { id: 'c', kurz: 'E', titel: '', due: '2026-11-19', done: false },
    { id: 'd', kurz: 'E', titel: '', due: '2026-11-23', done: false }, // Montag: Machtag Freitag
    { id: 'e', kurz: 'E', titel: '', due: '2026-11-24', done: false }, // nächste Woche
  ]
  const r = f(hue, [], '2026-11-18')
  assert.deepEqual(r.woche.holz.map(h => [h.id, h.status, h.tag]), [['a', 'drin', '2026-11-17'], ['b', 'verpasst', '2026-11-17'], ['c', 'offen', '2026-11-18'], ['d', 'offen', '2026-11-20']])
  assert.deepEqual(zaehle(r.woche.holz), z(1, 2, 1))
  assert.deepEqual(r.vorrat.map(h => h.id), ['e'])
  // Am Wochenende gehört die HÜ für Montag noch dazu
  assert.equal(f(hue, [], '2026-11-22').woche.holz.find(h => h.id === 'd').status, 'offen')
})

test('Die HÜ für Montag der ersten Schulwoche fällt vor den Start weg', () => {
  assert.equal(berechneFeuer({ heute: '2026-12-08', start: '2026-12-07', hue: [{ id: 'a', kurz: 'M', titel: '', due: '2026-12-07', done: false }], fehltage: [] }).verlauf.length, 0)
})

test('Größe wächst mit jeder vollen Woche', () => {
  for (let w = 0; w < 12; w++) assert.ok(groesse(w + 1) > groesse(w), `Woche ${w}`)
  assert.equal(groesse(12), 1); assert.equal(groesse(30), 1)
  assert.deepEqual(bisNaechsteStufe(5), { name: 'Feuer', fehlen: 2 })
  assert.equal(bisNaechsteStufe(12), null)
})

test('Satz passt zur Montagsentscheidung (alle Fälle bis 7 HÜ)', () => {
  for (const wochen of [0, 1, 2, 5, 12]) for (let d = 0; d <= 7; d++) for (let o = 0; o + d <= 7; o++) for (let v = 0; v + o + d <= 7; v++) {
    const s = z(d, o, v)
    if (s.gesamt === 0) continue
    const { titel, text } = feuerSatz(s, wochen)
    const m = titel.match(/^Noch (\d+) HÜ, dann (wächst|hält) sie$/)
    if (m) {
      const n = +m[1], erg = naechsterStand(wochen, d + n, s.gesamt)
      assert.ok(n >= 1 && n <= o)
      assert.equal(erg.ergebnis, m[2] === 'wächst' ? 'gewachsen' : 'gehalten', `${JSON.stringify(s)} ${titel}`)
    }
    const h = text.match(/^Schon mit (\d+) davon hält/)
    if (h) assert.ok(naechsterStand(wochen, d + +h[1], s.gesamt).wochen >= wochen)
    if (/Genug Holz zum Halten/.test(text) || titel === 'Deine Flamme hält') assert.ok(naechsterStand(wochen, d, s.gesamt).wochen >= wochen)
    if (/wird etwas kleiner/.test(titel)) assert.equal(naechsterStand(wochen, d + o, s.gesamt).ergebnis, 'kleiner')
    if (/reicht das Holz nicht/.test(titel)) assert.equal(naechsterStand(wochen, d + o, s.gesamt).ergebnis, 'dunkel')
    assert.ok(!/—/.test(titel + text))
  }
})

test('Montagssatz vergleicht nur mit sich selbst', () => {
  const r = f([...woche(W[5], 1, 2), ...woche(W[6], 3, 3)])
  assert.deepEqual(rueckblickSatz(r.verlauf, '2026-11-30'), { titel: 'Neue Stufe: Flämmchen!', text: 'Letzte Woche: 3 von 3 HÜ. Davor: 1 von 2.' })
  assert.match(rueckblickSatz(r.verlauf, '2026-12-07').text, /^Vor der Pause: 3 von 3/)
  assert.equal(rueckblickSatz([], '2026-12-07'), null)
  const schwach = f([...woche(W[6], 1, 1), ...woche(W[7], 0, 3)])
  assert.deepEqual(rueckblickSatz(schwach.verlauf, '2026-12-07'), { titel: 'Dein Funke glüht weiter', text: 'Letzte Woche: 0 von 3 HÜ. Mit der nächsten HÜ geht es wieder los.' })
})

test('Donnerstags-Nachricht: nächster erreichbarer Schritt', () => {
  const feuer = (wochen, holz) => ({ wochen, stufe: 1, rekord: 1, verlauf: [], vorrat: [], woche: { montag: '', holz: holz.map((status, i) => ({ id: `${i}`, kurz: i % 2 ? 'D' : 'M', titel: '', tag: '', status })) } })
  assert.equal(feuerPush(feuer(3, ['drin', 'offen'])), 'Noch 1 HÜ, dann wächst deine Flamme · D')
  assert.equal(feuerPush(feuer(3, ['verpasst', 'offen', 'offen', 'verpasst'])), 'Noch 2 HÜ, dann hält deine Flamme · D, M')
  assert.equal(feuerPush(feuer(3, ['drin', 'drin'])), null)
  assert.equal(feuerPush(feuer(3, ['verpasst', 'verpasst', 'offen', 'verpasst'])), 'Noch offen: M')
})

test('Ferien: Offenes für freie Tage zählt nicht, Erledigtes schon', () => {
  const due = { id: 'n', kurz: 'E', titel: '', due: '2027-01-07' } // gleich nach den Weihnachtsferien
  const davor = woche('2026-12-14', 2, 2)
  const offen = f([...davor, { ...due, done: false }], [], '2027-01-11')
  assert.equal(offen.verlauf.length, 1); assert.equal(offen.wochen, 1)
  assert.equal(f([...davor, { ...due, done: true }], [], '2027-01-11').wochen, 2)
  // Eine HÜ für den zweiten Schultag zählt ganz normal
  assert.equal(f([...davor, { ...due, due: '2027-01-08', done: false }], [], '2027-01-11').verlauf.length, 2)
  assert.equal(feuerSatz(z(0, 0, 0), 3, '2026-12-28').titel, 'Deine Flamme macht Ferien')
})

test('Neu in der Klasse: Offenes von vor dem Eintritt zählt nicht', () => {
  const hue = [...woche(W[5], 0, 3), ...woche(W[7], 2, 2)]
  const r = berechneFeuer({ heute: '2026-12-08', start: '2026-09-07', hue, fehltage: [], eintritt: '2026-11-25' })
  assert.deepEqual(r.verlauf.map(v => v.montag), [W[7]]); assert.equal(r.wochen, 1)
  assert.equal(f(hue).verlauf.length, 2)
})
