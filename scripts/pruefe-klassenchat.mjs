// Prüft die Zugriffsregeln des Klassenchats mit ECHTEN Anmeldungen von
// Testkonten der 1t und 4t (nie mit Konten echter Klassen).
// Anmeldung per Service-Key: kurzlebiger Magic-Link, nichts wird verschickt.
// Am Ende werden alle Testnachrichten wieder gelöscht.
//
// Aufruf: node --env-file=.env.local scripts/pruefe-klassenchat.mjs
import { createClient } from '@supabase/supabase-js'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })

const K1T = 'b0f8dcdf-7660-4423-b1c4-cb6a34c792a4'
const KONTEN = {
  kind: '2e84d4d8-606f-41ca-9518-12db7efce5d6',      // Emily Johnson, 1t
  kind2: '030ba545-9955-433e-bd14-e270ff74e3b8',     // Ryan Wilson, 1t
  eltern: 'c5c6b36e-a1be-4a4b-b7f9-0212c5325ced',    // Elternteil von Emily
  lp: 'be9df56c-c657-496a-934f-471bade76c02',        // Maria Mustermann (Test-LP)
  fremd: 'dc3bba45-54c3-4f1f-affe-246c7a6fd150',     // Lena Hofer, 4t
}

async function anmelden(userId) {
  const { data: u } = await admin.auth.admin.getUserById(userId)
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: u.user.email })
  if (error) throw error
  const c = createClient(URL, ANON, { auth: { persistSession: false } })
  const { error: e2 } = await c.auth.verifyOtp({ token_hash: data.properties.hashed_token, type: 'magiclink' })
  if (e2) throw e2
  return c
}

let ok = 0, fehler = 0
function pruefe(name, bedingung, info = '') {
  if (bedingung) { ok++; console.log(`  ✔ ${name}`) }
  else { fehler++; console.log(`  ✘ ${name} ${info}`) }
}

const zeitOffen = (await admin.rpc('chat_is_open')).data
const { data: einst } = await admin.from('class_chat_settings').select('*').eq('class_id', K1T).single()
const offen = zeitOffen || !!einst?.test_ignore_hours
console.log(`Chat für Kinder gerade ${offen ? 'OFFEN' : 'ZU'}${einst?.test_ignore_hours ? ' (Testmodus)' : ''}\n`)

const c = {}
for (const [rolle, id] of Object.entries(KONTEN)) c[rolle] = await anmelden(id)
const testIds = []

console.log('Lehrperson')
const lpNachricht = await c.lp.from('class_chat_messages').insert({ class_id: K1T, author_id: KONTEN.lp, body: '[Test] Hallo Klasse' }).select().single()
pruefe('LP schreibt (auch außerhalb der Zeiten)', !lpNachricht.error, lpNachricht.error?.message)
if (lpNachricht.data) testIds.push(lpNachricht.data.id)
const fremdAutor = await c.lp.from('class_chat_messages').insert({ class_id: K1T, author_id: KONTEN.kind, body: '[Test] gefälscht' }).select()
pruefe('LP kann nicht im Namen eines Kindes schreiben', !!fremdAutor.error)

console.log('\nKind 1t')
const kindLiest = await c.kind.from('class_chat_messages').select('id').eq('class_id', K1T)
pruefe('Kind liest den Chat', !kindLiest.error && kindLiest.data.some(n => n.id === lpNachricht.data?.id))
const kindSchreibt = await c.kind.from('class_chat_messages').insert({ class_id: K1T, author_id: KONTEN.kind, body: '[Test] Kind' }).select().single()
if (offen) {
  pruefe('Kind schreibt (Chat offen)', !kindSchreibt.error, kindSchreibt.error?.message)
  if (kindSchreibt.data) testIds.push(kindSchreibt.data.id)
} else {
  pruefe('Kind kann außerhalb der Zeiten NICHT schreiben', !!kindSchreibt.error)
  if (kindSchreibt.data) testIds.push(kindSchreibt.data.id)
}
const kindPause = await c.kind.from('class_chat_settings').update({ paused: false }).eq('class_id', K1T).select()
pruefe('Kind kann Einstellungen nicht ändern', !kindPause.error && kindPause.data.length === 0)
const kindAusblenden = await c.kind.from('class_chat_hidden').insert({ message_id: lpNachricht.data.id, class_id: K1T, hidden_by: KONTEN.kind })
pruefe('Kind kann nicht ausblenden', !!kindAusblenden.error)
const kindStummt = await c.kind.from('class_chat_mutes').insert({ class_id: K1T, user_id: KONTEN.kind2, until: new Date(Date.now() + 3600e3).toISOString() })
pruefe('Kind kann niemanden stummschalten', !!kindStummt.error)
const meldung = await c.kind.from('class_chat_reports').insert({ message_id: lpNachricht.data.id, class_id: K1T, reported_by: KONTEN.kind }).select().single()
pruefe('Kind kann melden (auch nachts)', !meldung.error, meldung.error?.message)
const meldungKind2 = await c.kind2.from('class_chat_reports').select('id').eq('class_id', K1T)
pruefe('Anderes Kind sieht fremde Meldungen nicht', !meldungKind2.error && meldungKind2.data.length === 0)
const meldungLp = await c.lp.from('class_chat_reports').select('id').eq('id', meldung.data?.id ?? '00000000-0000-0000-0000-000000000000')
pruefe('LP sieht die Meldung', meldungLp.data?.length === 1)
const kindReagiert = await c.kind.from('class_chat_reactions').insert({ message_id: lpNachricht.data.id, user_id: KONTEN.kind, class_id: K1T, emoji: '👍' })
pruefe(offen ? 'Kind reagiert (offen)' : 'Kind kann außerhalb der Zeiten nicht reagieren', offen ? !kindReagiert.error : !!kindReagiert.error)
const lpReagiert = await c.lp.from('class_chat_reactions').insert({ message_id: lpNachricht.data.id, user_id: KONTEN.lp, class_id: K1T, emoji: '💩' })
pruefe('Fremdes Emoji wird abgelehnt', !!lpReagiert.error)

console.log('\nAusblenden')
const versteckt = await c.lp.from('class_chat_hidden').insert({ message_id: lpNachricht.data.id, class_id: K1T, hidden_by: KONTEN.lp })
pruefe('LP blendet aus', !versteckt.error, versteckt.error?.message)
const kind2Sieht = await c.kind2.from('class_chat_messages').select('id').eq('id', lpNachricht.data.id)
pruefe('Kind sieht ausgeblendete Nachricht nicht mehr', kind2Sieht.data?.length === 0)
const lpSieht = await c.lp.from('class_chat_messages').select('id').eq('id', lpNachricht.data.id)
pruefe('LP sieht sie weiterhin', lpSieht.data?.length === 1)

console.log('\nStummschalten und Pause')
const stumm = await c.lp.from('class_chat_mutes').upsert({ class_id: K1T, user_id: KONTEN.kind2, until: new Date(Date.now() + 3600e3).toISOString(), muted_by: KONTEN.lp })
pruefe('LP schaltet Kind stumm', !stumm.error, stumm.error?.message)
const stummSchreibt = await c.kind2.from('class_chat_messages').insert({ class_id: K1T, author_id: KONTEN.kind2, body: '[Test] stumm' }).select()
pruefe('Stummes Kind kann nicht schreiben', !!stummSchreibt.error)
const stummSieht = await c.kind2.from('class_chat_mutes').select('user_id').eq('class_id', K1T)
pruefe('Stummes Kind sieht nur die eigene Stummschaltung', stummSieht.data?.length === 1)
const kind1SiehtStumm = await c.kind.from('class_chat_mutes').select('user_id').eq('class_id', K1T)
pruefe('Andere Kinder sehen nicht, wer stumm ist', kind1SiehtStumm.data?.length === 0)
const lpStummtLp = await c.lp.from('class_chat_mutes').upsert({ class_id: K1T, user_id: KONTEN.lp, until: new Date().toISOString() })
pruefe('Lehrpersonen lassen sich nicht stummschalten', !!lpStummtLp.error)
await c.lp.from('class_chat_mutes').delete().eq('class_id', K1T).eq('user_id', KONTEN.kind2)
const pause = await c.lp.from('class_chat_settings').update({ paused: true, pause_text: '[Test]' }).eq('class_id', K1T).select()
pruefe('LP pausiert', pause.data?.length === 1)
const kindInPause = await c.kind.from('class_chat_messages').insert({ class_id: K1T, author_id: KONTEN.kind, body: '[Test] Pause' }).select()
pruefe('Kind kann in der Pause nicht schreiben', !!kindInPause.error)
const lpInPause = await c.lp.from('class_chat_messages').insert({ class_id: K1T, author_id: KONTEN.lp, body: '[Test] LP in der Pause' }).select().single()
pruefe('LP kann in der Pause schreiben', !lpInPause.error)
if (lpInPause.data) testIds.push(lpInPause.data.id)
await c.lp.from('class_chat_settings').update({ paused: false, pause_text: null }).eq('class_id', K1T)

console.log('\nEinstellungen und Öffnungszeiten')
const hatZeiten = !(await admin.from('class_chat_settings').select('open_from').eq('class_id', K1T)).error
if (!hatZeiten) {
  console.log('  (übersprungen: feature-klassenchat-einstellungen.sql noch nicht eingespielt)')
} else {
  const vorher = (await admin.from('class_chat_settings').select('*').eq('class_id', K1T).single()).data
  try {
    const lpZeit = await c.lp.from('class_chat_settings').update({ open_from: 8 }).eq('class_id', K1T).select()
    pruefe('LP ändert die Öffnungszeit', !lpZeit.error && lpZeit.data?.length === 1)
    const unsinn = await c.lp.from('class_chat_settings').update({ open_from: 20, open_until: 19 }).eq('class_id', K1T).select()
    pruefe('Unsinnige Zeiten werden abgelehnt', !!unsinn.error)
    const kindZeit = await c.kind.from('class_chat_settings').update({ open_from: 0 }).eq('class_id', K1T).select()
    pruefe('Kind kann die Zeiten nicht ändern', !kindZeit.error && kindZeit.data.length === 0)
    const lpTest = await c.lp.from('class_chat_settings').update({ test_ignore_hours: false }).eq('class_id', K1T).select()
    pruefe('LP kann den Testmodus nicht umschalten', !!lpTest.error)

    // Zeiten wirklich durchgesetzt? Testmodus kurz aus, Fenster um „jetzt“ legen.
    const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
    await admin.from('class_chat_settings').update({ test_ignore_hours: false }).eq('class_id', K1T)
    const zu = h < 23 ? { open_from: h + 1, open_until: 24 } : { open_from: 0, open_until: 23 }
    await c.lp.from('class_chat_settings').update({ ...zu, open_weekend: true }).eq('class_id', K1T)
    const kindZu = await c.kind.from('class_chat_messages').insert({ class_id: K1T, author_id: KONTEN.kind, body: '[Test] zu' }).select()
    pruefe('Kind kann außerhalb der Klassenzeiten nicht schreiben', !!kindZu.error)
    if (kindZu.data?.[0]) testIds.push(kindZu.data[0].id)
    await c.lp.from('class_chat_settings').update({ open_from: h, open_until: h + 1, open_weekend: true }).eq('class_id', K1T)
    const kindOffen = await c.kind.from('class_chat_messages').insert({ class_id: K1T, author_id: KONTEN.kind, body: '[Test] offen' }).select()
    pruefe('Kind schreibt innerhalb der Klassenzeiten (auch am Wochenende)', !kindOffen.error)
    if (kindOffen.data?.[0]) testIds.push(kindOffen.data[0].id)

    const aus = await c.lp.from('class_chat_settings').update({ enabled: false }).eq('class_id', K1T).select()
    pruefe('LP schaltet den Chat aus', !aus.error && aus.data?.length === 1)
    const lpAus = await c.lp.from('class_chat_messages').insert({ class_id: K1T, author_id: KONTEN.lp, body: '[Test] aus' }).select()
    pruefe('Ausgeschaltet kann niemand schreiben', !!lpAus.error)
    if (lpAus.data?.[0]) testIds.push(lpAus.data[0].id)
    const an = await c.lp.from('class_chat_settings').update({ enabled: true }).eq('class_id', K1T).select()
    pruefe('LP schaltet ihn wieder ein', !an.error && an.data?.length === 1)
  } finally {
    // Ausgangszustand wiederherstellen (Testmodus, Zeiten, Freigabe)
    await admin.from('class_chat_settings').update({
      enabled: vorher.enabled, open_from: vorher.open_from, open_until: vorher.open_until,
      open_weekend: vorher.open_weekend, test_ignore_hours: vorher.test_ignore_hours,
    }).eq('class_id', K1T)
  }
}

console.log('\nEltern')
const elternLesen = await c.eltern.from('class_chat_messages').select('id').eq('class_id', K1T)
pruefe('Eltern lesen nichts', !elternLesen.error && elternLesen.data.length === 0)
const elternSchreiben = await c.eltern.from('class_chat_messages').insert({ class_id: K1T, author_id: KONTEN.eltern, body: '[Test] Eltern' }).select()
pruefe('Eltern können nicht schreiben', !!elternSchreiben.error)
const elternEinst = await c.eltern.from('class_chat_settings').select('*').eq('class_id', K1T)
pruefe('Eltern sehen keine Einstellungen', elternEinst.data?.length === 0)

console.log('\nKind einer anderen Klasse (4t)')
const fremdLiest = await c.fremd.from('class_chat_messages').select('id').eq('class_id', K1T)
pruefe('Fremdes Kind liest den 1t-Chat nicht', !fremdLiest.error && fremdLiest.data.length === 0)
const fremdSchreibt = await c.fremd.from('class_chat_messages').insert({ class_id: K1T, author_id: KONTEN.fremd, body: '[Test] fremd' }).select()
pruefe('Fremdes Kind kann nicht hineinschreiben', !!fremdSchreibt.error)
const fremdMeldet = await c.fremd.from('class_chat_reports').insert({ message_id: lpInPause.data?.id, class_id: K1T, reported_by: KONTEN.fremd })
pruefe('Fremdes Kind kann nicht melden', !!fremdMeldet.error)

console.log('\nAufräumen')
const weg = await admin.from('class_chat_messages').delete().in('id', testIds)
await admin.from('class_chat_reads').delete().in('user_id', Object.values(KONTEN))
await admin.from('class_chat_settings').update({ paused: false, pause_text: null }).eq('class_id', K1T)
pruefe(`${testIds.length} Testnachrichten gelöscht`, !weg.error)

console.log(`\n${ok} bestanden, ${fehler} fehlgeschlagen`)
process.exit(fehler ? 1 : 0)
