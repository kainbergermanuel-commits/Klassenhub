import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveAuth } from '@/lib/previewAuth'
import { getTeacherClasses, getParentsOfStudents, getParentChildren, getClass } from '@/lib/auth'
import ParentBooklet from '@/components/mitteilungsheft/ParentBooklet'
import TeacherBooklets, { type LetzteNachricht } from '@/components/mitteilungsheft/TeacherBooklets'
import AnimateIn from '@/components/ui/AnimateIn'
import type { SenderAvatar } from '@/components/mitteilungsheft/MessageThread'
import type { Message } from '@/lib/types'
import { todayLocal } from '@/lib/date'
import { gutZuWissenFrei } from '@/lib/vorschau'
import { ladeGutZuWissen } from '@/lib/gutZuWissenDaten'
import { isUnreadForTeacher, type AddressableTeacher } from '@/lib/messages'

export default async function MitteilungsheftPage({ searchParams }: { searchParams: Promise<{ heft?: string; nachricht?: string }> }) {
  const { heft, nachricht } = await searchParams
  const { user, profile, activeClassId, isPreview } = await getEffectiveAuth()
  if (!user) redirect('/login')
  if (!activeClassId) redirect('/')
  // Schueler haben kein Heft – nur Eltern und Lehrkraft.
  if (profile.role === 'student') redirect('/')

  const supabase = await createClient()

  if (profile.role === 'parent') {
    const messagesP = supabase
      .from('messages')
      .select('*')
      .eq('parent_id', user.id)
      // Ein Heft je Klasse, nicht je Elternteil: hinter jeder Klasse steht eine
      // andere Lehrperson. Ohne diesen Filter sähe eine Familie mit
      // Geschwistern einen gemischten Strom aus zwei Klassen, während ihre
      // Antwort nur in einer davon landet.
      .eq('class_id', activeClassId)
      .order('created_at', { ascending: true })

    // Lehrpersonen der Klasse, die gezielt angeschrieben werden können.
    // Klassenvorstand zuerst, dann alphabetisch. Eltern dürfen teacher_classes
    // ihrer Klassen lesen (fix-teacher-classes-student-read.sql).
    const tcP = supabase
      .from('teacher_classes' as string)
      .select('teacher_id,is_primary,subjects')
      .eq('class_id', activeClassId) as unknown as Promise<{ data: { teacher_id: string; is_primary: boolean; subjects: { short?: string; subject?: string }[] | null }[] | null }>
    const [{ data: messages }, { data: tcRows }, kinder, klasse] = await Promise.all([
      messagesP, tcP, getParentChildren(user.id), getClass(activeClassId),
    ])
    const tcIds = (tcRows ?? []).map(r => r.teacher_id)
    const teacherIds = [...new Set((messages ?? []).map(m => m.sender_id).filter((id): id is string => !!id && id !== user.id))]
    const andereKlassen = kinder.filter(k => k.class_id && k.class_id !== activeClassId)
    const profilIds = [...new Set([...tcIds, ...teacherIds])]
    const [{ data: profilRows }, { data: ungelesen }] = await Promise.all([
      profilIds.length > 0
        ? supabase.from('profiles').select('id,full_name,avatar_color,avatar_seed,avatar_hair_color,avatar_skin_color').in('id', profilIds)
        : Promise.resolve({ data: [] }),
      andereKlassen.length > 0
        ? supabase.from('messages').select('class_id,sender_id')
            .eq('parent_id', user.id).is('seen_at', null)
            .in('class_id', andereKlassen.map(k => k.class_id as string))
        : Promise.resolve({ data: [] }),
    ])
    const tcProfiles = (profilRows ?? []).filter(p => tcIds.includes(p.id))
    const nameById = Object.fromEntries(tcProfiles.map(p => [p.id, p.full_name]))
    const teachers: AddressableTeacher[] = (tcRows ?? [])
      .filter(r => nameById[r.teacher_id])
      .map(r => ({
        id: r.teacher_id,
        name: nameById[r.teacher_id],
        primary: r.is_primary,
        subjects: (r.subjects ?? []).map(s => s.short || s.subject || '').filter(Boolean),
      }))
      .sort((a, b) => (a.primary === b.primary ? a.name.localeCompare(b.name, 'de') : a.primary ? -1 : 1))

    // Anzeigenamen + Avatare der Absender (Lehrkraft[en] + eigener Name).
    // Die Lehrpersonen der Klasse stehen mit drin, damit „an …“ an der
    // eigenen Nachricht einen Namen hat, auch wenn sie nie geschrieben haben.
    const senderNames: Record<string, string> = { ...nameById, [user.id]: profile.full_name }
    const senderAvatars: Record<string, SenderAvatar> = {}
    for (const t of (profilRows ?? []).filter(p => teacherIds.includes(p.id))) {
      senderNames[t.id] = t.full_name
      senderAvatars[t.id] = { name: t.full_name, color: t.avatar_color, seed: t.avatar_seed, hairColor: t.avatar_hair_color, skinColor: t.avatar_skin_color }
    }

    // Geschwister-Fall: ein Heft je Klasse heißt, dass eine Nachricht für das
    // andere Kind hier nicht auftaucht. Das Zeichen in der Navigation zählt sie
    // trotzdem mit — ohne diesen Hinweis führte es ins Leere.
    const andereHefte: { childId: string; childName: string; count: number }[] = []
    for (const k of andereKlassen) {
      const count = (ungelesen ?? []).filter(m => m.class_id === k.class_id && m.sender_id !== user.id).length
      if (count > 0) andereHefte.push({ childId: k.id, childName: k.full_name, count })
    }

    // Das Kind steht nur im Titel, wenn es Geschwister gibt: bei einem Kind
    // wäre der Name eine Wiederholung ohne Unterscheidungswert.
    const aktivesKind = kinder.length > 1
      ? kinder.find(k => k.class_id === activeClassId) ?? null
      : null

    return (
      <AnimateIn delay={0}>
        <ParentBooklet
          className={klasse?.name ?? null}
          childName={aktivesKind?.full_name ?? null}
          andereHefte={andereHefte}
          messages={(messages ?? []) as Message[]}
          userId={user.id}
          classId={activeClassId}
          senderNames={senderNames}
          senderAvatars={senderAvatars}
          teachers={teachers}
          isPreview={isPreview}
          zielNachricht={nachricht ?? null}
        />
      </AnimateIn>
    )
  }

  // Lehrkraft: Hefte der aktiven Klasse + deren Nachrichten.
  // Für die Sammelnachricht zusätzlich Eltern/Schüler ALLER eigenen Klassen.
  const teacherClasses = await getTeacherClasses(profile.id)
  const classIds = teacherClasses.map(c => c.id)

  const [{ data: allStudents }, { data: ungelesenRows }, { count: rundCount }, { data: anMichAnderswo }] = await Promise.all([
    supabase.from('profiles').select('id,full_name,class_id,avatar_color,avatar_seed,avatar_hair_color,avatar_skin_color').in('class_id', classIds).eq('role', 'student').order('full_name'),
    // Nur Ungelesenes und (unten) die letzte Nachricht je Heft. Den Verlauf
    // und die Sammelnachrichten lädt TeacherBooklets erst beim Öffnen: beides
    // zusammen war Ende 2026 über 1 MB bei jedem Aufruf.
    supabase.from('messages').select('parent_id,sender_id,seen_at,deleted_at,addressed_teacher_id')
      .eq('class_id', activeClassId).is('seen_at', null).is('deleted_at', null),
    supabase.from('messages').select('id', { count: 'exact', head: true })
      .in('class_id', classIds).not('broadcast_id', 'is', null).is('deleted_at', null),
    // Gezielt an mich gerichtete, ungelesene Nachrichten aus meinen ANDEREN
    // Klassen. Die Heft-Liste zeigt nur die aktive Klasse; ohne diesen Hinweis
    // führte das „neu“ in der Navigation ins Leere (Gegenstück zu andereHefte
    // auf der Elternseite).
    supabase.from('messages').select('class_id')
      .eq('addressed_teacher_id', user.id).neq('class_id', activeClassId)
      .is('seen_at', null).is('deleted_at', null),
  ])

  // Eltern über ihre Kinder holen statt über profiles.class_id: ein Konto mit
  // Geschwistern in zwei Klassen trägt nur eine Klasse und fehlte sonst in der
  // Heft-Liste der anderen — die Lehrkraft könnte die Familie nicht erreichen.
  const elternP = getParentsOfStudents((allStudents ?? []).map(s => s.id))

  const students = (allStudents ?? []).filter(s => s.class_id === activeClassId)
  const [{ parents: allParents, childrenByParent }, gzw] = await Promise.all([
    elternP,
    // Gut zu wissen (nur freigegebene Klassen, lib/vorschau.ts)
    gutZuWissenFrei(activeClassId) ? ladeGutZuWissen(supabase, students.map(s => s.id), false) : null,
  ])
  const andereKlassen = teacherClasses
    .map(c => ({ classId: c.id, className: c.name, count: (anMichAnderswo ?? []).filter(m => m.class_id === c.id).length }))
    .filter(k => k.count > 0)

  const idsAktiveKlasse = new Set(students.map(s => s.id))
  // Heft-Liste zeigt weiterhin nur die aktive Klasse: ein Elternteil gehört
  // dazu, sobald eines seiner Kinder in dieser Klasse sitzt.
  const parents = allParents.filter(p =>
    (childrenByParent[p.id] ?? []).some(id => idsAktiveKlasse.has(id)),
  )

  // Letzte Nachricht je Heft, eine Zeile pro Elternteil.
  const { data: letzteRows, error: letzteFehler } = await supabase
    .from('profiles')
    .select('id, messages!parent_id(sender_id,body,created_at,deleted_at, sender:profiles!sender_id(full_name))')
    .in('id', parents.map(p => p.id))
    .eq('messages.class_id', activeClassId)
    .order('created_at', { referencedTable: 'messages', ascending: false })
    .limit(1, { referencedTable: 'messages' })
  if (letzteFehler) throw letzteFehler
  const letzte: Record<string, LetzteNachricht> = {}
  for (const p of (letzteRows ?? []) as unknown as { id: string; messages: (Omit<LetzteNachricht, 'sender_name'> & { sender: { full_name: string } | null })[] }[]) {
    const m = p.messages[0]
    if (m) letzte[p.id] = { sender_id: m.sender_id, sender_name: m.sender?.full_name ?? null, body: m.body.slice(0, 160), created_at: m.created_at, deleted_at: m.deleted_at }
  }
  const ungelesen: Record<string, number> = {}
  for (const m of ungelesenRows ?? []) if (isUnreadForTeacher(m, user.id)) ungelesen[m.parent_id] = (ungelesen[m.parent_id] ?? 0) + 1

  return (
    <AnimateIn delay={0}>
      <TeacherBooklets
        parents={parents}
        students={students}
        allParents={allParents}
        allStudents={allStudents ?? []}
        classes={teacherClasses.map(c => ({ id: c.id, name: c.name }))}
        letzte={letzte}
        ungelesen={ungelesen}
        hatSammelnachrichten={(rundCount ?? 0) > 0}
        stand={Date.now()}
        userId={user.id}
        ownName={profile.full_name}
        childrenByParent={childrenByParent}
        classId={activeClassId}
        andereKlassen={andereKlassen}
        gutZuWissen={gzw ? { angaben: gzw.angaben, heute: todayLocal() } : null}
        initialParentId={heft && parents.some(p => p.id === heft) ? heft : null}
      />
    </AnimateIn>
  )
}
