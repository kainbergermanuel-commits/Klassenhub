import { offeneBestaetigungen } from '@/lib/heftBestaetigungen'
import { gutZuWissenFrei, zeigtMeineWoche } from '@/lib/vorschau'
import { ladeGutZuWissen } from '@/lib/gutZuWissenDaten'
import { elternZeilen } from '@/lib/gutZuWissen'
import { resolveActiveChild } from '@/lib/auth'
import { todayLocal } from '@/lib/date'
import { confirmableWeekday } from '@/lib/duty'
import { ABENTEUER_AN } from '@/lib/abenteuer'
import GutZuWissenPopup from '@/components/gutzuwissen/GutZuWissenPopup'
import { ladeElternWoche } from '@/lib/elternWocheDaten'
import ElternWocheHome from '@/components/home/woche/ElternWocheHome'
import { pushClasses } from '@/lib/push/send'
import { type Gemeinsam } from './gemeinsam'

/** Startseite der Eltern: „Eltern-Woche“. */
export default async function startEltern(g: Gemeinsam) {
  const { profile, activeClassId, isPreview, supabase, klass, today, dutyWeekStart, elternP, homeworkAll, duties } = g
  const [{ data: allStudents }, { data: offeneZeilen }, kinder] = await elternP!
  const child = await resolveActiveChild(profile, allStudents ?? [])
    ?? allStudents?.[0] // preview fallback: use first student

  const heftOffen = offeneBestaetigungen(offeneZeilen ?? [], kinder, activeClassId)

  // ─── TESTGELÄNDE Eltern-Woche (nur Klassen aus lib/vorschau.ts) ───────
  // Gleiche Liste wie bei den Kindern, damit Kinder und Eltern einer Klasse
  // immer zusammen umgestellt werden. Maßgeblich ist die Klasse des gerade
  // gewählten Kindes (Geschwister in zwei Klassen sehen je ihre Ansicht).
  if (child && zeigtMeineWoche(activeClassId)) {
    // Gut zu wissen: Hinweise zu allen Kindern in freigegebenen Klassen.
    const gzwKinder = kinder.filter(k => gutZuWissenFrei(k.class_id))
    const [daten, gzw] = await Promise.all([
      ladeElternWoche({
        supabase, childId: child.id, classId: activeClassId, heute: today,
        homeworkAll, duties, dutyWeekStart,
      }),
      gzwKinder.length > 0 ? ladeGutZuWissen(supabase, gzwKinder.map(k => k.id)) : null,
    ])
    return (
      <>
        {gutZuWissenFrei(activeClassId) && gzw && <GutZuWissenPopup rolle="eltern" design="eltern-woche" mitPushTipp={!isPreview && pushClasses().includes(klass?.name ?? '')} />}
        <ElternWocheHome
          fullName={profile.full_name}
          child={{
            name: child.full_name,
            color: child.avatar_color ?? '#0F8A82',
            seed: child.avatar_seed ?? null,
            hairColor: child.avatar_hair_color ?? null,
            skinColor: child.avatar_skin_color ?? null,
          }}
          className={klass?.name ?? ''}
          heute={today}
          eingabe={daten.eingabe}
          myDuties={daten.myDuties}
          dutyConfirmableUntil={confirmableWeekday(dutyWeekStart)}
          pendingConfirmations={daten.pendingConfirmations}
          heftOffen={heftOffen}
          gzwZeilen={gzw ? elternZeilen(gzwKinder, child.id, gzw.angaben, gzw.erlaubnisse, todayLocal()) : []}
          nudgedHomeworkIds={daten.nudgedHomeworkIds}
          absences={daten.absences}
          agenda={daten.agenda}
          showPushPrompt={!isPreview && pushClasses().includes(klass?.name ?? '')}
          isPreview={isPreview}
        />
      </>
    )
  }

  // Ohne Abenteuer gibt es die alte Startseite nicht mehr; hier landet dann
  // nur noch ein Elternkonto, an dem (noch) kein Kind hängt.
  if (!ABENTEUER_AN) {
    return <div className="text-kh-muted text-center py-20">Ihrem Konto ist noch kein Kind zugeordnet. Bitte wenden Sie sich an die Lehrperson.</div>
  }

  return (await import('./elternAlt')).default(g, allStudents ?? [], child, heftOffen)
}
