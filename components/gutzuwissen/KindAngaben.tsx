'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import AngabeKarte from './AngabeKarte'
import AngabeDialog from './AngabeDialog'
import StandZeichen from './StandZeichen'
import { FRAGEN, istGueltig, sortiereAngaben, stand, type Angabe, type ErlaubnisZeile } from '@/lib/gutZuWissen'
import { zieheVorschlagZurueck } from '@/app/actions/gutZuWissen'

/** Alles zu EINEM Kind, für Lehrpersonen: im Kinderblatt und im Heft. */
export default function KindAngaben({ kind, angaben, erlaubnisse, heute, ueberschrift = true }: {
  kind: { id: string; full_name: string }
  angaben: Angabe[]
  /** Fehlt im Mitteilungsheft: dort geht es nur um die Angaben. */
  erlaubnisse?: ErlaubnisZeile[]
  heute: string
  ueberschrift?: boolean
}) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [formular, setFormular] = useState(false)
  const [laedt, setLaedt] = useState<string | null>(null)
  const [fehler, setFehler] = useState(false)
  const eigene = angaben.filter(a => a.student_id === kind.id)
  const gueltig = sortiereAngaben(eigene.filter(a => istGueltig(a, heute)))
  const vorschlaege = eigene.filter(a => a.status === 'vorschlag')

  async function zurueck(id: string) {
    setLaedt(id)
    setFehler(false)
    const r = await zieheVorschlagZurueck(id).catch(() => ({ error: 'x' }))
    setLaedt(null)
    if (r.error) setFehler(true)
    else startTransition(() => router.refresh())
  }

  return (
    <section>
      {ueberschrift && <h3 className="text-[14px] font-extrabold text-kh-dark mb-2">Gut zu wissen</h3>}
      <div className="flex flex-col gap-2">
        {gueltig.map(a => <AngabeKarte key={a.id} a={a} fuss="von der Familie" />)}
        {gueltig.length === 0 && <p className="text-[14px] font-medium text-kh-leise">Keine Angabe der Familie. Das heißt nicht, dass es nichts gibt.</p>}
        {vorschlaege.map(a => (
          <div key={a.id} className="rounded-xl border border-dashed border-kh-border p-2">
            <AngabeKarte a={a} />
            <div className="flex items-center gap-2 pl-1">
              <span className="flex-1 text-[13px] font-semibold text-kh-leise">Dein Vorschlag, wartet auf die Familie</span>
              <button disabled={laedt === a.id} onClick={() => zurueck(a.id)} className="min-h-[44px] px-2 text-[13px] font-bold text-kh-teal-tief disabled:opacity-50">Zurückziehen</button>
            </div>
          </div>
        ))}
        {fehler && <p role="alert" className="text-[13px] font-semibold text-[#B23F30]">Nicht gespeichert. Bitte nochmal versuchen.</p>}
      </div>
      {erlaubnisse && (
        <div className="mt-3">
          <p className="text-[14px] font-bold text-kh-dark">Fotos und Videos</p>
          <ul className="mt-1 flex flex-col gap-1.5">
            {FRAGEN.map(f => (
              <li key={f.key} className="flex items-center gap-2 text-[14px] font-medium text-kh-dark/80">
                <span className="flex-1 min-w-0">{f.kurz}</span><StandZeichen stand={stand(erlaubnisse, kind.id, f, heute)} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <button onClick={() => setFormular(true)} className="mt-1 min-h-[44px] flex items-center gap-1.5 text-[14px] font-bold text-kh-teal-tief">
        <span className="msym text-[18px]" aria-hidden="true">add</span>Der Familie eine Angabe vorschlagen
      </button>
      {formular && (
        <AngabeDialog rolle="teacher" kinder={[kind]} heute={heute} onClose={() => setFormular(false)}
          onFertig={() => { setFormular(false); startTransition(() => router.refresh()) }} />
      )}
    </section>
  )
}
