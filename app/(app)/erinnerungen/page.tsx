import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveAuth } from '@/lib/previewAuth'
import ReminderList from '@/components/erinnerungen/ReminderList'
import type { Reminder } from '@/lib/types'
import AnimateIn from '@/components/ui/AnimateIn'

export default async function ErinnerungenPage() {
  const { user, profile, activeClassId } = await getEffectiveAuth()
  if (!user) redirect('/login')
  if (!activeClassId) redirect('/')

  const supabase = await createClient()

  const lehrer = profile.role === 'teacher'
  // „Gesehen“ kommt je Erinnerung mit: eine Runde statt zwei, und keine
  // 1000-Zeilen-Grenze über alle Erinnerungen der Klasse hinweg.
  const abfrage = supabase
    .from('reminders')
    .select('*,reminder_views(student_id)')
    .eq('class_id', activeClassId)
    .order('event_date', { ascending: true })
  const [{ data: zeilen }, { data: students }] = await Promise.all([
    (lehrer ? abfrage : abfrage.eq('reminder_views.student_id', user.id)) as unknown as Promise<{ data: (Reminder & { reminder_views: { student_id: string }[] })[] | null }>,
    lehrer
      ? supabase.from('profiles').select('id,full_name').eq('class_id', activeClassId).eq('role', 'student')
      : Promise.resolve({ data: null }),
  ])
  const reminders: Reminder[] = (zeilen ?? []).map(({ reminder_views: _, ...r }) => r)

  // Lehrperson: wer hat was gesehen
  const viewersByReminder: Record<string, string[]> = {}
  let allStudentNames: string[] = []
  if (lehrer && reminders.length > 0) {
    allStudentNames = (students ?? []).map(s => s.full_name.split(' ')[0])
    const nameById = Object.fromEntries((students ?? []).map(s => [s.id, s.full_name.split(' ')[0]]))
    for (const r of zeilen ?? []) {
      if (r.reminder_views.length > 0) viewersByReminder[r.id] = r.reminder_views.map(v => nameById[v.student_id] ?? '?')
    }
  }

  // Kind: was habe ich selbst gesehen
  const myViewedIds = profile.role === 'student'
    ? (zeilen ?? []).filter(r => r.reminder_views.length > 0).map(r => r.id)
    : []

  return (
    <AnimateIn delay={0}>
      <ReminderList
        reminders={reminders}
        role={profile.role}
        specialRole={profile.special_role}
        userId={user.id}
        classId={activeClassId}
        viewersByReminder={viewersByReminder}
        allStudentNames={allStudentNames}
        myViewedIds={myViewedIds}
      />
    </AnimateIn>
  )
}
