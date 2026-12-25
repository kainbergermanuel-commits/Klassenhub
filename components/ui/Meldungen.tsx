'use client'

import { useEffect, useState } from 'react'

const EREIGNIS = 'classhaven-meldung'

/** Fehler sichtbar machen, wo die Stelle selbst keinen Platz dafür hat. */
export function melde(text: string) {
  window.dispatchEvent(new CustomEvent(EREIGNIS, { detail: text }))
}

/** Eine einzige Leiste für die ganze App, eingehängt in app/(app)/layout.tsx.
 *  Bleibt 8 Sekunden stehen oder bis zum X. Liegt über allen Fenstern. */
export default function Meldungen() {
  const [m, setM] = useState<{ text: string; nr: number } | null>(null)

  useEffect(() => {
    const zeige = (e: Event) => setM({ text: (e as CustomEvent<string>).detail, nr: Date.now() })
    window.addEventListener(EREIGNIS, zeige)
    return () => window.removeEventListener(EREIGNIS, zeige)
  }, [])

  useEffect(() => {
    if (!m) return
    const t = setTimeout(() => setM(null), 8000)
    return () => clearTimeout(t)
  }, [m])

  return (
    // Der Bereich steht immer im Dokument: nur so wird eine neue Meldung vorgelesen.
    <div role="alert" className="fixed inset-x-0 z-[400] flex justify-center px-4 pointer-events-none bottom-[calc(1.25rem+var(--leiste,0px))]">
      {m && (
        <div key={m.nr} className="modal-panel pointer-events-auto flex items-center gap-2.5 max-w-md rounded-2xl bg-white pl-4 pr-1.5 py-1.5 ring-1 ring-[#E9B8B0] shadow-[0_12px_32px_rgba(20,40,45,.25)]">
          <span className="msym text-[20px] text-[#B23F30] flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">error</span>
          <span className="text-[14px] font-semibold text-kh-dark leading-snug py-1.5">{m.text}</span>
          <button type="button" onClick={() => setM(null)} aria-label="Meldung schließen" className="msym w-10 h-10 flex-shrink-0 text-[19px] text-kh-muted hover:text-kh-dark">close</button>
        </div>
      )}
    </div>
  )
}
