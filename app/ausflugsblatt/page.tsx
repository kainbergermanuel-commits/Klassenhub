import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveAuth } from '@/lib/previewAuth'
import { getClass } from '@/lib/auth'
import { todayLocal } from '@/lib/date'
import { gutZuWissenFrei } from '@/lib/vorschau'
import { ladeGutZuWissen } from '@/lib/gutZuWissenDaten'
import { angabeText, fuerSituation, gueltigBisText, zusatzText } from '@/lib/gutZuWissen'
import DruckLeiste from './DruckLeiste'

export const metadata = { title: 'Ausflugsblatt' }

/** Ein Blatt für die Tasche, weil es unterwegs oft kein Netz gibt. Liegt
 *  außerhalb von (app), damit Menü und Winterbild nicht mitgedruckt werden. */
export default async function AusflugsblattPage() {
  const { user, profile, activeClassId } = await getEffectiveAuth()
  if (!user?.id || !profile) redirect('/login')
  if (profile.role !== 'teacher' || !gutZuWissenFrei(activeClassId)) redirect('/')

  const supabase = await createClient()
  const heute = todayLocal()
  const [klasse, { data, error }] = await Promise.all([
    getClass(activeClassId),
    supabase.from('profiles').select('id,full_name').eq('class_id', activeClassId!).eq('role', 'student').order('full_name'),
  ])
  const kinder = data ?? []
  const daten = error ? null : await ladeGutZuWissen(supabase, kinder.map(k => k.id), false)
  const { mit, ohne } = fuerSituation(kinder, daten?.angaben ?? [], 'ausflug', heute)

  return (
    <main className="min-h-[100dvh] bg-white text-black px-5 pb-6 pt-[max(1.5rem,env(safe-area-inset-top))] print:p-0">
      <div className="max-w-[720px] mx-auto">
        <DruckLeiste bereit={!!daten} />
        {!daten ? (
          <p className="text-[16px] font-bold">Die Angaben konnten nicht geladen werden. Bitte nochmal versuchen und dieses Blatt nicht verwenden.</p>
        ) : (
          <>
            <h1 className="text-[24px] font-extrabold leading-tight">Ausflugsblatt {klasse?.name}</h1>
            <p className="text-[14px] mt-1">Stand {new Date(`${heute}T00:00:00Z`).toLocaleDateString('de-AT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })} · Vertraulich, nach dem Ausflug vernichten</p>
            <div className="mt-5 border-t border-black/60">
              {mit.map(({ kind, angaben }) => (
                <div key={kind.id} className="grid sm:grid-cols-[200px_1fr] print:grid-cols-[200px_1fr] gap-x-4 gap-y-1 py-2.5 border-b border-black/25 break-inside-avoid">
                  <div className="text-[16px] font-extrabold">{kind.full_name}</div>
                  <ul className="flex flex-col gap-1.5">
                    {angaben.map(a => (
                      <li key={a.id} className="text-[15px] leading-snug [overflow-wrap:anywhere]">
                        {a.notfall && <strong>Notfall! </strong>}
                        <span className={a.notfall ? 'font-bold' : ''}>{angabeText(a)}</span>
                        {zusatzText(a) && <span className="block">{zusatzText(a)}</span>}
                        {a.art === 'turnen' && <span> ({gueltigBisText(a.valid_until)})</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {mit.length === 0 && <p className="py-3 text-[15px]">Zu keinem Kind gibt es eine Angabe.</p>}
            </div>
            {ohne.length > 0 && <p className="text-[14px] mt-4 leading-relaxed break-inside-avoid"><strong>Keine Angabe ({ohne.length}):</strong> {ohne.map(k => k.full_name).join(', ')}</p>}
            <p className="text-[14px] mt-3 leading-relaxed break-inside-avoid">Keine Angabe heißt nicht, dass es nichts gibt. Bitte zusätzlich die Notfallblätter mitnehmen.</p>
          </>
        )}
      </div>
    </main>
  )
}
