import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveAuth } from '@/lib/previewAuth'
import { chatStatus } from '@/lib/vorschau'
import { todayISO } from '@/lib/date'
import { hwForStudent } from '@/lib/homeworkScope'
import { CHAT_SEITE, type ChatNachricht, type ChatMitglied, type ChatHue, type ChatEinstellungen, type ChatReaktionZeile, type ChatHilfreich, type ChatMeldung } from '@/lib/chat'
import ChatRoom from '@/components/chat/ChatRoom'
import ChatBald from '@/components/chat/ChatBald'

type ProfilZeile = { id: string; full_name: string; avatar_color: string; avatar_seed: string | null; avatar_hair_color: string | null; avatar_skin_color: string | null }
const PROFIL_SPALTEN = 'id,full_name,avatar_color,avatar_seed,avatar_hair_color,avatar_skin_color'

export default async function ChatPage() {
  const { user, profile, activeClassId } = await getEffectiveAuth()
  // Ohne Anmeldung liefert getEffectiveAuth einen leeren Nutzer und kein Profil.
  if (!user.id || !profile) redirect('/login')
  // Eltern haben im Chat nichts verloren: Es ist der Raum der Kinder.
  if (profile.role === 'parent' || !activeClassId) redirect('/')
  const status = chatStatus(activeClassId)
  if (!status) redirect('/')
  const istLehrperson = profile.role === 'teacher'
  if (status === 'bald') return <ChatBald istLehrperson={istLehrperson} />

  // Tabellen sind noch nicht in den generierten Typen: untypisiert abfragen.
  const db = (await createClient()) as unknown as import('@supabase/supabase-js').SupabaseClient
  const today = todayISO()

  const [
    { data: einstellungen, error: einstellungenFehler },
    { data: kinder },
    { data: tcRows },
    { data: neueste },
    { data: offeneHue },
    { data: lesestand },
  ] = await Promise.all([
    db.from('class_chat_settings').select('*').eq('class_id', activeClassId).maybeSingle(),
    db.from('profiles').select(PROFIL_SPALTEN).eq('class_id', activeClassId).eq('role', 'student').order('full_name'),
    db.from('teacher_classes').select('teacher_id').eq('class_id', activeClassId),
    db.from('class_chat_messages').select('*').eq('class_id', activeClassId).order('created_at', { ascending: false }).limit(CHAT_SEITE),
    db.from('homework').select('id,title,subject,subject_short,subject_color,due_date,excluded_student_ids')
      .eq('class_id', activeClassId).eq('status', 'published').gt('due_date', today).order('due_date'),
    db.from('class_chat_reads').select('last_read_at').eq('user_id', user.id).eq('class_id', activeClassId).maybeSingle(),
  ])

  const lehrerIds = (tcRows ?? []).map((r: { teacher_id: string }) => r.teacher_id)
  const { data: lehrer } = lehrerIds.length > 0
    ? await db.from('profiles').select(PROFIL_SPALTEN).in('id', lehrerIds)
    : { data: [] as ProfilZeile[] }

  const alsMitglied = (p: ProfilZeile, lp: boolean): ChatMitglied => ({
    id: p.id, name: p.full_name, istLehrperson: lp,
    avatar: { color: p.avatar_color, seed: p.avatar_seed, hairColor: p.avatar_hair_color, skinColor: p.avatar_skin_color },
  })
  const mitglieder = [
    ...((lehrer ?? []) as ProfilZeile[]).map(p => alsMitglied(p, true)),
    ...((kinder ?? []) as ProfilZeile[]).map(p => alsMitglied(p, false)),
  ]

  const nachrichten = ((neueste ?? []) as ChatNachricht[]).reverse()
  const ids = nachrichten.map(n => n.id)

  // HÜ für die Auswahl: nur die offenen, die für dieses Kind gelten.
  type HueZeile = ChatHue & { excluded_student_ids: string[] | null }
  const offen = (offeneHue ?? []) as HueZeile[]
  const auswahl = istLehrperson ? offen : hwForStudent(offen, user.id)

  // HÜ, auf die ältere Nachrichten verweisen (auch schon vorbei), für die Karten.
  const fehlendeHue = [...new Set(nachrichten.map(n => n.homework_id).filter((x): x is string => !!x))]
    .filter(id => !offen.some(h => h.id === id))

  const [
    { data: reaktionen },
    { data: hilfreich },
    { data: ausgeblendet },
    { data: weitereHue },
    { data: stumm },
    { data: meldungen },
  ] = await Promise.all([
    ids.length ? db.from('class_chat_reactions').select('message_id,user_id,emoji').in('message_id', ids) : Promise.resolve({ data: [] }),
    ids.length ? db.from('class_chat_helpful').select('message_id,marked_by').in('message_id', ids) : Promise.resolve({ data: [] }),
    istLehrperson && ids.length ? db.from('class_chat_hidden').select('message_id').in('message_id', ids) : Promise.resolve({ data: [] }),
    fehlendeHue.length ? db.from('homework').select('id,title,subject,subject_short,subject_color,due_date').in('id', fehlendeHue) : Promise.resolve({ data: [] }),
    db.from('class_chat_mutes').select('user_id,until').eq('class_id', activeClassId).gt('until', new Date().toISOString()),
    istLehrperson
      ? db.from('class_chat_reports').select('id,message_id,reported_by,created_at,resolved_at').eq('class_id', activeClassId).is('resolved_at', null).order('created_at')
      : Promise.resolve({ data: [] }),
  ])

  const hueKarten: Record<string, ChatHue> = {}
  for (const h of [...offen, ...((weitereHue ?? []) as ChatHue[])]) {
    hueKarten[h.id] = { id: h.id, title: h.title, subject: h.subject, subject_short: h.subject_short, subject_color: h.subject_color, due_date: h.due_date }
  }

  return (
    <ChatRoom
      classId={activeClassId}
      userId={user.id}
      istLehrperson={istLehrperson}
      tabelleFehlt={!!einstellungenFehler}
      einstellungen={(einstellungen as ChatEinstellungen | null) ?? { enabled: false, paused: false, pause_text: null }}
      mitglieder={mitglieder}
      startNachrichten={nachrichten}
      mehrVorhanden={nachrichten.length === CHAT_SEITE}
      startReaktionen={(reaktionen ?? []) as ChatReaktionZeile[]}
      startHilfreich={(hilfreich ?? []) as ChatHilfreich[]}
      startAusgeblendet={((ausgeblendet ?? []) as { message_id: string }[]).map(h => h.message_id)}
      startStumm={(stumm ?? []) as { user_id: string; until: string }[]}
      startMeldungen={(meldungen ?? []) as ChatMeldung[]}
      hueAuswahl={auswahl.map(h => hueKarten[h.id])}
      hueKarten={hueKarten}
      zuletztGelesen={(lesestand as { last_read_at: string } | null)?.last_read_at ?? null}
    />
  )
}
