import test from 'node:test'
import assert from 'node:assert/strict'
import { baueMenue, bereichReiter } from './menue.ts'

const alt = {
  teacher: ['/', '/hausaufgaben', '/gruppen', '/anwesenheit', '/dienste', '/stundenplan', '/planung', '/mitteilungsheft', '/chat', '/erinnerungen', '/termine', '/klasse'],
  student: ['/', '/chat', '/hausaufgaben', '/stundenplan', '/dienste', '/erinnerungen', '/termine', '/meine-klasse'],
  parent: ['/', '/hausaufgaben', '/stundenplan', '/anwesenheit', '/dienste', '/gut-zu-wissen', '/mitteilungsheft', '/erinnerungen', '/termine'],
}
const alles = { chatSichtbar: true, gutZuWissenSichtbar: true }

for (const rolle of ['teacher', 'student', 'parent']) {
  test(`${rolle}: jede bisherige Seite bleibt erreichbar, am Computer und am Handy`, () => {
    const m = baueMenue(rolle, alles)
    assert.deepEqual([...new Set(m.seite.flatMap(x => x.familie))].sort(), [...alt[rolle]].sort())
    assert.deepEqual([...m.leiste, ...m.mehr].map(x => x.href).sort(), [...alt[rolle]].sort())
  })
  test(`${rolle}: Leiste hat immer vier Ziele, auch ohne Chat, nichts doppelt`, () => {
    for (const s of [alles, {}]) {
      const m = baueMenue(rolle, s)
      assert.equal(m.leiste.length, 4)
      const h = [...m.leiste, ...m.mehr].map(x => x.href)
      assert.equal(new Set(h).size, h.length)
    }
  })
  test(`${rolle}: zusammengelegte Seiten sind über Reiter erreichbar`, () => {
    for (const x of baueMenue(rolle, alles).seite) {
      if (x.familie.length < 2) continue
      for (const pfad of x.familie) assert.deepEqual(bereichReiter(rolle, pfad).map(r => r.href), x.familie)
    }
  })
}

test('Neue Erinnerung: gemeinsamer Punkt führt direkt zu den Erinnerungen', () => {
  const punkt = s => baueMenue('parent', s).seite.find(x => x.familie.includes('/termine'))
  assert.equal(punkt({}).href, '/termine')
  assert.equal(punkt({ erinnerungen: 2 }).href, '/erinnerungen')
  assert.equal(punkt({ erinnerungen: 2 }).badge, 2)
})

test('Lehrperson: Chat steht in der Leiste, ohne Chat die Anwesenheit', () => {
  const l = s => baueMenue('teacher', s).leiste.map(x => x.href)
  assert.ok(l(alles).includes('/chat'))
  assert.ok(l({}).includes('/anwesenheit'))
})

test('Wortreise nur bei Kindern, deren Klasse sie nutzt', () => {
  const hat = (r, s) => { const m = baueMenue(r, s); return [m.seite, m.mehr].map(l => l.some(x => x.href === '/training')) }
  assert.deepEqual(hat('student', { wortreiseSichtbar: true }), [true, true])
  assert.deepEqual(hat('student', {}), [false, false])
  assert.deepEqual(hat('teacher', { wortreiseSichtbar: true }), [false, false])
})

test('Eltern und Kinder sehen keine Reiter für Lehrerseiten', () => {
  for (const r of ['student', 'parent']) assert.deepEqual(bereichReiter(r, '/dienste'), [])
})
