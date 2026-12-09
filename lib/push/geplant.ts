import type { SupabaseClient } from '@supabase/supabase-js'
import type { PushPlan } from './recipients'
import { supervisionBreak } from '@/lib/supervisionSlots'
import { briefingText, flammeText, morgenText, vorabendText, zeile } from './zeitplan'
import { isHwForStudent } from '@/lib/homeworkScope'
import { effectiveDueDate } from '@/lib/streak'
import { naechsterSchultag, vorherigerSchultag } from '@/lib/woche'
import { zeigtMeineWoche } from '@/lib/vorschau'

// Pläne für die zeitgesteuerten Push-Nachrichten. Jeder Plan trägt einen
// Protokoll-Schlüssel (logKey): der Cron-Endpunkt verschickt nur, was unter
// diesem Schlüssel noch nicht in push_log steht.

export type GeplanterPush = PushPlan & { logKey: string }

type Erinnerung = { id: string; class_id: string; title: string; event_date: string; target_student_ids: string[] | null }

/** Eltern der betroffenen Kinder. Über parent_children (nicht
 *  profiles.child_id): Geschwister in zwei Klassen werden sonst übersprungen. */
async function elternVon(db: SupabaseClient, r: Erinnerung): Promise<string[]> {
  let kinder = r.target_student_ids ?? []
  if (!r.target_student_ids) {
    const { data } = await db.from('profiles').select('id').eq('class_id', r.class_id).eq('role', 'student')
    kinder = (data ?? []).map((k: { id: string }) => k.id)
  }
  if (kinder.length === 0) return []
  const { data } = await db.from('parent_children').select('parent_id').in('student_id', kinder)
  return [...new Set((data ?? []).map((p: { parent_id: string }) => p.parent_id))]
}

function tagLabel(datum: string, heute: string): string {
  const morgen = new Date(`${heute}T00:00:00Z`); morgen.setUTCDate(morgen.getUTCDate() + 1)
  if (datum === heute) return 'heute'
  if (datum === morgen.toISOString().slice(0, 10)) return 'morgen'
  return new Date(`${datum}T00:00:00Z`).toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC' })
}

/** Neue Erinnerungen (letzte 24 h, noch nicht vorbei) → Eltern, sofort. */
export async function planeNeueErinnerungen(db: SupabaseClient, heute: string): Promise<GeplanterPush[]> {
  const seit = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
  const { data } = await db.from('reminders')
    .select('id,class_id,title,event_date,target_student_ids')
    .gte('created_at', seit).gte('event_date', heute)
  const plaene: GeplanterPush[] = []
  for (const r of (data ?? []) as Erinnerung[]) {
    plaene.push({
      kind: 'reminders', classId: r.class_id, logKey: `erinnerung-${r.id}`,
      recipientIds: await elternVon(db, r),
      title: 'Neue Erinnerung',
      body: zeile([r.title, `für ${tagLabel(r.event_date, heute)}`]),
      url: `/api/active-class?classId=${r.class_id}&next=${encodeURIComponent('/')}`,
      tag: `erinnerung-${r.id}`,
    })
  }
  return plaene
}

/** Vorabend 18:00: je Elternteil EIN Push mit allen Erinnerungen für morgen. */
export async function planeVorabend(db: SupabaseClient, heute: string, morgen: string): Promise<GeplanterPush[]> {
  const { data } = await db.from('reminders')
    .select('id,class_id,title,event_date,target_student_ids').eq('event_date', morgen)
  const jeEltern = new Map<string, { classId: string; titel: string[] }>()
  for (const r of (data ?? []) as Erinnerung[]) {
    for (const p of await elternVon(db, r)) {
      const e = jeEltern.get(p) ?? { classId: r.class_id, titel: [] }
      e.titel.push(r.title)
      jeEltern.set(p, e)
    }
  }
  const plaene: GeplanterPush[] = []
  for (const [elternId, e] of jeEltern) {
    const body = vorabendText(e.titel)
    if (!body) continue
    plaene.push({
      kind: 'vorabend', classId: e.classId, logKey: `vorabend-${heute}-${elternId}`,
      recipientIds: [elternId], title: 'Für morgen', body, url: '/', tag: `vorabend-${heute}`,
    })
  }
  return plaene
}

/** Morgen-Briefing 7:15 für jede Lehrperson mit aktiviertem Gerät. Nur
 *  Anzahlen, keine Namen (Sperrbildschirm). Leerer Tag → kein Push. */
export async function planeBriefing(db: SupabaseClient, heute: string, wochentag: number): Promise<GeplanterPush[]> {
  const { data: subs } = await db.from('push_subscriptions' as never).select('user_id') as unknown as { data: { user_id: string }[] | null }
  const mitGeraet = [...new Set((subs ?? []).map(s => s.user_id))]
  if (mitGeraet.length === 0) return []
  const { data: lehrer } = await db.from('profiles').select('id').eq('role', 'teacher').in('id', mitGeraet)
  const plaene: GeplanterPush[] = []

  for (const { id } of (lehrer ?? []) as { id: string }[]) {
    const { data: tc } = await db.from('teacher_classes').select('class_id, classes(name)').eq('teacher_id', id)
    const klassen = ((tc ?? []) as unknown as { class_id: string; classes: { name: string } | null }[])
      .map(k => ({ id: k.class_id, name: k.classes?.name ?? '' }))
    if (klassen.length === 0) continue
    const ids = klassen.map(k => k.id)

    const [{ data: att }, { data: offen }, { data: aufs }, { data: sa }] = await Promise.all([
      db.from('attendance' as never).select('class_id,status').in('class_id', ids).eq('date', heute).neq('status', 'anwesend') as unknown as Promise<{ data: { class_id: string }[] | null }>,
      db.from('attendance' as never).select('id', { count: 'exact', head: false }).in('class_id', ids).is('confirmed_at', null).gte('date', heute) as unknown as Promise<{ data: unknown[] | null }>,
      db.from('teacher_supervisions' as never).select('break_slot,location').eq('teacher_id', id).eq('day', wochentag) as unknown as Promise<{ data: { break_slot: number; location: string | null }[] | null }>,
      db.from('events').select('class_id,title,subject_short').in('class_id', ids).eq('category', 'schularbeit').eq('start_date', heute),
    ])

    const text = briefingText({
      abwesend: klassen.map(k => ({ klasse: k.name, anzahl: (att ?? []).filter(a => a.class_id === k.id).length })),
      offeneMeldungen: (offen ?? []).length,
      aufsichten: (aufs ?? []).sort((a, b) => a.break_slot - b.break_slot)
        .map(a => zeile([supervisionBreak(a.break_slot).start, a.location ?? ''], 40).replace(' · ', ' ')),
      schularbeiten: ((sa ?? []) as { class_id: string; title: string; subject_short: string | null }[])
        .map(s => `${s.subject_short ?? s.title} ${klassen.find(k => k.id === s.class_id)?.name ?? ''}`.trim()),
    })
    if (!text) continue
    plaene.push({
      kind: 'briefing', classId: ids[0], logKey: `briefing-${heute}-${id}`,
      recipientIds: [id], title: 'Guten Morgen', body: text, url: '/', tag: `briefing-${heute}`,
    })
  }
  return plaene
}

type Hue = { id: string; class_id: string; due_date: string; subject: string | null; subject_short: string | null; title: string; excluded_student_ids: string[] | null }

/** Montag der Woche zu einem Datum (ISO). */
function montagVon(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

/**
 * Kinder um 17 Uhr: EIN Push je Kind und Tag.
 *  - „Morgen fällig“ (Art homework): offene HÜ für den nächsten Schultag.
 *  - Donnerstag, nur Klassen mit „Meine Woche“ (Art flamme): alle noch
 *    machbaren offenen HÜ dieser Flammen-Woche. Ist „flamme“ ausgeschaltet,
 *    kommt an dem Tag der normale „Morgen fällig“-Push.
 * Nur Kinder mit aktiviertem Gerät; nichts offen → kein Push.
 */
export async function planeKinder(db: SupabaseClient, heute: string, donnerstag: boolean): Promise<GeplanterPush[]> {
  const { data: subs } = await db.from('push_subscriptions' as never).select('user_id') as unknown as { data: { user_id: string }[] | null }
  const mitGeraet = [...new Set((subs ?? []).map(s => s.user_id))]
  if (mitGeraet.length === 0) return []
  const { data: kinder } = await db.from('profiles').select('id,class_id').eq('role', 'student').in('id', mitGeraet)
  const liste = ((kinder ?? []) as { id: string; class_id: string | null }[]).filter(k => k.class_id)
  if (liste.length === 0) return []

  const morgen = naechsterSchultag(heute)
  const woche = montagVon(heute)
  const klassen = [...new Set(liste.map(k => k.class_id!))]
  const ids = liste.map(k => k.id)
  const [{ data: hw }, { data: done }, { data: ext }, { data: aus }] = await Promise.all([
    db.from('homework').select('id,class_id,due_date,subject,subject_short,title,excluded_student_ids')
      .in('class_id', klassen).eq('status', 'published').gte('due_date', heute).lte('due_date', plusTageISO(heute, 14)),
    db.from('homework_completions').select('homework_id,student_id').in('student_id', ids),
    db.from('homework_extensions').select('homework_id,student_id,extra_days').in('student_id', ids),
    db.from('notification_prefs' as never).select('user_id,kind,enabled').in('user_id', ids).eq('kind', 'flamme') as unknown as Promise<{ data: { user_id: string; enabled: boolean }[] | null }>,
  ])
  const erledigt = new Set((done ?? []).map((d: { homework_id: string; student_id: string }) => `${d.student_id}:${d.homework_id}`))
  const flammeAus = new Set((aus ?? []).filter(a => !a.enabled).map(a => a.user_id))

  const plaene: GeplanterPush[] = []
  for (const k of liste) {
    const extMap = new Map((ext ?? []).filter((e: { student_id: string }) => e.student_id === k.id)
      .map((e: { homework_id: string; extra_days: number }) => [e.homework_id, e.extra_days] as [string, number]))
    const offen = ((hw ?? []) as Hue[])
      .filter(h => h.class_id === k.class_id && isHwForStudent(h, k.id) && !erledigt.has(`${k.id}:${h.id}`))
      .map(h => ({ fach: h.subject_short ?? h.subject ?? h.title, due: effectiveDueDate(h.due_date, h.id, extMap) }))

    const flamme = donnerstag && zeigtMeineWoche(k.class_id) && !flammeAus.has(k.id)
    let kind: 'homework' | 'flamme' = 'homework', title = 'Morgen fällig', body: string | null
    if (flamme) {
      // machbar = Machtag heute oder später, noch in dieser Flammen-Woche
      const faecher = offen.filter(o => { const m = vorherigerSchultag(o.due); return m >= heute && montagVon(m) === woche }).map(o => o.fach)
      kind = 'flamme'; title = 'Deine Flamme'; body = flammeText(faecher)
    } else {
      body = morgenText(offen.filter(o => o.due === morgen).map(o => o.fach))
    }
    if (!body) continue
    plaene.push({
      kind, classId: k.class_id!, logKey: `kind-${heute}-${k.id}`,
      recipientIds: [k.id], title, body, url: '/', tag: `kind-${heute}`,
    })
  }
  return plaene
}

function plusTageISO(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
