// Tests für die Eltern-Sicht (lib/elternWoche.ts). Ausführen: npm run test:woche
// Kalender: 2026-12-08 ist ein Dienstag.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planeWoche } from './woche.ts'
import { brauchtEltern, elternHinweise, hatHinweise } from './elternWoche.ts'

const DI = '2026-12-08', MI = '2026-12-09', DO = '2026-12-10', MO2 = '2026-12-14'
const er = (id, date, title, description = null) => ({ id, title, description, date, time: null, seen: false })
const te = (id, start, category) => ({ id, title: id, category, start_date: start, end_date: start, all_day: true, start_time: null })
const hue = (id, due, done = false) => ({ id, title: id, subject: 'M', subject_short: 'M', subject_color: '#000', due, done })

test('Wortliste: Unterschrift und Geld ja, Turnsachen nein', () => {
  assert.equal(brauchtEltern({ title: 'Unterschrift Elternbrief', description: null }), true)
  assert.equal(brauchtEltern({ title: '5 € für das Theater mitbringen', description: null }), true)
  assert.equal(brauchtEltern({ title: 'Ausflug', description: 'Bitte Einverständniserklärung abgeben' }), true)
  assert.equal(brauchtEltern({ title: 'Turnsachen mitnehmen', description: null }), false)
  assert.equal(brauchtEltern({ title: 'Wichtelgeschenk mitbringen', description: null }), false)
})

test('Zu tun: Eltern-Erinnerungen der nächsten 5 Schultage, Elternabend und schulfrei mit Vorlauf', () => {
  const erinnerungen = [er('u', DO, 'Unterschrift Elternbrief'), er('t', MI, 'Turnsachen'), er('alt', '2026-12-07', 'Geld abgeben')]
  const termine = [te('ea', MO2, 'elternabend'), te('frei', '2026-12-24', 'frei'), te('ausflug', MI, 'ausflug'), te('sa', DO, 'schularbeit')]
  const plan = planeWoche({ heute: DI, hue: [], erinnerungen, termine })
  const h = elternHinweise(plan, { erinnerungen, termine }, DI)
  assert.deepEqual(h.zuTun.erinnerungen.map(r => r.id), ['u'])
  assert.deepEqual(h.zuTun.termine.map(t => t.id), ['ea', 'frei'])
  assert.deepEqual(h.gutZuWissen.pruefungen.map(t => t.id), ['sa'])
  assert.equal(hatHinweise(h), true)
})

test('Versäumt kommt aus derselben Regel wie beim Kind', () => {
  const plan = planeWoche({ heute: DI, hue: [hue('weg', DI), hue('ok', DI, true)], erinnerungen: [], termine: [] })
  const h = elternHinweise(plan, { erinnerungen: [], termine: [] }, DI)
  assert.deepEqual(h.gutZuWissen.versaeumt.map(x => x.id), ['weg'])
})

test('Ruhige Woche: keine Hinweise', () => {
  const plan = planeWoche({ heute: DI, hue: [], erinnerungen: [], termine: [] })
  assert.equal(hatHinweise(elternHinweise(plan, { erinnerungen: [], termine: [] }, DI)), false)
})
