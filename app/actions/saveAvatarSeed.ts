'use server'

import { alsErgebnis, Meldung } from '@/lib/meldung'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAuth } from '@/lib/auth'
import type { Gender } from '@/lib/types'

export async function saveAvatarSeed(
  seed: string,
  hairColor: string | null,
  skinColor: string | null,
  gender: Gender | null = null,
) { return alsErgebnis(async () => {
  const { user } = await getAuth()
  if (!user) return
  const supabase = await createClient()
  await supabase.from('profiles').update({
    avatar_seed: seed,
    avatar_hair_color: hairColor,
    avatar_skin_color: skinColor,
    gender,
  }).eq('id', user.id)
  revalidatePath('/', 'layout')
}) }
