'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { willkommenAbschliessen } from '@/app/actions/onboarding'
import type { Role } from '@/lib/types'
import Wordmark from '@/components/ui/Wordmark'

/**
 * Zwei Schritte: begrüßen, dann Passwort anbieten.
 *
 * Für Kinder ist der Passwortwechsel eine Empfehlung, keine Pflicht. Ein
 * erzwungener Wechsel würde bei Zehnjährigen verlässlich dazu führen, dass
 * ein Teil der Klasse am nächsten Morgen nicht mehr hineinkommt. Eltern
 * vergeben immer ein eigenes, die ersten Startpasswörter ließen sich aus dem
 * Namen erraten. Lehrpersonen bekommen eine Anleitung und dürfen ihr Passwort
 * trotzdem behalten (Manuels Entscheidung vom 25.12.2026).
 *
 * `bekannt`: Lehrperson, die ClassHaven schon nutzt und nur wegen des
 * Startpassworts noch einmal hier landet. Sie wird nicht neu begrüßt.
 */
export default function WillkommenForm({
  vorname, nachname, role, bekannt = false,
}: { vorname: string; nachname: string; role: Role; bekannt?: boolean }) {
  const [schritt, setSchritt] = useState<'hallo' | 'passwort'>(bekannt ? 'passwort' : 'hallo')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Schon gespeichert, nur der Abschluss schlug fehl: beim zweiten Versuch
  // nicht erneut ändern, Supabase lehnt dasselbe Passwort sonst ab.
  const [gespeichert, setGespeichert] = useState<string | null>(null)

  // Drei Rollen, nicht zwei. Eine bloße Kind-oder-nicht-Prüfung begrüßte
  // Lehrkräfte als "Familie" und erklärte ihnen Nachrichten "zwischen Ihnen
  // und mir", obwohl sie die Absenderin dieser Nachrichten sind.
  const kind = role === 'student'
  const lehrkraft = role === 'teacher'
  const tooShort = password.length > 0 && password.length < 6
  const mismatch = confirm.length > 0 && confirm !== password
  const canSubmit = password.length >= 6 && password === confirm && !saving

  /**
   * Erst merken, dann weiterleiten. Schlägt das Merken fehl, DARF nicht
   * navigiert werden: das App-Layout schickte sofort wieder hierher zurück,
   * und zwar endlos und ohne Erklärung. Stattdessen bleibt der Screen stehen
   * und sagt, was los ist.
   */
  async function fertig(passwortGeaendert = false) {
    const r = await willkommenAbschliessen()
    if (!r.ok) {
      setSaving(false)
      setError(
        passwortGeaendert
          ? 'Das neue Passwort ist gespeichert, aber diese Seite konnte nicht abgeschlossen werden. Bitte noch einmal versuchen.'
          : 'Das hat gerade nicht geklappt. Bitte noch einmal versuchen.',
      )
      return
    }
    window.location.href = '/'
  }

  async function speichern(e: React.FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError(null)

    if (gespeichert !== password) {
      const supabase = createClient()
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        setSaving(false)
        setError(
          error.code === 'same_password' ? 'Das ist das bisherige Passwort. Bitte ein anderes wählen.'
          : error.code === 'weak_password' ? 'Dieses Passwort ist zu einfach. Bitte ein anderes wählen.'
          : 'Das hat gerade nicht geklappt. Bitte noch einmal versuchen.',
        )
        return
      }
      setGespeichert(password)
    }
    await fertig(true)
  }

  async function spaeter() {
    setSaving(true)
    await fertig()
  }

  return (
    <div className="min-h-screen bg-kh-page flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex items-center gap-3 mb-8 justify-center">
          <div className="w-12 h-12 rounded-2xl bg-kh-dark flex items-center justify-center">
            <span className="msym text-kh-teal text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>
              school
            </span>
          </div>
          <div>
            <Wordmark className="text-xl block" />
            <div className="text-xs text-kh-muted font-medium">MS Hirtenberg</div>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-8 shadow-sm border border-kh-border">
          {schritt === 'hallo' ? (
            <>
              <div className="w-14 h-14 rounded-2xl bg-kh-teal-light text-kh-teal flex items-center justify-center mb-5">
                <span className="msym text-[30px]" style={{ fontVariationSettings: "'FILL' 1" }}>waving_hand</span>
              </div>

              <h1 className="text-2xl font-extrabold text-kh-dark mb-2 leading-tight">
                {kind ? `Hallo ${vorname}!`
                  : lehrkraft ? `Willkommen, ${vorname}!`
                  : `Willkommen, Familie ${nachname || vorname}!`}
              </h1>

              {kind ? (
                <div className="text-[15px] text-kh-muted font-medium leading-relaxed flex flex-col gap-3">
                  <p>
                    Schön, dass du da bist. Das hier ist <strong className="text-kh-dark">ClassHaven</strong>,
                    unsere Klasse im Netz.
                  </p>
                  <p>
                    Hier stehen deine Hausübungen, dein Stundenplan und was in der Klasse ansteht.
                  </p>
                </div>
              ) : lehrkraft ? (
                <div className="text-[15px] text-kh-muted font-medium leading-relaxed flex flex-col gap-3">
                  <p>
                    Schön, dass Sie da sind. <strong className="text-kh-dark">ClassHaven</strong> ist die
                    Klassen-App: Hier läuft zusammen, was Schule und Zuhause voneinander wissen müssen.
                  </p>
                  <p>
                    Hausübungen, Termine, Stundenplan, Dienste, Anwesenheit und die Nachrichten mit
                    den Familien Ihrer Klasse.
                  </p>
                </div>
              ) : (
                <div className="text-[15px] text-kh-muted font-medium leading-relaxed flex flex-col gap-3">
                  <p>
                    Schön, dass Sie da sind. <strong className="text-kh-dark">ClassHaven</strong> ist unsere
                    Klassen-App: Hier läuft zusammen, was Schule und Zuhause voneinander wissen müssen.
                  </p>
                  <p>
                    Hausübungen, Termine, Stundenplan, Erinnerungen und Nachrichten zwischen Ihnen
                    und mir. Ein kurzer Blick pro Tag genügt.
                  </p>
                </div>
              )}

              <button
                onClick={() => setSchritt('passwort')}
                className="w-full mt-7 py-3.5 rounded-full gradient-teal text-white text-sm font-bold hover:brightness-105 transition tap flex items-center justify-center gap-2"
              >
                Los geht&apos;s
                <span className="msym text-lg">arrow_forward</span>
              </button>
            </>
          ) : (
            <>
              <div className="w-14 h-14 rounded-2xl bg-kh-teal-light text-kh-teal flex items-center justify-center mb-5">
                <span className="msym text-[30px]" style={{ fontVariationSettings: "'FILL' 1" }}>lock</span>
              </div>

              <h1 className="text-2xl font-extrabold text-kh-dark mb-2 leading-tight">
                {kind ? 'Willst du dein eigenes Passwort?'
                  : lehrkraft ? 'Zeit für ein eigenes Passwort'
                  : 'Bitte vergeben Sie ein eigenes Passwort'}
              </h1>

              <p className="text-[15px] text-kh-muted font-medium leading-relaxed mb-6">
                {kind ? (
                  <>
                    Dein Passwort steht auf dem Zettel, den deine Eltern bekommen haben. Du kannst dir
                    hier ein eigenes ausdenken, das nur du kennst. Merk es dir gut!
                  </>
                ) : lehrkraft ? (
                  <>
                    {bekannt
                      ? `Hallo ${vorname}! Sie verwenden noch das Startpasswort, und das lässt sich leicht erraten.`
                      : 'Sie verwenden gerade das Startpasswort.'}{' '}
                    Weil Sie in ClassHaven die Daten ganzer Klassen sehen, empfehlen wir ein eigenes.
                    Das dauert nur eine Minute.
                  </>
                ) : (
                  <>
                    Ihr Startpasswort war nur für den Einstieg gedacht. Damit die Daten Ihres Kindes gut
                    geschützt sind, vergeben Sie bitte jetzt ein eigenes, das nur Sie kennen.
                  </>
                )}
              </p>

              {lehrkraft && (
                <ol className="mb-6 flex flex-col gap-3 text-[15px] text-kh-dark font-medium leading-snug">
                  {[
                    'Passwort ausdenken: mindestens 6 Zeichen, am besten zwei Wörter und eine Zahl. Nicht den eigenen Namen verwenden.',
                    'Unten zweimal gleich eintippen und auf „Passwort speichern und starten“ tippen.',
                    'Ab dann melden Sie sich mit dem neuen Passwort an. Ihr Benutzername bleibt gleich.',
                  ].map((text, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="w-6 h-6 rounded-full bg-kh-teal-light text-kh-teal text-[13px] font-extrabold flex items-center justify-center flex-shrink-0">{i + 1}</span>
                      <span className="min-w-0">{text}</span>
                    </li>
                  ))}
                </ol>
              )}

              <form onSubmit={speichern} className="flex flex-col gap-3">
                <div>
                  <label className="text-xs font-bold text-kh-muted uppercase tracking-wider block mb-1.5">
                    {kind ? 'Dein neues Passwort' : 'Neues Passwort'}
                  </label>
                  <input
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    className="w-full border border-kh-border rounded-xl px-4 py-3 text-[16px] md:text-sm font-medium text-kh-dark outline-none focus:border-kh-teal transition-colors"
                  />
                  {tooShort && <p className="text-[12px] font-semibold text-kh-red mt-1.5">Mindestens 6 Zeichen.</p>}
                </div>

                <div>
                  <label className="text-xs font-bold text-kh-muted uppercase tracking-wider block mb-1.5">
                    Noch einmal eingeben
                  </label>
                  <input
                    type={show ? 'text' : 'password'}
                    value={confirm}
                    onChange={e => setConfirm(e.target.value)}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    className="w-full border border-kh-border rounded-xl px-4 py-3 text-[16px] md:text-sm font-medium text-kh-dark outline-none focus:border-kh-teal transition-colors"
                  />
                  {mismatch && (
                    <p className="text-[12px] font-semibold text-kh-red mt-1.5">
                      Die beiden Passwörter sind nicht gleich.
                    </p>
                  )}
                </div>

                <label className="flex items-center gap-2 text-[13px] font-semibold text-kh-muted cursor-pointer select-none">
                  <input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} className="accent-kh-teal w-4 h-4" />
                  Passwort anzeigen
                </label>

                {error && (
                  <div className="text-sm font-semibold text-kh-red bg-kh-red-light px-3.5 py-2.5 rounded-xl">{error}</div>
                )}

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="w-full mt-2 py-3.5 rounded-full gradient-teal text-white text-sm font-bold hover:brightness-105 transition tap disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {saving ? 'Speichern…' : 'Passwort speichern und starten'}
                </button>

                {(kind || lehrkraft) && (
                  <button
                    type="button"
                    onClick={spaeter}
                    disabled={saving}
                    className="w-full py-2.5 text-[13px] font-bold text-kh-muted hover:text-kh-dark transition disabled:opacity-40"
                  >
                    {lehrkraft ? 'Bisheriges Passwort behalten' : 'Passwort behalten und loslegen'}
                  </button>
                )}
                {lehrkraft && (
                  <p className="text-[13px] text-kh-muted font-medium text-center leading-snug">
                    Ändern geht später jederzeit unter Einstellungen.
                  </p>
                )}
              </form>
            </>
          )}
        </div>

        <p className="text-center text-xs text-kh-muted mt-6 font-medium">
          {kind
            ? 'Wenn du dein Passwort vergisst, sag es einfach Herrn Kainberger.'
            : lehrkraft
              ? 'Vergessen? Die Administration kann das Passwort zurücksetzen.'
              : 'Das Passwort lässt sich jederzeit unter Einstellungen ändern.'}
        </p>
      </div>
    </div>
  )
}
