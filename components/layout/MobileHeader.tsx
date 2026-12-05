'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { forgetDeviceOnLogout } from '@/lib/push/client'
import Avatar from '@/components/ui/Avatar'
import NavBadge from '@/components/layout/NavBadge'
import AvatarPickerModal from '@/components/ui/AvatarPickerModal'
import { gendered } from '@/lib/gender'
import { STREAKS_SUBLINKS } from '@/lib/streaksNav'
import type { Profile, Class } from '@/lib/types'
import ChildSwitcher, { type ChildOption } from '@/components/layout/ChildSwitcher'
import Wordmark from '@/components/ui/Wordmark'

interface NavItem {
  href: string
  icon: string
  label: string
  badge?: number
  /** „count" = offene Arbeit (Ziffer bleibt stehen), „new" = Ungesehenes (nur Punkt) */
  badgeKind?: 'count' | 'new'
  /** Beginnt eine neue Gruppe — dezentes Label davor (siehe Desktop-Sidebar) */
  section?: string
}

interface Props {
  profile: Profile
  klass: Class | null
  navItems: NavItem[]
  teacherClasses?: Class[]
  activeClassId?: string | null
  parentChildren?: ChildOption[]
  activeChildId?: string | null
}

export default function MobileHeader({ profile, klass, navItems, teacherClasses = [], activeClassId, parentChildren = [], activeChildId = null }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [showPicker, setShowPicker] = useState(false)
  const [switchingClass, setSwitchingClass] = useState(false)

  const showClassSwitcher = profile.role === 'teacher' && teacherClasses.length > 1

  async function handleSwitchClass(classId: string) {
    if (switchingClass || classId === activeClassId) return
    setSwitchingClass(true)
    await fetch('/api/active-class', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ classId }),
    })
    setSwitchingClass(false)
    setOpen(false)
    router.refresh()
  }

  const roleLabel =
    profile.role === 'teacher' ? 'Lehrperson'
    : profile.role === 'parent' ? 'Elternteil'
    : gendered('Schüler', profile.gender)

  async function handleLogout() {
    const supabase = createClient()
    await forgetDeviceOnLogout()
    await Promise.all([
      supabase.auth.signOut(),
      fetch('/api/preview-role', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: null }) }),
    ])
    router.replace('/login')
    router.refresh()
  }

  return (
    <>
      {/* Schwebender Burger (nur Mobile). Massiv weiß, ohne backdrop-blur:
          vor einem Bild wirkte er sonst verschwommen (iOS zeichnet Elemente mit
          Hintergrund-Unschärfe teils unscharf, und das Bild schimmerte durch). */}
      <button
        onClick={() => setOpen(true)}
        className="md:hidden fixed top-[calc(env(safe-area-inset-top)+0.75rem)] right-4 z-30 w-11 h-11 flex items-center justify-center rounded-2xl bg-white ring-1 ring-kh-border/60 text-kh-dark shadow-[0_1px_3px_rgba(20,40,45,.14)] active:scale-95 transition-transform"
        aria-label="Menü öffnen"
      >
        <span className="msym text-[24px]">menu</span>
      </button>

      {/* Backdrop */}
      {open && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Drawer */}
      <div className={`md:hidden fixed top-3 bottom-3 left-3 z-50 w-[272px] bg-gradient-to-bl from-[#FFFDF8] to-[#F4EEE0] flex flex-col rounded-[32px] overflow-hidden shadow-[0_20px_60px_rgba(20,40,45,.45)] transition-transform duration-300 ${open ? 'translate-x-0' : '-translate-x-[115%]'}`}>
        {/* Header im Drawer */}
        <div className="flex items-center justify-between px-5 pt-5 pb-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-[9px] gradient-teal flex items-center justify-center text-white flex-shrink-0">
              <span className="msym text-[16px]" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
            </div>
            <Wordmark className="text-[15px]" />
          </div>
          <button
            onClick={() => setOpen(false)}
            className="w-8 h-8 flex items-center justify-center rounded-full text-kh-muted hover:bg-[#EDEDEC] transition-colors"
          >
            <span className="msym text-[20px]">close</span>
          </button>
        </div>

        {/* Profil */}
        <div className="flex items-center gap-3 px-5 pb-5">
          <button onClick={() => setShowPicker(true)} className="relative group focus:outline-none flex-shrink-0">
            <Avatar
              name={profile.full_name}
              color={profile.avatar_color}
              seed={profile.avatar_seed}
              hairColor={profile.avatar_hair_color}
              skinColor={profile.avatar_skin_color}
              size={44}
            />
            <div className="absolute inset-0 rounded-full bg-black/0 group-hover:bg-black/15 transition-colors flex items-center justify-center">
              <span className="msym text-white text-[16px] opacity-0 group-hover:opacity-100 transition-opacity" style={{ fontVariationSettings: "'FILL' 1" }}>edit</span>
            </div>
          </button>
          <div className="min-w-0">
            <div className="font-bold text-[14px] text-kh-dark leading-tight truncate flex items-center gap-1">
              {profile.full_name}
              {profile.is_admin && (
                <span className="msym text-[14px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>shield_person</span>
              )}
            </div>
            <div className="text-[12px] text-kh-muted font-medium">
              {roleLabel}{klass ? ` · ${klass.name}` : ''}
            </div>
          </div>
        </div>

        {/* Kinder-Umschalter (nur bei mehreren Kindern) */}
        {parentChildren.length > 1 && (
          <div className="px-4 pt-3">
            <ChildSwitcher kinder={parentChildren} activeChildId={activeChildId} />
          </div>
        )}

        {/* Klassen-Wechsler */}
        {showClassSwitcher && (
          <div className="px-4 pt-3">
            <span className="text-[11px] font-bold text-kh-muted/70 block mb-1.5">Klasse</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {teacherClasses.map(c => (
                <button
                  key={c.id}
                  onClick={() => handleSwitchClass(c.id)}
                  disabled={switchingClass}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-semibold transition-all ${
                    c.id === activeClassId
                      ? 'gradient-teal text-white shadow-sm'
                      : 'text-kh-muted hover:bg-kh-border/20'
                  }`}
                >
                  <span className="msym text-[15px]" style={{ fontVariationSettings: `'FILL' ${c.id === activeClassId ? 1 : 0}` }}>
                    group
                  </span>
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Nav */}
        <nav className="flex flex-col gap-0.5 px-3 pt-3 flex-1 overflow-y-auto">
          {navItems.map(item => {
            const isStreaksItem = item.href === '/streaks'
            const onStreaksFamily = isStreaksItem && pathname.startsWith('/streaks')
            const active = pathname === item.href
            // Wie in der Desktop-Sidebar: "Abenteuer" bleibt nur dezent grün
            // markiert, wenn eine Unterseite aktiv ist — die Pille wandert auf
            // den aktiven Unterlink darunter.
            const halfActive = isStreaksItem && pathname.startsWith('/streaks/')
            return (
              <div key={item.href}>
                {item.section && (
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-kh-muted/60 px-3.5 pt-3 pb-1">
                    {item.section}
                  </div>
                )}
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all tap ${
                    active
                      ? 'bg-kh-teal-light text-kh-dark'
                      : halfActive
                      ? 'text-kh-teal'
                      : 'text-kh-muted hover:bg-[#EDEDEC]'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-0 bottom-0 w-[3.8px] gradient-teal rounded-l-xl" />
                  )}
                  <span
                    className="msym text-[22px] flex-shrink-0"
                    style={{
                      fontVariationSettings: `'FILL' ${active || halfActive ? 1 : 0}`,
                      color: active || halfActive ? '#0F8A82' : undefined,
                    }}
                  >
                    {item.icon}
                  </span>
                  <span className={`flex-1 text-[14px] ${active ? 'font-bold' : 'font-semibold'}`}>
                    {item.label}
                  </span>
                  {item.badge ? (
                    <NavBadge count={item.badge} kind={item.badgeKind} />
                  ) : null}
                </Link>

                {/* Abenteuer-Unterseiten — nur sichtbar, solange man auf einer
                    /streaks-Seite ist, analog zur Desktop-Sidebar. */}
                {onStreaksFamily && STREAKS_SUBLINKS.map(sub => {
                  const subActive = pathname === sub.href
                  return (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      onClick={() => setOpen(false)}
                      className={`relative flex items-center gap-2 py-2 pl-[42px] pr-3.5 mx-0 rounded-lg text-[13px] transition-all ${
                        subActive
                          ? 'bg-kh-teal-light text-kh-dark font-bold'
                          : 'text-kh-muted hover:text-kh-dark hover:bg-[#EDEDEC] font-semibold'
                      }`}
                    >
                      <span
                        className="msym text-[16px] flex-shrink-0"
                        style={{ fontVariationSettings: `'FILL' ${subActive ? 1 : 0}`, color: subActive ? '#0F8A82' : undefined }}
                      >
                        {sub.icon}
                      </span>
                      {sub.label}
                    </Link>
                  )
                })}
              </div>
            )
          })}
        </nav>

        {/* Einstellungen + Abmelden */}
        <div className="p-4 flex justify-center gap-2">
          <Link
            href="/einstellungen"
            onClick={() => setOpen(false)}
            className={`flex flex-col items-center gap-0.5 py-2 px-4 rounded-xl transition-colors ${
              pathname === '/einstellungen' ? 'text-kh-teal' : 'text-kh-muted hover:text-kh-dark hover:bg-[#EDEDEC]'
            }`}
          >
            <span className="msym text-[20px]" style={{ fontVariationSettings: `'FILL' ${pathname === '/einstellungen' ? 1 : 0}` }}>settings</span>
            <span className="text-[10px] font-semibold">Einstellungen</span>
          </Link>
          <button
            onClick={handleLogout}
            className="flex flex-col items-center gap-0.5 py-2 px-4 rounded-xl text-kh-muted hover:text-kh-red hover:bg-red-50 transition-colors"
          >
            <span className="msym text-[20px]">power_settings_new</span>
            <span className="text-[10px] font-semibold">Abmelden</span>
          </button>
        </div>
      </div>
      {showPicker && (
        <AvatarPickerModal
          currentSeed={profile.avatar_seed}
          currentHairColor={profile.avatar_hair_color}
          currentSkinColor={profile.avatar_skin_color}
          currentGender={profile.gender}
          showGender={profile.role === 'student'}
          userName={profile.full_name}
          color={profile.avatar_color}
          onClose={() => setShowPicker(false)}
        />
      )}
    </>
  )
}
