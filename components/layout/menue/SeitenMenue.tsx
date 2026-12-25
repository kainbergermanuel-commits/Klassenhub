'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Avatar from '@/components/ui/Avatar'
import AvatarPickerModal from '@/components/ui/AvatarPickerModal'
import Wordmark from '@/components/ui/Wordmark'
import NavBadge from '@/components/layout/NavBadge'
import type { MenuePunkt } from '@/lib/menue'
import type { Profile } from '@/lib/types'
import { useAbmelden, useWechsel, type Wahl } from './wechsel'

interface Props {
  profile: Profile
  unterzeile: string
  punkte: MenuePunkt[]
  wahlArt: 'klasse' | 'kind'
  wahl: Wahl[]
  aktiveWahl: string | null
  isPreview?: boolean
}

/**
 * Seitenmenü am Computer: ein schwebendes Milchglas-Panel statt einer
 * durchgehenden Fläche mit Trennlinie. Bleibt beim Scrollen stehen, damit das
 * Konto unten immer erreichbar ist. Alle Klassen sind mit einem Klick wählbar.
 */
export default function SeitenMenue({ profile, unterzeile, punkte, wahlArt, wahl, aktiveWahl, isPreview = false }: Props) {
  const pathname = usePathname()
  const [schmal, setSchmal] = useState(false)
  const [konto, setKonto] = useState(false)
  const [picker, setPicker] = useState(!isPreview && profile.role === 'student' && !profile.avatar_seed)
  const kontoRef = useRef<HTMLDivElement>(null)
  const { gewaehlt, wechseln, laedt } = useWechsel(wahlArt, aktiveWahl)
  const abmelden = useAbmelden()

  // Tablet: schmal beginnen, sonst bleibt den Seiten zu wenig Breite.
  // Am Computer gilt, was zuletzt eingestellt wurde; Drehen des Tablets zählt mit.
  useEffect(() => {
    const tablet = window.matchMedia('(max-width: 1023px)')
    const setzen = () => {
      let gemerkt = false
      try { gemerkt = localStorage.getItem('menue-schmal') === '1' } catch { /* privat-Modus */ }
      setSchmal(tablet.matches || gemerkt)
    }
    setzen()
    tablet.addEventListener('change', setzen)
    return () => tablet.removeEventListener('change', setzen)
  }, [])
  function umklappen() {
    const neu = !schmal
    setSchmal(neu)
    if (window.matchMedia('(max-width: 1023px)').matches) return
    try { localStorage.setItem('menue-schmal', neu ? '1' : '0') } catch { /* privat-Modus */ }
  }
  useEffect(() => { setKonto(false) }, [pathname])
  useEffect(() => {
    if (!konto) return
    const klick = (e: PointerEvent) => { if (!kontoRef.current?.contains(e.target as Node)) setKonto(false) }
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') setKonto(false) }
    document.addEventListener('pointerdown', klick)
    document.addEventListener('keydown', taste)
    return () => { document.removeEventListener('pointerdown', klick); document.removeEventListener('keydown', taste) }
  }, [konto])

  const kontoZeile = 'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[14px] font-semibold text-kh-dark hover:bg-kh-teal-light/60 transition-colors'

  return (
    <>
      <aside className={`hidden md:block flex-shrink-0 relative z-20 p-3 pr-0 transition-[width] duration-300 ${schmal ? 'w-[88px]' : 'w-[260px]'}`}>
        <div className="menue-glas sticky top-3 h-[calc(100dvh-66px)] min-h-[420px] rounded-[26px] flex flex-col">
          <div className={`menue-kopf flex items-center pt-5 pb-4 ${schmal ? 'flex-col gap-2' : 'px-5 justify-between'}`}>
            <Link href="/" aria-label="Zur Startseite" className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-[9px] gradient-teal flex items-center justify-center text-white flex-shrink-0">
                <span className="msym text-[16px]" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
              </span>
              {!schmal && <Wordmark className="text-[15px]" />}
            </Link>
            <button
              onClick={umklappen}
              aria-label={schmal ? 'Menü ausklappen' : 'Menü einklappen'}
              title={schmal ? 'Ausklappen' : 'Einklappen'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-kh-muted hover:bg-white/80 transition-colors"
            >
              <span className={`msym text-[18px] transition-transform duration-300 ${schmal ? 'rotate-180' : ''}`}>chevron_left</span>
            </button>
          </div>

          {wahl.length > 1 && (
            <div className={`pb-3 ${schmal ? 'px-2' : 'px-3'}`}>
              <div
                role="group"
                aria-label={wahlArt === 'klasse' ? 'Klasse wählen' : 'Kind wählen'}
                aria-busy={laedt}
                className={`seg menue-wahl !rounded-[20px] flex ${schmal ? 'flex-col' : 'flex-wrap'}`}
              >
                {wahl.map(w => (
                  <button
                    key={w.id}
                    onClick={() => wechseln(w.id)}
                    aria-pressed={w.id === gewaehlt}
                    title={w.neu ? `${w.name}: neue Nachricht` : w.name}
                    aria-label={w.neu ? `${w.name}, neue Nachricht` : undefined}
                    className={`relative min-h-[34px] flex-1 px-1 text-[13px] font-bold transition-colors ${wahlArt === 'klasse' && !schmal ? 'min-w-[34px]' : 'min-w-[64px] truncate'} ${schmal ? '!min-w-0' : ''} ${w.id === gewaehlt ? 'seg-an' : ''} ${laedt && w.id === gewaehlt ? 'animate-pulse' : ''}`}
                  >
                    {schmal ? w.name.slice(0, 3) : w.name}
                    {w.neu && w.id !== gewaehlt && <span className="absolute top-1 right-1 w-2 h-2 rounded-full gradient-teal" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          <nav aria-label="Hauptmenü" className="flex-1 min-h-0 overflow-y-auto ohne-scrollbalken px-3 pb-3 flex flex-col gap-0.5">
            {punkte.map(p => {
              const aktiv = p.familie.includes(pathname)
              return (
                <div key={p.familie[0]}>
                  {p.gruppe && (schmal
                    ? <div className="h-px bg-kh-dark/[.07] mx-2 my-2" />
                    : <div className="menue-gruppe text-[12px] font-semibold text-[#566668] px-3 pt-3.5 pb-1">{p.gruppe}</div>)}
                  <Link
                    href={p.href}
                    {...(p.extern ? { target: '_blank', rel: 'noopener', prefetch: false } : {})}
                    aria-current={aktiv ? 'page' : undefined}
                    title={schmal ? p.label : undefined}
                    className={`menue-punkt group relative flex items-center gap-3 min-h-[42px] rounded-[14px] transition-colors tap ${schmal ? 'justify-center' : 'px-3'} ${aktiv ? 'menue-aktiv text-kh-dark' : 'text-[#56686A] hover:bg-white/60 hover:text-kh-dark'}`}
                  >
                    <span
                      className={`msym text-[21px] flex-shrink-0 ${aktiv ? 'text-kh-teal' : 'text-[#7F9192] group-hover:text-kh-teal'}`}
                      style={{ fontVariationSettings: `'FILL' ${aktiv ? 1 : 0}` }}
                    >{p.icon}</span>
                    {!schmal && <span className={`flex-1 min-w-0 text-[14px] leading-tight ${aktiv ? 'font-bold' : 'font-semibold'}`}>{p.label}</span>}
                    {!schmal && p.badge ? <NavBadge count={p.badge} kind={p.badgeKind} gross /> : null}
                    {schmal && p.badge ? <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full gradient-teal" /> : null}
                  </Link>
                </div>
              )
            })}
          </nav>

          <div ref={kontoRef} className="relative p-2">
            {konto && (
              <div className="absolute bottom-full left-2 mb-1 w-[232px] rounded-[20px] bg-white p-1.5 shadow-[0_12px_40px_rgba(20,40,45,.18)] ring-1 ring-kh-dark/5">
                <button onClick={() => { setKonto(false); setPicker(true) }} className={kontoZeile}><span className="msym text-[20px] text-[#7F9192]">face</span>Avatar ändern</button>
                <Link href="/einstellungen" aria-current={pathname === '/einstellungen' ? 'page' : undefined} className={`${kontoZeile} ${pathname === '/einstellungen' ? 'bg-kh-teal-light/60' : ''}`}><span className="msym text-[20px] text-[#7F9192]">settings</span>Einstellungen</Link>
                <Link href="/anleitung" aria-current={pathname === '/anleitung' ? 'page' : undefined} className={`${kontoZeile} ${pathname === '/anleitung' ? 'bg-kh-teal-light/60' : ''}`}><span className="msym text-[20px] text-[#7F9192]">auto_stories</span>Erste Schritte</Link>
                {profile.is_admin && <Link href="/admin" aria-current={pathname === '/admin' ? 'page' : undefined} className={`${kontoZeile} ${pathname === '/admin' ? 'bg-kh-teal-light/60' : ''}`}><span className="msym text-[20px] text-[#7F9192]">admin_panel_settings</span>Admin</Link>}
                <button onClick={abmelden} className={`${kontoZeile} hover:!bg-red-50 hover:text-kh-red`}><span className="msym text-[20px]">power_settings_new</span>Abmelden</button>
              </div>
            )}
            <button
              onClick={() => setKonto(k => !k)}
              aria-expanded={konto}
              aria-label="Konto und Einstellungen"
              className={`w-full flex items-center gap-3 p-2 rounded-[18px] transition-colors ${['/einstellungen', '/anleitung', '/admin'].includes(pathname) ? 'menue-aktiv' : 'hover:bg-white/60'} ${schmal ? 'justify-center' : 'text-left'}`}
            >
              <Avatar name={profile.full_name} color={profile.avatar_color} seed={profile.avatar_seed} hairColor={profile.avatar_hair_color} skinColor={profile.avatar_skin_color} size={schmal ? 36 : 44} />
              {!schmal && (
                <>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14px] font-bold text-kh-dark leading-tight truncate">{profile.full_name}</span>
                    <span className="block text-[12px] text-[#566668] font-medium truncate">{unterzeile}</span>
                  </span>
                  <span className={`msym text-[20px] text-[#7F9192] transition-transform ${konto ? 'rotate-180' : ''}`}>expand_less</span>
                </>
              )}
            </button>
          </div>
        </div>
      </aside>

      {picker && (
        <AvatarPickerModal
          currentSeed={profile.avatar_seed}
          currentHairColor={profile.avatar_hair_color}
          currentSkinColor={profile.avatar_skin_color}
          currentGender={profile.gender}
          showGender={profile.role === 'student'}
          userName={profile.full_name}
          color={profile.avatar_color}
          onClose={() => setPicker(false)}
        />
      )}
    </>
  )
}
