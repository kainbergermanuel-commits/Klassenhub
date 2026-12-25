'use client'

import { melde } from '@/components/ui/Meldungen'
import Fenster from '@/components/ui/Fenster'
import FadingScroll from './FadingScroll'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { alleZeilen } from '@/lib/alleZeilen'
import { useEntwurf } from '@/lib/entwurf'
import { neuesMenue } from '@/lib/vorschau'
import Avatar from '@/components/ui/Avatar'
import IconButton from '@/components/ui/IconButton'
import { useAutoGrow } from './useAutoGrow'
import MessageThread, { type SenderAvatar } from './MessageThread'
import PageHeader from '@/components/layout/PageHeader'
import type { Message } from '@/lib/types'
import { isUnreadForTeacher } from '@/lib/messages'
import type { Angabe } from '@/lib/gutZuWissen'
import HeftAngaben from '@/components/gutzuwissen/HeftAngaben'
import AngabeDialog from '@/components/gutzuwissen/AngabeDialog'

type GutZuWissen = { angaben: Angabe[]; heute: string } | null

type ParentLite = {
  id: string
  full_name: string
  // Kein child_id: Hauptkind und Klasse des Elternprofils reichen bei
  // Geschwistern nicht — die Zuordnung kommt aus childrenByParent.
  class_id?: string | null
  avatar_color: string
  avatar_seed: string | null
  avatar_hair_color: string | null
  avatar_skin_color: string | null
}
type StudentLite = {
  id: string
  full_name: string
  class_id?: string | null
  avatar_color: string
  avatar_seed: string | null
  avatar_hair_color: string | null
  avatar_skin_color: string | null
}
type ClassLite = { id: string; name: string }

export type LetzteNachricht = { sender_id: string | null; sender_name: string | null; body: string; created_at: string; deleted_at: string | null }

interface Props {
  parents: ParentLite[]
  students: StudentLite[]
  allParents: ParentLite[]
  allStudents: StudentLite[]
  classes: ClassLite[]
  /** Letzte Nachricht je Elternteil, für die Liste. Der Verlauf lädt beim Öffnen. */
  letzte: Record<string, LetzteNachricht>
  /** Für mich ungelesene Nachrichten je Elternteil. */
  ungelesen: Record<string, number>
  hatSammelnachrichten: boolean
  /** Zeitpunkt des Ladens. Ändert sich mit jedem Neuladen der Seite, dann lädt
   *  auch ein offener Verlauf nach. */
  stand: number
  userId: string
  ownName: string
  classId: string
  // Führende Quelle für "welche Kinder": profiles.child_id kennt nur EIN
  // Hauptkind, und bei Geschwistern sitzt das oft in einer anderen Klasse.
  childrenByParent: Record<string, string[]>
  /** Ungelesene Nachrichten an mich in meinen anderen Klassen. */
  andereKlassen?: { classId: string; className: string; count: number }[]
  /** Angaben der Eltern. null = Klasse nicht freigegeben oder nicht geladen. */
  gutZuWissen?: GutZuWissen
  /** Heft, das gleich offen sein soll (Push-Link ?heft=…). */
  initialParentId?: string | null
}

function firstName(full: string) { return full.split(' ')[0] }
// Elternkonten heissen "Fam. Soundso" — der erste Buchstabe waere bei jeder
// Familie ein "F" und damit kein Unterscheidungsmerkmal.
function familyInitial(full: string) {
  return (full.replace(/^Fam\.\s*/i, '').trim()[0] ?? '?').toUpperCase()
}

export default function TeacherBooklets({ parents, students, allParents, allStudents, classes, letzte, ungelesen, hatSammelnachrichten, stand, userId, ownName, classId, childrenByParent, andereKlassen = [], gutZuWissen = null, initialParentId = null }: Props) {
  const router = useRouter()
  const [openParentId, setOpenParentId] = useState<string | null>(initialParentId)
  const [wechselt, setWechselt] = useState<string | null>(null)

  // Nach dem Wechsel ist die Seite eine andere Klasse: Sperre wieder lösen,
  // sonst blieben weitere Hinweise ausgegraut.
  useEffect(() => { setWechselt(null) }, [classId])

  // Wie der Klassen-Umschalter: Cookie setzen, dann neu laden.
  async function zurKlasse(id: string) {
    if (wechselt) return
    setWechselt(id)
    const r = await fetch('/api/active-class', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ classId: id }),
    }).catch(() => null)
    if (!r?.ok) { setWechselt(null); melde('Die Klasse konnte nicht gewechselt werden. Bitte noch einmal versuchen.'); return }
    router.refresh()
  }
  const [composing, setComposing] = useState(false)
  const [showBroadcasts, setShowBroadcasts] = useState(false)

  const studentById = useMemo(
    () => Object.fromEntries(allStudents.map(s => [s.id, s])),
    [allStudents],
  )

  // Das Kind, um das es in DIESER Klasse geht. Eine Familie kann mehrere
  // haben; angezeigt wird, wer hier sitzt, nicht das Hauptkind aus child_id.
  const childrenHere = useMemo(() => {
    const inClass = new Set(students.map(s => s.id))
    const map: Record<string, StudentLite[]> = {}
    for (const p of parents) {
      map[p.id] = (childrenByParent[p.id] ?? [])
        .filter(id => inClass.has(id))
        .map(id => studentById[id])
        .filter(Boolean)
    }
    return map
  }, [parents, students, childrenByParent, studentById])
  // Anzeigenamen je Absender: eigene Lehrkraft + alle Eltern.
  const senderNames = useMemo(
    () => ({
      [userId]: ownName,
      ...Object.fromEntries(parents.map(p => [p.id, p.full_name])),
    }),
    [userId, ownName, parents],
  )
  // Avatare eingehender Absender (Eltern) = Avatar des Elternteils selbst.
  const senderAvatars = useMemo(() => {
    const map: Record<string, SenderAvatar> = {}
    for (const p of parents) {
      map[p.id] = { name: p.full_name, color: p.avatar_color, seed: p.avatar_seed, hairColor: p.avatar_hair_color, skinColor: p.avatar_skin_color }
    }
    return map
  }, [parents])

  // Liste der Hefte, sortiert nach letztem Eintrag.
  const booklets = useMemo(() => {
    return parents
      .map(p => {
        return { parent: p, last: letzte[p.id] ?? null, unread: ungelesen[p.id] ?? 0 }
      })
      .sort((a, b) => {
        // Ungelesene immer oben, danach nach letztem Eintrag.
        if ((a.unread > 0) !== (b.unread > 0)) return a.unread > 0 ? -1 : 1
        const ta = a.last ? new Date(a.last.created_at).getTime() : 0
        const tb = b.last ? new Date(b.last.created_at).getTime() : 0
        return tb - ta
      })
  }, [parents, letzte, ungelesen])

  // Erst laden, wenn „Gesendet“ geöffnet wird: je Nachricht und Familie eine Zeile.
  const rund = useVerlauf(showBroadcasts ? 'rund' : null, stand, db => (von, bis) => db.from('messages').select('*')
    .in('class_id', classes.map(c => c.id)).not('broadcast_id', 'is', null)
    .order('created_at', { ascending: true }).order('id').range(von, bis))

  // Sammelnachrichten (Fan-out-Kopien je broadcast_id) mit aggregiertem Gesehen-Status.
  // Klassenübergreifend: Quelle sind alle eigenen Klassen.
  const broadcastNames = useMemo(
    () => Object.fromEntries(allParents.map(p => [p.id, p.full_name])),
    [allParents],
  )
  const classNameById = useMemo(
    () => Object.fromEntries(classes.map(c => [c.id, c.name])),
    [classes],
  )
  const broadcasts = useMemo(() => {
    const groups: Record<string, Message[]> = {}
    // Gelöschte Sammelnachrichten haben keinen Inhalt mehr — nicht in der Übersicht.
    for (const m of rund.messages ?? []) if (m.broadcast_id && !m.deleted_at) (groups[m.broadcast_id] ??= []).push(m)
    return Object.entries(groups)
      .map(([id, msgs]) => ({
        id,
        body: msgs[0].body,
        created_at: msgs[0].created_at,
        authorName: msgs[0].sender_id === userId ? null : (rund.absender[msgs[0].sender_id ?? '']?.name ?? 'Andere Lehrkraft'),
        classIds: [...new Set(msgs.map(m => m.class_id))],
        total: msgs.length,
        seen: msgs.filter(m => m.seen_at).length,
        requiresAck: !!msgs[0].requires_ack,
        acked: msgs.filter(m => m.acknowledged_at).length,
        classNames: [...new Set(msgs.map(m => classNameById[m.class_id]).filter(Boolean))].sort(),
        recipients: msgs
          .map(m => ({ name: broadcastNames[m.parent_id] ?? '?', seen: !!m.seen_at, acked: !!m.acknowledged_at }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  }, [rund.messages, rund.absender, broadcastNames, classNameById, userId])

  const openParent = openParentId ? parents.find(p => p.id === openParentId) ?? null : null

  if (showBroadcasts) {
    return (
      <BroadcastsView
        broadcasts={broadcasts}
        zustand={rund.messages ? 'da' : rund.fehler ? 'fehler' : 'laedt'}
        nochmal={rund.nochmal}
        classes={classes}
        activeClassId={classId}
        onBack={() => setShowBroadcasts(false)}
      />
    )
  }

  if (openParent) {
    return (
      <TeacherThread
        parent={openParent}
        kinder={childrenHere[openParent.id] ?? []}
        key={openParent.id}
        stand={stand}
        userId={userId}
        senderNames={senderNames}
        senderAvatars={senderAvatars}
        classId={classId}
        gutZuWissen={gutZuWissen}
        onBack={() => setOpenParentId(null)}
      />
    )
  }

  return (
    <>
      <div className="flex items-center justify-between mb-5 flex-wrap gap-2.5">
        <PageHeader icon="menu_book" title="Mitteilungshefte" subtitle={`${parents.length} Eltern`} gradient="from-kh-violet to-[#7C86D6]" className="" />
        <div className="flex items-center gap-2">
          {hatSammelnachrichten && (
            <button
              onClick={() => setShowBroadcasts(true)}
              // Helle, gefüllte Kapsel: der bloße Rand verschwand auf dem Hintergrundbild.
              className={neuesMenue(classId)
                ? 'flex items-center gap-1.5 bg-white/90 text-[#0B6E67] px-4 py-[11px] rounded-full font-bold text-sm shadow-[0_2px_10px_rgba(20,60,65,.14)] ring-1 ring-inset ring-kh-teal/20 hover:bg-white transition-colors tap'
                : 'flex items-center gap-1.5 border border-kh-border text-kh-muted px-3.5 py-[10px] rounded-full font-bold text-sm hover:border-kh-teal hover:text-kh-teal transition-colors'}
            >
              <span className="msym text-[18px]">outgoing_mail</span>
              Gesendet
            </button>
          )}
          <button
            onClick={() => setComposing(true)}
            className="flex items-center gap-2 gradient-teal text-white px-[17px] py-[11px] rounded-full font-bold text-sm hover:brightness-105 transition-[filter,opacity] duration-150 tap"
          >
            <span className="msym text-[19px]">campaign</span>
            Sammelnachricht
          </button>
        </div>
      </div>

      {andereKlassen.map(k => (
        <button
          key={k.classId}
          onClick={() => zurKlasse(k.classId)}
          disabled={!!wechselt}
          className="w-full flex items-center gap-3 mb-3 px-4 py-3 rounded-2xl text-left border border-kh-teal/30 bg-kh-teal-light/60 hover:border-kh-teal transition-colors disabled:opacity-60"
        >
          <span className="msym text-[22px] text-kh-teal flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>
            mark_email_unread
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[13.5px] font-bold text-kh-dark">
              {k.count === 1
                ? `In der ${k.className} liegt eine Nachricht an dich`
                : `In der ${k.className} liegen ${k.count} Nachrichten an dich`}
            </span>
            <span className="block text-[11.5px] text-kh-muted leading-snug">
              {wechselt === k.classId ? 'Wird geöffnet…' : `Tippen, um zur ${k.className} zu wechseln`}
            </span>
          </span>
          <span className="msym text-[20px] text-kh-teal flex-shrink-0">chevron_right</span>
        </button>
      ))}

      {parents.length === 0 ? (
        <div className="text-center py-16 text-kh-muted">
          <span className="msym text-5xl block mb-3 text-kh-teal-light">menu_book</span>
          <p className="font-medium">Noch keine Eltern in dieser Klasse.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-2">
          {booklets.map(({ parent, last, unread }) => (
            <button
              key={parent.id}
              onClick={() => setOpenParentId(parent.id)}
              className="flex items-center gap-3 p-3.5 rounded-2xl kh-card-flat booklet-glass hover:-translate-y-[2px] hover:shadow-md transition-all text-left min-w-0"
            >
              {(() => {
                const kinder = childrenHere[parent.id] ?? []
                return (
                  <div className="flex flex-col items-center gap-0.5 flex-shrink-0 w-[52px]">
                    {kinder.length > 0
                      ? (
                        <div className="flex items-center justify-center">
                          {kinder.slice(0, 2).map((child, i) => (
                            <div key={child.id} className={i > 0 ? '-ml-3' : ''}>
                              <Avatar name={child.full_name} color={child.avatar_color} seed={child.avatar_seed} hairColor={child.avatar_hair_color} skinColor={child.avatar_skin_color} size={38} />
                            </div>
                          ))}
                        </div>
                      )
                      : <div className="w-[38px] h-[38px] rounded-full bg-kh-teal-light text-kh-teal font-bold flex items-center justify-center">{familyInitial(parent.full_name)}</div>}
                    {kinder.length > 0 && (
                      <span className="text-[11px] font-semibold text-kh-muted truncate max-w-full">
                        {kinder.map(k => firstName(k.full_name)).join(', ')}
                      </span>
                    )}
                  </div>
                )
              })()}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[15px] text-kh-dark truncate">{parent.full_name}</span>
                </div>
                <p className="text-[13px] text-kh-muted truncate mt-0.5">
                  {last
                    ? `${last.sender_id === parent.id
                        ? ''
                        : last.sender_id === userId
                          ? 'Sie: '
                          : `${firstName(last.sender_name ?? 'Kollegium')}: `}${last.deleted_at ? 'Nachricht gelöscht' : last.body}`
                    : 'Noch keine Nachrichten'}
                </p>
              </div>
              {unread > 0 && (
                <span className="gradient-teal text-white min-w-5 h-5 px-2 rounded-full text-[11px] font-bold flex items-center justify-center flex-shrink-0">
                  {unread}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {composing && (
        <ComposeModal
          childrenByParent={childrenByParent}
          allParents={allParents}
          allStudents={allStudents}
          classes={classes}
          activeClassId={classId}
          userId={userId}
          onClose={() => setComposing(false)}
        />
      )}
    </>
  )
}

/** Nachrichten nachladen, samt Namen und Bildern fremder Absender. Lädt neu,
 *  sobald sich `stand` ändert; der alte Verlauf bleibt bis dahin stehen. */
function useVerlauf(
  schluessel: string | null,
  stand: number,
  abfrage: (db: ReturnType<typeof createClient>) => Parameters<typeof alleZeilen<Message>>[0],
) {
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [absender, setAbsender] = useState<Record<string, SenderAvatar>>({})
  const [fehler, setFehler] = useState(false)
  const [versuch, setVersuch] = useState(0)
  const abfrageRef = useRef(abfrage)
  abfrageRef.current = abfrage

  useEffect(() => {
    if (!schluessel) return
    let weg = false
    setFehler(false)
    ;(async () => {
      try {
        const db = createClient()
        const zeilen = await alleZeilen<Message>(abfrageRef.current(db))
        const ids = [...new Set(zeilen.flatMap(m => [m.sender_id === m.parent_id ? null : m.sender_id, m.addressed_teacher_id ?? null]).filter((id): id is string => !!id))]
        const { data: profile } = ids.length > 0
          ? await db.from('profiles').select('id,full_name,avatar_color,avatar_seed,avatar_hair_color,avatar_skin_color').in('id', ids)
          : { data: [] }
        if (weg) return
        setAbsender(Object.fromEntries((profile ?? []).map(p => [p.id, { name: p.full_name, color: p.avatar_color, seed: p.avatar_seed, hairColor: p.avatar_hair_color, skinColor: p.avatar_skin_color }])))
        setMessages(zeilen)
      } catch (e) {
        console.error('Verlauf nicht geladen:', e)
        if (!weg) setFehler(true)
      }
    })()
    return () => { weg = true }
  }, [schluessel, stand, versuch])

  return { messages, absender, fehler, nochmal: () => setVersuch(v => v + 1) }
}

function LadeStand({ fehler, nochmal }: { fehler: boolean; nochmal: () => void }) {
  if (!fehler) return <p role="status" className="py-16 text-center text-[14px] font-medium text-kh-muted">Wird geladen …</p>
  return (
    <div role="alert" className="py-16 text-center text-[14px] font-semibold text-kh-dark">
      Die Nachrichten konnten nicht geladen werden.
      <button type="button" onClick={nochmal} className="block mx-auto mt-3 min-h-[44px] px-4 font-bold text-kh-teal">Noch einmal versuchen</button>
    </div>
  )
}

function TeacherThread({
  parent, kinder, stand, userId, senderNames: grundNamen, senderAvatars: grundAvatare, classId, gutZuWissen, onBack,
}: {
  parent: ParentLite
  kinder: StudentLite[]
  stand: number
  userId: string
  senderNames: Record<string, string>
  senderAvatars: Record<string, SenderAvatar>
  classId: string
  gutZuWissen: GutZuWissen
  onBack: () => void
}) {
  const router = useRouter()
  const verlauf = useVerlauf(`heft:${parent.id}`, stand, db => (von, bis) => db.from('messages').select('*')
    .eq('class_id', classId).eq('parent_id', parent.id)
    .order('created_at', { ascending: true }).order('id').range(von, bis))
  const messages = verlauf.messages
  // Kolleginnen und Kollegen, die hier geschrieben haben oder gezielt
  // angeschrieben wurden. Ohne ihren Namen stünde dort „Du“.
  const senderNames = useMemo(() => ({
    ...Object.fromEntries(Object.entries(verlauf.absender).map(([id, a]) => [id, a.name])), ...grundNamen,
  }), [verlauf.absender, grundNamen])
  const senderAvatars = useMemo(() => ({ ...verlauf.absender, ...grundAvatare }), [verlauf.absender, grundAvatare])
  const [vorschlag, setVorschlag] = useState<Message | null>(null)
  const gemerkt = useMemo(() => new Set((gutZuWissen?.angaben ?? []).map(a => a.message_id).filter((id): id is string => !!id)), [gutZuWissen])
  // Angefangenes überlebt den Klassenwechsel.
  const [body, setBody] = useEntwurf(neuesMenue(classId) ? `heft:${userId}:${classId}:${parent.id}` : null)
  const [sending, setSending] = useState(false)
  const [fehler, setFehler] = useState(false)
  const markedRef = useRef(false)
  const textareaRef = useAutoGrow(body)

  // Eltern-Nachrichten als gesehen markieren. Nachrichten, die gezielt an
  // eine Kollegin gehen, bleiben unberührt: sonst verschwände ihr „neu“,
  // weil jemand anderer zuerst ins Heft geschaut hat.
  useEffect(() => {
    if (markedRef.current || !messages) return
    const unseen = messages.filter(m => isUnreadForTeacher(m, userId)).map(m => m.id)
    if (unseen.length === 0) return
    markedRef.current = true
    const supabase = createClient()
    supabase.from('messages').update({ seen_at: new Date().toISOString() }).in('id', unseen)
      .then(() => router.refresh())
  }, [messages, userId, router])

  async function send() {
    const text = body.trim()
    if (!text || sending) return
    setSending(true)
    setFehler(false)
    const supabase = createClient()
    const { error } = await supabase.from('messages').insert({
      class_id: classId,
      parent_id: parent.id,
      sender_id: userId,
      body: text,
    })
    setSending(false)
    // Bei einem Fehler bleibt der Text stehen, nichts geht still verloren.
    if (error) { setFehler(true); return }
    setBody('')
    router.refresh()
  }

  return (
    <div className="flex flex-col h-[calc(100dvh-70px)] -mb-20 max-md:h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-20px-var(--leiste,0px))] max-md:-mb-6">
      <div className="flex items-center gap-3 mb-4">
        <IconButton onClick={onBack} aria-label="Zurück" icon="arrow_back" />
        {kinder.length > 0
          ? (
            <div className="flex items-center flex-shrink-0">
              {kinder.slice(0, 2).map((child, i) => (
                <div key={child.id} className={i > 0 ? '-ml-3.5' : ''}>
                  <Avatar name={child.full_name} color={child.avatar_color} seed={child.avatar_seed} hairColor={child.avatar_hair_color} skinColor={child.avatar_skin_color} size={44} />
                </div>
              ))}
            </div>
          )
          : <div className="w-11 h-11 rounded-full bg-kh-teal-light text-kh-teal font-bold flex items-center justify-center flex-shrink-0">{familyInitial(parent.full_name)}</div>}
        <div className="min-w-0">
          <h1 className="text-[18px] font-extrabold text-kh-dark tracking-tight leading-tight truncate">{parent.full_name}</h1>
          {kinder.length > 0 && (
            <p className="text-[13px] text-kh-muted font-medium truncate">
              Eltern von {kinder.map(k => firstName(k.full_name)).join(' und ')}
            </p>
          )}
        </div>
        {gutZuWissen && <HeftAngaben kinder={kinder} angaben={gutZuWissen.angaben} heute={gutZuWissen.heute} />}
      </div>

      <FadingScroll>
        {!messages ? <LadeStand fehler={verlauf.fehler} nochmal={verlauf.nochmal} /> :
        <MessageThread messages={messages} side="teacher" currentUserId={userId} senderNames={senderNames} senderAvatars={senderAvatars}
          onMerken={gutZuWissen && kinder.length > 0 ? setVorschlag : undefined} gemerkt={gemerkt} />}
      </FadingScroll>

      {vorschlag && gutZuWissen && (
        <AngabeDialog
          rolle="teacher" kinder={kinder} heute={gutZuWissen.heute} vorlage={{ messageId: vorschlag.id, text: vorschlag.body }}
          onClose={() => setVorschlag(null)} onFertig={() => { setVorschlag(null); router.refresh() }}
        />
      )}

      {fehler && (
        <p role="alert" className="pt-2 text-[13px] font-semibold text-kh-red">
          Nicht gesendet. Dein Text ist noch da, bitte nochmal versuchen.
        </p>
      )}
      <div className="flex items-end gap-2 pt-3 border-t border-kh-border/50">
        <textarea
          ref={textareaRef}
          value={body}
          onChange={e => setBody(e.target.value)}
          // Enter = neue Zeile (wie in einem Brief). Senden über den Knopf,
          // am Rechner zusätzlich mit Strg/Cmd + Enter.
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send() } }}
          rows={1}
          placeholder="Nachricht schreiben…"
          className="flex-1 resize-none rounded-[18px] border border-kh-border/70 px-4 py-2.5 text-[16px] md:text-[14px] focus:outline-none focus:border-kh-teal max-h-32"
        />
        <button
          onClick={send}
          disabled={!body.trim() || sending}
          aria-label="Senden"
          className="w-11 h-11 rounded-full gradient-teal text-white flex items-center justify-center flex-shrink-0 disabled:opacity-40 hover:brightness-105 transition-[filter,opacity] duration-150 tap"
        >
          <span className="msym text-[20px]">send</span>
        </button>
      </div>
    </div>
  )
}

type BroadcastSummary = {
  id: string
  body: string
  created_at: string
  authorName: string | null
  classIds: string[]
  total: number
  seen: number
  requiresAck: boolean
  acked: number
  classNames: string[]
  recipients: { name: string; seen: boolean; acked: boolean }[]
}

function BroadcastsView({ broadcasts, zustand, nochmal, classes, activeClassId, onBack }: {
  broadcasts: BroadcastSummary[]
  zustand: 'laedt' | 'fehler' | 'da'
  nochmal: () => void
  classes: ClassLite[]
  activeClassId: string
  onBack: () => void
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  // Standard ist die aktive Klasse: die Liste soll beim Öffnen ruhig sein,
  // nicht alle Klassen gleichzeitig zeigen.
  const [filterClassId, setFilterClassId] = useState<string>(activeClassId)
  // "Erledigt" ist abgeleitet, nicht abgehakt: eine Sammelnachricht gilt als
  // erledigt, sobald alle bestätigt haben (bzw. alle gesehen haben, wenn keine
  // Bestätigung angefordert wurde).
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'done'>('all')
  // Standard sind die eigenen Nachrichten: die Liste beantwortet zuerst
  // "was habe ich offen", nicht "was hat das Kollegium geschrieben".
  const [authorFilter, setAuthorFilter] = useState<'mine' | 'all'>('mine')
  const [showOlder, setShowOlder] = useState(false)

  // Nur Klassen anbieten, in denen es auch Sammelnachrichten gibt.
  const usedClasses = useMemo(
    () => classes.filter(c => broadcasts.some(b => b.classIds.includes(c.id))),
    [classes, broadcasts],
  )

  const shown = useMemo(() => {
    const list = broadcasts.filter(b => {
      if (filterClassId !== 'all' && !b.classIds.includes(filterClassId)) return false
      // authorName ist null, wenn die Nachricht von der lesenden Lehrkraft stammt.
      if (authorFilter === 'mine' && b.authorName !== null) return false
      if (statusFilter === 'all') return true
      const done = (b.requiresAck ? b.acked : b.seen) === b.total
      return statusFilter === 'done' ? done : !done
    })
    // Offene zuerst: die Frage der Lehrkraft ist "wer fehlt mir noch",
    // nicht "was habe ich geschickt". Erledigtes rutscht nach unten.
    return [...list].sort((a, b) => {
      const aDone = (a.requiresAck ? a.acked : a.seen) === a.total
      const bDone = (b.requiresAck ? b.acked : b.seen) === b.total
      if (aDone !== bDone) return aDone ? 1 : -1
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
  }, [broadcasts, filterClassId, statusFilter, authorFilter])

  // Alt UND erledigt wandert hinter einen Knopf. Nur "alt" würde zu wenig
  // unterscheiden: eine zwei Wochen alte Nachricht, bei der noch die Hälfte
  // fehlt, ist kein Altfall, sondern genau das, was die Lehrkraft sehen muss.
  // Nichts wird gelöscht oder umdeklariert, es ist nur zusammengeklappt.
  const olderThreshold = useMemo(() => Date.now() - 14 * 24 * 60 * 60 * 1000, [])
  const isSettled = (b: BroadcastSummary) =>
    (b.requiresAck ? b.acked : b.seen) === b.total
    && new Date(b.created_at).getTime() < olderThreshold

  const recent = shown.filter(b => !isSettled(b))
  const older = shown.filter(isSettled)

  // Zählt über die Klasse, nicht über den Statusfilter: sonst stünde bei
  // "Erledigt" immer "Alles erledigt", egal wie viel offen ist.
  const openCount = broadcasts.filter(b =>
    (filterClassId === 'all' || b.classIds.includes(filterClassId))
    && (authorFilter === 'all' || b.authorName === null)
    && (b.requiresAck ? b.acked : b.seen) < b.total,
  ).length

  return (
    <>
      <div className="flex items-center gap-3 mb-5">
        <IconButton onClick={onBack} aria-label="Zurück" icon="arrow_back" />
        <div>
          <h1 className="text-[22px] font-extrabold text-kh-dark tracking-tight leading-tight">Gesendete Sammelnachrichten</h1>
          <p className="text-[13px] text-kh-muted font-medium">
            {openCount === 0 ? 'Alles erledigt' : `${openCount} noch offen`}
          </p>
        </div>
      </div>

      {/* Zwei getrennte Kapseln wie bei den Hausübungen, damit sie auf schmalen
          Displays umbrechen statt die Seite seitlich zu schieben. */}
      <div className="flex flex-wrap items-start gap-2 mb-4">
        <FilterCapsule
          options={[
            { id: 'all', label: 'Alle' },
            { id: 'open', label: 'Offen' },
            { id: 'done', label: 'Erledigt' },
          ]}
          value={statusFilter}
          onChange={v => setStatusFilter(v as 'all' | 'open' | 'done')}
        />
        {broadcasts.some(b => b.authorName !== null) && (
          <FilterCapsule
            options={[{ id: 'mine', label: 'Meine' }, { id: 'all', label: 'Kollegium' }]}
            value={authorFilter}
            onChange={v => setAuthorFilter(v as 'mine' | 'all')}
          />
        )}
        {usedClasses.length > 1 && (
          <FilterCapsule
            options={[{ id: 'all', label: 'Alle Klassen' }, ...usedClasses.map(c => ({ id: c.id, label: c.name }))]}
            value={filterClassId}
            onChange={setFilterClassId}
          />
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        {zustand !== 'da' && <LadeStand fehler={zustand === 'fehler'} nochmal={nochmal} />}
        {zustand === 'da' && shown.length === 0 && (
          <p className="text-[13.5px] text-kh-muted py-8 text-center">
            {authorFilter === 'mine' && broadcasts.some(b => b.authorName !== null)
              ? 'Von dir wurde hier noch nichts gesendet. Über „Kollegium“ siehst du die Nachrichten der anderen Lehrkräfte.'
              : statusFilter === 'open'
                ? 'Hier ist nichts mehr offen.'
                : statusFilter === 'done'
                  ? 'Noch nichts vollständig erledigt.'
                  : 'Für diese Klasse wurde noch nichts gesendet.'}
          </p>
        )}
        {[...recent, ...(showOlder ? older : [])].map(b => {
          const open = openId === b.id
          // Bei angeforderter Bestätigung ist "bestätigt" die relevante Kennzahl, sonst "gesehen".
          const count = b.requiresAck ? b.acked : b.seen
          const allDone = count === b.total
          const pending = b.recipients.filter(r => !(b.requiresAck ? r.acked : r.seen))
          // Erledigtes bleibt sichtbar, tritt aber zurück, damit Offenes auffällt.
          return (
            <div key={b.id} className={`kh-card-flat booklet-glass rounded-2xl overflow-hidden transition-opacity ${allDone && !open ? 'opacity-[0.62]' : ''}`}>
              <button
                onClick={() => setOpenId(open ? null : b.id)}
                className="w-full flex items-center gap-3 p-4 text-left"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] text-kh-dark font-medium line-clamp-2">{b.body}</p>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <p className="text-[12px] text-kh-muted">
                      {new Date(b.created_at).toLocaleDateString('de-AT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vienna' })}
                    </p>
                    {b.authorName && (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-kh-muted">
                        <span className="msym text-[13px]">person</span>
                        {b.authorName}
                      </span>
                    )}
                    {b.requiresAck && (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-kh-teal">
                        <span className="msym text-[13px]" style={{ fontVariationSettings: "'FILL' 1" }}>task_alt</span>
                        Bestätigung
                      </span>
                    )}
                  </div>
                </div>
                {b.classNames.length > 0 && (
                  <span className="flex items-center gap-1 text-[12px] font-semibold text-kh-muted flex-shrink-0">
                    <span className="msym text-[15px]">group</span>
                    {b.classNames.join(', ')}
                  </span>
                )}
                <span className={`flex items-center gap-1 text-[12.5px] font-bold px-2.5 py-1 rounded-full flex-shrink-0 ${allDone ? 'bg-kh-teal-light text-kh-teal' : 'bg-[#F8ECD6] text-kh-amber'}`}>
                  <span className="msym text-[15px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                    {b.requiresAck ? (allDone ? 'task_alt' : 'pending_actions') : (allDone ? 'done_all' : 'visibility')}
                  </span>
                  {count}/{b.total}
                </span>
                <span className="msym text-[20px] text-kh-muted flex-shrink-0">{open ? 'expand_less' : 'expand_more'}</span>
              </button>
              {open && (
                <div className="px-4 pb-4 -mt-1">
                  <div className="border-t border-kh-border/50 pt-3 flex flex-col gap-1.5">
                    {b.requiresAck && (
                      // Gelesen-aber-nicht-bestätigt und nie-geöffnet sind zwei
                      // verschiedene Gespräche und stehen deshalb getrennt.
                      <p className="text-[12px] text-kh-muted mb-1">
                        {b.seen - b.acked > 0
                          ? `${b.seen - b.acked} haben gelesen, aber noch nicht bestätigt · ${b.total - b.seen} haben die Nachricht nie geöffnet`
                          : `${b.total - b.seen} haben die Nachricht nie geöffnet`}
                      </p>
                    )}
                    {b.recipients.map((r, i) => {
                      const done = b.requiresAck ? r.acked : r.seen
                      // Drei Stufen statt zwei, sobald eine Bestätigung angefordert wurde.
                      const hint = done
                        ? null
                        : b.requiresAck
                          ? (r.seen ? 'gelesen, nicht bestätigt' : 'nicht geöffnet')
                          : 'noch nicht gesehen'
                      const amber = !done && (!b.requiresAck || r.seen)
                      return (
                        <div key={i} className="flex items-center gap-2 text-[13px]">
                          <span
                            className={`msym text-[16px] ${done ? 'text-kh-teal' : amber ? 'text-kh-amber' : 'text-kh-border'}`}
                            style={{ fontVariationSettings: `'FILL' ${done ? 1 : 0}` }}
                          >
                            {done ? 'check_circle' : amber ? 'pending_actions' : 'radio_button_unchecked'}
                          </span>
                          <span className={done ? 'text-kh-dark' : 'text-kh-muted'}>{r.name}</span>
                          {hint && (
                            <span className={`text-[11px] ml-auto ${amber ? 'text-kh-amber' : 'text-kh-muted'}`}>{hint}</span>
                          )}
                        </div>
                      )
                    })}
                    {pending.length === 0 && (
                      <p className="text-[12.5px] font-semibold text-kh-teal flex items-center gap-1.5">
                        <span className="msym text-[15px]" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                        {b.requiresAck ? 'Alle haben bestätigt' : 'Alle haben gesehen'}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}

        {older.length > 0 && !showOlder && (
          <button
            onClick={() => setShowOlder(true)}
            className="self-center mt-1 flex items-center gap-1.5 text-[12.5px] font-semibold text-kh-teal bg-kh-teal-light px-3.5 py-1.5 rounded-full hover:opacity-90 transition-opacity"
          >
            <span className="msym text-[16px]">history</span>
            Ältere anzeigen ({older.length})
          </button>
        )}
        {showOlder && older.length > 0 && (
          <button
            onClick={() => setShowOlder(false)}
            className="self-center mt-1 text-[12.5px] font-semibold text-kh-muted hover:text-kh-dark transition-colors"
          >
            Ältere wieder einklappen
          </button>
        )}
      </div>
    </>
  )
}

// Umschalter-Kapsel im Stil der Hausübungsliste: Creme-Weiß-Verlauf,
// Pastellblau-Unterstrich für die aktive Lage.
function FilterCapsule({ options, value, onChange }: {
  options: { id: string; label: string }[]
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div
      className="seg inline-flex w-fit"
    >
      {options.map((opt, i) => {
        const active = value === opt.id
        return (
          <button
            key={opt.id}
            onClick={() => onChange(opt.id)}
            className={`px-4 py-2 text-[13px] font-semibold transition-[color,transform] duration-150 ${active ? 'seg-an' : ''}`}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

function ComposeModal({
  childrenByParent, allParents, allStudents, classes, activeClassId, userId, onClose,
}: {
  childrenByParent: Record<string, string[]>
  allParents: ParentLite[]
  allStudents: StudentLite[]
  classes: ClassLite[]
  activeClassId: string
  userId: string
  onClose: () => void
}) {
  const router = useRouter()
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [fehler, setFehler] = useState(false)
  const [requiresAck, setRequiresAck] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  // Standardmäßig nur die aktive Klasse gewählt.
  const [pickedClasses, setPickedClasses] = useState<Set<string>>(new Set([activeClassId]))

  // Eltern je Schüler über parent_children, nicht über profiles.child_id.
  // child_id kennt nur EIN Hauptkind: das zweite Kind einer Familie hätte hier
  // keinen Eintrag, landete unter "Kind ohne Elternkonto" und wäre nicht
  // anschreibbar gewesen.
  const parentsByChild = useMemo(() => {
    const map: Record<string, ParentLite[]> = {}
    for (const p of allParents) {
      for (const sid of childrenByParent[p.id] ?? []) (map[sid] ??= []).push(p)
    }
    return map
  }, [allParents, childrenByParent])

  // Auswählbare Schüler = mit verknüpftem Elternteil UND in einer gewählten Klasse.
  const selectable = useMemo(
    () => allStudents.filter(s => parentsByChild[s.id]?.length && s.class_id && pickedClasses.has(s.class_id)),
    [allStudents, parentsByChild, pickedClasses],
  )
  const studentsWithoutParent = useMemo(
    () => allStudents.filter(s => s.class_id && pickedClasses.has(s.class_id) && !(parentsByChild[s.id]?.length)),
    [allStudents, parentsByChild, pickedClasses],
  )

  function toggle(studentId: string) {
    setPicked(prev => {
      const next = new Set(prev)
      next.has(studentId) ? next.delete(studentId) : next.add(studentId)
      return next
    })
  }

  function toggleClass(cid: string) {
    setPickedClasses(prev => {
      const next = new Set(prev)
      if (next.has(cid)) { if (next.size > 1) next.delete(cid) } // mind. eine Klasse bleibt gewählt
      else next.add(cid)
      return next
    })
  }

  // Ziel ist ein HEFT, also ein Paar aus Elternteil und Klasse — nicht ein
  // Elternteil. Ein Konto mit Geschwistern in zwei Klassen hat zwei Hefte und
  // bekommt zwei Nachrichten. profiles.class_id taugt dafür nicht: sie trägt
  // nur eine Klasse, und Familien mit Kindern in zwei Klassen fielen bei
  // "an alle" lautlos aus der Empfängerliste.
  const targets = useMemo(() => {
    const seen = new Set<string>()
    const out: { parent: ParentLite; classId: string }[] = []
    const add = (parent: ParentLite, classId: string) => {
      const key = `${parent.id}|${classId}`
      if (seen.has(key)) return
      seen.add(key)
      out.push({ parent, classId })
    }
    if (picked.size === 0) {
      // An alle: jede Familie, die ein Kind in einer gewählten Klasse hat.
      for (const s of allStudents) {
        if (!s.class_id || !pickedClasses.has(s.class_id)) continue
        for (const p of parentsByChild[s.id] ?? []) add(p, s.class_id)
      }
    } else {
      const visible = new Set(selectable.map(s => s.id))
      for (const sid of picked) {
        if (!visible.has(sid)) continue
        const klasse = allStudents.find(s => s.id === sid)?.class_id
        if (!klasse) continue
        for (const p of parentsByChild[sid] ?? []) add(p, klasse)
      }
    }
    return out
  }, [picked, pickedClasses, selectable, parentsByChild, allStudents])

  async function send() {
    const text = body.trim()
    if (!text || sending || targets.length === 0) return
    setSending(true)
    setFehler(false)
    const supabase = createClient()
    const broadcastId = targets.length > 1 ? crypto.randomUUID() : null
    // Jede Zeile trägt die Klasse des KINDES, nicht die des Elternprofils:
    // ein Heft je Klasse, sonst landet die Nachricht im falschen Heft.
    const rows = targets
      .map(({ parent, classId }) => ({
        class_id: classId,
        parent_id: parent.id,
        sender_id: userId,
        body: text,
        broadcast_id: broadcastId,
        // Nur mitschicken, wenn aktiv angefordert — so bleibt der Insert
        // rückwärtskompatibel, falls die Migration noch nicht eingespielt ist.
        ...(requiresAck ? { requires_ack: true } : {}),
      }))
    // Ein Insert für alle: entweder bekommen es alle Hefte oder keines.
    const { error } = await supabase.from('messages').insert(rows)
    setSending(false)
    if (error) { setFehler(true); return }
    onClose()
    router.refresh()
  }

  const modal = (
    <Fenster label="Sammelnachricht" onClose={onClose} geaendert={!!body.trim()}
      huelle="modal-backdrop fixed inset-0 z-[200] flex items-start justify-center pt-[74px] px-4 pb-4 bg-black/40"
      panel="modal-panel bg-white w-full max-w-md rounded-3xl p-5 max-h-[calc(100dvh-90px)] overflow-y-auto scrollbar-kh shadow-2xl">
      {schliessen => <>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[18px] font-extrabold text-kh-dark">Sammelnachricht</h2>
          <IconButton onClick={schliessen} aria-label="Schließen" icon="close" size="sm" />
        </div>

        {/* Klassen-Picker (nur bei mehreren Klassen) */}
        {classes.length > 1 && (
          <div className="mb-4">
            <span className="text-[12px] font-bold text-kh-muted block mb-2">Klassen</span>
            <div className="flex flex-wrap gap-1.5">
              {classes.map(c => {
                const on = pickedClasses.has(c.id)
                return (
                  <button key={c.id} type="button" onClick={() => toggleClass(c.id)}
                    className={`text-[12px] font-bold px-3 py-1.5 rounded-full border transition-colors ${
                      on ? 'border-kh-teal bg-kh-teal/10 text-kh-teal' : 'border-kh-border text-kh-muted hover:border-kh-teal/50'
                    }`}>
                    {c.name}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-bold text-kh-muted">
              {picked.size > 0 ? `${targets.length} Empfänger` : 'An alle Eltern der gewählten Klassen'}
            </span>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => setPicked(new Set(selectable.map(s => s.id)))}
                className="text-[11px] font-bold px-3 py-1 rounded-full border border-kh-border hover:border-kh-teal hover:text-kh-teal text-kh-muted transition-colors">
                Alle
              </button>
              <button type="button" onClick={() => setPicked(new Set())}
                className="text-[11px] font-bold px-3 py-1 rounded-full border border-kh-border hover:border-kh-teal hover:text-kh-teal text-kh-muted transition-colors">
                Keinen
              </button>
            </div>
          </div>
          <div className="max-h-56 overflow-y-auto scrollbar-kh flex flex-col gap-3">
            {classes.filter(c => pickedClasses.has(c.id)).map(c => {
              const group = selectable.filter(s => s.class_id === c.id)
              if (group.length === 0) return null
              const showHeading = pickedClasses.size > 1
              return (
                <div key={c.id}>
                  {showHeading && (
                    <span className="text-[11px] font-bold text-kh-muted/80 block mb-1.5">{c.name}</span>
                  )}
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {group.map(s => {
                      const selected = picked.has(s.id)
                      const first = s.full_name.split(' ')[0].split('-')[0]
                      const long = first.length >= 8
                      return (
                        <button key={s.id} type="button" onClick={() => toggle(s.id)}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border transition-all min-w-0 ${
                            selected ? 'border-kh-teal bg-kh-teal/10' : 'border-kh-border hover:border-kh-teal/50'
                          }`}>
                          <Avatar name={s.full_name} color={s.avatar_color} seed={s.avatar_seed}
                            hairColor={s.avatar_hair_color} skinColor={s.avatar_skin_color} size={22} />
                          <span className={`${long ? 'text-[10px]' : 'text-[12px]'} font-semibold leading-tight truncate min-w-0 ${selected ? 'text-kh-teal' : 'text-kh-dark'}`}>
                            {first}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
          {studentsWithoutParent.length > 0 && (
            <p className="mt-2 text-[12px] text-kh-amber flex items-center gap-1.5">
              <span className="msym text-[15px]">info</span>
              {studentsWithoutParent.length} Schüler ohne verknüpftes Elternteil (nicht auswählbar).
            </p>
          )}
        </div>

        <textarea
          value={body}
          onChange={e => setBody(e.target.value)}
          rows={4}
          placeholder="Nachricht an die ausgewählten Hefte…"
          className="w-full resize-none rounded-[16px] border border-kh-border/70 px-4 py-3 text-[16px] md:text-[14px] focus:outline-none focus:border-kh-teal mb-3"
        />

        {/* Bestätigung anfordern: Eltern müssen aktiv "Zur Kenntnis genommen" klicken. */}
        <button
          type="button"
          onClick={() => setRequiresAck(v => !v)}
          className="w-full flex items-center gap-3 mb-4 px-3.5 py-2.5 rounded-[16px] border border-kh-border/70 text-left hover:border-kh-teal/50 transition-colors"
        >
          <span className={`w-5 h-5 rounded-[7px] flex items-center justify-center flex-shrink-0 transition-colors ${requiresAck ? 'gradient-teal' : 'border-2 border-kh-border'}`}>
            {requiresAck && <span className="msym text-[15px] text-white" style={{ fontVariationSettings: "'FILL' 1, 'wght' 700" }}>check</span>}
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[13px] font-bold text-kh-dark">Bestätigung anfordern</span>
            <span className="block text-[11.5px] text-kh-muted leading-snug">Eltern müssen aktiv „Zur Kenntnis genommen" bestätigen.</span>
          </span>
        </button>

        {fehler && (
          <p role="alert" className="mb-3 text-[13px] font-semibold text-kh-red">
            Nicht gesendet, kein Heft hat die Nachricht bekommen. Dein Text ist noch da, bitte nochmal versuchen.
          </p>
        )}
        <button
          onClick={send}
          disabled={!body.trim() || sending || targets.length === 0}
          className="w-full py-3 rounded-full gradient-teal text-white font-bold text-sm disabled:opacity-40 hover:brightness-105 transition-[filter,opacity] duration-150 tap flex items-center justify-center gap-2"
        >
          <span className="msym text-[19px]">send</span>
          An {targets.length} {targets.length === 1 ? 'Heft' : 'Hefte'} senden
        </button>
      </>}
    </Fenster>
  )

  return modal
}
