import { confirmableWeekday } from '@/lib/duty'
import MeineWocheHome from '@/components/home/woche/MeineWocheHome'
import { zeigtMeineWoche, zeigtWortreise } from '@/lib/vorschau'
import { ladeMeineWoche } from '@/lib/meineWocheDaten'
import { type Gemeinsam } from './gemeinsam'

/** Startseite der Kinder: „Meine Woche“. */
export default async function startKind(g: Gemeinsam) {
  const { user, profile, activeClassId, isPreview, supabase, today, dutyWeekStart, homeworkAll, duties } = g
  // ─── TESTGELÄNDE „Meine Woche“ (nur Klassen aus lib/vorschau.ts) ──────
  // Eigene Seite und eigener schlanker Ladepfad ohne Abenteuer
  // (lib/meineWocheDaten.ts). Die echten Klassen laufen unverändert
  // weiter unten in StudentHome.
  if (zeigtMeineWoche(activeClassId)) {
    const { eingabe, myDuties, flamme, feuer } = await ladeMeineWoche({
      supabase, userId: user.id, classId: activeClassId, heute: today,
      homeworkAll, duties, dutyWeekStart,
    })
    return (
      <MeineWocheHome
        fullName={profile.full_name}
        userId={user.id}
        heute={today}
        eingabe={eingabe}
        myDuties={myDuties}
        flamme={flamme}
        feuer={feuer}
        dutyConfirmableUntil={confirmableWeekday(dutyWeekStart)}
        isPreview={isPreview}
        wortreise={zeigtWortreise(activeClassId)}
      />
    )
  }

  return (await import('./kindAlt')).default(g)
}
