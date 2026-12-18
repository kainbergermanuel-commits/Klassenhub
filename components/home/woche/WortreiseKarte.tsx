'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { isSchoolday } from '@/lib/date'

/**
 * Tägliche Erinnerung an die Wortreise (Vokabeltraining, eigene App unter /training).
 * Bewusst KEINE Hausübung (Manuel 18.12.2026): nichts zum Abhaken, kein „versäumt“,
 * am Wochenende gar nicht da. ClassHaven weiß nicht, ob das Kind geübt hat (andere App),
 * darum merkt sich die Karte nur auf diesem Gerät, dass sie heute geöffnet wurde, und wird dann ruhig.
 */
const SAETZE = [
  'Ein paar Wörter am Tag, und sie bleiben im Kopf.',
  'Dein Murmeltier wartet schon auf dich.',
  'Kurz üben, dann sitzt es.',
  'Zehn Minuten, und du kommst ein Stück weiter.',
  'Wiederholen macht die Wörter fest.',
]

export default function WortreiseKarte({ heute, userId }: { heute: string; userId: string }) {
  const key = `meine-woche:wortreise:${userId}:${heute}`
  // '1' = heute geöffnet, 'weg' = heute weggeräumt (kommt am nächsten Schultag wieder)
  const [stand, setStand] = useState<string | null>(null)
  useEffect(() => {
    try { setStand(localStorage.getItem(key)) } catch { /* privat-Modus */ }
  }, [key])
  const geoeffnet = stand === '1'
  if (!isSchoolday(heute) || stand === 'weg') return null

  const tag = new Date(`${heute}T00:00:00`).getDay()
  const satz = SAETZE[tag % SAETZE.length]
  function merken(wert: '1' | 'weg') {
    setStand(wert)
    try { localStorage.setItem(key, wert) } catch { /* privat-Modus */ }
  }

  return (
    <section className="home-glass glass-dicht relative overflow-hidden rounded-2xl p-4 shadow-[0_8px_16px_rgba(20,40,45,.10)]" style={{ background: 'linear-gradient(135deg, #F2F7FB 0%, #FEFEFC 100%)' }}>
      <div className="flex items-center gap-3">
        <div className="relative w-14 h-14 flex-shrink-0">
          <Image src="/images/characters/wortreise-murmeltier.png" alt="" fill sizes="56px" className={`object-contain ${geoeffnet ? 'opacity-70' : ''}`} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wide text-kh-dark/60">Englisch · Wortreise</p>
          {geoeffnet ? (
            <>
              <h2 className="font-extrabold text-[16px] text-kh-dark leading-snug">Heute schon auf der Wortreise</h2>
              <p className="text-[13px] text-kh-dark/75 font-medium mt-0.5">Stark! Morgen geht es weiter.</p>
            </>
          ) : (
            <>
              <h2 className="font-extrabold text-[16px] text-kh-dark leading-snug">Heute 10 Minuten Vokabeln</h2>
              <p className="text-[13px] text-kh-dark/75 font-medium mt-0.5">{satz}</p>
            </>
          )}
        </div>
        {geoeffnet && (
          <button onClick={() => merken('weg')} aria-label="Karte für heute wegräumen" className="-mr-1.5 -mt-1.5 self-start w-11 h-11 flex items-center justify-center rounded-full text-kh-muted active:opacity-60 tap-sm">
            <span className="msym text-[20px]">close</span>
          </button>
        )}
      </div>
      <a
        href="/training"
        target="_blank"
        rel="noopener"
        onClick={() => merken('1')}
        className={`mt-3 flex items-center justify-center gap-2 rounded-xl py-2.5 text-[14px] font-extrabold tap ${geoeffnet ? 'bg-white text-kh-teal ring-1 ring-inset ring-kh-teal/25' : 'bg-[#2F6DB5] text-white'}`}
      >
        <span className="msym text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>{geoeffnet ? 'menu_book' : 'arrow_forward'}</span>
        {geoeffnet ? 'Nochmal üben' : 'Zur Wortreise'}
      </a>
    </section>
  )
}
