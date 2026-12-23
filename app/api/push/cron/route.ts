import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { dispatch } from '@/lib/push/send'
import { planeBriefing, planeGutZuWissen, planeKinder, planeNeueErinnerungen, planeVorabend, type GeplanterPush } from '@/lib/push/geplant'
import { briefingDran, flammeTag, istRuhezeit, kinderDran, plusTage, vorabendDran, wienZeit } from '@/lib/push/zeitplan'

export const maxDuration = 60

function secretMatches(given: string | null, expected: string | undefined): boolean {
  if (!given || !expected) return false
  const a = Buffer.from(given), b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * Zeitgesteuerte Push-Nachrichten. pg_cron ruft diese Route alle 15 Minuten
 * auf (supabase/feature-push-ausbau.sql), geschützt über x-push-secret.
 *
 *  - neue Erinnerungen → Eltern, sofort (in der Ruhezeit 20–7 Uhr gewartet)
 *  - Gut zu wissen     → Eltern: neuer Vorschlag, Angabe läuft bald aus
 *  - 18:00 So–Do       → Eltern: alles für morgen in einem Push
 *  - 7:15 Mo–Fr        → Lehrpersonen: Morgen-Briefing
 *  - 17:00 So–Do       → Kinder: Morgen fällig (Do: Flamme)
 *
 * Jeder Push wird vor dem Versand in push_log „beansprucht“ (Schlüssel als
 * Primärschlüssel): läuft der Cron doppelt, geht trotzdem nichts zweimal raus.
 * Zum Testen: ?jetzt=ISO (anderer Zeitpunkt), ?trocken=1 (nur planen).
 */
export async function POST(req: Request) {
  if (!secretMatches(req.headers.get('x-push-secret'), process.env.PUSH_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const params = new URL(req.url).searchParams
  const jetztParam = params.get('jetzt')
  // ?trocken=1: nur planen, nichts protokollieren oder verschicken (Test)
  const trocken = params.get('trocken') === '1'
  const jetzt = jetztParam ? new Date(jetztParam) : new Date()
  const { datum, minuten, wochentag } = wienZeit(jetzt)
  if (istRuhezeit(minuten)) return NextResponse.json({ skipped: 'Ruhezeit', datum, minuten })

  const db = createServiceClient()
  const plaene: GeplanterPush[] = [...await planeNeueErinnerungen(db, datum), ...await planeGutZuWissen(db, datum)]
  if (vorabendDran(minuten, wochentag)) plaene.push(...await planeVorabend(db, datum, plusTage(datum, 1)))
  if (briefingDran(minuten, wochentag)) plaene.push(...await planeBriefing(db, datum, wochentag))
  if (kinderDran(minuten, wochentag)) plaene.push(...await planeKinder(db, datum, flammeTag(wochentag)))

  if (trocken) {
    return NextResponse.json({ datum, minuten, wochentag, trocken: true, plaene: plaene.map(p => ({ key: p.logKey, kind: p.kind, to: p.recipientIds.length, title: p.title, body: p.body })) })
  }

  const berichte = []
  for (const plan of plaene) {
    if (plan.recipientIds.length === 0) continue
    const { error } = await db.from('push_log' as never).insert({ key: plan.logKey } as never)
    if (error) continue // schon verschickt (Primärschlüssel belegt)
    const report = await dispatch(db, plan)
    berichte.push({ key: plan.logKey, kind: plan.kind, to: plan.recipientIds.length, body: plan.body, ...report })
  }
  console.log('[push-cron]', datum, minuten, JSON.stringify(berichte))
  return NextResponse.json({ datum, minuten, wochentag, geplant: plaene.length, berichte })
}
