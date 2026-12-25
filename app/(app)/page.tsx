import { redirect } from 'next/navigation'
import { ladeGemeinsam } from './_start/gemeinsam'

/** Startseite. Je Rolle eine eigene Datei in _start/, einzeln geladen. */
export default async function HomePage() {
  const g = await ladeGemeinsam()
  if (!g) {
    return <div className="text-kh-muted text-center py-20">Dein Profil ist noch nicht vollständig konfiguriert.</div>
  }

  switch (g.profile.role) {
    case 'teacher': return (await import('./_start/lehrer')).default(g)
    case 'student': return (await import('./_start/kind')).default(g)
    case 'parent': return (await import('./_start/eltern')).default(g)
    default: redirect('/login')
  }
}
