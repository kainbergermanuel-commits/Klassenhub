import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveAuth } from '@/lib/previewAuth'
import { getActiveChild, getClass } from '@/lib/auth'
import { todayLocal } from '@/lib/date'
import { gutZuWissenFrei } from '@/lib/vorschau'
import { ladeGutZuWissen } from '@/lib/gutZuWissenDaten'
import PageHeader from '@/components/layout/PageHeader'
import { Hinweis } from '@/components/ui/Abschnitt'
import ElternSeite from '@/components/gutzuwissen/ElternSeite'

/** Seite der Eltern. Lehrpersonen finden alles unter „Klasse“, Kinder
 *  bekommen hiervon nie etwas zu sehen. */
export default async function GutZuWissenPage() {
  const { user, profile, activeClassId, isPreview } = await getEffectiveAuth()
  if (!user?.id || !profile) redirect('/login')
  if (profile.role === 'teacher') redirect('/klasse')
  if (profile.role !== 'parent' || !gutZuWissenFrei(activeClassId)) redirect('/')
  const kind = await getActiveChild(user.id)
  if (!kind) redirect('/')

  const supabase = await createClient()
  const [daten, klasse, { data: tc }] = await Promise.all([
    ladeGutZuWissen(supabase, [kind.id]),
    getClass(activeClassId),
    supabase.from('teacher_classes').select('teacher_id').eq('class_id', activeClassId!) as unknown as Promise<{ data: { teacher_id: string }[] | null }>,
  ])
  const ids = (tc ?? []).map(t => t.teacher_id)
  const { data: lehrer } = ids.length
    ? await supabase.from('profiles').select('full_name').in('id', ids).order('full_name')
    : { data: [] as { full_name: string }[] }

  return (
    <>
      <PageHeader icon="lightbulb" title="Gut zu wissen" subtitle={`Für ${kind.full_name.split(' ')[0]}, ${klasse?.name ?? ''}`} />
      {daten ? (
        <ElternSeite
          key={kind.id}
          kind={{ id: kind.id, full_name: kind.full_name }}
          klasse={klasse?.name ?? ''}
          elternId={user.id}
          heute={todayLocal()}
          angaben={daten.angaben}
          erlaubnisse={daten.erlaubnisse}
          lehrer={(lehrer ?? []).map(l => l.full_name)}
          isPreview={isPreview}
        />
      ) : (
        <Hinweis ton="achtung">Die Angaben können gerade nicht geladen werden. Bitte später nochmal versuchen.</Hinweis>
      )}
    </>
  )
}
