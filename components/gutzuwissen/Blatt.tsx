'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import IconButton from '@/components/ui/IconButton'

/** Dialog für „Gut zu wissen“: am Handy von unten, am Rechner mittig. Liegt
 *  über dem Termin-Formular (z 200), damit er auch dort aufgehen kann. */
export default function Blatt({ titel, untertitel, icon, farbe = '#0F8A82', onZurueck, fuss, onClose, children }: {
  titel: string
  untertitel?: string
  icon?: string
  farbe?: string
  /** Zurück-Pfeil anstelle des Symbols. */
  onZurueck?: () => void
  /** Bleibt unten stehen, während der Inhalt darüber scrollt. */
  fuss?: React.ReactNode
  onClose: () => void
  children: React.ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)
  // Stabil halten: onClose ist bei jedem Rendern eine neue Funktion.
  const zu = useRef(onClose)
  zu.current = onClose

  useEffect(() => {
    const vorher = document.activeElement as HTMLElement | null
    panel.current?.focus()
    // Früh abfangen: sonst schließt Escape auch das Formular darunter.
    function taste(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      zu.current()
    }
    window.addEventListener('keydown', taste, true)
    return () => { window.removeEventListener('keydown', taste, true); vorher?.focus?.() }
  }, [])

  return createPortal(
    <div className="modal-backdrop fixed inset-0 z-[210] flex items-end sm:items-center justify-center bg-black/40 sm:p-4" onClick={e => { e.stopPropagation(); onClose() }}>
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={titel}
        onClick={e => e.stopPropagation()}
        className="modal-panel w-full sm:max-w-md max-h-[92dvh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl outline-none"
      >
        <div className="flex items-center gap-3 px-5 pt-5 pb-3">
          {onZurueck && <IconButton icon="arrow_back" onClick={onZurueck} aria-label="Zurück zur Auswahl" className="!w-11 !h-11" />}
          {icon && !onZurueck && (
            <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: `${farbe}1f` }}>
              <span className="msym text-[22px]" style={{ color: farbe, fontVariationSettings: "'FILL' 1" }} aria-hidden="true">{icon}</span>
            </span>
          )}
          <div className="flex-1 min-w-0">
            <h2 className="font-extrabold text-[17px] text-kh-dark leading-tight">{titel}</h2>
            {untertitel && <p className="text-[13px] font-medium text-kh-leise mt-0.5">{untertitel}</p>}
          </div>
          <IconButton icon="close" onClick={onClose} aria-label="Schließen" className="!w-11 !h-11" />
        </div>
        <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 ${fuss ? 'pb-5' : 'pb-[max(1.25rem,env(safe-area-inset-bottom))]'}`}>{children}</div>
        {fuss && <div className="flex-shrink-0 border-t border-kh-border/70 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{fuss}</div>}
      </div>
    </div>,
    document.body,
  )
}
