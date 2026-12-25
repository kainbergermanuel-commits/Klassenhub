'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Avatar from '@/components/ui/Avatar'
import AvatarPickerModal from '@/components/ui/AvatarPickerModal'
import NavBadge from '@/components/layout/NavBadge'
import type { MenuePunkt } from '@/lib/menue'
import type { Profile } from '@/lib/types'
import { useAbmelden, useWechsel, type Wahl } from './wechsel'

interface Props {
  profile: Profile
  unterzeile: string
  leiste: MenuePunkt[]
  mehr: MenuePunkt[]
  wahlArt: 'klasse' | 'kind'
  wahl: Wahl[]
  aktiveWahl: string | null
}

/**
 * Menü am Handy: schwebende Leiste mit vier Zielen und „Mehr“. Klasse bzw. Kind
 * steht oben rechts auf jeder Seite, dort, wo früher der Menüknopf saß.
 *
 * Muss innerhalb von <main> liegen (z-10): nur so decken Fenster (z-50 und
 * höher) und der Klassenchat (z-70, Vollbild) die Leiste zu.
 */
export default function HandyMenue({ profile, unterzeile, leiste, mehr, wahlArt, wahl, aktiveWahl }: Props) {
  const pathname = usePathname()
  const [offen, setOffen] = useState<null | 'mehr' | 'wahl'>(null)
  const [picker, setPicker] = useState(false)
  const blatt = useRef<HTMLDivElement>(null)
  const { gewaehlt, wechseln, laedt } = useWechsel(wahlArt, aktiveWahl)
  const abmelden = useAbmelden()

  useEffect(() => { setOffen(null) }, [pathname])
  useEffect(() => {
    if (!offen) return
    blatt.current?.focus({ preventScroll: true })
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') setOffen(null) }
    document.addEventListener('keydown', taste)
    return () => document.removeEventListener('keydown', taste)
  }, [offen])

  const inMehr = !leiste.some(p => p.href === pathname)
  const woandersNeu = wahl.some(w => w.neu && w.id !== gewaehlt)
  const neuInMehr = mehr.some(p => p.badge)
  const name = wahl.find(w => w.id === gewaehlt)?.name ?? ''
  const zelle = 'relative flex-1 max-[359px]:flex-auto min-w-0 min-h-[54px] rounded-[20px] flex flex-col items-center justify-center gap-0.5 text-[11px] leading-none tap'

  return (
    <div className="md:hidden">
      {/* Zu: gleich groß wie die Knöpfe darunter („Neue Hausübung“), damit beide
          als eine Reihe wirken. Offen: dieselbe Kapsel wie am Computer, sie
          entfaltet sich an Ort und Stelle nach links. */}
      {wahl.length > 1 && offen !== 'wahl' && (
        <button
          onClick={() => setOffen('wahl')}
          aria-haspopup="dialog"
          aria-label={`${wahlArt === 'klasse' ? 'Klasse' : 'Kind'} ${name}, wechseln${woandersNeu ? '. Neue Nachricht in einer anderen Klasse' : ''}`}
          className="fixed top-[calc(env(safe-area-inset-top)+1.5rem)] right-4 z-30 min-w-11 max-w-[92px] h-11 px-2 flex flex-col items-center justify-center rounded-2xl fab-glass-light text-kh-dark active:scale-95 transition-transform"
        >
          <span className={`max-w-full truncate text-[15px] leading-[17px] font-extrabold ${laedt ? 'animate-pulse' : ''}`}>{name}</span>
          <span className="msym text-[15px] !leading-[11px] h-[11px] text-kh-teal">expand_more</span>
          {woandersNeu && <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full gradient-teal ring-2 ring-white" />}
        </button>
      )}

      {offen && <div className={`fixed inset-0 z-[60] ${offen === 'mehr' ? 'bg-[#14282D]/25' : 'bg-[#14282D]/10'}`} onClick={() => setOffen(null)} />}

      {offen === 'wahl' && (
        <div
          ref={blatt} tabIndex={-1} role="dialog" aria-label={wahlArt === 'klasse' ? 'Klasse wählen' : 'Kind wählen'}
          className="menue-kapsel menue-entfalten outline-none fixed top-[calc(env(safe-area-inset-top)+1.375rem)] right-4 z-[62] max-w-[calc(100vw-2rem)] h-12 p-[3px] rounded-full flex overflow-x-auto ohne-scrollbalken"
        >
          {wahl.map(w => (
            <button
              key={w.id}
              onClick={() => { setOffen(null); wechseln(w.id) }}
              aria-pressed={w.id === gewaehlt}
              aria-label={w.neu ? `${w.name}, neue Nachricht` : undefined}
              className={`relative flex-shrink-0 min-w-[46px] h-[42px] rounded-full text-[15px] font-bold tap ${wahlArt === 'kind' ? 'px-4' : 'px-1.5'} ${w.id === gewaehlt ? 'seg-an' : ''}`}
            >
              {w.name}
              {w.neu && w.id !== gewaehlt && <span className="absolute top-[7px] right-[7px] w-2 h-2 rounded-full gradient-teal" />}
            </button>
          ))}
        </div>
      )}

      {offen === 'mehr' && (
        <div ref={blatt} tabIndex={-1} role="dialog" aria-label="Mehr" className="menue-blatt outline-none fixed inset-x-3 z-[62] bottom-[calc(var(--leiste-abstand)+76px)] max-h-[70dvh] overflow-y-auto ohne-scrollbalken rounded-[28px] p-3 menue-auf origin-bottom">
          <button onClick={() => { setOffen(null); setPicker(true) }} className="w-full flex items-center gap-3 p-2 mb-2 rounded-[18px] text-left tap">
            <Avatar name={profile.full_name} color={profile.avatar_color} seed={profile.avatar_seed} hairColor={profile.avatar_hair_color} skinColor={profile.avatar_skin_color} size={44} />
            <span className="flex-1 min-w-0">
              <span className="block text-[16px] font-bold text-kh-dark leading-tight truncate">{profile.full_name}</span>
              <span className="block text-[13px] text-[#566668] font-medium truncate">{unterzeile}</span>
            </span>
            <span className="msym text-[20px] text-[#7F9192]">edit</span>
          </button>
          <div className="grid grid-cols-3 gap-2">
            {mehr.map(p => {
              const aktiv = pathname === p.href
              return (
                <Link key={p.href} href={p.href} {...(p.extern ? { target: '_blank', rel: 'noopener', prefetch: false } : {})} onClick={() => setOffen(null)} aria-current={aktiv ? 'page' : undefined}
                  className={`relative min-h-[78px] px-1 rounded-[18px] flex flex-col items-center justify-center gap-1.5 text-center text-[13px] leading-tight font-semibold tap ${aktiv ? 'bg-kh-teal/[.14] text-kh-dark' : 'bg-kh-teal/[.05] text-[#46585A]'}`}>
                  <span className="msym text-[25px] text-kh-teal" style={{ fontVariationSettings: `'FILL' ${aktiv ? 1 : 0}` }}>{p.icon}</span>
                  {p.label}
                  {p.badge ? <span className="absolute top-1.5 right-1.5"><NavBadge count={p.badge} kind={p.badgeKind} gross /></span> : null}
                </Link>
              )
            })}
          </div>
          <div className="flex justify-around mt-2.5 pt-2 border-t border-kh-dark/[.07]">
            {[
              { href: '/einstellungen', icon: 'settings', label: 'Einstellungen' },
              { href: '/anleitung', icon: 'auto_stories', label: 'Hilfe' },
              ...(profile.is_admin ? [{ href: '/admin', icon: 'admin_panel_settings', label: 'Admin' }] : []),
            ].map(k => (
              <Link key={k.href} href={k.href} onClick={() => setOffen(null)} className="min-h-[48px] px-2 flex flex-col items-center justify-center gap-0.5 text-[12px] font-semibold text-[#56686A] tap">
                <span className="msym text-[21px]">{k.icon}</span>{k.label}
              </Link>
            ))}
            <button onClick={abmelden} className="min-h-[48px] px-2 flex flex-col items-center justify-center gap-0.5 text-[12px] font-semibold text-[#56686A] tap">
              <span className="msym text-[21px]">power_settings_new</span>Abmelden
            </button>
          </div>
        </div>
      )}

      <nav
        aria-label="Hauptmenü"
        className={`menue-leiste fixed inset-x-3 bottom-[var(--leiste-abstand)] rounded-[26px] p-1.5 flex gap-0.5 ${offen === 'mehr' ? 'z-[61]' : 'z-30'}`}
      >
        {leiste.map(p => {
          const aktiv = pathname === p.href && offen !== 'mehr'
          return (
            <Link key={p.href} href={p.href} onClick={() => setOffen(null)} aria-current={pathname === p.href ? 'page' : undefined}
              aria-label={p.badge ? `${p.label}, ${p.badge} ${p.badgeKind === 'new' ? 'neu' : 'offen'}` : undefined}
              className={`${zelle} ${aktiv ? 'bg-kh-teal/[.11] text-[#0B6E67] font-bold' : 'text-[#56686A] font-semibold'}`}>
              <span className="relative">
                <span className={`msym block text-[24px] ${aktiv ? 'text-kh-teal' : ''}`} style={{ fontVariationSettings: `'FILL' ${aktiv ? 1 : 0}` }}>{p.icon}</span>
                {p.badge ? (p.badgeKind === 'new'
                  ? <span className="absolute -top-0.5 -right-1 w-2.5 h-2.5 rounded-full gradient-teal ring-2 ring-white" />
                  : <span className="absolute -top-1.5 -right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-white text-kh-teal text-[11px] font-bold flex items-center justify-center shadow-[0_1px_4px_rgba(20,40,45,.2)]">{p.badge > 9 ? '9+' : p.badge}</span>) : null}
              </span>
              <span className="max-w-full truncate py-px">{p.label}</span>
            </Link>
          )
        })}
        <button onClick={() => setOffen(o => (o === 'mehr' ? null : 'mehr'))} aria-expanded={offen === 'mehr'}
          aria-label={neuInMehr ? 'Mehr, enthält Neues' : 'Mehr'}
          className={`${zelle} ${offen === 'mehr' || inMehr ? 'bg-kh-teal/[.11] text-[#0B6E67] font-bold' : 'text-[#56686A] font-semibold'}`}>
          <span className="relative">
            <span className="msym block text-[24px]">{offen === 'mehr' ? 'close' : 'menu'}</span>
            {neuInMehr && offen !== 'mehr' && <span className="absolute -top-0.5 -right-1 w-2.5 h-2.5 rounded-full gradient-teal ring-2 ring-white" />}
          </span>
          <span className="py-px">Mehr</span>
        </button>
      </nav>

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
    </div>
  )
}
