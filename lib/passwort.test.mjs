import test from 'node:test'
import assert from 'node:assert/strict'
import { neuesPasswort } from './passwort.ts'

test('Erstpasswort: zwei verschiedene Wörter und eine Zahl, gut abzutippen', () => {
  for (let i = 0; i < 500; i++) {
    const m = neuesPasswort().match(/^([a-z]+)-([a-z]+)-(\d{2})$/)
    assert.ok(m)
    assert.notEqual(m[1], m[2])
  }
})
test('Erstpasswort ist zufällig', () => {
  const s = new Set(Array.from({ length: 200 }, neuesPasswort))
  assert.ok(s.size > 190)
})
