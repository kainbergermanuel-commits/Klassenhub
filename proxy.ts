import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(toSet) {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          toSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Session erneuern, falls sie abläuft. Hier nie umleiten (Schleifen).
  //
  // getClaims statt getUser: prüft die Signatur des Tokens lokal, statt bei
  // jedem Aufruf den Auth-Server zu fragen. Ein abgelaufenes Token erneuert es
  // genauso. Fehler bewusst übergehen, die Entscheidung trifft lib/auth.ts.
  try { await supabase.auth.getClaims() } catch { /* siehe lib/auth.ts */ }

  return supabaseResponse
}

export const config = {
  // Statische Dateien (Schriften, Service Worker, Manifest, Startbilder)
  // brauchen keine Session-Prüfung: jede kostete sonst eine Rundreise zu
  // Supabase, beim Kaltstart auch für die 331-KB-Icon-Schrift.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|fonts/|splash/|videos/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)'],
}
