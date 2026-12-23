import { test } from 'node:test'
import assert from 'node:assert/strict'
import { weihnachtspost } from './weihnachtspost.ts'

const m = (x = {}) => ({ body: '🎄 Frohe Weihnachten! 🎄\n\nLiebe Eltern,\n\nDanke!', created_at: '2026-12-23T10:00:00Z', sender_id: 'l', parent_id: 'e', ...x })

test('Kopfzeile wird Titel, der Rest bleibt Text', () => {
  assert.deepEqual(weihnachtspost(m()), { titel: 'Frohe Weihnachten!', text: 'Liebe Eltern,\n\nDanke!' })
})
test('normale Nachrichten bleiben normal', () => {
  assert.equal(weihnachtspost(m({ body: 'Frohe Weihnachten! 🎄\nDanke' })), null)
  assert.equal(weihnachtspost(m({ body: '🎄 Frohe Weihnachten! 🎄' })), null)
})
test('nicht von Eltern, nicht außerhalb dieser Ferien', () => {
  assert.equal(weihnachtspost(m({ sender_id: 'e' })), null)
  assert.equal(weihnachtspost(m({ created_at: '2027-12-23T10:00:00Z' })), null)
})
