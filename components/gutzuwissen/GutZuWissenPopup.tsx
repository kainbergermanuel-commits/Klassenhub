'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { designNeuSteht, type DesignVariante } from '@/components/home/DesignNeuPopup'
import { deviceStatus } from '@/lib/push/client'

/**
 * Einmalige Vorstellung von „Gut zu wissen“ auf der Startseite, mit einem
 * kurzen stummen Klick-Video. Nur in freigegebenen Klassen (app/(app)/page.tsx).
 *
 * Kein Enddatum: Weitere Klassen kommen später dazu, und auch dort soll es
 * jede Person einmal sehen. „Später“ heißt drei Tage Ruhe, beim zweiten Mal
 * für immer. Gemerkt wird pro Gerät, wie bei PushPromptCard.
 *
 * Videos: public/videos, erzeugt in Websites/classhaven-clip/gut-zu-wissen.
 * Sie zeigen nur erfundene Namen.
 */
type Rolle = 'eltern' | 'lehrer'
const KEY = (r: Rolle) => `kh-gut-zu-wissen-${r}`
const PAUSE_TAGE = 3

const INHALT: Record<Rolle, { text: string; klein: string; ziel: string; bild: string }> = {
  eltern: {
    text: 'Allergie, Turnbefreiung, Heimweg: Tragen Sie ein, was die Lehrpersonen länger wissen sollen. Und Sie entscheiden, wo Ihr Kind auf Fotos zu sehen sein darf.',
    klein: 'Freiwillig und jederzeit änderbar.',
    ziel: '/gut-zu-wissen',
    bild: 'Kurzes Video ohne Ton: am Handy eine Angabe machen und die Foto-Erlaubnisse wählen',
  },
  lehrer: {
    text: 'Die Eltern tragen ein, du schaust unter „Klasse“ nach: Notfälle zuerst, Ausflugsblatt zum Drucken und wer aufs Foto darf.',
    klein: 'Vertraulich, also nicht vor der Klasse öffnen. Das Notfallblatt auf Papier gilt weiterhin.',
    ziel: '/klasse',
    bild: 'Kurzes Video ohne Ton: am Computer eine Situation wählen, das Ausflugsblatt drucken und den Foto-Check verwenden',
  },
}

type Memo = { spaeter: number; bis?: string; fertig?: boolean }

function lies(r: Rolle): Memo {
  const roh = localStorage.getItem(KEY(r))
  if (!roh) return { spaeter: 0 }
  try { return JSON.parse(roh) as Memo } catch { return { spaeter: 0 } }
}

export default function GutZuWissenPopup({ rolle, design, mitPushTipp }: {
  rolle: Rolle
  /** Der Design-Hinweis derselben Startseite hat Vorrang: nie zwei Popups. */
  design: DesignVariante
  /** Nur mit echtem Login und wo Benachrichtigungen angeboten werden. */
  mitPushTipp: boolean
}) {
  const [zeigen, setZeigen] = useState(false)
  const [pushTipp, setPushTipp] = useState(false)
  const router = useRouter()
  const t = INHALT[rolle]

  useEffect(() => {
    try {
      const memo = lies(rolle)
      if (memo.fertig || (memo.bis && new Date() < new Date(memo.bis))) return
      // Erst beim nächsten Besuch, wenn heute schon der Design-Hinweis steht.
      if (designNeuSteht(design)) return
      setZeigen(true)
    } catch {
      // Gesperrter Speicher: lieber gar nicht zeigen als bei jedem Aufruf.
    }
  }, [rolle, design])

  useEffect(() => {
    if (!zeigen || !mitPushTipp) return
    deviceStatus().then(s => setPushTipp(s === 'off' || s === 'ios-install')).catch(() => {})
  }, [zeigen, mitPushTipp])

  const merke = useCallback((memo: Memo) => {
    setZeigen(false)
    try { localStorage.setItem(KEY(rolle), JSON.stringify(memo)) } catch { /* siehe oben */ }
  }, [rolle])

  const spaeter = useCallback(() => {
    let n = 1
    try { n = lies(rolle).spaeter + 1 } catch { /* siehe oben */ }
    merke(n >= 2
      ? { spaeter: n, fertig: true }
      : { spaeter: n, bis: new Date(Date.now() + PAUSE_TAGE * 86_400_000).toISOString() })
  }, [rolle, merke])

  if (!zeigen) return null

  return (
    <Fenster onEsc={spaeter}>
      <Vorfuehrung rolle={rolle} beschreibung={t.bild} />

      <div className="min-w-0">
        <h2 id="gzw-neu-titel" className="font-extrabold text-[20px] leading-snug text-kh-dark mt-4 [@media(max-height:500px)_and_(min-width:600px)]:mt-0">Neu: Gut zu wissen</h2>
        <p className="text-[14px] text-kh-dark/85 font-medium leading-relaxed mt-1.5">{t.text}</p>
        <p className="text-[13px] text-kh-muted font-medium leading-relaxed mt-1.5">{t.klein}</p>

        <div className="flex gap-2 mt-4">
          <button
            type="button"
            onClick={() => { merke({ spaeter: 0, fertig: true }); router.push(t.ziel) }}
            className="flex-1 min-h-[44px] px-4 rounded-full gradient-teal text-white text-[14px] font-extrabold hover:brightness-105 transition-[filter,opacity] duration-150 tap"
          >
            Jetzt ansehen
          </button>
          <button
            type="button"
            onClick={spaeter}
            className="min-h-[44px] px-5 rounded-full text-[14px] font-bold text-kh-muted ring-1 ring-inset ring-kh-border hover:text-kh-dark transition-colors tap"
          >
            Später
          </button>
        </div>

        {pushTipp && (
          <Link
            href="/einstellungen"
            onClick={spaeter}
            className="mt-3 -mb-1 pt-2 min-h-[44px] flex items-center gap-2.5 border-t border-kh-border/60 text-[13px] font-medium leading-snug text-kh-muted hover:text-kh-dark transition-colors"
          >
            <span className="msym text-[20px] flex-shrink-0 text-kh-teal" aria-hidden="true">notifications</span>
            <span>
              {rolle === 'eltern' ? 'Benachrichtigungen können Sie in den ' : 'Benachrichtigungen kannst du in den '}
              <span className="font-bold text-kh-teal underline underline-offset-2">Einstellungen</span> einschalten.
            </span>
          </Link>
        )}
      </div>
    </Fenster>
  )
}

function Fenster({ onEsc, children }: { onEsc: () => void; children: React.ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => { panel.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') onEsc() }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [onEsc])

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 bg-kh-dark/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gzw-neu-titel"
    >
      <div
        ref={panel}
        tabIndex={-1}
        className="modal-panel outline-none w-full max-w-[420px] max-h-[92dvh] overflow-y-auto ohne-scrollbalken rounded-3xl p-4 sm:p-5 [@media(max-height:500px)_and_(min-width:600px)]:max-w-[720px] [@media(max-height:500px)_and_(min-width:600px)]:grid [@media(max-height:500px)_and_(min-width:600px)]:grid-cols-[auto_1fr] [@media(max-height:500px)_and_(min-width:600px)]:gap-5 [@media(max-height:500px)_and_(min-width:600px)]:items-center bg-white/95 backdrop-blur-xl ring-1 ring-white/70 shadow-[0_20px_50px_rgba(20,40,45,.35)]"
      >
        {children}
      </div>
    </div>
  )
}

/** Größe: so groß, dass Text und Knöpfe ohne Scrollen Platz haben. Am quer
 *  gehaltenen Handy steht das Video links neben dem Text.
 *
 *  Stummes Video in Schleife. Bei „Bewegung reduzieren“ oder Datensparmodus
 *  steht das Standbild, und erst ein Tipp startet es. Dasselbe gilt, wenn das
 *  Gerät den Selbststart verweigert (iPhone im Stromsparmodus). */
function Vorfuehrung({ rolle, beschreibung }: { rolle: Rolle; beschreibung: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const [laeuft, setLaeuft] = useState(false)

  useEffect(() => {
    const v = video.current
    if (!v) return
    // React setzt „muted“ nicht als Attribut; ohne stumm kein Selbststart.
    v.muted = true
    const sparen = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (sparen || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    v.play().catch(() => {})
  }, [])

  function umschalten() {
    const v = video.current
    if (!v) return
    if (v.paused) v.play().catch(() => {})
    else v.pause()
  }

  return (
    <div className="relative mx-auto aspect-square overflow-hidden rounded-2xl bg-[#0F8A82] w-[min(100%,max(210px,100dvh-400px))] [@media(max-height:500px)_and_(min-width:600px)]:w-[min(300px,78dvh)]">
      <video
        ref={video}
        className="block w-full h-full"
        src={`/videos/gut-zu-wissen-${rolle}.mp4`}
        poster={`/videos/gut-zu-wissen-${rolle}.jpg`}
        width={1080}
        height={1080}
        muted
        loop
        playsInline
        preload="none"
        disablePictureInPicture
        aria-label={beschreibung}
        onPlay={() => setLaeuft(true)}
        onPause={() => setLaeuft(false)}
      />
      {/* Ganze Fläche ist der Knopf; das Zeichen steht nur, wenn es steht. */}
      <button
        type="button"
        onClick={umschalten}
        aria-label={laeuft ? 'Video anhalten' : 'Video abspielen'}
        className="absolute inset-0 flex items-center justify-center rounded-2xl focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white/80 outline-none"
      >
        {!laeuft && (
          <span className="w-14 h-14 rounded-full bg-white/95 text-kh-teal shadow-[0_6px_18px_rgba(20,40,45,.3)] flex items-center justify-center" aria-hidden="true">
            <span className="msym text-[34px]" style={{ fontVariationSettings: "'FILL' 1" }}>play_arrow</span>
          </span>
        )}
      </button>
    </div>
  )
}
