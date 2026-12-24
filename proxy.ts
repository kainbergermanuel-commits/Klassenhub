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

  // Refresh session — do not redirect here to avoid loops in Next.js 16
  await supabase.auth.getUser()

  return supabaseResponse
}

export const config = {
  // Statische Dateien (Schriften, Service Worker, Manifest, Startbilder)
  // brauchen keine Session-Prüfung: jede kostete sonst eine Rundreise zu
  // Supabase, beim Kaltstart auch für die 331-KB-Icon-Schrift.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|fonts/|splash/|videos/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)'],
}
