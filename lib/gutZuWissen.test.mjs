import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as g from './gutZuWissen.ts'

const H = '2026-12-23', E = '2027-08-31'
let n = 0
const ang = (o) => ({ id: `a${++n}`, student_id: 'k', art: 'allergie', body: 'Nüsse', zusatz: null, notfall: false, valid_until: E, status: 'aktiv', created_by: 'e', created_at: '2026-12-01T10:00:00Z', confirmed_by: 'e', confirmed_at: '2026-12-01T10:00:00Z', message_id: null, ...o })
const erl = (antwort, um, o) => ({ id: `e${++n}`, student_id: 'k', frage: 'website', fassung: 2, antwort, answered_by: 'mama', answered_at: um, valid_until: E, removed_at: null, ...o })
const web = g.findeFrage('website')

test('Schuljahr endet am 31. August', () => {
  assert.equal(g.schuljahrEnde('2026-12-23'), '2027-08-31')
  assert.equal(g.schuljahrEnde('2027-08-31'), '2027-08-31')
  assert.equal(g.schuljahrEnde('2027-09-01'), '2028-08-31')
})

test('Der letzte Tag zählt noch mit', () => {
  assert.equal(g.istGueltig(ang({ valid_until: H }), H), true)
  assert.equal(g.istGueltig(ang({ valid_until: '2026-12-22' }), H), false)
  assert.equal(g.istGueltig(ang({ status: 'vorschlag' }), H), false)
})

test('Ablauf: drei Tage vorher, nie zum Schuljahresende', () => {
  assert.equal(g.laeuftBaldAb(ang({ valid_until: '2026-12-26' }), H), true)
  assert.equal(g.laeuftBaldAb(ang({ valid_until: '2026-12-27' }), H), false)
  assert.equal(g.laeuftBaldAb(ang({}), '2027-08-30'), false)
})

test('Offen ist kein Ja, alte Fassung und altes Schuljahr zählen nicht', () => {
  assert.equal(g.stand([], 'k', web, H), 'offen')
  assert.equal(g.stand([erl(true, '2026-10-01', { fassung: 1 })], 'k', web, H), 'offen')
  assert.equal(g.stand([erl(true, '2025-10-01', { valid_until: '2026-08-31' })], 'k', web, H), 'offen')
  assert.equal(g.stand([erl(true, '2026-10-01', { student_id: 'anderes' })], 'k', web, H), 'offen')
})

test('Die neueste Antwort gilt, bei Uneinigkeit der Eltern Nein', () => {
  const ja = erl(true, '2026-10-02'), nein = erl(false, '2026-10-01')
  assert.equal(g.stand([ja, nein], 'k', web, H), 'ja')
  assert.equal(g.stand([ja, erl(false, '2026-09-20', { answered_by: 'papa' })], 'k', web, H), 'nein')
})

test('Widerruf: nur wenn das Ja länger stand und noch nichts erledigt ist', () => {
  const ja = erl(true, '2026-10-01T08:00:00Z'), nein = erl(false, '2026-11-01T08:00:00Z')
  assert.deepEqual(g.offeneWiderrufe([ja, nein]).map(w => w.id), [nein.id])
  assert.deepEqual(g.offeneWiderrufe([ja, erl(false, '2026-10-01T08:05:00Z')]), [])
  assert.deepEqual(g.offeneWiderrufe([ja, { ...nein, removed_at: '2026-11-02' }]), [])
  assert.deepEqual(g.offeneWiderrufe([erl(false, '2026-10-01')]), [])
  assert.deepEqual(g.offeneWiderrufe([ja, nein, erl(true, '2026-11-05T08:00:00Z')]), [])
})

test('Widerruf: zweites Nein öffnet einen erledigten Fall nicht neu', () => {
  const ja = erl(true, '2026-10-01T08:00:00Z'), nein = erl(false, '2026-11-01T08:00:00Z', { removed_at: '2026-11-02' })
  assert.deepEqual(g.offeneWiderrufe([ja, nein, erl(false, '2026-12-01T08:00:00Z')]), [])
})

test('Widerruf im neuen Schuljahr zählt auch: das Bild ist noch online', () => {
  const alt = erl(true, '2026-10-01T08:00:00Z'), neu = erl(false, '2027-09-10T08:00:00Z', { valid_until: '2028-08-31' })
  assert.equal(g.offeneWiderrufe([alt, neu]).length, 1)
})

test('Widerruf: erstes Nein des anderen Elternteils zählt', () => {
  const papa = erl(true, '2026-10-01T08:00:00Z', { answered_by: 'papa' }), mama = erl(false, '2026-12-20T08:00:00Z')
  assert.deepEqual(g.offeneWiderrufe([papa, mama]).map(w => w.id), [mama.id])
  // Papas späteres Ja ändert nichts, es gilt weiter Nein.
  assert.equal(g.offeneWiderrufe([papa, mama, erl(true, '2026-12-21T08:00:00Z', { answered_by: 'papa' })]).length, 1)
  // Galt nie Ja, gibt es nichts zu entfernen.
  assert.deepEqual(g.offeneWiderrufe([erl(false, '2026-10-01T08:00:00Z'), erl(true, '2026-10-02T08:00:00Z', { answered_by: 'papa' }), erl(false, '2026-12-01T08:00:00Z', { answered_by: 'papa' })]), [])
})

test('Widerruf: Nein, Ja, Nein in einer Minute bleibt ein Widerruf', () => {
  const r = [erl(true, '2026-10-01T08:00:00Z'), erl(false, '2026-12-20T08:00:00Z'), erl(true, '2026-12-20T08:00:20Z'), erl(false, '2026-12-20T08:00:40Z')]
  assert.deepEqual(g.offeneWiderrufe(r).map(w => w.id), [r[1].id])
})

test('Widerruf: ein Nein aus dem Vorjahr verdeckt das neue Ja nicht', () => {
  const N = { valid_until: '2028-08-31' }
  const r = [erl(false, '2026-10-01T08:00:00Z', { answered_by: 'papa' }), erl(true, '2027-09-10T08:00:00Z', N), erl(false, '2027-11-10T08:00:00Z', N)]
  assert.equal(g.offeneWiderrufe(r).length, 1)
})

test('Beispiele kommen dazu und löschen nichts', () => {
  assert.equal(g.tippeBeispiel('', 'Milch'), 'Milch')
  assert.equal(g.tippeBeispiel('Haselnüsse und Erdnüsse', 'Milch'), 'Haselnüsse und Erdnüsse, Milch')
  assert.equal(g.tippeBeispiel('Nüsse, Milch', 'Nüsse'), 'Milch')
  assert.equal(g.tippeBeispiel('x'.repeat(198), 'Milch'), 'x'.repeat(198))
  assert.equal(g.hatBeispiel('Haselnüsse', 'Nüsse'), false)
})

test('Ausflug zeigt jede Art: „Keine Angabe“ muss dort stimmen', () => {
  for (const a of g.ARTEN) assert.ok(g.SITUATIONEN.find(s => s.key === 'ausflug').arten.includes(a.art), a.art)
})

test('Situation: passende Arten, Notfall zuerst, Rest ohne Angabe', () => {
  const kinder = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  const l = [ang({ student_id: 'a', art: 'turnen' }), ang({ student_id: 'b', notfall: true }), ang({ student_id: 'c', art: 'heimweg' })]
  const r = g.fuerSituation(kinder, l, 'sport', H)
  assert.deepEqual(r.mit.map(x => x.kind.id), ['b', 'a'])
  assert.deepEqual(r.ohne.map(x => x.id), ['c'])
})

test('Jede Art kommt in mindestens einer Situation vor', () => {
  for (const a of g.ARTEN) assert.ok(g.SITUATIONEN.some(s => s.arten.includes(a.art)), a.art)
})

test('Foto-Check: offen steht bei nicht', () => {
  const z = [erl(true, '2026-10-01', { student_id: 'a' }), erl(false, '2026-10-01', { student_id: 'b' })]
  const r = g.fotoCheck([{ id: 'a' }, { id: 'b' }, { id: 'c' }], z, 'website', H)
  assert.deepEqual(r.duerfen.map(x => x.id), ['a'])
  assert.deepEqual(r.nicht.map(x => [x.kind.id, x.stand]), [['b', 'nein'], ['c', 'offen']])
})

test('Wortlaut passt in die Datenbank (höchstens 400 Zeichen)', () => {
  for (const f of [...g.FRAGEN, g.EINWILLIGUNG]) assert.ok(g.wortlaut(f).length <= 400 && /^[a-z_]{2,40}$/.test(f.key), f.key)
  assert.ok(g.wortlaut(g.FRAGEN[0]).startsWith(g.FOTO_RAHMEN))
})

test('Nein zur neuen Fassung meldet Bilder, die unter der alten erlaubt waren', () => {
  const alt = erl(true, '2026-10-01T08:00:00Z', { fassung: 1 }), neu = erl(false, '2026-12-24T08:00:00Z')
  assert.deepEqual(g.offeneWiderrufe([alt, neu]).map(w => w.id), [neu.id])
})

test('Neu seit dem letzten Blick', () => {
  const l = [ang({ confirmed_at: '2026-12-20T10:00:00+00:00' }), ang({ confirmed_at: '2026-12-10T10:00:00Z' })]
  assert.equal(g.neueAngaben(l, '2026-12-15T10:00:00Z', H).length, 1)
  assert.equal(g.neueAngaben(l, null, H).length, 2)
})

test('Turnfach und Klassen-Etikett', () => {
  for (const f of ['BuS', 'Turnen', 'Bewegung und Sport', 'BSP Knaben']) assert.ok(g.istTurnfach(f), f)
  for (const f of ['Biologie', 'Englisch', 'Business']) assert.ok(!g.istTurnfach(f), f)
  assert.ok(g.istKlasse('1t', '1t') && g.istKlasse('1a/1b', '1b') && g.istKlasse('1ab', '1b'))
  assert.ok(!g.istKlasse('2b', '1b') && !g.istKlasse('', '1b'))
})

test('Startseite: Geschwister bekommen einen Link, der umschaltet', () => {
  const kinder = [{ id: 'k', full_name: 'Mia M', class_id: 'A' }, { id: 't', full_name: 'Tom M', class_id: 'B' }]
  const alle = g.FRAGEN.map(f => erl(true, '2026-10-01', { frage: f.key, fassung: f.fassung }))
  const r = g.elternZeilen(kinder, 'k', [ang({ status: 'vorschlag', student_id: 't' })], alle, H)
  assert.deepEqual(r.map(x => x.key), ['t-vorschlag', 't-erlaubnis'])
  assert.match(r[0].href, /^\/api\/active-child\?childId=t&next=%2Fgut-zu-wissen$/)
  assert.ok(r[1].href.endsWith('next=%2Fgut-zu-wissen%23erlaubnisse'))
  assert.equal(g.elternZeilen(kinder, 't', [], alle, H)[0].href, '/gut-zu-wissen#erlaubnisse')
})
