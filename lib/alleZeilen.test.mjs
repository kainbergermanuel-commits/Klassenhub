import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alleZeilen } from './alleZeilen.ts'

const quelle = (n) => {
  const zeilen = Array.from({ length: n }, (_, i) => i)
  let abfragen = 0
  return { hole: async (von, bis) => { abfragen++; return { data: zeilen.slice(von, bis + 1), error: null } }, zeilen, abfragen: () => abfragen }
}

test('holt alle Zeilen in Reihenfolge, auch über der 1000er-Grenze', async () => {
  for (const [n, erwartet] of [[0, 1], [777, 1], [1000, 2], [1001, 2], [2500, 3]]) {
    const q = quelle(n)
    assert.deepEqual(await alleZeilen(q.hole), q.zeilen)
    assert.equal(q.abfragen(), erwartet)
  }
})

test('wirft bei einem Fehler auf einer späteren Seite statt halb zu liefern', async () => {
  const q = quelle(1500)
  await assert.rejects(alleZeilen(async (von, bis) => von === 0 ? q.hole(von, bis) : { data: null, error: { message: 'weg' } }), /weg/)
})
