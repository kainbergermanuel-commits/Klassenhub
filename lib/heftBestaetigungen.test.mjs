import { test } from 'node:test'
import assert from 'node:assert/strict'
import { offeneBestaetigungen } from './heftBestaetigungen.ts'

const z = (id, class_id, created_at, body = 'Text') => ({ id, class_id, created_at, body })
const mia = { id: 'mia', full_name: 'Mia Muster', class_id: 'A' }
const tom = { id: 'tom', full_name: 'Tom Muster', class_id: 'B' }

test('Ein Kind: neueste zuerst, direkter Link, kein Name', () => {
  const r = offeneBestaetigungen([z('1', 'A', '2026-12-01'), z('2', 'A', '2026-12-05', 'Zeile 1\n\nZeile 2')], [mia], 'A')
  assert.deepEqual(r.map(x => x.id), ['2', '1'])
  assert.equal(r[0].text, 'Zeile 1 Zeile 2')
  assert.equal(r[0].href, '/mitteilungsheft?nachricht=2')
  assert.equal(r[0].childName, null)
})

test('Geschwister: Nachricht der anderen Klasse schaltet auf das richtige Kind um', () => {
  const [r] = offeneBestaetigungen([z('9', 'B', '2026-12-01')], [mia, tom], 'A')
  assert.equal(r.wechselt, true)
  assert.equal(r.childName, 'Tom')
  assert.equal(r.href, '/api/active-child?childId=tom&next=%2Fmitteilungsheft%3Fnachricht%3D9')
})

test('Heft einer Klasse ohne eigenes Kind wird nicht verlinkt', () => {
  assert.deepEqual(offeneBestaetigungen([z('1', 'X', '2026-12-01')], [mia], 'A'), [])
})
