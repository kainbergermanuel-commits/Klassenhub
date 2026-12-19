'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

/** Ziehen-zum-Aktualisieren für das Handy. iOS bietet Home-Bildschirm-Web-Apps
 *  diese Geste nicht von sich aus an, daher hier nachgebaut.
 *
 *  - Nur bei Touch, nur wenn die Seite ganz oben steht.
 *  - Liegt der Finger in einer eigenen Scrollfläche (z. B. Mitteilungsheft-Chat),
 *    greift die Geste nur, wenn auch diese ganz oben ist.
 *  - Bei offenem Fenster oder Menü passiert nichts.
 *  - Aktualisiert per router.refresh(): Server-Daten neu, ohne Seiten-Neuladen,
 *    Eingaben und Scrollposition bleiben erhalten.
 */
const THRESHOLD = 70   // px Zugstrecke (nach Dämpfung) bis zum Auslösen
const MAX_PULL = 110

function blockedByScrollArea(target: EventTarget | null): boolean {
  let el = target instanceof Element ? target : null
  while (el && el !== document.body) {
    const oy = getComputedStyle(el).overflowY
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight && el.scrollTop > 0) return true
    el = el.parentElement
  }
  return false
}

function modalOpen(): boolean {
  // Auch Menü-Schublade und Fenster, die nur aus einer Vollflächen-Abdeckung
  // bestehen (fixed inset-0, anklickbar). Schnee-Ebene ist pointer-events-none.
  // [data-kein-pull]: Vollbild-Ansichten mit eigenem Verlauf (Klassenchat),
  // dort heißt nach unten ziehen „ältere Nachrichten ansehen“.
  return !!document.querySelector('.modal-panel, [role="dialog"], [aria-modal="true"], [data-kein-pull], .fixed.inset-0:not(.pointer-events-none)')
}

export default function PullToRefresh() {
  const router = useRouter()
  const [pull, setPull] = useState(0)
  const [busy, setBusy] = useState(false)
  const [isPending, startTransition] = useTransition()
  const startY = useRef<number | null>(null)
  const pullRef = useRef(0)

  useEffect(() => {
    if (!window.matchMedia('(max-width: 767px) and (pointer: coarse)').matches) return

    const onStart = (e: TouchEvent) => {
      if (busy || e.touches.length !== 1) return
      if (window.scrollY > 0 || modalOpen() || blockedByScrollArea(e.target)) return
      startY.current = e.touches[0].clientY
    }
    const onMove = (e: TouchEvent) => {
      if (startY.current === null) return
      const dy = e.touches[0].clientY - startY.current
      if (dy <= 0 || window.scrollY > 0) {
        startY.current = null
        pullRef.current = 0
        setPull(0)
        return
      }
      // Gedämpft: der Kreis folgt dem Finger langsamer, wie bei nativen Apps.
      const p = Math.min(MAX_PULL, dy * 0.5)
      pullRef.current = p
      setPull(p)
      if (e.cancelable) e.preventDefault() // iOS-Gummiband nicht zusätzlich ziehen
    }
    const onEnd = () => {
      if (startY.current === null) return
      startY.current = null
      const fire = pullRef.current >= THRESHOLD
      pullRef.current = 0
      setPull(0)
      if (fire) {
        setBusy(true)
        startTransition(() => router.refresh())
      }
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [busy, router])

  // Kreis noch kurz stehen lassen, damit ein schneller Refresh nicht nur aufblitzt.
  useEffect(() => {
    if (!busy || isPending) return
    const t = setTimeout(() => setBusy(false), 450)
    return () => clearTimeout(t)
  }, [busy, isPending])

  const visible = busy || pull > 4
  if (!visible) return null
  const y = busy ? 56 : pull - 20
  const ready = pull >= THRESHOLD

  return (
    <div
      aria-hidden={!busy}
      role={busy ? 'status' : undefined}
      aria-label={busy ? 'Wird aktualisiert' : undefined}
      className="md:hidden fixed left-1/2 z-[35] pointer-events-none"
      style={{
        top: 'env(safe-area-inset-top)',
        transform: `translate(-50%, ${y}px)`,
        transition: busy || pull === 0 ? 'transform .25s ease-out' : 'none',
        opacity: busy ? 1 : Math.min(1, pull / THRESHOLD),
      }}
    >
      <div className="fab-glass-light w-10 h-10 rounded-full flex items-center justify-center">
        <span
          className={`msym inline-block text-[22px] text-kh-teal ${busy ? 'animate-spin' : ''}`}
          style={busy ? undefined : { transform: `rotate(${pull * 3}deg)`, opacity: ready ? 1 : 0.7 }}
        >
          refresh
        </span>
      </div>
    </div>
  )
}
