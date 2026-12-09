'use client'

import { useEffect, useState } from 'react'
import {
  removePushSubscription, sendTestPush,
  loadNotificationPrefs, setNotificationPref,
} from '@/app/actions/push'
import type { PushSubscriptionJSON } from '@/lib/push/send'
import type { PushKind } from '@/lib/push/recipients'
import { deviceStatus, enablePush, type DeviceStatus } from '@/lib/push/client'

type Status = 'loading' | DeviceStatus

type Art = { kind: PushKind; titel: string; text: string; icon: string }

/** Welche Arten eine Rolle bekommt, und wie sie heißen. Reihenfolge = Anzeige. */
const ARTEN: Record<'parent' | 'teacher', Art[]> = {
  parent: [
    { kind: 'messages', icon: 'menu_book', titel: 'Mitteilungsheft', text: 'Sofort, wenn eine Lehrperson schreibt.' },
    { kind: 'reminders', icon: 'push_pin', titel: 'Neue Erinnerungen', text: 'Wenn etwas zu unterschreiben, mitzugeben oder zu beachten ist.' },
    { kind: 'vorabend', icon: 'nights_stay', titel: 'Am Vorabend', text: 'Um 18 Uhr alles, was morgen gebraucht wird, in einer Nachricht.' },
  ],
  teacher: [
    { kind: 'messages', icon: 'menu_book', titel: 'Mitteilungsheft', text: 'Sofort, wenn Eltern Ihnen schreiben oder antworten.' },
    { kind: 'briefing', icon: 'wb_sunny', titel: 'Morgen-Briefing', text: 'Um 7:15 an Schultagen: Abmeldungen, offene Meldungen, Ihre Aufsichten, Schularbeiten. Nur wenn etwas ansteht.' },
  ],
}

/** Push-Benachrichtigungen fürs Gerät ein-/ausschalten. Fragt die
 *  Browser-Erlaubnis erst auf Knopfdruck, nie beim Laden der Seite. */
export default function PushSettingsCard({ rolle }: { rolle: 'parent' | 'teacher' }) {
  const arten = ARTEN[rolle]
  const [status, setStatus] = useState<Status>('loading')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [prefs, setPrefs] = useState<Partial<Record<PushKind, boolean>>>({})

  useEffect(() => {
    (async () => {
      const s = await deviceStatus()
      setStatus(s)
      if (s !== 'on') return
      setPrefs(await loadNotificationPrefs().catch(() => ({})))
    })()
  }, [])

  async function currentSubscription(): Promise<PushSubscriptionJSON | null> {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    return sub ? (sub.toJSON() as PushSubscriptionJSON) : null
  }

  async function enable() {
    setBusy(true); setMessage(null)
    try {
      const res = await enablePush()
      setStatus(res.status)
      if (res.error) setMessage(res.error)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Aktivieren fehlgeschlagen')
    } finally {
      setBusy(false)
    }
  }

  async function disable() {
    setBusy(true); setMessage(null)
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        await removePushSubscription(sub.endpoint)
        await sub.unsubscribe()
      }
      setStatus('off')
    } finally {
      setBusy(false)
    }
  }

  async function probe() {
    setBusy(true); setMessage(null)
    try {
      const sub = await currentSubscription()
      if (!sub) { setMessage('Auf diesem Gerät nicht aktiviert.'); return }
      const res = await sendTestPush(sub)
      setMessage(res.error ?? 'Probe verschickt. Sie sollte gleich erscheinen.')
    } finally {
      setBusy(false)
    }
  }

  async function umschalten(kind: PushKind) {
    const next = !(prefs[kind] ?? true)
    setPrefs(p => ({ ...p, [kind]: next }))
    const res = await setNotificationPref(kind, next)
    if (res.error) { setPrefs(p => ({ ...p, [kind]: !next })); setMessage(res.error) }
  }

  return (
    <div className="kh-card p-6 max-w-md">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-11 h-11 rounded-[13px] bg-kh-amber-light text-kh-amber flex items-center justify-center flex-shrink-0">
          <span className="msym text-[22px]" style={{ fontVariationSettings: "'FILL' 1" }}>notifications</span>
        </div>
        <div className="min-w-0">
          <h2 className="font-extrabold text-[16px] text-kh-dark">Benachrichtigungen</h2>
          <p className="text-[12.5px] text-kh-muted font-medium">Für dieses Gerät</p>
        </div>
      </div>

      {status === 'loading' && <p className="text-sm text-kh-muted">Wird geprüft …</p>}

      {status === 'ios-install' && (
        <p className="text-sm text-kh-dark leading-relaxed">
          Auf dem iPhone kommen Benachrichtigungen nur in der installierten App an: in Safari auf
          <span className="msym text-[17px] align-[-3px] mx-1">ios_share</span>
          tippen, dann „Zum Home-Bildschirm“. Danach ClassHaven von dort öffnen und hier aktivieren.
        </p>
      )}

      {status === 'unsupported' && (
        <p className="text-sm text-kh-muted">Dieser Browser unterstützt keine Benachrichtigungen.</p>
      )}

      {status === 'denied' && (
        <p className="text-sm text-kh-dark leading-relaxed">
          Benachrichtigungen sind für ClassHaven blockiert. Sie lassen sich in den Einstellungen des
          Browsers bzw. des Geräts wieder erlauben.
        </p>
      )}

      {status === 'off' && (
        <>
          <p className="text-sm text-kh-dark leading-relaxed mb-4">
            ClassHaven meldet sich, auch wenn die App geschlossen ist. Welche Hinweise Sie bekommen,
            stellen Sie danach hier einzeln ein. Nachrichtentexte erscheinen nie auf dem Sperrbildschirm.
          </p>
          <button onClick={enable} disabled={busy} className="w-full py-3 rounded-full gradient-teal text-white text-sm font-bold hover:brightness-105 transition-[filter,opacity] duration-150 tap disabled:opacity-40">
            {busy ? 'Wird aktiviert …' : 'Aktivieren'}
          </button>
        </>
      )}

      {status === 'on' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            {arten.map(a => {
              const an = prefs[a.kind] ?? true
              return (
                <button
                  key={a.kind}
                  type="button"
                  role="switch"
                  aria-checked={an}
                  onClick={() => umschalten(a.kind)}
                  className="flex items-start gap-3 rounded-xl px-3 py-2.5 bg-white/55 hover:bg-white/75 text-left transition-colors tap"
                >
                  <span className={`msym text-[19px] mt-0.5 flex-shrink-0 ${an ? 'text-kh-teal' : 'text-kh-muted/60'}`} style={{ fontVariationSettings: "'FILL' 1" }}>{a.icon}</span>
                  <span className="flex-1 min-w-0">
                    <span className={`block text-sm font-bold ${an ? 'text-kh-dark' : 'text-kh-muted'}`}>{a.titel}</span>
                    <span className="block text-[12px] text-kh-muted font-medium leading-snug mt-0.5">{a.text}</span>
                  </span>
                  <span className={`relative w-10 h-6 rounded-full flex-shrink-0 mt-0.5 transition-colors ${an ? 'bg-kh-teal' : 'bg-kh-border'}`}>
                    <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-[left] ${an ? 'left-[18px]' : 'left-0.5'}`} />
                  </span>
                </button>
              )
            })}
          </div>
          <p className="flex items-center gap-1.5 text-[12px] text-kh-muted font-medium px-1">
            <span className="msym text-[15px]">nights_stay</span>
            Zwischen 20 und 7 Uhr kommen nur Mitteilungsheft-Nachrichten, alles andere wartet bis zum Morgen.
          </p>
          <div className="flex gap-2 pt-1">
            <button onClick={probe} disabled={busy} className="flex-1 border border-kh-border rounded-xl px-3 py-2.5 text-sm font-bold text-kh-dark disabled:opacity-60">
              Probe senden
            </button>
            <button onClick={disable} disabled={busy} className="flex-1 border border-kh-border rounded-xl px-3 py-2.5 text-sm font-bold text-kh-muted disabled:opacity-60">
              Ausschalten
            </button>
          </div>
        </div>
      )}

      {message && <p className="text-[12.5px] font-medium text-kh-muted mt-3">{message}</p>}
    </div>
  )
}
