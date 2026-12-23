import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

/**
 * Merkt sich, welches Kind ein Elternteil gerade ansieht.
 *
 * Gegenstück zu /api/active-class. Hier wird bewusst NICHT geprüft, ob das
 * Kind zum Konto gehört: das Cookie ist nur ein Wunsch. Die Prüfung passiert
 * beim Lesen in getActiveChild(), und die eigentliche Grenze zieht ohnehin
 * RLS über my_child_ids().
 */
export async function POST(req: Request) {
  const { childId } = await req.json()
  const jar = await cookies()
  if (childId) {
    jar.set('active_child_id', childId, { path: '/', httpOnly: true, sameSite: 'lax' })
  } else {
    jar.delete('active_child_id')
  }
  return NextResponse.json({ ok: true })
}

/**
 * Umschalten per Link: Eine offene Bestätigung im Heft des Geschwisterkindes
 * soll mit einem Tipp dort landen. Gleiche Regeln wie bei /api/active-class:
 * Das Cookie ist nur ein Wunsch, und `next` muss ein Pfad in der App sein.
 */
export async function GET(req: Request) {
  const url = new URL(req.url)
  const childId = url.searchParams.get('childId')
  const next = url.searchParams.get('next') ?? '/'
  const ziel = next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/'
  const res = NextResponse.redirect(new URL(ziel, url.origin))
  if (childId && /^[0-9a-f-]{36}$/i.test(childId)) {
    res.cookies.set('active_child_id', childId, { path: '/', httpOnly: true, sameSite: 'lax' })
  }
  return res
}
