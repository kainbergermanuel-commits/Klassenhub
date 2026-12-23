'use client'

import { useState } from 'react'
import Blatt from './Blatt'
import KindAngaben from './KindAngaben'
import { istGueltig, type Angabe } from '@/lib/gutZuWissen'

/** Zeichen im Kopf des Mitteilungshefts: erst nach Antippen steht etwas da. */
export default function HeftAngaben({ kinder, angaben, heute }: { kinder: { id: string; full_name: string }[]; angaben: Angabe[]; heute: string }) {
  const [offen, setOffen] = useState(false)
  const gibtEs = angaben.some(a => kinder.some(k => k.id === a.student_id) && istGueltig(a, heute))
  if (kinder.length === 0) return null
  return (
    <>
      <button onClick={() => setOffen(true)} aria-label="Gut zu wissen" title="Gut zu wissen"
        className={`ml-auto max-md:mr-14 w-11 h-11 flex-shrink-0 rounded-full flex items-center justify-center tap-sm ${gibtEs ? 'text-kh-teal bg-kh-teal-light' : 'text-kh-muted hover:text-kh-teal'}`}>
        <span className="msym text-[22px]" style={{ fontVariationSettings: gibtEs ? "'FILL' 1" : undefined }} aria-hidden="true">lightbulb</span>
      </button>
      {offen && (
        <Blatt titel="Gut zu wissen" untertitel="Vertraulich. Nicht vor der Klasse öffnen." icon="lightbulb" onClose={() => setOffen(false)}>
          <div className="flex flex-col gap-5">
            {kinder.map(k => (
              <div key={k.id}>
                {kinder.length > 1 && <h3 className="text-[14.5px] font-extrabold text-kh-dark mb-2">{k.full_name}</h3>}
                <KindAngaben kind={k} angaben={angaben} heute={heute} ueberschrift={false} />
              </div>
            ))}
          </div>
        </Blatt>
      )}
    </>
  )
}
