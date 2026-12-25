'use server'

import { alsErgebnis, Meldung } from '@/lib/meldung'
import { createClient } from '@/lib/supabase/server'
import { getAuth } from '@/lib/auth'
import { getEffectiveAuth } from '@/lib/previewAuth'

export type TeacherSubject = {
  subject: string
  short: string
  color: string
  primary: boolean
}

export async function saveTeacherSubjects(subjects: TeacherSubject[]) { return alsErgebnis(async () => {
  const { user, profile } = await getAuth()
  if (!user || profile?.role !== 'teacher') throw new Meldung('Dafür fehlt die Berechtigung. Bitte neu anmelden.')

  const { activeClassId } = await getEffectiveAuth()
  if (!activeClassId) throw new Meldung('Keine aktive Klasse')

  const supabase = await createClient()
  const { error } = await (supabase
    .from('teacher_classes' as string)
    .update({ subjects } as never)
    .eq('teacher_id', user.id)
    .eq('class_id', activeClassId) as unknown as Promise<{ error: unknown }>)

  if (error) throw error
}) }
