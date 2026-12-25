import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SCHULFREI, schulfrei, wocheFrei } from './ferien.ts'
import { isSchoolday, stepSchoolday, schooldayOnOrBefore, todayISO, jetztWien, greeting, addDaysISO, getMondayOfWeek } from './date.ts'

test('Liste ist geordnet und ohne Überschneidung', () => {
  SCHULFREI.forEach((f, i) => { assert.ok(f.von <= f.bis); if (i) assert.ok(SCHULFREI[i - 1].bis < f.von, f.name) })
})
test('Ränder der Weihnachtsferien', () => {
  assert.equal(schulfrei('2026-12-23'), null)
  assert.equal(schulfrei('2026-12-24'), 'Weihnachtsferien')
  assert.equal(schulfrei('2027-01-06'), 'Weihnachtsferien')
  assert.equal(schulfrei('2027-01-07'), null)
})
test('Ganze Woche frei', () => {
  assert.equal(wocheFrei('2026-12-28'), 'Weihnachtsferien')
  assert.equal(wocheFrei('2026-10-26'), 'Herbstferien')
  assert.equal(wocheFrei('2027-01-04'), null)
  assert.equal(wocheFrei('2027-02-01'), 'Semesterferien')
})
test('Schultage überspringen Ferien und Wochenenden', () => {
  assert.equal(isSchoolday('2026-12-28'), false)
  assert.equal(stepSchoolday('2026-12-26', 1), '2027-01-07')
  assert.equal(schooldayOnOrBefore('2027-01-02'), '2026-12-23')
  assert.equal(stepSchoolday('2027-05-05', 1), '2027-05-10')
})
// Läuft auch mit TZ=UTC und TZ=America/New_York (npm run test:woche).
test('Heute ist der Wiener Kalendertag, egal wo der Server steht', () => {
  const nachts = new Date('2027-01-10T23:30:00Z') // Wien: Montag 0:30
  assert.equal(todayISO(nachts), '2027-01-11')
  assert.equal(addDaysISO(1, jetztWien(nachts)), '2027-01-12')
  assert.equal(getMondayOfWeek(jetztWien(nachts)), '2027-01-11')
  assert.equal(todayISO(new Date('2027-07-01T22:30:00Z')), '2027-07-02') // Sommerzeit
  assert.equal(greeting(jetztWien(new Date('2027-01-11T11:30:00Z'))), 'Guten Tag') // 12:30
})
test('Erinnerung: Ferien für das neue Schuljahr eintragen', { skip: Date.now() < Date.parse('2027-08-01') }, () => {
  assert.ok(SCHULFREI.some(f => f.von > '2027-09-06'), 'lib/ferien.ts: Ferien 2027/28 fehlen')
})
