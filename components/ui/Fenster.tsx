'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useConfirm } from './ConfirmDialog'

/** Offene Fenster, das oberste zuletzt: nur dieses reagiert auf Tasten. */
const stapel: symbol[] = []

const FOKUSSIERBAR = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Seite dahinter anhalten, solange mindestens ein Fenster offen ist. */
function scrollSperre(an: boolean) {
  const html = document.documentElement
  if (!an) { html.style.overflow = ''; html.style.paddingRight = ''; return }
  // Breite der Scrollleiste ausgleichen, sonst springt die Seite (Windows).
  const breite = window.innerWidth - html.clientWidth
  html.style.overflow = 'hidden'
  if (breite > 0) html.style.paddingRight = `${breite}px`
}

/**
 * Das gemeinsame Fenster für alle Dialoge. Es kümmert sich um das Verhalten
 * (Vorlesen als Dialog, Escape, Tippen daneben, Fokus hinein und zurück,
 * Seite dahinter steht still); das Aussehen bestimmt jeder Dialog selbst
 * über `huelle` (dunkler Grund und Lage) und `panel` (die Karte).
 *
 * `geaendert`: Es ist etwas geschrieben, das noch nicht gespeichert ist. Dann
 * fragt jedes Schließen nach. Auch „Abbrechen“ und das X rufen deshalb die
 * übergebene Funktion auf, nicht onClose:
 *
 *   <Fenster label="…" onClose={onClose} geaendert={!!text}>
 *     {schliessen => <button onClick={schliessen}>Abbrechen</button>}
 *   </Fenster>
 */
export default function Fenster({ label, onClose, geaendert = false, huelle, panel, panelStyle, danebenSchliesst = true, children }: {
  /** Name des Dialogs für Vorleseprogramme. */
  label: string
  onClose: () => void
  geaendert?: boolean
  huelle: string
  panel: string
  panelStyle?: React.CSSProperties
  /** Tippen auf den dunklen Grund schließt. */
  danebenSchliesst?: boolean
  children: React.ReactNode | ((schliessen: () => void) => React.ReactNode)
}) {
  const ref = useRef<HTMLDivElement>(null)
  const daneben = useRef(false)
  const fragt = useRef(false)
  const { confirm, dialog } = useConfirm()
  // Erst nach dem ersten Rendern einhängen: am Server gibt es kein document.
  const [da, setDa] = useState(false)
  // Wer den Fokus vorher hatte. Beim ersten Rendern merken: danach hat ihn
  // vielleicht schon ein Feld mit autoFocus.
  const [vorher] = useState(() => typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null)
  useEffect(() => setDa(true), [])

  const schliessen = useCallback(async () => {
    if (!geaendert) { onClose(); return }
    if (fragt.current) return
    fragt.current = true
    const ja = await confirm({
      title: 'Eingaben verwerfen?', message: 'Du hast etwas eingetragen, das noch nicht gespeichert ist.',
      confirmLabel: 'Verwerfen', cancelLabel: 'Weiter bearbeiten', tone: 'danger',
    })
    fragt.current = false
    if (ja) onClose()
  }, [geaendert, onClose, confirm])
  const zu = useRef(schliessen)
  zu.current = schliessen

  useEffect(() => {
    if (!da) return
    const ich = Symbol()
    stapel.push(ich)
    if (stapel.length === 1) scrollSperre(true)
    // Ein Feld mit autoFocus behält ihn.
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true })

    function taste(e: KeyboardEvent) {
      if (stapel[stapel.length - 1] !== ich) return
      // Aufgeklappter Kalender: Escape gehört ihm (components/ui/DatePicker.tsx).
      if (e.key === 'Escape' && !document.querySelector('[data-aufklapper]')) {
        e.preventDefault()
        zu.current()
        return
      }
      if (e.key !== 'Tab' || !ref.current) return
      const ziele = [...ref.current.querySelectorAll<HTMLElement>(FOKUSSIERBAR)].filter(x => x.offsetParent !== null)
      if (ziele.length === 0) { e.preventDefault(); return }
      const erstes = ziele[0], letztes = ziele[ziele.length - 1], jetzt = document.activeElement
      if (e.shiftKey && (jetzt === erstes || jetzt === ref.current)) { e.preventDefault(); letztes.focus() }
      else if (!e.shiftKey && jetzt === letztes) { e.preventDefault(); erstes.focus() }
    }
    window.addEventListener('keydown', taste)
    return () => {
      window.removeEventListener('keydown', taste)
      stapel.splice(stapel.indexOf(ich), 1)
      if (stapel.length === 0) scrollSperre(false)
      vorher?.focus?.({ preventScroll: true })
    }
  }, [da, vorher])

  if (!da) return null
  return createPortal(
    <>
      <div
        className={huelle}
        // Nur schließen, wenn auch der Druck daneben begann: wer Text markiert
        // und den Finger außerhalb loslässt, soll nichts verlieren.
        onPointerDown={e => { daneben.current = e.target === e.currentTarget }}
        onClick={e => {
          e.stopPropagation()
          if (danebenSchliesst && daneben.current && e.target === e.currentTarget) schliessen()
        }}
      >
        <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} className={`${panel} outline-none`} style={panelStyle}>
          {typeof children === 'function' ? children(schliessen) : children}
        </div>
      </div>
      {dialog}
    </>,
    document.body,
  )
}
