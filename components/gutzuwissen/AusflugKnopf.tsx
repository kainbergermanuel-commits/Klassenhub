'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { ladeGutZuWissen } from '@/lib/gutZuWissenDaten'
import SituationBlatt from './SituationBlatt'
import type { KindLite } from './KindKarte'
import type { Angabe } from '@/lib/gutZuWissen'

/**
 * Bei Ausflügen: die Angaben der Eltern mit einem Tipp. Lädt erst beim
 * Antippen und nennt vorher weder Anzahl noch Namen (Beamer).
 */
export default function AusflugKnopf({ classId, nurKinder = null, heute, mitDruck = true, className = '' }: {
  classId: string
  /** Persönlicher Termin: nur diese Kinder. */
  nurKinder?: string[] | null
  heute: string
  /** Im Termin-Formular aus: der Link würde die Eingaben verwerfen. */
  mitDruck?: boolean
  className?: string
}) {
  const [daten, setDaten] = useState<{ kinder: KindLite[]; angaben: Angabe[] } | null>(null)
  const [stand, setStand] = useState<'ruht' | 'laedt' | 'fehler'>('ruht')

  async function oeffne() {
    setStand('laedt')
    const supabase = createClient()
    const { data, error } = await supabase.from('profiles')
      .select('id,full_name,avatar_color,avatar_seed,avatar_hair_color,avatar_skin_color')
      .eq('class_id', classId).eq('role', 'student').order('full_name')
    const kinder = ((data ?? []) as KindLite[]).filter(k => !nurKinder || nurKinder.includes(k.id))
    const g = error ? null : await ladeGutZuWissen(supabase, kinder.map(k => k.id), false)
    if (!g) { setStand('fehler'); return }
    setDaten({ kinder, angaben: g.angaben })
    setStand('ruht')
  }

  return (
    <>
      <button type="button" onClick={oeffne} disabled={stand === 'laedt'}
        className={`min-h-[44px] inline-flex items-center gap-1.5 text-[13px] font-bold text-kh-teal-tief disabled:opacity-60 ${className}`}>
        <span className="msym text-[18px]" aria-hidden="true">lightbulb</span>
        {stand === 'laedt' ? 'Wird geladen…' : stand === 'fehler' ? 'Nicht geladen, nochmal versuchen' : 'Gut zu wissen für den Ausflug'}
      </button>
      {daten && <SituationBlatt situation="ausflug" kinder={daten.kinder} angaben={daten.angaben} erlaubnisse={[]} heute={heute} mitDruck={mitDruck} onClose={() => setDaten(null)} />}
    </>
  )
}
