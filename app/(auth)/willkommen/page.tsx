import { redirect } from 'next/navigation'
import { getAuth } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import WillkommenForm from './WillkommenForm'

/** Seither sind Startpasswörter zufällig (lib/passwort.ts). Ältere Lehrerkonten
 *  kennen die App schon und sehen hier nur den Passwort-Schritt. */
const NEUE_STARTPASSWOERTER_AB = '2026-12-25'

/**
 * Willkommens-Screen beim allerersten Login.
 *
 * Liegt bewusst in der (auth)-Gruppe und NICHT unter (app): das App-Layout
 * leitet jeden hierher um, dessen `onboarded_at` noch NULL ist. Läge die
 * Seite selbst unter (app), würde sie sich endlos auf sich selbst umleiten.
 */
export default async function WillkommenPage() {
  const { user, profile } = await getAuth()
  if (!user || !profile) redirect('/login')

  // Schon erledigt (oder direkt aufgerufen): normal weiter.
  if (profile.onboarded_at) redirect('/')

  // Das Anlagedatum steht nur am Anmeldekonto. Fehlt es, wird normal begrüßt.
  let bekannt = false
  if (profile.role === 'teacher') {
    const { data } = await (await createClient()).auth.getUser()
    bekannt = !!data.user && data.user.created_at < NEUE_STARTPASSWOERTER_AB
  }

  const vorname = profile.full_name.split(' ')[0]

  return (
    <WillkommenForm
      vorname={vorname}
      nachname={profile.full_name.split(' ').slice(1).join(' ')}
      role={profile.role}
      bekannt={bekannt}
    />
  )
}
