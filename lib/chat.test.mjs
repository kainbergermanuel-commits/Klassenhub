// Tests für die Chatregeln (lib/chat.ts). Ausführen: npm run test:woche
// Zeiten sind UTC; Wien ist im Dezember UTC+1, im Juni UTC+2.
// 2026-12-14 ist ein Montag, 2026-12-18 ein Freitag.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chatOffen, chatOeffnetWieder, namensFarben, gehoertZusammen, chatName } from './chat.ts'

const t = (iso) => new Date(iso)

test('Öffnungszeiten: Werktag 7:00 bis 18:59 Wiener Zeit', () => {
  assert.equal(chatOffen(t('2026-12-14T05:59:00Z')), false) // Mo 6:59
  assert.equal(chatOffen(t('2026-12-14T06:00:00Z')), true)  // Mo 7:00
  assert.equal(chatOffen(t('2026-12-14T17:59:00Z')), true)  // Mo 18:59
  assert.equal(chatOffen(t('2026-12-14T18:00:00Z')), false) // Mo 19:00
})

test('Öffnungszeiten: Wochenende immer zu', () => {
  assert.equal(chatOffen(t('2026-12-19T10:00:00Z')), false) // Sa 11:00
  assert.equal(chatOffen(t('2026-12-20T10:00:00Z')), false) // So 11:00
})

test('Öffnungszeiten: Sommerzeit wird beachtet', () => {
  assert.equal(chatOffen(t('2026-06-15T05:00:00Z')), true)  // Mo 7:00 MESZ
  assert.equal(chatOffen(t('2026-06-15T16:59:00Z')), true)  // Mo 18:59 MESZ
  assert.equal(chatOffen(t('2026-06-15T17:00:00Z')), false) // Mo 19:00 MESZ
})

test('Wann öffnet der Chat wieder?', () => {
  assert.equal(chatOeffnetWieder(t('2026-12-14T05:00:00Z')), 'heute um 7 Uhr')     // Mo 6:00
  assert.equal(chatOeffnetWieder(t('2026-12-14T19:00:00Z')), 'morgen um 7 Uhr')    // Mo 20:00
  assert.equal(chatOeffnetWieder(t('2026-12-18T19:00:00Z')), 'am Montag um 7 Uhr') // Fr 20:00
  assert.equal(chatOeffnetWieder(t('2026-12-19T10:00:00Z')), 'am Montag um 7 Uhr') // Sa
  assert.equal(chatOeffnetWieder(t('2026-12-20T20:00:00Z')), 'morgen um 7 Uhr')    // So 21:00
})

test('Namensfarben: stabil und Nachbarn verschieden', () => {
  const m = [{ id: 'c', name: 'Clara' }, { id: 'a', name: 'Anna' }, { id: 'b', name: 'Ben' }]
  const f1 = namensFarben(m)
  const f2 = namensFarben([...m].reverse())
  assert.deepEqual(f1, f2)
  assert.notEqual(f1.a, f1.b)
  assert.notEqual(f1.b, f1.c)
})

test('Nachrichten zusammenfassen: gleiche Person, unter 5 Minuten', () => {
  const a = { author_id: 'x', created_at: '2026-12-14T10:00:00Z' }
  assert.equal(gehoertZusammen(a, { author_id: 'x', created_at: '2026-12-14T10:04:00Z' }), true)
  assert.equal(gehoertZusammen(a, { author_id: 'x', created_at: '2026-12-14T10:06:00Z' }), false)
  assert.equal(gehoertZusammen(a, { author_id: 'y', created_at: '2026-12-14T10:01:00Z' }), false)
  assert.equal(gehoertZusammen(undefined, a), false)
})

test('Namen: Kinder mit Vornamen, Lehrpersonen voll', () => {
  assert.equal(chatName('Leo Smith', false), 'Leo')
  assert.equal(chatName('Manuel Kainberger', true), 'Manuel Kainberger')
})

test('Vala: nur an Schultagen, Freitag wünscht ein schönes Wochenende', async () => {
  const { istChatTag, valaMorgen, valaAbend, chatTagZuEnde, chatMinute } = await import('./chat.ts')
  assert.equal(istChatTag('2026-12-14'), true)  // Mo
  assert.equal(istChatTag('2026-12-18'), true)  // Fr
  assert.equal(istChatTag('2026-12-19'), false) // Sa
  assert.equal(valaMorgen('2026-12-14'), valaMorgen('2026-12-14')) // gleicher Tag, gleicher Satz
  assert.match(valaAbend('2026-12-18'), /Wochenende/)
  assert.match(valaAbend('2026-12-14'), /Morgen um 7/)
  assert.equal(chatMinute('2026-12-14T18:05:00Z'), 19 * 60 + 5) // Wien UTC+1
  assert.equal(chatTagZuEnde('2026-12-14', t('2026-12-14T17:59:00Z')), false) // 18:59
  assert.equal(chatTagZuEnde('2026-12-14', t('2026-12-14T18:00:00Z')), true)  // 19:00
  assert.equal(chatTagZuEnde('2026-12-13', t('2026-12-14T08:00:00Z')), true)  // gestern
})

test('Eigene Zeiten der Klasse: 8–17 Uhr, Wochenende offen', async () => {
  const { chatOffen, chatOeffnetWieder, istChatTag, valaAbend, chatTagZuEnde, zeitenAus } = await import('./chat.ts')
  const z = zeitenAus({ open_from: 8, open_until: 17, open_weekend: true })
  assert.equal(chatOffen(t('2026-12-14T06:30:00Z'), z), false) // Mo 7:30
  assert.equal(chatOffen(t('2026-12-14T07:00:00Z'), z), true)  // Mo 8:00
  assert.equal(chatOffen(t('2026-12-14T16:00:00Z'), z), false) // Mo 17:00
  assert.equal(chatOffen(t('2026-12-19T10:00:00Z'), z), true)  // Sa 11:00
  assert.equal(chatOeffnetWieder(t('2026-12-18T19:00:00Z'), z), 'morgen um 8 Uhr') // Fr abends → Sa
  assert.equal(istChatTag('2026-12-19', z), true)
  assert.match(valaAbend('2026-12-18', z), /Morgen um 8/)
  assert.equal(chatTagZuEnde('2026-12-14', t('2026-12-14T16:00:00Z'), z), true)
  // Fehlende Spalten (Migration noch nicht eingespielt): Standard
  assert.deepEqual(zeitenAus({}), { von: 7, bis: 19, wochenende: false })
})
