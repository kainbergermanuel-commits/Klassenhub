import { redirect } from 'next/navigation'
import { AbschnittsBadge, ABSCHNITT_FARBE } from '@/components/ui/Abschnitt'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveAuth } from '@/lib/previewAuth'
import { getClass, getParentsOfStudents } from '@/lib/auth'
import { todayISO, todayLocal, schoolYearStartISO } from '@/lib/date'
import { alleZeilen } from '@/lib/alleZeilen'
import { gutZuWissenFrei } from '@/lib/vorschau'
import { ladeGutZuWissen, ladeZuletztGesehen } from '@/lib/gutZuWissenDaten'
import { SITUATIONEN } from '@/lib/gutZuWissen'
import KlasseUeberblick from '@/components/gutzuwissen/KlasseUeberblick'
import StudentHomeworkPanel from '@/components/klasse/StudentHomeworkPanel'
import KlasseManageBar from '@/components/klasse/KlasseManageBar'
import Avatar from '@/components/ui/Avatar'
import PageHeader from '@/components/layout/PageHeader'
import AnimateIn from '@/components/ui/AnimateIn'
import type { Profile, Homework } from '@/lib/types'

export default async function KlassePage({ searchParams }: { searchParams: Promise<{ ansicht?: string }> }) {
  const { ansicht } = await searchParams
  const { user, profile, activeClassId } = await getEffectiveAuth()
  if (!user) redirect('/login')
  if (!profile || profile.role !== 'teacher' || !activeClassId) redirect('/')

  const supabase = await createClient()
  const klass = await getClass(activeClassId)

  const [{ data: students }, { data: allHomework }] = await Promise.all([
    supabase.from('profiles').select('*').eq('class_id', activeClassId).eq('role', 'student').order('full_name'),
    supabase.from('homework').select('*').eq('class_id', activeClassId).eq('status', 'published').gte('due_date', schoolYearStartISO()).order('due_date', { ascending: false }),
  ])

  const studentList = (students ?? []) as Profile[]
  // Eltern über ihre Kinder holen, nicht über profiles.class_id: ein Konto mit
  // Geschwistern in zwei Klassen trägt nur eine Klasse und fehlte sonst hier.
  const { parents: parentList, childrenByParent } = await getParentsOfStudents(studentList.map(s => s.id))
  const studentById = Object.fromEntries(studentList.map(s => [s.id, s]))
  const homeworkList = allHomework ?? []

  // completed_at + confirmed_by_parent_at kommen mit derselben Abfrage mit
  // (keine zweite Query) — die Statistik im Schüler-Panel braucht beides:
  // Pünktlichkeit (completed_at vs. due_date) und den Abgegeben/Bestätigt-
  // Umschalter (dieselbe Unterscheidung, die auch beim Streak zählt).
  const hwIds = homeworkList.map(h => h.id)
  const completionsByStudent: Record<string, { homeworkId: string; completedAt: string; confirmedAt: string | null }[]> = {}
  if (hwIds.length > 0) {
    // Seitenweise: eine Klasse hat übers Jahr mehr als 1000 Erledigungen.
    const completions = await alleZeilen<{ homework_id: string; student_id: string; completed_at: string; confirmed_by_parent_at: string | null }>((von, bis) => supabase
      .from('homework_completions').select('homework_id,student_id,completed_at,confirmed_by_parent_at').in('homework_id', hwIds)
      .order('homework_id').order('student_id').range(von, bis))
    for (const c of completions) {
      if (!completionsByStudent[c.student_id]) completionsByStudent[c.student_id] = []
      completionsByStudent[c.student_id].push({
        homeworkId: c.homework_id, completedAt: c.completed_at, confirmedAt: c.confirmed_by_parent_at,
      })
    }
  }

  // Gut zu wissen: nur freigegebene Klassen (lib/vorschau.ts).
  const mitGzw = gutZuWissenFrei(activeClassId)
  const [gzw, gzwZuletzt] = mitGzw
    ? await Promise.all([
        ladeGutZuWissen(supabase, studentList.map(s => s.id)),
        ladeZuletztGesehen(supabase, user.id, activeClassId),
      ])
    : [null, null]
  const heute = todayLocal()

  return (
    <>
      <PageHeader
        icon="groups"
        title={`Klasse ${klass?.name ?? ''}`}
        subtitle={`${klass?.school} · ${studentList.length} Schüler:innen · ${parentList.length} Elternteile`}
        gradient="from-kh-violet to-[#7C86D6]"
      />

      {mitGzw && (
        <AnimateIn delay={0} className="mb-6">
          <KlasseUeberblick
            key={activeClassId}
            classId={activeClassId}
            kinder={studentList}
            daten={gzw}
            zuletzt={gzwZuletzt}
            heute={heute}
            start={SITUATIONEN.find(s => s.key === ansicht)?.key ?? null}
          />
        </AnimateIn>
      )}

      {/* Schüler */}
      <AnimateIn delay={0} className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <AbschnittsBadge titel="Schüler:innen" zahl={studentList.length} icon="school" className="" />
          <Link
            href="/klasse/schueler/neu"
            className="flex items-center gap-1 text-xs font-bold text-kh-teal hover:text-kh-dark transition"
          >
            <span className="msym text-[16px]">person_add</span>
            Anlegen
          </Link>
        </div>
        <StudentHomeworkPanel
          students={studentList}
          homework={homeworkList}
          completionsByStudent={completionsByStudent}
          today={todayISO()}
          gutZuWissen={gzw ? { ...gzw, heute } : null}
        />
      </AnimateIn>

      {/* Eltern */}
      <AnimateIn delay={60}>
        <div className="flex items-center justify-between mb-3">
          <AbschnittsBadge titel="Elternteile" farbe={ABSCHNITT_FARBE.info} zahl={parentList.length} icon="family_restroom" className="" />
          <Link
            href="/klasse/eltern/neu"
            className="flex items-center gap-1 text-xs font-bold text-kh-teal hover:text-kh-dark transition"
          >
            <span className="msym text-[16px]">person_add</span>
            Anlegen
          </Link>
        </div>
        {parentList.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 lg:grid-cols-3">
            {parentList.map(p => (
              <div key={p.id} className="kh-menu-karte bg-white rounded-2xl px-4 py-3.5 shadow-sm flex items-center gap-3">
                <Avatar name={p.full_name} color={p.avatar_color} seed={p.avatar_seed} hairColor={p.avatar_hair_color} skinColor={p.avatar_skin_color} size={40} />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-[15px] text-kh-dark truncate">{p.full_name}</div>
                  <div className="text-xs text-kh-muted font-medium mt-0.5">
                    {(childrenByParent[p.id] ?? []).length > 0
                      ? `Elternteil von ${(childrenByParent[p.id] ?? []).map(id => studentById[id]?.full_name.split(' ')[0]).filter(Boolean).join(' und ')}`
                      : 'Elternteil'}
                  </div>
                </div>
                <KlasseManageBar profileId={p.id} fullName={p.full_name} />
              </div>
            ))}
          </div>
        )}
      </AnimateIn>
    </>
  )
}
