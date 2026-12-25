'use client'

import { useEffect, useState } from 'react'

/**
 * Angefangene Texte behalten, etwa wenn man mitten im Schreiben die Klasse
 * wechselt. Nur in diesem Fenster (sessionStorage), nie auf dem Server, und
 * beim Abmelden gelöscht: In den Texten stehen Dinge über Kinder.
 */
const VORSATZ = 'entwurf:'

/** Wie useState(''), merkt sich den Text aber unter `schluessel`. null = nicht merken. */
export function useEntwurf(schluessel: string | null) {
  const [text, setText] = useState('')
  useEffect(() => {
    if (!schluessel) return
    try { setText(sessionStorage.getItem(VORSATZ + schluessel) ?? '') } catch { /* privat-Modus */ }
  }, [schluessel])

  function schreiben(neu: string) {
    setText(neu)
    if (!schluessel) return
    try {
      if (neu.trim()) sessionStorage.setItem(VORSATZ + schluessel, neu)
      else sessionStorage.removeItem(VORSATZ + schluessel)
    } catch { /* privat-Modus */ }
  }
  return [text, schreiben] as const
}

export function entwuerfeLoeschen() {
  try {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith(VORSATZ)) sessionStorage.removeItem(k)
  } catch { /* privat-Modus */ }
}
