'use client'

import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import IconButton from '@/components/ui/IconButton'
import { todayISO, isSchoolday } from '@/lib/date'

const MONTHS = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

function getDaysInMonth(y: number, m: number) { return new Date(y, m + 1, 0).getDate() }
/** Montag = 0 (getDay() liefert Sonntag = 0, deshalb der Versatz). */
function getFirstWeekday(y: number, m: number) { return (new Date(y, m, 1).getDay() + 6) % 7 }
function formatDisplay(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'long' })
}

/**
 * Datumsauswahl im ClassHaven-Stil (Button mit Klartext-Datum + aufklappender
 * Monatskalender). Bewusst KEIN `<input type="date">`: dessen Darstellung
 * unterscheidet sich je nach Browser und Betriebssystem und passt sich nicht
 * an das übrige Formular-Styling an.
 *
 * Diese Datei ist die gemeinsame Fassung einer Komponente, die zuvor mehrfach
 * kopiert im Projekt lag (Hausübungen, Erinnerungen, Termine, Anwesenheit).
 *
 * `min` ist optional: Eltern dürfen Abwesenheiten auch rückwirkend melden,
 * während Hausübungen/Termine nicht in der Vergangenheit liegen sollen.
 *
 * Der heutige Tag bekommt einen dezenten Rahmen — als Orientierungspunkt im
 * Raster, auch wenn er (z.B. bei Hausübungen) gar nicht wählbar ist.
 *
 * Der Kalender klappt nach unten auf, sofern darunter Platz ist, sonst nach
 * oben. Bewusst gemessen statt fest verdrahtet: im HÜ-Dialog sitzt das Feld
 * ganz unten (nach unten wäre es abgeschnitten), in der Anwesenheit dagegen
 * weit oben (nach oben wäre es abgeschnitten).
 */

/** Geschätzte Höhe des aufgeklappten Kalenders: Kopfzeile, Wochentage und bis
 *  zu sechs Wochenzeilen. Eine Schätzung genügt, weil nur die Richtung davon
 *  abhängt und die Panelhöhe kaum schwankt. */
const PANEL_HEIGHT = 330
export default function DatePicker({
  value, min, onChange, placeholder = 'Datum wählen', nurSchultage = false, sofortOffen = false,
}: {
  value: string
  min?: string
  onChange: (v: string) => void
  placeholder?: string
  /** Nur Schultage wählbar (kein Wochenende, keine Ferien): Anwesenheit und
   *  Hausübungen. Bewusst abschaltbar: Termine und Erinnerungen dürfen sehr
   *  wohl auf einen freien Tag fallen. */
  nurSchultage?: boolean
  /** Kalender gleich beim Erscheinen aufklappen („Anderes Datum“). */
  sofortOffen?: boolean
}) {
  const [open, setOpen] = useState(false)
  // Feste Bildschirmposition des Kalenders. Er hängt per Portal an <body>:
  // Glas-Karten (backdrop-filter, z. B. im Winter-Theme) bilden je eine
  // eigene Ebene, und die NÄCHSTE Karte läge sonst über dem Kalender, egal
  // wie hoch sein z-index ist.
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  // Ohne Wert (noch nichts gewählt) beginnt der Kalender im heutigen Monat.
  const sel = new Date(`${value || todayISO()}T00:00:00`)
  const [viewYear, setViewYear] = useState(sel.getFullYear())
  const [viewMonth, setViewMonth] = useState(sel.getMonth())

  useEffect(() => {
    function handle(e: MouseEvent) {
      const t = e.target as Node
      if (ref.current?.contains(t) || panelRef.current?.contains(t)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [])

  // Die Position ist beim Öffnen gemessen. Scrollt oder ändert sich das
  // Fenster, schließen statt dem Feld hinterherzurechnen. Scrollen im
  // Kalender selbst zählt nicht.
  useEffect(() => {
    if (!open) return
    function close(e: Event) {
      if (panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) return
      setOpen(false)
    }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  // Escape schließt nur den Kalender; das Fenster darunter bleibt offen
  // (components/ui/Fenster.tsx achtet auf data-aufklapper).
  useEffect(() => {
    if (!open) return
    function taste(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [open])

  // Springt der Wert von außen in einen anderen Monat (z.B. weil das Enddatum
  // dem Startdatum nachgezogen wird), muss die Kalenderansicht mitwandern.
  useEffect(() => {
    const d = new Date(`${value || todayISO()}T00:00:00`)
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
  }, [value])

  const today = todayISO()
  const daysInMonth = getDaysInMonth(viewYear, viewMonth)
  const firstWeekday = getFirstWeekday(viewYear, viewMonth)

  function prevMonth() { if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11) } else setViewMonth(m => m - 1) }
  function nextMonth() { if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0) } else setViewMonth(m => m + 1) }
  /** Richtung beim Öffnen festlegen: nach oben nur, wenn unten zu wenig Platz
   *  ist UND oben mehr. Sonst bleibt es beim gewohnten Aufklappen nach unten. */
  function toggleOpen() {
    if (!open) {
      const r = triggerRef.current?.getBoundingClientRect()
      const vh = window.innerHeight
      // vh > 0 absichern: liefert die Umgebung keine sinnvolle Fensterhöhe,
      // ergäbe die Rechnung durchweg "nach oben". Dann lieber beim
      // gewohnten Verhalten bleiben.
      if (r && vh > 0) {
        const below = vh - r.bottom
        const above = r.top
        const up = below < PANEL_HEIGHT && above > below
        // Nicht über den rechten Rand hinaus (280px Panelbreite).
        const left = Math.max(8, Math.min(r.left, window.innerWidth - 288))
        setPos(up ? { left, bottom: vh - r.top + 4 } : { left, top: r.bottom + 4 })
      } else {
        setPos(null)
      }
    }
    setOpen(o => !o)
  }

  // Erst ins Bild holen, dann öffnen: Scrollen würde ihn sonst gleich schließen.
  useEffect(() => {
    if (!sofortOffen) return
    triggerRef.current?.scrollIntoView({ block: 'nearest' })
    const t = setTimeout(() => triggerRef.current?.click(), 80)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function selectDay(day: number) {
    const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    if (min && iso < min) return
    if (nurSchultage && !isSchoolday(iso)) return
    onChange(iso); setOpen(false)
  }

  return (
    <div className="relative" ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleOpen}
        className="w-full rounded-xl border border-kh-border px-4 py-3 text-sm font-medium text-kh-dark text-left flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-kh-teal/40 focus:border-kh-teal transition hover:border-kh-teal/50"
      >
        <span>{value ? formatDisplay(value) : placeholder}</span>
        <span className="msym text-[18px] text-kh-muted">calendar_month</span>
      </button>
      {open && pos && createPortal(
        <div
          ref={panelRef}
          data-aufklapper
          style={{ left: pos.left, top: pos.top, bottom: pos.bottom }}
          className="fixed z-[1000] bg-white rounded-2xl shadow-xl border border-kh-border p-4 w-[280px]"
        >
          <div className="flex items-center justify-between mb-3">
            <IconButton type="button" onClick={prevMonth} icon="chevron_left" size="sm" aria-label="Vorheriger Monat" />
            <span className="font-extrabold text-[14px] text-kh-dark">{MONTHS[viewMonth]} {viewYear}</span>
            <IconButton type="button" onClick={nextMonth} icon="chevron_right" size="sm" aria-label="Nächster Monat" />
          </div>
          <div className="grid grid-cols-7 mb-1">
            {WEEKDAYS.map(d => <div key={d} className="text-center text-[11px] font-bold text-kh-muted py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-y-1">
            {Array.from({ length: firstWeekday }).map((_, i) => <div key={`e${i}`} />)}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1
              const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
              const isSelected = iso === value
              // Zwei Gründe, ein Zustand: vor der Mindestgrenze oder kein
              // Schultag. Beide sehen gleich aus und sind
              // gleich behandelt — deshalb ein neutraler Name statt „isPast".
              const isBlocked = (!!min && iso < min) || (nurSchultage && !isSchoolday(iso))
              const isToday = iso === today
              return (
                <button key={day} type="button" onClick={() => selectDay(day)} disabled={isBlocked}
                  className={`h-8 w-full rounded-lg text-[13px] font-semibold transition-all
                    ${isSelected ? 'bg-kh-teal text-white font-extrabold' : ''}
                    ${!isSelected && isToday ? 'border border-kh-teal text-kh-teal' : ''}
                    ${!isSelected && !isBlocked ? 'hover:bg-[#F0FAF8] text-kh-dark' : ''}
                    ${isBlocked ? 'text-kh-muted/40 cursor-not-allowed' : ''}`}
                >
                  {day}
                </button>
              )
            })}
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
