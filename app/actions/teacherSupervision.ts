'use server'

import { alsErgebnis, Meldung, type Ergebnis } from '@/lib/meldung'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveAuth } from '@/lib/previewAuth'

/** Gangaufsicht der Lehrperson für (Tag, Pause) setzen oder entfernen (siehe
 *  supabase/add-teacher-supervisions.sql). Wie beim persönlichen Stundenplan:
 *  rein persönlich, kein Push an Kinder/Eltern.
 *
 *  break_slot 0 = vor der 1. Stunde, N = Pause nach der N. Stunde. Zeit/Länge
 *  ergeben sich clientseitig aus lib/supervisionSlots.ts, werden nicht gespeichert.
 *  location ist reiner Freitext (z.B. "Garderobe", "1. Stock", "Große Pause"). */
export async function setSupervision(day: number, breakSlot: number, on: boolean, location = ''): Promise<Ergebnis<void>> { return alsErgebnis(async () => {
  const { user, profile } = await getEffectiveAuth()
  if (!user || !profile || profile.role !== 'teacher') throw new Meldung('Dafür fehlt die Berechtigung. Bitte neu anmelden.')

  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const table = (supabase as unknown as { from: (t: string) => any }).from('teacher_supervisions')

  if (on) {
    const { error } = await table.upsert(
      { teacher_id: user.id, day, break_slot: breakSlot, location: location.trim().slice(0, 30), updated_at: new Date().toISOString() },
      { onConflict: 'teacher_id,day,break_slot' },
    )
    if (error) throw new Error(error.message)
  } else {
    const { error } = await table.delete()
      .eq('teacher_id', user.id).eq('day', day).eq('break_slot', breakSlot)
    if (error) throw new Error(error.message)
  }

  revalidatePath('/stundenplan')
  revalidatePath('/')
}) }
