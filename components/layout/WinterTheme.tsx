'use client'

import { useEffect, useState } from 'react'

/** Weihnachts-Theme: leiser Schneefall + kühler Hauch am oberen Rand.
 *
 *  - Schaltet sich per Datum selbst ein und aus (1.12. bis 6.1.), damit im
 *    Jänner nichts zurückgebaut werden muss.
 *  - Reines CSS, keine Bilder, keine Bibliothek: ein paar Dutzend Punkte,
 *    animiert nur über `transform` (läuft auf der GPU, kaum Akkulast).
 *  - Liegt HINTER dem Inhalt (main hat z-10), Flocken sieht man also nur in
 *    den Lücken zwischen den Karten, nie über Text.
 *  - `prefers-reduced-motion`: Flocken bleiben still liegen (globals.css).
 *  - Datum wird erst nach dem Mounten geprüft, sonst Hydration-Mismatch.
 */
export function isWinterSeason(d = new Date()): boolean {
  const m = d.getMonth() // 0 = Jänner
  const day = d.getDate()
  return m === 11 || (m === 0 && day <= 6)
}

const FLAKES = 36

export default function WinterTheme() {
  const [on, setOn] = useState(false)
  useEffect(() => { setOn(isWinterSeason()) }, [])
  if (!on) return null

  return (
    <div aria-hidden="true" className="winter-layer pointer-events-none select-none fixed inset-0 z-0 overflow-hidden">
      <div className="winter-frost" />
      {Array.from({ length: FLAKES }, (_, i) => {
        // Deterministische Streuung statt Math.random: gleiches Bild bei jedem Laden.
        const left = (i * 37.3) % 100
        const size = 3 + ((i * 7) % 5)            // 3–7 px
        const dur = 14 + ((i * 11) % 13)          // 14–26 s, langsam
        const delay = -((i * 5.7) % dur)          // negativ: Start mitten im Fall
        const drift = ((i % 2 ? 1 : -1) * (8 + (i * 3) % 18))
        return (
          <span
            key={i}
            className="winter-flake"
            style={{
              left: `${left}%`,
              width: size,
              height: size,
              opacity: 0.45 + ((i * 13) % 40) / 100,
              animationDuration: `${dur}s`,
              animationDelay: `${delay}s`,
              ['--drift' as string]: `${drift}px`,
              ['--start' as string]: `${(i * 23) % 100}vh`,
            }}
          />
        )
      })}
    </div>
  )
}
