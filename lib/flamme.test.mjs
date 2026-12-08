// Tests für die Flamme (lib/flamme.ts). Ausführen: npm run test:woche
// Kalender: 2026-12-07 ist ein Montag.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { berechneFlamme, montagVon, wocheDerHue, stufeFuer, flammeSatz } from './flamme.ts'

// HÜ fällig am Mittwoch der Woche ab Montag m
const mi = m => { const d = new Date(`${m}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 2); return d.toISOString().slice(0, 10) }
const W = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']
const HEUTE = '2026-12-08'
const gut = m => ({ due: mi(m), done: true })
const schwach = m => ({ due: mi(m), done: false })
const f = (hue, fehltage = []) => berechneFlamme({ heute: HEUTE, start: W[0], hue, fehltage })

test('Montag und HÜ-Woche: Montags-HÜ gehört in die Vorwoche (Machtag Freitag)', () => {
  assert.equal(montagVon('2026-12-10'), '2026-12-07')
  assert.equal(montagVon('2026-12-13'), '2026-12-07')
  assert.equal(wocheDerHue('2026-12-14'), '2026-12-07')
})

test('Stufen: 1 Funke, 2 Flämmchen, 4 Flamme, 7 Feuer, 12 blaues Feuer', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 6, 7, 11, 12, 30].map(stufeFuer), [0, 1, 2, 2, 3, 3, 4, 4, 5, 5])
})

test('Fünf gute Wochen: brennt seit 5, Stufe Flamme', () => {
  const r = f(W.map(gut))
  assert.equal(r.wochen, 5); assert.equal(r.zustand, 'brennt'); assert.equal(r.stufe, 3)
})

test('Eine schwache Woche: glimmt, Zähler bleibt', () => {
  const r = f([gut(W[0]), gut(W[1]), gut(W[2]), schwach(W[3]), gut(W[3]), { due: '2026-12-08', done: true }])
  // W[3] hat eine offene HÜ, W[4] keine HÜ (Pause)
  assert.equal(r.zustand, 'glimmt'); assert.equal(r.wochen, 3)
})

test('Zwei schwache Wochen in Folge: aus, Rekord bleibt', () => {
  const r = f([gut(W[0]), gut(W[1]), schwach(W[2]), schwach(W[3])])
  assert.equal(r.zustand, 'aus'); assert.equal(r.wochen, 0); assert.equal(r.laengste, 2)
  assert.match(flammeSatz(r), /Rekord: 2 Wochen/)
})

test('Ferienwochen ohne HÜ pausieren, zwei schwache mit Pause dazwischen zählen als Folge', () => {
  const r = f([gut(W[0]), schwach(W[1]), schwach(W[3])])
  assert.equal(r.zustand, 'aus')
  const p = f([gut(W[0]), gut(W[2])])
  assert.equal(p.wochen, 2); assert.equal(p.zustand, 'brennt')
})

test('Entschuldigter Fehltag am Machtag: HÜ zählt nicht', () => {
  const h = schwach(W[4])
  const machtag = '2026-12-01'
  const r = f([gut(W[3]), h], [machtag])
  assert.equal(r.zustand, 'brennt'); assert.equal(r.wochen, 1)
})

test('Laufende Woche zählt noch nicht', () => {
  const r = f([{ due: '2026-12-09', done: false }])
  assert.equal(r.zustand, 'aus'); assert.equal(r.laengste, 0)
})

test('Neue Stufe und wieder groß', () => {
  const neu = f([gut(W[3]), gut(W[4])])
  assert.equal(neu.neueStufe, true); assert.match(flammeSatz(neu), /ein Flämmchen/)
  const wieder = f([gut(W[2]), schwach(W[3]), gut(W[4])])
  assert.equal(wieder.wiederGross, true); assert.equal(wieder.wochen, 2)
})
