'use client'

import { useState, type ReactNode } from 'react'

/** Scrollfläche für den Mitteilungsheft-Verlauf: Nachrichten verschwinden oben
 *  nicht an einer harten Kante, sondern verblassen weich und werden dabei
 *  leicht unscharf. Der Effekt erscheint erst, wenn tatsächlich etwas oben
 *  hinausgescrollt ist, ganz oben bleibt die erste Nachricht unberührt. */
export default function FadingScroll({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false)

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        onScroll={e => setScrolled(e.currentTarget.scrollTop > 4)}
        className={`fade-scroll flex-1 overflow-y-auto scrollbar-kh -mx-1 px-1 ${scrolled ? 'is-scrolled' : ''}`}
      >
        {children}
      </div>
      <div aria-hidden="true" className={`fade-scroll-blur ${scrolled ? 'opacity-100' : 'opacity-0'}`} />
    </div>
  )
}
