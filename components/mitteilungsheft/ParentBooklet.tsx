'use client'

import { melde } from '@/components/ui/Meldungen'
import FadingScroll from './FadingScroll'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useAutoGrow } from './useAutoGrow'
import MessageThread, { type SenderAvatar } from './MessageThread'
import type { Message } from '@/lib/types'
import type { AddressableTeacher } from '@/lib/messages'

function firstName(full: string) { return full.split(' ')[0] }

interface Props {
  messages: Message[]
  /** Name der Klasse, zu der dieses Heft gehört. */
  className?: string | null
  /** Nur gesetzt, wenn es Geschwister gibt — sonst wäre der Name redundant. */
  childName?: string | null
  /** Ungelesenes in den Heften der Geschwister. Leer, wenn es nur ein Kind gibt. */
  andereHefte?: { childId: string; childName: string; count: number }[]
  userId: string
  classId: string
  senderNames?: Record<string, string>
  senderAvatars?: Record<string, SenderAvatar>
  /** Lehrpersonen der Klasse, die gezielt angeschrieben werden können. */
  teachers?: AddressableTeacher[]
  /** Rollenvorschau: nur ansehen. Gelesen und bestätigt darf nur die Familie. */
  isPreview?: boolean
  /** Nachricht, zu der gesprungen wird (Link ?nachricht=…). */
  zielNachricht?: string | null
}

export default function ParentBooklet({ messages, userId, classId, senderNames, senderAvatars, andereHefte = [], className = null, childName = null, teachers = [], isPreview = false, zielNachricht = null }: Props) {
  const router = useRouter()
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  // Leer = an alle Lehrpersonen (Standard, wie bisher).
  const [addressee, setAddressee] = useState('')
  const markedRef = useRef(false)
  // `nr` zählt hoch, damit derselbe Hinweis zweimal hintereinander springt.
  const [ziel, setZiel] = useState(zielNachricht ? { id: zielNachricht, nr: 0 } : null)
  // Älteste zuerst: so arbeitet man sich mit jedem Tippen nach vorn.
  const offen = messages.filter(m => m.requires_ack && !m.acknowledged_at && !m.deleted_at)
  const textareaRef = useAutoGrow(body)

  // Lehrer-Nachrichten beim Öffnen als gesehen markieren (beidseitig).
  useEffect(() => {
    // In der Vorschau ist eine Lehrperson angemeldet: ohne diese Sperre stünde
    // im Heft „gelesen“, obwohl die Familie nie hineingeschaut hat.
    if (isPreview || markedRef.current) return
    const unseen = messages.filter(m => m.sender_id !== userId && !m.seen_at).map(m => m.id)
    if (unseen.length === 0) return
    markedRef.current = true
    const supabase = createClient()
    supabase.from('messages').update({ seen_at: new Date().toISOString() }).in('id', unseen)
      .then(() => router.refresh())
  }, [messages, userId, router, isPreview])

  async function send() {
    const text = body.trim()
    if (!text || sending || isPreview) return
    setSending(true)
    const supabase = createClient()
    // Die Spalte nur mitschicken, wenn jemand gewählt ist: so läuft das
    // allgemeine Heft auch, solange die Migration noch nicht eingespielt ist.
    const { error } = await supabase.from('messages').insert({
      class_id: classId,
      parent_id: userId,
      sender_id: userId,
      body: text,
      ...(addressee ? { addressed_teacher_id: addressee } : {}),
    })
    // Bei einem Fehler bleibt der Text stehen: lieber nochmal tippen lassen,
    // als eine Nachricht still zu verlieren.
    if (error) {
      setSending(false)
      melde('Die Nachricht konnte nicht gesendet werden. Bitte später nochmal versuchen.')
      return
    }
    setBody('')
    // Zurück auf „alle“: die nächste Nachricht soll nicht unbemerkt an
    // dieselbe Person gehen, nur weil die Auswahl noch stand.
    setAddressee('')
    setSending(false)
    router.refresh()
  }

  const [wechselt, setWechselt] = useState<string | null>(null)

  // Umschalten wie im ChildSwitcher: Cookie serverseitig setzen, dann neu
  // laden. Die aktive Klasse und damit das gezeigte Heft hängen daran.
  async function zumHeft(childId: string) {
    if (wechselt) return
    setWechselt(childId)
    const r = await fetch('/api/active-child', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ childId }),
    }).catch(() => null)
    if (!r?.ok) { setWechselt(null); melde('Das Heft konnte nicht geöffnet werden. Bitte noch einmal versuchen.'); return }
    router.refresh()
  }

  // Liefert, ob die Bestätigung wirklich gespeichert ist. Die Rückgabezeile
  // gehört dazu: ein von der RLS abgewiesenes Update meldet keinen Fehler.
  async function acknowledge(id: string): Promise<boolean> {
    if (isPreview) return false
    const supabase = createClient()
    const { data, error } = await supabase
      .from('messages').update({ acknowledged_at: new Date().toISOString() }).eq('id', id).select('id')
    if (error || !data?.length) return false
    router.refresh()
    return true
  }

  return (
    <div className="flex flex-col h-[calc(100dvh-70px)] -mb-20 max-md:h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-20px-var(--leiste,0px))] max-md:-mb-6">
      <div className="flex items-center gap-3 mb-4 max-md:pr-14">
        <div className="w-11 h-11 rounded-[14px] gradient-teal flex items-center justify-center text-white flex-shrink-0">
          <span className="msym text-[22px]" style={{ fontVariationSettings: "'FILL' 1" }}>menu_book</span>
        </div>
        <div>
          <h1 className="text-[22px] font-extrabold text-kh-dark tracking-tight leading-tight">
            {childName ? `Mitteilungsheft von ${firstName(childName)}` : 'Mitteilungsheft'}
          </h1>
          <p className="text-[13px] text-kh-muted font-medium">
            {className
              ? `Direkter Draht zu den Lehrpersonen der ${className}`
              : 'Direkter Draht zu den Lehrpersonen'}
          </p>
        </div>
      </div>

      {andereHefte.map(h => (
        <button
          key={h.childId}
          onClick={() => zumHeft(h.childId)}
          disabled={!!wechselt}
          className="w-full flex items-center gap-3 mb-3 px-4 py-3 rounded-2xl text-left border border-kh-teal/30 bg-kh-teal-light/60 hover:border-kh-teal transition-colors disabled:opacity-60"
        >
          <span className="msym text-[22px] text-kh-teal flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>
            mark_email_unread
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[13.5px] font-bold text-kh-dark">
              {h.count === 1
                ? `Im Heft von ${firstName(h.childName)} liegt eine ungelesene Nachricht`
                : `Im Heft von ${firstName(h.childName)} liegen ${h.count} ungelesene Nachrichten`}
            </span>
            <span className="block text-[11.5px] text-kh-muted leading-snug">
              {wechselt === h.childId ? 'Wird geöffnet…' : `Tippen, um zum Heft von ${firstName(h.childName)} zu wechseln`}
            </span>
          </span>
          <span className="msym text-[20px] text-kh-teal flex-shrink-0">chevron_right</span>
        </button>
      ))}

      {offen.length > 0 && (
        <button
          onClick={() => setZiel(z => ({ id: offen[0].id, nr: (z?.nr ?? 0) + 1 }))}
          className="w-full flex items-center gap-2.5 mb-3 px-4 py-2.5 rounded-2xl text-left border border-kh-teal/30 bg-kh-teal-light/60 hover:border-kh-teal transition-colors"
        >
          <span className="msym text-[20px] text-kh-teal flex-shrink-0">task_alt</span>
          <span className="flex-1 min-w-0 text-[13.5px] font-bold text-kh-dark">
            {offen.length === 1 ? '1 Bestätigung offen' : `${offen.length} Bestätigungen offen`}
          </span>
          <span className="text-[12.5px] font-bold text-kh-teal flex-shrink-0">Anzeigen</span>
        </button>
      )}

      <FadingScroll>
        <MessageThread ziel={ziel} messages={messages} side="parent" currentUserId={userId} senderNames={senderNames} senderAvatars={senderAvatars} onAcknowledge={isPreview ? undefined : acknowledge} />
      </FadingScroll>

      {teachers.length > 0 && !isPreview && (
        <div className="pt-3 border-t border-kh-border/50">
          <label className="flex items-center gap-2 text-[12.5px] font-semibold text-kh-muted">
            <span className="flex-shrink-0">An:</span>
            <span className="relative min-w-0">
              <select
                value={addressee}
                onChange={e => setAddressee(e.target.value)}
                className={`appearance-none max-w-full truncate pl-3 pr-8 py-1.5 rounded-full border text-[16px] md:text-[13px] font-bold focus:outline-none focus:border-kh-teal transition-colors ${
                  addressee ? 'border-kh-teal text-kh-teal bg-kh-teal-light/60' : 'border-kh-border/70 text-kh-dark bg-white'
                }`}
              >
                <option value="">Alle Lehrpersonen der Klasse</option>
                {teachers.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.primary ? ' · Klassenvorstand' : t.subjects.length > 0 ? ` · ${t.subjects.join(', ')}` : ''}
                  </option>
                ))}
              </select>
              <span className="msym text-[18px] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-kh-muted">expand_more</span>
            </span>
          </label>
          {addressee && (
            <p className="mt-1.5 text-[11.5px] text-kh-muted leading-snug">
              Diese Lehrperson wird benachrichtigt. Lesen können das Heft weiterhin alle Lehrpersonen der Klasse.
            </p>
          )}
        </div>
      )}

      <div className={`flex items-end gap-2 ${teachers.length > 0 && !isPreview ? 'pt-2' : 'pt-3 border-t border-kh-border/50'}`}>
        <textarea
          ref={textareaRef}
          value={body}
          onChange={e => setBody(e.target.value)}
          // Enter = neue Zeile (wie in einem Brief). Senden über den Knopf,
          // am Rechner zusätzlich mit Strg/Cmd + Enter.
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send() } }}
          rows={1}
          disabled={isPreview}
          placeholder={isPreview ? 'Vorschau: nur ansehen' : 'Antwort schreiben…'}
          className="flex-1 resize-none rounded-[18px] border border-kh-border/70 px-4 py-2.5 text-[16px] md:text-[14px] focus:outline-none focus:border-kh-teal max-h-32"
        />
        <button
          onClick={send}
          disabled={!body.trim() || sending || isPreview}
          aria-label="Senden"
          className="w-11 h-11 rounded-full gradient-teal text-white flex items-center justify-center flex-shrink-0 disabled:opacity-40 hover:brightness-105 transition-[filter,opacity] duration-150 tap"
        >
          <span className="msym text-[20px]">send</span>
        </button>
      </div>
    </div>
  )
}
