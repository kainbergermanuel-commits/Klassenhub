'use client'

import { jetztWien } from '@/lib/date'
import { useEffect, useState } from 'react'

/** Weihnachts-Theme: kühler Hauch am oberen Rand + Glas-Karten (html.winter).
 *
 *  - Schaltet sich per Datum selbst ein und aus (1.12. bis 6.1.), damit im
 *    Jänner nichts zurückgebaut werden muss.
 *  - Liegt HINTER dem Inhalt (main hat z-10).
 *  - Datum wird erst nach dem Mounten geprüft, sonst Hydration-Mismatch.
 *  - Bewusst KEIN Schneefall mehr (entfernt 20.12.2026): Bewegung hinter den
 *    Glas-Karten zwingt den Browser, jede Karte bei jedem Bild neu zu
 *    verwischen; im Stromsparmodus brach die Bildrate ein. Nichts
 *    Bewegtes hinter Glas legen.
 */
export function isWinterSeason(d = jetztWien()): boolean {
  const m = d.getMonth() // 0 = Jänner
  const day = d.getDate()
  return m === 11 || (m === 0 && day <= 6)
}

export default function WinterTheme() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const w = isWinterSeason()
    setOn(w)
    // html.winter schaltet die Glas-Karten ein (globals.css).
    document.documentElement.classList.toggle('winter', w)
  }, [])
  if (!on) return null

  return (
    <div aria-hidden="true" className="winter-layer pointer-events-none select-none fixed inset-0 z-0 overflow-hidden">
      <div className="winter-frost" />
    </div>
  )
}
