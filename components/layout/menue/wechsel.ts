'use client'

import { melde } from '@/components/ui/Meldungen'
import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { forgetDeviceOnLogout } from '@/lib/push/client'

/** Eine Wahlmöglichkeit im Umschalter: Klasse (Lehrperson) oder Kind (Eltern). */
export interface Wahl {
  id: string
  name: string
  /** Dort wartet eine ungelesene Nachricht im Mitteilungsheft. */
  neu?: boolean
}

/**
 * Klasse oder Kind wechseln. Die neue Wahl leuchtet sofort auf und nicht erst,
 * wenn die Seite neu geladen ist; schlägt der Wechsel fehl, springt sie zurück.
 */
export function useWechsel(art: 'klasse' | 'kind', aktiv: string | null) {
  const router = useRouter()
  const [gewaehlt, setGewaehlt] = useState(aktiv)
  const [sendet, setSendet] = useState(false)
  const [laedt, startTransition] = useTransition()
  useEffect(() => { setGewaehlt(aktiv) }, [aktiv])

  async function wechseln(id: string) {
    if (sendet || id === gewaehlt) return
    setGewaehlt(id)
    setSendet(true)
    try {
      const r = await fetch(art === 'klasse' ? '/api/active-class' : '/api/active-child', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(art === 'klasse' ? { classId: id } : { childId: id }),
      })
      if (!r.ok) throw new Error(String(r.status))
      startTransition(() => router.refresh())
    } catch {
      setGewaehlt(aktiv)
      melde('Der Wechsel hat nicht geklappt. Bitte noch einmal versuchen.')
    } finally {
      setSendet(false)
    }
  }
  return { gewaehlt, wechseln, laedt: sendet || laedt }
}

export function useAbmelden() {
  const router = useRouter()
  return async () => {
    const supabase = createClient()
    await forgetDeviceOnLogout()
    await Promise.all([
      supabase.auth.signOut({ scope: 'local' }),
      fetch('/api/preview-role', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: null }) }),
    ])
    router.replace('/login')
    router.refresh()
  }
}
