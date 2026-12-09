'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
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
const ARTEN: Record<'parent' | 'teacher' | 'student', Art[]> = {
  student: [
    { kind: 'homework', icon: 'menu_book', titel: 'Morgen fällig', text: 'Um 17 Uhr, wenn für morgen noch eine Hausübung offen ist.' },
    { kind: 'flamme', icon: 'local_fire_department', titel: 'Deine Flamme', text: 'Am Donnerstag, wenn du deine Wochenflamme mit ein paar Hausübungen noch wachsen lassen kannst.' },
  ],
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
export default function PushSettingsCard({ rolle, mitFlamme = true }: { rolle: 'parent' | 'teacher' | 'student'; mitFlamme?: boolean }) {
  const arten = ARTEN[rolle].filter(a => a.kind !== 'flamme' || mitFlamme)
  const du = rolle === 'student'
  const [status, setStatus] = useState<Status>('loading')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [info, setInfo] = useState(false)
  const [prefs, setPrefs] = useState<Partial<Record<PushKind, boolean>>>({})

  useEffect(() => {
    (async () => {
      const s = await deviceStatus()
      setStatus(s)
      // Einstellungen gehören zum Konto, nicht zum Gerät: schon vor dem
      // Aktivieren sichtbar und änderbar, damit man weiß, worauf man sich einlässt.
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

  const liste = (
    <>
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
      {du ? 'Zwischen 20 und 7 Uhr kommt nichts.' : 'Zwischen 20 und 7 Uhr kommen nur Mitteilungsheft-Nachrichten, alles andere wartet bis zum Morgen.'}
    </p>
    </>
  )

  return (
    <div className="kh-card p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-11 h-11 rounded-[13px] bg-kh-amber-light text-kh-amber flex items-center justify-center flex-shrink-0">
          <span className="msym text-[22px]" style={{ fontVariationSettings: "'FILL' 1" }}>notifications</span>
        </div>
        <div className="min-w-0">
          <h2 className="font-extrabold text-[16px] text-kh-dark">Benachrichtigungen</h2>
          <p className="text-[12.5px] text-kh-muted font-medium flex items-center gap-1.5 flex-wrap">
            Für dieses Gerät
            {status !== 'loading' && (
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold ${status === 'on' ? 'bg-kh-teal/12 text-kh-teal' : 'bg-kh-amber-light text-kh-amber'}`}>
                <span className="msym text-[13px]" style={{ fontVariationSettings: "'FILL' 1" }}>{status === 'on' ? 'notifications_active' : 'notifications_off'}</span>
                {status === 'on' ? 'Aktiv' : 'Ausgeschaltet'}
              </span>
            )}
          </p>
        </div>
        <button type="button" onClick={() => setInfo(true)} aria-label="So funktionieren Benachrichtigungen"
          className="ml-auto w-8 h-8 rounded-full flex items-center justify-center text-kh-muted hover:text-kh-teal bg-white/60 tap-sm flex-shrink-0">
          <span className="msym text-[19px]">info</span>
        </button>
      </div>
      {/* Portal: die Glaskarte (backdrop-filter) fängt sonst position:fixed ein */}
      {info && createPortal(<PushInfo du={du} onClose={() => setInfo(false)} />, document.body)}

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
      {(status === 'ios-install' || status === 'denied') && (
        <div className="flex flex-col gap-3 mt-4">
          <p className="text-[12.5px] font-semibold text-kh-muted px-1">Das würde{du ? 'st du' : 'n Sie'} bekommen:</p>
          {liste}
        </div>
      )}

      {status === 'off' && (
        <>
          <p className="text-sm text-kh-dark leading-relaxed mb-3">
            ClassHaven kann sich melden, auch wenn die App geschlossen ist. Das würde{du ? 'st du' : 'n Sie'} bekommen,
            jede Art lässt sich schon jetzt einzeln abwählen:
          </p>
          <div className="flex flex-col gap-3 mb-4">{liste}</div>
          <button onClick={enable} disabled={busy} className="w-full py-3 rounded-full gradient-teal text-white text-sm font-bold hover:brightness-105 transition-[filter,opacity] duration-150 tap disabled:opacity-40">
            {busy ? 'Wird aktiviert …' : 'Aktivieren'}
          </button>
        </>
      )}

      {status === 'on' && (
        <div className="flex flex-col gap-3">
          {liste}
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

/** Kleines Erklär-Popup: was kommt, wann, was auf dem Sperrbildschirm steht. */
function PushInfo({ onClose, du }: { onClose: () => void; du: boolean }) {
  const punkte: [string, string, string][] = du ? [
    ['tune', 'Du wählst aus', 'Jede Art hat einen eigenen Schalter. Was aus ist, kommt nicht.'],
    ['nights_stay', 'Ruhezeit', 'Zwischen 20 und 7 Uhr kommt nichts.'],
    ['smartphone', 'Pro Gerät', 'Aktivieren gilt nur für dieses Gerät.'],
    ['power_settings_new', 'Jederzeit aus', 'Mit „Ausschalten“ ist sofort Ruhe.'],
  ] : [
    ['tune', 'Sie wählen aus', 'Jede Art hat einen eigenen Schalter. Was aus ist, kommt nicht.'],
    ['lock', 'Diskret', 'Auf dem Sperrbildschirm stehen nie Nachrichtentexte, Krankheitsgründe oder Namen anderer Kinder.'],
    ['nights_stay', 'Ruhezeit', 'Zwischen 20 und 7 Uhr kommt nur das Mitteilungsheft, alles andere wartet bis zum Morgen.'],
    ['smartphone', 'Pro Gerät', 'Aktivieren gilt für dieses Gerät. Auf einem zweiten Gerät einfach dort noch einmal aktivieren.'],
    ['power_settings_new', 'Jederzeit aus', 'Mit „Ausschalten“ ist sofort Ruhe. Die Auswahl bleibt für später gespeichert.'],
  ]
  return (
    <div className="modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 bg-kh-dark/40 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="push-info-titel" onClick={onClose}>
      <div className="modal-panel w-full max-w-[380px] max-h-[90vh] overflow-y-auto ohne-scrollbalken rounded-3xl p-5 bg-white/90 backdrop-blur-xl ring-1 ring-white/70 shadow-[0_20px_50px_rgba(20,40,45,.35)]" onClick={e => e.stopPropagation()}>
        <h2 id="push-info-titel" className="font-extrabold text-[18px] text-kh-dark text-center">So funktionieren Benachrichtigungen</h2>
        <div className="flex flex-col gap-2 mt-4">
          {punkte.map(([icon, titel, text]) => (
            <div key={titel} className="flex gap-3 items-start rounded-2xl px-3 py-2.5 bg-white/70 ring-1 ring-kh-border/40">
              <span className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 bg-kh-teal/10 text-kh-teal">
                <span className="msym text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>{icon}</span>
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-extrabold text-kh-dark">{titel}</div>
                <div className="text-[12.5px] text-kh-muted font-medium leading-relaxed mt-0.5">{text}</div>
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={onClose} className="mt-4 w-full px-4 py-2.5 rounded-full gradient-teal text-white text-[13.5px] font-extrabold tap">Verstanden</button>
      </div>
    </div>
  )
}
