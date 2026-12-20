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

// Schnee vorerst AUS (20.12.2026): Bewegung hinter den Glas-Karten zwingt
// den Browser, jede Karte bei jedem Bild neu zu verwischen. Im Stromspar-
// modus brach die Bildrate ein. Früher 64 Flocken + 18 Kristalle.
const FLAKES = 0
const CRYSTALS = 0

export default function WinterTheme() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const w = isWinterSeason()
    setOn(w)
    // html.winter schaltet die Glas-Karten der Startseite ein (globals.css).
    document.documentElement.classList.toggle('winter', w)
  }, [])
  if (!on) return null

  return (
    <div aria-hidden="true" className="winter-layer pointer-events-none select-none fixed inset-0 z-0 overflow-hidden">
      <div className="winter-frost" />
      {Array.from({ length: FLAKES }, (_, i) => {
        // Deterministische Streuung statt Math.random: gleiches Bild bei jedem Laden.
        const left = (i * 37.3 + (i % 3) * 11) % 100
        const size = 4 + ((i * 7) % 7)            // 4–10 px
        const dur = 10 + ((i * 11) % 11)          // 10–20 s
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
              opacity: 0.65 + ((i * 13) % 35) / 100,
              animationDuration: `${dur}s`,
              animationDelay: `${delay}s`,
              ['--drift' as string]: `${drift}px`,
              ['--start' as string]: `${(i * 23) % 100}vh`,
            }}
          />
        )
      })}
      {Array.from({ length: CRYSTALS }, (_, i) => {
        // Wenige große Kristalle zwischen den Punkten, drehen sich langsam.
        const left = (i * 61.7 + 7) % 100
        const size = 14 + ((i * 5) % 11)          // 14–24 px
        const dur = 16 + ((i * 7) % 10)           // 16–25 s
        return (
          <svg
            key={`c${i}`}
            className="winter-crystal"
            viewBox="0 0 24 24"
            width={size}
            height={size}
            style={{
              left: `${left}%`,
              opacity: 0.7 + ((i * 11) % 30) / 100,
              animationDuration: `${dur}s`,
              animationDelay: `${-((i * 4.3) % dur)}s`,
              ['--drift' as string]: `${(i % 2 ? 1 : -1) * (14 + (i * 5) % 20)}px`,
              ['--start' as string]: `${(i * 31) % 100}vh`,
            }}
          >
            {/* Große Kristalle filigran (zwei Äste pro Arm, feine Linie),
                kleine schlicht (ein V), sonst verschwimmen die Linien. */}
            <g stroke="currentColor" strokeWidth={size >= 19 ? 1 : 1.4} strokeLinecap="round" fill="none">
              {[0, 60, 120].map(r => (
                <g key={r} transform={`rotate(${r} 12 12)`}>
                  {size >= 19 ? (
                    <>
                      <path d="M12 1.5v21" />
                      <path d="M10 3.5 12 5.5l2-2M9 6.5 12 9l3-2.5M10 20.5 12 18.5l2 2M9 17.5 12 15l3 2.5" />
                    </>
                  ) : (
                    <>
                      <path d="M12 2v20" />
                      <path d="M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" />
                    </>
                  )}
                </g>
              ))}
            </g>
          </svg>
        )
      })}
    </div>
  )
}
